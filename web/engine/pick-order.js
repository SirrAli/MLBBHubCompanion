// ==================== "SMART" ORDER IN THE HERO PICKER ====================
// The same order as the Wild Rift app: heroes the player picked before come first, by how often and how recently,
// then the heroes most played in the lane. Your own picks, your ally's and the enemy's are counted apart, and
// enemies also per lane.
const PICK_BUCKETS = ['my', 'ally', 'enemy', 'enemyLane', 'sim'];
const emptyPickHistory = () => Object.fromEntries(PICK_BUCKETS.map(b => [b, {}]));
const TIER_POINTS = { S: 30, A: 20, B: 10 };

function addToPickHistory(history, bucket, slug, lane, now) {
  const count = (b, key) => { history[b][key] = { c: (history[b][key]?.c || 0) + 1, t: now }; };
  count(bucket, slug);
  if (bucket === 'enemy' && lane) count('enemyLane', `${lane}|${slug}`);
}

const getPickRecord = (bucket, slug, lane) => {
  const rec = bucket === 'enemyLane' ? state.pickHistory.enemyLane[`${lane}|${slug}`] : state.pickHistory[bucket][slug];
  return rec && rec.c > 0 ? rec : null;
};

// Whether the picker marks the hero with ↻. An enemy counts only in the lane they were faced in.
const wasPickedBefore = (bucket, slug, lane) => Boolean(getPickRecord(bucket === 'enemy' ? 'enemyLane' : bucket, slug, lane));

// The lane whose habits decide the order: the lane being shown, or the enemy's own lane when all heroes are shown.
const getOrderLane = (shownLane, slotLane) => LANES.includes(shownLane) ? shownLane : (slotLane || '');

function getPickHistoryPoints(bucket, slug, lane, now) {
  // 600 points for a pick made just now, none after 100 hours.
  const recency = t => Math.max(0, 600 - Math.floor(Math.max(0, (now - (t || 0)) / 3600000) * 6));
  const known = getPickRecord(bucket === 'enemy' ? 'enemyLane' : bucket, slug, lane);
  if (known) return 2200 + Math.min(known.c * 220, 2200) + recency(known.t);
  const elsewhere = bucket === 'enemy' && getPickRecord('enemy', slug);
  return elsewhere ? 650 + Math.min(elsewhere.c * 75, 750) + recency(elsewhere.t) * 0.4 : 0;
}

const getPopularityPoints = (h, useGloryMeta) => getRankStat(h, 'Pick Rate', useGloryMeta ? 'mythical_glory' : 'all') * 30 + (TIER_POINTS[h.tier] || 0);
