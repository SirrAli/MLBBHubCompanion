const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path');
const load = require('./load_engine');

const build = (items, extra) => Object.assign({ slot: 1, id: 'b1', name: 'B', roleContext: 'EXP', items: items.map(slug => ({ slug })), coreItems: [], flexItems: [], spell: { slug: 'flicker', name: 'Flicker' } }, extra);
const BRUISER = ['warrior-boots', 'war-axe', 'hunter-strike', 'queens-wings', 'blade-of-despair', 'immortality'];

test('measured data beats guides, guides beat estimates, and both sides agree', () => {
  const e = load();
  e.addHero({ slug: 'ta', name: 'Ta', counterData: { thisHeroCounters: [{ heroSlug: 'tb', advantagePp: 2.5 }] }, counters: { weakAgainst: [{ heroSlug: 'tb' }], strongAgainst: [{ heroSlug: 'tc' }] } });
  e.addHero({ slug: 'tb', name: 'Tb' }); e.addHero({ slug: 'tc', name: 'Tc' }); e.addHero({ slug: 'td', name: 'Td' });
  e.state.db.matchupEdges = { ta: { tb: -1, tc: -1, td: 0.8 } };
  const m = (a, b) => { const r = e.getMatchup(e.state.heroMap.get(a), b); return r && [r.src, r.pp]; };
  assert.deepEqual(m('ta', 'tb'), ['data', 2.5]); assert.deepEqual(m('tb', 'ta'), ['data', -2.5]);
  assert.deepEqual(m('ta', 'tc'), ['guide', 1]); assert.deepEqual(m('tc', 'ta'), ['guide', -1]);
  assert.deepEqual(m('ta', 'td'), ['est', 0.8]); assert.deepEqual(m('td', 'ta'), ['est', -0.8]);
  assert.equal(m('tb', 'tc'), null);
});

test('a hero with no build for the lane ranks below the same hero with one', () => {
  const e = load(), base = { name: 'X', lane: ['Roam'], flexLanes: ['Mid'] };
  const none = e.addHero({ ...base, slug: 'x1', builds: [build(BRUISER, { roleContext: 'Roam' })] });
  const mid = e.addHero({ ...base, slug: 'x2', builds: [build(BRUISER, { roleContext: 'Mid' })] });
  const score = h => e.getPickerSmartScore(h, 'Mid', [], {}, null, false, true).score;
  assert.ok(score(none) < score(mid));
});

test('a pick is worth its win rate plus its edges, point for point', () => {
  const e = load(), rank = wr => ({ 'Win Rate': { mythical_glory: wr }, 'Pick Rate': { mythical_glory: 1e9 } });
  e.addHero({ slug: 'foe', name: 'Foe' });
  const counter = e.addHero({ slug: 'c', name: 'C', rankStats: rank(50), counterData: { thisHeroCounters: [{ heroSlug: 'foe', advantagePp: 3 }] } });
  const strong = e.addHero({ slug: 's', name: 'S', rankStats: rank(53) });
  const score = h => e.getPickerSmartScore(h, 'EXP', [null, 'foe', null, null, null], {}, null, false, true).score;
  assert.equal(score(counter), 3); assert.equal(score(strong), 3);
  assert.ok(Math.abs(e.getDraftWinChance(['c'], ['foe']) - 53) < 0.1);
  assert.ok(Math.abs(e.getDraftWinChance(['c'], ['foe']) + e.getDraftWinChance(['foe'], ['c']) - 100) < 1e-9);
});

test('an item pros buy replaces a guide item they skip, and a path picked by hand stays', () => {
  const e = load();
  e.addHero({ slug: 'me', name: 'Me', builds: [build(BRUISER)] });
  const bought = { 'warrior-boots': 40, 'war-axe': 40, 'hunter-strike': 40, 'blade-of-despair': 40, immortality: 40, 'malefic-roar': 38, 'queens-wings': 2 };
  e.state.db.proItems = { heroes: { me: { EXP: [40, bought] } } };
  const auto = e.computeCounterBuild('me', 'EXP', [], {}, false, 'auto', []);
  assert.deepEqual([...auto.items].sort(), [...BRUISER.filter(s => s !== 'queens-wings'), 'malefic-roar'].sort());
  assert.deepEqual(auto.proPicks.map(p => [p.item, p.from]), [['malefic-roar', 'queens-wings']]);
  assert.match(auto.itemReasons[auto.items.indexOf('malefic-roar')].basis.text, /95% of 40 MPL builds/);
  assert.equal(auto.swaps.length, 0);
  assert.deepEqual([...e.computeCounterBuild('me', 'EXP', [], {}, false, 'b1', []).items], BRUISER);
});

test('a threat marked by hand always gets an answer', () => {
  const e = load(), H = e.state.db.heroes.filter(h => h.builds.length);
  for (const h of H) for (const k of ['antiHeal', 'magicBurst', 'physBurst', 'asBasic', 'magicDps', 'heavyCC']) {
    const r = e.computeCounterBuild(h.slug, h.lane[0], [], {}, false, 'auto', [k]);
    if (k === 'heavyCC' && !r.items.some(s => e.BOOTS_SLUGS.has(s))) continue; // Tough Boots are the only answer, and this hero builds none.
    assert.ok(r.items.some(s => (e.ITEM_ANSWERS[s] || []).includes(k)), `${h.slug} ${k}: ${r.items}`);
  }
});

test('an enemy-specific guide item is taken first', () => {
  const e = load();
  e.addHero({ slug: 'foe', name: 'Foe', role: ['Assassin'] });
  e.addHero({ slug: 'me', name: 'Me', builds: [build(BRUISER, { flexItems: [{ item: 'wind-of-nature', replace: 'immortality', trigger: 'Use against Foe.' }] })] });
  const r = e.computeCounterBuild('me', 'EXP', ['foe'], { foe: true }, false, 'auto', []);
  assert.ok(r.items.includes('wind-of-nature'));
  assert.match(r.swaps[0].reason, /Foe/);
});

test('swaps never drop the only answer to an active threat', () => {
  const e = load();
  e.addHero({ slug: 'me', name: 'Me', builds: [build(['warrior-boots', 'war-axe', 'hunter-strike', 'queens-wings', 'blade-of-despair', 'malefic-roar'], { flexItems: [{ item: 'sea-halberd', replace: 'malefic-roar', trigger: 'Use against healing.' }] })] });
  const r = e.computeCounterBuild('me', 'EXP', [], {}, false, 'auto', ['tanks', 'antiHeal']);
  assert.ok(r.items.includes('malefic-roar'));
  assert.ok(r.items.includes('sea-halberd'));
});

test('the path named after the active threat is chosen', () => {
  const e = load();
  const paths = [build(BRUISER), build(BRUISER, { slot: 2, id: 'tank', name: 'Anti-Tank Sustained' }), build(BRUISER, { slot: 3, id: 'dive', name: 'Anti-Dive Survival' })];
  e.addHero({ slug: 'me', name: 'Me', builds: paths });
  const pick = threats => e.computeCounterBuild('me', 'EXP', [], {}, false, 'auto', threats).pathId;
  assert.equal(pick(['physBurst']), 'dive'); assert.equal(pick(['tanks']), 'tank'); assert.equal(pick([]), 'b1');
});

