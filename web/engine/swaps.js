// Turns the guide's path into the build for this draft, in two steps: the usual build of this hero and lane, then
// swaps against this enemy team. Only the second step counts as a swap, and each one names the enemies behind it.
const ENEMY_NAMES = {
  healers: ['healer', 'healers'], shielders: ['hero with heals or shields', 'heroes with heals or shields'], magic: ['magic hero', 'magic heroes'], magicBurst: ['magic burst hero', 'magic burst heroes'], magicDps: ['magic damage hero', 'magic damage heroes'],
  physBurst: ['physical burst hero', 'physical burst heroes'], asBasic: ['basic-attack hero', 'basic-attack heroes'], physical: ['physical hero', 'physical heroes'],
  tanks: ['tanky hero', 'tanky heroes'], heavyCC: ['crowd control hero', 'crowd control heroes']
};
const MOST_COUNTERS = 2;   // more than this and the build stops being the hero's own
const COUNTER_MIN_FIT = 0.02; // an item bought less than this on the hero gives way to the usual answer for its type
const ALWAYS_BOUGHT = 0.35; // an item this many of the hero's pro builds have stays too; the answer is offered as a spare instead
const BOOTS_MIN_FIT = 0.1;     // heroes that hardly ever buy a pair, such as junglers who need Magic Boots, keep theirs in all but one-sided drafts
const ENEMIES_KNOWN = 4;       // with fewer picked, the missing kind of damage may still come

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

