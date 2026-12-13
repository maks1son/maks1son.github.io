"""OSM footprint topology for build_togliatti.py. No appraisal or display heights."""
from build_courtyards import envelope_tags
from collections import Counter, defaultdict
from dataclasses import dataclass, field
import re

from shapely import STRtree, set_precision
from shapely.geometry import Polygon
from shapely.ops import unary_union

GRID = 1e-7
INACTIVE = {"no", "ruins", "construction", "proposed", "demolished", "destroyed", "razed", "collapsed"}
NUMBER = r"(?:\d+(?:[.,]\d+)?|[.,]\d+)"
LENGTH_UNITS = {
    "": 1, "m": 1, "м": 1, "metre": 1, "metres": 1, "meter": 1, "meters": 1,
    "cm": .01, "см": .01, "mm": .001, "мм": .001, "ft": .3048, "feet": .3048,
    "foot": .3048, "'": .3048, "in": .0254, '"': .0254,
}


def measure(value, *, length=False):
    """One explicit positive measurement only. Never take the first number of a list or address."""
    if not value or len(value) > 40:
        return None
    text = value.strip().casefold().replace("′", "'").replace("″", '"').replace(",", ".")
    if length:
        feet = re.fullmatch(r"""(\d+)\s*(?:'|ft)\s*(\d+(?:\.\d+)?)\s*(?:"|in)""", text)
        if feet:
            if float(feet[2]) >= 12:
                return None
            n = int(feet[1]) * .3048 + float(feet[2]) * .0254
        else:
            pair = re.fullmatch(rf"({NUMBER})\s*([^\s\d]*)", text)
            if not pair or pair[2] not in LENGTH_UNITS:
                return None
            n = float(pair[1]) * LENGTH_UNITS[pair[2]]
    else:
        if not re.fullmatch(NUMBER, text):
            return None
        n = float(text)
    n = round(n, 6)
    if 0 < n <= (320 if length else 100):
        return int(n) if n.is_integer() else n
    return None


def tag_kind(value):
    return value if re.fullmatch(r"[a-z0-9_;-]{1,48}", value) else "yes"


def building_attrs(tags, counts):
    """Keep provenance for non-standard spellings; never import a roof or a basement as floors."""
    attrs = {}
    part = tags.get("building:part", "")
    if part and part not in INACTIVE:
        attrs["buildingPart"] = tag_kind(part)
    for field_name, keys in (
        ("height", ("height",)), ("minHeight", ("min_height",)),
        ("levels", ("building:levels", "building:part:levels") if attrs.get("buildingPart") else ("building:levels",)),
        ("minLevel", ("building:min_level", "building:min_levels")),
        ("undergroundLevels", ("building:levels:underground",)),
    ):
        tag = next((k for k in keys if k in tags), None)
        if not tag:
            continue
        value = measure(tags[tag], length=field_name in ("height", "minHeight"))
        if value is None:
            counts[f"ignored:{tag}"] += 1
            continue
        if tag != keys[0]:
            attrs[field_name + "Tag"] = tag
            counts[f"alias:{tag}"] += 1
        attrs[field_name] = value
    for base, top in (("minHeight", "height"), ("minLevel", "levels")):
        if base in attrs and top in attrs and attrs[base] >= attrs[top]:
            del attrs[base]
            attrs.pop(base + "Tag", None)
            counts["inconsistentOffset"] += 1
    if tags.get("location") in {"surface", "underground", "indoor", "outdoor", "overground", "overhead"}:
        attrs["location"] = tags["location"]
    # OSM layer describes relative order. In Tolyatti even ten-storey blocks have layer=-1.
    if (tags.get("location") == "underground" or tags.get("building") == "underground"
            or tags.get("underground") == "yes" or tags.get("parking") == "underground"
            or (tags.get("building:levels") == "0" and "undergroundLevels" in attrs and "height" not in attrs)):
        attrs["underground"] = True
    return attrs


