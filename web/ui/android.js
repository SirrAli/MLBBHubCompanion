// ==================== ANDROID & OVERLAY HOOKS ====================
window.onAndroidOverlayStatus = msg => showToast(msg);
window.onOtaSyncComplete = (ok, msg) => { if ($('ota-result-msg')) $('ota-result-msg').textContent = (ok ? '✅ ' : '⚠️ ') + msg; 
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
window.syncUserPrefsFromStorage = reload => { if (reload) { loadStorage(); loadDatabase(); } else syncActiveViewsFromStorage(); };
window.onAppResumeInstantSync = () => { syncActiveViewsFromStorage(); silentDailyOtaCheck(); };
window.openBaseBuildPickerFromOverlay = () => { switchTab('draft'); openPicker({ mode:'base', slot:'base', lane:'All' }); };
window.pinBaseBuildForLaneFromOverlay = (champName, targetLane) => {
  if (!state.db) return;
  const h = state.db.heroes.find(x => x.name.toLowerCase() === String(champName || '').toLowerCase()); if (!h) return;
  const an = computeCounterBuild(h.slug, targetLane, [], {}, false, 'auto', []);
  if (HAS_BRIDGE && window.AndroidBridge.pinToOverlay) window.AndroidBridge.pinToOverlay(buildHudPayload(an, true));
};
// Focus hides the hero picks, so it waits until the draft is complete.
window.enterInGameFocusFromOverlay = () => { if (!state.lastAnalysis || state.draft.enemies.filter(Boolean).length < 5) return; state.inGameFocus = true; document.body.classList.add('ingame-focus'); state.draft.setupCollapsed = true; renderDraftTab(); if (state.lastAnalysis) renderDraftOutput(state.lastAnalysis); try { if (HAS_BRIDGE && window.AndroidBridge.syncDraftInGameState) window.AndroidBridge.syncDraftInGameState(true); } catch (_) {} };
window.toggleInGameFocusFromOverlay = () => { state.inGameFocus = !state.inGameFocus; document.body.classList.toggle('ingame-focus', state.inGameFocus); state.draft.setupCollapsed = state.inGameFocus; renderDraftTab(); if (state.lastAnalysis) renderDraftOutput(state.lastAnalysis); try { if (HAS_BRIDGE && window.AndroidBridge.syncDraftInGameState) window.AndroidBridge.syncDraftInGameState(state.inGameFocus); } catch (_) {} };
window.pinFromOverlayHeader = () => { if (!state.lastAnalysis && (state.draft.you || state.draft.enemies.some(Boolean))) runAnalysis({ scroll:false, quiet:true }); if (state.lastAnalysis && HAS_BRIDGE && window.AndroidBridge.pinToOverlay) window.AndroidBridge.pinToOverlay(buildHudPayload(state.lastAnalysis, false)); else if (HAS_BRIDGE && window.AndroidBridge.returnToOverlayBar) window.AndroidBridge.returnToOverlayBar(); };
window.resetDraftFromOverlay = () => { state.draft.you = null; state.draft.ally = null; state.draft.allySpell = ''; state.draft.enemies = [null,null,null,null,null]; state.draft.fed = {}; state.draft.manualThreats = []; state.draft.excludedCounters = []; state.draft.selectedBuildId = 'auto'; state.draft.activeSpareSwap = null; state.draft.safeLane1v2 = false; state.lastAnalysis = null; state.inGameFocus = false; document.body.classList.remove('ingame-focus'); state.draft.setupCollapsed = false; saveDraftStorage(); renderDraftTab(); };
window.handleAndroidBack = () => {
  for (const id of ['more-sheet','item-modal','editor-modal','picker-modal','guide-modal','sync-modal']) {
    if (!$(id).classList.contains('hidden')) { animateModalClose($(id)); return 'handled'; }
  }
  if (state.tab !== 'builds') { switchTab('builds'); return 'handled'; }
  return 'exit';
};
