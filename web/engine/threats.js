// ==================== ENEMY PROFILER & SMART COUNTER ENGINE ====================
const heroTraitCache = new Map();

const PRO_ITEMS_ENOUGH = 25;  // about five pro builds; with fewer, the guide's builds say more about the hero
const ONE_KIND = 0.9;         // a pro now and then buys something odd, which says nothing about the hero
const BUILT_TANKY = 0.55, BUILT_HALF_TANKY = 0.35;

/** How often each item is in this hero's builds, boots left out: what pros buy, or the guide where pros say little. */
function usualItems(h) {
  const bought = {}, add = (slug, n) => { if (getItem(slug) && !BOOTS_SLUGS.has(slug)) bought[slug] = (bought[slug] || 0) + n; };
  Object.values(state.db?.proItems?.heroes?.[h.slug] || {}).forEach(([, items]) => Object.entries(items).forEach(([slug, n]) => add(slug, n)));
  if (Object.values(bought).reduce((a, b) => a + b, 0) >= PRO_ITEMS_ENOUGH) return bought;
  Object.keys(bought).forEach(slug => delete bought[slug]);
  (h.builds || []).forEach(b => (b.items || []).forEach(it => add(typeof it === 'string' ? it : it.slug, 1)));
  return bought;
}

/** The share of those items that pass the test, or null for a hero without builds. */
function shareOfItems(items, test) {
  const all = Object.entries(items), total = all.reduce((sum, [, n]) => sum + n, 0);
  return total ? all.reduce((sum, [slug, n]) => sum + (test(getItem(slug).stats || {}) ? n : 0), 0) / total : null;
}

/** 'magic' or 'physical' if nearly all attack items in the hero's builds are of that kind, or ''. */
function boughtDamage(h) {
  const items = usualItems(h), magic = shareOfItems(items, s => s.magicpower) || 0, physical = shareOfItems(items, s => s.physatk) || 0;
  if (!magic && !physical) return '';
  return magic / (magic + physical) >= ONE_KIND ? 'magic' : (physical / (magic + physical) >= ONE_KIND ? 'physical' : '');
}

/** 1 for a hero who is built to take damage, 0.5 for half of that, 0 for none. The builds decide, so this follows the meta. */
function tankiness(h) {
  const defensive = shareOfItems(usualItems(h), s => !s.physatk && !s.magicpower && (s.hp || 0) / 20 + (s.physdefense || 0) + (s.magicdefense || 0) >= 25);
  if (defensive !== null) return defensive >= BUILT_TANKY ? 1 : (defensive >= BUILT_HALF_TANKY ? 0.5 : 0);
  const roles = h.role || [], durability = h.stats?.durability || 0;
  return roles.includes('Tank') || durability >= 70 ? 1 : (roles.includes('Fighter') && durability >= 55 ? 0.5 : 0);
}

// Traits read from each hero's own skill text, so new and reworked heroes need no manual list, and from the items they are built with.
function getHeroTraits(h) {
  const hit = heroTraitCache.get(h.slug);
  if (hit && hit.hero === h) return hit.traits;
  const text = (h.skills?.list || []).map(s => s.description || '').join('\n');
  const roles = h.role || [], sp = (h.specialty || []).join(' ').toLowerCase();
  const magicHits = (text.match(/Magic Damage/g) || []).length, physHits = (text.match(/Physical Damage/g) || []).length;
  const taggedMagic = roles.includes('Mage') || sp.includes('magic damage') || MAGIC_DPS_HEROES.has(h.slug) || MAGIC_BURST_HEROES.has(h.slug);
  // A marksman hurts with basic attacks, which skill texts say little about: Melissa's name more Magic Damage, yet she
  // is built with physical items only. For other roles the items say less, since some skills turn physical attack into Magic Damage.
  const bought = roles[0] === 'Marksman' ? boughtDamage(h) : '';
  const traits = {
    magic: bought ? bought === 'magic' : (magicHits === physHits ? taggedMagic : magicHits > physHits),
    tank: tankiness(h),
    suppress: text ? /suppress(?:es|ing)\b/i.test(text) : SUPPRESS_HEROES.has(h.slug),
    teamHeal: (roles[0] === 'Support' && /(?:all(?:y|ied|ies))[^.\n]*(?:HP|heal)|(?:HP|heal)[^.\n]*all(?:y|ied|ies)/i.test(text)),
    selfHeal: sp.includes('regen'),
    someHeal: HEAL_SHIELD_HEROES.has(h.slug) || sp.includes('guard') || sp.includes('shield')
  };
  heroTraitCache.set(h.slug, { hero: h, traits });
  return traits;
}

