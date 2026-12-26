// Ali's rules for a counter build, on a small set of drafts. eval/rules.js explains them and runs as many as you like.
const test = require('node:test'), assert = require('node:assert');
const { makeChecker } = require('../eval/rules');

// These builds cannot be right, whatever the patch.
const NEVER = ['a core item changed', 'more than two counter items', 'not six different items', 'an unfinished item', 'items that cannot be worn together',
  'a spare that does not fit the build', 'a swap without an enemy behind it', 'broken text', 'a pick that is taken or from another lane', 'picks out of order',
  'talents that cannot be worn together', 'a talent changed without a reason', "the jungler's talent for the Lord changed"];
const ALLOWED = 0.002;   // the others are a matter of judgement, and a data sync must not stop over one odd draft

test("counter builds and picks keep to Ali's rules for every hero and lane", () => {
  const { builds, broken } = makeChecker().playAll(1), say = ([rule, r]) => `${rule} (${r.count}): ${r.example}`;
  assert.deepEqual(Object.entries(broken).filter(([rule]) => NEVER.includes(rule)).map(say), []);
  const others = Object.entries(broken).filter(([rule]) => !NEVER.includes(rule));
  assert.ok(others.reduce((n, [, r]) => n + r.count, 0) <= builds * ALLOWED, others.map(say).join('\n'));
});

test('the checks notice a build that breaks a rule', () => {
  const e = require('./load_engine')({ names: require('../eval/rules').NAMES }), real = e.computeCounterBuild, foes = ['tigreal', 'chou', 'franco', 'eudora', 'claude'];
  const see = change => { const c = makeChecker({ ...e, computeCounterBuild: (...a) => { const r = real(...a); if (a[2].length) change(r); return r; } }); c.check('miya', 'Gold', foes); return Object.keys(c.broken); };
  assert.deepEqual(see(() => {}), []);
  assert.ok(see(r => { r.items[r.items.indexOf('tough-boots')] = 'warrior-boots'; }).includes('boots against the smaller threat'));
  assert.ok(see(r => { r.items[5] = 'ares-belt'; }).includes('an unfinished item'));
  assert.ok(see(r => { r.emblem.talents.reverse(); }).includes('talents that cannot be worn together'));
  assert.ok(see(r => { r.loadoutSwaps.talents.push({ slot: 0, from: 'Fatal', to: 'Rupture' }); }).includes('a talent changed without a reason'));
  assert.ok(see(r => { r.items.reverse(); }).includes('a core item changed'));
});
