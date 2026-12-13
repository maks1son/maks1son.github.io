"""Run: python -m unittest discover -s scripts/map -p 'test_courtyards.py'."""
import unittest
from build_courtyards import courtyard_kind, envelope_tags


class CourtyardTags(unittest.TestCase):
    def test_existing_outdoor_uses_only(self):
        for tags, kind in [
            ({"amenity": "parking"}, "parking"),
            ({"leisure": "playground"}, "playground"),
            ({"leisure": "pitch"}, "pitch"),
            ({"natural": "scrub"}, "scrub"),
            ({"landuse": "grass"}, "grass"),
            ({"landuse": "meadow"}, "grass"),
            ({"landuse": "residential"}, None),
            ({"amenity": "parking_space"}, None),
            ({"leisure": "pitch", "indoor": "yes"}, None),
        ]:
            self.assertEqual(courtyard_kind(tags), kind)

    def test_no_invented_parking(self):
        for extra in [{"location": "underground"}, {"parking": "underground"},
                      {"parking": "multi-storey"}, {"covered": "yes"}, {"level": "1"},
                      {"building:part": "yes"}, {"layer": "-1"}, {"area": "no"}]:
            self.assertIsNone(courtyard_kind({"amenity": "parking", **extra}))

    def test_specific_unambiguous_metadata(self):
        self.assertEqual(envelope_tags({"building:material": "brick", "roof:shape": "hipped",
                                        "roof:material": "metal", "height": "21", "name": "Дом"}),
                         {"material": "brick", "roofShape": "hipped", "roofMaterial": "metal"})
        self.assertFalse(envelope_tags({"building:material": "brick;metal", "roof:shape": "<unknown>",
                                       "roof:material": "unknown", "material": "concrete"}))


if __name__ == "__main__":
    unittest.main()