@dataclass(slots=True)
class Body:
    key: str
    geom: object
    kind: str
    name: str
    attrs: dict
    parts: list = field(default_factory=list)


def polygonal(geom):
    """Keep polygon members (including every inner ring); discard only collapsed edges."""
    if geom.is_empty:
        return None
    if geom.geom_type == "Polygon":
        return geom
    if geom.geom_type in {"GeometryCollection", "MultiPolygon"}:
        pieces = [p for child in geom.geoms if (p := polygonal(child)) is not None]
        if pieces:
            return unary_union(pieces) if len(pieces) > 1 else pieces[0]
    return None


def priority(body):
    return ("street" not in body.attrs, "height" not in body.attrs, "levels" not in body.attrs,
            body.kind == "yes", not body.name, body.key)


def _merge_outers(outlines, outers, counts):
    # A multipolygon's separately tagged outer ring would fill its courtyard twice.
    # Require identical shells and a declared role; never treat an inner building as a duplicate.
    for rel, members in sorted(outers.items()):
        root = outlines.get(rel)
        if not root:
            continue
        pieces = root.geom.geoms if root.geom.geom_type == "MultiPolygon" else [root.geom]
        for key in members:
            outer = outlines.get(key)
            if not outer or not any(Polygon(p.exterior).equals(outer.geom) for p in pieces):
                continue
            if (outer.attrs.get("street") and root.attrs.get("street") and
                    (outer.attrs["street"], outer.attrs["number"]) != (root.attrs["street"], root.attrs["number"])):
                raise ValueError(f"Different addresses on duplicate OSM outer {key}/{rel}; review before update")
            for attr, value in outer.attrs.items():
                root.attrs.setdefault(attr, value)
            root.attrs.setdefault("outerIds", []).append(key)
            root.name = root.name or outer.name
            if root.kind == "yes":
                root.kind = outer.kind
            del outlines[key]
            counts["duplicateOuter"] += 1


def _deduplicate(outlines, counts):
    # Equal rings with opposite winding or different first vertices are equal too.
    # Do NOT merge nearby buildings, approximately coincident roofs, or stacked floors.
    seen = {}
    for body in sorted(outlines.values(), key=priority):
        geom_key = (body.geom.normalize().wkb, body.attrs.get("minHeight"), body.attrs.get("minLevel"),
                    body.attrs.get("underground"))
        other = seen.get(geom_key)
        if not other:
            seen[geom_key] = body
            continue
        if any(body.attrs.get(k) and other.attrs.get(k) and body.attrs[k] != other.attrs[k]
               for k in ("street", "number", "height", "levels")):
            raise ValueError(f"Conflicting duplicate OSM footprints: {body.key}/{other.key}")
        other.attrs.setdefault("coincidentIds", []).append(body.key)
        if body.kind != other.kind and body.kind != "yes":
            # A garage and a dwelling are not interchangeable. Never infer one of them from size.
            other.kind = "yes"
            other.attrs["kindConflict"] = True
        del outlines[body.key]
        counts["duplicateFootprint"] += 1


def _split(parent, children, counts):
    root = set_precision(parent.geom, GRID)
    occupied = None
    for child in sorted(children, key=priority):
        geom = set_precision(child.geom, GRID)
        if not root.covers(geom):
            counts["clippedPart"] += 1
        geom = polygonal(geom.intersection(root))
        if geom is None:
            raise ValueError(f"Empty OSM part {child.key}")
        if occupied is not None and geom.intersection(occupied).area > 0:
            previous = next((p for p in parent.parts if p.geom.equals(geom) and
                             all(p.attrs.get(k) == child.attrs.get(k) for k
                                 in ("height", "levels", "minHeight", "minLevel", "buildingPart"))), None)
            if previous:
                previous.attrs.setdefault("coincidentIds", []).append(child.key)
                counts["duplicatePart"] += 1
                continue
            # A future elevated level can legitimately overlap another section. Do not silently
            # cut it away, assign it to the ground or arbitrarily choose the taller one.
            raise ValueError(f"Review overlapping OSM parts in {parent.key}: {child.key}")
        child.geom = geom
        if child.kind == "yes" and not child.attrs.get("kindConflict"):
            child.kind = parent.kind
        child.attrs["parentId"] = parent.key
        parent.parts.append(child)
        occupied = geom if occupied is None else occupied.union(geom)
    remainder = polygonal(root.difference(occupied))
    if remainder is not None:
        attrs = {**parent.attrs, "parentId": parent.key, "remainder": True}
        parent.parts.append(Body(parent.key + ".rest", remainder, parent.kind, parent.name, attrs))
        counts["remainders"] += 1
    rebuilt = unary_union([b.geom for b in parent.parts])
    if not root.symmetric_difference(rebuilt).is_empty:
        raise ValueError(f"Lost OSM geometry while partitioning {parent.key}")
    counts["parentsWithParts"] += 1
    counts["attachedParts"] += len(children)


