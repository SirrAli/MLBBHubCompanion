#!/usr/bin/env python3
"""
MLBBHub Companion v2.1.0-HD Data & High-Res Offline Asset Sync Script
Scrapes all 134+ MLBB heroes (all 7 tabs: Overview, Builds+Notes+Flex, Matchups+Synergies,
Skills+Combos, Stats by Rank+History, Patches, Lore), all 104 items,
live Tier List, and downloads HD crisp PNG icons (Heroes 220px, Items 160px,
Emblems/Talents/Spells 128px, and ALL ~500+ Hero Skill icons 128px) for 100% sharp
offline rendering on 144Hz displays & Native Floating HUD.
"""

import collections
import concurrent.futures
import datetime
import io
import json
import os
import re
import time
from html import unescape
from urllib.parse import parse_qsl

import requests

from matchup_model import build_matchup_edges
from mpl_games import count_items, load_games, update_games

BASE_URL = "https://mlbbhub.com"
SCHEMA_VERSION = "3.4.0"

RANKS = ("epic", "legend", "mythic", "mythical_honor", "mythical_glory")
RANK_METRICS = {"Win Rate": "winRate", "Pick Rate": "pickRate", "Ban Rate": "banRate"}
RANK_STATS_DAYS = 30

GOLD_NON_MM_ALLOW = {"harith", "lunox", "alice", "ruby", "bane", "freya"}

def sanitize_hero_lanes(slug: str, roles: list, lanes: list, flex_lanes: list):
    r_set = set(roles or [])
    clean_l = [l for l in (lanes or []) if l in ("EXP", "Jungle", "Mid", "Gold", "Roam")]
    clean_f = [l for l in (flex_lanes or []) if l in ("EXP", "Jungle", "Mid", "Gold", "Roam")]
    if slug == "aulus":
        clean_l = [l for l in clean_l if l != "Gold"] or ["Jungle", "EXP"]
        clean_f = [l for l in clean_f if l != "Gold"]
    if "Marksman" not in r_set and slug not in GOLD_NON_MM_ALLOW:
        clean_f = [l for l in clean_f if l != "Gold"]
    return clean_l, clean_f

HEADERS = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
    "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
    "Accept-Language": "en-US,en;q=0.9",
}

def make_session():
    s = requests.Session()
    s.headers.update(HEADERS)
    adapter = requests.adapters.HTTPAdapter(pool_connections=20, pool_maxsize=20, max_retries=3)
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
    hero_slug = h.get("slug") or (fallback_meta.get("slug") if fallback_meta else "")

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
            "notes": b.get("notes") or b.get("summary") or b.get("description") or "",
            "cost": b.get("totalCost") or total_cost,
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

    skills_block = tab.get("skills") or {}
    skills_list = []
    icon_to_local = {}
    for sk_idx, sk in enumerate(skills_block.get("skills") or []):
        if isinstance(sk, dict):
            remote_ico = sk.get("icon", "")
            local_ico = f"icons/skills/{hero_slug}_{sk_idx}.png" if (hero_slug and remote_ico) else ""
            if remote_ico and local_ico:
                icon_to_local[remote_ico] = local_ico
            skills_list.append({
                "name": sk.get("name", ""),
                "type": sk.get("type", ""),
                "description": sk.get("description", ""),
                "cooldown": sk.get("cooldown"),
                "manaCost": sk.get("manaCost"),
                "icon": remote_ico,
                "localIcon": local_ico,
                "tags": sk.get("tags") or [],
            })

    combos_list = []
    for cb in (tab.get("combos") or []):
        if isinstance(cb, dict):
            seq = []
            for s in (cb.get("skillSequence") or []):
                if isinstance(s, dict):
                    ri = s.get("skillIcon", "")
                    seq.append({
                        "skillId": s.get("skillId"),
                        "skillIcon": ri,
                        "localIcon": icon_to_local.get(ri, ""),
                    })
            combos_list.append({
                "type": cb.get("type", ""),
                "title": cb.get("title", ""),
                "description": cb.get("description", ""),
                "skillSequence": seq,
            })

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

    # Only the default look: the page uses its picture as the hero's large art.
    skins = [{"tier": "Default", "hdUrl": sk["hdUrl"]} for sk in (tab.get("skins") or [])
             if isinstance(sk, dict) and sk.get("tier") == "Default" and sk.get("hdUrl")][:1]

    lore_raw = tab.get("lore") or {}
    lore = {
        "backstory": lore_raw.get("backstory", ""),
        "allies": lore_raw.get("allies") or [],
        "rivals": lore_raw.get("rivals") or [],
    }

    stats_history = tab.get("statsHistory") or []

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

    wr_delta = 0.0
    pr_delta = 0.0
    if len(stats_history) >= 2:
        try:
            wr_delta = round(float(h.get("winRate") or 0) - float(stats_history[0].get("winRate") or 0), 2)
            pr_delta = round(float(h.get("pickRate") or 0) - float(stats_history[0].get("pickRate") or 0), 2)
        except Exception:
            pass

    return {
        "slug": hero_slug,
        "name": h.get("name", ""),
        "title": h.get("title", ""),
        "role": h.get("role") or [],
        "specialty": h.get("specialty") or [],
        "lane": sanitize_hero_lanes(hero_slug, h.get("role") or [], h.get("lane") or [], h.get("flexLanes") or [])[0],
        "flexLanes": sanitize_hero_lanes(hero_slug, h.get("role") or [], h.get("lane") or [], h.get("flexLanes") or [])[1],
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
        "rankStats": {},  # filled for all heroes at once by fetch_rank_stats
        "statsHistory": stats_history[-12:],
        "patches": patches[:12],
        "skins": skins,
        "lore": lore,
    }

