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

const MUCH_LIFESTEAL = 15;    // percent over a full build, about one lifesteal item in most of the hero's builds
const SKILL_LIFESTEAL = 10;   // percent; a skill that gives less hardly shows
const HEALS_IN_FIGHT = /(?:recover(?:s|ing)?|restor(?:es|ing)|heal(?:s|ing))\b[^.]*\bHP\b/i, EVERY_HIT = /Basic Attack|each (?:time|slash|hit|enemy)|every|on hit|damage dealt/i;
const GAINS_LIFESTEAL = /gains?[^.]*?(\d+)%[^.%]*(?:Lifesteal|Spell Vamp)/i, NOT_IN_FIGHT = /out of combat|(?:no|not taking) damage|in a bush|common creep|allied|per second/i;

/** Lifesteal and spell vamp an item gives, in percent. Some items name it only in their text. */
function itemLifesteal(slug) {
  const { stats = {}, searchText = '' } = getItem(slug) || {};
  return Math.max(stats.lifesteal || 0, stats.spellvamp || 0, stats.hybridsteal || 0, ...[...searchText.matchAll(/(\d+)% (?:hybrid )?(?:lifesteal|spell vamp)/gi)].map(m => Number(m[1])));
}

/** How much anti-heal takes from this hero: 2 for a healer of the team, about 1 for one who lives off healing, 0.5 for some of it. */
function healingOf(h, { teamHeal, selfHeal, someHeal }) {
  if (teamHeal) return 2;
  if (selfHeal) return 1.1;
  const sentences = (h.skills?.list || []).flatMap(s => (s.description || '').split(/(?<=[^\d]\.)\s|\n/));
  const fromSkills = someHeal || sentences.some(s => !NOT_IN_FIGHT.test(s) && ((HEALS_IN_FIGHT.test(s) && EVERY_HIT.test(s)) || Number(s.match(GAINS_LIFESTEAL)?.[1]) >= SKILL_LIFESTEAL));
  const items = usualItems(h), total = Object.values(items).reduce((a, b) => a + b, 0);
  const fromItems = total && Object.entries(items).reduce((sum, [slug, n]) => sum + n * itemLifesteal(slug), 0) / total * 5 >= MUCH_LIFESTEAL;
  return (fromSkills ? 0.5 : 0) + (fromItems ? 0.5 : 0);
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
  traits.healing = healingOf(h, traits);
  heroTraitCache.set(h.slug, { hero: h, traits });
  return traits;
}

// When a need is clear enough for the build: a level of 1 on the scale of analyzeEnemies.
const HEALING_LINE = 2.5;   // a team healer and one more who heals, or three to five who live off healing, lifesteal or shields
const MAGIC_TEAM = 3;       // this many magic heroes ask for Magic Defense whatever mix of burst and damage over time they are

