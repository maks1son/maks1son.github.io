#!/usr/bin/env python3
"""Build a static, redistributable OpenStreetMap extract. See docs/map-data.md."""
import argparse
import collections
import gzip
import hashlib
import io
import json
from pathlib import Path
import re
import subprocess
import tempfile

import osmium
from shapely import from_wkb, make_valid, prepare, set_precision
from shapely.geometry import Point, Polygon, box
from shapely.ops import unary_union

from building_geometry import Buildings, GRID, polygonal
from build_courtyards import courtyard_kind

ROOT = Path(__file__).resolve().parents[2]
# The backdrop has to cover the diagonals at every bearing, including a
# tilted map on an ultrawide display. It never grants access to other towns.
BOUNDS = (48.660, 53.146, 50.281, 53.899)
CITY = box(*BOUNDS)
CITY_ID = 1345135
DISTRICTS = {2448019: "Автозаводский район", 2448020: "Комсомольский район", 2448021: "Центральный район"}
LAYERS = ["buildings", "roads", "land", "districts", "pois", "addresses", "bgRoads", "bgLand"]
ATTRIBUTION = "© OpenStreetMap contributors"
COPYRIGHT = "https://www.openstreetmap.org/copyright"
LICENSE = "https://opendatacommons.org/licenses/odbl/1-0/"
SOURCE = "https://www.osmlab.ru/regions/RU-SAM.pbf"
WATER_SOURCE = "https://www.osmlab.ru/regions/RU-ULY.pbf"
SCALE = 10_000_000  # OSM PBF resolution (1e-7 degrees), not survey accuracy
ORIGIN = (49 * SCALE, 53 * SCALE)
BIG_ROADS = {"motorway", "trunk", "primary", "secondary"}
HIGHWAYS = BIG_ROADS | {s+"_link" for s in BIG_ROADS} | {
    "tertiary", "tertiary_link", "residential", "unclassified", "living_street",
    "service", "pedestrian", "steps", "path", "cycleway", "footway", "track",
}
WKB = osmium.geom.WKBFactory()
INTERESTING = {
    "natural", "boundary", "waterway", "water", "building", "building:part", "landuse", "leisure",
    "addr:housenumber", "highway", "railway", "amenity", "healthcare",
    "shop", "place", "public_transport", "historic", "tourism",
}

def clean(value):
    # No owner, contact details, unit numbers, links, notes or arbitrary HTML.
    text = " ".join((value or "").split()).strip()
    if len(text) > 160 or re.search(r'[<>\x00-\x1f]|https?://|\+7[\s(]', text, re.I):
        return ""
    return text

def poi_kind(tags):
    amenity = tags.get("amenity")
    if tags.get("highway") == "bus_stop" or (
        tags.get("public_transport") == "platform" and tags.get("bus") == "yes"
    ):
        return "stop"
    if tags.get("natural") == "tree":
        return "tree"
    if amenity in {"school", "kindergarten"}:
        return amenity
    if amenity in {"hospital", "clinic", "doctors", "dentist", "pharmacy"} or (
        tags.get("healthcare") in {"hospital", "clinic", "doctor", "dentist", "pharmacy"}
    ):
        return "medical"
    if tags.get("shop") not in {None, "no", "vacant", "closed", "disused"}:
        return "shop"
    if tags.get("leisure") in {"park", "garden"}:
        return "park"
    return None

def land_kind(tags):
    land = tags.get("landuse")
    if tags.get("natural") == "water" or land in {"reservoir", "basin"} or tags.get("waterway") == "riverbank":
        return "water"
    if land == "forest" or tags.get("natural") == "wood":
        return "forest"
    if tags.get("leisure") in {"park", "garden"}:
        return "park"
    if tags.get("place") in {"neighbourhood", "quarter", "city_block"}:
        return "block"
    if land in {"industrial", "residential"}:
        return land
    return None

