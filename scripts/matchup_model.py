"""Estimate hero matchups that MLBBHub has no measured data for.

MLBBHub publishes measured win-rate edges for roughly 11% of hero pairs. This module learns which
kinds of kit beat which (for example mobility into poke) from those pairs plus the written guides, and
predicts the rest. Every run scores itself on pairs it was not trained on, and publishes nothing if it
cannot beat a coin flip by a clear margin.
"""

import re

import numpy as np

RIDGE = 400.0
GUIDE_EDGE = 1.5        # win-rate points assumed for a pair that only a written guide mentions
GUIDE_WEIGHT = 0.5      # written guides count half as much as measured pairs in training
MIN_ACCURACY = 0.57     # held-out share of correct winners needed before anything is published
MIN_EDGE = 0.5          # weaker predictions are close to a coin flip, so they are dropped
MAX_EDGE = 1.5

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
    return out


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
    x = np.array([hero_features(h) for h in heroes], dtype=float)
    x = (x - x.mean(0)) / (x.std(0) + 1e-9)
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
