function computeCounterBuild(heroSlug, lane, enemies, fedMap, safeLane1v2, selectedBuildId, manualThreats) {
  const hero = getHero(heroSlug);
  if (!hero) return null;
  const effLane = lane || getHeroLanes(hero)[0] || 'Gold';
  const effSafe1v2 = Boolean(safeLane1v2 && effLane === 'Gold');
  const threat = analyzeEnemies(enemies, fedMap, manualThreats);
  const act = threat.active, manual = new Set(manualThreats || []);
  const reasons = [], swaps = [], swappedIdx = new Set();
  const customSlots = getCustomSlots(heroSlug);
  const curated = (hero.builds && hero.builds.length) ? hero.builds : [inferFallbackBuild(hero, effLane)];
  let chosen = curated[0], isCustomSelected = false;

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
    chosen = laneDefault;
    let bestSc = -999;
    const fit = getItemFit(hero, effLane, null, threat);
    for (const b of lanePaths) {
      const pathItems = (b.items || []).map(it => typeof it === 'string' ? it : it.slug);
      let sc = (b === laneDefault ? 0.3 : 0) + pathItems.reduce((sum, slug) => sum + fit(slug), 0);
      if (effSafe1v2 && /safe|defens|sustain|surviv/.test(`${b.name} ${b.notes || ''}`.toLowerCase())) sc += 1.5;
      // A path written for a threat counts when that threat is strong or was marked by hand.
      act.forEach(k => { if (PATH_NAME_WORDS[k]?.test(b.name || '')) sc += manual.has(k) ? 1.5 : 0.25 * Math.min(2, threat.severity[k] || 0); });
      if (sc > bestSc) { bestSc = sc; chosen = b; }
    }
    if (chosen !== laneDefault) reasons.push({ text: `Auto-selected "${chosen.name}" path for this enemy draft`, safe: effSafe1v2 });
  }

  let items = Array.from(new Set((chosen.items || []).map(it => typeof it === 'string' ? it : it.slug).filter(Boolean)));
  const fillerPool = ['immortality','rose-gold-meteor','athenas-shield','antique-cuirass','queens-wings','winter-crown'];
  for (const fl of fillerPool) {
    if (items.length >= 6) break;
    if (!items.includes(fl)) items.push(fl);
  }
  const coreSet = new Set(chosen.coreItems || []);
  let emblem = chosen.emblem ? JSON.parse(JSON.stringify(chosen.emblem)) : null;
  let spell = chosen.spell ? Object.assign({}, chosen.spell) : { slug: 'flicker', name: 'Flicker' };
  let blessing = chosen.blessing ? Object.assign({}, chosen.blessing) : null;

  const roles = hero.role || [];
  // Follow the damage type of the build itself: some heroes have both a physical and a magic path.
  const buildStats = aggregateBuildStats(items);
  const magic = buildStats.magicpower === buildStats.physatk ? isMagicHero(hero) : buildStats.magicpower > buildStats.physatk;
  const tankSup = isTankSup(hero);
  const isAssassinRoam = (effLane === 'Roam' && roles.includes('Assassin') && !roles.includes('Tank') && !roles.includes('Support'));
  const isFighterRoam = (effLane === 'Roam' && roles.includes('Fighter') && !roles.includes('Assassin'));
  const isFrontline = tankSup || isFighterRoam;
  const isMagicCarry = magic && !isFrontline;

  if (!isCustomSelected) {
    swapItems({ hero, lane: effLane, enemies, path: chosen, items, threat, manual, pathByHand: selectedBuildId === chosen.id, safe1v2: effSafe1v2, magic, isFrontline, swaps, swappedIdx, reasons });

    // Battle spell
    if (act.has('suppress')) {
      reasons.push({ text: `⛔ Suppression Warning: Purify cannot cleanse suppression${threat.suppressNames.length ? ` (${threat.suppressNames.join(', ')})` : ''}. Keep your distance and hold Flicker.`, safe: true });
    } else if (act.has('heavyCC') && threat.severity.heavyCC >= 1 && spell.slug !== 'purify') {
      const canAutoPurify = (effLane === 'Gold' || effLane === 'Mid')
        ? !isFrontline
        : (effLane === 'EXP' && !isFrontline && !['vengeance','petrify','arrival','revitalize'].includes(spell.slug) && ((hero.stats?.durability || 50) < 60));
      if (canAutoPurify) {
        spell = { slug: 'purify', name: 'Purify' };
        reasons.push({ text: 'Battle Spell → Purify: Heavy hard-CC draft', safe: true });
      }
    } else if (effSafe1v2 && effLane === 'Gold' && spell.slug === 'inspire' && act.has('heavyCC')) {
      spell = { slug: 'flicker', name: 'Flicker' };
      reasons.push({ text: 'Battle Spell → Flicker: safer 1v2 escape', safe: true });
    }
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

  // Manual 1-Tap Flex Swap (applied BEFORE final rule enforcement so passive conflicts are replaced cleanly!)
  // Swaps the guide suggests, the ones that answer this enemy team first.
  const answersNow = fx => (ITEM_ANSWERS[fx.item] || []).reduce((sum, k) => sum + (act.has(k) ? threat.severity[k] || 1 : 0), 0);
  const allFlexItems = (chosen.flexItems || []).filter(fx => fx.item).sort((a, b) => answersNow(b) - answersNow(a)).slice(0, 4);
  const spSwap = state.draft.activeSpareSwap;
  let appliedSpareSlug = null;
  if (spSwap && spSwap.heroSlug === heroSlug && spSwap.item && !items.includes(spSwap.item)) {
    let repIdx = -1;
    if (LIFEBANE_SLUGS.has(spSwap.item)) repIdx = items.findIndex(s => LIFEBANE_SLUGS.has(s));
    else if (ARMOR_BUSTER_SLUGS.has(spSwap.item)) repIdx = items.findIndex(s => ARMOR_BUSTER_SLUGS.has(s));
    else if (BOOTS_SLUGS.has(spSwap.item)) repIdx = items.findIndex(s => BOOTS_SLUGS.has(s));
    if (repIdx === -1 && spSwap.replace) repIdx = items.indexOf(spSwap.replace);
    if (repIdx === -1) repIdx = items.length - 1;
    const oldNm = getItem(items[repIdx])?.name || items[repIdx];
    const newNm = getItem(spSwap.item)?.name || spSwap.item;
    items[repIdx] = spSwap.item;
    swappedIdx.add(repIdx);
    appliedSpareSlug = spSwap.item;
    swaps.push({ slot: repIdx, item: spSwap.item, from: oldNm, to: newNm, reason: spSwap.trigger || 'Manual Flex Swap' });
    reasons.unshift({ text: `🔄 Manual Flex Swap: ${oldNm} → ${newNm}`, safe: true });
  }

  // Final MLBB Unique Passive Guard + Guaranteed 6 Unique Slots
  const lockedForRules = new Set(coreSet);
  if (appliedSpareSlug) lockedForRules.add(appliedSpareSlug);
  items = enforceMlbbRules(items, lockedForRules, reasons);
  for (const fl of fillerPool) {
    if (items.length >= 6) break;
    if (!items.includes(fl)) items.push(fl);
  }

  const totalCost = items.reduce((sum, s) => sum + (getItem(s)?.cost || 0), 0);
  const spareItems = allFlexItems.filter(fx => !items.includes(fx.item) || fx.item === appliedSpareSlug).slice(0, 3);
  const itemReasons = explainItems({ hero, lane: effLane, path: chosen, isCustom: isCustomSelected, items, swaps, appliedSpareSlug, threat, manual });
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
    hero, lane: effLane,
    pathId: chosen.id, pathName: chosen.name, notes: chosen.notes || '',
    availablePaths: curated, customSlots,
    items, coreSet, swappedIdx, swaps, spareItems, appliedSpareSlug, totalCost,
    emblem, spell, blessing, threat, reasons, liveMatchups,
    itemReasons, buildConfidence: rateBuild(itemReasons)
  };
}
