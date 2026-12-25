// Turns the guide's path into the build for this draft, in two steps: the usual build of this hero and lane, then
// swaps against this enemy team. Only the second step counts as a swap, and each one names the enemies behind it.
const ENEMY_NAMES = {
  healing: ['hero who heals, shields or lifesteals', 'heroes who heal, shield or lifesteal'], magic: ['magic hero', 'magic heroes'], magicBurst: ['magic burst hero', 'magic burst heroes'], magicDps: ['magic damage hero', 'magic damage heroes'],
  physBurst: ['physical burst hero', 'physical burst heroes'], asBasic: ['basic-attack hero', 'basic-attack heroes'], physical: ['physical hero', 'physical heroes'],
  tanks: ['tanky hero', 'tanky heroes'], heavyCC: ['crowd control hero', 'crowd control heroes']
};
const MOST_COUNTERS = 2;   // items besides the boots; more than this and the build stops being the hero's own
const MANY_TANKS = 3;      // from here on penetration alone is not enough for a hero who hurts with basic attacks
const TANK_SHREDDER = 'demon-hunter-sword', SHREDDER_MIN_SHARE = 0.05;
const CLEAR_NEED = 1.5;    // about three enemies: from here on an answer may take the place of an item most pros buy, though never of a fixed one
const NEED_NAMES = { HEAL: 'anti-heal', MAGIC: 'Magic Defense', PHYS: 'Physical Defense', TANKS: 'anti-tank' };
const COUNTER_MIN_FIT = 0.02; // an item bought less than this on the hero gives way to the usual answer for its type
const OWN_ITEM = 0.1;       // bought this often, an item is the hero's own even if its stats look wrong for it
const ALWAYS_BOUGHT = 0.35; // an item this many of the hero's pro builds have stays too; the answer is offered as a spare instead
const HERO_ITEM = 0.8;       // and this many make it part of the hero, which no need pushes out
const BOOTS_EVER = 0.05;       // boots nobody in the role buys, such as Warrior Boots on a roamer, take more than a one-sided draft
const BOOTS_SOLD = 0.25;       // from here on, selling the boots late is common enough to say so
const BOOTS_SHARE = 0.4;       // the other pair must be bought at least this often for each time the usual one is, unless the draft is one-sided
const ENEMIES_KNOWN = 4;       // with fewer picked, the missing kind of damage may still come

/** Not a part of another item. Pro games end with some of those still in the bag. */
const isFinished = slug => (getItem(slug)?.tier ?? 3) >= 3;

/** Whether an item's attack stats and effect are any use to this hero, unless its guide or its pros buy it anyway. */
function suitsHero(slug, hero, lane, magic) {
  const { stats = {} } = getItem(slug) || {}, [builds, bought] = getProItems(hero, lane);
  if ((magic ? !stats.physatk : !stats.magicpower) && !(slug === 'wind-of-nature' && (hero.role || [])[0] !== 'Marksman')) return true;
  return (bought[slug] || 0) / Math.max(builds, GUIDE_BUILDS) >= OWN_ITEM || buildsForLane(hero, lane).some(b => (b.items || []).some(it => (it?.slug || it) === slug));
}

/** 'physical' or 'magic' for an item that only helps against that kind of damage, or ''. */
function defenseOnly(slug) {
  const against = BOOTS_SLUGS.has(slug) ? [] : ITEM_ANSWERS[slug] || [];
  if (!against.length) return '';
  return against.every(k => k === 'physBurst' || k === 'asBasic') ? 'physical' : (against.every(k => k === 'magicBurst' || k === 'magicDps') ? 'magic' : '');
}

/** "3 magic heroes (Kagura, Valir, Vale)" */
function countEnemies(threat, trait) {
  const names = threat.who[trait] || [];
  return names.length ? `${names.length} ${ENEMY_NAMES[trait][names.length === 1 ? 0 : 1]} (${names.join(', ')})` : '';
}

