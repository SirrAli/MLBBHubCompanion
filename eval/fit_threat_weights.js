// Finds how the enemy team changes what pros buy, for THREAT_WEIGHTS in web/engine/item-fit.js. Usage:
//   node eval/fit_threat_weights.js
// Fits on the earlier 60% of the games and reports, for each pair, how much better the later games are
// explained with it than without (log-likelihood; below 0 the pair is noise and should be left out).
const load = require('../tests/load_engine'), { games } = require('./measure');
const PAIRS = {
  'sea-halberd': ['healers'], 'glowing-wand': ['healers'], 'dominance-ice': ['healers', 'magic'], 'malefic-roar': ['tanks'], 'malefic-gun': ['tanks'], 'divine-glaive': ['tanks'], 'wishing-lantern': ['tanks'], 'demon-hunter-sword': ['tanks'], 'blood-wings': ['magicBurst', 'physBurst'],
  'athenas-shield': ['magicBurst'], 'radiant-armor': ['magic'], 'rose-gold-meteor': ['magicBurst'], 'winter-crown': ['magicBurst', 'physBurst'],
  'wind-of-nature': ['magic'], 'antique-cuirass': ['magic'], 'brute-force-breastplate': ['magic'], 'chastise-pauldron': ['asBasic'], 'blade-armor': ['asBasic'],
  'immortality': ['physBurst'], 'tough-boots': ['magicBurst', 'heavyCC'], 'warrior-boots': ['magic'], 'rapid-boots': ['magic', 'heavyCC']
};
const PULL = 8;          // pulls a weight towards 0 unless many builds speak for it
const CLASS_BUILDS = 5;  // a hero's own share counts from the first build, blended with this many of its role
const RARE = 0.03;       // heroes who hardly ever buy the item say nothing about when to buy it

const e = load(), cut = games[Math.floor(games.length * 0.6)].date, rows = [], own = {}, role = {};
for (const g of games) for (const [mine, theirs] of [['a', 'b'], ['b', 'a']]) {
  const threat = e.analyzeEnemies(e.LANES.map(l => g[theirs].find(p => p.lane === l).hero), {}, []);
  for (const p of g[mine]) rows.push({ early: g.date < cut, own: `${p.hero}|${p.lane}`, role: `${e.state.heroMap.get(p.hero)?.role?.[0]}|${p.lane}`, items: new Set(p.items), threat });
}
const early = rows.filter(r => r.early), later = rows.filter(r => !r.early);
for (const r of early) for (const [table, key] of [[own, r.own], [role, r.role]]) {
  const t = (table[key] ??= { n: 0, items: {} });
  t.n++; r.items.forEach(i => { t.items[i] = (t.items[i] || 0) + 1; });
}
const usual = k => early.reduce((s, r) => s + r.threat[k], 0) / early.length;
const chance = z => 1 / (1 + Math.exp(-z));

// How often this hero buys the item against anyone, without counting the build that is being explained.
function share(r, item) {
  const o = own[r.own] || { n: 0, items: {} }, c = role[r.role] || { n: 0, items: {} }, me = r.early ? 1 : 0, bought = me && r.items.has(item) ? 1 : 0;
  const peers = ((c.items[item] || 0) - bought + 0.02) / (c.n - me + 1);
  return ((o.items[item] || 0) - bought + CLASS_BUILDS * peers) / (o.n - me + CLASS_BUILDS);
}

for (const [item, traits] of Object.entries(PAIRS)) {
  const means = traits.map(usual);
  const cases = set => set.map(r => ({ y: r.items.has(item) ? 1 : 0, p: Math.min(0.98, share(r, item)), x: traits.map((k, j) => r.threat[k] - means[j]) }))
    .filter(c => c.p > RARE).map(c => ({ ...c, z: Math.log(c.p / (1 - c.p)) }));
  const train = cases(early), test = cases(later);
  let w = traits.map(() => 0), base = 0;
  const at = (c, weights) => chance(c.z + base + c.x.reduce((s, x, j) => s + x * weights[j], 0));
  for (let step = 0; step < 400; step++) {
    let size = 1, up = 0; const slope = w.map(v => -PULL * v);
    for (const c of train) { const p = at(c, w); size += p * (1 - p); up += c.y - p; c.x.forEach((x, j) => { slope[j] += (c.y - p) * x; }); }
    w = w.map((v, j) => v + slope[j] / (2 * size + PULL)); base += up / (1.2 * size);
  }
  const fit = weights => test.reduce((s, c) => { const p = at(c, weights); return s + Math.log(c.y ? p : 1 - p); }, 0);
  console.log(`${item.padEnd(24)} ${traits.map((k, j) => `${k} ${w[j].toFixed(2)}`).join(', ').padEnd(36)} ${train.filter(c => c.y).length} of ${train.length} builds, later games ${(fit(w) - fit(w.map(() => 0))).toFixed(1)}`);
}
console.log('Usual team:', ['magic', 'healers', 'magicBurst', 'asBasic', 'heavyCC', 'tanks'].map(k => `${k} ${usual(k).toFixed(2)}`).join(', '));
