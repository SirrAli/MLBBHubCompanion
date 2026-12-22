#!/usr/bin/env python3
"""
MLBBHub Companion Data & Asset Sync Script
Scrapes all 134+ heroes (all 8 tabs: Overview, Builds+Flex, Matchups+Synergies,
Skills+Combos, Stats by Rank+History, Patches, Skins, Lore), all 104 items,
live Tier List, and downloads compact local WebP icons for offline app & overlay use.
"""

import concurrent.futures
import datetime
import json
import os
import re
import sys
import time
import urllib.parse
import requests

BASE_URL = "https://mlbbhub.com"
HEADERS = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
    "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
    "Accept-Language": "en-US,en;q=0.9",
}

def make_session():
    s = requests.Session()
    s.headers.update(HEADERS)
    adapter = requests.adapters.HTTPAdapter(pool_connections=16, pool_maxsize=16, max_retries=3)
    s.mount("https://", adapter)
    s.mount("http://", adapter)
    return s

def decode_rsc(html: str) -> str:
    chunks = re.findall(r'self\.__next_f\.push\(\[\d+,\s*"((?:[^"\\]|\\.)*)"\]\)', html, re.S)
    parts = []
    for c in chunks:
        try:
            parts.append(json.loads(f'"{c}"'))
        except Exception:
            parts.append(c)
    return "".join(parts)

def parse_rsc_lines(rsc: str) -> dict:
    lines = {}
    cur_id = None
    buf = []
    for line in rsc.splitlines():
        m = re.match(r'^([0-9a-fA-F]+):(.*)', line)
        if m:
            if cur_id is not None:
                lines[cur_id] = "\n".join(buf)
            cur_id = m.group(1)
            buf = [m.group(2)]
        else:
            if cur_id is not None:
                buf.append(line)
    if cur_id is not None:
        lines[cur_id] = "\n".join(buf)
    return lines

def make_resolver(rsc_lines: dict):
    cache = {}
    def get_obj(rid):
        if rid in cache:
            return cache[rid]
        raw = rsc_lines.get(rid)
        if raw is None:
            return None
        if raw.startswith(("{", "[", '"')):
            try:
                val = json.loads(raw)
            except Exception:
                val = raw
        else:
            val = raw
        cache[rid] = val
        return val

    def resolve(node, depth=0):
        if depth > 28:
            return node
        if isinstance(node, str):
            m = re.fullmatch(r'\$L?([0-9a-fA-F]+)', node)
            if m and m.group(1) in rsc_lines:
                return resolve(get_obj(m.group(1)), depth + 1)
            return node
        if isinstance(node, list):
            return [resolve(x, depth + 1) for x in node]
        if isinstance(node, dict):
            return {k: resolve(v, depth + 1) for k, v in node.items()}
        return node
    return resolve

def flatten_text(node) -> str:
    if node is None:
        return ""
    if isinstance(node, (int, float)):
        return str(node)
    if isinstance(node, str):
        if node in ("$", "$undefined") or re.fullmatch(r'\$L?[0-9a-fA-F]+', node):
            return ""
        return node
    if isinstance(node, list):
        if len(node) >= 4 and node[0] == "$":
            tag = node[1]
            props = node[3] if isinstance(node[3], dict) else {}
            if tag in ("svg", "path", "style", "script"):
                return ""
            if "params" in props and isinstance(props["params"], dict):
                if "version" in props["params"]:
                    return f"Patch {props['params']['version']}"
            return flatten_text(props.get("children"))
        return "".join(flatten_text(x) for x in node)
    if isinstance(node, dict):
        return flatten_text(node.get("children"))
    return ""

def find_all_tags(node, tag, out=None):
    if out is None:
        out = []
    if isinstance(node, list):
        if len(node) >= 4 and node[0] == "$" and node[1] == tag:
            out.append(node)
        for x in node:
            find_all_tags(x, tag, out)
    elif isinstance(node, dict):
        for v in node.values():
            find_all_tags(v, tag, out)
    return out

def extract_json_after(s: str, needle: str):
    idx = s.find(needle)
    if idx == -1:
        return None
    start = idx + len(needle) - 1
    try:
        obj, _ = json.JSONDecoder().raw_decode(s, start)
        return obj
    except Exception:
        return None

def clean_undefined(val):
    if val == "$undefined":
        return None
    if isinstance(val, list):
        return [clean_undefined(x) for x in val]
    if isinstance(val, dict):
        return {k: clean_undefined(v) for k, v in val.items() if v != "$undefined"}
    return val

