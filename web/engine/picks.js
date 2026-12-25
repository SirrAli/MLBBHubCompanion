// Points above or below 50%. Win rates of rarely picked heroes swing the most between ranks, so pull those towards 50%.
function getTrustedWinPoints(h, useGloryMeta) {
  const wr = useGloryMeta ? getGloryWR(h) : Number(h.winRate || 50);
  const pick = Math.max(0, useGloryMeta ? getRankStat(h, 'Pick Rate', 'mythical_glory') : Number(h.pickRate || 0));
  return (wr - 50) * (pick / (pick + 0.05));
}

// A strong hero who loses to this very team is no counter, so it goes behind those who hold their own, unless it is
// this many points better. Our own judgement: on MPL games it neither helps nor hurts
// beyond what chance explains (0.589 without it, 0.585 with it).
const LOSING_EDGE = 1.5;

// The score is in win-rate points: the hero's own win rate plus the edge against each enemy, both at face value.
// Real games support that balance (see eval/README.md); counting an edge more than the win rate made picks worse.
// Every part of the score is also a reason, so the screen can show what the pick rests on.
function getPickerSmartScore(h, lane, enemies, fedMap, allySlug, safeLane1v2, useGloryMeta) {
  const wr = useGloryMeta ? getGloryWR(h) : Number(h.winRate || 50);
  const foes = (enemies || []).filter(Boolean).length;
  const reasons = [];
  let score = 0, netAdv = 0, edge = 0;
  const add = (source, text, points, more) => { score += points; reasons.push({ source, text, points, ...more }); };

  const shownRank = useGloryMeta && h.rankStats?.['Win Rate']?.mythical_glory != null ? 'Glory+' : 'all ranks';
  const winPoints = getTrustedWinPoints(h, useGloryMeta), rarelyPicked = Math.abs(winPoints) < Math.abs(wr - 50) / 2;
  add('games', `${wr.toFixed(1)}% win rate (${shownRank}${rarelyPicked ? ', few games' : ''})`, winPoints, { thin: rarelyPicked });
  // Tier already follows win rate, so it only orders the list before any enemy is known.
  if (!foes) add('guide', `Tier ${h.tier || 'B'} on MLBBHub`, { S: 4, A: 2.5, B: 0.7, C: -1, D: -3 }[h.tier] || 0);
  if (isFav(h.slug)) add('player', 'One of your favourites', 1.5);
  (enemies || []).forEach(es => {
    const m = es && getMatchup(h, es); if (!m) return;
    const name = getHero(es)?.name || es, wins = m.pp > 0;
    const source = { data: 'games', guide: 'guide', est: 'estimate' }[m.src];
    if (m.src === 'data') netAdv += m.pp;
    edge += m.pp;
    const text = {
      games: `${wins ? 'Counters' : 'Weak vs'} ${name} (${wins ? '+' : '-'}${Math.abs(m.pp).toFixed(1)}%)`,
      guide: `${wins ? 'Good' : 'Weak'} vs ${name}`,
      estimate: `Likely ${wins ? 'good' : 'weak'} vs ${name}`
    }[source];
    add(source, text, m.pp * ((fedMap && fedMap[es]) ? 1.5 : 1), { enemy: es, tooSmall: m.src === 'est' && Math.abs(m.pp) < EST_SHOWN });
  });
  if (edge < 0) add('estimate', 'Loses more than it wins against this team', -LOSING_EDGE);
  const mainLane = lane === 'All' || !(h.lane || []).length || h.lane.includes(lane);
  if (!mainLane) {
    const hasPath = (h.builds || []).some(b => String(b.roleContext || '').includes(lane));
    add('estimate', hasPath ? `${lane} is not the main lane` : `Off-role: no ${lane} build in the guide`, hasPath ? -1 : -4);
  }
  const showDuo = (lane === 'Gold' || lane === 'Roam');
  const allyHero = (showDuo && allySlug) ? getHero(allySlug) : null;
  if (allyHero && ((h.synergies || []).some(s => s.heroSlug === allyHero.slug) || (allyHero.synergies || []).some(s => s.heroSlug === h.slug))) {
    add('guide', `Good duo with ${allyHero.name}`, 2.5);
  }
  if (safeLane1v2 && lane === 'Gold') {
    if (SAFE_1V2_GOLD.has(h.slug)) add('estimate', 'Safe in a 1v2 lane', 5);
    else if (VULN_1V2_GOLD.has(h.slug)) add('estimate', 'Risky in a 1v2 lane', -5);
  }
  const against = source => reasons.filter(r => r.enemy && r.source === source).length;
  return {
    hero: h, wr, score: Math.round(score * 10) / 10, netAdv: Math.round(netAdv * 10) / 10,
    reasons: sortReasons(reasons).filter(r => !r.tooSmall),
    confidence: rateConfidence(reasons),
    basis: describeBasis(foes, against('games'), against('guide'))
  };
}

function describeBasis(foes, measured, written) {
  if (!foes) return 'Win rate and tier, no enemies yet';
  if (measured) return `Real games vs ${measured} of ${foes}`;
  if (written) return `Guide vs ${written} of ${foes}`;
  return 'No real games vs them';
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

// Chance (0 to 100) that the first team wins, from hero win rates and the edges between the two teams.
// One point is worth 0.04 in log-odds, the size of one win-rate point near 50%.
function getDraftWinChance(team, opponents) {
  const heroes = list => (list || []).map(getHero).filter(Boolean);
  const mine = heroes(team), theirs = heroes(opponents), sum = (list, f) => list.reduce((s, h) => s + f(h), 0);
  const points = sum(mine, h => getTrustedWinPoints(h, true)) - sum(theirs, h => getTrustedWinPoints(h, true))
    + sum(mine, h => sum(theirs, e => getMatchup(h, e.slug)?.pp || 0));
  return 100 / (1 + Math.exp(-0.04 * points));
}