class Buildings:
    def __init__(self):
        self.items = {}
        self.outers = {}
        self.explicit_parent = {}
        self.counts = Counter()

    def relation(self, rel):
        kind = rel.tags.get("type")
        if kind == "building":
            outlines = [m.type + str(m.ref) for m in rel.members if m.role == "outline"]
            if len(outlines) == 1:
                for m in rel.members:
                    if m.role == "part":
                        self.explicit_parent[m.type + str(m.ref)] = outlines[0]
        elif kind == "multipolygon" and rel.tags.get("building"):
            self.outers["r" + str(rel.id)] = [m.type + str(m.ref) for m in rel.members if m.role in ("", "outer")]

    def collect(self, key, geom, tags, name, address, repaired):
        building = tags.get("building", "")
        part = tags.get("building:part", "")
        if (building in INACTIVE or tags.get("ruins") == "yes" or tags.get("demolished") == "yes"
                or not building and part in INACTIVE):
            self.counts["inactive:" + ("ruins=yes" if tags.get("ruins") == "yes" else building or part)] += 1
            return False
        attrs = building_attrs(tags, self.counts)
        attrs.update(envelope_tags(tags))
        if repaired:
            attrs["repaired"] = True
        kind = tag_kind(building or part)
        if kind == "yes" and tags.get("building:use") in {"commercial", "garages", "industrial", "residential"}:
            kind = tags["building:use"]
            attrs["kindTag"] = "building:use"
        self.items[key] = Body(key, geom, kind, name, {**attrs, **address})
        return True

    def finish(self):
        outlines = {b.key: b for b in self.items.values() if not b.attrs.get("buildingPart")}
        parts = [b for b in self.items.values() if b.attrs.get("buildingPart")]
        self.counts["partCandidates"] = len(parts)
        _merge_outers(outlines, self.outers, self.counts)
        _deduplicate(outlines, self.counts)
        roots = sorted(outlines.values(), key=lambda b: b.key)
        index = STRtree([p.geom for p in roots])
        groups = defaultdict(list)
        for part in parts:
            parent = self.explicit_parent.get(part.key)
            matches = []
            for i in index.query(part.geom, predicate="intersects"):
                candidate = roots[i]
                if parent and candidate.key != parent:
                    continue
                # Allow a sub-metre digitising sliver only, never attach by address or nearest point.
                outside = part.geom.difference(candidate.geom).area
                if outside <= min(part.geom.area * .001, 1 / 7.4e9):
                    matches.append(candidate.key)
            if len(matches) == 1:
                groups[matches[0]].append(part)
                self.counts["explicitParts" if parent else "containedParts"] += 1
            elif matches or parent:
                raise ValueError(f"Review ambiguous OSM part {part.key}: {matches}, relation: {parent}")
            else:
                outlines[part.key] = part  # Real standalone OSM geometry, not an invented parent.
                self.counts["standaloneParts"] += 1
        for key, children in sorted(groups.items()):
            _split(outlines[key], children, self.counts)
        return list(outlines.values())
