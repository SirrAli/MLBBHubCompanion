"""Estimate hero matchups that MLBBHub has no measured data for.

MLBBHub publishes measured win-rate edges for roughly 11% of hero pairs. This module learns which
kinds of kit beat which (for example mobility into poke) from those pairs plus the written guides, and
predicts the rest. Every run scores itself on pairs it was not trained on, and publishes nothing if it
cannot beat a coin flip by a clear margin.

Run "python3 scripts/matchup_model.py out.json" to write a copy of the database with fresh estimates.
"""

import collections
import json
import pathlib
import re
import sys

import numpy as np

RIDGE = 400.0
GUIDE_EDGE = 1.5        # win-rate points assumed for a pair that only a written guide mentions
GUIDE_WEIGHT = 0.5      # written guides count half as much as measured pairs in training
MIN_ACCURACY = 0.60     # held-out share of correct winners needed before anything is published
MIN_EDGE = 0.3          # weaker predictions are close to a coin flip, so they are dropped
MAX_EDGE = 1.5
TEXT_TOPICS = 12        # themes found in the skill texts
TEXT_SCALE = 0.7

LANES = ("EXP", "Jungle", "Mid", "Gold", "Roam")
ROLES = ("Tank", "Fighter", "Assassin", "Mage", "Marksman", "Support")
SPECIALTIES = ("Poke", "Burst", "Chase", "Regen", "Magic Damage")
SKILL_PATTERNS = (
    r"recover|heal", r"shield", r"stun|airborne|knock", r"dash|blink|charges|leap",
    r"% of the target|target.s max hp", r"control immun", r"true damage", r"slow",
    r"basic attack", r"suppress(?:es|ing)", r"invisib|conceal|camouflage", r"magic power",
)


def hero_features(hero: dict) -> list:
    text = " ".join((s.get("description") or "") for s in (hero.get("skills") or {}).get("list") or []).lower()
    stats = hero.get("stats") or {}
    out = [(stats.get(k) or 50) / 50 - 1 for k in ("durability", "offense", "controlEffect")]
    out += [float(r in (hero.get("role") or [])) for r in ROLES]
    out += [float(s in (hero.get("specialty") or [])) for s in SPECIALTIES]
    out += [float(bool(re.search(p, text))) for p in SKILL_PATTERNS]
    lanes = (hero.get("lane") or []) + (hero.get("flexLanes") or [])
    out += [float(lane in lanes) for lane in LANES]
    # How the hero does as players get better says a lot about how hard the kit is to answer.
    win, by_rank = float(hero.get("winRate") or 50), (hero.get("rankStats") or {}).get("Win Rate") or {}
    glory, epic = (v if isinstance(v, (int, float)) else win for v in (by_rank.get("mythical_glory"), by_rank.get("epic")))
    out += [glory - epic, win, float(np.log((hero.get("pickRate") or 0) + 0.05))]
    return out


def _standardise(x):
    return (x - x.mean(0)) / (x.std(0) + 1e-9)


def text_topics(heroes: list):
    """Describe every hero by the main themes of all skill texts, without a hand-written word list."""
    def words(text):
        return re.findall(r"[a-z]{3,}", text.lower())

    skills = [(h.get("skills") or {}).get("list") or [] for h in heroes]
    names = {w for h, sk in zip(heroes, skills) for w in words(" ".join([h.get("name") or "", *(s.get("name") or "" for s in sk)]))}
    counts = [collections.Counter(words(" ".join(s.get("description") or "" for s in sk))) for sk in skills]
    seen = collections.Counter(w for c in counts for w in c)
    vocab = sorted(w for w, n in seen.items() if 6 <= n <= 0.75 * len(heroes) and w not in names)
    if len(vocab) <= TEXT_TOPICS:
        return np.zeros((len(heroes), 0))
    tf = np.array([[(1 + np.log(c[w])) * np.log(len(heroes) / seen[w]) if c[w] else 0.0 for w in vocab] for c in counts])
    tf /= np.linalg.norm(tf, axis=1, keepdims=True) + 1e-9
    u = np.linalg.svd(tf - tf.mean(0), full_matrices=False)[0][:, :TEXT_TOPICS]
    return _standardise(u) * TEXT_SCALE


