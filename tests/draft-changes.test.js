const test = require('node:test'), assert = require('node:assert'), path = require('path'), vm = require('vm');
const { readFileSync } = require('fs');
const ui = f => readFileSync(path.join(__dirname, '../web/ui', f), 'utf8');

/** The click handler with an empty page around it, for a draft whose result is already shown. */
function openDraft(enemies, fed = {}) {
  const on = {}, calls = { refresh: 0 };
  const el = { classList: { contains: () => true }, value: '', scrollTop: 0, addEventListener() {} };
  const noop = () => {};
  const context = {
    state: { draft: { enemies, fed, manualThreats: [], excludedCounters: [] }, picker: { mode: 'draft', slot: 'e0', lane: 'EXP', q: '' }, lastAnalysis: {} },
    LANES: ['EXP', 'Jungle', 'Mid', 'Gold', 'Roam'], $: () => el, document: { addEventListener: (type, fn) => { on[type] = fn; } }, window: {},
    haptic: noop, recordChampPick: noop, saveDraftStorage: noop, renderPickerModal: noop, renderDraftTab: noop, _suppressDragClickUntil: 0,
    nextEmptyEnemySlot: i => { const n = [1, 2, 3, 4].map(s => (i + s) % 5).find(s => !enemies[s]); return n === undefined ? null : n; },
    refreshAnalysisIfOpen: () => { calls.refresh++; }, runAnalysis: () => { calls.refresh++; }, closePicker: cb => cb && cb(),
  };
  vm.runInNewContext(ui('events.js'), context);
  const pick = (slot, slug) => {
    context.state.picker.slot = slot;
    const button = { dataset: { action: 'picker-choose-hero', slug } };
    on.click({ target: { closest: () => button }, preventDefault: noop, stopPropagation: noop });
  };
  return { pick, calls, draft: context.state.draft };
}

test('a shown result follows every enemy picked, without waiting for Done', () => {
  const { pick, calls, draft } = openDraft(['nolan', null, null, null, null]);
  pick('e1', 'miya');
  assert.equal(calls.refresh, 1);
  pick('e2', 'gloo'); pick('e3', 'freya'); pick('e4', 'kagura');
  assert.equal(calls.refresh, 4);
  assert.deepEqual([...draft.enemies], ['nolan', 'miya', 'gloo', 'freya', 'kagura']);
});

test('the fed mark goes with the enemy who is replaced, and stays with one who only changes lane', () => {
  const { pick, draft } = openDraft(['nolan', 'miya', null, null, null], { nolan: true, miya: true });
  pick('e0', 'gloo');
  assert.deepEqual(Object.keys(draft.fed), ['miya']);
  pick('e3', 'miya');
  assert.deepEqual([[...draft.enemies], Object.keys(draft.fed)], [['gloo', null, null, 'miya', null], ['miya']]);
});

test('dragging an enemy keeps the finger from scrolling, and only while dragging', () => {
  const on = {}, timers = [];
  const card = { dataset: { enemyIdx: '0' }, classList: { add() {} }, addEventListener: (type, fn) => { on[type] = fn; } };
  const context = {
    state: { draft: { enemies: ['nolan'] } }, haptic() {}, getHero: () => ({ name: 'Nolan' }), imgTag: () => '', heroIcon: () => '', heroFb: () => '', esc: s => s,
    window: { addEventListener() {}, removeEventListener() {} }, clearTimeout() {}, setTimeout: fn => timers.push(fn),
    document: { querySelectorAll: sel => (sel === '.card' ? [card] : []), createElement: () => ({ style: {}, remove() {} }), body: { appendChild() {} } },
  };
  vm.runInNewContext(`${ui('drag-drop.js')}; wireEnemyDragDrop('.card', 'enemyIdx');`, context);
  const isStopped = () => { let stopped = false; on.touchmove({ preventDefault() { stopped = true; } }); return stopped; };
  on.pointerdown({ target: { closest: () => null }, clientX: 5, clientY: 5 });
  assert.equal(isStopped(), false);
  timers.forEach(fn => fn());
  assert.equal(isStopped(), true);
});

/** The page's own files behind every pin button, in the floating window or in the app, with a fake Android that records the bar. */
function openPinPage({ draft = {}, overlay = true } = {}) {
  const load = require('./load_engine'), on = {}, bar = [], native = {}, noop = () => {}, icon = () => '';
  const body = { classList: { toggle: noop, add: noop, remove: noop } }, el = { addEventListener: noop, classList: { contains: () => true } };
  const send = how => json => bar.push({ how, ...JSON.parse(json || '{}') });
  const bridge = { pinToOverlay: send('pin'), toggleSystemOverlay: send('pin'), launchMlbbWithHud: send('pin'), updateOverlayPayload: send('update'), syncDraftInGameState: v => { native.inGame = v; }, clearOverlayHud: noop };
  const stored = {}, window = { AndroidBridge: bridge };
  const e = load({
    ui: ['ui/reasons.js', 'ui/in-game.js', 'ui/hud.js', 'ui/analysis.js', 'ui/events.js', 'ui/android.js'], names: 'runAnalysis',
    globals: {
      window, $: () => el, document: { body, addEventListener: (type, fn) => { on[type] = fn; } }, _suppressDragClickUntil: 0, IS_OVERLAY: overlay, HAS_BRIDGE: true,
      haptic: noop, showToast: noop, renderPickerModal: noop, renderDraftOutput: noop, renderDraftTab: noop, updateDraftQuickNavVisibility: noop, scrollToDraftElement: noop, setTimeout: noop,
      saveDraftStorage: () => { stored.draft = structuredClone(JSON.parse(JSON.stringify(e.state.draft))); }, recordChampPick: noop, closePicker: cb => cb && cb(),
      ...Object.fromEntries(['item', 'emblem', 'talent', 'spell', 'skill', 'hero'].flatMap(k => [[`${k}Icon`, icon], [`${k}Fb`, icon]])),
    },
  });
  Object.assign(e.state.draft, draft);
  const tap = (action, data = {}) => on.click({ target: { closest: () => ({ dataset: { action, ...data } }) }, preventDefault: noop, stopPropagation: noop });
  return { e, window, bar, native, stored, tap, shows: () => { const p = bar.filter(x => x.how === 'pin').at(-1); return p.preferFullLoadout && p.runes.length ? 'emblems' : 'items'; } };
}

