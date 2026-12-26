// ==================== CHAIN PICKER MODAL (5 REAL LANES + ✓ DONE AUTO-COMPUTE + ★ STAR!) ====================
// A floating window in landscape is too low for a title bar and a search box above the heroes.
const isSlimPicker = () => IS_OVERLAY && window.matchMedia('(max-height: 480px)').matches;
// A tap counts only on what the finger went down on. The page can redraw, or the picker can open, between the press
// and the click, and that click would pick whatever appeared under the finger. The second half of a double tap on a
// slot is ignored too: nobody finds a hero this soon after the picker opens.
const PICKER_SETTLE_MS = 250;
let _pickerOpenedAt = 0;
let _pressStartedAt = 0;
let _pressedOn = '';
const actionUnder = (target) => {
  const el = target.closest('[data-action]');
  return el ? JSON.stringify(el.dataset) : '';
};
document.addEventListener('pointerdown', (e) => { _pressStartedAt = Date.now(); _pressedOn = actionUnder(e.target); }, true);
document.addEventListener('click', (e) => {
  const startedAt = _pressStartedAt;
  _pressStartedAt = 0;
  if (!startedAt) return; // a click without a press, as from a screen reader
  const opening = startedAt < _pickerOpenedAt + PICKER_SETTLE_MS && e.target.closest('#picker-modal');
  if (opening || (_pressedOn && _pressedOn !== actionUnder(e.target))) {
    e.preventDefault();
    e.stopPropagation();
  }
}, true);

function openPicker(opts) {
  if ($('picker-modal').matches('.hidden, .modal-backdrop-closing')) _pickerOpenedAt = Date.now();
  const slot = (opts && opts.slot) || 'you';
  let defaultLane = 'All';
  if (!opts || opts.mode === 'draft') {
    if (slot === 'you') defaultLane = state.draft.lane;
    else if (slot === 'ally') defaultLane = state.draft.lane === 'Gold' ? 'Roam' : 'Gold';
    else if (slot.startsWith('e')) defaultLane = LANES[parseInt(slot.slice(1), 10)] || 'All';
  }
  loadPickHistory();
  const sort = ['smart', 'az', 'wr'].includes(state.prefs.pickerSort) ? state.prefs.pickerSort : 'smart';
  state.picker = Object.assign({ mode:'draft', slot, lane:defaultLane, q:'', searchOpen:!isSlimPicker(), sort, simTarget:null }, opts || {});
  if (!opts || !opts.lane) state.picker.lane = defaultLane;
  $('picker-search').value = '';
  renderPickerModal();
  animateModalOpen($('picker-modal'));
  $('picker-grid').scrollTop = 0;
  haptic('light');
}
function closePicker(cb, picked = false) {
  const wasBaseOverlay = (state.picker.mode === 'base' && IS_OVERLAY);
  state.pickerSwapMode = false; state.pickerSwapSourceIdx = null;
  animateModalClose($('picker-modal'), cb);
  try { if (HAS_BRIDGE && window.AndroidBridge.hideKeyboard) window.AndroidBridge.hideKeyboard(); } catch (_) {}
  if (!picked && wasBaseOverlay && HAS_BRIDGE && window.AndroidBridge.returnToOverlayBar) {
    try { window.AndroidBridge.returnToOverlayBar(); } catch (_) {}
  }
}
function nextEmptyEnemySlot(curIdx) {
  for (let step = 1; step <= 5; step++) {
    const nxt = (curIdx + step) % 5;
    if (!state.draft.enemies[nxt]) return nxt;
  }
  return null;
}

function openNextEnemyPicker() {
  const idx = nextEmptyEnemySlot(4);
  if (idx !== null) openPicker({ mode:'draft', slot:'e' + idx });
}