def builds_match_page(html: str, builds: list) -> bool:
    """Compare the builds read from the page's hidden data with the ones its visitors see.

    Each build card links to the simulator with its whole setup. A page without such links is not judged.
    """
    page = re.sub(r"<script.*?</script>", "", html, flags=re.S)
    start = page.find("Best Builds, Emblems")
    links = re.findall(r'href="/build-simulator\?([^"]+)"', page[start:]) if start != -1 else []
    shown = [dict(parse_qsl(unescape(link))) for link in links[:len(builds)]]
    for card, b in zip(shown, builds):
        emblem = b.get("emblem") or {}
        ours = {
            "items": ",".join(it["slug"] for it in b["items"]),
            "emblem": emblem.get("slug", ""),
            "talents": ",".join(t["slug"] for t in emblem.get("talents") or []),
            "spell": (b.get("spell") or {}).get("slug", ""),
            "blessing": (b.get("blessing") or {}).get("slug", ""),
        }
        if any(card.get(key, "") != value for key, value in ours.items()):
            return False
    return True


def download_hd_png(session, url: str, dest: str, max_px: int = 192, overwrite: bool = False):
    if not overwrite and os.path.exists(dest) and os.path.getsize(dest) > 200:
        return True
    if not url:
        return False
    full_url = url if url.startswith("http") else (BASE_URL + url)
    for attempt in range(2):
        try:
            r = session.get(full_url, timeout=20)
            if r.status_code != 200 or len(r.content) < 60:
                continue
            os.makedirs(os.path.dirname(dest), exist_ok=True)
            try:
                from PIL import Image
                img = Image.open(io.BytesIO(r.content)).convert("RGBA")
                if max(img.size) > max_px:
                    img.thumbnail((max_px, max_px), Image.Resampling.LANCZOS)
                img.save(dest, format="PNG", optimize=True)
                return True
            except Exception:
                with open(dest, "wb") as f:
                    f.write(r.content)
                return True
        except Exception:
            time.sleep(0.3 * (attempt + 1))
    return False


def hero_art_url(hero: dict) -> str:
    """The largest art of a hero's default look. web/ui/dom.js (heroArtUrl) must pick the same address."""
    for skin in hero.get("skins") or []:
        if skin.get("tier") == "Default" and skin.get("hdUrl"):
            return skin["hdUrl"]
    return hero.get("splashArt") or ""


