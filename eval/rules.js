// Ali's rules for a counter build, checked on every hero and lane against many enemy teams. Usage:
//   node eval/rules.js [drafts for each hero, lane and kind of team] [seed]     (default 8, about 20 seconds)
// It fails when a build breaks a rule and prints the heroes and one draft for each. tests/rules.test.js runs a
// smaller set on every pull request and every data sync, so a patch or a new hero is covered without anyone looking.
const load = require('../tests/load_engine');
const NAMES = 'defenseOnly,isFinished,clashes,fixedItems,rankNeeds,getItemFit,getHeroTraits,SPARE_NEEDS,CLEAR_NEED,MOST_COUNTERS,BOOTS_SHARE,BOOTS_EVER,PRO_BUILDS_TRUSTED,HERO_ITEM';
const KINDS = {
  any: () => true, physical: t => t.physical, magic: t => t.magic, tanks: t => t.tanks >= 1, healing: t => t.healing >= 1, control: t => t.heavyCC,
  magicBurst: t => t.magicBurst, sustainedMagic: t => t.magicDps, dive: t => t.physBurst >= 1, basicAttacks: t => t.asBasic, squishy: t => !t.tanks
};
// Two needs at once, which is where a build runs out of room: three enemies of the first kind and two of the second.
const MIXES = [['healing', 'magic'], ['healing', 'tanks'], ['healing', 'dive'], ['magic', 'tanks'], ['control', 'physical'], ['control', 'magic'], ['basicAttacks', 'magicBurst'], ['tanks', 'basicAttacks']];

