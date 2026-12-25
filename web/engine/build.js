const MAGE_ITEMS = 5, SUPPORT_ITEMS = 3;
const FILLER_ITEMS = ['immortality','rose-gold-meteor','athenas-shield','antique-cuirass','queens-wings','winter-crown'];

/** The six items of a guide path, filled up where the guide lists fewer. */
function pathItemsOf(path) {
  const items = Array.from(new Set((path.items || []).map(it => typeof it === 'string' ? it : it.slug).filter(Boolean)));
  FILLER_ITEMS.forEach(s => { if (items.length < 6 && !items.includes(s)) items.push(s); });
  return items;
}

function computeCounterBuild(heroSlug, lane, enemies, fedMap, safeLane1v2, selectedBuildId, manualThreats) {
  const hero = getHero(heroSlug);
  if (!hero) return null;
  const effLane = lane || getHeroLanes(hero)[0] || 'Gold';
  const effSafe1v2 = Boolean(safeLane1v2 && effLane === 'Gold');
  const threat = analyzeEnemies(enemies, fedMap, manualThreats);
  const act = threat.active, manual = new Set(manualThreats || []);
  const reasons = [], swaps = [], swappedIdx = new Set(), proPicks = [], loadoutSwaps = { spell: null, talents: [] };
  const customSlots = getCustomSlots(heroSlug);
  const curated = (hero.builds && hero.builds.length) ? hero.builds : [inferFallbackBuild(hero, effLane)];
  let chosen = curated[0], isCustomSelected = false, usualBoots = null, usualSpell = null;

  if (selectedBuildId && selectedBuildId.startsWith('custom_')) {
    const sIdx = parseInt(selectedBuildId.split('_')[1], 10);
    const cs = customSlots[sIdx];
    if (cs && cs.items && cs.items.length === 6) {
      isCustomSelected = true;
      chosen = { id: selectedBuildId, name: cs.label || `Custom #${sIdx+1}`, roleContext: effLane, notes: `Your saved custom loadout slot #${sIdx+1}.`, items: cs.items, coreItems: [], emblem: cs.emblem || curated[0].emblem, spell: cs.spell || curated[0].spell, blessing: cs.blessing !== undefined ? cs.blessing : curated[0].blessing, flexItems: [] };
    }
  } else if (selectedBuildId && selectedBuildId !== 'auto') {
    chosen = curated.find(b => b.id === selectedBuildId) || curated[0];
  } else if (curated.length > 1) {
    const lanePaths = buildsForLane(hero, effLane).length ? buildsForLane(hero, effLane) : curated;
    const laneDefault = lanePaths[0];
    const bestPath = (against, paths) => {
      const fit = getItemFit(hero, effLane, null, against);
      let best = paths[0], bestSc = -999;
      for (const b of paths) {
        const pathItems = (b.items || []).map(it => typeof it === 'string' ? it : it.slug);
        let sc = (b === laneDefault ? 0.3 : 0) + pathItems.reduce((sum, slug) => sum + fit(slug), 0);
        if (effSafe1v2 && /safe|defens|sustain|surviv/.test(`${b.name} ${b.notes || ''}`.toLowerCase())) sc += 1.5;
        // A path written for a threat counts when that threat is strong or was marked by hand.
        against.active.forEach(k => { if (PATH_NAME_WORDS[k]?.test(b.name || '')) sc += manual.has(k) ? 1.5 : 0.25 * Math.min(2, against.severity[k] || 0); });
        if (sc > bestSc) { bestSc = sc; best = b; }
      }
      return best;
    };
    const usualPath = bestPath(NO_THREAT, lanePaths);
    // Another path may suit this team better, but only one with the same fixed items in the same slots.
    const tuned = b => { const list = pathItemsOf(b); tuneToPros({ hero, lane: effLane, path: b, items: list, proPicks: [] }); return list; };
    const baseOf = b => { const list = tuned(b); return fixedItems(list).map(s => list.indexOf(s) + s).join(); };
    chosen = bestPath(threat, lanePaths.filter(b => b === usualPath || baseOf(b) === baseOf(usualPath)));
    // The boots have rules of their own, so another path does not change them.
    usualSpell = usualPath.spell || null;
    if (chosen !== usualPath) usualBoots = tuned(usualPath).find(s => BOOTS_SLUGS.has(s));
    if (chosen !== usualPath) reasons.push({ text: `Path: ${usualPath.name} → ${chosen.name}, which suits this enemy team better`, safe: effSafe1v2 });
  }

  let items = pathItemsOf(chosen);
  let usualItems = items.slice();
  const coreSet = new Set(chosen.coreItems || []);
  let emblem = chosen.emblem ? JSON.parse(JSON.stringify(chosen.emblem)) : null;
  // The usual Purify stays or goes by the crowd control they have (counterSpell), not by the path.
  const pathSpell = usualSpell?.slug === 'purify' ? usualSpell : chosen.spell;
  let spell = pathSpell ? Object.assign({}, pathSpell) : { slug: 'flicker', name: 'Flicker' };
  let blessing = chosen.blessing ? Object.assign({}, chosen.blessing) : null;

  const roles = hero.role || [];
  // Follow the damage type of the build itself: some heroes have both a physical and a magic path.
  const buildStats = aggregateBuildStats(items);
  const magic = buildStats.magicpower === buildStats.physatk ? isMagicHero(hero) : buildStats.magicpower > buildStats.physatk;
  const tankSup = isTankSup(hero);
  const isAssassinRoam = (effLane === 'Roam' && roles.includes('Assassin') && !roles.includes('Tank') && !roles.includes('Support'));
  const isFighterRoam = (effLane === 'Roam' && roles.includes('Fighter') && !roles.includes('Assassin'));
  // A support or tank built with nothing but magic items is a mage, and one with half of them buys a support's answers.
  const magicItems = items.filter(s => getItem(s)?.stats?.magicpower).length, isFrontline = (tankSup || isFighterRoam) && magicItems < MAGE_ITEMS;
  const type = isFrontline ? (magicItems >= SUPPORT_ITEMS ? 'support' : 'tank') : (magic ? 'magic' : 'physical');
  const isMagicCarry = magic && !isFrontline;

  if (!isCustomSelected) {
    // A path picked by hand stays the way the guide wrote it until an enemy asks for a change.
    if (selectedBuildId !== chosen.id) tuneToPros({ hero, lane: effLane, path: chosen, items, proPicks });
    if (usualBoots) items = items.map(s => BOOTS_SLUGS.has(s) ? usualBoots : s);
    usualItems = items.slice();
    if (proPicks.length) reasons.push({ text: `Usual build: ${proPicks.map(p => `${getItem(p.item).name} instead of the guide's ${getItem(p.from)?.name || p.from}`).join(', ')}, because pros buy that more. Not a swap against this team.`, safe: true });
    counterEnemies({ hero, lane: effLane, enemies, path: chosen, items, threat, manual, safe1v2: effSafe1v2, magic, type, swaps, swappedIdx, reasons });
    const movedTo = orderForEnemies({ items, coreSet, threat, manual, reasons });
    swaps.forEach(x => { x.slot = movedTo[x.slot]; });
    const swapped = [...swappedIdx]; swappedIdx.clear(); swapped.forEach(i => swappedIdx.add(movedTo[i]));

    if (act.has('suppress')) {
      reasons.push({ text: `⛔ Suppression Warning: Purify cannot cleanse suppression${threat.suppressNames.length ? ` (${threat.suppressNames.join(', ')})` : ''}. Keep your distance and hold Flicker.`, safe: true });
    }
    const other = counterSpell({ lane: effLane, spell, usual: usualSpell || spell, threat, manual, isFrontline, hero, enemies, magic });
    if (other) {
      // Back to the usual spell is no swap, although the path chosen for this team names another one.
      const from = usualSpell || spell;
      if (other.slug !== from.slug) {
        loadoutSwaps.spell = { from: from.name, reason: other.reason };
        reasons.push({ text: `Battle spell: ${from.name} → ${other.name}: ${other.reason}`, safe: true });
      }
      spell = { slug: other.slug, name: other.name };
    }
    loadoutSwaps.talents = counterTalents({ hero, lane: effLane, emblem, spell, threat, manual, magic, isFrontline });
    loadoutSwaps.talents.forEach(c => reasons.push({ text: `Talent: ${c.from} → ${c.to}: ${c.reason}`, safe: false }));
  }

  // Lane Spell & Blessing Enforcement (including Dire Hit for Assassin Roam!)
  if (!isCustomSelected) {
    if (effLane === 'Jungle') {
      spell = { slug: 'retribution', name: 'Retribution' };
      if (!blessing || !JUNGLE_BLESSINGS.some(b => b.slug === blessing.slug)) {
        blessing = isFrontline ? JUNGLE_BLESSINGS[2] : (isMagicCarry ? JUNGLE_BLESSINGS[1] : JUNGLE_BLESSINGS[0]);
      }
    } else if (effLane === 'Roam') {
      if (!blessing || !ROAM_BLESSINGS.some(b => b.slug === blessing.slug)) {
        blessing = (HEAL_SHIELD_HEROES.has(hero.slug) && roles.includes('Support'))
          ? ROAM_BLESSINGS[2]
          : (isAssassinRoam ? ROAM_BLESSINGS[3] : ROAM_BLESSINGS[0]);
      }
      if (spell.slug === 'retribution') spell = { slug: 'flicker', name: 'Flicker' };
    } else {
      blessing = null;
      if (spell.slug === 'retribution') spell = { slug: 'flicker', name: 'Flicker' };
    }
  }

  const keepLegal = () => {
    items = enforceMlbbRules(items, new Set([...coreSet, ...appliedSpares]), reasons);
    for (const fl of FILLER_ITEMS) {
      if (items.length >= 6) break;
      if (!items.includes(fl)) items.push(fl);
    }
  };
  // Spares the player swapped in, in that order. A later one may push out an earlier one.
  const appliedSpares = new Set(), fit = getItemFit(hero, effLane, chosen, threat);
  keepLegal();
  const spSwap = state.draft.activeSpareSwap;
  (spSwap && spSwap.heroSlug === heroSlug ? spSwap.items || [spSwap] : []).filter(step => getItem(step.item)).forEach(({ item: slug, replace }) => {
    const context = { items, path: chosen, coreSet, appliedSpares, fit, threat };
    // The build may have changed since the tap, so the item that went then may not be here now.
    const out = fitsInPlaceOf(slug, replace, items) ? replace : itemToDrop(slug, context);
    if (!out) return;
    const slot = items.indexOf(out), oldNm = getItem(out)?.name || out, newNm = getItem(slug).name;
    items[slot] = slug;
    swappedIdx.add(slot);
    appliedSpares.delete(out); appliedSpares.add(slug);
    swaps.push({ slot, item: slug, from: oldNm, to: newNm, reason: 'your spare item' });
    reasons.unshift({ text: `🔄 Your swap: ${oldNm} → ${newNm}`, safe: true });
  });
  keepLegal();
  // A slot that ended up with its usual item again is not a swap.
  [...swappedIdx].filter(i => usualItems.includes(items[i])).forEach(i => swappedIdx.delete(i));
  swaps.splice(0, swaps.length, ...swaps.filter(s => swappedIdx.has(s.slot)));

  const totalCost = items.reduce((sum, s) => sum + (getItem(s)?.cost || 0), 0);
  const spareItems = pickSpares({ hero, lane: effLane, enemies, path: chosen, items, coreSet, appliedSpares, threat, fit, magic, type });
  const itemReasons = explainItems({ hero, lane: effLane, path: chosen, isCustom: isCustomSelected, items, swaps, appliedSpares, threat, manual });
  const liveMatchups = [];
  (enemies || []).forEach((es, slotIdx) => {
    if (!es) return;
    const eh = getHero(es); if (!eh) return;
    const isMirror = LANES[slotIdx] === effLane;
    const m = getMatchup(hero, es); if (!m || (m.src === 'est' && Math.abs(m.pp) < EST_SHOWN)) return;
    liveMatchups.push({ enemy: eh, enemyLane: LANES[slotIdx], isMirror, kind: m.pp < 0 ? 'weak' : 'strong', adv: Math.abs(m.pp), src: m.src, dur: m.dur, tip: m.tip || (m.src === 'est' ? `Estimated from both kits; no measured data for this pair.` : (m.pp < 0 ? `Play cautiously vs ${eh.name}.` : `Favorable trades vs ${eh.name}.`)) });
  });
  liveMatchups.sort((a, b) => (b.isMirror ? 1 : 0) - (a.isMirror ? 1 : 0));

  return {
    hero, lane: effLane, type,
    pathId: chosen.id, pathName: chosen.name, notes: chosen.notes || '',
    availablePaths: curated, customSlots,
    items, coreSet, fixed: isCustomSelected ? [] : fixedItems(items), swappedIdx, swaps, proPicks: proPicks.filter(p => items.includes(p.item)), spareItems, appliedSpares: [...appliedSpares], totalCost,
    emblem, spell, blessing, loadoutSwaps, threat, reasons, liveMatchups,
    itemReasons, buildConfidence: rateBuild(itemReasons)
  };
}
