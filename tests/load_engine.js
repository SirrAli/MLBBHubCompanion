// Loads the counter engine out of mlbb_companion.html without a browser.
const fs = require('fs'), path = require('path'), vm = require('vm');
const ASSETS = path.join(__dirname, '../app/src/main/assets');

module.exports = function loadEngine() {
  const html = fs.readFileSync(path.join(ASSETS, 'mlbb_companion.html'), 'utf8');
  const start = html.indexOf("(function () {\n    'use strict';\n\n    const IS_OVERLAY");
  const end = html.indexOf('// ==================== NATIVE HUD PAYLOAD BUILDER');
  if (start < 0 || end < 0) throw new Error('Counter engine markers not found in mlbb_companion.html');
  const names = 'state,LANES,recommendCounters,getPickerSmartScore,computeCounterBuild,analyzeEnemies,getMatchup,buildsForLane,silentDailyOtaCheck,BOOTS_SLUGS,ARMOR_BUSTER_SLUGS,LIFEBANE_SLUGS,ITEM_ANSWERS';
  const bridge = { calls: 0, syncOtaDatabase() { this.calls++; } };
  const engine = vm.runInNewContext(`${html.slice(start, end)}\nreturn {${names}};})()`, {
    window: { AndroidBridge: bridge }, location: { search: '' }, URLSearchParams, setTimeout, clearTimeout,
    localStorage: { getItem: () => null, setItem() {} }, document: { getElementById: () => null }
  });
  const db = JSON.parse(fs.readFileSync(path.join(ASSETS, 'master_mlbb.json'), 'utf8'));
  engine.state.db = db;
  db.heroes.forEach(h => engine.state.heroMap.set(h.slug, h));
  db.items.forEach(i => engine.state.itemMap.set(i.slug, i));
  engine.bridge = bridge;
  engine.addHero = h => { const hero = Object.assign({ role: ['Fighter'], specialty: [], lane: ['EXP'], flexLanes: [], stats: {}, tier: 'B', winRate: 50, pickRate: 1, rankStats: {}, builds: [] }, h); db.heroes.push(hero); engine.state.heroMap.set(hero.slug, hero); return hero; };
  return engine;
};
