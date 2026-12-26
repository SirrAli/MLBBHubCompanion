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
