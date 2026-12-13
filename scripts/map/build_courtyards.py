"""Public OSM attributes consumed by the local *illustration* layer only.

The main extractor clips these polygons to Tolyatti and retains the original
OSM IDs; a node is NOT turned into a guessed polygon. No tags from free-text
descriptions or unqualified 'material' on a shop/amenity are copied.
"""
FACADE = {
    "brick", "silicate_brick", "stone", "sandstone", "concrete", "cement_block",
    "block", "plaster", "wood", "timber_framing", "metal", "metal_plates",
    "glass", "porcelain_stoneware",
}
ROOF = {
    "metal", "metal_sheet", "concrete", "tar_paper", "slate", "eternit",
    "asphalt_shingle", "asphalt", "roof_tiles", "copper", "zinc", "glass", "grass",
}
SHAPE = {
    "flat", "gabled", "hipped", "half-hipped", "pyramidal", "skillion",
    "gambrel", "mansard", "round", "dome", "onion", "saltbox",
}


def envelope_tags(tags):
    """Only unambiguous single-source values, attached to the very same outline."""
    result = {}
    for tag, key, allowed in (
        ("building:material", "material", FACADE),
        ("roof:material", "roofMaterial", ROOF),
        ("roof:shape", "roofShape", SHAPE),
    ):
        value = tags.get(tag)
        if value in allowed:
            result[key] = value
    return result


def courtyard_kind(tags):
    """Map only existing ground-level surfaces; never infer public access or capacity."""
    if (tags.get("building") or tags.get("building:part") or
            tags.get("location") in {"underground", "indoor", "roof", "rooftop"} or
            tags.get("indoor") == "yes" or tags.get("covered") == "yes" or
            tags.get("underground") == "yes" or tags.get("area") == "no" or
            tags.get("level", "0") != "0" or tags.get("layer", "0") != "0"):
        return None
    if tags.get("amenity") == "parking" and tags.get("parking") in {None, "surface", "street_side", "layby"}:
        return "parking"
    if tags.get("leisure") in {"pitch", "playground"}:
        return tags["leisure"]
    if tags.get("natural") == "scrub":
        return "scrub"
    if tags.get("landuse") in {"grass", "meadow"} or tags.get("natural") == "grassland":
        return "grass"
    return None