def parse_heroes_list_html(html: str) -> list:
    rsc = decode_rsc(html)
    arr = extract_json_after(rsc, '"heroes":[')
    return clean_undefined(arr) or []

def parse_items_list_html(html: str) -> list:
    rsc = decode_rsc(html)
    arr = extract_json_after(rsc, '"items":[')
    items = clean_undefined(arr) or []
    out = []
    for it in items:
        if not isinstance(it, dict) or not it.get("slug"):
            continue
        out.append({
            "slug": it["slug"],
            "name": it.get("name", it["slug"]),
            "categories": it.get("categories") or [],
            "tier": it.get("tier", 3),
            "shortTag": it.get("shortTag"),
            "cost": it.get("cost", 0),
            "stats": it.get("stats") or {},
            "ability": it.get("ability"),
            "searchText": it.get("searchText") or "",
            "icon": f"/images/items/{it['slug']}.webp",
        })
    return out

def parse_tier_list_html(html: str) -> dict:
    rsc = decode_rsc(html)
    tl = extract_json_after(rsc, '"initialTierList":{')
    return clean_undefined(tl) or {}

def parse_hero_page_html(html: str, fallback_meta: dict = None) -> dict:
    rsc = decode_rsc(html)
    rsc_lines = parse_rsc_lines(rsc)
    resolve = make_resolver(rsc_lines)

    idx_td = rsc.find('"tabData":{')
    fp = None
    if idx_td != -1:
        idx_h = rsc.rfind('{"hero":{', 0, idx_td)
        if idx_h != -1:
            try:
                fp, _ = json.JSONDecoder().raw_decode(rsc, idx_h)
            except Exception:
                fp = None
    if fp is None:
        hero_obj = extract_json_after(rsc, '"hero":{')
        fp = {"hero": hero_obj} if hero_obj else {}

    fp = clean_undefined(fp) or {}
    h = fp.get("hero") or {}
    if not h and fallback_meta:
        h = dict(fallback_meta)

    curated = fp.get("curatedBuilds") or {}
    raw_builds = curated.get("builds") or []
    builds = []
    for b in raw_builds:
        if not isinstance(b, dict):
            continue
        emblem = b.get("emblem") or {}
        talents = []
        for t in (emblem.get("talents") or []):
            if isinstance(t, dict):
                talents.append({
                    "slug": t.get("slug", ""),
                    "name": t.get("name", ""),
                    "bucket": t.get("bucket", "standard"),
                })
        spell = b.get("spell") or {}
        blessing = b.get("blessing")
        if isinstance(blessing, dict):
            blessing = {"slug": blessing.get("slug", ""), "name": blessing.get("name", "")}
        flex_list = []
        for fx in (b.get("flexItems") or []):
            if isinstance(fx, dict):
                fi = fx.get("item") or {}
                fr = fx.get("replace") or {}
                flex_list.append({
                    "item": fi.get("slug", ""),
                    "itemName": fi.get("name", ""),
                    "replace": fr.get("slug", ""),
                    "replaceName": fr.get("name", ""),
                    "trigger": fx.get("trigger", ""),
                })
        items_clean = []
        total_cost = 0
        for it in (b.get("items") or []):
            if isinstance(it, dict):
                c = it.get("cost") or 0
                total_cost += c
                items_clean.append({
                    "slug": it.get("slug", ""),
                    "name": it.get("name", ""),
                    "cost": c,
                    "fixed": bool(it.get("fixed", False)),
                })
        builds.append({
            "slot": b.get("slot", len(builds) + 1),
            "id": b.get("id", f"build-{len(builds)+1}"),
            "name": b.get("name", "Default Build"),
            "roleContext": b.get("roleContext", ""),
            "summary": b.get("summary") or b.get("description") or "",
            "cost": total_cost,
            "items": items_clean,
            "coreItems": [ci.get("slug", "") for ci in (b.get("coreItems") or []) if isinstance(ci, dict)],
            "emblem": {
                "slug": emblem.get("slug", ""),
                "name": emblem.get("name", ""),
                "talents": talents,
            } if emblem else None,
            "spell": {"slug": spell.get("slug", ""), "name": spell.get("name", "")} if spell else None,
            "blessing": blessing,
            "flexItems": flex_list,
        })

    tab = fp.get("tabData") or {}

    # Skills & Combos
    skills_block = tab.get("skills") or {}
    skills_list = []
    for sk in (skills_block.get("skills") or []):
        if isinstance(sk, dict):
            skills_list.append({
                "name": sk.get("name", ""),
                "type": sk.get("type", ""),
                "description": sk.get("description", ""),
                "cooldown": sk.get("cooldown"),
                "manaCost": sk.get("manaCost"),
                "icon": sk.get("icon", ""),
                "tags": sk.get("tags") or [],
            })
    combos_list = []
    for cb in (tab.get("combos") or []):
        if isinstance(cb, dict):
            combos_list.append({
                "type": cb.get("type", ""),
                "title": cb.get("title", ""),
                "description": cb.get("description", ""),
                "skillSequence": [
                    {"skillId": s.get("skillId"), "skillIcon": s.get("skillIcon", "")}
                    for s in (cb.get("skillSequence") or []) if isinstance(s, dict)
                ],
            })

    # Matchups & Synergies
    cd = tab.get("counterData") or {}
    def clean_counter_list(arr):
        res = []
        for c in (arr or []):
            if not isinstance(c, dict):
                continue
            res.append({
                "heroSlug": c.get("heroSlug", ""),
                "heroName": c.get("heroName", ""),
                "advantagePp": round(float(c.get("advantagePp") or 0), 2),
                "winRateByDuration": c.get("winRateByDuration") or {},
                "tip": c.get("tip", ""),
                "role": c.get("role") or [],
                "tier": c.get("tier", ""),
            })
        return res

    synergies = []
    for syn in (tab.get("synergies") or []):
        if isinstance(syn, dict):
            synergies.append({
                "heroSlug": syn.get("heroSlug", ""),
                "heroName": syn.get("heroName", ""),
                "synergyScore": syn.get("synergyScore", 0),
                "reason": syn.get("reason", ""),
            })

    # Skins
    skins = []
    for sk in (tab.get("skins") or []):
        if isinstance(sk, dict):
            skins.append({
                "name": sk.get("name", ""),
                "tier": sk.get("tier", ""),
                "label": sk.get("label"),
                "price": sk.get("price", ""),
                "cardUrl": sk.get("cardUrl", ""),
                "hdUrl": sk.get("hdUrl", ""),
            })

    # Lore
    lore_raw = tab.get("lore") or {}
    lore = {
        "backstory": lore_raw.get("backstory", ""),
        "allies": lore_raw.get("allies") or [],
        "rivals": lore_raw.get("rivals") or [],
    }

    # Stats History
    stats_history = tab.get("statsHistory") or []

    # Rank Stats from statsSeoSlot
    rank_stats = {}
    if fp.get("statsSeoSlot"):
        try:
            stats_tree = resolve(fp.get("statsSeoSlot"))
            tables = find_all_tags(stats_tree, "table")
            if tables:
                tb = tables[0]
                theads = find_all_tags(tb, "thead")
                tbodies = find_all_tags(tb, "tbody")
                rank_cols = []
                if theads:
                    ths = [flatten_text(x).strip() for x in find_all_tags(theads[0], "th")]
                    rank_cols = [c for c in ths[1:] if c]
                if tbodies:
                    for tr in find_all_tags(tbodies[0], "tr"):
                        rth = find_all_tags(tr, "th")
                        metric = flatten_text(rth[0]).strip() if rth else ""
                        tds = find_all_tags(tr, "td")
                        vals = {}
                        for i, td in enumerate(tds):
                            key = td[2] if isinstance(td[2], str) and td[2] else (rank_cols[i] if i < len(rank_cols) else f"col{i}")
                            txt = flatten_text(td).strip()
                            m_num = re.search(r'(\d+(?:\.\d+)?)%', txt)
                            vals[key] = float(m_num.group(1)) if m_num else txt
                        if metric:
                            rank_stats[metric] = vals
        except Exception:
            pass

    # Patch History from patchHistorySlot
    patches = []
    if fp.get("patchHistorySlot"):
        try:
            patch_tree = resolve(fp.get("patchHistorySlot"))
            ols = find_all_tags(patch_tree, "ol")
            if ols:
                for li in (ols[0][3].get("children") or []):
                    if not (isinstance(li, list) and len(li) >= 4 and li[1] == "li"):
                        continue
                    ver_key = li[2] or ""
                    version = ver_key.rsplit("-", 1)[0] if "-" in ver_key else ver_key
                    time_tags = find_all_tags(li, "time")
                    date_str = time_tags[0][3].get("dateTime", "") if time_tags else ""
                    date_label = flatten_text(time_tags[0]).strip() if time_tags else ""
                    sum_tags = find_all_tags(li, "summary")
                    sum_txt = flatten_text(sum_tags[0]).upper() if sum_tags else ""
                    ctype = "ADJUST"
                    for ct in ("NERF", "BUFF", "REVAMP", "NEW", "ADJUST"):
                        if ct in sum_txt:
                            ctype = ct
                            break
                    ps = [flatten_text(p).strip() for p in find_all_tags(li, "p") if flatten_text(p).strip()]
                    sub_lis = [flatten_text(x).strip() for x in find_all_tags(li, "li")[1:] if flatten_text(x).strip()]
                    patches.append({
                        "version": version,
                        "date": date_str or date_label,
                        "type": ctype,
                        "summary": ps[0] if ps else "",
                        "details": (ps[1:] + sub_lis)[:20],
                    })
        except Exception:
            pass

    # Compute WR / PR / BR delta from statsHistory if available
    wr_delta = 0.0
    pr_delta = 0.0
    if len(stats_history) >= 2:
        try:
            wr_delta = round(float(h.get("winRate") or 0) - float(stats_history[0].get("winRate") or 0), 2)
            pr_delta = round(float(h.get("pickRate") or 0) - float(stats_history[0].get("pickRate") or 0), 2)
        except Exception:
            pass

    return {
        "slug": h.get("slug", ""),
        "name": h.get("name", ""),
        "title": h.get("title", ""),
        "role": h.get("role") or [],
        "specialty": h.get("specialty") or [],
        "lane": h.get("lane") or [],
        "flexLanes": h.get("flexLanes") or [],
        "tier": h.get("tier", "B"),
        "difficulty": h.get("difficulty", 2),
        "stats": h.get("stats") or {},
        "winRate": h.get("winRate", 50.0),
        "pickRate": h.get("pickRate", 0.0),
        "banRate": h.get("banRate", 0.0),
        "wrDelta": wr_delta,
        "prDelta": pr_delta,
        "splashArt": h.get("splashArt", ""),
        "portrait": h.get("portrait", ""),
        "overviewLede": h.get("overviewLede", ""),
        "patch": fp.get("patch") or curated.get("currentPatch") or "",
        "buildsPatch": curated.get("patch", ""),
        "buildsReviewed": curated.get("lastReviewed", ""),
        "builds": builds,
        "counters": h.get("counters") or {"strongAgainst": [], "weakAgainst": []},
        "counterData": {
            "countersThisHero": clean_counter_list(cd.get("countersThisHero")),
            "thisHeroCounters": clean_counter_list(cd.get("thisHeroCounters")),
            "gamePhase": cd.get("gamePhase") or {},
        },
        "synergies": synergies,
        "skills": {
            "list": skills_list,
            "upgradePriority": skills_block.get("skillUpgradePriority", ""),
            "priorityTip": skills_block.get("skillPriorityTip", ""),
        },
        "combos": combos_list,
        "rankStats": rank_stats,
        "statsHistory": stats_history[-12:],
        "patches": patches[:12],
        "skins": skins,
        "lore": lore,
    }

