// Loads the counter engine from web/engine without a browser: nothing from the page is defined here,
// so an engine file that touches the page fails every test.
const fs = require('fs'), path = require('path'), vm = require('vm');
const WEB = path.join(__dirname, '../web');
const DB = path.join(__dirname, '../app/src/main/assets/master_mlbb.json');
const NAMES = 'state,LANES,recommendCounters,getPickerSmartScore,computeCounterBuild,analyzeEnemies,getMatchup,getDraftWinChance,buildsForLane,getHeroLanes,BOOTS_SLUGS,ARMOR_BUSTER_SLUGS,LIFEBANE_SLUGS,ITEM_ANSWERS,answersOf';

const includes = dir => [...fs.readFileSync(path.join(WEB, 'page.html'), 'utf8').matchAll(/@include (\S+)/g)].map(m => m[1]).filter(f => f.startsWith(dir));
const read = files => files.map(f => fs.readFileSync(path.join(WEB, f), 'utf8')).join('\n');

module.exports = function loadEngine({ ui = [], names = '', globals = {}, db } = {}) {
  const code = `(function () {'use strict';\n${read([...includes('engine/'), ...ui])}\nreturn {${NAMES}${names && ',' + names}};})()`;
  const engine = vm.runInNewContext(code, globals);
  db = db ? structuredClone(db) : JSON.parse(fs.readFileSync(DB, 'utf8'));
  engine.state.db = db;
  db.heroes.forEach(h => engine.state.heroMap.set(h.slug, h));
  db.items.forEach(i => engine.state.itemMap.set(i.slug, i));
  engine.addHero = h => { const hero = Object.assign({ role: ['Fighter'], specialty: [], lane: ['EXP'], flexLanes: [], stats: {}, tier: 'B', winRate: 50, pickRate: 1, rankStats: {}, builds: [] }, h); db.heroes.push(hero); engine.state.heroMap.set(hero.slug, hero); return hero; };
  return engine;
};