def parts(geom, kind):
    if geom.is_empty:
        return
    if geom.geom_type == kind:
        yield geom
    elif geom.geom_type in {"GeometryCollection", "Multi" + kind}:
        for part in geom.geoms:
            yield from parts(part, kind)

def encode_point(pair):
    return [int(round(pair[0] * SCALE)) - ORIGIN[0], int(round(pair[1] * SCALE)) - ORIGIN[1]]

def encode_line(coords):
    data = []
    px = py = 0
    for pair in coords:
        x, y = encode_point(pair)
        if data and (x, y) == (px, py):
            continue
        data.extend((x - px, y - py))
        px, py = x, y
    return data

def encode_polygon(geom):
    return [encode_line(ring.coords) for ring in [geom.exterior, *geom.interiors]]

def encode(geom):
    kind = geom.geom_type
    if kind == "Point":
        return 0, encode_point(geom.coords[0])
    if kind == "LineString":
        return 1, encode_line(geom.coords)
    if kind == "Polygon":
        return 2, encode_polygon(geom)
    if kind == "MultiPolygon":
        return 3, [encode_polygon(p) for p in geom.geoms]
    raise ValueError(f"Unsupported geometry: {kind}")

def attr_address(tags):
    street = clean(tags.get("addr:street") or tags.get("addr:place"))
    number = clean(tags.get("addr:housenumber"))
    # A few public OSM housenumber tags also contain an office/floor/unit.
    # Do not publish those strings or guess which of the numbers is the house.
    number = re.sub(r",\s*(?=стр\.?\s*\d)", " ", number, flags=re.I)
    if not street or len(number) >= 30 or not re.fullmatch(
        r"(?:вл\.?\s*)?\d+[а-яa-z]?(?:\s*[/\-]\s*\d+[а-яa-z]?)?"
        r"(?:\s*(?:к(?:орп(?:ус)?)?|ст(?:р(?:оение)?)?|с|c|блок|лит(?:ера)?)\.?\s*"
        r"(?:\d+[а-яa-z]?|[а-яa-z]\d*)(?:/\d+)?)?(?:\s+[а-яa-z])?", number, re.I
    ):
        return {}
    if tags.get("addr:city") and tags.get("addr:city") not in {"Тольятти", "город Тольятти"}:
        return {}
    return {"street": street, "number": number}

def address_identity(attrs):
    # Only for *contained* address tags, not an approximate citywide join. Preserve
    # fractions, lettering and корпус; never collapse two neighbouring outlines.
    street = attrs["street"].casefold().replace("ё", "е")
    street = re.sub(r"^(?:улица|ул\.?)\s+|\s+(?:улица|ул\.?)$", "", street)
    number = re.sub(r"(?:строение|стр\.?|ст\.?)", "с", attrs["number"].casefold())
    number = re.sub(r"корпус|корп\.?", "к", number)
    return street, number.replace(" ", "")


class Boundaries(osmium.SimpleHandler):
    def __init__(self):
        super().__init__()
        self.shapes = {}

    def area(self, obj):
        rid = obj.orig_id()
        if obj.from_way() or rid not in [CITY_ID, *DISTRICTS]:
            return
        polygon = from_wkb(WKB.create_multipolygon(obj))
        if obj.tags.get("boundary") != "administrative" or not polygon.is_valid or not CITY.contains(polygon):
            raise ValueError(f"Check administrative geometry r{rid}")
        if rid in DISTRICTS and obj.tags.get("name") != DISTRICTS[rid]:
            raise ValueError(f"Check district name r{rid}")
        self.shapes[rid] = polygon

    def load(self, source, osmium_tool, target):
        subprocess.run([osmium_tool, "getid", "-r", "-o", str(target), str(source),
                        *(f"r{i}" for i in [CITY_ID, *DISTRICTS])], check=True)
        self.apply_file(str(target), locations=True, idx="sparse_mem_array")
        city = self.shapes[CITY_ID]
        districts = [self.shapes[rid] for rid in DISTRICTS]
        if not city.equals(unary_union(districts)) or abs(city.area - sum(p.area for p in districts)) > 1e-12:
            raise ValueError("Districts must cover the entire municipal boundary without gaps or overlaps")
        for poly in self.shapes.values():
            prepare(poly)
        print(f"Checked city r{CITY_ID}, 3 districts: {city.bounds}", flush=True)
        return self.shapes