test('suppression comes from skill text, not from "interrupted by Suppression"', () => {
  const e = load();
  e.addHero({ slug: 's1', name: 'S1', skills: { list: [{ description: 'Suppresses the target for 1s.' }] } });
  e.addHero({ slug: 's2', name: 'S2', skills: { list: [{ description: 'Can only be interrupted by Suppression.' }] } });
  assert.deepEqual([...e.analyzeEnemies(['s1', 's2'], {}, []).suppressNames], ['S1']);
});

test('a failed update is retried after 30 minutes, not the next day', () => {
  const bridge = { calls: 0, syncOtaDatabase() { this.calls++; } };
  const e = load({ ui: ['ui/env.js', 'ui/storage.js'], names: 'silentDailyOtaCheck', globals: { window: { AndroidBridge: bridge }, location: { search: '' }, URLSearchParams, localStorage: { getItem: () => null, setItem() {} } } }), p = e.state.prefs;
  e.silentDailyOtaCheck(); e.silentDailyOtaCheck();
  assert.equal(bridge.calls, 1);
  p.lastOtaTry -= 31 * 60 * 1000;
  e.silentDailyOtaCheck();
  assert.equal(bridge.calls, 2);
  p.lastOtaTry = 0; p.lastSilentOta = Date.now();
  e.silentDailyOtaCheck();
  assert.equal(bridge.calls, 2);
  p.lastSilentOta -= 3.1 * 3600 * 1000;
  e.silentDailyOtaCheck();
  assert.equal(bridge.calls, 3);
});

test('a phone that cannot reach the update server is told what to do', () => {
  const shown = [], window = {};
  load({ ui: ['ui/env.js', 'ui/storage.js', 'ui/android.js'], names: 'silentDailyOtaCheck', globals: { window, $: () => null, showToast: m => shown.push(m), loadDatabase() {}, location: { search: '' }, URLSearchParams, localStorage: { getItem: () => null, setItem() {} } } });
  window.onOtaSyncComplete(false, 'OTA sync error: Unable to resolve host "raw.githubusercontent.com": No address associated with hostname');
  assert.match(shown.at(-1), /Try mobile data or another Wi-Fi/);
  window.onOtaSyncComplete(false, 'OTA sync error: HTTP 404');
  assert.equal(shown.at(-1), 'OTA sync error: HTTP 404');
});

test('4,000 drafts with real data give legal builds for the right lane', () => {
  const e = load(), H = e.state.db.heroes;
  let s = 7; const rnd = n => (s = (s * 16807) % 2147483647) % n;
  for (let i = 0; i < 4000; i++) {
    const lane = e.LANES[i % 5];
    const enemies = e.LANES.map(l => { const p = H.filter(h => h.lane.includes(l)); return p[rnd(p.length)].slug; });
    const fed = i % 3 ? {} : { [enemies[rnd(5)]]: true };
    const top = e.recommendCounters(lane, enemies, fed, null, false, true, false, []);
    assert.equal(top.length, 8);
    assert.ok(top.every(x => !enemies.includes(x.hero.slug) && Number.isFinite(x.score)));
    const hero = top[rnd(8)].hero, r = e.computeCounterBuild(hero.slug, lane, enemies, fed, i % 7 === 0, 'auto', []);
    const label = `${hero.slug} ${lane} vs ${enemies}`;
    const count = set => r.items.filter(x => set.has(x)).length;
    assert.equal(new Set(r.items).size, 6, label);
    assert.ok(count(e.BOOTS_SLUGS) <= 1 && count(e.ARMOR_BUSTER_SLUGS) <= 1 && count(e.LIFEBANE_SLUGS) <= 1, label);
    assert.ok(r.items.every(x => e.state.itemMap.has(x)), label);
    if (hero.builds.some(b => b.roleContext.includes(lane))) assert.ok(hero.builds.find(b => b.id === r.pathId).roleContext.includes(lane), label);
    assert.equal(r.spell.slug === 'retribution', lane === 'Jungle', label);
    assert.ok(!/undefined/.test(JSON.stringify([r.reasons, r.swaps, r.liveMatchups])), label);
  }
});

test('a pick says what it rests on, and an estimate never looks measured', () => {
  const e = load(), rank = wr => ({ 'Win Rate': { mythical_glory: wr }, 'Pick Rate': { mythical_glory: 5 } });
  ['fa', 'fb'].forEach(slug => e.addHero({ slug, name: slug.toUpperCase() }));
  const pick = (extra, edges = {}) => {
    e.state.db.matchupEdges = { me: edges };
    return e.getPickerSmartScore(e.addHero({ slug: 'me', name: 'Me', rankStats: rank(51), ...extra }), 'EXP', ['fa', 'fb', null, null, null], {}, null, false, true);
  };
  const measured = pick({ counterData: { thisHeroCounters: [{ heroSlug: 'fa', advantagePp: 3 }] } });
  assert.equal(measured.confidence, 'high');
  assert.equal(measured.basis, 'Real games vs 1 of 2');
  assert.equal(measured.reasons[0].text, 'Counters FA (+3.0%)');
  const written = pick({ counters: { strongAgainst: [{ heroSlug: 'fa' }] } });
  assert.equal(written.confidence, 'medium');
  assert.ok(written.reasons.some(r => r.source === 'guide' && r.text === 'Good vs FA'));
  const guessed = pick({}, { fa: 3, fb: 0.2 });
  assert.equal(guessed.confidence, 'low');
  assert.deepEqual(guessed.reasons.filter(r => r.enemy).map(r => [r.source, r.text]), [['estimate', 'Likely good vs FA']]);
});

test('every reason in real drafts has a known source, and estimates show no number', () => {
  const e = load(), H = e.state.db.heroes, foes = ['yu-zhong', 'ling', 'kagura', 'claude', 'tigreal'];
  for (const lane of e.LANES) for (const p of e.recommendCounters(lane, foes, {}, 'angela', true, true, false, [])) {
    assert.ok(['high', 'medium', 'low'].includes(p.confidence));
    for (const r of p.reasons) {
      assert.ok(['games', 'guide', 'estimate', 'player'].includes(r.source));
      if (r.source === 'estimate' && r.enemy) assert.doesNotMatch(r.text, /\d/);
    }
  }
  for (const h of H) for (const lane of h.lane) {
    const r = e.computeCounterBuild(h.slug, lane, foes, {}, false, 'auto', []);
    assert.equal(r.itemReasons.length, 6);
    r.itemReasons.forEach(x => assert.ok(x.basis.short && !/undefined|NaN/.test(x.answers + x.basis.text), `${h.slug} ${lane}`));
  }
});

