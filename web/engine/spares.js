// The spare items: what to swap in when the match asks for it, and which item of the build on screen goes.
// A need is offered unless the build has an item in `met`. `usual` is for heroes whose guide and pros buy none of `items`.
const SPARE_NEEDS = [
  { tag: 'HEAL', threats: ['antiHeal'], traits: ['healing'], items: [...LIFEBANE_SLUGS], met: [...LIFEBANE_SLUGS],
    usual: { tank: ['dominance-ice'], support: ['glowing-wand'], magic: ['glowing-wand'], physical: ['sea-halberd'] }, when: 'Use when their healing, lifesteal or shields undo your damage' },
  // Rose Gold Meteor and Blood Wings help against magic, but they are no magic defense items, so a real one is still offered next to them.
  { tag: 'MAGIC', threats: ['magicBurst', 'magicDps'], traits: ['magicBurst', 'magicDps'], items: ['athenas-shield', 'radiant-armor', 'rose-gold-meteor', 'winter-crown', 'blood-wings'], met: ['athenas-shield', 'radiant-armor', 'winter-crown'],
    usual: { tank: ['athenas-shield', 'radiant-armor'], support: ['winter-crown', 'blood-wings', 'radiant-armor'], magic: ['winter-crown', 'radiant-armor', 'athenas-shield'], physical: ['rose-gold-meteor', 'athenas-shield'] }, when: 'Use when magic damage is what kills you' },
  // Malefic Gun and Malefic Roar both ignore 30% of defense, but only the Roar ignores more as the enemy stacks it.
  { tag: 'TANKS', threats: ['tanks'], traits: ['tanks'], items: ['malefic-roar', 'divine-glaive', 'genius-wand'], met: ['malefic-roar', 'divine-glaive', 'genius-wand'],
    usual: { tank: [], support: [], magic: ['divine-glaive'], physical: ['malefic-roar'] }, when: 'Use when they stack defense and your damage stops going through' },
  { tag: 'PHYS', threats: ['physBurst', 'asBasic'], traits: ['physBurst', 'asBasic'], items: ['wind-of-nature', 'antique-cuirass', 'chastise-pauldron', 'blade-armor', 'winter-crown'], met: ['wind-of-nature', 'antique-cuirass', 'chastise-pauldron', 'blade-armor', 'winter-crown'],
    usual: { tank: ['antique-cuirass', 'blade-armor'], support: ['winter-crown', 'antique-cuirass'], magic: ['winter-crown'], physical: ['wind-of-nature', 'winter-crown'] }, when: 'Use when an assassin, fighter or marksman is what kills you' }
];
// Nearly every draft has tanks, so they count for less when the spares are put in order.
const TANKS_COMMON = 0.75;
const BOOTS_WHEN = {
  'tough-boots': 'Use when crowd control or magic damage keeps catching you',
  'warrior-boots': 'Use when most of the damage on you is physical',
  'swift-boots': 'Use when nobody reaches you and you want faster attacks',
  'rapid-boots': 'Use when moving around the map matters more than fighting stats',
  'magic-boots': 'Use when you want your skills back sooner',
  'arcane-boots': 'Use when you are safe and want more magic damage',
  'demon-boots': 'Use when you keep running out of mana'
};
const SPARES_SHOWN = 6;

// A spare goes only when no enemy at all stands behind its need. One is enough to keep it, and so is a mark by hand.
const NEED_ENEMIES = { HEAL: t => t.healing, MAGIC: t => t.magic, TANKS: t => t.tanks, PHYS: t => t.physical };
/** Nobody on this enemy team gives a reason for the need. Until all five are known, someone still may. */
const isNeedIdle = (need, threat) => threat.count === DRAFT_SIZE && !NEED_ENEMIES[need.tag](threat) && !need.threats.some(k => threat.manual.has(k));
/** Every need this item or pair of boots is for is idle. */
function isSpareIdle(slug, threat) {
  const answers = answersOf(slug), needs = SPARE_NEEDS.filter(n => n.items.includes(slug) || n.threats.some(k => answers.includes(k)));
  if (!needs.length || (answers.includes('heavyCC') && (threat.who.heavyCC.length || threat.manual.has('heavyCC')))) return false;
  return needs.every(n => isNeedIdle(n, threat));
}

const spareTag = slug => BOOTS_SLUGS.has(slug) ? 'BOOTS' : (SPARE_NEEDS.find(n => n.items.includes(slug))?.tag || 'FLEX');

/** Items that cannot be worn together. */
const clashes = (s, o) => s !== o && ([BOOTS_SLUGS, LIFEBANE_SLUGS, ARMOR_BUSTER_SLUGS].some(set => set.has(s) && set.has(o))
  || (s === 'golden-staff' && CRIT_CORE_SLUGS.has(o)) || (o === 'golden-staff' && CRIT_CORE_SLUGS.has(s)));

const fitsInPlaceOf = (spare, out, items) => items.includes(out) && !items.includes(spare) && !items.some(o => o !== out && clashes(spare, o));