class Reservoir(osmium.SimpleHandler):
    """Only the adjoining volume of water: no foreign navigation or POIs."""
    geometry = None

    def area(self, area):
        if not area.from_way() and area.orig_id() == 2101875 and land_kind(area.tags) == "water":
            shape = from_wkb(WKB.create_multipolygon(area))
            if not shape.is_valid:
                raise ValueError("Invalid reservoir continuation; inspect the source")
            self.geometry = polygonal(set_precision(shape, GRID).intersection(CITY))

    def load(self, regional, stamp, tool, temp, job):
        raw = osmium.io.Reader(str(regional))
        date = raw.header().get("osmosis_replication_timestamp")
        raw.close()
        if date != stamp:
            raise ValueError("Use Samara and Ulyanovsk extracts of the same OSM snapshot")
        # RU-SAM includes the relation but not its northern ways. Pull just
        # that relation and its references from the adjoining ODbL extract.
        subprocess.run([tool, "getid", "-r", str(regional), "r2101875", "-o", str(temp)], check=True)
        self.apply_file(str(temp), locations=True, idx="sparse_mem_array")
        part, south = self.geometry, job.reservoir
        if not part or not south or part.intersects(job.city):
            raise ValueError("Recheck reservoir relations and municipal limits")
        shared = part.boundary.intersection(south.boundary).length
        if shared < .1 or part.intersection(south).area > 1e-10:
            raise ValueError(f"Unmatched water outlines at the regional seam: {shared}")
        if not part.contains(Point(48.971, 53.741)):
            raise ValueError("Missing open water in the westernmost 68° camera view")
        # Do not simplify the shared nodes separately. A gap of even a
        # fraction of a screen pixel can show up as a straight beige bank.
        job.records["bgLand"] = [row for row in job.records["bgLand"] if row[0] != "r2101875"]
        job.add("bgLand", "r2101875", part, "water")
        with regional.open("rb") as src:
            sha = hashlib.file_digest(src, "sha256").hexdigest()
        return {"sourceUrl": WATER_SOURCE, "sha256": sha, "timestamp": date, "relation": "r2101875"}