test('an item bought by few pros counts for less than one bought by many', () => {
  const e = load(), basis = builds => {
    e.addHero({ slug: 'me', name: 'Me', builds: [build(BRUISER)] });
    e.state.db.proItems = { heroes: { me: { EXP: [builds, Object.fromEntries(BRUISER.map(s => [s, builds]))] } } };
    return e.computeCounterBuild('me', 'EXP', [], {}, false, 'b1', []);
  };
  assert.equal(basis(40).buildConfidence.confidence, 'high');
  assert.equal(basis(4).buildConfidence.confidence, 'medium');
  assert.equal(basis(4).itemReasons[0].basis.short, '4 of 4 pros');
  assert.equal(basis(0).itemReasons[0].basis.source, 'guide');
});

test('every base build is the guide\'s, item for item, with its own emblem and spell', () => {
  const e = load({ names: 'getBaseBuilds,getBaseBuild' });
  e.state.draft.activeSpareSwap = { heroSlug: 'moskov', item: 'immortality' };
  for (const hero of e.state.db.heroes) {
    const [first] = hero.builds, main = e.getBaseBuild(hero.slug);
    assert.equal(main.pathId, first.id, hero.name);
    for (const { label } of e.getBaseBuilds(hero)) {
      const base = e.getBaseBuild(hero.slug, label), guide = hero.builds.find(b => b.id === base.pathId);
      assert.equal(base.items.join(), guide.items.map(it => it.slug).join(), `${hero.name} ${label}`);
      assert.deepEqual([base.emblem, base.spell, base.blessing, base.swaps.length], [guide.emblem, guide.spell, guide.blessing, 0]);
    }
  }
});

test('the guide can pin the build on screen, and the editor copies the base build, not the counter build', () => {
  const e = load({ names: 'getBaseBuild' });
  for (const hero of e.state.db.heroes) for (const guide of hero.builds) {
    const pinned = e.getBaseBuild(hero.slug, guide.id);
    assert.equal(pinned.pathId, guide.id, hero.name);
    assert.equal(pinned.items.join(), guide.items.map(it => it.slug).join(), hero.name);
    assert.ok(pinned.labels.length && pinned.lane === guide.roleContext, hero.name);
  }
  assert.equal(e.getBaseBuild('moskov', 'no-such-build').pathId, e.getBaseBuild('moskov').pathId);
  for (const file of ['editor.js', 'events.js']) assert.ok(!fs.readFileSync(path.join(__dirname, '../web/ui', file), 'utf8').includes('computeCounterBuild'), file);
});

test('the base build switches between lanes, and between crit and on-hit where the guide has both', () => {
  const e = load({ names: 'getBaseBuild' });
  const crit = ['windtalker', 'berserkers-fury', 'haass-claws', 'malefic-gun', 'swift-boots', 'sea-halberd'];
  const onHit = ['corrosion-scythe', 'demon-hunter-sword', 'golden-staff', 'malefic-gun', 'swift-boots', 'sea-halberd'];
  const gold = (id, items, extra) => build(items, { id, roleContext: 'Gold', coreItems: items.slice(0, 3), ...extra });
  e.addHero({ slug: 'both', name: 'Both', builds: [gold('c', crit), gold('safe', onHit, { name: 'Safe Late Game' }), gold('o', onHit), build(BRUISER, { id: 'j', roleContext: 'Jungle' })] });
  e.addHero({ slug: 'one', name: 'One', builds: [gold('c', crit), gold('safe', onHit, { name: 'Defensive Kiting' })] });
  assert.equal(e.getBaseBuild('both').labels.join(), 'Gold Crit,Gold On-Hit,Jungle');
  assert.equal(['', 'Gold', 'gold on-hit', 'Jungle', 'Mid'].map(w => e.getBaseBuild('both', w).pathId).join(), 'c,c,o,j,c');
  assert.equal(e.getBaseBuild('one').labels.join(), 'Gold');
});

test('a pinned base build stays on the bar until the draft changes or its build is asked for', () => {
  const pinned = [], icon = () => '', bridge = { pinToOverlay: p => pinned.push(JSON.parse(p).tag), updateOverlayPayload: p => pinned.push(JSON.parse(p).tag) };
  const icons = Object.fromEntries(['item', 'emblem', 'talent', 'spell', 'skill', 'hero'].flatMap(k => [[`${k}Icon`, icon], [`${k}Fb`, icon]]));
  const e = load({ ui: ['ui/reasons.js', 'ui/hud.js'], names: 'pinBaseBuild,pushLiveOverlayUpdate', globals: { ...icons, IS_OVERLAY: true, HAS_BRIDGE: true, window: { AndroidBridge: bridge } } });
  e.state.lastAnalysis = e.computeCounterBuild('moskov', 'Gold', [], {}, false, 'auto', []);
  e.pinBaseBuild('moskov');
  e.pushLiveOverlayUpdate(false);
  assert.equal(pinned.join(), 'Base Gold');
  e.pushLiveOverlayUpdate(true);
  assert.equal(pinned.join(), 'Base Gold,Gold');
  e.pinBaseBuild('moskov');
  e.state.draft.fed = { miya: true };
  e.pushLiveOverlayUpdate(false);
  assert.equal(pinned.join(), 'Base Gold,Gold,Base Gold,Gold');
});

test('the bar gets every emblem and talent by name, with no label to print over the icon', () => {
  const icon = () => '', icons = Object.fromEntries(['item', 'emblem', 'talent', 'spell', 'skill', 'hero'].flatMap(k => [[`${k}Icon`, icon], [`${k}Fb`, icon]]));
  const e = load({ ui: ['ui/reasons.js', 'ui/hud.js'], names: 'getBaseBuild,buildHudPayload', globals: icons });
  for (const hero of e.state.db.heroes) {
    const base = e.getBaseBuild(hero.slug), { runes } = JSON.parse(e.buildHudPayload(base, true));
    assert.equal(runes.map(r => r.name).join(), [base.emblem, ...base.emblem.talents].map(r => r.name).join(), hero.name);
    assert.ok(runes.every(r => r.tier === ''), hero.name);
  }
});

test('the skill to raise first follows MLBBHub, and its Indonesian notes stay hidden', () => {
  const e = load({ ui: ['ui/hud.js', 'ui/cards.js'], names: 'maxesSecondSkillFirst,isIndonesian' });
  const first = slug => e.maxesSecondSkillFirst(e.state.heroMap.get(slug).skills) ? 2 : 1;
  assert.equal(first('cyclops'), 2); // "3-2-1", and the note says "Max your second skill first"
  assert.equal(e.maxesSecondSkillFirst({ upgradePriority: '3-1-2' }), false);
  assert.equal(e.maxesSecondSkillFirst({ upgradePriority: '3-1-2-0-1/2' }), false);
  assert.equal(e.maxesSecondSkillFirst({ upgradePriority: '3-2-1-0-1/1' }), true);
  assert.equal(e.maxesSecondSkillFirst({}), false);
  assert.ok(e.isIndonesian('Naikkan Ultimate ketika tersedia'));
  assert.ok(!e.isIndonesian('Max your second skill first, then your first skill.'));
});

