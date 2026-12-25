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

  const keepLegal = () => {
    items = enforceMlbbRules(items, new Set([...coreSet, ...appliedSpares]), reasons);
    for (const fl of fillerPool) {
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
  // A slot that ended up with the guide's own item again is not a swap.
  const guideItems = (chosen.items || []).map(it => typeof it === 'string' ? it : it.slug);
  [...swappedIdx].filter(i => items[i] === guideItems[i]).forEach(i => swappedIdx.delete(i));
  swaps.splice(0, swaps.length, ...swaps.filter(s => swappedIdx.has(s.slot)));

  const totalCost = items.reduce((sum, s) => sum + (getItem(s)?.cost || 0), 0);
  const spareItems = pickSpares({ hero, lane: effLane, enemies, path: chosen, items, coreSet, appliedSpares, threat, fit, magic, isFrontline });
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
    hero, lane: effLane,
    pathId: chosen.id, pathName: chosen.name, notes: chosen.notes || '',
    availablePaths: curated, customSlots,
    items, coreSet, swappedIdx, swaps, spareItems, appliedSpares: [...appliedSpares], totalCost,
    emblem, spell, blessing, threat, reasons, liveMatchups,
    itemReasons, buildConfidence: rateBuild(itemReasons)
  };
}
