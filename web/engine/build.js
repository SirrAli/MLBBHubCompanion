// Draft paths for this lane first: a Jungle path must never win for an EXP pick when an EXP path exists.
function buildsForLane(hero, lane) {
  const all = (hero.builds || []);
  const fit = all.filter(b => String(b.roleContext || '').toLowerCase().includes(String(lane || '').toLowerCase()));
  return fit.length ? fit : all;
}

function inferFallbackBuild(h, lane) {
  const r = h.role || [], magic = isMagicHero(h), eff = lane || (h.lane && h.lane[0]) || 'Gold';
  if (r.includes('Marksman')) return { id:'auto-mm', name:'Gold Lane Crit Default', roleContext:eff, notes:'Balanced crit core with sustain and armor penetration.', items:['swift-boots','windtalker','berserkers-fury','haass-claws','malefic-gun','rose-gold-meteor'], coreItems:['windtalker','berserkers-fury','haass-claws'], emblem:{slug:'marksman',name:'Marksman Emblem',talents:[{slug:'fatal',name:'Fatal',bucket:'standard'},{slug:'bargain-hunter',name:'Bargain Hunter',bucket:'standard'},{slug:'quantum-charge',name:'Quantum Charge',bucket:'core'}]}, spell:{slug:eff==='Jungle'?'retribution':'flicker',name:eff==='Jungle'?'Retribution':'Flicker'}, blessing:null, flexItems:[] };
  if (magic && !r.includes('Tank')) return { id:'auto-mage', name:'Mid Burst Default', roleContext:eff, notes:'Standard magic damage progression with burn and penetration.', items:['arcane-boots','glowing-wand','lightning-truncheon','holy-crystal','divine-glaive','blood-wings'], coreItems:['glowing-wand','holy-crystal','divine-glaive'], emblem:{slug:'mage',name:'Mage Emblem',talents:[{slug:'rupture',name:'Rupture',bucket:'standard'},{slug:'weapons-master',name:'Weapons Master',bucket:'standard'},{slug:'lethal-ignition',name:'Lethal Ignition',bucket:'core'}]}, spell:{slug:eff==='Jungle'?'retribution':'flicker',name:eff==='Jungle'?'Retribution':'Flicker'}, blessing:null, flexItems:[] };
  if (r.includes('Tank') || r.includes('Support')) return { id:'auto-tank', name:'Roam Frontline Default', roleContext:eff, notes:'Durable teamfight engagement with anti-heal and mixed resistances.', items:['tough-boots','dominance-ice','antique-cuirass','athenas-shield','immortality','guardian-helmet'], coreItems:['dominance-ice','antique-cuirass','athenas-shield'], emblem:{slug:'tank',name:'Tank Emblem',talents:[{slug:'vitality',name:'Vitality',bucket:'standard'},{slug:'tenacity',name:'Tenacity',bucket:'standard'},{slug:'concussive-blast',name:'Concussive Blast',bucket:'core'}]}, spell:{slug:'flicker',name:'Flicker'}, blessing:eff==='Roam'?ROAM_BLESSINGS[0]:null, flexItems:[] };
  if (r.includes('Assassin')) return { id:'auto-assn', name:'Jungle Burst Default', roleContext:eff, notes:'High mobility burst core targeting backline carries.', items:['magic-boots','hunter-strike','blade-of-the-heptaseas','malefic-roar','blade-of-despair','rose-gold-meteor'], coreItems:['hunter-strike','malefic-roar','blade-of-despair'], emblem:{slug:'assassin',name:'Assassin Emblem',talents:[{slug:'thrill',name:'Thrill',bucket:'standard'},{slug:'seasoned-hunter',name:'Seasoned Hunter',bucket:'standard'},{slug:'lethal-ignition',name:'Lethal Ignition',bucket:'core'}]}, spell:{slug:eff==='Jungle'?'retribution':'execute',name:eff==='Jungle'?'Retribution':'Execute'}, blessing:eff==='Jungle'?JUNGLE_BLESSINGS[0]:null, flexItems:[] };
  return { id:'auto-fighter', name:'EXP Sustain Bruiser', roleContext:eff, notes:'Balanced fighter sustain and frontline durability.', items:['tough-boots','war-axe','brute-force-breastplate','queens-wings','malefic-roar','immortality'], coreItems:['war-axe','brute-force-breastplate','queens-wings'], emblem:{slug:'fighter',name:'Fighter Emblem',talents:[{slug:'thrill',name:'Thrill',bucket:'standard'},{slug:'festival-of-blood',name:'Festival of Blood',bucket:'standard'},{slug:'brave-smite',name:'Brave Smite',bucket:'core'}]}, spell:{slug:eff==='Jungle'?'retribution':'vengeance',name:eff==='Jungle'?'Retribution':'Vengeance'}, blessing:null, flexItems:[] };
}

