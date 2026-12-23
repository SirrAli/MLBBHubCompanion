import copy
import json
import pathlib
import sys
import unittest

ROOT = pathlib.Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "scripts"))

from matchup_model import build_matchup_edges, collect_pairs  # noqa: E402
from sync_mlbbhub import SyncRejected, validate_bundle  # noqa: E402

DB = json.loads((ROOT / "app/src/main/assets/master_mlbb.json").read_text(encoding="utf-8"))


class ValidateBundle(unittest.TestCase):
    def test_good_data_passes(self):
        validate_bundle(DB, DB, [])
        validate_bundle(DB, {}, ["one-hero"])

    def test_many_failed_pages_are_rejected(self):
        with self.assertRaises(SyncRejected):
            validate_bundle(DB, DB, ["x"] * 40)

    def test_lost_sections_are_rejected(self):
        for key, empty in (("builds", []), ("counterData", {}), ("skills", {}), ("rankStats", {})):
            broken = copy.deepcopy(DB)
            for h in broken["heroes"]:
                h[key] = empty
            with self.subTest(key), self.assertRaises(SyncRejected):
                validate_bundle(broken, DB, [])


class MatchupModel(unittest.TestCase):
    def test_estimates_beat_chance_and_only_fill_gaps(self):
        edges, report = build_matchup_edges(DB["heroes"])
        self.assertGreater(report["heldOutAccuracy"], 0.65)
        measured, guide = collect_pairs(DB["heroes"])
        taken = {frozenset(p) for p in measured.keys() | guide}
        for a, row in edges.items():
            for b, v in row.items():
                self.assertNotIn(frozenset((a, b)), taken)
                self.assertTrue(0.3 <= abs(v) <= 1.5)

    def test_too_little_data_publishes_nothing(self):
        self.assertEqual(build_matchup_edges(DB["heroes"][:10])[0], {})


if __name__ == "__main__":
    unittest.main()