def download_icon(session, url: str, dest: str, max_px: int = 96):
    if os.path.exists(dest) and os.path.getsize(dest) > 100:
        return True
    if not url:
        return False
    full_url = url if url.startswith("http") else (BASE_URL + url)
    try:
        r = session.get(full_url, timeout=20)
        if r.status_code != 200 or len(r.content) < 50:
            return False
        os.makedirs(os.path.dirname(dest), exist_ok=True)
        # Try shrinking to compact WebP via Pillow if installed (keeps APK tiny!)
        try:
            from PIL import Image
            import io
            img = Image.open(io.BytesIO(r.content)).convert("RGBA")
            img.thumbnail((max_px, max_px), Image.Resampling.LANCZOS)
            img.save(dest, format="WEBP", quality=82, method=4)
            return True
        except Exception:
            with open(dest, "wb") as f:
                f.write(r.content)
            return True
    except Exception:
        return False

def sync_all(out_json_paths: list, icons_dir: str = None, workers: int = 10):
    t0 = time.time()
    session = make_session()

    print("[1/5] Fetching /heroes, /items, /tier-list ...")
    heroes_html = session.get(f"{BASE_URL}/heroes", timeout=30).text
    items_html = session.get(f"{BASE_URL}/items", timeout=30).text
    tier_html = session.get(f"{BASE_URL}/tier-list", timeout=30).text

    heroes_meta = parse_heroes_list_html(heroes_html)
    items_list = parse_items_list_html(items_html)
    tier_list = parse_tier_list_html(tier_html)

    # Also harvest portraits from tier_list in case any hero page misses one
    tl_portraits = {}
    for t_arr in tier_list.values():
        if isinstance(t_arr, list):
            for entry in t_arr:
                if isinstance(entry, dict) and entry.get("heroSlug") and entry.get("portrait"):
                    tl_portraits[entry["heroSlug"]] = entry["portrait"]

    print(f"      Found {len(heroes_meta)} heroes, {len(items_list)} items, tier groups={list(tier_list.keys())}")
    if len(heroes_meta) < 50:
        raise RuntimeError(f"Too few heroes scraped ({len(heroes_meta)}) — aborting to protect bundle.")

    print(f"[2/5] Fetching all {len(heroes_meta)} hero pages (8 tabs each) with {workers} workers ...")
    detailed_heroes = []
    failed = []

    def fetch_one(meta):
        slug = meta["slug"]
        url = f"{BASE_URL}/heroes/{slug}"
        for attempt in range(3):
            try:
                r = session.get(url, timeout=30)
                if r.status_code == 200 and len(r.text) > 10000:
                    parsed = parse_hero_page_html(r.text, fallback_meta=meta)
                    if not parsed.get("portrait") and slug in tl_portraits:
                        parsed["portrait"] = tl_portraits[slug]
                    if not parsed.get("slug"):
                        parsed["slug"] = slug
                    return parsed
            except Exception:
                pass
            time.sleep(0.8 * (attempt + 1))
        return None

    with concurrent.futures.ThreadPoolExecutor(max_workers=workers) as ex:
        futs = {ex.submit(fetch_one, m): m for m in heroes_meta}
        done_cnt = 0
        for fut in concurrent.futures.as_completed(futs):
            meta = futs[fut]
            res = fut.result()
            done_cnt += 1
            if res:
                detailed_heroes.append(res)
            else:
                failed.append(meta["slug"])
                # Fallback to minimal entry so roster never drops a hero
                detailed_heroes.append({
                    "slug": meta["slug"],
                    "name": meta.get("name", meta["slug"]),
                    "title": meta.get("title", ""),
                    "role": meta.get("role") or [],
                    "specialty": meta.get("specialty") or [],
                    "lane": meta.get("lane") or [],
                    "flexLanes": [],
                    "tier": meta.get("tier", "B"),
                    "difficulty": meta.get("difficulty", 2),
                    "stats": {},
                    "winRate": meta.get("winRate", 50.0),
                    "pickRate": meta.get("pickRate", 0.0),
                    "banRate": meta.get("banRate", 0.0),
                    "wrDelta": 0.0,
                    "prDelta": 0.0,
                    "splashArt": meta.get("splashArt", ""),
                    "portrait": tl_portraits.get(meta["slug"], ""),
                    "overviewLede": "",
                    "patch": "",
                    "builds": [],
                    "counters": {"strongAgainst": [], "weakAgainst": []},
                    "counterData": {"countersThisHero": [], "thisHeroCounters": [], "gamePhase": {}},
                    "synergies": [],
                    "skills": {"list": [], "upgradePriority": "", "priorityTip": ""},
                    "combos": [],
                    "rankStats": {},
                    "statsHistory": [],
                    "patches": [],
                    "skins": [],
                    "lore": {"backstory": "", "allies": [], "rivals": []},
                })
            if done_cnt % 25 == 0 or done_cnt == len(heroes_meta):
                print(f"      Progress: {done_cnt}/{len(heroes_meta)} heroes (failed={len(failed)})")

    detailed_heroes.sort(key=lambda x: x["name"].lower())

    # Collect unique emblems, talents, spells discovered across builds
    emblems_map, talents_map, spells_map = {}, {}, {}
    patch_ver = ""
    for h in detailed_heroes:
        if h.get("patch") and not patch_ver:
            patch_ver = h["patch"]
        for b in h.get("builds", []):
            em = b.get("emblem") or {}
            if em.get("slug"):
                emblems_map[em["slug"]] = {"slug": em["slug"], "name": em.get("name", em["slug"]), "icon": f"/images/emblems/{em['slug']}.webp"}
                for t in em.get("talents", []):
                    if t.get("slug"):
                        talents_map[t["slug"]] = {"slug": t["slug"], "name": t.get("name", t["slug"]), "bucket": t.get("bucket", "standard"), "icon": f"/images/talents/{t['slug']}.webp"}
            sp = b.get("spell") or {}
            if sp.get("slug"):
                spells_map[sp["slug"]] = {"slug": sp["slug"], "name": sp.get("name", sp["slug"]), "icon": f"/images/spells/{sp['slug']}.webp"}

    # Ensure core Battle Spells always present
    core_spells = [
        ("execute", "Execute"), ("retribution", "Retribution"), ("inspire", "Inspire"),
        ("sprint", "Sprint"), ("revitalize", "Revitalize"), ("aegis", "Aegis"),
        ("petrify", "Petrify"), ("purify", "Purify"), ("flameshot", "Flameshot"),
        ("flicker", "Flicker"), ("arrival", "Arrival"), ("vengeance", "Vengeance"),
    ]
    for slug, name in core_spells:
        spells_map.setdefault(slug, {"slug": slug, "name": name, "icon": f"/images/spells/{slug}.webp"})

    # [3/5] Download compact local WebP icons if icons_dir provided
    if icons_dir:
        print(f"[3/5] Downloading compact local icons into {icons_dir} ...")
        jobs = []
        for h in detailed_heroes:
            p_url = h.get("portrait") or h.get("splashArt")
            if p_url:
                jobs.append((p_url, os.path.join(icons_dir, "heroes", f"{h['slug']}.webp"), 96))
        for it in items_list:
            jobs.append((it["icon"], os.path.join(icons_dir, "items", f"{it['slug']}.webp"), 80))
        for em in emblems_map.values():
            jobs.append((em["icon"], os.path.join(icons_dir, "emblems", f"{em['slug']}.webp"), 64))
        for tl in talents_map.values():
            jobs.append((tl["icon"], os.path.join(icons_dir, "talents", f"{tl['slug']}.webp"), 64))
        for sp in spells_map.values():
            jobs.append((sp["icon"], os.path.join(icons_dir, "spells", f"{sp['slug']}.webp"), 64))

        ok_icons = 0
        with concurrent.futures.ThreadPoolExecutor(max_workers=12) as ex:
            for ok in ex.map(lambda args: download_icon(session, *args), jobs):
                if ok:
                    ok_icons += 1
        print(f"      Downloaded/cached {ok_icons}/{len(jobs)} compact WebP icons")

    bundle = {
        "schemaVersion": 1,
        "patch": patch_ver or "2.2.38",
        "syncedAt": datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "source": "mlbbhub.com",
        "heroCount": len(detailed_heroes),
        "itemCount": len(items_list),
        "heroes": detailed_heroes,
        "items": items_list,
        "emblems": sorted(emblems_map.values(), key=lambda x: x["name"]),
        "talents": sorted(talents_map.values(), key=lambda x: x["name"]),
        "spells": sorted(spells_map.values(), key=lambda x: x["name"]),
    }

    print("[4/5] Writing bundle JSON ...")
    raw_json = json.dumps(bundle, ensure_ascii=False, separators=(",", ":"))
    for p in out_json_paths:
        os.makedirs(os.path.dirname(os.path.abspath(p)), exist_ok=True)
        with open(p, "w", encoding="utf-8") as f:
            f.write(raw_json)
        print(f"      Wrote {p} ({len(raw_json)/1024:.1f} KB)")

    print(f"[5/5] Sync complete in {time.time()-t0:.1f}s! Patch={bundle['patch']} Heroes={len(detailed_heroes)} Items={len(items_list)} Failed={failed}")

if __name__ == "__main__":
    import argparse
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", nargs="+", default=["data/mlbb_bundle.json", "app/src/main/assets/web/data/mlbb_bundle.json"])
    ap.add_argument("--icons", default="app/src/main/assets/web/icons")
    ap.add_argument("--no-icons", action="store_true")
    ap.add_argument("--workers", type=int, default=10)
    args = ap.parse_args()
    sync_all(args.out, icons_dir=None if args.no_icons else args.icons, workers=args.workers)
