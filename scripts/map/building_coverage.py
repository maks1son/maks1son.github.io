#!/usr/bin/env python3
"""Offline, independent geometry audit of the published .bin(s), not a whole-city completeness score."""
import argparse
from collections import Counter, defaultdict
import csv
import gzip
import hashlib
import json
import math
from pathlib import Path
import subprocess

from shapely import STRtree, prepare
from shapely.geometry import MultiPolygon, Point, Polygon, shape
from shapely.ops import unary_union

ROOT = Path(__file__).resolve().parents[2]
PUBLIC = ROOT / "public/map/togliatti"
SOURCES = ("height", "levels", "outline")


def load(path):
    data = path.read_bytes()
    digest = hashlib.sha256(data).hexdigest()
    if path.name.startswith("togliatti-") and path.name != f"togliatti-{digest[:12]}.bin":
        raise ValueError(f"Hash mismatch: {path}")
    unpacked = json.loads(gzip.decompress(data))
    meta = unpacked["meta"]
    if meta["format"] != 1 or meta["cityId"] != "r1345135" or meta["source"] != "OpenStreetMap":
        raise ValueError("Not a Tolyatti OSM extract")
    for layer, expected in meta["counts"].items():
        if len(unpacked[layer]) != expected:
            raise ValueError(f"Broken layer: {layer}")
    return unpacked, digest


def decode(row, meta):
    def line(data):
        x, y = meta["origin"]
        for i in range(0, len(data), 2):
            x += data[i]
            y += data[i + 1]
            yield x / meta["scale"], y / meta["scale"]

    def poly(data):
        outer, *holes = [list(line(ring)) for ring in data]
        if any(len(ring) < 4 or ring[0] != ring[-1] for ring in [outer, *holes]):
            raise ValueError(f"Open ring: {row[0]}")
        return Polygon(outer, holes)

    mode, raw = row[3], row[4]
    if mode == 0:
        return Point(next(line(raw)))
    geom = poly(raw) if mode == 2 else MultiPolygon([poly(p) for p in raw])
    if not geom.is_valid or geom.is_empty or not geom.area:
        raise ValueError(f"Invalid polygon: {row[0]}")
    return geom


def square_metres(geom):
    # Local WGS84 area element at the feature centroid; not a cadastral measurement.
    # Radians per degree squared × meridional × prime vertical radius × cos(latitude).
    if not geom.area:
        return 0
    phi = math.radians(geom.centroid.y)
    e2 = 6.6943799901413165e-3
    return (geom.area * (math.pi / 180 * 6378137)**2 * (1 - e2) * math.cos(phi) /
            (1 - e2 * math.sin(phi)**2)**2)


def bucket(area):
    return "<100" if area < 100 else "100–<500" if area < 500 else "500–<1500" if area < 1500 else "≥1500"


def classify(rows):
    # Test the actual project contract, not a second hand-written copy of its thresholds.
    fields = ("height", "levels", "minHeight", "minLevel", "location", "underground")
    records = [[r[0], {"kind": r[1], **{k: r[5][k] for k in fields if k in r[5]}}] for r in rows]
    script = """
        import {readFileSync} from 'node:fs';
        import {buildingDimensions, buildingVolume} from './src/map/renderer-buildings.js';
        import {landmarkId} from './src/map/renderer-landmark.js';
        const rows=JSON.parse(readFileSync(0,'utf8'));
        const result=rows.map(([id,p])=>[buildingDimensions(p).source,
          buildingVolume(p,false,id===landmarkId).visualSource,
          buildingVolume(p,true,id===landmarkId).visualSource]);
        process.stdout.write(JSON.stringify(result));
    """
    result = subprocess.run(["node", "--input-type=module", "-e", script], cwd=ROOT, check=True,
                            input=json.dumps(records).encode(), stdout=subprocess.PIPE)
    return json.loads(result.stdout)


def increment(group, source, area):
    group["total"] += 1
    group["m²"] += area
    group[source] += 1
    group[source + "_m²"] += area


def rounded(group):
    return {k: round(v, 2) for k, v in group.items()}