/** Whether Demon Hunter Sword, damage by the target's current HP on basic attacks, is worth it on this hero. */
function suitsShredder(hero, lane, magic) {
  if (magic) return false;
  const [builds, bought] = getProItems(hero, lane);
  if (builds >= PRO_BUILDS_TRUSTED) return (bought[TANK_SHREDDER] || 0) / builds >= SHREDDER_MIN_SHARE;
  const inGuide = buildsForLane(hero, lane).some(b => [...(b.items || []), ...(b.flexItems || []).map(fx => fx.item)].some(it => (it?.slug || it) === TANK_SHREDDER));
  return Boolean(inGuide || bought[TANK_SHREDDER] || AS_BASIC_HEROES.has(hero.slug));
}

const manyTanks = (threat, manual) => manual.has('tanks') || threat.who.tanks.length >= MANY_TANKS;

/** What to add against many tanks when the build has penetration already, or null. */
function tankAnswer({ hero, lane, items, fit, magic }) {
  if (!magic) return !items.includes(TANK_SHREDDER) && suitsShredder(hero, lane, magic) ? TANK_SHREDDER : null;
  return ['divine-glaive', 'wishing-lantern'].filter(s => !items.includes(s) && fit(s) >= COUNTER_MIN_FIT).sort((a, b) => fit(b) - fit(a))[0] || null;
}

/** What this enemy team asks for, the strongest need first: [{ need, threats, level }]. A need marked by hand goes ahead. */
function rankNeeds(threat, manual) {
  const level = k => (manual.has(k) ? 100 : 0) + (threat.severity[k] || 0) * (k === 'tanks' ? TANKS_COMMON : 1);
  return SPARE_NEEDS.map(need => {
    const threats = need.threats.filter(k => threat.active.has(k)).sort((a, b) => level(b) - level(a));
    return { need, threats, level: threats.length ? level(threats[0]) : 0 };
  }).filter(n => n.threats.length).sort((a, b) => b.level - a.level);
}

/** What this hero is normally built with in this lane, whoever the enemy is. Changes items in place. */
function tuneToPros({ hero, lane, path, items, proPicks }) {
  const fit = getItemFit(hero, lane, path, NO_THREAT);
  const pool = [...state.itemMap.keys()].filter(s => fit(s) > 0.1 && isFinished(s) && suitsHero(s, hero, lane, getHeroTraits(hero).magic)).sort((a, b) => fit(b) - fit(a)), taken = new Set(fixedItems(items));
  for (const s of pool) {
    if (items.includes(s)) continue;
    const clashing = items.filter(o => clashes(s, o));
    if (clashing.length > 1 || (BOOTS_SLUGS.has(s) && !clashing.length)) continue;
    const out = (clashing.length ? clashing : items.filter(o => !BOOTS_SLUGS.has(o))).filter(o => !taken.has(o)).sort((a, b) => fit(a) - fit(b))[0];
    if (!out || fit(s) <= fit(out) * SWAP_MARGIN) continue;
    items[items.indexOf(out)] = s; taken.add(s);
    proPicks.push({ item: s, from: out });
  }
}

