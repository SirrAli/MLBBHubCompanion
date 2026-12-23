// Smart counter scoring: measured matchups first, then written guides, then kit estimates.
function getPickerSmartScore(h, lane, enemies, fedMap, allySlug, safeLane1v2, useGloryMeta) {
  const wr = useGloryMeta ? getGloryWR(h) : Number(h.winRate || 50);
  const pick = Math.max(0, useGloryMeta ? getRankStat(h, 'Pick Rate', 'mythical_glory') : Number(h.pickRate || 0));
  const tierSc = { S: 6, A: 3.5, B: 1, C: -1.5, D: -4 };
  const foes = (enemies || []).filter(Boolean).length;
  // Rarely picked heroes have win rates inflated by specialists, so pull those towards 50%.
  const trustedWr = (wr - 50) * (pick / (pick + 0.15));
  // Tier already follows win rate; once enemies are known it must not count twice.
  let score = trustedWr * 1.4 + (tierSc[h.tier] || 0) * (foes ? 0.35 : 1) + (isFav(h.slug) ? 2.2 : 0);
  let netAdv = 0;
  const why = [];
  (enemies || []).forEach((es, idx) => {
    if (!es) return;
    const m = getMatchup(h, es); if (!m) return;
    const isMirror = LANES[idx] === lane, name = getHero(es)?.name || es, abs = Math.abs(m.pp);
    const pts = m.pp * MATCHUP_WEIGHT[m.src] * ((fedMap && fedMap[es]) ? 1.5 : 1.0) * (isMirror ? 1.6 : 1.0);
    score += pts;
    if (m.src === 'data') netAdv += m.pp;
    const text = m.src === 'data'
      ? (m.pp > 0 ? `${isMirror ? 'Lane ' : ''}Counters ${name} (+${abs.toFixed(1)}%)` : `Weak vs ${name} (-${abs.toFixed(1)}%)`)
      : (m.src === 'guide' ? (m.pp > 0 ? `Guide: good into ${name}` : `Guide: weak vs ${name}`) : (m.pp > 0 ? `Est. kit edge vs ${name}` : `Est. kit risk vs ${name}`));
    why.push({ text, w: Math.abs(pts) });
  });
  const mainLane = lane === 'All' || !(h.lane || []).length || h.lane.includes(lane);
  if (!mainLane) {
    const hasPath = (h.builds || []).some(b => String(b.roleContext || '').includes(lane));
    score -= hasPath ? 2 : 6;
    if (!hasPath) why.push({ text: `Off-role: no ${lane} build in the guide`, w: 6 });
  }
  const showDuo = (lane === 'Gold' || lane === 'Roam');
  const allyHero = (showDuo && allySlug) ? getHero(allySlug) : null;
  if (allyHero && ((h.synergies || []).some(s => s.heroSlug === allyHero.slug) || (allyHero.synergies || []).some(s => s.heroSlug === h.slug))) {
    score += 5.5; why.push({ text: `Duo Synergy w/ ${allyHero.name}`, w: 5.5 });
  }
  if (safeLane1v2 && lane === 'Gold') {
    if (SAFE_1V2_GOLD.has(h.slug)) { score += 7.5; why.push({ text: 'Strong 1v2 Safe', w: 99 }); }
    else if (VULN_1V2_GOLD.has(h.slug)) { score -= 7.0; why.push({ text: 'Vulnerable 1v2', w: 7 }); }
  }
  why.sort((a, b) => b.w - a.w);
  return { hero: h, wr, score: Math.round(score * 10) / 10, netAdv: Math.round(netAdv * 10) / 10, why: why.slice(0, 2).map(x => x.text).join(' • ') || `${useGloryMeta ? 'Glory+' : 'All'} ${wr.toFixed(1)}% WR • Tier ${h.tier}` };
}

function recommendCounters(lane, enemies, fedMap, allySlug, safeLane1v2, useGloryMeta, poolOnly, excludedArr) {
  if (!state.db) return [];
  const enemySet = new Set((enemies || []).filter(Boolean));
  const exclSet = new Set(excludedArr || []);
  const allyExcl = (lane === 'Gold' || lane === 'Roam') ? allySlug : null;
  let pool = state.db.heroes.filter(h => !enemySet.has(h.slug) && !exclSet.has(h.slug) && h.slug !== allyExcl && (lane === 'All' || getHeroLanes(h).includes(lane)));
  if (poolOnly) {
    const favPool = pool.filter(h => isFav(h.slug));
    if (favPool.length) pool = favPool;
  }
  return pool
    .map(h => getPickerSmartScore(h, lane, enemies, fedMap, allyExcl, safeLane1v2, useGloryMeta))
    .sort((a, b) => b.score - a.score)
    .slice(0, 8);
}

function computeBestDuoPartners(myLane, refHero) {
  if (!state.db || (myLane !== 'Gold' && myLane !== 'Roam')) return [];
  const partnerLane = myLane === 'Gold' ? 'Roam' : 'Gold';
  const enemySet = new Set(state.draft.enemies.filter(Boolean));
  const refSynSlugs = new Set((refHero?.synergies || []).map(s => s.heroSlug));
  return state.db.heroes
    .filter(h => !enemySet.has(h.slug) && (!refHero || h.slug !== refHero.slug) && getHeroLanes(h).includes(partnerLane))
    .map(h => {
      const isIconic = refSynSlugs.has(h.slug) || (refHero && (h.synergies || []).some(s => s.heroSlug === refHero.slug));
      const wr = getGloryWR(h);
      const sc = (isIconic ? 20 : 0) + (wr - 50) * 1.4 + ({ S:5, A:3, B:1, C:-1, D:-3 }[h.tier] || 0);
      return { hero: h, isIconic, wr, sc, tag: isIconic ? '★ Iconic Duo' : `${wr.toFixed(1)}% WR` };
    })
    .sort((a, b) => b.sc - a.sc)
    .slice(0, 4);
}