function enforceMlbbRules(slugs, lockedSet, reasons) {
  const out = [], seen = new Set();
  let hasBoots = false, hasLifebane = false, hasArmorBuster = false;
  const hasGS = slugs.includes('golden-staff');
  for (let s of slugs) {
    if (!s || seen.has(s)) continue;
    if (BOOTS_SLUGS.has(s)) { if (hasBoots) continue; hasBoots = true; }
    if (LIFEBANE_SLUGS.has(s)) { if (hasLifebane) { reasons.push({ text:`Rule Guard: avoided duplicate Lifebane (${getItem(s)?.name || s})`, safe:false }); continue; } hasLifebane = true; }
    if (ARMOR_BUSTER_SLUGS.has(s)) { if (hasArmorBuster) { reasons.push({ text:`Rule Guard: avoided duplicate Armor Buster (${getItem(s)?.name || s})`, safe:false }); continue; } hasArmorBuster = true; }
    if (hasGS && CRIT_CORE_SLUGS.has(s) && !lockedSet.has(s)) {
      reasons.push({ text:`Golden Staff Guard: prevented Crit conflict (${getItem(s)?.name || s})`, safe:false });
      s = seen.has('demon-hunter-sword') ? 'corrosion-scythe' : 'demon-hunter-sword';
      if (seen.has(s)) continue;
    }
    seen.add(s); out.push(s);
  }
  return out.slice(0, 6);
}