/** Swaps for what this enemy team has. Changes items, swaps, swappedIdx and reasons in place. */
function counterEnemies({ hero, lane, enemies, path, items, threat, manual, safe1v2, magic, type, swaps, swappedIdx, reasons }) {
  const fit = getItemFit(hero, lane, path, threat), nameOf = s => getItem(s)?.name || s;
  const locked = new Set();
  const answers = s => answersOf(s).filter(k => threat.active.has(k));
  // Defensive and anti-heal items are there for an enemy, so one that answers nobody here is the first to go.
  // Anti-heal is not idle as long as somebody heals, even if that alone would not call for it.
  const idle = s => (ITEM_ANSWERS[s] || []).some(k => k !== 'tanks') && !answers(s).length && !(LIFEBANE_SLUGS.has(s) && threat.healing >= 1);
  // Where pros say little about the hero, the guide's own core items take the place of what is always bought.
  const [builds, bought] = getProItems(hero, lane), boughtShare = s => builds >= PRO_BUILDS_TRUSTED ? (bought[s] || 0) / builds : 0, alwaysBought = s => builds >= PRO_BUILDS_TRUSTED ? boughtShare(s) > ALWAYS_BOUGHT : (path.coreItems || []).includes(s);
  const fixed = new Set(fixedItems(items)), core = new Set(items.filter(s => !BOOTS_SLUGS.has(s) && !idle(s) && alwaysBought(s)));

  // An item that is the only answer to another threat stays.
  const onlyAnswer = (o, s) => answers(o).some(k => !answers(s).includes(k) && !items.some(x => x !== o && answers(x).includes(k)));
  const placeFor = (s, clear, byHand) => {
    const clashing = items.filter(o => clashes(s, o));
    if (clashing.length > 1 || (BOOTS_SLUGS.has(s) && !clashing.length)) return -1;
    const free = (clashing.length ? clashing : items.filter(o => !BOOTS_SLUGS.has(o))).filter(o => !locked.has(o) && !fixed.has(o));
    const open = free.filter(o => !core.has(o) && !onlyAnswer(o, s));
    const options = open.length || !(clear || byHand) ? open : free.filter(o => byHand || idle(o) || boughtShare(o) <= HERO_ITEM);
    return options.length ? items.indexOf(options.sort((a, b) => idle(b) - idle(a) || onlyAnswer(a, s) - onlyAnswer(b, s) || fit(a) - fit(b))[0]) : -1;
  };
  // Counted from the usual build, so an item that went and came back takes no room.
  const before = items.slice(), room = () => MOST_COUNTERS - items.filter(s => !BOOTS_SLUGS.has(s) && !before.includes(s)).length;
  const swap = (s, reason, { safe, short, clear, byHand, out } = {}) => {
    if (items.includes(s)) { locked.add(s); return true; }
    if (room() <= 0 && !out && !BOOTS_SLUGS.has(s) && !before.includes(s)) return false;
    const idx = out ? (fitsInPlaceOf(s, out, items) ? items.indexOf(out) : -1) : placeFor(s, clear, byHand);
    if (idx === -1) return false;
    const from = nameOf(items[idx]);
    items[idx] = s; swappedIdx.add(idx); locked.add(s);
    swaps.push({ slot: idx, item: s, from, to: nameOf(s), reason, short });
    reasons.push({ text: `${from} → ${nameOf(s)}: ${reason}`, safe: !!safe });
    return true;
  };

  // 1) What the player asked for
  if (safe1v2) {
    swap('tough-boots', '1v2 Safe Lane CC & poke resistance', { safe: true, short: 'for a 1v2 lane', byHand: true });
    if (!magic) swap('rose-gold-meteor', '1v2 lane anti-dive lifeline shield', { safe: true, short: 'for a 1v2 lane', byHand: true });
  }
  const enemyNames = (enemies || []).map(s => getHero(s)?.name).filter(Boolean);
  const names = (text, n) => new RegExp(`(^|[^A-Za-z])${n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^A-Za-z]|$)`).test(text);
  // Items the guide names for an enemy in this draft. They are the first choice for a need they answer.
  const written = (path.flexItems || []).filter(fx => fx.item && ITEM_ANSWERS[fx.item] && !BOOTS_SLUGS.has(fx.item))
    .map(fx => ({ item: fx.item, foe: enemyNames.find(name => names(fx.trigger || '', name)) })).filter(fx => fx.foe);

  // 2) One item for each need, the strongest first, unless the build has an answer already. Then, if there is room left,
  //    what the guide says about these enemies, the second kind of the same need, such as magic damage that keeps coming
  //    next to magic burst, and one more item against many tanks.
  const why = (k, s) => {
    // A fed enemy can raise a threat that none of its usual heroes is behind.
    const kind = k === 'antiHeal' ? 'healing' : k, who = countEnemies(threat, threat.who[kind]?.length ? kind : (k.startsWith('magic') ? 'magic' : 'physical'));
    return `${ITEM_REASON[s] || ANSWER_REASON[k]}${manual.has(k) ? ' (you marked this threat)' : (who ? `, vs ${who}` : '')}`;
  };
  const kept = new Map(), needs = rankNeeds(threat, manual);
  const keep = (s, k) => { if (!swappedIdx.has(items.indexOf(s))) kept.set(s, [...(kept.get(s) || []), why(k, s)]); locked.add(s); };
  // Anti-heal always counts as clear, so a stronger need does as well; else the weaker one would push past it.
  const healLevel = needs.find(n => n.need.tag === 'HEAL')?.level || Infinity;
  const isClear = (k, level) => k === 'antiHeal' || threat.severity[k] >= CLEAR_NEED || level > healLevel;
  const listFor = (need, k) => {
    const choices = ITEM_CHOICES[k].filter(s => !BOOTS_SLUGS.has(s) && suitsHero(s, hero, lane, magic));
    const bought = choices.filter(s => fit(s) >= COUNTER_MIN_FIT).sort((a, b) => fit(b) - fit(a));
    return [...written.map(w => w.item).filter(s => choices.includes(s)), ...bought, ...need.usual[type].filter(s => choices.includes(s)), ...(manual.has(k) ? choices : [])];
  };
  const answer = (need, k, level) => {
    const has = items.filter(s => answersOf(s).includes(k) && !BOOTS_SLUGS.has(s)).sort((a, b) => fit(b) - fit(a))[0];
    if (has) keep(has, k);
    if (has || !need.usual[type].length) return;
    listFor(need, k).some(s => swap(s, why(k, s), { short: ANSWER_SHORT[k], clear: isClear(k, level), byHand: manual.has(k) }));
  };
  const againstTanks = () => {
    const more = threat.active.has('tanks') && !['tank', 'support'].includes(type) && manyTanks(threat, manual) ? tankAnswer({ hero, lane, items, fit, magic }) : null;
    if (more) swap(more, why('tanks', more), { short: ANSWER_SHORT.tanks, clear: threat.severity.tanks >= CLEAR_NEED, byHand: manual.has('tanks') });
  };
  if (manual.has('tanks')) { answer(SPARE_NEEDS.find(n => n.tag === 'TANKS'), 'tanks', Infinity); againstTanks(); }
  needs.forEach(({ need, threats, level }) => answer(need, threats[0], level));
  // An item that came in for one need may be covered by another one by now, or stand for a weaker need than one that is
  // still open. Then its place goes to that need.
  const covers = (s, k) => !BOOTS_SLUGS.has(s) && answersOf(s).includes(k);
  const worth = s => Math.max(0, ...needs.filter(n => n.need.usual[type].length && covers(s, n.threats[0]) && !items.some(o => o !== s && covers(o, n.threats[0]))).map(n => n.level));
  needs.forEach(({ need, threats: [k], level }) => {
    if (!need.usual[type].length || items.some(s => covers(s, k)) || !isClear(k, level)) return;
    const spare = swaps.filter(x => !BOOTS_SLUGS.has(x.item) && !fixed.has(x.item) && worth(x.item) < level).sort((a, b) => worth(a.item) - worth(b.item));
    spare.some(x => listFor(need, k).some(s => {
      if (!fitsInPlaceOf(s, x.item, items)) return false;
      items[x.slot] = s; locked.add(s);
      reasons.splice(reasons.findIndex(r => r.text.startsWith(`${x.from} → ${x.to}: `)), 1);
      swaps.splice(swaps.indexOf(x), 1, { slot: x.slot, item: s, from: x.from, to: nameOf(s), reason: why(k, s), short: ANSWER_SHORT[k] });
      reasons.push({ text: `${x.from} → ${nameOf(s)}: ${why(k, s)}`, safe: false });
      return true;
    }));
    if (room() <= 0 || items.some(s => covers(s, k))) return;
    const usual = items.filter(o => !BOOTS_SLUGS.has(o) && !fixed.has(o) && boughtShare(o) <= HERO_ITEM && worth(o) < level).sort((a, b) => worth(a) - worth(b) || fit(a) - fit(b));
    usual.some(out => listFor(need, k).some(s => swap(s, why(k, s), { short: ANSWER_SHORT[k], out })));
  });
  written.forEach(w => swap(w.item, `guide pick into ${w.foe}`, { short: `vs ${w.foe}` }));
  needs.forEach(({ need, threats }) => threats.slice(1).forEach(k => answer(need, k, 0)));
  if (!manual.has('tanks')) againstTanks();
  const asked = needs.filter(n => n.need.usual[type].length);
  if (asked.length > 1) {
    const said = ({ need, threats }) => {
      const names = need.tag === 'MAGIC' ? threat.who.magic : [...new Set(threats.flatMap(k => threat.who[k === 'antiHeal' ? 'healing' : k]))];
      return `${NEED_NAMES[need.tag]} (${threats.some(k => manual.has(k)) ? 'you marked it' : `${names.length} of ${threat.count}`})`;
    };
    reasons.push({ text: `What this team asks for, strongest first: ${asked.map(said).join(', ')}. At most ${MOST_COUNTERS} counter items go in, the rest are spares.`, safe: true });
  }

  // Defense against a kind of damage nobody on their team deals is wasted, even with every threat above answered.
  const lacking = threat.count < ENEMIES_KNOWN ? '' : (threat.who.physical.length ? (threat.who.magic.length ? '' : 'magic') : 'physical');
  items.filter(s => lacking && !fixed.has(s) && !locked.has(s) && defenseOnly(s) === lacking).forEach(s => {
    const other = SPARE_NEEDS.find(n => n.tag === (lacking === 'physical' ? 'MAGIC' : 'PHYS')), byFit = list => list.filter(o => defenseOnly(o) !== lacking && fit(o) >= COUNTER_MIN_FIT).sort((a, b) => fit(b) - fit(a));
    [...byFit(other.items), ...other.usual[type], ...byFit([...state.itemMap.keys()].filter(o => !BOOTS_SLUGS.has(o) && isFinished(o)))]
      .some(o => !items.includes(o) && swap(o, `no ${lacking} damage to defend against, vs ${countEnemies(threat, lacking === 'physical' ? 'magic' : 'physical')}`, { short: `no ${lacking} damage`, out: s }));
  });

  kept.forEach((whys, s) => { if (items.includes(s)) reasons.push({ text: `Kept ${nameOf(s)}: ${whys.join('; ')}`, safe: true }); });

  // Malefic Gun and Malefic Roar ignore the same share of defense, but only the Roar ignores more as the enemy stacks it.
  if (items.includes('malefic-gun') && (threat.fedTank || manual.has('tanks'))) {
    swap('malefic-roar', `more penetration the more defense they buy, vs ${manual.has('tanks') ? 'the tanks you marked' : 'a fed tank'}`, { short: ANSWER_SHORT.tanks, byHand: true });
  }

  chooseBoots({ hero, lane, items, threat, manual, fit, locked, swap, reasons, nameOf });
}