def download_all_art(session, heroes: list, art_dir: str):
    """Make art_dir hold exactly the large art of these heroes. Returns (missing, wanted)."""
    wanted = sorted({u for u in map(hero_art_url, heroes) if u})
    with concurrent.futures.ThreadPoolExecutor(max_workers=12) as ex:
        missing = len(wanted) - sum(ex.map(lambda u: download_art(session, u, art_dir), wanted))
    names = {u.rsplit("/", 1)[-1] for u in wanted}
    for name in os.listdir(art_dir) if os.path.isdir(art_dir) else []:
        if name not in names:  # left over from an older run
            os.remove(os.path.join(art_dir, name))
    return missing, len(wanted)


def download_art(session, url: str, art_dir: str) -> bool:
    """Save the picture exactly as published. The page looks it up by the last part of its address."""
    from PIL import Image
    dest = os.path.join(art_dir, url.rsplit("/", 1)[-1])
    if os.path.exists(dest):
        return True
    for attempt in range(3):
        try:
            r = session.get(url, timeout=30)
            r.raise_for_status()
            Image.open(io.BytesIO(r.content)).load()  # a cut-off file raises here
            os.makedirs(art_dir, exist_ok=True)
            with open(dest, "wb") as f:
                f.write(r.content)
            return True
        except Exception as e:
            error = e
            time.sleep(0.5 * (attempt + 1))
    print(f"::warning::Hero art not downloaded: {url} ({error})")
    return False


def scrape_official_lane_svgs(session, sample_html: str, icons_dir: str = None) -> dict:
    lane_colors = {"exp": "#FFAF4D", "jungle": "#2ECC71", "mid": "#A78BFA", "gold": "#F5C542", "roam": "#38BDF8"}
    lane_svgs = {}
    try:
        css_hrefs = re.findall(r'href=["\']([^"\']+/_next/static/[^"\']+\.css[^"\']*)["\']', sample_html)
        css_blob = ""
        for href in css_hrefs[:6]:
            u = href if href.startswith("http") else (BASE_URL + href)
            try:
                r = session.get(u, timeout=15)
                if r.status_code == 200:
                    css_blob += "\n" + r.text
            except Exception:
                pass
        if not css_blob:
            return lane_svgs
        for lk, col in lane_colors.items():
            m = re.search(rf'\.lane-icon-{lk}\b[^}}]*url\((["\']?)([^)"\']+)\1\)', css_blob, re.S)
            if not m:
                continue
            raw_url = m.group(2).strip()
            svg_text = ""
            if raw_url.startswith("data:image/svg+xml"):
                import urllib.parse, base64
                if ";base64," in raw_url:
                    svg_text = base64.b64decode(raw_url.split(";base64,", 1)[1]).decode("utf-8", errors="ignore")
                elif "," in raw_url:
                    svg_text = urllib.parse.unquote(raw_url.split(",", 1)[1])
            else:
                full_u = raw_url if raw_url.startswith("http") else (BASE_URL + raw_url)
                r2 = session.get(full_u, timeout=15)
                if r2.status_code == 200 and "<svg" in r2.text.lower():
                    svg_text = r2.text
                elif r2.status_code == 200 and icons_dir:
                    download_hd_png(session, full_u, os.path.join(icons_dir, "lanes", f"lane_{lk}.png"), max_px=192, overwrite=True)
            if svg_text and "<svg" in svg_text.lower():
                svg_clean = re.sub(r'\s(?:width|height)=["\'][^"\']*["\']', '', svg_text)
                svg_clean = re.sub(r'fill=(["\'])(?:#000(?:000)?|#fff(?:fff)?|black|white|currentColor)\1', f'fill="{col}"', svg_clean, flags=re.I)
                if 'fill=' not in svg_clean.split('>')[0]:
                    svg_clean = svg_clean.replace("<svg", f'<svg fill="{col}"', 1)
                lane_svgs[lk] = svg_clean.strip()
        if lane_svgs:
            print(f"      Extracted {len(lane_svgs)} official MLBB lane SVGs from mlbbhub.com CSS: {sorted(lane_svgs.keys())}")
    except Exception as e:
        print(f"      Note: official lane SVG extraction skipped ({e}); using 192px HD PNG lane emblems.")
    return lane_svgs

class SyncRejected(RuntimeError):
    """The scraped data looks broken, so the published database must not be replaced."""


def load_previous(paths: list) -> dict:
    for p in paths:
        try:
            with open(p, encoding="utf-8") as f:
                return json.load(f)
        except (OSError, ValueError):
            continue
    return {}