test('every spare names an item of the build on screen, for every hero, lane and swap already made', () => {
  const e = load(), H = e.state.db.heroes, pools = e.LANES.map(l => H.filter(h => h.lane.includes(l)));
  let s = 5; const rnd = n => (s = (s * 16807) % 2147483647) % n;
  const clash = (a, b) => [e.BOOTS_SLUGS, e.ARMOR_BUSTER_SLUGS, e.LIFEBANE_SLUGS].some(set => set.has(a) && set.has(b));
  for (const h of H) for (const lane of e.LANES) for (let i = 0; i < 6; i++) {
    const enemies = pools.map(p => (i ? p[rnd(p.length)].slug : null)), label = `${h.slug} ${lane} vs ${enemies}`;
    const build = () => e.computeCounterBuild(h.slug, lane, enemies, {}, false, 'auto', []);
    e.state.draft.activeSpareSwap = null;
    for (let r = build(), step = 0; step < 3; step++) {
      assert.equal(new Set(r.spareItems.map(x => x.item)).size, r.spareItems.length, label);
      for (const x of r.spareItems) {
        assert.ok(r.items.includes(x.replace) && !r.items.includes(x.item), `${label}: ${x.item} for ${x.replace}`);
        assert.ok(!r.items.some(o => o !== x.replace && clash(o, x.item)), `${label}: ${x.item} clashes`);
        assert.ok(x.trigger && e.state.itemMap.get(x.replace).name === x.replaceName, label);
      }
      if (!r.spareItems.length) break;
      // The tap must do what the spare said, and nothing else.
      const next = r.spareItems[rnd(r.spareItems.length)], want = r.items.map(o => (o === next.replace ? next.item : o));
      e.state.draft.activeSpareSwap = { heroSlug: h.slug, items: [...(e.state.draft.activeSpareSwap?.items || []), { item: next.item, replace: next.replace }] };
      r = build();
      assert.deepEqual([...r.items], [...want], `${label}: ${next.item} for ${next.replace}`);
    }
  }
});

test('the spares cover what the build lacks, most urgent first, and one written for another item is moved', () => {
  const e = load(), kit = ['swift-boots', 'corrosion-scythe', 'demon-hunter-sword', 'golden-staff', 'malefic-gun', 'wind-of-nature'];
  const flex = [{ item: 'rose-gold-meteor', replace: 'sea-halberd', replaceName: 'Sea Halberd', trigger: 'Use against magic burst.' }];
  e.addHero({ slug: 'me', name: 'Me', role: ['Marksman'], lane: ['Gold'], builds: [build(kit, { roleContext: 'Gold', coreItems: kit.slice(1, 4), flexItems: flex })] });
  e.state.db.proItems = { heroes: {} };
  const spares = (foes, manual = []) => e.computeCounterBuild('me', 'Gold', foes, {}, false, 'b1', manual).spareItems;
  const calm = spares([]);
  assert.deepEqual([...calm.map(x => x.tag)].sort(), ['BOOTS', 'HEAL', 'MAGIC', 'TANKS']);
  assert.equal(calm.find(x => x.tag === 'TANKS').item, 'malefic-roar');
  assert.equal(calm.find(x => x.tag === 'TANKS').replace, 'malefic-gun');
  const rgm = calm.find(x => x.item === 'rose-gold-meteor');
  assert.ok(kit.slice(4).includes(rgm.replace));
  assert.equal(rgm.trigger, 'Use against magic burst.');
  const mages = spares(['eudora', 'kagura', 'gord', null, null], ['antiHeal']);
  assert.equal(mages[0].tag, 'MAGIC');
  assert.match(mages[0].trigger, /Eudora, Kagura, Gord|Use against magic burst/);
});

test('the enemy team moves the shares: magic teams mean less Warrior Boots, basic attacks more Chastise Pauldron', () => {
  const e = load({ names: 'withThreats' }), team = (...foes) => e.analyzeEnemies(foes, {}, []);
  const magic = team('eudora', 'kagura', 'gusion', 'esmeralda', 'estes'), physical = team('miya', 'ling', 'yu-zhong', 'claude', 'tigreal');
  assert.ok(e.withThreats('warrior-boots', 0.4, magic) < 0.4 && e.withThreats('warrior-boots', 0.4, physical) > 0.4);
  assert.ok(e.withThreats('tough-boots', 0.4, magic) > e.withThreats('tough-boots', 0.4, physical));
  assert.ok(e.withThreats('chastise-pauldron', 0.4, physical) > 0.4);
  assert.equal(e.withThreats('warrior-boots', 0.4, team()), 0.4);
  assert.equal(e.withThreats('blade-of-despair', 0.4, magic), 0.4);
});

test('the bar gets four spares, each with its use and the slot it goes in, and says what a swap replaced', () => {
  const icon = () => '', icons = Object.fromEntries(['item', 'emblem', 'talent', 'spell', 'skill', 'hero'].flatMap(k => [[`${k}Icon`, icon], [`${k}Fb`, icon]]));
  const e = load({ ui: ['ui/reasons.js', 'ui/hud.js'], names: 'getBaseBuild,buildHudPayload', globals: icons });
  const foes = ['esmeralda', 'gusion', 'eudora', 'harith', 'estes'];
  for (const hero of e.state.db.heroes) for (const r of [e.computeCounterBuild(hero.slug, hero.lane[0], foes, {}, false, 'auto', []), e.getBaseBuild(hero.slug)]) {
    const { slots, spareSlots } = JSON.parse(e.buildHudPayload(r, false));
    assert.ok(spareSlots.length <= 4);
    spareSlots.forEach(x => assert.ok(x.badge && slots[x.swapSlot] && x.rushTip.startsWith(`Swap out ${slots[x.swapSlot].name}: `), `${hero.slug} ${x.name}: ${x.rushTip}`));
    slots.filter(x => x.isSwapped).forEach(x => assert.ok(x.rushTip.startsWith('instead of ') && !x.rushTip.startsWith(`instead of ${x.name} •`), `${hero.slug} ${x.rushTip}`));
  }
});

test('without enemies nothing is a swap, for every hero, lane and guide path', () => {
  const e = load();
  for (const hero of e.state.db.heroes) for (const lane of e.getHeroLanes(hero)) for (const id of ['auto', ...hero.builds.map(b => b.id)]) {
    const r = e.computeCounterBuild(hero.slug, lane, [], {}, false, id, []);
    assert.deepEqual([r.swaps.length, r.swappedIdx.size, r.loadoutSwaps.talents.length, r.loadoutSwaps.spell], [0, 0, 0, null], `${hero.slug} ${lane} ${id}`);
  }
});