function analyzeEnemies(enemies, fedMap, manualThreats) {
  const info = { count:0, physical:0, magic:0, tanks:0, healers:0, magicBurst:0, magicDps:0, physBurst:0, asBasic:0, heavyCC:0, suppress:0, suppressNames:[], fedPhys:false, fedMagic:false, fedTank:false, fedHealer:false, severity:{}, detected:new Set(), active:new Set(),
    who: { healers:[], shielders:[], magic:[], magicBurst:[], magicDps:[], physical:[], physBurst:[], asBasic:[], tanks:[], heavyCC:[] } };
  (enemies || []).forEach(slug => {
    const h = getHero(slug); if (!h) return;
    info.count++;
    const fed = !!(fedMap && fedMap[slug]), w = fed ? 1.85 : 1.0;
    const r = h.role || [], sp = (h.specialty || []).join(' ').toLowerCase(), tr = getHeroTraits(h);
    const cc = h.stats?.controlEffect || 0;
    const isDamage = r.some(x => x === 'Mage' || x === 'Assassin' || x === 'Marksman' || x === 'Fighter');
    const mB = tr.magic && (MAGIC_BURST_HEROES.has(slug) || (r.includes('Mage') && sp.includes('burst')));
    const mD = tr.magic && !mB && isDamage;
    if (tr.magic) { info.magic += w; if (mB) info.magicBurst += w; else if (mD) info.magicDps += w; if (fed && isDamage) info.fedMagic = true; }
    else info.physical += w;
    info.tanks += w * tr.tank;
    if (fed && tr.tank === 1) info.fedTank = true;
    if (tr.teamHeal || tr.selfHeal || tr.someHeal) { info.healers += w * (tr.teamHeal ? 1.5 : (tr.selfHeal ? 1.1 : 0.5)); if (fed) info.fedHealer = true; }
    if (!tr.magic) {
      if (r.includes('Assassin') || (r.includes('Fighter') && sp.includes('burst'))) { info.physBurst += w; if (fed) info.fedPhys = true; }
      else if (r.includes('Marksman') && sp.includes('burst')) info.physBurst += w * 0.5;
    }
    if (AS_BASIC_HEROES.has(slug) || r.includes('Marksman')) { info.asBasic += w; if (fed && !tr.magic) info.fedPhys = true; }
    if (cc >= 65 || sp.includes('control')) info.heavyCC += w;
    if (tr.suppress) { info.suppress += 1; info.suppressNames.push(h.name); }
    const has = { healers: tr.teamHeal || tr.selfHeal, shielders: !tr.teamHeal && !tr.selfHeal && tr.someHeal, magic: tr.magic, magicBurst: mB, magicDps: mD, physical: !tr.magic,
      physBurst: !tr.magic && (r.includes('Assassin') || (r.includes('Fighter') && sp.includes('burst'))), asBasic: AS_BASIC_HEROES.has(slug) || r.includes('Marksman'),
      tanks: tr.tank === 1, heavyCC: cc >= 65 || sp.includes('control') };
    Object.keys(has).forEach(k => { if (has[k]) info.who[k].push(h.name + (fed ? ', fed' : '')); });
  });
  // Severity 1.0 = just worth reacting to. It decides which threat gets the limited swap slots.
  const sev = { antiHeal: info.healers / 1.5, tanks: info.tanks / 2, magicBurst: info.magicBurst / 1.5, magicDps: info.magicDps / 1.5, physBurst: info.physBurst / 2, asBasic: info.asBasic / 1.8, heavyCC: info.heavyCC / 3, suppress: info.suppress };
  if (info.fedHealer) sev.antiHeal = Math.max(sev.antiHeal, 1.2);
  if (info.fedTank) sev.tanks = Math.max(sev.tanks, 1.2);
  if (info.fedMagic) sev[info.magicBurst >= info.magicDps ? 'magicBurst' : 'magicDps'] = Math.max(1.2, info.magicBurst >= info.magicDps ? sev.magicBurst : sev.magicDps);
  if (info.fedPhys) sev.physBurst = Math.max(sev.physBurst, 1.2);
  Object.keys(sev).forEach(k => { if (sev[k] >= 1) info.detected.add(k); });
  info.detected.forEach(k => info.active.add(k));
  (manualThreats || []).forEach(k => { info.active.add(k); sev[k] = Math.max(sev[k] || 0, 1.5); });
  info.severity = sev;
  return info;
}
// The usual build is the same against anyone, so it is worked out against nobody.
const NO_THREAT = analyzeEnemies([], {}, []);