def collect_pairs(heroes: list):
    """Return ({(winner, loser): edge} measured, {(winner, loser)} from guides only)."""
    known = {h["slug"] for h in heroes}
    measured, guide = {}, set()
    for h in heroes:
        cd = h.get("counterData") or {}
        for c in cd.get("thisHeroCounters") or []:
            measured[(h["slug"], c["heroSlug"])] = float(c["advantagePp"])
        for c in cd.get("countersThisHero") or []:
            measured[(c["heroSlug"], h["slug"])] = float(c["advantagePp"])
        written = h.get("counters") or {}
        guide |= {(h["slug"], c.get("heroSlug")) for c in written.get("strongAgainst") or []}
        guide |= {(c.get("heroSlug"), h["slug"]) for c in written.get("weakAgainst") or []}
    measured = {p: v for p, v in measured.items() if v > 0 and p[0] in known and p[1] in known}
    guide = {(a, b) for a, b in guide if a in known and b in known and a != b and (b, a) not in guide
             and (a, b) not in measured and (b, a) not in measured}
    return measured, guide


def _solve(z, y):
    return np.linalg.solve(z.T @ z + RIDGE * np.eye(z.shape[1]), z.T @ y)


def build_matchup_edges(heroes: list):
    """Return ({slug: {other_slug: edge}}, report). A positive edge favours the first hero."""
    measured, guide = collect_pairs(heroes)
    if len(measured) < 200:
        return {}, {"published": 0, "reason": "not enough measured pairs"}

    index = {h["slug"]: i for i, h in enumerate(heroes)}
    x = np.hstack([_standardise(np.array([hero_features(h) for h in heroes], dtype=float)), text_topics(heroes)])
    upper = np.triu_indices(x.shape[1], 1)

    def pair_features(pairs):
        a = x[[index[p[0]] for p in pairs]]
        b = x[[index[p[1]] for p in pairs]]
        # Swapping the two heroes flips the sign, so A-beats-B always means B-loses-to-A.
        return (a[:, upper[0]] * b[:, upper[1]] - a[:, upper[1]] * b[:, upper[0]]) / 3

    m_pairs, g_pairs = sorted(measured), sorted(guide)
    zm, ym = pair_features(m_pairs), np.array([measured[p] for p in m_pairs])
    zg = pair_features(g_pairs) * GUIDE_WEIGHT if g_pairs else np.zeros((0, zm.shape[1]))
    yg = np.full(len(g_pairs), GUIDE_EDGE * GUIDE_WEIGHT)

    held_out = np.zeros(len(m_pairs))
    order = np.random.default_rng(0).permutation(len(m_pairs))
    for fold in np.array_split(order, 10):
        train = np.setdiff1d(order, fold)
        w = _solve(np.vstack([zm[train], zg]), np.concatenate([ym[train], yg]))
        held_out[fold] = zm[fold] @ w
    accuracy = float(np.mean(held_out > 0))
    strong = np.abs(held_out) >= MIN_EDGE
    report = {
        "measuredPairs": len(m_pairs), "guidePairs": len(g_pairs), "heldOutAccuracy": round(accuracy, 3),
        "heldOutAccuracyPublished": round(float(np.mean(held_out[strong] > 0)), 3) if strong.any() else None,
        "published": 0,
    }
    if accuracy < MIN_ACCURACY:
        report["reason"] = "held-out accuracy too low"
        return {}, report

    w = _solve(np.vstack([zm, zg]), np.concatenate([ym, yg]))
    slugs = sorted(index)
    todo = [(a, b) for i, a in enumerate(slugs) for b in slugs[i + 1:]
            if not {(a, b), (b, a)} & (measured.keys() | guide)]
    edges = {}
    for (a, b), v in zip(todo, pair_features(todo) @ w):
        if abs(v) >= MIN_EDGE:
            edges.setdefault(a, {})[b] = round(float(np.clip(v, -MAX_EDGE, MAX_EDGE)), 1)
            report["published"] += 1
    return edges, report


if __name__ == "__main__":
    db_path = pathlib.Path(__file__).resolve().parent.parent / "app/src/main/assets/master_mlbb.json"
    db = json.loads(db_path.read_text(encoding="utf-8"))
    db["matchupEdges"], db["meta"]["matchupModel"] = build_matchup_edges(db["heroes"])
    print(db["meta"]["matchupModel"])
    if len(sys.argv) > 1:
        pathlib.Path(sys.argv[1]).write_text(json.dumps(db, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
