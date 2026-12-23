// Turns the guide's path into the build for this draft. Changes items, swaps, swappedIdx and reasons in place.
function swapItems({ hero, lane, enemies, path, items, threat, manual, pathByHand, safe1v2, magic, isFrontline, swaps, swappedIdx, reasons }) {
  const act = threat.active, fit = getItemFit(hero, lane, path, threat), nameOf = s => getItem(s)?.name || s;
  const [proBuilds, bought] = getProItems(hero, lane);
  const flex = new Map((path.flexItems || []).filter(fx => fx.item).map(fx => [fx.item, fx.trigger || '']));
  const enemyNames = (enemies || []).map(s => getHero(s)?.name).filter(Boolean);
  const namedEnemy = s => ITEM_ANSWERS[s] && enemyNames.find(n => new RegExp(`(^|[^A-Za-z])${n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^A-Za-z]|$)`).test(flex.get(s) || ''));
  const answers = s => (ITEM_ANSWERS[s] || []).filter(k => act.has(k));
  const locked = new Set();

  // Items that cannot be worn together. Whatever the new one clashes with is what has to go.
  const clash = (s, o) => [BOOTS_SLUGS, LIFEBANE_SLUGS, ARMOR_BUSTER_SLUGS].some(set => set.has(s) && set.has(o))
    || (s === 'golden-staff' && CRIT_CORE_SLUGS.has(o)) || (o === 'golden-staff' && CRIT_CORE_SLUGS.has(s));
  const onlyAnswer = (o, s) => answers(o).some(k => manual.has(k) && !answers(s).includes(k) && !items.some(x => x !== o && answers(x).includes(k)));
  const placeFor = s => {
    const clashing = items.filter(o => clash(s, o));
    if (clashing.length > 1) return -1;
    const options = (clashing.length ? clashing : items.filter(o => !BOOTS_SLUGS.has(o))).filter(o => !locked.has(o) && !onlyAnswer(o, s));
    return options.length && !(BOOTS_SLUGS.has(s) && !clashing.length) ? items.indexOf(options.sort((a, b) => fit(a) - fit(b))[0]) : -1;
  };
  const swap = (idx, s, reason, safe) => {
    const from = nameOf(items[idx]);
    items[idx] = s; swappedIdx.add(idx); locked.add(s);
    swaps.push({ slot: idx, from, to: nameOf(s), reason });
    reasons.push({ text: `${from} → ${nameOf(s)}: ${reason}`, safe: !!safe });
  };
  const force = (s, reason, safe) => {
    if (items.includes(s)) { locked.add(s); return; }
    const idx = placeFor(s);
    if (idx !== -1) swap(idx, s, reason, safe);
  };

  // 1) What the player asked for, and guide items written for an enemy in this draft
  if (safe1v2) {
    force('tough-boots', '1v2 Safe Lane CC & poke resistance', true);
    if (!magic) force('rose-gold-meteor', '1v2 lane anti-dive lifeline shield', true);
  }
  [...flex.keys()].forEach(s => { const n = namedEnemy(s); if (n) force(s, `guide pick into ${n}`); });
  const usual = {
    antiHeal: isFrontline ? 'dominance-ice' : (magic ? 'glowing-wand' : 'sea-halberd'), tanks: isFrontline ? null : (magic ? 'divine-glaive' : 'malefic-roar'),
    magicBurst: 'athenas-shield', magicDps: 'radiant-armor', physBurst: isFrontline ? 'antique-cuirass' : (magic ? 'winter-crown' : 'wind-of-nature'),
    asBasic: isFrontline ? 'chastise-pauldron' : (magic ? 'winter-crown' : 'wind-of-nature'), heavyCC: 'tough-boots'
  };
  [...manual].filter(k => ITEM_CHOICES[k]).sort((a, b) => threat.severity[b] - threat.severity[a]).forEach(k => {
    if (items.some(s => answers(s).includes(k))) { items.filter(s => answers(s).includes(k)).slice(0, 1).forEach(s => locked.add(s)); return; }
    const best = ITEM_CHOICES[k].filter(s => fit(s) >= 0.02 && placeFor(s) !== -1).sort((a, b) => fit(b) - fit(a))[0] || usual[k];
    if (best) force(best, `${ANSWER_REASON[k]} (you marked this threat)`);
  });

  // 2) Then whatever fits this hero, lane and enemy team clearly better than the weakest item.
  //    A path picked by hand only changes to answer the enemy.
  const pool = [...state.itemMap.keys()].filter(s => fit(s) > 0.1 && (!pathByHand || answers(s).length)).sort((a, b) => fit(b) - fit(a));
  for (const s of pool) {
    if (items.includes(s)) continue;
    const idx = placeFor(s);
    if (idx === -1 || fit(s) <= fit(items[idx]) * SWAP_MARGIN) continue;
    const share = proBuilds ? (bought[s] || 0) / proBuilds : 0, best = answers(s).filter(k => THREAT_LIFT[k] > 1).sort((a, b) => threat.severity[b] - threat.severity[a])[0];
    const pro = share > 0 && proBuilds >= 3 ? `in ${Math.round(share * 100)}% of ${proBuilds} MPL builds for ${hero.name} ${lane}` : (getClassItems((hero.role || [])[0], lane).items[s] ? 'common in MPL builds for this role' : 'better fit from the guide');
    swap(idx, s, best ? `${ANSWER_REASON[best]}; ${pro}` : pro);
  }
  const boots = items.find(s => BOOTS_SLUGS.has(s));
  if (boots && !swappedIdx.has(items.indexOf(boots))) reasons.push({ text: `🥾 Boots kept: ${nameOf(boots)}`, safe: true });
}