function computeCounterBuild(heroSlug, lane, enemies, fedMap, safeLane1v2, selectedBuildId, manualThreats) {
  const hero = getHero(heroSlug);
  if (!hero) return null;
  const effLane = lane || getHeroLanes(hero)[0] || 'Gold';
  const effSafe1v2 = Boolean(safeLane1v2 && effLane === 'Gold');
  const threat = analyzeEnemies(enemies, fedMap, manualThreats);
  const act = threat.active;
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
    for (const b of lanePaths) {
      let sc = b === laneDefault ? 2 : 0;
      const txt = `${b.name} ${b.notes || ''}`.toLowerCase();
      if (effSafe1v2 && /safe|defens|sustain|surviv/.test(txt)) sc += 6;
      // A path earns points for being named after an active threat and for already holding items that answer it.
      const pathItems = (b.items || []).map(it => typeof it === 'string' ? it : it.slug);
      act.forEach(k => {
        const sev = Math.min(2, threat.severity[k] || 0);
        if (PATH_NAME_WORDS[k]?.test(b.name || '')) sc += 3 * sev;
        if (pathItems.some(s => (ITEM_ANSWERS[s] || []).includes(k))) sc += 1.5 * sev;
      });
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
  const isMM = roles.includes('Marksman') && !isFrontline;
  const isPhysMM = isMM && !magic;
  const isMagicCarry = magic && !isFrontline;
  const isFighter = !isFrontline && !isMM && !magic && roles.includes('Fighter');
  const isAssassin = !isFrontline && !isMM && !magic && !isFighter && roles.includes('Assassin');

  if (!isCustomSelected && (act.size > 0 || effSafe1v2)) {
    let nonBootSwaps = 0;
    const maxNonBootSwaps = isFrontline ? 3 : 2;
    const trySwap = (targetSlug, newSlug, reason, safeFlag) => {
      if (!newSlug || items.includes(newSlug)) return false;
      const isBootSwap = BOOTS_SLUGS.has(newSlug);
      if (!isBootSwap && nonBootSwaps >= maxNonBootSwaps) return false;
      const hasGS = items.includes('golden-staff');
      if (hasGS && CRIT_CORE_SLUGS.has(newSlug)) return false;
      if (newSlug === 'golden-staff' && items.some(s => CRIT_CORE_SLUGS.has(s))) return false;
      if (LIFEBANE_SLUGS.has(newSlug) && items.some(s => LIFEBANE_SLUGS.has(s) && s !== targetSlug)) return false;
      if (ARMOR_BUSTER_SLUGS.has(newSlug) && items.some(s => ARMOR_BUSTER_SLUGS.has(s) && s !== targetSlug)) return false;
      // Never spend a swap on removing the only answer to a threat that is active, or on trading like for like.
      const newAnswers = ITEM_ANSWERS[newSlug] || [];
      const isNeeded = s => (ITEM_ANSWERS[s] || []).some(k => act.has(k) && !newAnswers.includes(k) && !items.some(o => o !== s && (ITEM_ANSWERS[o] || []).includes(k)));
      if (!isBootSwap && targetSlug && items.includes(targetSlug)) {
        const oldAnswers = (ITEM_ANSWERS[targetSlug] || []).filter(k => act.has(k)), gains = newAnswers.filter(k => act.has(k));
        if (isNeeded(targetSlug) || (oldAnswers.length && gains.every(k => oldAnswers.includes(k)))) return false;
      }

      let idx = targetSlug ? items.indexOf(targetSlug) : -1;
      if (idx !== -1 && swappedIdx.has(idx)) return false;
      if (idx === -1) {
        for (let i = items.length - 1; i >= 1; i--) {
          if (!BOOTS_SLUGS.has(items[i]) && !coreSet.has(items[i]) && !swappedIdx.has(i) && !isNeeded(items[i])) { idx = i; break; }
        }
        if (idx === -1) {
          for (let i = items.length - 1; i >= 2; i--) {
            if (!BOOTS_SLUGS.has(items[i]) && !swappedIdx.has(i) && !isNeeded(items[i])) { idx = i; break; }
          }
        }
        if (idx === -1) return false;
      }
      const oldName = getItem(items[idx])?.name || items[idx], newName = getItem(newSlug)?.name || newSlug;
      items[idx] = newSlug;
      swappedIdx.add(idx);
      if (!isBootSwap) nonBootSwaps++;
      swaps.push({ slot: idx, from: oldName, to: newName, reason });
      reasons.push({ text: `${oldName} → ${newName}: ${reason}`, safe: !!safeFlag });
      return true;
    };

    // 1) The hero's own guide first: every flex item that answers an active threat, worst threat first
    const enemyNames = (enemies || []).map(s => getHero(s)?.name).filter(Boolean);
    const namesEnemy = txt => enemyNames.find(n => new RegExp(`(^|[^A-Za-z])${n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^A-Za-z]|$)`).test(txt || ''));
    const flexPlan = (chosen.flexItems || []).filter(fx => fx.item && !BOOTS_SLUGS.has(fx.item)).map(fx => {
      const hits = (ITEM_ANSWERS[fx.item] || []).filter(k => act.has(k));
      const rank = k => (threat.severity[k] || 0) + (TRIGGER_WORDS[k]?.test(fx.trigger || '') ? 0.75 : 0);
      const best = hits.sort((a, b) => rank(b) - rank(a))[0];
      const named = ITEM_ANSWERS[fx.item] ? namesEnemy(fx.trigger) : null;
      const safe = effSafe1v2 && fx.item === 'rose-gold-meteor';
      return { fx, best, named, safe, score: (best ? rank(best) : 0) + (named ? 1.5 : 0) + (safe ? 1 : 0) };
    }).filter(x => x.score > 0).sort((a, b) => b.score - a.score);
    for (const { fx, best, named, safe } of flexPlan) {
      const why = safe ? '1v2 lane anti-dive lifeline shield' : (named ? `guide pick into ${named}` : `${ANSWER_REASON[best]} (from the guide)`);
      trySwap(fx.replace, fx.item, why, safe);
    }

    // 2) Boots: keep the guide's boots unless the threat is strong enough to be worth losing their stats
    const bIdx = items.findIndex(s => BOOTS_SLUGS.has(s));
    if (bIdx !== -1) {
      const curBootSlug = items[bIdx];
      const curBootName = getItem(curBootSlug)?.name || curBootSlug;
      const guideBoots = new Set((chosen.flexItems || []).map(fx => fx.item).filter(s => BOOTS_SLUGS.has(s)));
      const defensive = curBootSlug === 'tough-boots' || curBootSlug === 'warrior-boots';
      const bar = slug => (defensive || guideBoots.has(slug)) ? 1 : 1.33; // damage/utility boots need a stronger reason
      const magicShare = threat.count ? threat.magic / Math.max(0.01, threat.magic + threat.physical) : 0;
      const sv = threat.severity;
      const toughScore = Math.max(act.has('heavyCC') ? sv.heavyCC : 0, act.has('magicBurst') ? sv.magicBurst : 0, act.has('magicDps') ? sv.magicDps : 0);
      const warriorScore = magicShare <= 0.45 ? Math.max(act.has('physBurst') ? sv.physBurst : 0, act.has('asBasic') ? sv.asBasic : 0) : 0;
      const needTough = effSafe1v2 || (toughScore >= bar('tough-boots') && toughScore >= warriorScore);
      const needWarrior = !needTough && !isMagicCarry && warriorScore >= bar('warrior-boots') && !(curBootSlug === 'tough-boots' && toughScore >= 1);
      if (needTough && curBootSlug !== 'tough-boots') {
        trySwap(curBootSlug, 'tough-boots', effSafe1v2 ? '1v2 Safe Lane CC & poke resistance' : (act.has('heavyCC') && toughScore === sv.heavyCC ? '25% shorter crowd control vs a control-heavy draft' : 'Magic Defense vs heavy magic damage'), effSafe1v2);
      } else if (needWarrior && curBootSlug !== 'warrior-boots') {
        trySwap(curBootSlug, 'warrior-boots', 'Armor vs a mostly physical draft');
      } else {
        reasons.push({ text: `🥾 Boots kept: ${curBootName} (base build fit)`, safe: true });
      }
    }

    // 3) Universal Anti-Heal (All 5 Lanes)
    if (!items.some(s => LIFEBANE_SLUGS.has(s)) && act.has('antiHeal')) {
      trySwap(null, isFrontline ? 'dominance-ice' : (isMagicCarry ? 'glowing-wand' : 'sea-halberd'), 'Lifebane 40% heal/shield cut');
    }

    // 4) Role & Lane-Specific Fallback Counter Items (Full 5-Lane Coverage)
    if (isPhysMM) {
      if (act.has('physBurst') && !items.includes('wind-of-nature') && !items.includes('winter-crown')) {
        trySwap(null, 'wind-of-nature', '2s Physical Immunity vs physical dive');
      }
      if ((effSafe1v2 || act.has('magicBurst')) && !items.includes('rose-gold-meteor') && !items.includes('athenas-shield')) {
        trySwap(null, 'rose-gold-meteor', effSafe1v2 ? '1v2 Safe Lane emergency shield' : 'Lifeline shield vs Magic Burst', effSafe1v2);
      }
      if (act.has('tanks') && !items.some(s => ARMOR_BUSTER_SLUGS.has(s)) && !items.includes('demon-hunter-sword')) {
        trySwap(null, 'malefic-gun', 'Armor Buster % PEN + range vs Tank frontline');
      }
    } else if (isMagicCarry) {
      if (act.has('tanks') && !items.includes('divine-glaive')) {
        trySwap(null, 'divine-glaive', 'High % Magic PEN vs Tank frontline');
      }
      if ((act.has('physBurst') || (act.has('magicBurst') && threat.magicBurst >= 2)) && !items.includes('winter-crown')) {
        trySwap(null, 'winter-crown', '2s Frozen immunity vs dive/burst');
      }
    } else if (isFighter) {
      if (act.has('tanks') && !items.some(s => ARMOR_BUSTER_SLUGS.has(s)) && !items.includes('demon-hunter-sword')) {
        trySwap(null, 'malefic-roar', 'Armor Buster % PEN vs Tank frontline');
      }
      if (act.has('magicBurst') && !items.includes('athenas-shield') && !items.includes('radiant-armor') && !items.includes('rose-gold-meteor')) {
        trySwap(null, 'athenas-shield', '25% magic damage cut vs Magic Burst');
      } else if (act.has('magicDps') && !items.includes('radiant-armor') && !items.includes('athenas-shield')) {
        trySwap(null, 'radiant-armor', 'Stacking Magic Defense vs Magic DPS');
      }
      if (act.has('physBurst') && !items.includes('antique-cuirass') && !items.includes('queens-wings') && !items.includes('wind-of-nature')) {
        trySwap(null, 'antique-cuirass', 'Reduces enemy Physical Attack vs physical dive');
      }
    } else if (isAssassin) {
      if (act.has('tanks') && !items.some(s => ARMOR_BUSTER_SLUGS.has(s))) {
        trySwap(null, 'malefic-roar', 'Armor Buster % PEN vs Tank frontline');
      }
      if (act.has('magicBurst') && !items.includes('rose-gold-meteor') && !items.includes('athenas-shield') && !items.includes('winter-crown')) {
        trySwap(null, 'rose-gold-meteor', 'Lifeline shield vs Magic Burst');
      }
    } else if (isFrontline) {
      if (act.has('magicBurst') && !items.includes('athenas-shield')) {
        trySwap(null, 'athenas-shield', '25% magic damage cut vs Magic Burst');
      } else if (act.has('magicDps') && !items.includes('radiant-armor')) {
        trySwap(null, 'radiant-armor', 'Stacking Magic Defense vs Magic DPS');
      }
      if (act.has('asBasic') && !items.includes('chastise-pauldron') && !items.includes('blade-armor')) {
        trySwap(null, 'chastise-pauldron', 'Cuts attacker AS to 80% + low-HP heal');
      }
      if (act.has('physBurst') && !items.includes('antique-cuirass')) {
        trySwap(null, 'antique-cuirass', 'Reduces enemy skill physical burst');
      }
      // Match resistances to the real damage split of the enemy team
      if (threat.count >= 4) {
        const mrCnt = items.filter(s => MR_ITEMS.has(s)).length, armCnt = items.filter(s => ARMOR_ITEMS.has(s)).length;
        if (threat.magic >= 3 && mrCnt < 2) trySwap(null, items.includes('radiant-armor') ? 'athenas-shield' : 'radiant-armor', `${Math.round(threat.magic)} magic damage threats on the enemy team`);
        else if (threat.physical >= 4 && armCnt < 2) trySwap(null, items.includes('antique-cuirass') ? 'blade-armor' : 'antique-cuirass', `${Math.round(threat.physical)} physical damage threats on the enemy team`);
      }
    }

    // 5) Smart Battle Spell Guard (Lane-Aware!)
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

  // 6) Lane Spell & Blessing Enforcement (including Dire Hit for Assassin Roam!)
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

  // 7) Manual 1-Tap Flex Swap (applied BEFORE final rule enforcement so passive conflicts are replaced cleanly!)
  const allFlexItems = (chosen.flexItems || []).filter(fx => fx.item).slice(0, 4);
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
    swaps.push({ slot: repIdx, from: oldNm, to: newNm, reason: spSwap.trigger || 'Manual Flex Swap' });
    reasons.unshift({ text: `🔄 Manual Flex Swap: ${oldNm} → ${newNm}`, safe: true });
  }

  // 8) Final MLBB Unique Passive Guard + Guaranteed 6 Unique Slots
  const lockedForRules = new Set(coreSet);
  if (appliedSpareSlug) lockedForRules.add(appliedSpareSlug);
  items = enforceMlbbRules(items, lockedForRules, reasons);
  for (const fl of fillerPool) {
    if (items.length >= 6) break;
    if (!items.includes(fl)) items.push(fl);
  }

  const totalCost = items.reduce((sum, s) => sum + (getItem(s)?.cost || 0), 0);
  const spareItems = allFlexItems.filter(fx => !items.includes(fx.item) || fx.item === appliedSpareSlug).slice(0, 3);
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
    emblem, spell, blessing, threat, reasons, liveMatchups
  };
}
