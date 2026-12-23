// ==================== PERSISTENCE ====================
function loadStorage() {
  try {
    const d = JSON.parse(localStorage.getItem(STORE_DRAFT_KEY) || localStorage.getItem('mlbbhub_draft_v2') || '{}');
    if (d && typeof d === 'object') {
      Object.assign(state.draft, d);
      if (!Array.isArray(state.draft.enemies) || state.draft.enemies.length !== 5) state.draft.enemies = [null,null,null,null,null];
      if (!Array.isArray(state.draft.manualThreats)) state.draft.manualThreats = [];
      if (!Array.isArray(state.draft.excludedCounters)) state.draft.excludedCounters = [];
      state.draft.fed = state.draft.fed || {};
    }
  } catch (_) {}
  try { const c = JSON.parse(localStorage.getItem(STORE_CUSTOM_KEY) || localStorage.getItem('mlbbhub_custom_v2') || '{}'); if (c && typeof c === 'object') state.customBuilds = c; } catch (_) {}
  try { const fv = JSON.parse(localStorage.getItem(STORE_FAVS_KEY) || localStorage.getItem('mlbbhub_favs_v2') || '[]'); if (Array.isArray(fv)) state.favorites = fv; } catch (_) {}
  try { const rc = JSON.parse(localStorage.getItem(STORE_RECENT_KEY) || '[]'); if (Array.isArray(rc)) state.recentPicks = rc; } catch (_) {}
  try { const p = JSON.parse(localStorage.getItem(STORE_PREFS_KEY) || '{}'); if (p && typeof p === 'object') Object.assign(state.prefs, p); } catch (_) {}
}
const saveDraftStorage = () => { try { localStorage.setItem(STORE_DRAFT_KEY, JSON.stringify(state.draft)); } catch (_) {} };
const saveCustomStorage = () => { try { localStorage.setItem(STORE_CUSTOM_KEY, JSON.stringify(state.customBuilds)); } catch (_) {} };
const savePrefsStorage = () => { try { localStorage.setItem(STORE_PREFS_KEY, JSON.stringify(state.prefs)); } catch (_) {} };

let otaCheckSilent = false;
function silentDailyOtaCheck() {
  if (IS_OVERLAY || !HAS_BRIDGE || !window.AndroidBridge.syncOtaDatabase) return;
  const now = Date.now();
  if (now - (state.prefs.lastSilentOta || 0) < 12 * 3600 * 1000) return;
  // A failed download (no signal, for example) is tried again after 30 minutes instead of being skipped for the day.
  if (now - (state.prefs.lastOtaTry || 0) < 30 * 60 * 1000) return;
  state.prefs.lastOtaTry = now;
  savePrefsStorage();
  otaCheckSilent = true;
  try { window.AndroidBridge.syncOtaDatabase(state.prefs.otaUrl || DEFAULT_OTA_URL); } catch (_) { otaCheckSilent = false; }
}
