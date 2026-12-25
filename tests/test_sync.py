import copy
import json
import pathlib
import sys
import tempfile
import unittest
from unittest import mock

ROOT = pathlib.Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "scripts"))

from matchup_model import build_matchup_edges, collect_pairs  # noqa: E402
from mpl_games import count_items, fill_lanes, load_games, parse_match  # noqa: E402
from sync_mlbbhub import SyncRejected, builds_match_page, download_all_art, download_art, hero_art_url, set_rank_stats, validate_bundle  # noqa: E402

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

    def test_names_that_could_change_the_page_are_rejected(self):
        for key, rows in (("slug", lambda h: h["builds"][0]["items"]), ("heroSlug", lambda h: h["synergies"])):
            broken = copy.deepcopy(DB)
            rows(next(h for h in broken["heroes"] if rows(h)))[0][key] = 'x" onerror="'
            with self.subTest(key), self.assertRaises(SyncRejected):
                validate_bundle(broken, DB, [])


class BuildsMatchPage(unittest.TestCase):
    BUILDS = [{"items": [{"slug": "swift-boots"}, {"slug": "windtalker"}], "emblem": {"slug": "marksman", "talents": [{"slug": "thrill"}]},
               "spell": {"slug": "flicker"}, "blessing": None}]
    PAGE = ('<a href="/build-simulator?items=other">x</a><h2>Best Builds, Emblems</h2><script>"href="/build-simulator?items=hidden"</script>'
            '<a href="/build-simulator?hero=x&amp;items=swift-boots%2Cwindtalker&amp;spell=flicker&amp;emblem=marksman&amp;talents=thrill">')

    def test_the_visible_builds_are_compared(self):
        self.assertTrue(builds_match_page(self.PAGE, self.BUILDS))
        for part in ("windtalker", "flicker", "emblem=marksman", "thrill"):
            with self.subTest(part):
                self.assertFalse(builds_match_page(self.PAGE.replace(part, "emblem=tank" if "=" in part else "other"), self.BUILDS))

    def test_a_page_without_build_links_is_not_judged(self):
        self.assertTrue(builds_match_page("<h2>Best Builds, Emblems</h2>", self.BUILDS))


class RankStats(unittest.TestCase):
    OLD = {"h0": {"rankStats": {"Win Rate": {"mythical_glory": 51.0}}}}

    def heroes_after(self, keep=False, **answer):
        def get(url, params, **_):
            rows = [{"slug": f"h{i}", "winRate": 55, "pickRate": 1, "banRate": 2} for i in range(120)]
            return mock.Mock(json=lambda: {"rank": params["rank"], "period": str(params["period"]), "stale": False, "heroes": rows, **answer})
        heroes = [{"slug": "h0", "rankStats": {}}]
        fresh = set_rank_stats(mock.Mock(get=get), heroes, self.OLD, keep)
        return fresh, heroes[0]["rankStats"]["Win Rate"]["mythical_glory"]

    def test_fresh_numbers_are_used(self):
        self.assertEqual(self.heroes_after(), (True, 55.0))

    def test_published_numbers_stay_when_the_answer_is_not_what_was_asked(self):
        for answer in ({"period": "7"}, {"rank": "all"}, {"stale": True}, {"heroes": []}):
            with self.subTest(answer):
                self.assertEqual(self.heroes_after(**answer), (False, 51.0))

    def test_published_numbers_stay_on_request(self):
        self.assertEqual(self.heroes_after(keep=True), (False, 51.0))


class HeroArt(unittest.TestCase):
    def test_default_look_first_then_the_smaller_art(self):
        event = {"tier": "Common", "hdUrl": "https://x/event.webp"}
        default = {"tier": "Default", "hdUrl": "https://x/default.webp"}
        small = "https://x/small.jpg"
        self.assertEqual(hero_art_url({"skins": [event, default], "splashArt": small}), "https://x/default.webp")
        self.assertEqual(hero_art_url({"skins": [event], "splashArt": small}), small)
        self.assertEqual(hero_art_url({"skins": [{"tier": "Default", "hdUrl": ""}], "splashArt": small}), small)
        self.assertEqual(hero_art_url({}), "")

    def test_the_picture_is_saved_untouched(self):
        original = (ROOT / "app/src/main/assets/icons/lanes/lane_mid.png").read_bytes()
        session = mock.Mock()
        session.get.return_value.content = original
        with tempfile.TemporaryDirectory() as tmp:
            self.assertTrue(download_art(session, "https://x/a/pic.png", tmp))
            self.assertEqual((pathlib.Path(tmp) / "pic.png").read_bytes(), original)

    def test_the_folder_ends_up_with_exactly_the_pictures_in_use(self):
        heroes = [{"skins": [{"tier": "Default", "hdUrl": "https://x/default.png"}]}, {"splashArt": "https://x/gone.png"}]
        good = mock.Mock(content=(ROOT / "app/src/main/assets/icons/lanes/lane_mid.png").read_bytes())
        session = mock.Mock()
        session.get.side_effect = lambda url, **_: mock.Mock(content=b"") if "gone" in url else good
        with tempfile.TemporaryDirectory() as tmp, mock.patch("time.sleep"):
            (pathlib.Path(tmp) / "old.webp").write_bytes(b"x")
            self.assertEqual(download_all_art(session, heroes, tmp), (1, 2))
            self.assertEqual({f.name for f in pathlib.Path(tmp).iterdir()}, {"default.png"})

    def test_a_cut_off_picture_is_not_saved(self):
        session = mock.Mock()
        session.get.return_value.content = (ROOT / "app/src/main/assets/icons/lanes/lane_mid.png").read_bytes()[:900]
        with tempfile.TemporaryDirectory() as tmp, mock.patch("time.sleep"):
            self.assertFalse(download_art(session, "https://x/a/pic.png", tmp))
            self.assertEqual(list(pathlib.Path(tmp).iterdir()), [])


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