function analyzeEnemies(enemies, fedMap, manualThreats) {
  const info = { count:0, physical:0, magic:0, tanks:0, healers:0, healing:0, magicBurst:0, magicDps:0, physBurst:0, asBasic:0, heavyCC:0, suppress:0, suppressNames:[], fedPhys:false, fedBasic:false, fedMagic:false, fedTank:false, fedHealer:false, severity:{}, detected:new Set(), active:new Set(),
    who: { healing:[], magic:[], magicBurst:[], magicDps:[], physical:[], physBurst:[], asBasic:[], tanks:[], heavyCC:[] } };
  (enemies || []).forEach(slug => {
    const h = getHero(slug); if (!h) return;
    info.count++;
    const fed = !!(fedMap && fedMap[slug]), w = fed ? 1.85 : 1.0;
    const r = h.role || [], sp = (h.specialty || []).join(' ').toLowerCase(), tr = getHeroTraits(h);
    const cc = h.stats?.controlEffect || 0;
    const isDamage = r.some(x => x === 'Mage' || x === 'Assassin' || x === 'Marksman' || x === 'Fighter');
    const mB = tr.magic && !MAGIC_DPS_HEROES.has(slug) && (MAGIC_BURST_HEROES.has(slug) || (r.includes('Mage') && sp.includes('burst')));
    const mD = tr.magic && !mB && isDamage;
    const skillShooter = SKILL_MARKSMEN.has(slug), dives = !tr.magic && (r.includes('Assassin') || (r.includes('Fighter') && sp.includes('burst')));
    const basic = !tr.magic && !skillShooter && (AS_BASIC_HEROES.has(slug) || r.includes('Marksman'));
    if (tr.magic) { info.magic += w; if (mB) info.magicBurst += w; else if (mD) info.magicDps += w; if (fed && isDamage) info.fedMagic = true; }
    else info.physical += w;
    info.tanks += w * tr.tank;
    if (fed && tr.tank === 1) info.fedTank = true;
    // The item weights in item-fit.js were fitted on this count of healers; `healing` is what decides on anti-heal.
    if (tr.teamHeal || tr.selfHeal || tr.someHeal) info.healers += w * (tr.teamHeal ? 1.5 : (tr.selfHeal ? 1.1 : 0.5));
    info.healing += w * tr.healing;
    if (fed && tr.healing >= 1) info.fedHealer = true;
    if (!tr.magic) {
      if (dives || skillShooter) { info.physBurst += w; if (fed) info.fedPhys = true; }
      else if (r.includes('Marksman') && sp.includes('burst')) info.physBurst += w * 0.5;
    }
    if (basic) { info.asBasic += w; if (fed) info.fedPhys = info.fedBasic = true; }
    if (cc >= 65 || sp.includes('control')) info.heavyCC += w;
    if (tr.suppress) { info.suppress += 1; info.suppressNames.push(h.name); }
    const has = { healing: tr.healing > 0, magic: tr.magic, magicBurst: mB, magicDps: mD, physical: !tr.magic,
      physBurst: dives || (!tr.magic && skillShooter), asBasic: basic,
      tanks: tr.tank === 1, heavyCC: cc >= 65 || sp.includes('control') };
    Object.keys(has).forEach(k => { if (has[k]) info.who[k].push(h.name + (fed ? ', fed' : '')); });
  });
  // Severity 1.0 = just worth reacting to. It decides which threat gets the limited swap slots.
  const sev = { antiHeal: info.healing / HEALING_LINE, tanks: info.tanks / 2, magicBurst: info.magicBurst / 1.5, magicDps: info.magicDps / 1.5, physBurst: info.physBurst / 2, asBasic: info.asBasic / 1.8, heavyCC: info.heavyCC / 3, suppress: info.suppress };
  const magicKind = info.magicBurst >= info.magicDps ? 'magicBurst' : 'magicDps';
  if (info.who.magic.length >= MAGIC_TEAM) sev[magicKind] = Math.max(sev[magicKind], info.magic / 2);
  if (info.fedHealer) sev.antiHeal = Math.max(sev.antiHeal, 1.2);
  if (info.fedTank) sev.tanks = Math.max(sev.tanks, 1.2);
  if (info.fedMagic) sev[magicKind] = Math.max(1.2, sev[magicKind]);
  if (info.fedPhys) sev[info.fedBasic ? 'asBasic' : 'physBurst'] = Math.max(sev[info.fedBasic ? 'asBasic' : 'physBurst'], 1.2);
  Object.keys(sev).forEach(k => { if (sev[k] >= 1) info.detected.add(k); });
  info.detected.forEach(k => info.active.add(k));
  (manualThreats || []).forEach(k => { info.active.add(k); sev[k] = Math.max(sev[k] || 0, 1.5); });
  info.severity = sev;
  info.manual = new Set(manualThreats || []);
  return info;
}
// The usual build is the same against anyone, so it is worked out against nobody.
const NO_THREAT = analyzeEnemies([], {}, []);
