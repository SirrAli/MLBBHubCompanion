// ==================== ANDROID & OVERLAY HOOKS ====================
window.onAndroidOverlayStatus = msg => showToast(msg);
// Android's own wording ("Unable to resolve host ...") says nothing about what to do.
const CONNECTION_ERROR = /unable to resolve host|failed to connect|timed? ?out|connection (reset|refused|closed)|software caused connection abort/i;
const readableOtaMessage = msg => CONNECTION_ERROR.test(msg)
  ? "Can't reach the update server on this network. The app still works with the data it has. Try mobile data or another Wi-Fi, then sync again."
  : msg;
window.onOtaSyncComplete = (ok, rawMsg) => { const msg = ok ? rawMsg : readableOtaMessage(rawMsg); if ($('ota-result-msg')) $('ota-result-msg').textContent = (ok ? '✅ ' : '⚠️ ') + msg; 
  const silent = otaCheckSilent; otaCheckSilent = false;
  if (ok || /already up to date/i.test(msg)) { state.prefs.lastSilentOta = Date.now(); savePrefsStorage(); }
  if (ok || !silent) showToast(msg);
  if (ok) loadDatabase();
};
function syncActiveViewsFromStorage() {
  loadStorage();
  if (!state.db) return;
  renderDraftTab();
  refreshAnalysisIfOpen();
  if (state.tab === 'builds') renderBuildsTab();
  else if (state.tab === 'hero-tiers') renderHeroTiersTab();
  else if (state.tab === 'stats') renderStatsTab();
}
// Android calls this without an argument each time the draft window opens.
window.syncUserPrefsFromStorage = reload => {
  if (reload) { loadStorage(); loadDatabase(); return; }
  syncActiveViewsFromStorage();
};
window.onAppResumeInstantSync = () => { syncActiveViewsFromStorage(); silentDailyOtaCheck(); };
window.openBaseBuildPickerFromOverlay = () => { switchTab('draft'); openPicker({ mode:'base', slot:'base', lane:'All' }); };
window.pinBaseBuildForLaneFromOverlay = (champName, targetLane) => {
  if (!state.db) return;
  const h = state.db.heroes.find(x => x.name.toLowerCase() === String(champName || '').toLowerCase()); if (!h) return;
  pinBaseBuild(h.slug, targetLane);
};
// Focus hides the hero picks, so it waits until the draft is complete.
window.enterInGameFocusFromOverlay = () => { if (!state.lastAnalysis || state.draft.enemies.filter(Boolean).length < 5) return; state.inGameFocus = true; document.body.classList.add('ingame-focus'); state.draft.setupCollapsed = true; renderDraftTab(); if (state.lastAnalysis) renderDraftOutput(state.lastAnalysis); try { if (HAS_BRIDGE && window.AndroidBridge.syncDraftInGameState) window.AndroidBridge.syncDraftInGameState(true); } catch (_) {} };
window.toggleInGameFocusFromOverlay = () => { state.inGameFocus = !state.inGameFocus; document.body.classList.toggle('ingame-focus', state.inGameFocus); state.draft.setupCollapsed = state.inGameFocus; renderDraftTab(); if (state.lastAnalysis) renderDraftOutput(state.lastAnalysis); try { if (HAS_BRIDGE && window.AndroidBridge.syncDraftInGameState) window.AndroidBridge.syncDraftInGameState(state.inGameFocus); } catch (_) {} };
window.pinFromOverlayHeader = () => { if (!state.lastAnalysis && (state.draft.you || state.draft.enemies.some(Boolean))) runAnalysis({ scroll:false, quiet:true }); if (state.lastAnalysis && HAS_BRIDGE && window.AndroidBridge.pinToOverlay) pinDraftBuild(state.lastAnalysis); else if (HAS_BRIDGE && window.AndroidBridge.returnToOverlayBar) window.AndroidBridge.returnToOverlayBar(); };
window.resetDraftFromOverlay = () => { state.draft.you = null; state.draft.ally = null; state.draft.allySpell = ''; state.draft.enemies = [null,null,null,null,null]; state.draft.fed = {}; state.draft.manualThreats = []; state.draft.excludedCounters = []; state.draft.selectedBuildId = 'auto'; state.draft.activeSpareSwap = null; state.draft.safeLane1v2 = false; state.lastAnalysis = null; state.inGameFocus = false; document.body.classList.remove('ingame-focus'); state.draft.setupCollapsed = false; saveDraftStorage(); renderDraftTab(); };
window.handleAndroidBack = () => {
  for (const id of ['more-sheet','item-modal','editor-modal','picker-modal','guide-modal','sync-modal']) {
    if ($(id).classList.contains('hidden')) continue;
    if (id === 'picker-modal') closePicker(); else animateModalClose($(id));
    return 'handled';
  }
  if (state.tab !== 'builds') { switchTab('builds'); return 'handled'; }
  return 'exit';
};
