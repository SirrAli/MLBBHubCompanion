// The engine must keep its measured accuracy on real MPL games. eval/README.md explains the numbers.
const test = require('node:test'), assert = require('node:assert');
const load = require('./load_engine'), { measure, buildMatch } = require('../eval/measure');

test('counter picks and the draft win chance beat a coin flip on real games', () => {
  const r = measure(load());
  assert.ok(r.ranking > 0.55, `ranking ${r.ranking}`);
  assert.ok(r.logLoss < Math.LN2, `log loss ${r.logLoss}`);
});

test('builds match what pros buy in later games, also against a known enemy team', () => {
  const b = buildMatch(load);
  // Until 3.24.0 this was 3.7. Pro lists hold unfinished items as well, which the engine no longer names (see eval/README.md).
  assert.ok(b.plain > 3.65, `${b.plain} of 6 items in the usual build`);
  // Pros change less for the enemy team than the app does since 3.18.0, on purpose (see eval/README.md). It may not drift further.
  assert.ok(b.withEnemies > b.plain - 0.2, `${b.withEnemies} of 6 items after the swaps`);
});
