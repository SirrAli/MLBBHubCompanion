// Why each item is in the build, for the item tiles, the item window and the floating bar.
const PRO_BUILDS_SHOWN = 3;    // fewer builds than this say nothing about an item
const PRO_BUILDS_TRUSTED = 10; // from here on the share is steady enough to count fully
const PRO_SHARE_SHOWN = 0.2;   // below this, the guide is the better reason to buy it

/** What stands behind an item on this hero and lane, leaving the enemy team out. */
function itemBasis(hero, lane, path, slug) {
  const [builds, bought] = getProItems(hero, lane), n = bought[slug] || 0, share = builds ? n / builds : 0;
  const listed = (path?.items || []).some(it => (typeof it === 'string' ? it : it.slug) === slug);
  const inGuide = listed || (path?.flexItems || []).some(fx => fx.item === slug);
  // Heroes without a guide get a path of our own, and some lanes borrow the guide's path for another lane.
  const written = (hero.builds || []).includes(path), forLane = String(path?.roleContext || '').toLowerCase().includes(lane.toLowerCase());
  if (builds >= PRO_BUILDS_SHOWN && share > 0 && (share >= PRO_SHARE_SHOWN || !inGuide)) {
    const percent = Math.round(share * 100), few = builds < PRO_BUILDS_TRUSTED;
    return { source: 'games', text: `in ${few ? n : `${percent}%`} of ${builds} MPL builds for ${hero.name} ${lane}`, short: few ? `${n} of ${builds} pros` : `${percent}% of pros`, thin: few || share < PRO_SHARE_SHOWN };
  }
  if (inGuide && written && !forLane) return { source: 'estimate', text: `from the guide's ${path.roleContext} build, not ${lane}`, short: `${path.roleContext} build` };
  if (inGuide && written) {
    const core = (path.coreItems || []).includes(slug);
    return { source: 'guide', text: core ? 'core item in the guide' : (listed ? 'part of the guide build' : 'swap from the guide'), short: core ? 'Guide core' : 'Guide' };
  }
  const role = (hero.role || [])[0];
  if (getClassItems(role, lane).items[slug]) return { source: 'estimate', text: `pros buy it on other ${role} heroes in ${lane}`, short: `${role} item` };
  return { source: 'estimate', text: 'our own pick for this slot', short: 'Our pick' };
}

/** Per item: what it answers in this draft, if anything, and what it rests on. */
function explainItems({ hero, lane, path, isCustom, items, swaps, appliedSpareSlug, threat, manual }) {
  const answered = slug => (ITEM_ANSWERS[slug] || [])
    .filter(k => threat.active.has(k) && (THREAT_LIFT[k] > 1 || manual.has(k)))
    .sort((a, b) => threat.severity[b] - threat.severity[a])[0];
  return items.map(slug => {
    const short = swaps.filter(s => s.item === slug).pop()?.short || ANSWER_SHORT[answered(slug)] || '';
    if (slug === appliedSpareSlug) return { answers: short, basis: { source: 'player', text: 'you swapped it in', short: 'Your swap' } };
    if (isCustom) return { answers: short, basis: { source: 'player', text: 'from your saved build', short: 'Your build' } };
    return { answers: short, basis: itemBasis(hero, lane, path, slug) };
  });
}

/** How sure the app is about the build as a whole. */
function rateBuild(itemReasons) {
  const rated = itemReasons.map(r => r.basis).filter(b => b.source !== 'player');
  if (!rated.length) return null;
  const count = source => rated.filter(b => b.source === source && !b.thin).length;
  const games = count('games'), known = rated.filter(b => b.source !== 'estimate').length;
  const confidence = games / rated.length >= HIGH_GAMES_SHARE ? 'high' : (known / rated.length >= MEDIUM_KNOWN_SHARE ? 'medium' : 'low');
  return { confidence, basis: games ? `Pros buy ${games === rated.length ? 'all' : `${games} of`} ${rated.length} items` : (known ? 'From the guide, few or no pro games' : 'No guide or pro games for this') };
}