/** Returns a function that plays drafts and collects what breaks a rule. */
function makeChecker(e = load({ names: NAMES }), seed = 7) {
  const heroes = [...e.state.heroMap.values()], alone = new Map(heroes.map(h => [h.slug, e.analyzeEnemies([h.slug], {}, [])]));
  const broken = {}, rnd = n => (seed = (seed * 48271) % 2147483647) % n, usual = new Map();
  let builds = 0;
  const isBoots = s => e.BOOTS_SLUGS.has(s);
  // Each talent belongs to one of the three rows. The guides show which.
  const row = new Map(heroes.flatMap(h => h.builds.flatMap(b => (b.emblem?.talents || []).map((t, i) => [t.slug, i]))));
  const usualBuild = (slug, lane) => {
    const key = `${slug}|${lane}`;
    if (!usual.has(key)) usual.set(key, e.computeCounterBuild(slug, lane, [], {}, false, 'auto', []).items);
    return usual.get(key);
  };

  function team(kindOf, me) {
    const used = new Set([me]), order = e.LANES.map((l, i) => i).sort(() => rnd(3) - 1), kinds = [];
    order.forEach((slot, i) => { kinds[slot] = kindOf(i); });
    return e.LANES.map((lane, i) => {
      const free = heroes.filter(h => !used.has(h.slug) && e.getHeroLanes(h).includes(lane)), fits = free.filter(h => KINDS[kinds[i]](alone.get(h.slug)));
      const pool = fits.length ? fits : free, slug = pool[rnd(pool.length)].slug;
      used.add(slug);
      return slug;
    });
  }

  function check(slug, lane, foes, fed = {}, marked = []) {
    const note = (rule, detail) => {
      const row = (broken[rule] ??= { count: 0, heroes: {}, example: '' });
      row.count++; row.heroes[`${slug} ${lane}`] = (row.heroes[`${slug} ${lane}`] || 0) + 1;
      row.example ||= `${slug} ${lane} vs ${foes.join(', ')}${Object.keys(fed).length ? `, fed ${Object.keys(fed)}` : ''}${marked.length ? `, marked ${marked}` : ''}: ${detail}`;
    };
    builds++;
    const hero = e.state.heroMap.get(slug), r = e.computeCounterBuild(slug, lane, foes, fed, false, 'auto', marked), { items, threat, spareItems } = r;
    const base = usualBuild(slug, lane), manual = new Set(marked);
    const n = k => threat.who[k].length;
    const { type } = r, fit = e.getItemFit(hero, lane, hero.builds.find(b => b.id === r.pathId) || null, threat);

    // 1. The items that make the hero never change, nor their place.
    const fixed = e.fixedItems(base);
    if (fixed.some(s => items.indexOf(s) !== base.indexOf(s))) note('a core item changed', `${base} -> ${items}`);
    // 2. At most two counter items, boots apart.
    const counters = r.swaps.filter(s => !isBoots(s.item));
    if (!marked.length && counters.length > e.MOST_COUNTERS && !counters.some(s => /to defend against/.test(s.reason))) note('more than two counter items', counters.map(s => s.item).join());
    // 3. A clear need is in the build itself, unless two stronger ones took the room.
    const needs = e.rankNeeds(threat, manual).filter(n => n.need.usual[type].length);
    const gunToRoar = s => s === 'malefic-roar' && base.includes('malefic-gun') && !items.includes('malefic-gun');   // the same slot for the same need
    const has = (list, k) => list.some(s => !isBoots(s) && e.answersOf(s).includes(k));
    const [proBuilds, purchases] = e.state.db.proItems.heroes[slug]?.[lane] || [0, {}], ownItem = s => proBuilds >= e.PRO_BUILDS_TRUSTED && (purchases[s] || 0) / proBuilds > e.HERO_ITEM;
    // What an item is worth to this build: the strongest need that nothing else in it answers.
    const worth = s => Math.max(0, ...needs.filter(n => e.answersOf(s).includes(n.threats[0]) && !items.some(o => o !== s && !isBoots(o) && e.answersOf(o).includes(n.threats[0]))).map(n => n.level));
    needs.forEach(({ need, threats: [k], level }) => {
      if (has(items, k)) return;
      const free = items.filter(s => !isBoots(s) && !fixed.includes(s) && !ownItem(s) && !gunToRoar(s) && worth(s) < level - 1e-9);
      const clear = manual.has(k) || k === 'antiHeal' || threat.severity[k] >= e.CLEAR_NEED, room = counters.length < e.MOST_COUNTERS;
      if (clear && room && free.length) note(`clear need left out: ${k}`, `${items} | free ${free} | spares ${spareItems.map(s => s.item)}`);
      // 4. A spare never answers a stronger need than a counter item in the build does.
      if (!room && !marked.length && clear && counters.some(s => !fixed.includes(s.item) && !gunToRoar(s.item) && worth(s.item) < level - 1e-9) && spareItems.some(s => e.answersOf(s.item).includes(k))) note(`a spare is needed more than the build's counter: ${k}`, `${items} | swaps ${counters.map(s => s.item)}`);
      if (!items.some(s => need.met.includes(s)) && !spareItems.some(s => need.items.includes(s.item))) note(`need without an item or a spare: ${k}`, `${items} | spares ${spareItems.map(s => s.item)}`);
    });
    // A spare for a need nobody on a full enemy team gives, such as Magic Defense against no magic. One enemy is enough to keep it.
    if (threat.count === 5 && !marked.length) {
      const traits = foes.map(f => e.getHeroTraits(e.state.heroMap.get(f))), nobody = { antiHeal: t => !t.healing, tanks: t => !t.tank, magicBurst: t => !t.magic, magicDps: t => !t.magic, physBurst: t => t.magic, asBasic: t => t.magic };
      spareItems.forEach(s => {
        const answers = e.answersOf(s.item).filter(k => k !== 'heavyCC' || n('heavyCC'));
        if (answers.length && answers.every(k => nobody[k] && traits.every(nobody[k]))) note('a spare nobody calls for', s.item);
      });
    }
    // 5. The boots go with the threat that has more enemies behind it, if the hero buys them, or ever does and four enemies control or all five are of one kind.
    const worn = items.find(isBoots), bought = (s, oneSided) => fit(s) >= e.BOOTS_SHARE * fit(base.find(isBoots)) || (oneSided && fit(s) >= e.BOOTS_EVER);
    const tough = Math.max(n('heavyCC') >= 3 ? n('heavyCC') : 0, n('magic') >= 4 || n('magicBurst') >= 2 || (n('magic') >= 3 && n('heavyCC') >= 2) ? n('magic') : 0), warrior = n('physical') >= 4 || n('physBurst') >= 2 ? n('physical') : 0;
    if (worn && !marked.length && !Object.keys(fed).length) {
      if (tough && tough >= warrior && worn !== 'tough-boots' && bought('tough-boots', n('heavyCC') >= 4 || n('magic') === 5)) note('boots against the smaller threat', `${worn}, control or magic ${tough}, physical ${warrior}`);
      if (warrior > tough && worn !== 'warrior-boots' && bought('warrior-boots', n('physical') === 5)) note('boots against the smaller threat', `${worn}, control or magic ${tough}, physical ${warrior}`);
      if (worn !== base.find(isBoots) && !tough && !warrior) note('boots changed without a reason', worn);
    }
    // Purify for carries in the gold and mid lane against three crowd control heroes, unless they suppress.
    if (r.loadoutSwaps.spell && r.spell.slug === 'purify' && n('heavyCC') < 3 && !manual.has('heavyCC') && threat.severity.heavyCC < 1) note('Purify without crowd control', '');
    if (['Gold', 'Mid'].includes(lane) && !['tank', 'support'].includes(type) && n('heavyCC') >= 3 && !threat.active.has('suppress') && r.spell.slug !== 'purify') note('no Purify against three crowd control heroes', r.spell.slug);
    // The jungler always has Retribution and nobody else does. Purify and Aegis go when a full enemy team doesn't call for them.
    if ((r.spell.slug === 'retribution') !== (lane === 'Jungle')) note('Retribution belongs to the jungle, always', r.spell.slug);
    const burstHeroes = new Set([...threat.who.physBurst, ...threat.who.magicBurst]).size;
    if (threat.count === 5 && !marked.length && !Object.keys(fed).length) {
      if (r.spell.slug === 'purify' && n('heavyCC') < 2) note('Purify against one crowd control hero or none', `${threat.who.heavyCC}`);
      if (r.spell.slug === 'aegis' && !burstHeroes) note('Aegis without a burst hero', '');
      if (e.computeCounterBuild(slug, lane, [], {}, false, 'auto', []).spell.slug === 'purify' && n('heavyCC') >= 2 && r.spell.slug !== 'purify') note('Purify given up against crowd control', r.spell.slug);
    }
    // Talents: one of each row, changed only for a threat that is there, and only where MLBBHub's guides change them (eval/README.md, "Talents").
    const talents = (r.emblem?.talents || []).map(t => t.slug), tired = hero.builds.find(b => b.id === r.pathId)?.emblem?.talents[1]?.slug;
    if (talents.length !== 3 || talents.some((t, i) => row.get(t) !== i)) note('talents that cannot be worn together', `${talents}`);
    const calls = { Tenacity: burstHeroes >= 3 || manual.has('physBurst') || manual.has('magicBurst'), 'Impure Rage': n('tanks') >= 3 || threat.fedTank || manual.has('tanks'), 'Pull Yourself Together': r.spell.slug === 'purify' && threat.active.has('heavyCC'), 'Weakness Finder': n('asBasic') >= 2 || manual.has('asBasic') };
    r.loadoutSwaps.talents.forEach(c => { if (!calls[c.to]) note('a talent changed without a reason', `${c.from} -> ${c.to}`); });
    if (lane === 'Jungle' && r.loadoutSwaps.talents.some(c => c.slot === 1)) note("the jungler's talent for the Lord changed", `${talents}`);
    if (lane !== 'Jungle' && calls.Tenacity && ['bargain-hunter', 'festival-of-blood'].includes(tired) && !['tenacity', 'pull-yourself-together'].includes(talents[1])) note('no Tenacity against three burst heroes', `${talents}`);
    // 6. Finished items that can be bought together, and swaps that name an enemy.
    if (new Set(items).size !== 6) note('not six different items', `${items}`);
    if (items.some(s => !e.isFinished(s) && !hero.builds.some(b => b.items.some(i => (i.slug || i) === s)))) note('an unfinished item', `${items}`);
    if (items.some(a => items.some(b => e.clashes(a, b)))) note('items that cannot be worn together', `${items}`);
    if (spareItems.some(s => !items.includes(s.replace) || items.includes(s.item))) note('a spare that does not fit the build', '');
    if (r.swaps.some(s => !/, vs |guide pick into|you marked/.test(s.reason))) note('a swap without an enemy behind it', r.swaps.map(s => s.reason).join('; '));
    for (const damage of ['physical', 'magic']) {
      if (threat.count === 5 && !n(damage) && !marked.length && items.some(s => !r.fixed.includes(s) && e.defenseOnly(s) === damage)) note(`${damage} defense against nobody`, `${items}`);
    }
    if (/undefined|NaN|\[object/.test(JSON.stringify([r.reasons, r.swaps, spareItems, r.itemReasons]))) note('broken text', '');
    return r;
  }

  /** The counter picks for a lane: from that lane, not taken, and never first if they lose to the team without being much stronger. */
  function checkPicks(lane, foes) {
    builds++;
    const picks = e.recommendCounters(lane, foes, {}, null, false, true, false, []), edge = p => foes.reduce((n, f) => n + (e.getMatchup(p.hero, f)?.pp || 0), 0);
    const note = (rule, detail) => { const row = (broken[rule] ??= { count: 0, heroes: {}, example: `${lane} vs ${foes.join(', ')}: ${detail}` }); row.count++; row.heroes[lane] = (row.heroes[lane] || 0) + 1; };
    if (picks.some(p => foes.includes(p.hero.slug) || !e.getHeroLanes(p.hero).includes(lane))) note('a pick that is taken or from another lane', picks.map(p => p.hero.slug));
    const [first] = picks, better = picks.find(p => edge(p) >= 0);
    if (edge(first) < 0 && better && first.score < better.score) note('a losing pick goes first', first.hero.slug);
    if (picks.some((p, i) => i && p.score > picks[i - 1].score)) note('picks out of order', picks.map(p => p.score));
  }

  /** Every hero and lane against every kind of team, `drafts` times. One enemy is fed in every fourth draft. */
  function playAll(drafts) {
    const teams = [...Object.keys(KINDS).map(k => () => k), ...MIXES.map(([a, b]) => i => i < 3 ? a : b)];
    let played = 0;
    for (const { slug } of heroes) for (const lane of e.getHeroLanes(e.state.heroMap.get(slug))) for (const kindOf of teams) for (let i = 0; i < drafts; i++) {
      const foes = team(kindOf, slug);
      const turn = played++;
      if (turn % 5 === 4) for (let k = 1 + rnd(3); k; k--) foes[rnd(5)] = null;   // the draft is still going
      check(slug, lane, foes, turn % 4 === 3 ? { [foes[rnd(5)]]: true } : {});
    }
    for (const lane of e.LANES) for (const kindOf of teams) for (let i = 0; i < drafts * 4; i++) checkPicks(lane, team(kindOf, ''));
    // Every threat marked by hand, against an ordinary team.
    for (const { slug } of heroes) for (const lane of e.getHeroLanes(e.state.heroMap.get(slug))) for (const k of ['antiHeal', 'tanks', 'magicBurst', 'magicDps', 'physBurst', 'asBasic', 'heavyCC']) check(slug, lane, team(() => 'any', slug), {}, [k]);
    return { builds, broken };
  }
  return { check, playAll, broken, count: () => builds };
}

function report({ builds, broken }) {
  const rows = Object.entries(broken).sort((a, b) => b[1].count - a[1].count);
  console.log(`${builds} builds, ${rows.reduce((n, [, r]) => n + r.count, 0)} broken rules`);
  rows.forEach(([rule, { count, heroes, example }]) => console.log(`${String(count).padStart(6)}  ${rule}: ${Object.entries(heroes).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([h, n]) => `${h} ${n}`).join(', ')}\n        ${example}`));
}

module.exports = { makeChecker, report, NAMES };
if (require.main === module) {
  const result = makeChecker(undefined, Number(process.argv[3]) || 7).playAll(Number(process.argv[2]) || 8);
  report(result);
  process.exitCode = Object.keys(result.broken).length ? 1 : 0;
}
