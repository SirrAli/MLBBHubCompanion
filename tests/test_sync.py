import copy
import json
import pathlib
import sys
import unittest

ROOT = pathlib.Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "scripts"))

from matchup_model import build_matchup_edges, collect_pairs  # noqa: E402
from mpl_games import count_items, fill_lanes, load_games, parse_match  # noqa: E402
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


class MplGames(unittest.TestCase):
    def test_saved_games_are_complete(self):
        known, games = {h["slug"] for h in DB["heroes"]}, load_games()
        self.assertGreater(len(games), 500)
        for g in games:
            for side in "ab":
                self.assertEqual({p["lane"] for p in g[side]}, {"EXP", "Jungle", "Mid", "Gold", "Roam"}, g["id"])
                self.assertTrue(all(p["hero"] in known for p in g[side]), g["id"])

    def test_page_is_read_and_missing_lanes_are_filled(self):
        heroes = {"a": ["terizla", "ling", "yve", "claude", "atlas"], "b": ["yu-zhong", "fanny", "kagura", "karrie", "tigreal"]}
        meta = {h["slug"]: h for h in DB["heroes"]}
        players = [{"team": t.upper(), "player": f"{t}{i}", "hero": meta[s]["name"], "lane": None,
                    "items": [{"src": "/images/items/tough-boots-conceal.webp"}, {"src": "/images/items/ice-hunters-magic-boots.webp"}]}
                   for t, row in heroes.items() for i, s in enumerate(row)]
        detail = {"region": "id", "match_id": "9", "games": [{"game": 1, "team_a": "A", "team_b": "B", "team_a_side": "red", "winner": "team_b", "players": players}]}
        games = parse_match('"startDate":"2026-10-01" "detail":' + json.dumps(detail), {h["name"].lower(): s for s, h in meta.items()})
        fill_lanes(games, meta)
        self.assertEqual((games[0]["id"], games[0]["winner"], games[0]["blue"], games[0]["date"]), ("id-9-1", "b", "b", "2026-10-01"))
        self.assertEqual([p["lane"] for p in games[0]["a"]], ["EXP", "Jungle", "Mid", "Gold", "Roam"])
        self.assertEqual(games[0]["a"][0]["items"], ["tough-boots", "magic-boots"])

    def test_item_counts_leave_out_who_won(self):
        counts = count_items(load_games(), DB["items"])
        self.assertNotIn("winner", json.dumps(counts))
        for lanes in counts["heroes"].values():
            for builds, items in lanes.values():
                self.assertEqual(sum(items.values()), 6 * builds)


if __name__ == "__main__":
    unittest.main()
