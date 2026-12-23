#!/usr/bin/env python3
"""Collect real MPL games into data/mpl_games.json and count what the pros buy.

The public match pages of mlbbhub.com list both line-ups, the items and the winner of every game of the
current MPL season (Indonesia, Philippines, Malaysia). Games already in the file are kept, so a new season
adds to it. The item counts go into the database for the build engine. Who won never does: that is kept
back to measure the counter picks with (see eval/README.md).
"""

import collections
import datetime
import itertools
import json
import pathlib
import re
import time

ROOT = pathlib.Path(__file__).resolve().parent.parent
GAMES = ROOT / "data/mpl_games.json"
BASE_URL = "https://mlbbhub.com"
RECENT_DAYS = 270       # older builds are from other patches
LANES = ("EXP", "Jungle", "Mid", "Gold", "Roam")
SITE_LANES = {"EXPLANE": "EXP", "JUNGLE": "Jungle", "MIDLANE": "Mid", "GOLDLANE": "Gold", "ROAM": "Roam"}


def item_slug(src: str) -> str:
    slug = pathlib.PurePosixPath(src or "").stem
    # The boots of junglers and roamers carry the blessing in their name.
    return re.sub(r"^(?:ice|flame|bloody)-hunters-|-(?:encourage|favor|conceal|dire-hit)$", "", slug)


def parse_match(text: str, heroes: dict) -> list:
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


def load_games() -> list:
    return json.loads(GAMES.read_text(encoding="utf-8"))["games"] if GAMES.exists() else []


def update_games(session, heroes: list, decode) -> list:
    """Add the matches that are not in the file yet, and return all games."""
    meta = {h["slug"]: h for h in heroes}
    names = {h["name"].lower(): h["slug"] for h in heroes}
    games, links = load_games(), set()
    seen = {g["id"].rsplit("-", 1)[0] for g in games}
    for region in ("id", "ph", "my"):
        for page in ("schedule", "playoffs", "drafts"):
            r = session.get(f"{BASE_URL}/mpl/{region}/{page}", timeout=30)
            links |= set(re.findall(rf"/mpl/{region}/match/[\w-]+", r.text)) if r.status_code == 200 else set()
            time.sleep(0.3)
    fresh = []
    for link in sorted(links):
        region, match = re.fullmatch(r"/mpl/(\w+)/match/([\w-]+)", link).groups()
        if f"{region}-{match}" not in seen:
            fresh += parse_match(decode(session.get(BASE_URL + link, timeout=30).text), names)
            time.sleep(0.3)
    if not fresh:
        return games
    fill_lanes(fresh, meta)
    for g in fresh:
        for p in g["a"] + g["b"]:
            del p["player"]
    games = sorted(games + fresh, key=lambda g: (g["date"], g["id"]))
    save_games(games)
    return games


def save_games(games: list):
    head = {"source": f"{BASE_URL}/mpl match pages (results from the official MPL sites)", "updated": datetime.date.today().isoformat()}
    rows = ",\n".join(json.dumps(g, separators=(",", ":")) for g in games)
    GAMES.parent.mkdir(exist_ok=True)
    GAMES.write_text(json.dumps(head)[:-1] + ', "games": [\n' + rows + "\n]}\n", encoding="utf-8")


def count_items(games: list, items: list) -> dict:
    """Finished six-item builds per hero and lane: {"heroes": {hero: {lane: [builds, {item: times}]}}}."""
    known, newest = {i["slug"] for i in items}, max((g["date"] for g in games), default="")
    if not newest:
        return {}
    since = (datetime.date.fromisoformat(newest) - datetime.timedelta(days=RECENT_DAYS)).isoformat()
    recent, heroes = [g for g in games if g["date"] >= since], {}
    for g in recent:
        for p in g["a"] + g["b"]:
            build = known & set(p["items"])
            if len(build) == 6:
                row = heroes.setdefault(p["hero"], {}).setdefault(p["lane"], [0, collections.Counter()])
                row[0] += 1
                row[1].update(sorted(build))
    return {"source": "MPL", "games": len(recent), "from": min(g["date"] for g in recent), "to": newest, "heroes": heroes}