class Extract(osmium.SimpleHandler):
    def __init__(self, boundaries):
        super().__init__()
        self.records = {layer: [] for layer in LAYERS}
        self.reservoir = None
        self.boundaries = boundaries
        self.city = boundaries[CITY_ID]
        # Keep every real service road and path at the perimeter. Far-away
        # features will only ever be seen at small map scales.
        self.near = self.city.buffer(.038)
        prepare(self.near)
        self.outer = CITY.difference(self.city)
        prepare(self.outer)
        self.rejected = collections.Counter()
        self.addresses = []
        self.footprints = collections.defaultdict(list)
        self.buildings = Buildings()
        self.closed_ways = set()
        self.area_ways = set()
        self.repair = {}

    def add(self, layer, key, geom, kind, name="", **properties):
        if geom.is_empty:
            return
        obj = {k:v for k,v in properties.items() if v is not None and v != ""}
        mode, coords = encode(geom)
        self.records[layer].append([key, kind, name, mode, coords, obj])

    def poi(self, tags, key, point):
        kind = poi_kind(tags)
        if kind:
            self.add("pois", key, point, kind, clean(tags.get("name:ru") or tags.get("name")),
                     subtype=clean(tags.get("amenity") or tags.get("shop") or tags.get("healthcare")))

    def address(self, tags, key, point):
        attrs = attr_address(tags)
        if attrs:
            self.addresses.append((point, key, attrs, address_identity(attrs), False))

    def node(self, node):
        if not node.tags or not node.location.valid():
            return
        if not any(t.k in INTERESTING for t in node.tags):
            return
        if not (BOUNDS[0] < node.location.lon < BOUNDS[2] and BOUNDS[1] < node.location.lat < BOUNDS[3]):
            return
        tags = dict(node.tags)
        point = from_wkb(WKB.create_point(node))
        if not self.city.covers(point):
            return
        if tags.get("building") or tags.get("building:part"):
            self.buildings.counts["nodesWithoutOutline"] += 1
        if not (poi_kind(tags) or "addr:housenumber" in tags):
            return
        key = f"n{node.id}"
        self.poi(tags, key, point)
        self.address(tags, key, point)

    def relation(self, rel):
        self.buildings.relation(rel)

    def way(self, way):
        tags = way.tags
        if tags.get("building") or tags.get("building:part"):
            # pyosmium may reject a self-crossing ring before its area callback
            # can produce WKB. Keep just these raw rings as a lossless fallback.
            try:
                line = from_wkb(WKB.create_linestring(way))
            except (RuntimeError, ValueError):
                self.rejected["missing way nodes"] += 1
            else:
                if self.city.intersects(line):
                    if way.is_closed() and len(line.coords) >= 4:
                        self.closed_ways.add(way.id)
                        if not line.is_simple:
                            self.repair[way.id] = Polygon(line)
                    else:
                        self.buildings.counts["openWays"] += 1
        kind = tags.get("highway")
        if kind not in HIGHWAYS:
            if tags.get("railway") == "rail":
                kind = "rail"
            elif tags.get("waterway") in {"river", "canal", "stream"}:
                kind = "river"
            else:
                return
        if tags.get("area") == "yes":
            return
        try:
            geom = from_wkb(WKB.create_linestring(way))
        except (RuntimeError, ValueError):
            self.rejected["lines"] += 1
            return
        if self.outer.intersects(geom):
            # Do not let a crossing way leak its name to the far bank. Its
            # inner portion is still indexed exactly as in the v2 release.
            near = self.near.intersects(geom)
            if near or kind not in {"service", "track", "path", "footway", "cycleway", "steps"}:
                exterior = geom if self.outer.covers(geom) else self.outer.intersection(geom)
                for j, seg in enumerate(parts(exterior, "LineString")):
                    if not near:
                        seg = seg.simplify(.000083, preserve_topology=False)
                    if len(seg.coords) >= 2:
                        self.add("bgRoads", f"w{way.id}.{j}", seg, kind)
        if not self.city.intersects(geom):
            return
        if not self.city.covers(geom):
            geom = geom.intersection(self.city)
        name = clean(tags.get("name:ru") or tags.get("name"))
        for j, line in enumerate(parts(geom, "LineString")):
            key = f"w{way.id}" + (f".{j}" if j else "")
            self.add("roads", key, line, kind, name, bridge=tags.get("bridge") == "yes" or None,
                     tunnel=tags.get("tunnel") == "yes" or None)
            if kind in BIG_ROADS and name:
                self.add("pois", key, line.interpolate(0.5, normalized=True), "road", name)

    def area(self, area):
        tags = dict(area.tags)
        if not tags.keys() & INTERESTING:
            return
        building, land = tags.get("building") or tags.get("building:part"), land_kind(tags)
        yard = courtyard_kind(tags) if not (building or land) else None
        if not (building or land or yard or "addr:housenumber" in tags or poi_kind(tags)):
            return
        key = ("w" if area.from_way() else "r") + str(area.orig_id())
        try:
            geom = from_wkb(WKB.create_multipolygon(area))
        except (RuntimeError, ValueError):
            if not area.from_way() or area.orig_id() not in self.repair:
                self.rejected["areas"] += 1
                print("Incomplete area:", key, flush=True)
                return
            geom = self.repair[area.orig_id()]
        repaired = not geom.is_valid
        if repaired:
            geom = polygonal(make_valid(geom))
            if geom is None:
                self.rejected["collapsed areas"] += 1
                return
            # Snap crossings to the actual storage grid before encoding.
            geom = set_precision(geom, GRID)
        if geom.is_empty or not CITY.intersects(geom):
            return
        name = clean(tags.get("name:ru") or tags.get("name"))
        # Water and woodland crossing the boundary need continuous outlines:
        # a seam is particularly visible in the Volga. Only the part inside
        # Tolyatti is allowed to supply a place name or an addressable point.
        context = land in {"water", "forest"} and not building
        inside = self.city.intersects(geom)
        if land and not building and not (inside and context) and self.outer.intersects(geom):
            near = self.near.intersects(geom)
            if (near or geom.area > 1e-6) and land != "block":
                outer = geom if self.outer.covers(geom) else self.outer.intersection(geom)
                if not near:
                    outer = outer.simplify(.00010, preserve_topology=True)
                outer = polygonal(outer)
                if outer is not None and not outer.is_empty:
                    self.add("bgLand", key, outer, land)
        if not inside:
            return
        clip = CITY if context else self.city
        if not clip.intersects(geom):
            return
        if building:
            self.buildings.counts["wayAreas" if area.from_way() else "relationAreas"] += 1
            if area.from_way():
                self.area_ways.add(area.orig_id())
            if repaired:
                self.buildings.counts["repaired"] += 1
        if not clip.covers(geom):
            # Never move an adjacent municipality's address into the city by cutting
            # off the outer part of a building or an addressed parcel.
            if (building or "addr:housenumber" in tags) and not self.city.covers(geom.representative_point()):
                if building:
                    self.buildings.counts["outsideByRepresentativePoint"] += 1
                return
            geom = geom.intersection(clip)
            if building:
                self.buildings.counts["clippedAtBoundary"] += 1
        polygons = list(parts(geom, "Polygon"))
        if not polygons:
            return
        geom = polygons[0] if len(polygons) == 1 else unary_union(polygons)
        if context:
            if key == "r2809071" and land == "water":
                self.reservoir = geom
            self.add("land", key, geom, land, name if self.city.intersects(geom) else "")
            if land == "water" and self.city.intersects(geom):
                clipped = geom.intersection(self.city)
                if clipped.area:
                    self.add("pois", key, clipped.representative_point(), "water", name)
            return
        point = geom.representative_point()  # guaranteed within a building, not a random offset
        # Register a building's address only after geometry resolution. An
        # outer ring that is also a multipolygon must not create two results.
        if not building or not self.buildings.collect(key, geom, tags, name, attr_address(tags), repaired):
            self.address(tags, key, point)
        if yard:
            self.add("land", key, geom, yard)
        self.poi(tags, key, point)
        if land and not building:
            self.add("land", key, geom, land, name)

    def finish(self):
        if missing := self.closed_ways - self.area_ways:
            raise ValueError(f"Unassembled closed OSM ways: {sorted(missing)[:20]}")
        for body in self.buildings.finish():
            extra = dict(body.attrs)
            if body.parts:
                extra["parts"] = [[part.key, part.kind, part.name, *encode(part.geom), part.attrs]
                                  for part in body.parts]
            self.add("buildings", body.key, body.geom, body.kind, body.name, **extra)
            for item in (body, *body.parts):
                if "street" not in item.attrs or item.attrs.get("remainder"):
                    continue
                attrs = {k: item.attrs[k] for k in ("street", "number")}
                identity = address_identity(attrs)
                if item is not body and all(body.attrs.get(k) == v for k, v in attrs.items()):
                    continue
                self.footprints[identity].append(item.geom)
                self.addresses.append((item.geom.representative_point(), item.key, attrs, identity, True))
        for rid, name in DISTRICTS.items():
            self.add("districts", f"r{rid}", self.boundaries[rid], "district", name)
        for point, key, attrs, identity, is_building in self.addresses:
            # One address tag per shop in a mall is not dozens of different buildings.
            # Only collapse true containment; a nearby second building stays ambiguous.
            if not is_building and any(g.covers(point) for g in self.footprints[identity]):
                self.buildings.counts["duplicateAddressTags"] += 1
                continue
            for rid, name in DISTRICTS.items():
                if self.boundaries[rid].covers(point):
                    self.add("addresses", key, point, "house", district=name, **attrs)
                    break
        for items in self.records.values():
            items.sort(key=lambda i: i[0])

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path, help="Local Samara Oblast OpenStreetMap PBF file")
    parser.add_argument("--reservoir", type=Path, required=True, help="Local RU-ULY PBF; only r2101875 used")
    parser.add_argument("--osmium", default="osmium", help="Path to osmium-tool")
    parser.add_argument("--extract", type=Path, help="Reuse a prior local extract")
    parser.add_argument("--output", type=Path, default=ROOT / "public/map/togliatti")
    args = parser.parse_args()
    file = osmium.io.Reader(str(args.source))
    timestamp = file.header().get("osmosis_replication_timestamp")
    file.close()
    if not timestamp:
        raise ValueError("Missing OSM snapshot date")
    print("Source timestamp:", timestamp, flush=True)
    with tempfile.TemporaryDirectory() as tmp:
        target = args.extract or Path(tmp) / "togliatti.osm.pbf"
        if not target.is_file():
            subprocess.run([args.osmium, "extract", "-b", ",".join(map(str, BOUNDS)), "--strategy=smart",
                            "-S", "types=multipolygon", "-S", "complete-partial-relations=90",
                            str(args.source), "-o", str(target)], check=True)
        borders = Boundaries().load(target, args.osmium, Path(tmp) / "districts.osm.pbf")
        job = Extract(borders)
        job.apply_file(str(target), locations=True, idx="sparse_mem_array")
        other = Reservoir().load(args.reservoir, timestamp, args.osmium, Path(tmp)/"water.osm.pbf", job)
        job.finish()
    with args.source.open('rb') as src:
        sha = hashlib.file_digest(src, 'sha256').hexdigest()
    meta = {"format": 1, "bbox": BOUNDS, "cityBbox":job.city.bounds, "cityId":f"r{CITY_ID}",
            "source":"OpenStreetMap", "sourceUrl":SOURCE,
            "reservoirContinuation":other,
            "sourcePbfSha256":sha, "date":timestamp[:10], "timestamp":timestamp,
            "attribution":ATTRIBUTION, "url":COPYRIGHT, "license":"ODbL 1.0", "licenseUrl":LICENSE,
            "scale":SCALE, "origin":ORIGIN,
            "buildingAudit":dict(sorted(job.buildings.counts.items())),
            "counts":{k:len(v) for k,v in job.records.items()}}
    payload = json.dumps({"meta":meta, **job.records}, ensure_ascii=False, separators=(",", ":"), allow_nan=False)
    buffer = io.BytesIO()
    with gzip.GzipFile(fileobj=buffer, mode='wb', mtime=0, compresslevel=9, filename="") as gz:
        gz.write(payload.encode("utf-8"))
    data = buffer.getvalue()
    digest = hashlib.sha256(data).hexdigest()
    args.output.mkdir(parents=True, exist_ok=True)
    name = f"togliatti-{digest[:12]}.bin"
    (args.output / name).write_bytes(data)
    descriptor = {"file":name,"bytes":len(data),"sha256":digest,**meta}
    (args.output / "manifest.json").write_text(json.dumps(descriptor, ensure_ascii=False, indent=2)+"\n", encoding="utf-8")
    if args.output == ROOT / "public/map/togliatti":
        short = {k:descriptor[k] for k in ("file","bytes","sha256")}
        (ROOT / "src/map/gis-manifest.js").write_text(
            "// Generated by scripts/map/build_togliatti.py. Public OSM data only.\n"
            "export const dataset = " + json.dumps(short, indent=2) + ";\n", encoding="utf-8")
    print(json.dumps(descriptor, ensure_ascii=False, indent=2))
    print("Skipped incomplete OSM features:", dict(job.rejected))
    print("Remove obsolete generated .bin from the deployment directory manually after validation.")

if __name__ == "__main__":
    main()