const FIVE = ['sora', 'aamon', 'xavier', 'brody', 'estes'], OTHER = ['yu-zhong', 'fanny', 'eudora', 'miya', 'tigreal'];

test('every pin button shows the emblems with the first pin, and only the items once the match is on', () => {
  const header = p => p.window.pinFromOverlayHeader();
  const buttons = { header, 'pin-current-hud': p => p.tap('pin-current-hud'), 'toggle-hud': p => p.tap('toggle-hud'), 'launch-mlbb': p => p.tap('launch-mlbb') };
  for (const [name, press] of Object.entries(buttons)) {
    const p = openPinPage({ draft: { you: 'melissa', enemies: [...FIVE] } });
    p.e.runAnalysis({ scroll: false });
    press(p); assert.equal(p.shows(), 'emblems', name);
    p.window.enterInGameFocusFromOverlay(); // what Android calls when the draft is opened with a build on the bar
    assert.equal(p.native.inGame, true);
    press(p); assert.equal(p.shows(), 'items', name);
    p.window.toggleInGameFocusFromOverlay(); // "Show All"
    press(p); assert.equal(p.shows(), 'emblems', name);
  }
});

test('the first pin of a team shows the emblems even when In-Game mode came on before it', () => {
  const p = openPinPage({ draft: { you: 'melissa', enemies: [...FIVE] } }), pin = () => { p.window.pinFromOverlayHeader(); return p.shows(); };
  p.e.runAnalysis({ scroll: false });
  p.window.pinBaseBuildForLaneFromOverlay('Melissa', 'Gold');
  p.window.enterInGameFocusFromOverlay();
  assert.equal(pin(), 'emblems', 'only the base build was pinned before');
  assert.equal(pin(), 'items');
  p.e.state.draft.enemies = [...FIVE].reverse();
  assert.equal(pin(), 'items', 'the same team in other lanes');
  p.e.state.draft.enemies[0] = 'miya'; p.e.runAnalysis({ scroll: false, quiet: true });
  assert.equal(pin(), 'emblems', 'an enemy changed, so the talents may have');
  assert.equal(pin(), 'items');
  p.e.state.draft.fed = { miya: true }; p.e.runAnalysis({ scroll: false, quiet: true });
  assert.equal(pin(), 'items', 'a fed enemy is news from the match itself');
});

test('the In-Game button means the match has started', () => {
  const p = openPinPage({ draft: { you: 'melissa', enemies: [...FIVE] } });
  p.e.runAnalysis({ scroll: false });
  p.tap('toggle-ingame-focus');
  p.window.pinFromOverlayHeader();
  assert.equal(p.shows(), 'items');
});

test('clearing the enemies leaves In-Game mode, so the next match starts with emblems', () => {
  for (const clear of [p => p.tap('clear-enemies'), p => p.tap('picker-clear-all-enemies'), p => p.tap('reset-draft'), p => p.window.resetDraftFromOverlay()]) {
    const p = openPinPage({ draft: { you: 'melissa', enemies: [...FIVE] } });
    p.e.runAnalysis({ scroll: false });
    p.window.pinFromOverlayHeader(); p.window.enterInGameFocusFromOverlay();
    clear(p);
    assert.equal(p.native.inGame, false);
    assert.equal(p.e.state.draft.setupCollapsed, false);
    Object.assign(p.e.state.draft, { you: 'melissa', enemies: [...OTHER] }); p.e.runAnalysis({ scroll: false });
    p.window.pinFromOverlayHeader();
    assert.equal(p.shows(), 'emblems');
  }
});

test('a page Android had to load again during the match still knows the match is on, and leaves the bar alone', () => {
  const first = openPinPage({ draft: { you: 'melissa', enemies: [...FIVE] }, overlay: false });
  first.tap('pin-current-hud');
  assert.equal(first.shows(), 'emblems');
  const again = changes => openPinPage({ draft: { ...first.stored.draft, ...changes } });
  const p = again();
  p.window.enterInGameFocusFromOverlay();
  assert.equal(p.native.inGame, true);
  assert.equal(p.bar.length, 0);
  p.window.pinFromOverlayHeader();
  assert.equal(p.shows(), 'items');
  // Yesterday's draft, a team never pinned and a draft that is not complete open on the main screen.
  for (const changes of [{ emblemsShownAt: Date.now() - 864e5 }, { enemies: [...OTHER] }, { enemies: [...FIVE.slice(0, 4), null] }]) {
    const other = again(changes);
    other.window.enterInGameFocusFromOverlay();
    assert.equal(other.native.inGame, undefined);
  }
});