test('against real teams every swap names an enemy, and the items the hero is built on stay', () => {
  const e = load(), H = e.state.db.heroes;
  let s = 5; const rnd = n => (s = (s * 16807) % 2147483647) % n;
  for (const hero of H) for (const lane of e.getHeroLanes(hero)) for (let i = 0; i < 4; i++) {
    const enemies = e.LANES.map(l => { const p = H.filter(h => h.lane.includes(l) && h !== hero); return p[rnd(p.length)]; }), foes = enemies.map(h => h.slug);
    const r = e.computeCounterBuild(hero.slug, lane, foes, {}, false, 'auto', []), label = `${hero.slug} ${lane} vs ${foes}`;
    const changed = [...r.swaps, ...r.loadoutSwaps.talents.filter(c => !/Purify/.test(c.reason)), ...(r.loadoutSwaps.spell && !/no enemy here/.test(r.loadoutSwaps.spell.reason) ? [r.loadoutSwaps.spell] : [])];
    changed.forEach(c => assert.ok(enemies.some(h => c.reason.includes(h.name)), `${label}: ${c.reason}`));
    assert.ok(r.swaps.filter(x => !e.BOOTS_SLUGS.has(x.item) && !/guide pick|damage to defend against/.test(x.reason)).length <= 2, label);
    // Items that nearly every pro build of the hero has.
    const row = e.state.db.proItems.heroes[hero.slug]?.[lane];
    const usual = e.computeCounterBuild(hero.slug, lane, [], {}, false, r.pathId, []).items;
    if (row?.[0] >= 10) usual.filter(x => !e.BOOTS_SLUGS.has(x) && !e.ITEM_ANSWERS[x] && row[1][x] / row[0] > 0.8).forEach(x => assert.ok(r.items.includes(x), `${label}: lost ${x}`));
  }
});

test('boots stay until the enemy team passes a line, and the app says which side of it this team is on', () => {
  const e = load(), kit = ['swift-boots', 'corrosion-scythe', 'demon-hunter-sword', 'golden-staff', 'malefic-gun', 'wind-of-nature'];
  e.addHero({ slug: 'me', name: 'Me', role: ['Marksman'], lane: ['Gold'], builds: [build(kit, { roleContext: 'Gold', coreItems: kit.slice(1, 4) })] });
  const bootsIn = (foes, fed = {}, manual = []) => { const r = e.computeCounterBuild('me', 'Gold', foes, fed, false, 'b1', manual); return [r.items.find(x => e.BOOTS_SLUGS.has(x)), r.reasons.map(x => x.text).find(t => /Boots/.test(t))]; };
  const [calm, why] = bootsIn(['ruby', 'fanny', 'eudora', 'claude', 'estes']);
  assert.equal(calm, 'swift-boots');
  assert.match(why, /Kept Swift Boots, the usual boots: 2 magic, 3 physical/);
  const mages = ['esmeralda', 'karina', 'kagura', 'harith', 'rafaela'];
  assert.equal(bootsIn(mages)[0], 'tough-boots');
  assert.match(bootsIn(mages)[1], /5 magic heroes \(Esmeralda, Karina, Kagura, Harith, Rafaela\)/);
  assert.equal(bootsIn(['paquito', 'fanny', 'selena', 'claude', 'chou'], { fanny: true })[0], 'warrior-boots');
  assert.equal(bootsIn(['ruby', 'fanny', 'eudora', 'claude', 'estes'], {}, ['heavyCC'])[0], 'tough-boots');
});

test('what a hero is built with says what kind of damage a marksman deals and who counts as a tank', () => {
  const e = load(), text = { list: [{ description: 'Deals Magic Damage. Deals Magic Damage. Deals Physical Damage.' }] };
  const physical = ['swift-boots', 'corrosion-scythe', 'demon-hunter-sword', 'golden-staff', 'malefic-gun', 'windtalker'], magic = ['magic-boots', 'genius-wand', 'holy-crystal', 'divine-glaive', 'blood-wings', 'glowing-wand'];
  const tanky = ['tough-boots', 'antique-cuirass', 'athenas-shield', 'dominance-ice', 'guardian-helmet', 'war-axe'];
  const add = (slug, role, items, extra) => { e.addHero({ slug, name: slug, role: [role], skills: text, builds: items ? [build(items)] : [], ...extra }); return e.analyzeEnemies([slug], {}, []); };
  assert.equal(add('mm-physical', 'Marksman', physical).magic, 0);
  assert.equal(add('mm-magic', 'Marksman', magic).magic, 1);
  assert.equal(add('mm-unknown', 'Marksman', null).magic, 1);
  assert.equal(add('fighter', 'Fighter', physical).magic, 1);
  // Durability is only the fallback for a hero without builds.
  assert.equal(add('bruiser', 'Fighter', tanky, { stats: { durability: 40 } }).tanks, 1);
  assert.equal(add('duelist', 'Fighter', physical, { stats: { durability: 80 } }).tanks, 0);
  assert.equal(add('new-tank', 'Tank', null).tanks, 1);
  // A handful of odd pro builds does not outweigh the guide, many do.
  const pros = n => { e.state.db.proItems = { heroes: { 'mm-magic': { Gold: [n, Object.fromEntries(physical.slice(1).map(s => [s, n]))] } } }; e.state.heroMap.set('mm-magic', { ...e.state.heroMap.get('mm-magic') }); return e.analyzeEnemies(['mm-magic'], {}, []).magic; };
  assert.equal(pros(2), 1);
  assert.equal(pros(20), 0);
});

