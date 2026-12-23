// Scores the engine on real MPL games it has never seen. Usage:
//   node eval/measure.js [database.json] [--compare old_loader.js]
// See eval/README.md for how to read the numbers.
const fs = require('fs'), path = require('path');
const load = require('../tests/load_engine');
const { games } = JSON.parse(fs.readFileSync(path.join(__dirname, 'mpl_games.json'), 'utf8'));

// Chance that a random won draft scores higher than a random lost one. 0.5 is a coin flip.
function ranking(rows) {
  const won = rows.filter(r => r.won).map(r => r.edge), lost = rows.filter(r => !r.won).map(r => r.edge);
  let s = 0;
  for (const a of won) for (const b of lost) s += a > b ? 1 : a === b ? 0.5 : 0;
  return s / (won.length * lost.length);
}

// Every hero is scored as if it were being picked into the five enemies, and the team's edge is the difference.
// Both sides' scores hold the same head-to-head edges, so averaging with a run against unknown enemies counts them once.
function pickEdges(e) {
  return games.map(g => {
    const line = k => e.LANES.map(l => g[k].find(p => p.lane === l).hero);
    const total = (mine, theirs) => mine.reduce((s, h, i) => s + e.getPickerSmartScore(e.state.heroMap.get(h), e.LANES[i], theirs, {}, null, false, true).score, 0);
    const a = line('a'), b = line('b'), unknown = ['?', '?', '?', '?', '?'];
    const edge = (total(a, b) - total(b, a) + total(a, unknown) - total(b, unknown)) / 2;
    return { match: g.id.replace(/-\d+$/, ''), won: g.winner === 'a', edge, chance: e.getDraftWinChance?.(a, b) };
  });
}

// Whole matches are redrawn together, because games of one match share the same two teams.
function interval(rows, stat, rounds = 400) {
  const byMatch = Object.values(Object.groupBy(rows, r => r.match));
  let s = 11; const rnd = n => (s = (s * 48271) % 2147483647) % n;
  const v = Array.from({ length: rounds }, () => stat(byMatch.flatMap(() => byMatch[rnd(byMatch.length)]))).sort((x, y) => x - y);
  return `95% range ${v[Math.floor(rounds * 0.025)].toFixed(3)} to ${v[Math.floor(rounds * 0.975)].toFixed(3)}`;
}

function measure(e) {
  const rows = pickEdges(e), chances = rows.filter(r => r.chance != null);
  return { rows, ranking: ranking(rows), logLoss: chances.length ? -chances.reduce((s, r) => s + Math.log((r.won ? r.chance : 100 - r.chance) / 100), 0) / chances.length : null };
}

module.exports = { measure, games };
if (require.main === module) {
  const args = process.argv.slice(2), at = args.indexOf('--compare'), old = at >= 0 && args.splice(at, 2)[1];
  const db = args[0] && JSON.parse(fs.readFileSync(args[0], 'utf8'));
  const now = measure(load({ db }));
  console.log(`${games.length} games`);
  console.log(`Counter picks: ${now.ranking.toFixed(3)} (0.5 is a coin flip), ${interval(now.rows, ranking)}`);
  console.log(`Draft win chance: log loss ${now.logLoss.toFixed(4)} (a coin flip scores ${Math.LN2.toFixed(4)}, lower is better)`);
  if (old) {
    const before = measure(require(path.resolve(old))());
    const both = now.rows.map((r, i) => ({ ...r, before: before.rows[i].edge }));
    const gain = rows => ranking(rows) - ranking(rows.map(r => ({ ...r, edge: r.before })));
    console.log(`Older engine: ${before.ranking.toFixed(3)}. Gain ${gain(both).toFixed(3)}, ${interval(both, gain)}`);
  }
}