def _coverage(bundle: dict) -> dict:
    heroes = bundle.get("heroes") or []
    return {
        "heroes": len(heroes),
        "items": len(bundle.get("items") or []),
        "heroes with builds": sum(1 for h in heroes if h.get("builds")),
        "heroes with matchup data": sum(1 for h in heroes if (h.get("counterData") or {}).get("countersThisHero")
                                        or (h.get("counterData") or {}).get("thisHeroCounters")),
        "heroes with skills": sum(1 for h in heroes if (h.get("skills") or {}).get("list")),
        "heroes with rank stats": sum(1 for h in heroes if h.get("rankStats")),
    }


def validate_bundle(bundle: dict, previous: dict, failed: list):
    """Raise SyncRejected when a site change or outage would push broken data to every phone."""
    now, before = _coverage(bundle), _coverage(previous)
    if len(failed) > max(5, 0.1 * now["heroes"]):
        raise SyncRejected(f"{len(failed)} hero pages failed to load: {failed[:10]}")
    if now["heroes"] < 100 or now["items"] < 60:
        raise SyncRejected(f"Too little data: {now}")
    for key, old in before.items():
        if old and now[key] < 0.9 * old:
            raise SyncRejected(f"{key} dropped from {old} to {now[key]}")
    # The app puts these straight into its page, as addresses and names of things.
    odd = [slug for slug in _slugs({k: v for k, v in bundle.items() if k != "laneSvgs"}) if not re.fullmatch(r"[a-z0-9-]+", slug)]
    if odd:
        raise SyncRejected(f"Unexpected characters in names: {odd[:5]}")


def _slugs(node):
    if isinstance(node, dict):
        for key, value in node.items():
            if key.lower().endswith("slug") and value:
                yield str(value)
            else:
                yield from _slugs(value)
    elif isinstance(node, list):
        for value in node:
            yield from _slugs(value)


def fetch_rank_stats(session) -> dict:
    """Return {hero slug: {metric: {rank: percent}}}, or raise if any rank is incomplete.

    Hero pages show the last 7 days. After a season reset those hold only the first players back in the top
    ranks, and the picks got much worse with them (see eval/README.md), so ask for 30 days instead.
    """
    stats = {}
    for rank in RANKS:
        r = session.get(f"{BASE_URL}/api/stats", params={"rank": rank, "period": RANK_STATS_DAYS}, timeout=30)
        r.raise_for_status()
        data = r.json()
        heroes = data.get("heroes") or []
        # The site can answer with another period or an old copy when it lacks the one asked for.
        if data.get("rank") != rank or str(data.get("period")) != str(RANK_STATS_DAYS) or data.get("stale") or len(heroes) < 100:
            raise ValueError(f"no usable {RANK_STATS_DAYS}-day numbers for {rank}")
        for h in heroes:
            for metric, key in RANK_METRICS.items():
                stats.setdefault(h["slug"], {}).setdefault(metric, {})[rank] = float(h[key])
    return stats


def set_rank_stats(session, heroes: list, previous_heroes: dict, keep: bool = False) -> bool:
    """Give every hero its numbers by rank. Returns False when the published ones were kept instead."""
    try:
        stats = None if keep else fetch_rank_stats(session)
    except Exception as e:
        print(f"::warning::Numbers by rank could not be read, so the published ones stay: {e}")
        stats = None
    for h in heroes:
        h["rankStats"] = (stats.get(h["slug"]) if stats else (previous_heroes.get(h["slug"]) or {}).get("rankStats")) or {}
    return bool(stats)