def totals(rows, polygons, districts, stage, table, include_visual=False):
    groups = {k: defaultdict(Counter) for k in ("district", "kind", "area")}
    all_rows = Counter()
    normal, strict = Counter(), Counter()
    for row, geom, (source, display, known_only) in zip(rows, polygons, classify(rows), strict=True):
        point = geom.representative_point()
        district = next((name for name, g in districts if g.covers(point)), "")
        if not district:
            raise ValueError(f"Outside the municipal district: {row[0]}")
        area = square_metres(geom)
        for group, value in (("district", district), ("kind", row[1]), ("area", bucket(area))):
            increment(groups[group][value], source, area)
        increment(all_rows, source, area)
        increment(table[(stage, district, row[1], bucket(area))], source, area)
        normal[display] += 1
        strict[known_only] += 1
    summary = {"total": rounded(all_rows)}
    summary.update({key: {k: rounded(v) for k, v in sorted(records.items())} for key, records in groups.items()})
    if include_visual:
        summary.update(normal3D=normal, knownOnly=dict(strict))
    return summary


def geometry_check(rows, polygons, meta):
    pieces, solids = [], []
    stats = Counter()
    for row, geom in zip(rows, polygons, strict=True):
        if row[3] == 3:
            stats["multipolygons"] += 1
        if row[0].startswith("r"):
            stats["relations"] += 1
        stats["holes"] += sum(len(g.interiors) for g in (geom.geoms if row[3] == 3 else [geom]))
        children = row[5].get("parts", [])
        if not children:
            pieces.append(row)
            solids.append(geom)
            continue
        stats["parents"] += 1
        if any(p[5]["parentId"] != row[0] for p in children):
            raise ValueError(f"Wrong part parent: {row[0]}")
        bodies = [decode(p, meta) for p in children]
        union = unary_union(bodies)
        delta = square_metres(geom.symmetric_difference(union))
        if delta > .1 or abs(sum(g.area for g in bodies) - union.area) * 7.4e9 > .0001:
            raise ValueError(f"Lost geometry or double extrusion: {row[0]}")
        stats["maxDifferenceM2"] = max(delta, stats["maxDifferenceM2"])
        stats["parts"] += len(bodies)
        pieces.extend(children)
        solids.extend(bodies)
    if len({r[0] for r in pieces}) != len(pieces) or len({r[0] for r in rows}) != len(rows):
        raise ValueError("Duplicate building IDs")
    return pieces, solids, stats


def address_check(layer, rows, index, districts, meta):
    ids = {r[0]: i for i, r in enumerate(rows)}
    checks = defaultdict(Counter)
    unpaired = []
    for row in layer:
        point = decode(row, meta)
        matches = index.query(point, predicate="covered_by")
        district = next((name for name, g in districts if g.covers(point)), "")
        if district != row[5]["district"]:
            raise ValueError(f"Address in wrong district: {row[0]}")
        if row[0] in ids:
            i = ids[row[0]]
            if i not in matches or any(rows[i][5].get(k) != row[5][k] for k in ("street", "number")):
                raise ValueError(f"Detached or inconsistent building address: {row[0]}")
            status = "direct"
        elif not len(matches):
            status = "outside"
            unpaired.append(point)
        elif any(rows[i][5].get("street") for i in matches):
            status = "otherTag"
        else:
            status = "unlabelled"
        for area in ("total", district):
            checks[area][status] += 1
            checks[area]["total"] += 1
            if len(matches) > 1:
                checks[area]["ambiguousOverlap"] += 1
    return dict(checks), unpaired


def raw_check(path, city, unpaired):
    # Independent comparison with all tagged areas, including excluded construction,
    # ruins and border fragments. Absence here still does not prove a real-world gap.
    import osmium
    from shapely import from_wkb
    factory = osmium.geom.WKBFactory()
    polygons, kinds, nodes = [], [], []
    stats = Counter()
    prepare(city)

    class Raw(osmium.SimpleHandler):
        def node(self, node):
            if (node.tags.get("building") or node.tags.get("building:part")) and node.location.valid():
                point = Point(node.location.lon, node.location.lat)
                if city.covers(point):
                    nodes.append(point)

        def area(self, obj):
            tags = obj.tags
            if not (tags.get("building") or tags.get("building:part")):
                return
            try:
                geom = from_wkb(factory.create_multipolygon(obj))
            except (RuntimeError, ValueError):
                stats["unreadableBeforeRepair"] += 1
                return
            if not city.intersects(geom):
                return
            kind = "ruins" if tags.get("ruins") == "yes" else tags.get("building") or "part"
            polygons.append(geom)
            kinds.append(kind)

    Raw().apply_file(str(path), locations=True, idx="sparse_mem_array")
    index = STRtree(polygons)
    stats["validTaggedAreas"] = len(polygons)
    stats["nodesWithBuildingTag"] = len(nodes)
    stats["buildingNodesOutsideAllAreas"] = sum(not len(index.query(p, predicate="covered_by")) for p in nodes)
    for point in unpaired:
        matches = index.query(point, predicate="covered_by")
        if not len(matches):
            stats["outsideAllRawAreas"] += 1
        else:
            stats["insideExcluded:" + ",".join(sorted(set(kinds[i] for i in matches)))] += 1
    return stats


