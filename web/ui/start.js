async function loadDatabase() {
  try {
    const r = await fetch('master_mlbb.json?t=' + Date.now());
    const data = await r.json();
    state.db = data;
    state.heroMap.clear(); state.itemMap.clear();
    state.itemUsageMap.clear(); state.emblemUsageMap.clear(); state.talentUsageMap.clear(); state.spellUsageMap.clear();
    (data.items || []).forEach(it => state.itemMap.set(it.slug, it));
    const pushUse = (map, key, slug) => { if (!key) return; if (!map.has(key)) map.set(key, []); const a = map.get(key); if (!a.includes(slug)) a.push(slug); };
    (data.heroes || []).forEach(h => {
      if (h) {
        if (h.slug === 'aulus') {
          h.lane = (h.lane || []).filter(l => l !== 'Gold');
          h.flexLanes = (h.flexLanes || []).filter(l => l !== 'Gold');
          if (!h.lane.length) h.lane = ['Jungle', 'EXP'];
        }
        if (!(h.role || []).includes('Marksman') && !GOLD_NON_MM_ALLOW.has(h.slug)) {
          h.flexLanes = (h.flexLanes || []).filter(l => l !== 'Gold');
        }
      }
      state.heroMap.set(h.slug, h);
      (h.builds || []).forEach(b => {
        (b.items || []).forEach(it => pushUse(state.itemUsageMap, typeof it === 'string' ? it : it.slug, h.slug));
        if (b.emblem?.slug) { pushUse(state.emblemUsageMap, b.emblem.slug, h.slug); (b.emblem.talents || []).forEach(t => pushUse(state.talentUsageMap, t.slug, h.slug)); }
        if (b.spell?.slug) pushUse(state.spellUsageMap, b.spell.slug, h.slug);
      });
    });

    const patch = (data.meta && data.meta.patch) || data.patch || '2.2.38';
    $('header-meta-sub').textContent = `${data.heroCount || data.heroes.length} Heroes • ${data.itemCount || data.items.length} Items • Patch ${patch} Ultimate`;
    if ($('splash-sub')) $('splash-sub').textContent = `ULTIMATE COMPANION • PATCH ${patch}`;
    if (HAS_BRIDGE && !IS_OVERLAY) $('btn-play-mlbb')?.classList.remove('hidden');

    if (IS_OVERLAY) {
      document.body.classList.add('overlay-compact');
      switchTab('draft');
      if (HAS_BRIDGE && window.AndroidBridge.onOverlayWebReady) window.AndroidBridge.onOverlayWebReady();
      refreshAnalysisIfOpen(); // new data can change a build that is already shown
    } else {
      switchTab(state.tab);
      window.appStarted = true;
      refreshAnalysisIfOpen();
      silentDailyOtaCheck();
    }
  } catch (err) {
    showToast('Failed to load master_mlbb.json: ' + err.message);
  }
}

// The bottom bar steps aside while the keyboard is open.
let fullH = window.innerHeight, fullW = window.innerWidth;
window.addEventListener('resize', () => {
  if (window.innerWidth !== fullW) { fullW = window.innerWidth; fullH = window.innerHeight; }
  fullH = Math.max(fullH, window.innerHeight);
  document.body.classList.toggle('keyboard-open', window.innerHeight < fullH * 0.75);
}, { passive: true });

loadStorage();
bindDraftQuickNavStepper();
loadDatabase();