/** What this hero is normally built with in this lane, whoever the enemy is. Changes items in place. */
function tuneToPros({ hero, lane, path, items, proPicks }) {
  const fit = getItemFit(hero, lane, path, NO_THREAT);
  const pool = [...state.itemMap.keys()].filter(s => fit(s) > 0.1).sort((a, b) => fit(b) - fit(a)), taken = new Set(fixedItems(items));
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
function counterEnemies({ hero, lane, enemies, path, items, threat, manual, safe1v2, magic, isFrontline, swaps, swappedIdx, reasons }) {
  const fit = getItemFit(hero, lane, path, threat), nameOf = s => getItem(s)?.name || s;
  const type = isFrontline ? 'tank' : (magic ? 'magic' : 'physical'), locked = new Set();
  const answers = s => (ITEM_ANSWERS[s] || []).filter(k => threat.active.has(k));
  // Defensive and anti-heal items are there for an enemy, so one that answers nobody here is the first to go.
  const idle = s => (ITEM_ANSWERS[s] || []).some(k => k !== 'tanks') && !answers(s).length;
  // Where pros say little about the hero, the guide's own core items take the place of what is always bought.
  const [builds, bought] = getProItems(hero, lane), alwaysBought = s => builds >= PRO_BUILDS_TRUSTED ? (bought[s] || 0) / builds > ALWAYS_BOUGHT : (path.coreItems || []).includes(s);
  const fixed = new Set(fixedItems(items)), core = new Set(items.filter(s => !BOOTS_SLUGS.has(s) && !idle(s) && alwaysBought(s)));

  // An item that is the only answer to another threat stays.
  const onlyAnswer = (o, s) => answers(o).some(k => !answers(s).includes(k) && !items.some(x => x !== o && answers(x).includes(k)));
  const placeFor = (s, byHand) => {
    const clashing = items.filter(o => clashes(s, o));
    if (clashing.length > 1 || (BOOTS_SLUGS.has(s) && !clashing.length)) return -1;
    const free = (clashing.length ? clashing : items.filter(o => !BOOTS_SLUGS.has(o))).filter(o => !locked.has(o) && !fixed.has(o));
    const open = free.filter(o => !core.has(o) && !onlyAnswer(o, s));
    const options = open.length || !byHand ? open : free;
    return options.length ? items.indexOf(options.sort((a, b) => idle(b) - idle(a) || fit(a) - fit(b))[0]) : -1;
  };
  const swap = (s, reason, { safe, short, byHand, out } = {}) => {
    if (items.includes(s)) { locked.add(s); return true; }
    const idx = out ? (fitsInPlaceOf(s, out, items) ? items.indexOf(out) : -1) : placeFor(s, byHand);
    if (idx === -1) return false;
    const from = nameOf(items[idx]);
    items[idx] = s; swappedIdx.add(idx); locked.add(s);
    swaps.push({ slot: idx, item: s, from, to: nameOf(s), reason, short });
    reasons.push({ text: `${from} → ${nameOf(s)}: ${reason}`, safe: !!safe });
    return true;
  };

  // 1) What the player asked for, and guide items written for an enemy in this draft
  if (safe1v2) {
    swap('tough-boots', '1v2 Safe Lane CC & poke resistance', { safe: true, short: 'for a 1v2 lane', byHand: true });
    if (!magic) swap('rose-gold-meteor', '1v2 lane anti-dive lifeline shield', { safe: true, short: 'for a 1v2 lane', byHand: true });
  }
  const enemyNames = (enemies || []).map(s => getHero(s)?.name).filter(Boolean);
  const names = (text, n) => new RegExp(`(^|[^A-Za-z])${n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^A-Za-z]|$)`).test(text);
  (path.flexItems || []).filter(fx => fx.item && ITEM_ANSWERS[fx.item]).forEach(fx => {
    const n = enemyNames.find(name => names(fx.trigger || '', name));
    if (n) swap(fx.item, `guide pick into ${n}`, { short: `vs ${n}` });
  });

  // 2) One item for each threat, the strongest first, unless the build has an answer already. Penetration comes last:
  //    nearly every team has tanks, and nearly every build has some.
  const why = k => {
    const who = countEnemies(threat, k === 'antiHeal' ? (threat.who.healers.length ? 'healers' : 'shielders') : k);
    return `${ANSWER_REASON[k]}${manual.has(k) ? ' (you marked this threat)' : (who ? `, vs ${who}` : '')}`;
  };
  const order = k => (manual.has(k) ? 100 : 0) + (k === 'tanks' ? -10 : 0) + (threat.severity[k] || 0);
  const threats = ['antiHeal', 'tanks', 'magicBurst', 'magicDps', 'physBurst', 'asBasic'].filter(k => threat.active.has(k)).sort((a, b) => order(b) - order(a));
  let room = MOST_COUNTERS;
  const kept = new Map();
  for (const k of threats) {
    const has = items.filter(s => (ITEM_ANSWERS[s] || []).includes(k) && !BOOTS_SLUGS.has(s)).sort((a, b) => fit(b) - fit(a))[0];
    if (has) {
      if (!swappedIdx.has(items.indexOf(has))) kept.set(has, [...(kept.get(has) || []), why(k)]);
      locked.add(has);
      continue;
    }
    const need = SPARE_NEEDS.find(n => n.threats.includes(k)), byHand = manual.has(k);
    if (!need.usual[type].length || (!byHand && !room)) continue;
    const choices = ITEM_CHOICES[k].filter(s => !BOOTS_SLUGS.has(s));
    const bought = choices.filter(s => fit(s) >= COUNTER_MIN_FIT).sort((a, b) => fit(b) - fit(a));
    if ([...bought, ...need.usual[type].filter(s => choices.includes(s)), ...(byHand ? choices : [])].some(s => swap(s, why(k), { short: ANSWER_SHORT[k], byHand })) && !byHand) room--;
  }

  // Defense against a kind of damage nobody on their team deals is wasted, even with every threat above answered.
  const lacking = threat.count < ENEMIES_KNOWN ? '' : (threat.who.physical.length ? (threat.who.magic.length ? '' : 'magic') : 'physical');
  items.filter(s => lacking && !fixed.has(s) && !locked.has(s) && defenseOnly(s) === lacking).forEach(s => {
    const other = SPARE_NEEDS.find(n => n.tag === (lacking === 'physical' ? 'MAGIC' : 'PHYS')), byFit = list => list.filter(o => defenseOnly(o) !== lacking && fit(o) >= COUNTER_MIN_FIT).sort((a, b) => fit(b) - fit(a));
    [...byFit(other.items), ...other.usual[type], ...byFit([...state.itemMap.keys()].filter(o => !BOOTS_SLUGS.has(o)))]
      .some(o => !items.includes(o) && swap(o, `no ${lacking} damage to defend against, vs ${countEnemies(threat, lacking === 'physical' ? 'magic' : 'physical')}`, { short: `no ${lacking} damage`, out: s }));
  });

  kept.forEach((whys, s) => { if (items.includes(s)) reasons.push({ text: `Kept ${nameOf(s)}: ${whys.join('; ')}`, safe: true }); });

  // Malefic Gun and Malefic Roar ignore the same share of defense, but only the Roar ignores more as the enemy stacks it.
  if (items.includes('malefic-gun') && (threat.fedTank || manual.has('tanks'))) {
    swap('malefic-roar', `more penetration the more defense they buy, vs ${manual.has('tanks') ? 'the tanks you marked' : 'a fed tank'}`, { short: ANSWER_SHORT.tanks, byHand: true });
  }

  chooseBoots({ items, threat, manual, fit, locked, swap, reasons, nameOf });
}

/** Defensive boots only when the enemy team really asks for them; the usual pair stays otherwise, and says so. */
function chooseBoots({ items, threat, manual, fit, locked, swap, reasons, nameOf }) {
  const worn = items.find(s => BOOTS_SLUGS.has(s));
  if (!worn || locked.has(worn)) return;
  const n = trait => threat.who[trait].length, fedMagic = threat.fedMagic, fedPhys = threat.fedPhys;
  const control = n('heavyCC') >= 3, magicTeam = n('magic') >= 4 || n('magicBurst') >= 2 || (n('magic') >= 3 && n('heavyCC') >= 2) || fedMagic;
  const physicalTeam = n('physical') >= 4 || n('physBurst') >= 2 || fedPhys;
  const marked = k => manual.has(k) ? 'the threat you marked' : '';
  const tough = marked('heavyCC') || marked('magicBurst') || marked('magicDps') || (control && countEnemies(threat, 'heavyCC')) || (magicTeam && countEnemies(threat, 'magic'));
  const warrior = marked('physBurst') || marked('asBasic') || (physicalTeam && countEnemies(threat, 'physical'));
  // Both can apply at once; then the pair the build has already is right.
  const isTough = Boolean(tough) && !(warrior && worn === 'warrior-boots' && !manual.size), who = isTough ? tough : warrior;
  const want = isTough ? 'tough-boots' : (warrior ? 'warrior-boots' : null);
  const text = isTough ? (control || manual.has('heavyCC') ? 'shorter crowd control and Magic Defense' : 'Magic Defense') : 'Physical Defense';
  // Defense against the kind of damage the enemy hardly has is wasted, so those boots go sooner than ones worn for something else.
  const line = worn === (isTough ? 'warrior-boots' : 'tough-boots') && !control ? 4 : 5;
  const oneSided = manual.size || (isTough ? fedMagic || n('magic') >= line : fedPhys || n('physical') >= line), suits = want && (oneSided || fit(want) >= BOOTS_MIN_FIT);
  if (want && want !== worn && suits && swap(want, `${text}, vs ${who}`, { short: isTough ? (control ? 'vs crowd control' : 'vs magic damage') : 'vs physical damage' })) return;
  if (!threat.count) return;
  reasons.push({ text: want === worn
    ? `Kept ${nameOf(worn)}: ${text}, vs ${who}`
    : `Kept ${nameOf(worn)}, the usual boots: ${n('magic')} magic, ${n('physical')} physical, ${n('heavyCC')} with heavy crowd control${want ? `. ${nameOf(want)} would help, but this hero rarely gives up ${nameOf(worn)}` : ''}`, safe: true });
}
