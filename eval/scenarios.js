// Plays every hero in every lane against extreme and ordinary enemy teams and counts what looks wrong. Usage:
//   node eval/scenarios.js            (about 10 seconds)
// The first group must be empty. The second is worth a look when a number jumps after a change, a patch or a new hero.
const load = require('../tests/load_engine');
const e = load({ names: 'defenseOnly,isTankSup,clashes' }), heroes = [...e.state.heroMap.values()];
const alone = new Map(heroes.map(h => [h.slug, e.analyzeEnemies([h.slug], {}, [])]));
const TEAMS = {
  any: () => true, physical: t => t.physical, magic: t => t.magic, tanks: t => t.tanks >= 1, healing: t => t.healers >= 1,
  control: t => t.heavyCC, burst: t => t.physBurst + t.magicBurst >= 1, basicAttacks: t => t.asBasic, squishy: t => !t.tanks
};
const DRAFTS = 4; // for each hero, lane and kind of team; one enemy is fed in the last
let seed = 7; const rnd = n => (seed = (seed * 48271) % 2147483647) % n;

function enemyTeam(kind, me) {
  const used = new Set([me]);
  return e.LANES.map(lane => {
    const free = heroes.filter(h => !used.has(h.slug) && e.getHeroLanes(h).includes(lane)), fits = free.filter(h => TEAMS[kind](alone.get(h.slug)));
    const pool = fits.length ? fits : free, slug = pool[rnd(pool.length)].slug;
    used.add(slug);
    return slug;
  });
}

const wrong = {}, look = {};
const note = (list, what, hero) => { const row = (list[what] ??= { count: 0, heroes: {} }); row.count++; row.heroes[hero] = (row.heroes[hero] || 0) + 1; };
let builds = 0;
for (const { slug } of heroes) for (const lane of e.getHeroLanes(e.state.heroMap.get(slug))) for (const kind of Object.keys(TEAMS)) for (let i = 0; i < DRAFTS; i++) {
  const foes = enemyTeam(kind, slug), fed = i === DRAFTS - 1 ? { [foes[rnd(5)]]: true } : {};
  let r;
  try { r = e.computeCounterBuild(slug, lane, foes, fed, false, 'auto', []); } catch (err) { note(wrong, `crash: ${err.message}`, slug); continue; }
  builds++;
  const { items, spareItems, threat } = r, has = (list, k) => list.some(s => (e.ITEM_ANSWERS[s] || []).includes(k)), spares = spareItems.map(s => s.item);
  if (new Set(items).size !== 6) note(wrong, 'not six different items', slug);
  if (items.some(a => items.some(b => e.clashes(a, b)))) note(wrong, 'items that cannot be worn together', slug);
  if (spareItems.some(s => !items.includes(s.replace))) note(wrong, 'a spare for an item that is not in the build', slug);
  if (/undefined|NaN|\[object/.test(JSON.stringify([r.reasons, r.swaps, spareItems, r.itemReasons]))) note(wrong, 'broken text', slug);
  for (const [damage, who] of [['physical', threat.who.physical], ['magic', threat.who.magic]]) {
    if (!who.length && items.some(s => !r.fixed.includes(s) && e.defenseOnly(s) === damage)) note(look, `${damage} defense against nobody`, slug);
  }
  for (const k of ['antiHeal', 'magicBurst', 'magicDps', 'physBurst', 'asBasic']) if (threat.active.has(k) && !has(items, k) && !has(spares, k)) note(look, `no item or spare against ${k}`, slug);
  if (threat.who.tanks.length >= 4 && !e.isTankSup(r.hero) && !has(items, 'tanks')) note(look, 'four tanks and no penetration', slug);
}

const print = (title, list) => {
  console.log(`\n${title}`);
  Object.entries(list).sort((a, b) => b[1].count - a[1].count).forEach(([what, { count, heroes: who }]) =>
    console.log(`  ${String(count).padStart(5)}  ${what}: ${Object.entries(who).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([h, n]) => `${h} ${n}`).join(', ')}`));
  if (!Object.keys(list).length) console.log('      0');
};
console.log(`${builds} builds`);
print('Wrong', wrong);
print('Worth a look', look);
process.exitCode = Object.keys(wrong).length ? 1 : 0;
