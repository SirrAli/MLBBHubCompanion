// One source of truth for "how does h do into this enemy". pp > 0 favours h.
// data = measured win-rate edge, guide = written guide only, est = predicted from both heroes' kits.
function getMatchup(h, enemySlug) {
  const eh = getHero(enemySlug), find = (arr, slug) => (arr || []).find(x => x.heroSlug === slug);
  if (!h || !eh) return null;
  const good = find(h.counterData?.thisHeroCounters, enemySlug), bad = find(h.counterData?.countersThisHero, enemySlug);
  const goodRev = find(eh.counterData?.countersThisHero, h.slug), badRev = find(eh.counterData?.thisHeroCounters, h.slug);
  const gStrong = find(h.counters?.strongAgainst, enemySlug), gWeak = find(h.counters?.weakAgainst, enemySlug);
  const win = good || goodRev, lose = bad || badRev;
  if (win && Number(win.advantagePp) > 0) return { pp: Number(win.advantagePp), src:'data', dur: good?.winRateByDuration || null, tip: good?.tip || gStrong?.tip || '' };
  if (lose && Number(lose.advantagePp) > 0) return { pp: -Number(lose.advantagePp), src:'data', dur: bad?.winRateByDuration || null, tip: bad?.tip || gWeak?.tip || '' };
  const votes = (gStrong ? 1 : 0) + (find(eh.counters?.weakAgainst, h.slug) ? 1 : 0) - (gWeak ? 1 : 0) - (find(eh.counters?.strongAgainst, h.slug) ? 1 : 0);
  // Guides name the right winner in 86% of the pairs that are also measured, but an unmeasured edge is a smaller one.
  if (votes !== 0) return { pp: votes > 0 ? 1 : -1, src:'guide', dur:null, tip: (votes > 0 ? gStrong : gWeak)?.tip || '' };
  const edges = state.db?.matchupEdges || {}, fwd = edges[h.slug]?.[enemySlug], rev = edges[enemySlug]?.[h.slug];
  const est = typeof fwd === 'number' ? fwd : (typeof rev === 'number' ? -rev : 0);
  return est ? { pp: est, src:'est', dur:null, tip:'' } : null;
}