/** Defensive boots only when the enemy team really asks for them; the usual pair stays otherwise, and says so. */
function chooseBoots({ hero, lane, items, threat, manual, fit, locked, swap, reasons, nameOf }) {
  const worn = items.find(s => BOOTS_SLUGS.has(s)), [builds, bought] = getProItems(hero, lane);
  const barefoot = 1 - Object.keys(bought).filter(s => BOOTS_SLUGS.has(s)).reduce((sum, s) => sum + bought[s], 0) / builds;
  if (worn && builds >= PRO_BUILDS_TRUSTED && barefoot >= BOOTS_SOLD) reasons.push({ text: `Late game: ${Math.round(barefoot * 100)}% of ${builds} MPL builds for ${hero.name} end without boots. Once your last item is done, you can sell them for one of the spares`, safe: true });
  if (!worn || locked.has(worn)) return;
  const n = trait => threat.who[trait].length, fedMagic = threat.fedMagic, fedPhys = threat.fedPhys;
  const control = n('heavyCC') >= 3, magicTeam = n('magic') >= 4 || n('magicBurst') >= 2 || (n('magic') >= 3 && n('heavyCC') >= 2) || fedMagic;
  const physicalTeam = n('physical') >= 4 || n('physBurst') >= 2 || fedPhys;
  const marked = (...ks) => ks.some(k => manual.has(k));
  // Which kind of threat has more enemies behind it. A fed enemy counts as two, and a threat marked by hand goes ahead.
  const byControl = control && n('heavyCC') >= (magicTeam ? n('magic') + fedMagic : 0), toughMarked = marked('heavyCC', 'magicBurst', 'magicDps'), warriorMarked = marked('physBurst', 'asBasic');
  const needs = [
    { boots: 'tough-boots', on: toughMarked || control || magicTeam, count: (toughMarked ? 100 : 0) + (byControl ? n('heavyCC') : n('magic') + fedMagic),
      who: toughMarked ? 'the threat you marked' : countEnemies(threat, byControl ? 'heavyCC' : 'magic'),
      text: control || manual.has('heavyCC') ? 'shorter crowd control and Magic Defense' : 'Magic Defense', short: control ? 'vs crowd control' : 'vs magic damage',
      full: n('magic') === 5, oneSided: fedMagic || n('heavyCC') >= 4 || n('magic') >= (worn === 'warrior-boots' && !control ? 4 : 5) },
    { boots: 'warrior-boots', on: warriorMarked || physicalTeam, count: (warriorMarked ? 100 : 0) + n('physical') + fedPhys,
      who: warriorMarked ? 'the threat you marked' : countEnemies(threat, 'physical'), text: 'Physical Defense', short: 'vs physical damage',
      full: n('physical') === 5, oneSided: fedPhys || n('physical') >= (worn === 'tough-boots' && !control ? 4 : 5) }
  ].filter(x => x.on).sort((a, b) => b.count - a.count);   // Tough Boots stay first on a tie: they shorten control as well
  const [first, second] = needs;
  const suits = x => x.boots === worn || manual.size || x.full || (x.oneSided && fit(x.boots) >= BOOTS_EVER) || fit(x.boots) >= BOOTS_SHARE * fit(worn);
  const pick = needs.find(suits), want = pick?.boots;
  const other = pick && (pick === first ? second : first);
  const versus = !other ? '' : (pick !== first ? `. They have ${other.who} too, but this hero buys ${nameOf(other.boots)} far less often`
    : `. That counts ${first.count === second.count ? 'as much as' : 'more than'} ${other.who}${first.count === second.count ? ', and Tough Boots help against both control and magic' : ''}`);
  if (pick && want !== worn && swap(want, `${pick.text}, vs ${pick.who}${versus}`, { short: pick.short, byHand: true })) return;
  if (!threat.count) return;
  reasons.push({ text: want === worn
    ? `Kept ${nameOf(worn)}: ${pick.text}, vs ${pick.who}${versus}`
    : `Kept ${nameOf(worn)}, the usual boots: ${n('magic')} magic, ${n('physical')} physical, ${n('heavyCC')} with heavy crowd control${first ? `. ${nameOf(first.boots)} would help, but this hero rarely gives up ${nameOf(worn)}` : ''}`, safe: true });
}
