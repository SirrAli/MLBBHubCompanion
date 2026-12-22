/* MLBBHub Smart Draft, Counter & Build Engine v1.0.0 */
window.MLBBEngine = (function () {
  const LANES = ["EXP", "Jungle", "Mid", "Gold", "Roam"];
  const BOOTS_SLUGS = new Set([
    "swift-boots", "tough-boots", "warrior-boots", "magic-boots",
    "arcane-boots", "demon-boots", "rapid-boots"
  ]);
  const LIFEBANE_SLUGS = new Set(["sea-halberd", "glowing-wand", "dominance-ice"]);
  const ARMOR_BUSTER_SLUGS = new Set(["malefic-gun", "malefic-roar"]);
  const CRIT_CORE_SLUGS = new Set(["berserkers-fury", "haass-claws", "great-dragon-spear"]);
  const JUNGLE_BLESSINGS = [
    { slug: "ice-retribution", name: "Ice Retribution" },
    { slug: "flame-retribution", name: "Flame Retribution" },
    { slug: "bloody-retribution", name: "Bloody Retribution" }
  ];
  const ROAM_BLESSINGS = [
    { slug: "conceal", name: "Conceal" },
    { slug: "encourage", name: "Encourage" },
    { slug: "favor", name: "Favor" },
    { slug: "dire-hit", name: "Dire Hit" }
  ];

  // Self-sufficient Gold Laners that survive 1v2 pressure when Roam rotates across the map
  const SAFE_1V2_GOLD = new Set([
    "brody", "clint", "beatrix", "claude", "melissa", "harith",
    "granger", "moskov", "karrie", "bruno", "wanwan", "ixia", "lunox", "obsidia"
  ]);
  const VULNERABLE_1V2_GOLD = new Set(["layla", "miya", "hanabi", "lesley", "popol-and-kupa"]);

  // Known high-sustain / heal / shield threat heroes
  const HEAL_SHIELD_HEROES = new Set([
    "estes", "angela", "floryn", "rafaela", "mathilda", "minotaur", "diggie", "lolita",
    "uranus", "esmeralda", "yu-zhong", "ruby", "alice", "alpha", "thamuz", "cici",
    "fredrinn", "hylos", "alucard", "balmond", "terizla", "lapu-lapu", "dyrroth",
    "khaleed", "x-borg", "lukas", "suyou", "kalea", "gatotkaca", "belerick", "hanabi", "freya"
  ]);
  // Known Magic DPS (Radiant Armor) vs Magic Burst (Athena's Shield)
  const MAGIC_DPS_HEROES = new Set([
    "change", "chang-e", "yve", "zhask", "kimmy", "natan", "harith", "lunox",
    "cyclops", "valir", "gord", "zhuxin", "alice", "esmeralda", "lylia", "odette", "julian", "aamon"
  ]);
  const MAGIC_BURST_HEROES = new Set([
    "eudora", "kagura", "kadita", "aurora", "pharsa", "vale", "veera", "vexana",
    "novaria", "xavier", "cecilion", "gusion", "karina", "selena", "harley", "joy", "valentina", "luo-yi"
  ]);
  // Known high Attack Speed / Basic Attack threats (Chastise Pauldron / Blade Armor)
  const AS_BASIC_HEROES = new Set([
    "miya", "moskov", "claude", "karrie", "wanwan", "melissa", "hanabi", "layla",
    "bruno", "natan", "irithel", "sun", "argus", "zilong", "freya", "masha", "roger", "aulus", "ling", "obsidia"
  ]);

  let bundle = null;
  let heroMap = {};
  let itemMap = {};

  function setBundle(data) {
    bundle = data;
    heroMap = {};
    itemMap = {};
    (data.heroes || []).forEach(h => { heroMap[h.slug] = h; });
    (data.items || []).forEach(it => { itemMap[it.slug] = it; });
  }

  function getBundle() { return bundle; }
  function getHero(slug) { return heroMap[slug] || null; }
  function getItem(slug) { return itemMap[slug] || null; }

  function heroIconUrl(h) {
    if (!h) return "";
    return "icons/heroes/" + h.slug + ".webp";
  }
  function heroFallbackUrl(h) {
    if (!h) return "";
    return h.portrait || h.splashArt || "";
  }
  function itemIconUrl(slug) {
    return "icons/items/" + slug + ".webp";
  }
  function itemFallbackUrl(slug) {
    return "https://mlbbhub.com/images/items/" + slug + ".webp";
  }
  function emblemIconUrl(slug) {
    return "icons/emblems/" + slug + ".webp";
  }
  function emblemFallbackUrl(slug) {
    return "https://mlbbhub.com/images/emblems/" + slug + ".webp";
  }
  function talentIconUrl(slug) {
    return "icons/talents/" + slug + ".webp";
  }
  function talentFallbackUrl(slug) {
    return "https://mlbbhub.com/images/talents/" + slug + ".webp";
  }
  function spellIconUrl(slug) {
    return "icons/spells/" + slug + ".webp";
  }
  function spellFallbackUrl(slug) {
    return "https://mlbbhub.com/images/spells/" + slug + ".webp";
  }

  function imgTag(primary, fallback, cls, alt) {
    const safeAlt = (alt || "").replace(/"/g, "&quot;");
    const safeFb = (fallback || "").replace(/'/g, "\\'");
    return `<img src="${primary}" class="${cls || ""}" alt="${safeAlt}" loading="lazy" onerror="if(!this.dataset.fb&&'${safeFb}'){this.dataset.fb=1;this.src='${safeFb}';}else{this.style.opacity='0.25';}" />`;
  }

  function getGloryWinRate(hero) {
    try {
      const v = hero.rankStats && hero.rankStats["Win Rate"] && hero.rankStats["Win Rate"]["mythical_glory"];
      if (typeof v === "number" && !isNaN(v)) return v;
    } catch (e) {}
    return typeof hero.winRate === "number" ? hero.winRate : 50.0;
  }

  function getHeroLanes(hero) {
    const out = new Set();
    (hero.lane || []).forEach(l => out.add(l));
    (hero.flexLanes || []).forEach(l => out.add(l));
    if (out.size === 0) {
      const roles = hero.role || [];
      if (roles.includes("Marksman")) out.add("Gold");
      if (roles.includes("Mage")) out.add("Mid");
      if (roles.includes("Assassin")) out.add("Jungle");
      if (roles.includes("Fighter")) out.add("EXP");
      if (roles.includes("Tank") || roles.includes("Support")) out.add("Roam");
    }
    return Array.from(out);
  }

  function isMagicHero(hero) {
    if (!hero) return false;
    const roles = hero.role || [];
    const spec = (hero.specialty || []).join(" ").toLowerCase();
    if (roles.includes("Mage") || spec.includes("magic")) return true;
    if (MAGIC_DPS_HEROES.has(hero.slug) || MAGIC_BURST_HEROES.has(hero.slug)) return true;
    return false;
  }

  function isTankOrSupport(hero) {
    if (!hero) return false;
    const roles = hero.role || [];
    return roles[0] === "Tank" || roles[0] === "Support";
  }

  function analyzeEnemies(enemies, fedMap) {
    const info = {
      count: 0,
      tanks: 0,
      healers: 0,
      magicBurst: 0,
      magicDps: 0,
      physBurst: 0,
      asBasic: 0,
      heavyCC: 0,
      fedPhys: false,
      fedMagic: false,
      fedTank: false,
      fedHealer: false,
      tags: []
    };
    (enemies || []).forEach(slug => {
      const h = getHero(slug);
      if (!h) return;
      info.count++;
      const fed = !!(fedMap && fedMap[slug]);
      const w = fed ? 1.8 : 1.0;
      const roles = h.role || [];
      const spec = (h.specialty || []).join(" ").toLowerCase();
      const dur = (h.stats && h.stats.durability) || 0;
      const cc = (h.stats && h.stats.controlEffect) || 0;

      const tanky = roles.includes("Tank") || dur >= 70 || (roles.includes("Fighter") && dur >= 55);
      if (tanky) { info.tanks += w; if (fed) info.fedTank = true; }

      const healer = HEAL_SHIELD_HEROES.has(slug) || spec.includes("regen") || spec.includes("guard") || spec.includes("shield");
      if (healer) { info.healers += w; if (fed) info.fedHealer = true; }

      const mBurst = MAGIC_BURST_HEROES.has(slug) || (roles.includes("Mage") && spec.includes("burst"));
      const mDps = MAGIC_DPS_HEROES.has(slug) || (roles.includes("Mage") && !mBurst);
      if (mBurst) { info.magicBurst += w; if (fed) info.fedMagic = true; }
      else if (mDps || spec.includes("magic")) { info.magicDps += w; if (fed) info.fedMagic = true; }

      const pBurst = (roles.includes("Assassin") && !mBurst && !mDps) || (roles.includes("Fighter") && spec.includes("burst")) || (roles.includes("Marksman") && spec.includes("burst"));
      if (pBurst) { info.physBurst += w; if (fed) info.fedPhys = true; }

      if (AS_BASIC_HEROES.has(slug) || roles.includes("Marksman")) {
        info.asBasic += w;
        if (fed) info.fedPhys = true;
      }

      if (cc >= 65 || spec.includes("crowd control") || spec.includes("control")) {
        info.heavyCC += w;
      }
    });

    if (info.healers >= 1.5 || info.fedHealer) info.tags.push("Anti-Heal Needed");
    if (info.tanks >= 2 || info.fedTank) info.tags.push("Heavy Frontline");
    if (info.magicBurst >= 1.5 || info.fedMagic) info.tags.push("Magic Burst Threat");
    if (info.magicDps >= 1.5) info.tags.push("Magic DPS Threat");
    if (info.physBurst >= 1.5 || info.fedPhys) info.tags.push("Physical Dive/Burst");
    if (info.heavyCC >= 2) info.tags.push("Heavy CC");
    return info;
  }

  function inferFallbackBuild(hero, lane) {
    const roles = hero.role || [];
    const magic = isMagicHero(hero);
    const laneEff = lane || (hero.lane && hero.lane[0]) || "Gold";
    if (roles.includes("Marksman")) {
      return {
        id: "auto-mm", name: "Default Marksman Path", roleContext: laneEff,
        items: ["swift-boots", "windtalker", "berserkers-fury", "haass-claws", "malefic-gun", "rose-gold-meteor"],
        coreItems: ["windtalker", "berserkers-fury", "haass-claws"],
        emblem: { slug: "marksman", name: "Marksman Emblem", talents: [
          { slug: "fatal", name: "Fatal" }, { slug: "bargain-hunter", name: "Bargain Hunter" }, { slug: "quantum-charge", name: "Quantum Charge" }
        ]},
        spell: { slug: laneEff === "Jungle" ? "retribution" : "flicker", name: laneEff === "Jungle" ? "Retribution" : "Flicker" },
        blessing: null, flexItems: []
      };
    }
    if (magic && !roles.includes("Tank")) {
      return {
        id: "auto-mage", name: "Default Magic Path", roleContext: laneEff,
        items: ["arcane-boots", "glowing-wand", "lightning-truncheon", "holy-crystal", "divine-glaive", "blood-wings"],
        coreItems: ["glowing-wand", "holy-crystal", "divine-glaive"],
        emblem: { slug: "mage", name: "Mage Emblem", talents: [
          { slug: "rupture", name: "Rupture" }, { slug: "weapons-master", name: "Weapons Master" }, { slug: "lethal-ignition", name: "Lethal Ignition" }
        ]},
        spell: { slug: laneEff === "Jungle" ? "retribution" : "flicker", name: laneEff === "Jungle" ? "Retribution" : "Flicker" },
        blessing: null, flexItems: []
      };
    }
    if (roles.includes("Tank") || roles.includes("Support")) {
      return {
        id: "auto-tank", name: "Default Roam/Tank Path", roleContext: laneEff,
        items: ["tough-boots", "dominance-ice", "antique-cuirass", "athenas-shield", "immortality", "guardian-helmet"],
        coreItems: ["dominance-ice", "antique-cuirass", "athenas-shield"],
        emblem: { slug: "tank", name: "Tank Emblem", talents: [
          { slug: "vitality", name: "Vitality" }, { slug: "tenacity", name: "Tenacity" }, { slug: "concussive-blast", name: "Concussive Blast" }
        ]},
        spell: { slug: "flicker", name: "Flicker" },
        blessing: laneEff === "Roam" ? ROAM_BLESSINGS[0] : null, flexItems: []
      };
    }
    if (roles.includes("Assassin")) {
      return {
        id: "auto-assn", name: "Default Assassin Path", roleContext: laneEff,
        items: ["magic-boots", "hunter-strike", "blade-of-the-heptaseas", "malefic-roar", "blade-of-despair", "rose-gold-meteor"],
        coreItems: ["hunter-strike", "malefic-roar", "blade-of-despair"],
        emblem: { slug: "assassin", name: "Assassin Emblem", talents: [
          { slug: "thrill", name: "Thrill" }, { slug: "seasoned-hunter", name: "Seasoned Hunter" }, { slug: "lethal-ignition", name: "Lethal Ignition" }
        ]},
        spell: { slug: laneEff === "Jungle" ? "retribution" : "execute", name: laneEff === "Jungle" ? "Retribution" : "Execute" },
        blessing: laneEff === "Jungle" ? JUNGLE_BLESSINGS[0] : null, flexItems: []
      };
    }
    return {
      id: "auto-fighter", name: "Default Fighter Path", roleContext: laneEff,
      items: ["tough-boots", "war-axe", "brute-force-breastplate", "queens-wings", "malefic-roar", "immortality"],
      coreItems: ["war-axe", "brute-force-breastplate", "queens-wings"],
      emblem: { slug: "fighter", name: "Fighter Emblem", talents: [
        { slug: "thrill", name: "Thrill" }, { slug: "festival-of-blood", name: "Festival of Blood" }, { slug: "brave-smite", name: "Brave Smite" }
      ]},
      spell: { slug: laneEff === "Jungle" ? "retribution" : "vengeance", name: laneEff === "Jungle" ? "Retribution" : "Vengeance" },
      blessing: null, flexItems: []
    };
  }

  // Strictly enforce MLBB item constraints on a 6-item slug array
  function enforceMlbbRules(slugs, lockedSet, reasons) {
    const out = [];
    const seen = new Set();
    let hasBoots = false;
    let hasLifebane = false;
    let hasArmorBuster = false;
    const hasGoldenStaff = slugs.includes("golden-staff");

    for (let s of slugs) {
      if (!s || seen.has(s)) continue;
      if (BOOTS_SLUGS.has(s)) {
        if (hasBoots) continue;
        hasBoots = true;
      }
      if (LIFEBANE_SLUGS.has(s)) {
        if (hasLifebane) {
          reasons.push(`Removed duplicate Lifebane (${(getItem(s)?.name) || s})`);
          continue;
        }
        hasLifebane = true;
      }
      if (ARMOR_BUSTER_SLUGS.has(s)) {
        if (hasArmorBuster) {
          reasons.push(`Removed duplicate Armor Buster (${(getItem(s)?.name) || s})`);
          continue;
        }
        hasArmorBuster = true;
      }
      if (hasGoldenStaff && CRIT_CORE_SLUGS.has(s) && !lockedSet.has(s)) {
        reasons.push(`Golden Staff guard: avoided Crit conflict (${(getItem(s)?.name) || s})`);
        s = "demon-hunter-sword";
        if (seen.has(s)) s = "corrosion-scythe";
        if (seen.has(s)) continue;
      }
      seen.add(s);
      out.push(s);
    }
    return out.slice(0, 6);
  }

  function computeSmartBuild(opts) {
    const { heroSlug, lane, enemies, fedMap, safeLane1v2, customBuilds, selectedBuildId } = opts;
    const hero = getHero(heroSlug);
    if (!hero) return null;

    const threat = analyzeEnemies(enemies, fedMap);
    const reasons = [];
    const swappedIndices = new Set();

    // Check if user saved a custom build for this hero and explicitly chose it (or auto-use if selectedBuildId === 'custom')
    const userCustom = customBuilds && customBuilds[heroSlug];

    // 1. Choose best base path among curated builds (up to 3 from MLBBHub)
    const curated = (hero.builds && hero.builds.length) ? hero.builds : [inferFallbackBuild(hero, lane)];
    let chosen = curated[0];
    let pathReason = "";

    if (selectedBuildId === "custom" && userCustom && userCustom.items && userCustom.items.length === 6) {
      chosen = {
        id: "custom",
        name: "Your Custom Build",
        roleContext: lane || "",
        items: userCustom.items.map(s => ({ slug: s, name: (getItem(s)?.name) || s })),
        coreItems: [],
        emblem: userCustom.emblem || (curated[0] && curated[0].emblem),
        spell: userCustom.spell || (curated[0] && curated[0].spell),
        blessing: userCustom.blessing || (curated[0] && curated[0].blessing),
        flexItems: []
      };
      pathReason = "Using your saved Custom Build preset";
    } else if (selectedBuildId && selectedBuildId !== "auto") {
      const exact = curated.find(b => b.id === selectedBuildId);
      if (exact) {
        chosen = exact;
        pathReason = `Manual path selected: ${exact.name}`;
      }
    } else if (curated.length > 1) {
      // Auto-select smartest path among curated paths!
      let bestScore = -999;
      for (const b of curated) {
        let sc = b.slot === 1 ? 2 : 0;
        const txt = `${b.name} ${b.roleContext} ${b.summary || ""}`.toLowerCase();
        if (lane && b.roleContext && b.roleContext.toLowerCase().includes(lane.toLowerCase())) sc += 4;
        if (safeLane1v2 && (txt.includes("safe") || txt.includes("defens") || txt.includes("sustain") || txt.includes("late"))) {
          sc += 6;
        }
        if ((threat.tanks >= 2 || threat.fedTank) && (txt.includes("on-hit") || txt.includes("front-to-back") || txt.includes("tank") || txt.includes("shred") || txt.includes("trinity"))) {
          sc += 5;
        }
        if ((threat.heavyCC >= 2 || threat.physBurst >= 2 || threat.magicBurst >= 2) && (txt.includes("safe") || txt.includes("bruiser") || txt.includes("sustain") || txt.includes("semi-tank"))) {
          sc += 4;
        }
        if (sc > bestScore) {
          bestScore = sc;
          chosen = b;
        }
      }
      if (chosen !== curated[0]) {
        pathReason = `Auto-selected "${chosen.name}" for this draft`;
      }
    }

    if (pathReason) reasons.push(pathReason);

    let items = (chosen.items || []).map(it => typeof it === "string" ? it : it.slug);
    while (items.length < 6) items.push("immortality");
    const coreSet = new Set(chosen.coreItems || []);
    let emblem = chosen.emblem ? JSON.parse(JSON.stringify(chosen.emblem)) : null;
    let spell = chosen.spell ? Object.assign({}, chosen.spell) : { slug: "flicker", name: "Flicker" };
    let blessing = chosen.blessing ? Object.assign({}, chosen.blessing) : null;

    // Skip auto counter swaps ONLY if user explicitly picked their Custom Build
    const allowAutoSwaps = (chosen.id !== "custom");

    if (allowAutoSwaps && (threat.count > 0 || safeLane1v2)) {
      const roles = hero.role || [];
      const magic = isMagicHero(hero);
      const isMM = roles.includes("Marksman");
      const isTankSup = isTankOrSupport(hero);
      const hasGoldenStaff = items.includes("golden-staff");

      // Helper to perform a safe swap
      function trySwap(targetSlug, newSlug, reason, isSafeTag) {
        if (!newSlug || items.includes(newSlug)) return false;
        if (hasGoldenStaff && CRIT_CORE_SLUGS.has(newSlug)) return false;
        if (newSlug === "golden-staff" && items.some(s => CRIT_CORE_SLUGS.has(s))) return false;
        // Prevent duplicate Lifebane or Armor Buster
        if (LIFEBANE_SLUGS.has(newSlug) && items.some(s => LIFEBANE_SLUGS.has(s) && s !== targetSlug)) return false;
        if (ARMOR_BUSTER_SLUGS.has(newSlug) && items.some(s => ARMOR_BUSTER_SLUGS.has(s) && s !== targetSlug)) return false;

        let idx = targetSlug ? items.indexOf(targetSlug) : -1;
        if (idx === -1) {
          // Find last non-boots, non-core flex slot
          for (let i = items.length - 1; i >= 1; i--) {
            if (!BOOTS_SLUGS.has(items[i]) && !coreSet.has(items[i]) && !swappedIndices.has(i)) {
              idx = i; break;
            }
          }
          if (idx === -1) idx = items.length - 1;
        }
        const oldName = (getItem(items[idx])?.name) || items[idx];
        const newName = (getItem(newSlug)?.name) || newSlug;
        items[idx] = newSlug;
        swappedIndices.add(idx);
        reasons.push({ text: `${oldName} → ${newName}: ${reason}`, safe: !!isSafeTag });
        return true;
      }

      // 2. Apply curated hero-specific flexItems from MLBBHub first!
      const flexList = chosen.flexItems || [];
      for (const fx of flexList) {
        const trig = (fx.trigger || "").toLowerCase();
        const newSlug = fx.item;
        const repSlug = fx.replace;
        if (!newSlug) continue;
        if (newSlug === "wind-of-nature" && (threat.physBurst >= 1.5 || threat.fedPhys)) {
          trySwap(repSlug, newSlug, "Counter physical dive/burst (curated flex)");
        } else if (newSlug === "rose-gold-meteor" && (threat.magicBurst >= 1.5 || threat.fedMagic || safeLane1v2)) {
          trySwap(repSlug, newSlug, safeLane1v2 ? "1v2 lane survivability shield" : "Counter magic/mixed burst", safeLane1v2);
        } else if (newSlug === "athenas-shield" && (threat.magicBurst >= 1.5 || threat.fedMagic)) {
          trySwap(repSlug, newSlug, "Counter heavy magic burst (curated flex)");
        } else if (newSlug === "radiant-armor" && threat.magicDps >= 1.5) {
          trySwap(repSlug, newSlug, "Counter sustained magic DPS (curated flex)");
        } else if (newSlug === "malefic-roar" && (threat.tanks >= 2 || threat.fedTank)) {
          trySwap(repSlug, newSlug, "Shred heavy enemy armor (curated flex)");
        } else if ((newSlug === "sea-halberd" || newSlug === "glowing-wand" || newSlug === "dominance-ice") && (threat.healers >= 1.5 || threat.fedHealer)) {
          trySwap(repSlug, newSlug, "Lifebane Anti-Heal vs enemy sustain (curated flex)");
        } else if (newSlug === "winter-crown" && (threat.physBurst >= 2 || threat.magicBurst >= 2)) {
          trySwap(repSlug, newSlug, "Stasis survival vs heavy burst dive (curated flex)");
        }
      }

      // 3. Universal MLBB Tactical Rules (if curated flex didn't already cover them)
      // 3a. Boots adaptation (Tough Boots vs Heavy CC / Magic / 1v2 Safe Lane; Warrior Boots vs Heavy Phys)
      const bootsIdx = items.findIndex(s => BOOTS_SLUGS.has(s));
      if (bootsIdx !== -1) {
        if ((threat.heavyCC >= 2 || safeLane1v2 || threat.magicBurst >= 2) && items[bootsIdx] !== "tough-boots") {
          trySwap(items[bootsIdx], "tough-boots", safeLane1v2 ? "1v2 Safe Lane CC/poke resistance" : "25% CC duration reduction vs enemy CC/Magic", safeLane1v2);
        } else if (threat.physBurst + threat.asBasic >= 3.2 && threat.heavyCC < 1.5 && threat.magicBurst < 1 && !magic && items[bootsIdx] !== "warrior-boots") {
          trySwap(items[bootsIdx], "warrior-boots", "Extra armor vs heavy physical draft");
        }
      }

      // 3b. Anti-Heal (Lifebane) check
      const hasAntiHeal = items.some(s => LIFEBANE_SLUGS.has(s));
      if (!hasAntiHeal && (threat.healers >= 1.5 || threat.fedHealer)) {
        const ahItem = isTankSup ? "dominance-ice" : (magic ? "glowing-wand" : "sea-halberd");
        trySwap(null, ahItem, "Lifebane 40% heal/shield cut vs enemy sustain");
      }

      // 3c. Marksman Physical Immunity (Wind of Nature)
      if (isMM && !items.includes("wind-of-nature") && !items.includes("winter-crown") && (threat.fedPhys || threat.physBurst >= 2)) {
        trySwap(null, "wind-of-nature", "2s Physical Immunity vs fed physical burst/dive");
      }

      // 3d. 1v2 Safe Lane defensive shield for Gold Laners
      if (safeLane1v2 && isMM && !items.includes("rose-gold-meteor") && !items.includes("wind-of-nature")) {
        trySwap(null, "rose-gold-meteor", "1v2 Safe Lane anti-dive lifeline shield", true);
      }

      // 3e. Tank/Fighter Magic/AS adaptation
      if (isTankSup) {
        if (threat.magicBurst >= 1.5 && !items.includes("athenas-shield")) {
          trySwap(null, "athenas-shield", "25% Magic damage reduction vs Magic Burst");
        } else if (threat.magicDps >= 1.5 && !items.includes("radiant-armor")) {
          trySwap(null, "radiant-armor", "Stacking Magic Defense vs sustained Magic DPS");
        }
        if (threat.asBasic >= 2 && !items.includes("chastise-pauldron") && !items.includes("blade-armor")) {
          trySwap(null, "chastise-pauldron", "Cuts enemy Attack Speed to 80% + emergency heal");
        }
      }

      // 3f. Battle Spell swap (Purify vs massive hard CC if not Jungler)
      if (lane !== "Jungle" && threat.heavyCC >= 3 && spell.slug !== "purify" && !isTankSup) {
        spell = { slug: "purify", name: "Purify" };
        reasons.push({ text: "Battle Spell → Purify: 3+ heavy CC threats on enemy team", safe: true });
      }
      if (safeLane1v2 && lane === "Gold" && spell.slug === "inspire" && threat.heavyCC >= 2) {
        spell = { slug: "flicker", name: "Flicker" };
        reasons.push({ text: "Battle Spell → Flicker: Safer 1v2 escape under tower dive", safe: true });
      }
    }

    // 4. Lane-locked Blessing & Retribution rules
    if (lane === "Jungle") {
      spell = { slug: "retribution", name: "Retribution" };
      if (!blessing || !JUNGLE_BLESSINGS.some(b => b.slug === blessing.slug)) {
        blessing = isTankOrSupport(hero) ? JUNGLE_BLESSINGS[2] : (isMagicHero(hero) ? JUNGLE_BLESSINGS[1] : JUNGLE_BLESSINGS[0]);
      }
    } else if (lane === "Roam") {
      if (!blessing || !ROAM_BLESSINGS.some(b => b.slug === blessing.slug)) {
        const isHealerSup = HEAL_SHIELD_HEROES.has(hero.slug) && (hero.role || []).includes("Support");
        blessing = isHealerSup ? ROAM_BLESSINGS[2] : ROAM_BLESSINGS[0];
      }
    } else {
      blessing = null;
      if (spell.slug === "retribution") {
        spell = { slug: "flicker", name: "Flicker" };
      }
    }

    // 5. Final hard conflict pass
    items = enforceMlbbRules(items, coreSet, reasons);
    const totalCost = items.reduce((acc, s) => acc + ((getItem(s)?.cost) || 0), 0);

    return {
      hero,
      pathId: chosen.id,
      pathName: chosen.name,
      availablePaths: curated,
      hasCustom: !!(userCustom && userCustom.items && userCustom.items.length === 6),
      items,
      coreSet,
      swappedIndices,
      totalCost,
      emblem,
      spell,
      blessing,
      threat,
      reasons: reasons.map(r => typeof r === "string" ? { text: r, safe: false } : r)
    };
  }

  function recommendCounters(opts) {
    const { lane, enemies, fedMap, allySlug, safeLane1v2, useGloryMeta } = opts;
    if (!bundle || !bundle.heroes) return [];
    const enemySet = new Set((enemies || []).filter(Boolean));
    const allyHero = allySlug ? getHero(allySlug) : null;

    const candidates = bundle.heroes.filter(h => {
      if (enemySet.has(h.slug) || h.slug === allySlug) return false;
      if (!lane || lane === "All") return true;
      return getHeroLanes(h).includes(lane);
    });

    const tierScore = { S: 6, A: 3.5, B: 1, C: -1.5, D: -4 };

    const scored = candidates.map(h => {
      const wr = useGloryMeta ? getGloryWinRate(h) : (h.winRate || 50);
      let score = (wr - 50) * 1.4 + (tierScore[h.tier] || 0);
      const why = [];

      // Real matchup advantagePp from MLBBHub!
      const cd = h.counterData || {};
      const strongMap = {};
      (cd.thisHeroCounters || []).forEach(c => { strongMap[c.heroSlug] = c.advantagePp || 2.0; });
      const weakMap = {};
      (cd.countersThisHero || []).forEach(c => { weakMap[c.heroSlug] = c.advantagePp || 2.0; });

      // Also check reverse from each enemy's countersThisHero / thisHeroCounters
      enemySet.forEach(eslug => {
        const mult = (fedMap && fedMap[eslug]) ? 1.5 : 1.0;
        const eh = getHero(eslug);
        let adv = 0;
        if (strongMap[eslug]) {
          adv = strongMap[eslug];
        } else if (eh && eh.counterData && eh.counterData.countersThisHero) {
          const hit = eh.counterData.countersThisHero.find(x => x.heroSlug === h.slug);
          if (hit) adv = hit.advantagePp || 2.0;
        }
        if (adv > 0) {
          score += adv * 3.0 * mult;
          why.push(`Counters ${eh ? eh.name : eslug} (+${adv.toFixed(1)}%)`);
        }

        let dis = 0;
        if (weakMap[eslug]) {
          dis = weakMap[eslug];
        } else if (eh && eh.counterData && eh.counterData.thisHeroCounters) {
          const hit = eh.counterData.thisHeroCounters.find(x => x.heroSlug === h.slug);
          if (hit) dis = hit.advantagePp || 2.0;
        }
        if (dis > 0) {
          score -= dis * 2.8 * mult;
          why.push(`Weak vs ${eh ? eh.name : eslug} (-${dis.toFixed(1)}%)`);
        }
      });

      // Ally Synergy bonus
      if (allyHero) {
        const synHit = (h.synergies || []).find(s => s.heroSlug === allyHero.slug) ||
                       (allyHero.synergies || []).find(s => s.heroSlug === h.slug);
        if (synHit) {
          score += 5.5;
          why.push(`Great synergy w/ ${allyHero.name}`);
        }
      }

      // 1v2 Safe Lane adjustment for Gold Lane
      if (safeLane1v2 && lane === "Gold") {
        if (SAFE_1V2_GOLD.has(h.slug)) {
          score += 7.5;
          why.unshift("Strong 1v2 Safe Lane self-peel");
        } else if (VULNERABLE_1V2_GOLD.has(h.slug)) {
          score -= 7.0;
          why.push("Vulnerable in 1v2 without Roam");
        }
      }

      return {
        hero: h,
        wr,
        score: Math.round(score * 10) / 10,
        why: why.slice(0, 2).join(" • ") || `${useGloryMeta ? "Glory+" : "All Ranks"} ${wr.toFixed(1)}% WR • Tier ${h.tier}`
      };
    });

    scored.sort((a, b) => b.score - a.score);
    return scored.slice(0, 8);
  }

  return {
    LANES,
    BOOTS_SLUGS,
    JUNGLE_BLESSINGS,
    ROAM_BLESSINGS,
    setBundle,
    getBundle,
    getHero,
    getItem,
    getGloryWinRate,
    getHeroLanes,
    heroIconUrl,
    heroFallbackUrl,
    itemIconUrl,
    itemFallbackUrl,
    emblemIconUrl,
    emblemFallbackUrl,
    talentIconUrl,
    talentFallbackUrl,
    spellIconUrl,
    spellFallbackUrl,
    imgTag,
    analyzeEnemies,
    computeSmartBuild,
    recommendCounters
  };
})();
