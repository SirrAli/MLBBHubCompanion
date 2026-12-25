// The order to buy the items in. The items the build is based on never change and never move: the first two after the
// boots, and the ones a crit or on-hit build only works with together. The enemy team decides the order of the rest.
const CORE_FIRST = 2;
// Two or more items of a kit make it that kind of build. Of a longer kit the first three stay, and Berserker's Fury
// always does: it is the one that raises crit damage.
const BUILD_KITS = [['berserkers-fury', 'haass-claws', 'great-dragon-spear', 'windtalker'], ['corrosion-scythe', 'demon-hunter-sword', 'golden-staff', 'feather-of-heaven']];
const KIT_ITEMS_KEPT = 3;
const URGENT = 1.5; // a threat this strong is answered right after the first two items; 1 is just worth reacting to
const FED_THREAT = { antiHeal: 'fedHealer', tanks: 'fedTank', magicBurst: 'fedMagic', magicDps: 'fedMagic', physBurst: 'fedPhys', asBasic: 'fedPhys' };

/** The first two items after the boots. */
const firstItems = items => items.filter(s => !BOOTS_SLUGS.has(s)).slice(0, CORE_FIRST);

/** Every item of this build that no enemy team changes, in the order of the build. */
function fixedItems(items) {
  const [kit] = BUILD_KITS.map(k => items.filter(s => k.includes(s))).sort((a, b) => b.length - a.length);
  const kept = kit.length < 2 ? [] : [...kit].sort((a, b) => (b === 'berserkers-fury') - (a === 'berserkers-fury')).slice(0, KIT_ITEMS_KEPT);
  return items.filter(s => firstItems(items).includes(s) || kept.includes(s));
}

/** Puts the items that are not fixed in the order this enemy team asks for. Returns where each slot went. */
function orderForEnemies({ items, coreSet, threat, manual, reasons }) {
  const fixed = fixedItems(items), slots = items.map((s, i) => i).filter(i => !BOOTS_SLUGS.has(items[i]) && !fixed.includes(items[i])), moved = items.map((s, i) => i);
  if (!threat.active.size || slots.length < 2) return moved;
  const before = items.slice();
  const answered = s => (ITEM_ANSWERS[s] || []).filter(k => threat.active.has(k)).map(k => {
    const now = manual.has(k) || threat[FED_THREAT[k]];
    return { k, weight: now ? 10 + threat.severity[k] : threat.severity[k] * (k === 'tanks' ? TANKS_COMMON : 1) };
  }).sort((a, b) => b.weight - a.weight)[0];
  // Urgent answers, then the rest of the hero's core, then the other answers, then what is left. An item meant for
  // an enemy who is not here comes last. Within a group the guide's order stays, except that stronger threats go first.
  const rank = s => {
    const best = answered(s);
    if (best && best.weight >= URGENT) return [0, -best.weight];
    if (coreSet.has(s)) return [1, 0];
    if (best) return [2, -best.weight];
    return [(ITEM_ANSWERS[s] || []).some(k => k !== 'tanks') ? 4 : 3, 0];
  };
  const order = slots.slice().sort((a, b) => { const x = rank(before[a]), y = rank(before[b]); return x[0] - y[0] || x[1] - y[1] || a - b; });
  order.forEach((from, n) => { items[slots[n]] = before[from]; moved[from] = slots[n]; });
  const nameOf = s => getItem(s)?.name || s;
  const why = s => { const best = answered(s); return best ? ` (${ANSWER_SHORT[best.k]}${best.weight >= URGENT ? ', needed early' : ''})` : ''; };
  reasons.push({ text: `Buy order: ${fixed.map(nameOf).join(', ')} stay in every game. For this team, ${slots.map(i => nameOf(items[i]) + why(items[i])).join(', then ')}`, safe: true });
  return moved;
}