test('defense against a kind of damage nobody on their team deals makes room, but never one of the first two items', () => {
  const e = load(), kit = ['tough-boots', 'antique-cuirass', 'dominance-ice', 'chastise-pauldron', 'oracle', 'athenas-shield'];
  e.state.db.proItems = { heroes: {} };
  e.addHero({ slug: 'me', name: 'Me', role: ['Tank'], lane: ['Roam'], builds: [build(kit, { roleContext: 'Roam' })] });
  const run = foes => e.computeCounterBuild('me', 'Roam', foes, {}, false, 'b1', []);
  const mages = run(['eudora', 'kagura', 'aurora', 'pharsa', 'vexana']);
  assert.ok(mages.items.includes('antique-cuirass') && !mages.items.includes('chastise-pauldron'), `${mages.items}`);
  assert.match(mages.swaps.find(s => s.from === 'Chastise Pauldron').reason, /no physical damage to defend against, vs 5 magic heroes \(Eudora/);
  assert.ok(run(['eudora', 'kagura', 'gord', null, null]).items.includes('chastise-pauldron'));
  assert.ok(!run(['miya', 'ling', 'chou', 'fanny', 'tigreal']).items.includes('athenas-shield'));
});

test('Winter Crown alone is no answer to magic damage that keeps coming, so magic defense stays among the spares', () => {
  const e = load(), kit = ['magic-boots', 'genius-wand', 'winter-crown', 'holy-crystal', 'divine-glaive', 'blood-wings'];
  e.state.db.proItems = { heroes: {} };
  e.addHero({ slug: 'me', name: 'Me', role: ['Mage'], lane: ['Mid'], builds: [build(kit, { roleContext: 'Mid' })] });
  const magicSpare = foes => e.computeCounterBuild('me', 'Mid', foes, {}, false, 'b1', []).spareItems.find(x => x.tag === 'MAGIC')?.item;
  assert.equal(magicSpare(['eudora', 'kagura', null, null, null]), undefined);
  assert.equal(magicSpare(['valir', 'esmeralda', null, null, null]), 'radiant-armor');
});

test('Malefic Roar takes the place of Malefic Gun against a fed tank, not against every team with tanks', () => {
  const e = load(), foes = ['ruby', 'fanny', 'eudora', 'claude', 'tigreal'];
  const items = fed => e.computeCounterBuild('miya', 'Gold', foes, fed, false, 'auto', []).items;
  assert.ok(items({}).includes('malefic-gun'));
  assert.ok(items({ tigreal: true }).includes('malefic-roar'));
});

test('no enemy team, fed enemy, marked threat or spare touches the first two items or the kit of a crit or on-hit build', () => {
  const e = load({ names: 'fixedItems' }), H = e.state.db.heroes;
  let s = 3; const rnd = n => (s = (s * 16807) % 2147483647) % n;
  for (const hero of H) for (const lane of e.getHeroLanes(hero)) {
    const usual = e.computeCounterBuild(hero.slug, lane, [], {}, false, 'auto', []), fixed = e.fixedItems(usual.items);
    const guide = hero.builds.find(b => b.id === usual.pathId).items.map(x => x.slug).filter(x => !e.BOOTS_SLUGS.has(x));
    assert.deepEqual(usual.items.filter(x => !e.BOOTS_SLUGS.has(x)).slice(0, 2), guide.slice(0, 2), `${hero.slug} ${lane}`);
    for (let i = 0; i < 8; i++) {
      const foes = e.LANES.map(l => { const p = H.filter(h => h.lane.includes(l) && h !== hero); return p[rnd(p.length)].slug; });
      const r = e.computeCounterBuild(hero.slug, lane, foes, i % 2 ? { [foes[rnd(5)]]: true } : {}, false, 'auto', i % 3 ? [] : [['antiHeal', 'magicBurst', 'tanks', 'physBurst'][rnd(4)]]), label = `${hero.slug} ${lane} vs ${foes}`;
      fixed.forEach(x => assert.equal(r.items.indexOf(x), usual.items.indexOf(x), `${label}: ${x}`));
      r.spareItems.forEach(x => assert.ok(!fixed.includes(x.replace), `${label}: ${x.item} for ${x.replace}`));
      r.swaps.forEach(x => assert.equal(r.items[x.slot], x.item, label));
    }
  }
});

test('a crit or on-hit build keeps its kit even when an item of it comes late', () => {
  const e = load({ names: 'fixedItems' });
  assert.deepEqual(e.fixedItems(['swift-boots', 'haass-claws', 'malefic-gun', 'wind-of-nature', 'berserkers-fury', 'immortality']), ['haass-claws', 'malefic-gun', 'berserkers-fury']);
  assert.deepEqual(e.fixedItems(['swift-boots', 'corrosion-scythe', 'demon-hunter-sword', 'malefic-gun', 'golden-staff', 'immortality']), ['corrosion-scythe', 'demon-hunter-sword', 'golden-staff']);
  assert.deepEqual(e.fixedItems(['swift-boots', 'haass-claws', 'windtalker', 'great-dragon-spear', 'berserkers-fury', 'immortality']), ['haass-claws', 'windtalker', 'berserkers-fury']);
  assert.deepEqual(e.fixedItems(['magic-boots', 'war-axe', 'hunter-strike', 'golden-staff', 'malefic-roar', 'immortality']), ['war-axe', 'hunter-strike']);
});

test('the enemy team decides the order of the other items, and the app says why', () => {
  const e = load(), kit = ['swift-boots', 'war-axe', 'hunter-strike', 'immortality', 'malefic-roar', 'athenas-shield'];
  e.addHero({ slug: 'me', name: 'Me', role: ['Fighter'], lane: ['EXP'], builds: [build(kit, { roleContext: 'EXP', coreItems: kit.slice(1, 4) })] });
  const run = (foes, fed = {}) => e.computeCounterBuild('me', 'EXP', foes, fed, false, 'b1', []);
  assert.deepEqual([...run([]).items], kit);
  const mages = run(['eudora', 'kagura', 'gord', 'karina', 'valir']);
  assert.equal(mages.items[3], 'athenas-shield');
  assert.ok(mages.reasons.some(x => /^Buy order: War Axe, Hunter Strike stay in every game\. For this team, Athena's Shield \(vs magic burst, needed early\)/.test(x.text)));
  assert.equal(run(['tigreal', 'fanny', 'eudora', 'claude', 'atlas'], { tigreal: true }).items[3], 'malefic-roar');
});

test('talents follow the enemy team and stay in their own row', () => {
  const e = load(), rows = [new Set(), new Set(), new Set()];
  const hero = e.state.heroMap.get('miya'), r = e.computeCounterBuild('miya', 'Gold', ['fanny', 'ling', 'kagura', 'miya', 'tigreal'], {}, false, 'auto', []);
  e.state.db.heroes.forEach(h => h.builds.forEach(b => b.emblem?.talents.forEach((t, i) => rows[i].add(t.slug))));
  assert.deepEqual(r.loadoutSwaps.talents.map(c => c.to).sort(), ['Tenacity', 'Weakness Finder']);
  r.emblem.talents.forEach((t, i) => assert.ok(rows[i].has(t.slug), t.slug));
  assert.ok(!hero.builds.some(b => b.emblem.talents[1].slug === 'tenacity'), 'the guide itself must not change');
});

test('talents that raise damage stay: no Rupture against tanks, no Purify or Tenacity for Weapon Master', () => {
  const e = load(), talents = (hero, lane, foes, b) => [...e.computeCounterBuild(hero, lane, foes, {}, false, b || 'auto', []).emblem.talents.map(t => t.slug)];
  const wear = (slug, role, lane, list) => e.addHero({ slug, name: slug, role: [role], lane: [lane], builds: [build(BRUISER, { id: slug, roleContext: lane, spell: { slug: 'purify', name: 'Purify' }, emblem: { slug: 'common', name: 'Common', talents: list.map(t => ({ slug: t, name: t, bucket: 'standard' })) } })] });
  wear('mm', 'Marksman', 'Gold', ['thrill', 'weapon-master', 'quantum-charge']);
  wear('mage', 'Mage', 'Mid', ['inspire', 'bargain-hunter', 'lethal-ignition']);
  wear('killer', 'Assassin', 'Mid', ['rupture', 'weapon-master', 'killing-spree']);
  const tanks = ['tigreal', 'atlas', 'belerick', 'hylos', 'khufra'], burst = ['fanny', 'ling', 'eudora', 'lancelot', 'gusion'];
  assert.deepEqual(talents('mm', 'Gold', tanks), ['thrill', 'weapon-master', 'quantum-charge']);
  assert.deepEqual(talents('mm', 'Gold', burst), ['thrill', 'weapon-master', 'quantum-charge']);
  assert.equal(talents('mage', 'Mid', tanks)[2], 'impure-rage');
  assert.equal(talents('mage', 'Mid', burst)[1], 'tenacity');
  assert.equal(talents('killer', 'Mid', tanks)[2], 'killing-spree');
});

test('the build of a hero MLBBHub has no guide for wears real talents, each in its own row', () => {
  const e = load(), row = new Map(e.state.db.heroes.flatMap(h => h.builds.flatMap(b => b.emblem.talents.map((t, i) => [t.slug, i]))));
  for (const role of ['Marksman', 'Mage', 'Tank', 'Assassin', 'Fighter']) {
    e.addHero({ slug: `new-${role}`, name: role, role: [role], lane: ['Mid'], builds: [] });
    e.computeCounterBuild(`new-${role}`, 'Mid', [], {}, false, 'auto', []).emblem.talents.forEach((t, i) => assert.equal(row.get(t.slug), i, `${role} ${t.slug}`));
  }
});

test('a team that lives off healing gets anti-heal in the build itself, without a button', () => {
  const e = load(), healing = ['yu-zhong', 'alucard', 'silvanna', 'bruno', 'minotaur'], none = ['chou', 'fanny', 'eudora', 'claude', 'tigreal'];
  const antiHeal = (hero, lane, foes) => e.computeCounterBuild(hero, lane, foes, {}, false, 'auto', []).items.some(s => e.LIFEBANE_SLUGS.has(s));
  assert.ok(e.analyzeEnemies(healing, {}, []).active.has('antiHeal'));
  assert.ok(!e.analyzeEnemies(none, {}, []).active.has('antiHeal'));
  for (const [hero, lane] of [['miya', 'Gold'], ['brody', 'Gold'], ['hayabusa', 'Jungle'], ['kagura', 'Mid'], ['chou', 'EXP'], ['tigreal', 'Roam']]) assert.ok(antiHeal(hero, lane, healing), hero);
  assert.ok(!antiHeal('miya', 'Gold', none));
});

test('at most two counter items go in, the strongest need first, and the next one is a spare', () => {
  const e = load();
  const r = e.computeCounterBuild('brody', 'Gold', [], {}, false, 'auto', ['antiHeal', 'magicBurst', 'physBurst', 'tanks']);
  const usual = e.computeCounterBuild('brody', 'Gold', [], {}, false, 'auto', []).items;
  assert.ok(r.items.filter(s => !e.BOOTS_SLUGS.has(s) && !usual.includes(s)).length <= 2);
  assert.ok(r.reasons.some(x => /strongest first/.test(x.text)));
  assert.ok(r.spareItems.length);
});

test('Demon Hunter Sword comes in against three tanks for heroes who hurt with basic attacks, and only for them', () => {
  const e = load(), tanks = ['badang', 'baxia', 'eudora', 'granger', 'tigreal'], squishy = ['chou', 'fanny', 'eudora', 'granger', 'pharsa'];
  assert.equal(e.analyzeEnemies(tanks, {}, []).who.tanks.length, 3);
  const has = (hero, foes, marked = []) => e.computeCounterBuild(hero, 'Gold', foes, {}, false, 'auto', marked).items.includes('demon-hunter-sword');
  for (const hero of ['brody', 'beatrix']) { assert.ok(has(hero, tanks), hero); assert.ok(!has(hero, squishy), hero); }
  for (const hero of ['brody', 'beatrix', 'bruno', 'layla', 'wanwan', 'irithel']) assert.ok(has(hero, squishy, ['tanks']), `${hero}, marked`);
  for (const hero of ['clint', 'natan', 'kimmy']) assert.ok(!has(hero, tanks, ['tanks']), hero);
});

test('boots follow what the hero buys: a one-sided draft or a marked threat moves them, a mixed one does not', () => {
  const e = load(), boots = (hero, lane, foes, marked = []) => e.computeCounterBuild(hero, lane, foes, {}, false, 'auto', marked).items.find(s => e.BOOTS_SLUGS.has(s));
  const usual = boots('hayabusa', 'Jungle', []), control = ['atlas', 'tigreal', 'kagura', 'chou', 'miya'];
  assert.equal(usual, 'magic-boots');
  assert.equal(boots('hayabusa', 'Jungle', ['ruby', 'fanny', 'eudora', 'claude', 'tigreal']), usual);
  assert.equal(boots('hayabusa', 'Jungle', control, ['heavyCC']), 'tough-boots');
  assert.equal(boots('hayabusa', 'Jungle', ['gusion', 'kagura', 'eudora', 'valir', 'harith']), 'tough-boots');
});

test('every hero has an answer to magic damage that keeps coming, in the build or among the spares', () => {
  const e = load(), foes = ['valir', 'harley', 'zhask', 'chou', 'claude'];
  assert.deepEqual(e.analyzeEnemies(foes, {}, []).who.magicDps.length, 3);
  for (const h of e.state.db.heroes.filter(h => !foes.includes(h.slug))) for (const lane of e.getHeroLanes(h)) {
    const r = e.computeCounterBuild(h.slug, lane, foes, {}, false, 'auto', []);
    assert.ok([...r.items, ...r.spareItems.map(s => s.item)].some(s => e.answersOf(s).includes('magicDps') && !e.BOOTS_SLUGS.has(s)), `${h.slug} ${lane}: ${r.items}`);
  }
});

test('marksmen who hurt with skills or magic are not answered as basic attackers', () => {
  const e = load(), who = slug => e.analyzeEnemies([slug], {}, []).who;
  for (const slug of ['clint', 'brody', 'granger']) assert.deepEqual([who(slug).asBasic.length, who(slug).physBurst.length], [0, 1], slug);
  for (const slug of ['kimmy', 'natan']) assert.deepEqual([who(slug).asBasic.length, who(slug).physBurst.length, who(slug).magicDps.length], [0, 0, 1], slug);
  for (const slug of ['miya', 'claude', 'karrie']) assert.equal(who(slug).asBasic.length, 1, slug);
});

test('a counter does not bring items whose stats the hero cannot use', () => {
  const e = load({ names: 'getHeroTraits' }), foes = ['saber', 'fanny', 'eudora', 'claude', 'tigreal'];
  for (const h of e.state.db.heroes.filter(h => !foes.includes(h.slug))) for (const lane of e.getHeroLanes(h)) {
    const own = new Set([...h.builds.flatMap(b => b.items.map(i => i.slug || i)), ...Object.keys(e.state.db.proItems.heroes[h.slug]?.[lane]?.[1] || {})]);
    for (const { item } of e.computeCounterBuild(h.slug, lane, foes, {}, false, 'auto', []).swaps) {
      const { stats = {} } = e.state.itemMap.get(item);
      assert.ok(own.has(item) || !(e.getHeroTraits(h).magic ? stats.physatk : stats.magicpower), `${h.slug} ${lane}: ${item}`);
    }
  }
});

test('a hero who loses to the enemy team gives way to one who does not, unless much stronger', () => {
  const e = load(), base = { lane: ['EXP'], pickRate: 5 };
  const vs = pp => ({ thisHeroCounters: pp > 0 ? [{ heroSlug: 'foe', advantagePp: pp }] : [], countersThisHero: pp < 0 ? [{ heroSlug: 'foe', advantagePp: -pp }] : [] });
  e.addHero({ slug: 'foe', name: 'Foe' });
  e.addHero({ ...base, slug: 'loser', name: 'Loser', winRate: 70, counterData: vs(-1) });
  e.addHero({ ...base, slug: 'holds', name: 'Holds', winRate: 67.5, counterData: vs(0.5) });
  const order = () => e.recommendCounters('EXP', ['foe', null, null, null, null], {}, null, false, false, false, []).map(p => p.hero.slug).slice(0, 2);
  assert.deepEqual(order(), ['holds', 'loser']);
  e.state.heroMap.get('loser').winRate = 75;
  assert.deepEqual(order(), ['loser', 'holds']);
});

test('between Tough and Warrior Boots the threat with more enemies decides, and Tough Boots win a tie', () => {
  const e = load(), kit = ['warrior-boots', 'corrosion-scythe', 'demon-hunter-sword', 'golden-staff', 'malefic-gun', 'wind-of-nature'];
  e.state.db.proItems = { heroes: { me: { Gold: [40, { 'warrior-boots': 22, 'tough-boots': 18, 'corrosion-scythe': 40 }] } } };
  e.addHero({ slug: 'me', name: 'Me', role: ['Marksman'], lane: ['Gold'], builds: [build(kit, { roleContext: 'Gold' })] });
  const run = (foes, fed = {}) => { const r = e.computeCounterBuild('me', 'Gold', foes, fed, false, 'b1', []); return [r.items.find(s => e.BOOTS_SLUGS.has(s)), r.reasons.map(x => x.text).find(t => /Boots.*vs \d/.test(t))]; };
  const [tie, why] = run(['tigreal', 'chou', 'franco', 'eudora', 'claude']);
  assert.equal(tie, 'tough-boots');
  assert.match(why, /vs 4 crowd control heroes \(.*as much as 4 physical heroes \(/);
  const [more, because] = run(['tigreal', 'ruby', 'eudora', 'miya', 'lancelot']);
  assert.equal(more, 'warrior-boots');
  assert.match(because, /vs 4 physical heroes \(.*more than 3 crowd control heroes \(/);
  assert.equal(run(['tigreal', 'chou', 'franco', 'eudora', 'claude'], { claude: true })[0], 'warrior-boots');
});

test('Purify and Aegis go when the enemy team does not call for them, and the jungler keeps Retribution', () => {
  const e = load(), play = (hero, lane, foes, marked = [], fed = {}) => { const r = e.computeCounterBuild(hero, lane, foes, fed, false, 'auto', marked); return [r.spell.slug, r.loadoutSwaps.spell]; };
  const none = ['layla', 'clint', 'bruno', 'esmeralda', 'thamuz'], spell = (...a) => play(...a)[0];
  const calm = e.analyzeEnemies(none, {}, []);
  assert.equal(calm.who.heavyCC.length, 0);
  assert.equal(new Set([...calm.who.physBurst, ...calm.who.magicBurst]).size, 1);
  // Nobody controls: attack speed for those who live off basic attacks, Flicker for the others.
  for (const [hero, lane, want] of [['melissa', 'Gold', 'inspire'], ['claude', 'Gold', 'inspire'], ['harith', 'Gold', 'flicker'], ['kimmy', 'Gold', 'flicker'], ['lylia', 'Mid', 'flicker'], ['zhuxin', 'Mid', 'flicker'], ['estes', 'Roam', 'flicker']]) {
    assert.equal(spell(hero, lane, none), want, hero);
    assert.equal(play(hero, lane, none)[1].from, 'Purify', hero);
    assert.equal(spell(hero, lane, ['tigreal', 'atlas', ...none.slice(2)]), 'purify', `${hero} against two`);
    assert.equal(spell(hero, lane, none.slice(0, 3)), 'purify', `${hero} before the draft is over`);
    assert.equal(spell(hero, lane, none, ['heavyCC']), 'purify', `${hero}, marked by hand`);
  }
  assert.equal(spell('melissa', 'Gold', ['tigreal', ...none.slice(1)]), 'inspire', 'one is not enough');
  assert.equal(spell('melissa', 'Gold', ['tigreal', ...none.slice(1)], [], { tigreal: true }), 'purify', 'one who is fed counts as two');
  assert.equal(spell('melissa', 'Gold', none, ['physBurst']), 'aegis');
  assert.equal(spell('melissa', 'Gold', ['hayabusa', 'ling', 'layla', 'bruno', 'esmeralda']), 'flicker', 'two assassins');
  assert.equal(spell('melissa', 'Gold', ['layla', 'bruno', 'miya', 'hanabi', 'esmeralda']), 'inspire');
  assert.equal(spell('hanabi', 'Gold', ['layla', 'bruno', 'miya', 'irithel', 'esmeralda']), 'flicker', 'Aegis without burst');
  for (const foes of [none, ['tigreal', 'atlas', 'chou', 'eudora', 'franco']]) for (const marked of [[], ['heavyCC'], ['physBurst']]) assert.equal(spell('ling', 'Jungle', foes, marked), 'retribution');
});

test('a spare goes only when no enemy at all gives a reason for it', () => {
  const e = load(), spares = (hero, lane, foes, marked = []) => e.computeCounterBuild(hero, lane, foes, {}, false, 'auto', marked).spareItems.map(s => s.item);
  // Nobody deals magic damage and nobody is a tank, not even half of one.
  const plain = ['bruno', 'clint', 'fanny', 'saber', 'hanabi'], team = e.analyzeEnemies(plain, {}, []);
  assert.deepEqual([team.magic, team.tanks], [0, 0]);
  const now = spares('obsidia', 'Gold', plain);
  assert.ok(!now.includes('rose-gold-meteor') && !now.includes('malefic-roar'), now.join());
  assert.ok(spares('obsidia', 'Gold', ['zhask', ...plain.slice(1)]).includes('rose-gold-meteor'), 'one mage is enough');
  assert.ok(spares('obsidia', 'Gold', ['tigreal', ...plain.slice(1)]).includes('malefic-roar'), 'one tank is enough');
  assert.ok(spares('obsidia', 'Gold', plain.slice(1)).includes('malefic-roar'), 'the fifth enemy may still be a tank');
  assert.ok([...e.computeCounterBuild('obsidia', 'Gold', plain, {}, false, 'auto', ['tanks']).items, ...spares('obsidia', 'Gold', plain, ['tanks'])].includes('malefic-roar'), 'marked by hand');
  // The usual build keeps Malefic Gun, tanks or not.
  assert.ok(e.computeCounterBuild('obsidia', 'Gold', plain, {}, false, 'auto', []).items.includes('malefic-gun'));
});