def sync_all(out_json_paths: list, icons_dir: str = None, workers: int = 12, strict_art: bool = False,
             keep_rank_stats: bool = False):
    t0 = time.time()
    session = make_session()
    previous = load_previous(out_json_paths)
    previous_heroes = {h.get("slug"): h for h in previous.get("heroes") or []}

    print("[1/5] Fetching /heroes, /items, /tier-list ...")
    heroes_html = session.get(f"{BASE_URL}/heroes", timeout=30).text
    items_html = session.get(f"{BASE_URL}/items", timeout=30).text
    tier_html = session.get(f"{BASE_URL}/tier-list", timeout=30).text

    heroes_meta = parse_heroes_list_html(heroes_html)
    items_list = parse_items_list_html(items_html)
    tier_list = parse_tier_list_html(tier_html)
    official_lane_svgs = {}  # Using exact official in-game MLBB 192px HD lane PNGs bundled in assets/icons/lanes/

    tl_portraits = {}
    for t_arr in tier_list.values():
        if isinstance(t_arr, list):
            for entry in t_arr:
                if isinstance(entry, dict) and entry.get("heroSlug") and entry.get("portrait"):
                    tl_portraits[entry["heroSlug"]] = entry["portrait"]

    print(f"      Found {len(heroes_meta)} heroes, {len(items_list)} items")
    if len(heroes_meta) < 50:
        raise RuntimeError(f"Too few heroes scraped ({len(heroes_meta)}) — aborting.")

    print(f"[2/5] Fetching all {len(heroes_meta)} hero pages (7 tabs + notes + skills) with {workers} workers ...")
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
                    old = previous_heroes.get(slug) or {}
                    if (old.get("skills") or {}).get("list") and not parsed["skills"]["list"]:
                        raise ValueError(f"{slug}: page loaded without its hero data")
                    if not builds_match_page(r.text, parsed["builds"]):
                        print(f"::warning::{slug}: the builds read from the page are not the ones it shows")
                        raise ValueError(f"{slug}: builds do not match the page")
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
                # Yesterday's complete entry is far better than an empty one.
                detailed_heroes.append(previous_heroes.get(meta["slug"]) or {
                    "slug": meta["slug"],
                    "name": meta.get("name", meta["slug"]),
                    "title": meta.get("title", ""),
                    "role": meta.get("role") or [],
                    "specialty": meta.get("specialty") or [],
                    "lane": sanitize_hero_lanes(meta["slug"], meta.get("role") or [], meta.get("lane") or [], [])[0],
                    "flexLanes": sanitize_hero_lanes(meta["slug"], meta.get("role") or [], meta.get("lane") or [], [])[1],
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
    synced_at = datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    fresh_ranks = set_rank_stats(session, detailed_heroes, previous_heroes, keep_rank_stats)

    emblems_map, talents_map, spells_map = {}, {}, {}
    patch_votes = collections.Counter(h["patch"] for h in detailed_heroes if h.get("patch"))
    patch_ver = patch_votes.most_common(1)[0][0] if patch_votes else ""
    for h in detailed_heroes:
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

    # Ensure all 7 standard Emblems + 12 Battle Spells always present for Custom Build Editor
    for slug, name in [
        ("marksman", "Marksman Emblem"), ("assassin", "Assassin Emblem"), ("mage", "Mage Emblem"),
        ("fighter", "Fighter Emblem"), ("tank", "Tank Emblem"), ("support", "Support Emblem"),
        ("common", "Basic Common Emblem"),
    ]:
        emblems_map.setdefault(slug, {"slug": slug, "name": name, "icon": f"/images/emblems/{slug}.webp"})

    for slug, name in [
        ("execute", "Execute"), ("retribution", "Retribution"), ("inspire", "Inspire"),
        ("sprint", "Sprint"), ("revitalize", "Revitalize"), ("aegis", "Aegis"),
        ("petrify", "Petrify"), ("purify", "Purify"), ("flameshot", "Flameshot"),
        ("flicker", "Flicker"), ("arrival", "Arrival"), ("vengeance", "Vengeance"),
    ]:
        spells_map.setdefault(slug, {"slug": slug, "name": name, "icon": f"/images/spells/{slug}.webp"})

    if icons_dir:
        print(f"[3/5] Downloading HD offline PNG pack (Heroes 220px, Items 160px, Emblems/Talents/Spells/Skills 128px) ...")
        jobs = []
        for h in detailed_heroes:
            p_url = h.get("portrait") or h.get("splashArt")
            if p_url:
                jobs.append((p_url, os.path.join(icons_dir, "heroes", f"{h['slug']}.png"), 220))
            for sk_idx, sk in enumerate(h.get("skills", {}).get("list", [])):
                if sk.get("icon"):
                    jobs.append((sk["icon"], os.path.join(icons_dir, "skills", f"{h['slug']}_{sk_idx}.png"), 128))
        for it in items_list:
            jobs.append((it["icon"], os.path.join(icons_dir, "items", f"{it['slug']}.png"), 160))
        for em in emblems_map.values():
            jobs.append((em["icon"], os.path.join(icons_dir, "emblems", f"{em['slug']}.png"), 128))
        for tl in talents_map.values():
            jobs.append((tl["icon"], os.path.join(icons_dir, "talents", f"{tl['slug']}.png"), 128))
        for sp in spells_map.values():
            jobs.append((sp["icon"], os.path.join(icons_dir, "spells", f"{sp['slug']}.png"), 128))

        ok_icons = 0
        with concurrent.futures.ThreadPoolExecutor(max_workers=16) as ex:
            for ok in ex.map(lambda args: download_hd_png(session, *args), jobs):
                if ok:
                    ok_icons += 1
        print(f"      Downloaded/cached {ok_icons}/{len(jobs)} HD PNG icons (including all Hero Skills!)")

        missing, total = download_all_art(session, detailed_heroes, os.path.join(icons_dir, "art"))
        print(f"      Large hero art: {total - missing}/{total}")
        if strict_art and missing:
            raise SyncRejected(f"{missing} of {total} large hero pictures are missing. Run again later.")

    bundle = {
        "meta": {
            "schemaVersion": SCHEMA_VERSION,
            "patch": patch_ver or previous.get("patch") or "",
            "syncedAt": synced_at,
            "rankStatsSyncedAt": synced_at if fresh_ranks else (previous.get("meta") or {}).get("rankStatsSyncedAt"),
            "source": "mlbbhub.com",
            "heroCount": len(detailed_heroes),
            "itemCount": len(items_list),
            "hdIcons": True,
        },
        "patch": patch_ver or previous.get("patch") or "",
        "syncedAt": synced_at,
        "heroCount": len(detailed_heroes),
        "itemCount": len(items_list),
        "heroes": detailed_heroes,
        "items": items_list,
        "emblems": sorted(emblems_map.values(), key=lambda x: x["name"]),
        "talents": sorted(talents_map.values(), key=lambda x: x["name"]),
        "spells": sorted(spells_map.values(), key=lambda x: x["name"]),
        "laneSvgs": official_lane_svgs,
    }

    validate_bundle(bundle, previous, failed)
    try:
        edges, report = build_matchup_edges(detailed_heroes)
        bundle["matchupEdges"] = edges
        bundle["meta"]["matchupModel"] = report
        print(f"      Matchup estimates: {report}")
    except Exception as e:
        print(f"::warning::Matchup estimates skipped: {e}")

    try:
        games = update_games(session, detailed_heroes, decode_rsc)
    except Exception as e:
        print(f"::warning::New MPL games skipped: {e}")
        games = load_games()
    bundle["proItems"] = count_items(games, items_list)
    print(f"      MPL games: {len(games)}")

    print("[4/5] Writing master_mlbb.json ...")
    raw_json = json.dumps(bundle, ensure_ascii=False, separators=(",", ":"))
    for p in out_json_paths:
        os.makedirs(os.path.dirname(os.path.abspath(p)), exist_ok=True)
        with open(p, "w", encoding="utf-8") as f:
            f.write(raw_json)
        print(f"      Wrote {p} ({len(raw_json)/1024:.1f} KB)")

    print(f"[5/5] HD Sync complete in {time.time()-t0:.1f}s! Patch={bundle['patch']} Heroes={len(detailed_heroes)} Items={len(items_list)} Failed={failed}")

if __name__ == "__main__":
    import argparse
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", nargs="+", default=["app/src/main/assets/master_mlbb.json"])
    ap.add_argument("--icons", default="app/src/main/assets/icons")
    ap.add_argument("--no-icons", action="store_true")
    ap.add_argument("--workers", type=int, default=12)
    ap.add_argument("--strict-art", action="store_true", help="fail if any large hero art is missing")
    ap.add_argument("--keep-rank-stats", action="store_true", help="keep the published numbers by rank")
    args = ap.parse_args()
    sync_all(args.out, icons_dir=None if args.no_icons else args.icons, workers=args.workers, strict_art=args.strict_art,
             keep_rank_stats=args.keep_rank_stats)
