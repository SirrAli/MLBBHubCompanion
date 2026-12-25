const test = require('node:test'), assert = require('node:assert');
const load = require('./load_engine');
const HOUR = 3600000, NOW = 1000 * HOUR;
const engine = () => load({ names: 'emptyPickHistory,addToPickHistory,wasPickedBefore,getOrderLane,getPickHistoryPoints,getPopularityPoints' });

test('in every lane, enemies faced there come first and are the only ones marked', () => {
  const e = engine(), heroes = e.state.db.heroes;
  e.LANES.forEach(lane => {
    e.state.pickHistory = e.emptyPickHistory();
    const inLane = heroes.filter(h => e.getHeroLanes(h).includes(lane));
    const points = h => e.getPickHistoryPoints('enemy', h.slug, lane, NOW) + e.getPopularityPoints(h, true);
    // The three least played heroes of the lane, the last one faced twice.
    const faced = inLane.toSorted((a, b) => e.getPopularityPoints(a, true) - e.getPopularityPoints(b, true)).slice(0, 3).map(h => h.slug);
    [...faced, faced[2]].forEach((slug, i) => e.addToPickHistory(e.state.pickHistory, 'enemy', slug, lane, NOW - (9 - i) * HOUR));
    const order = inLane.toSorted((a, b) => points(b) - points(a)).map(h => h.slug);
    assert.deepEqual(order.slice(0, 3), [faced[2], faced[1], faced[0]], lane);
    assert.deepEqual(order.filter(s => e.wasPickedBefore('enemy', s, lane)).sort(), faced.toSorted(), lane);
    const other = e.LANES.find(l => l !== lane);
    assert.equal(e.wasPickedBefore('enemy', faced[0], other), false);
    assert.ok(e.getPickHistoryPoints('enemy', faced[0], other, NOW) > 0, 'faced elsewhere still helps a little');
  });
});

test('your own picks, your ally\'s, the enemy\'s and the simulator\'s are counted apart', () => {
  const e = engine();
  ['my', 'ally', 'enemy', 'sim'].forEach(bucket => {
    e.state.pickHistory = e.emptyPickHistory();
    e.addToPickHistory(e.state.pickHistory, bucket, 'miya', 'Gold', NOW);
    ['my', 'ally', 'enemy', 'sim'].forEach(b => assert.equal(e.wasPickedBefore(b, 'miya', 'Gold'), b === bucket, `${bucket} seen as ${b}`));
  });
});

test('any hero picked before is ahead of every hero never picked', () => {
  const e = engine();
  e.state.pickHistory = e.emptyPickHistory();
  e.addToPickHistory(e.state.pickHistory, 'my', 'miya', '', 0);
  const oldPick = e.getPickHistoryPoints('my', 'miya', '', NOW);
  e.state.db.heroes.forEach(h => {
    assert.ok(oldPick > e.getPopularityPoints(h, true) && oldPick > e.getPopularityPoints(h, false), h.slug);
    assert.ok(oldPick > e.getPickerSmartScore(h, 'Gold', [], {}, null, false, true).score, h.slug);
  });
});

test('the shown lane decides the order, or the enemy\'s own lane when all heroes are shown', () => {
  const e = engine();
  assert.equal(e.getOrderLane('Gold', 'Mid'), 'Gold');
  assert.equal(e.getOrderLane('All', 'Mid'), 'Mid');
  assert.equal(e.getOrderLane('★ Favorites', 'Mid'), 'Mid');
  assert.equal(e.getOrderLane('All', ''), '');
});
