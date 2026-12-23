#!/usr/bin/env python3
"""Collect the MPL games that the engine is measured on, into eval/mpl_games.json.

The public match pages of mlbbhub.com list both line-ups, the items and the winner of every game of the
current MPL season (Indonesia, Philippines, Malaysia). Games already in the file are kept, so a new season
adds to it. The engine never reads this file.
"""

import collections
import datetime
import itertools
import json
import pathlib
import re
import sys
import time

ROOT = pathlib.Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "scripts"))
from sync_mlbbhub import BASE_URL, decode_rsc, make_session  # noqa: E402

OUT = ROOT / "eval/mpl_games.json"
DB = ROOT / "app/src/main/assets/master_mlbb.json"
LANES = ("EXP", "Jungle", "Mid", "Gold", "Roam")
SITE_LANES = {"EXPLANE": "EXP", "JUNGLE": "Jungle", "MIDLANE": "Mid", "GOLDLANE": "Gold", "ROAM": "Roam"}


def item_slug(src: str) -> str:
    slug = pathlib.PurePosixPath(src or "").stem
    # The boots of junglers and roamers carry the blessing in their name.
    return re.sub(r"^(?:ice|flame|bloody)-hunters-|-(?:encourage|favor|conceal|dire-hit)$", "", slug)


def parse_match(html: str, heroes: dict) -> list:
    text = decode_rsc(html)
    at = text.find('"detail":{')
    if at < 0:
        return []
    detail, _ = json.JSONDecoder().raw_decode(text, at + len('"detail":'))
    date = re.search(r'"startDate\\*":\\*"(\d{4}-\d\d-\d\d)', text)
    games = []
    for g in detail.get("games") or []:
        sides = {"a": [], "b": []}
        for p in g.get("players") or []:
            hero = heroes.get((p.get("hero") or "").lower())
            side = "a" if p["team"] == g["team_a"] else "b"
            sides[side].append({"hero": hero, "player": p.get("player") or "", "lane": SITE_LANES.get(p.get("lane")),
                                "items": [item_slug(i.get("src")) for i in p.get("items") or []]})
        if any(len(s) != 5 or any(not p["hero"] for p in s) for s in sides.values()) or g.get("winner") not in ("team_a", "team_b"):
            continue
        games.append({"id": f"{detail['region']}-{detail['match_id']}-{g['game']}", "date": date.group(1) if date else "",
                      "teams": [f"{detail['region']} {g['team_a']}", f"{detail['region']} {g['team_b']}"],
                      "blue": {"blue": "a", "red": "b"}.get(g.get("team_a_side")), "winner": g["winner"][-1], **sides})
    return games


def fill_lanes(games: list, meta: dict):
    """Pages leave the lane out for many games. Each player keeps one lane, so infer it from the heroes they play."""
    votes = collections.defaultdict(collections.Counter)
    for g in games:
        for k in "ab":
            for p in g[k]:
                for lane in LANES:
                    votes[g["teams"][k == "b"], p["player"]][lane] += (lane in meta[p["hero"]]["lane"]) + 0.4 * (lane in meta[p["hero"]]["flexLanes"])
    for g in games:
        for k in "ab":
            if {p["lane"] for p in g[k]} == set(LANES):
                continue
            tot = [votes[g["teams"][k == "b"], p["player"]] for p in g[k]]
            share = [{lane: c[lane] / (sum(c.values()) or 1) for lane in LANES} for c in tot]
            hero = [{lane: 0.5 * (lane in meta[p["hero"]]["lane"]) + 0.2 * (lane in meta[p["hero"]]["flexLanes"]) for lane in LANES} for p in g[k]]
            best = max(itertools.permutations(LANES), key=lambda o: sum(share[i][x] + hero[i][x] for i, x in enumerate(o)))
            for p, lane in zip(g[k], best):
                p["lane"] = lane


def main():
    meta = {h["slug"]: h for h in json.loads(DB.read_text(encoding="utf-8"))["heroes"]}
    heroes = {h["name"].lower(): s for s, h in meta.items()}
    kept = {g["id"]: g for g in (json.loads(OUT.read_text())["games"] if OUT.exists() else [])}
    session, links = make_session(), set()
    for region in ("id", "ph", "my"):
        for page in ("schedule", "playoffs", "drafts"):
            links |= set(re.findall(rf"/mpl/{region}/match/[\w-]+", session.get(f"{BASE_URL}/mpl/{region}/{page}", timeout=30).text))
            time.sleep(0.5)
    seen = {i.rsplit("-", 1)[0] for i in kept}
    fresh = []
    for link in sorted(links):
        region, match = re.fullmatch(r"/mpl/(\w+)/match/([\w-]+)", link).groups()
        if f"{region}-{match}" in seen:
            continue
        fresh += parse_match(session.get(BASE_URL + link, timeout=30).text, heroes)
        time.sleep(0.5)
    fill_lanes(fresh, meta)
    games = sorted([*kept.values(), *fresh], key=lambda g: (g["date"], g["id"]))
    for g in games:
        for p in g["a"] + g["b"]:
            p.pop("player", None)
    head = {"source": f"{BASE_URL}/mpl match pages (results from the official MPL sites)", "collected": datetime.date.today().isoformat()}
    OUT.write_text(json.dumps(head)[:-1] + ', "games": [\n' + ",\n".join(json.dumps(g, separators=(",", ":")) for g in games) + "\n]}\n")
    print(f"{len(games)} games, {len(fresh)} new")


if __name__ == "__main__":
    main()