def roof_check(paths, city, index, unpaired):
    # Optional independent cross-check only. Never copy a roof into the municipal dataset.
    stats = Counter(height=0, confidence=0)
    roofs = []
    prepare(city)
    for path in paths:
        with gzip.open(path, "rt", encoding="utf-8") as lines:
            for line in lines:
                feature = json.loads(line)
                geom = shape(feature["geometry"])
                if not city.covers(geom):
                    continue
                stats["inside"] += 1
                if not geom.is_valid:
                    stats["invalid"] += 1
                    continue
                for field in ("height", "confidence"):
                    if feature["properties"].get(field) is not None:
                        stats[field] += 1
                if len(index.query(geom, predicate="intersects")):
                    stats["intersectsOSM"] += 1
                roofs.append(geom)
    tree = STRtree(roofs)
    stats["unpairedPointsInsideRoof"] = sum(bool(len(tree.query(p, predicate="covered_by"))) for p in unpaired)
    return stats


def audit(path, version, table, roofs=None, raw=None):
    data, digest = load(path)
    meta = data["meta"]
    districts = [(r[2], decode(r, meta)) for r in data["districts"]]
    for _, geom in districts:
        prepare(geom)
    rows = data["buildings"]
    polygons = [decode(r, meta) for r in rows]
    pieces, solids, geometry = geometry_check(rows, polygons, meta)
    index = STRtree(polygons)
    addresses, unpaired = address_check(data["addresses"], rows, index, districts, meta)
    # Do not present total footprint area as a union: even independent OSM objects can overlap.
    overlap_m2 = 0
    for i, geom in enumerate(polygons):
        previous = [polygons[j] for j in index.query(geom, predicate="intersects") if j < i]
        if previous:
            overlap_m2 += square_metres(geom.intersection(unary_union(previous)))
    result = {"sha256": digest, "sourcePbfSha256": meta["sourcePbfSha256"], "geometry": geometry,
              "addresses": addresses, "overlapM2": round(overlap_m2, 2),
              "footprints": totals(rows, polygons, districts, version, table)}
    if "buildingAudit" in meta:
        result["input"] = meta["buildingAudit"]
        result["bodies"] = totals(pieces, solids, districts, version + "_parts", table, include_visual=True)
    if roofs or raw:
        city = unary_union([g for _, g in districts])
        if roofs:
            result["roofCheck"] = roof_check(roofs, city, index, unpaired)
        if raw:
            result["sourceCheck"] = raw_check(raw, city, unpaired)
    return result


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--baseline", type=Path, help="Optional original ee412fec .bin")
    parser.add_argument("--current", type=Path, help="Defaults to the file in the project's manifest")
    parser.add_argument("--csv", type=Path, help="District × OSM kind × area bucket, including all height sources")
    parser.add_argument("--roof-check", nargs="+", type=Path, help="Optional local Microsoft GeoJSONL .gz tiles")
    parser.add_argument("--extract-check", type=Path, help="Local same-date Tolyatti .osm.pbf, raw source comparison")
    args = parser.parse_args()
    table = defaultdict(Counter)
    result = {}
    if args.baseline:
        result["v1"] = audit(args.baseline, "v1", table)
    manifest = json.loads((PUBLIC / "manifest.json").read_text(encoding="utf-8"))
    result["v2"] = audit(args.current or PUBLIC / manifest["file"], "v2", table, args.roof_check, args.extract_check)
    if not args.current and result["v2"]["sha256"] != manifest["sha256"]:
        raise ValueError("Current file does not match manifest")
    if args.csv:
        fields = ["total", *SOURCES, "m²", *(k + "_m²" for k in SOURCES)]
        with args.csv.open("w", encoding="utf-8", newline="") as output:
            writer = csv.writer(output, lineterminator="\n")
            writer.writerow(["dataset", "district", "kind", "area_m²", *fields])
            for group, counts in sorted(table.items()):
                writer.writerow([*group, *(round(counts[k], 2) for k in fields)])
    print(json.dumps(result, indent=2, ensure_ascii=False))


if __name__ == "__main__":
    main()