function renderPickerModal() {
  if (!state.db) return;
  const pk = state.picker;
  const isEnemyMode = pk.mode === 'draft' && pk.slot.startsWith('e');
  const isYouMode = pk.mode === 'draft' && pk.slot === 'you';
  const isAllyMode = pk.mode === 'draft' && pk.slot === 'ally';

  const partnerTitle = state.draft.lane === 'Gold' ? ic('handshake') + ' Pick Ally Roam Synergy' : ic('handshake') + ' Pick Ally Gold Synergy';
  $('picker-title').innerHTML = pk.mode === 'base' ? ic('book-open') + ' 1-Tap Base Build → HUD'
    : pk.mode === 'sim' ? `${ic('gamepad-2')} Draft Sim (${pk.simTarget.side.toUpperCase()} #${pk.simTarget.idx+1})`
    : isYouMode ? `${ic('swords')} Pick Your ${state.draft.lane} Hero`
    : isAllyMode ? partnerTitle
    : `${ic('flame')} Pick Enemy ${LANES[parseInt(pk.slot.slice(1), 10)]}`;

  $('picker-modal').classList.toggle('enemy-mode', isEnemyMode);
  $('btn-picker-auto').classList.toggle('hidden', !isYouMode);
  const sortLabel = ({ smart:'⇅ Smart', az:'⇅ A-Z', wr:'⇅ WR' })[pk.sort] || '⇅ Smart';
  document.querySelectorAll('[data-picker-sort]').forEach(b => { b.textContent = sortLabel; });
  $('picker-search-wrap').classList.toggle('hidden', !pk.searchOpen);

  // 5 REAL MLBB LANE CHAIN BAR + INLINE ✕ CLEAR + CLEAR ALL + ⇄ SWAP + PINNED ✓ DONE X/5 (EXACT WRF STYLE!)
  const chainBar = $('picker-enemy-chain');
  if (isEnemyMode) {
    chainBar.classList.remove('hidden');
    const d = state.draft;
    const pickedCnt = d.enemies.filter(Boolean).length;
    if (pickedCnt === 0 && state.pickerSwapMode) { state.pickerSwapMode = false; state.pickerSwapSourceIdx = null; }
    const curIdx = parseInt(pk.slot.slice(1), 10);
    const swapOn = Boolean(state.pickerSwapMode);
    const swapSrc = state.pickerSwapSourceIdx;

    const chipsHtml = LANES.map((ln, idx) => {
      const slug = d.enemies[idx], h = slug ? getHero(slug) : null, act = curIdx === idx;
      const isMirror = ln === d.lane;
      const isSwapSrc = swapOn && swapSrc === idx;
      const isSwapDst = swapOn && swapSrc !== null && swapSrc !== idx;
      const chipCls = isSwapSrc
        ? 'bg-hexGold/25 border-hexGold text-hexGold shadow-goldGlow ring-1 ring-hexGold/70'
        : (isSwapDst
            ? 'bg-hexCyan/15 border-hexCyan border-dashed text-hexCyan'
            : (act
                ? 'active-gold-pulse bg-card'
                : (h
                    ? (isMirror ? 'bg-card border-hexCyan/80' : 'bg-card border-emerald-400/55 hover:border-hexGold')
                    : (isMirror ? 'bg-obsidian border-hexCyan/60' : 'bg-obsidian border-slate-700/80 hover:border-hexGold'))));

      if (h) {
        return `
          <div class="inline-flex items-center h-[40px] rounded-xl border transition shrink-0 overflow-hidden ${chipCls}">
            <button type="button" data-action="picker-select-slot" data-slot="e${idx}" data-chain-idx="${idx}" title="${esc(ln)}: ${esc(h.name)} (Drag or ⇄ to swap)" class="picker-chain-drag inline-flex items-center gap-1.5 pl-2 pr-1.5 h-full">
              ${renderLaneGraphic(ln, 'w-4 h-4')}
              ${imgTag(heroIcon(h), heroFb(h), 'w-7 h-7 rounded-lg object-cover border ' + (act || isSwapSrc ? 'border-hexGold' : 'border-slate-600') + ' shrink-0 bg-obsidian', h.name)}
              <div class="text-left min-w-0 max-w-[54px] hidden sm:block">
                <div class="text-[9.5px] font-black uppercase ${act ? 'text-hexGold' : (isMirror ? 'text-hexCyan' : 'text-slate-400')}">${LANE_SHORT[idx]}</div>
                <div class="text-[10.5px] font-extrabold text-champagne truncate">${esc(h.name)}</div>
              </div>
            </button>
            ${swapOn ? '' : `<button type="button" data-action="picker-clear-enemy-slot" data-idx="${idx}" title="Remove ${esc(h.name)}" aria-label="Remove ${esc(h.name)}" class="px-2 h-full text-[12px] font-black text-rose-300 hover:text-white hover:bg-rose-500/45 border-l border-slate-700/75 transition flex items-center justify-center leading-none">✕</button>`}
          </div>`;
      }
      return `
        <button type="button" data-action="picker-select-slot" data-slot="e${idx}" data-chain-idx="${idx}" title="Pick Enemy ${esc(ln)}" class="picker-chain-drag shrink-0 h-[40px] px-2 rounded-xl border ${chipCls} flex items-center gap-1.5 transition">
          ${renderLaneGraphic(ln, 'w-4 h-4')}
          <div class="text-left min-w-0">
            <div class="text-[10px] font-black uppercase ${act ? 'text-hexGold' : (isMirror ? 'text-hexCyan' : 'text-slate-400')}">${LANE_SHORT[idx]}</div>
            <div class="text-[10px] font-bold text-slate-400">Pick</div>
          </div>
        </button>`;
    }).join('');

    const clearAllBtn = pickedCnt > 0
      ? `<button type="button" data-action="picker-clear-all-enemies" title="Clear all picked enemies" class="h-[40px] px-2 rounded-xl border border-rose-500/50 bg-rose-500/10 text-rose-300 hover:bg-rose-500/30 hover:text-white text-[11px] font-black transition shrink-0 whitespace-nowrap">Clear ✕</button>`
      : '';
    const swapBtn = pickedCnt > 0
      ? `<button type="button" data-action="toggle-picker-swap" title="${swapOn ? 'Cancel lane swap' : 'Swap enemy lanes'}" class="h-[40px] px-2 rounded-xl border text-[12px] font-black transition shrink-0 whitespace-nowrap ${swapOn ? 'bg-hexGold text-obsidian border-hexGold shadow-goldGlow' : 'bg-obsidian border-hexGold/55 text-hexGold hover:bg-hexGold/15'}">${swapOn ? '⇄ ✕' : '⇄'}</button>`
      : '';

    chainBar.innerHTML = `
      <button type="button" data-action="close-picker" title="Back to the draft" aria-label="Back to the draft" class="picker-slim-only shrink-0 h-[40px] w-[34px] rounded-xl border border-slate-700 bg-obsidian text-slate-300 text-[14px] font-black">←</button>
      <div class="flex items-center gap-1.5 flex-1 min-w-0 overflow-x-auto no-scrollbar py-0.5 px-0.5">${chipsHtml}</div>
      ${clearAllBtn}
      ${swapBtn}
      <button type="button" data-action="picker-done" title="Auto-Compute Counter Hero &amp; Build now!" class="shrink-0 h-[40px] px-2.5 sm:px-3 rounded-xl bg-gradient-to-r from-emerald-400 to-hexCyan text-obsidian font-black text-[12px] hover:brightness-110 transition shadow-cyanGlow whitespace-nowrap">
        ✓ Done ${pickedCnt}/5
      </button>
    `;
    if (!swapOn) wireEnemyDragDrop('#picker-enemy-chain .picker-chain-drag', 'chainIdx', () => { renderPickerModal(); renderDraftTab(); refreshAnalysisIfOpen(); });
    const actBtn = chainBar.querySelector('.active-gold-pulse');
    if (actBtn) actBtn.scrollIntoView({ behavior:'smooth', inline:'center', block:'nearest' });
  } else {
    chainBar.classList.add('hidden');
  }

  // Role / Lane / ★ Favorites Filter Pills
  $('picker-role-filters').innerHTML = ['All', '★ Favorites', ...LANES].map(l => `
    <button type="button" data-action="picker-set-lane" data-lane="${l}" title="${l}" aria-pressed="${pk.lane === l}" class="px-2.5 py-1 rounded-xl border text-[11.5px] font-black whitespace-nowrap shrink-0 flex items-center gap-1 ${pk.lane === l ? 'active-gold-pulse bg-hexGold/20 text-hexGold' : 'bg-obsidian border-slate-800 text-slate-400'}">${l === '★ Favorites' ? `★<span class="picker-lane-name">Favorites</span>(${state.favorites.length})` : `${laneMedallion(l, pk.lane === l, 'w-4 h-4')}<span class="picker-lane-name">${l}</span>`}</button>
  `).join('');

  const d = state.draft;
  let list = state.db.heroes.filter(h => {
    if (pk.q) return h.name.toLowerCase().includes(pk.q) || h.slug.includes(pk.q);
    if (pk.lane === '★ Favorites') return isFav(h.slug);
    if (pk.lane !== 'All' && !getHeroLanes(h).includes(pk.lane)) return false;
    return true;
  }).map(h => getPickerSmartScore(h, d.lane, d.enemies, d.fed, d.ally, d.safeLane1v2, d.useGloryMeta));

  const bucket = isEnemyMode ? 'enemy' : isAllyMode ? 'ally' : pk.mode === 'sim' ? 'sim' : 'my';
  const orderLane = getOrderLane(pk.lane, isEnemyMode ? LANES[parseInt(pk.slot.slice(1), 10)] : '');
  const now = Date.now();
  // Your own heroes you have not picked before stay in order of how well they do against this team.
  if (pk.sort === 'smart') list.forEach(x => {
    x.order = getPickHistoryPoints(bucket, x.hero.slug, orderLane, now) + (isYouMode ? x.score : getPopularityPoints(x.hero, d.useGloryMeta));
  });

  // ★ Favorites come first, except when picking enemies.
  list.sort((a, b) => {
    if (pk.q) {
      const an = a.hero.name.toLowerCase(), bn = b.hero.name.toLowerCase();
      const ae = an === pk.q ? 0 : (an.startsWith(pk.q) ? 1 : 2);
      const be = bn === pk.q ? 0 : (bn.startsWith(pk.q) ? 1 : 2);
      if (ae !== be) return ae - be;
    }
    if (!isEnemyMode) {
      const fa = isFav(a.hero.slug) ? 0 : 1, fb = isFav(b.hero.slug) ? 0 : 1;
      if (fa !== fb) return fa - fb;
    }
    if (pk.sort === 'smart' && a.order !== b.order) return b.order - a.order;
    if (pk.sort === 'wr' && a.wr !== b.wr) return b.wr - a.wr;
    return a.hero.name.localeCompare(b.hero.name);
  });

  const pickedLaneMap = new Map();
  d.enemies.forEach((s, i) => { if (s) pickedLaneMap.set(s, LANE_SHORT[i]); });

  $('picker-grid').innerHTML = list.map(x => {
    const h = x.hero, fav = isFav(h.slug);
    const pickedTag = isEnemyMode ? pickedLaneMap.get(h.slug) : null;
    const recent = pk.sort === 'smart' && !pk.q && wasPickedBefore(bucket, h.slug, orderLane);
    const badge = pickedTag
      ? `<span class="absolute top-0.5 left-0.5 px-1 rounded bg-rose-500 text-white text-[9.5px] font-black">${pickedTag}</span>`
      : (isYouMode && x.netAdv !== 0)
        ? `<span class="absolute top-0.5 left-0.5 px-1 rounded text-[9.5px] font-black ${x.netAdv > 0 ? 'bg-emerald-500 text-obsidian' : 'bg-rose-500 text-white'}">${x.netAdv > 0 ? '+' : ''}${x.netAdv.toFixed(1)}</span>`
        : recent
          ? `<span title="Picked before" class="absolute top-0.5 left-0.5 px-1 rounded bg-obsidian/85 border border-hexCyan/70 text-hexCyan text-[9.5px] font-black">↻</span>`
          : '';
    return `
      <div class="relative rounded-xl bg-obsidian/90 border ${fav ? 'border-hexGold shadow-goldGlow' : pickedTag ? 'border-rose-500/70' : recent ? 'border-hexCyan/75' : 'border-slate-800'} hover:border-hexGold p-1.5 flex flex-col items-center gap-1 transition cursor-pointer" data-action="picker-choose-hero" data-slug="${h.slug}">
        ${badge}
        ${isEnemyMode ? '' : `<button type="button" data-action="toggle-fav" data-slug="${h.slug}" title="Favorite ★" class="absolute top-0.5 right-0.5 w-5 h-5 rounded-md border flex items-center justify-center text-[11px] font-black z-10 ${fav ? 'bg-hexGold/30 border-hexGold text-hexGold' : 'bg-card/85 border-slate-700 text-slate-400'}">${fav ? '★' : '☆'}</button>`}
        ${imgTag(heroIcon(h), heroFb(h), 'w-12 h-12 rounded-xl object-cover bg-cardLight', h.name)}
        <span class="text-[11px] font-extrabold text-champagne truncate w-full text-center">${esc(h.name)}</span>
      </div>
    `;
  }).join('') || `<div class="col-span-full text-center py-8 text-xs text-slate-400">${pk.lane === '★ Favorites' ? 'No ★ Favorites yet — tap ☆ on any hero to pin them to the top!' : 'No heroes match.'}</div>`;
}