/** The item of this build that makes room for a spare, or null if the spare cannot go in. Never a fixed one. */
function itemToDrop(spare, { items, path, coreSet, fit, threat, appliedSpares }) {
  if (items.includes(spare)) return null;
  const fixed = fixedItems(items), clashing = items.filter(o => clashes(spare, o));
  if (clashing.length) return clashing.length === 1 && !fixed.includes(clashing[0]) ? clashing[0] : null;
  if (BOOTS_SLUGS.has(spare)) return null;
  const written = (path.flexItems || []).find(fx => fx.item === spare)?.replace;
  if (fitsInPlaceOf(spare, written, items) && !fixed.includes(written)) return written;
  const answers = s => (ITEM_ANSWERS[s] || []).filter(k => k !== 'tanks' && threat.active.has(k));
  const needed = o => answers(o).some(k => !answers(spare).includes(k) && !items.some(x => x !== o && answers(x).includes(k)));
  // What stays if anything else can go: the player's own swaps, then core items, then the only answer to a real threat.
  const rank = o => (appliedSpares.has(o) ? 4 : 0) + (coreSet.has(o) ? 2 : 0) + (needed(o) ? 1 : 0);
  return items.filter(o => !BOOTS_SLUGS.has(o) && !fixed.includes(o)).sort((a, b) => rank(a) - rank(b) || fit(a) - fit(b))[0] || null;
}

/** Spares for this build, the ones this enemy team asks for first. Each names an item of the build to swap out. */
function pickSpares({ hero, lane, enemies, path, items, coreSet, appliedSpares, threat, fit, magic, type }) {
  const build = { items, path, coreSet, appliedSpares, fit, threat }, spares = [];
  const nameOf = s => getItem(s)?.name || s;
  const written = [path, ...buildsForLane(hero, lane).filter(b => b !== path)].flatMap(b => b.flexItems || []).filter(fx => getItem(fx.item));
  const add = (item, tag, need, when) => {
    if (item && isSpareIdle(item, threat)) return false;
    const replace = item && getItem(item) && !spares.some(s => s.item === item) ? itemToDrop(item, build) : null;
    if (!replace) return false;
    // The guide's own words, unless they speak of an item that is not in this build.
    const said = written.find(fx => fx.item === item && fx.trigger && (items.includes(fx.replace) || !fx.trigger.includes(fx.replaceName)))?.trigger;
    if (!said && !when) return false;
    spares.push({ item, itemName: nameOf(item), replace, replaceName: nameOf(replace), trigger: said || when, tag, need });
    return true;
  };
  const urgency = threats => Math.max(0, ...threats.filter(k => threat.active.has(k)).map(k => (threat.severity[k] || 1) * (k === 'tanks' ? TANKS_COMMON : 1)));

  // A tank deals too little damage for penetration to matter.
  // Winter Crown saves its wearer from burst, but gives no Magic Defense against damage that keeps coming.
  const meets = (n, s) => n.met.includes(s) && !(n.tag === 'MAGIC' && s === 'winter-crown' && threat.active.has('magicDps'));
  SPARE_NEEDS.filter(n => n.usual[type].length && !isNeedIdle(n, threat) && !items.some(s => meets(n, s))).forEach(n => {
    const who = (enemies || []).filter(s => { const t = getHero(s) && analyzeEnemies([s], {}, []); return t && n.traits.some(k => t[k] >= (k === 'healing' ? 0.5 : 1)) && !(n.tag === 'TANKS' && getHero(s).role?.[0] === 'Support'); }).map(s => getHero(s).name);
    const when = `${n.when}${who.length ? ` (${who.join(', ')})` : ''}.`;
    // First what is good against the kind of threat this team has, then what the hero buys most.
    const fits = s => suitsHero(s, hero, lane, magic), right = s => answersOf(s).some(k => n.threats.includes(k) && threat.active.has(k));
    const bought = n.items.filter(s => fits(s) && fit(s) >= 0.02).sort((a, b) => right(b) - right(a) || fit(b) - fit(a));
    [...bought, ...n.usual[type].filter(fits).sort((a, b) => right(b) - right(a))].some(s => add(s, n.tag, urgency(n.threats), when));
  });
  if (manyTanks(threat, threat.manual) && !items.includes(TANK_SHREDDER) && suitsShredder(hero, lane, magic)) {
    add(TANK_SHREDDER, 'TANKS', urgency(['tanks']), `Use when basic attacks have to bring down high HP${threat.who.tanks.length ? ` (${threat.who.tanks.join(', ')})` : ''}.`);
  }
  // Boots: the guide's pair if this build moved away from it, and Tough Boots against a team that locks heroes down.
  const worn = items.find(s => BOOTS_SLUGS.has(s)), when = s => `${BOOTS_WHEN[s]}.`;
  if (worn) {
    const control = urgency(['heavyCC', 'magicBurst']);
    if (control) add('tough-boots', 'BOOTS', control, when('tough-boots'));
    const guideBoots = (path.items || []).map(it => typeof it === 'string' ? it : it.slug).find(s => BOOTS_SLUGS.has(s));
    const swapBoots = (path.flexItems || []).map(fx => fx.item).filter(s => BOOTS_SLUGS.has(s));
    const others = Object.keys(BOOTS_WHEN).filter(s => fit(s) >= 0.02).sort((a, b) => fit(b) - fit(a));
    [guideBoots, ...swapBoots, 'tough-boots', ...others, 'warrior-boots'].some(s => s && add(s, 'BOOTS', 0, when(s)));
  }
  // Whatever else the guide suggests for this very path, such as Immortality for the late game.
  (path.flexItems || []).forEach(fx => { if (getItem(fx.item) && !BOOTS_SLUGS.has(fx.item) && !items.some(s => SPARE_NEEDS.some(n => n.met.includes(s) && n.items.includes(fx.item)))) add(fx.item, 'FLEX', 0, ''); });
  return spares.map((s, i) => [s, i]).sort(([a, i], [b, j]) => b.need - a.need || i - j).map(([s]) => s).slice(0, SPARES_SHOWN);
}
