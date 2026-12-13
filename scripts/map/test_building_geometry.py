"""Offline tests of the source importer, including tags absent in this edition of the PBF."""
import unittest
from collections import Counter

from shapely.geometry import Polygon, box
from shapely.ops import unary_union

from building_geometry import Buildings, building_attrs, measure


class BuildingGeometryTests(unittest.TestCase):
    def test_explicit_units_and_decimals(self):
        for text, value in (("4,5 м", 4.5), ("46.3", 46.3), ("12 m", 12), ("330 cm", 3.3),
                            ("4200 мм", 4.2), ("10 ft", 3.048), ("5' 6\"", 1.6764), ("10′6″", 3.2004)):
            self.assertEqual(measure(text, length=True), value, text)
        self.assertEqual(measure("2,5"), 2.5)
        for text in ("43, литер С", "12;15", "~5", "5-6", "-1", "321", '5\'12"', "0", "nan", "7 floors"):
            self.assertIsNone(measure(text, length=True), text)
        for text in ("3 m", "3 ft", "101", "0", "-2", "7;8"):
            self.assertIsNone(measure(text), text)

    def test_offsets_and_source_aliases(self):
        attrs = building_attrs({"building:part": "yes", "building:part:levels": "2,5",
                                "building:min_levels": "1", "height": "7.5m", "min_height": "3m"}, Counter())
        self.assertEqual((attrs["levels"], attrs["minLevel"], attrs["height"], attrs["minHeight"]),
                         (2.5, 1, 7.5, 3))
        self.assertEqual(attrs["levelsTag"], "building:part:levels")
        self.assertNotIn("minHeight", building_attrs({"height": "3m", "min_height": "4m"}, Counter()))
        self.assertNotIn("levels", building_attrs({"roof:levels": "9", "building:levels:underground": "1"}, Counter()))
        self.assertTrue(building_attrs({"building:levels": "0", "building:levels:underground": "1"}, Counter())["underground"])
        self.assertNotIn("underground", building_attrs({"layer": "-1", "building:levels": "10"}, Counter()))

    def test_holes_remainder_and_disconnected_part(self):
        group = Buildings()
        root = Polygon(box(0,0,10,10).exterior.coords, [box(3,3,7,7).exterior.coords])
        group.collect("r1", root, {"building": "apartments", "building:levels": "9"}, "", {}, False)
        for key in ("w2", "w3"):
            group.collect(key, box(0,0,3,10), {"building:part": "retail", "building:levels": "1"}, "", {}, False)
        group.collect("w4", box(11,0,12,1), {"building:part": "yes"}, "", {}, False)
        outlines = {b.key:b for b in group.finish()}
        self.assertEqual(set(outlines), {"r1", "w4"})
        self.assertEqual(len(outlines["r1"].parts), 2)
        self.assertEqual(group.counts["duplicatePart"], 1)
        self.assertTrue(unary_union([p.geom for p in outlines["r1"].parts]).equals(root))
        self.assertEqual(outlines["r1"].parts[0].kind, "retail")
        self.assertNotIn("levels", outlines["w4"].attrs)

    def test_conflicting_parts_need_review_instead_of_silent_data_loss(self):
        group = Buildings()
        group.collect("w1", box(0,0,5,5), {"building":"yes"}, "", {}, False)
        for i in [2,3]:
            group.collect(f"w{i}", box(i-2,0,i,2), {"building:part":"yes"}, "", {}, False)
        with self.assertRaisesRegex(ValueError, "overlapping"):
            group.finish()


if __name__ == "__main__":
    unittest.main()
