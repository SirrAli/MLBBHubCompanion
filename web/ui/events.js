// ==================== GLOBAL EVENT DELEGATION ====================
document.addEventListener('click', ev => {
  if (Date.now() < _suppressDragClickUntil) { ev.preventDefault(); ev.stopPropagation(); return; }
  const el = ev.target.closest('[data-action]');
  if (!el) return;
  const act = el.dataset.action;

  if (act === 'switch-tab') { haptic('light'); switchTab(el.dataset.tab); return; }
  if (act === 'open-more') { haptic('light'); animateModalOpen($('more-sheet')); return; }
  if (act === 'close-more') { animateModalClose($('more-sheet')); return; }
  if (act === 'toggle-fav') {
    ev.stopPropagation();
    toggleFav(el.dataset.slug);
    if (state.guide.slug === el.dataset.slug) renderHeroGuide();
    if (!$('picker-modal').classList.contains('hidden')) renderPickerModal();
    if (state.tab === 'builds') renderBuildsTab();
    if (state.tab === 'draft') { renderDraftTab(); refreshAnalysisIfOpen(); }
    return;
  }
  if (act === 'clear-builds-search') { $('builds-search').value = ''; state.buildsFilter.q = ''; renderBuildsTab(); return; }
  if (act === 'toggle-builds-favs') { haptic('light'); state.buildsFilter.favsOnly = !state.buildsFilter.favsOnly; renderBuildsTab(); return; }
  if (act === 'toggle-builds-glory') { haptic('light'); state.buildsFilter.glory = !state.buildsFilter.glory; renderBuildsTab(); return; }
  if (act === 'cycle-builds-sort') { haptic('light'); const seq = ['tier','wr','ban','name']; state.buildsFilter.sort = seq[(seq.indexOf(state.buildsFilter.sort)+1)%seq.length]; renderBuildsTab(); return; }
  if (act === 'set-builds-lane') { haptic('light'); state.buildsFilter.lane = el.dataset.lane; renderBuildsTab(); return; }

  if (act === 'open-guide') { ev.stopPropagation(); openHeroGuide(el.dataset.slug); return; }
  if (act === 'open-external-hero') { const u = `https://mlbbhub.com/heroes/${el.dataset.slug}`; if (HAS_BRIDGE && window.AndroidBridge.openExternalUrl) window.AndroidBridge.openExternalUrl(u); else window.open(u, '_blank'); return; }
  if (act === 'jump-from-item') { animateModalClose($('item-modal'), () => openHeroGuide(el.dataset.slug)); return; }
  if (act === 'close-guide') { closeHeroGuide(); return; }
  if (act === 'switch-guide-tab') { haptic('light'); state.guide.tab = el.dataset.gtab; renderHeroGuide(true); $('guide-modal-body').scrollTop = 0; $('guide-tabs-bar').querySelector('.active')?.scrollIntoView({ inline: 'center', block: 'nearest' }); return; }
  if (act === 'set-guide-build-idx') { haptic('light'); state.guide.buildIdx = parseInt(el.dataset.idx, 10); renderHeroGuide(); return; }
  if (act === 'toggle-guide-compare') { haptic('light'); state.guide.showCompare = !state.guide.showCompare; renderHeroGuide(); return; }

  if (act === 'quick-draft-hero') { ev.stopPropagation(); const h = getHero(el.dataset.slug); if (!h) return; const nxtLane = getHeroLanes(h)[0] || state.draft.lane; state.draft.you = h.slug; state.draft.lane = nxtLane; state.draft.selectedBuildId = 'auto'; state.draft.activeSpareSwap = null; state.draft.excludedCounters = []; if (nxtLane !== 'Gold') state.draft.safeLane1v2 = false; if (nxtLane !== 'Gold' && nxtLane !== 'Roam') { state.draft.ally = null; state.draft.allySpell = ''; } else if (state.draft.ally === h.slug) { state.draft.ally = null; state.draft.allySpell = ''; } recordChampPick('my', h.slug); saveDraftStorage(); closeHeroGuide(); switchTab('draft'); runAnalysis({ scroll: true }); haptic('medium'); return; }
  if (act === 'pin-guide-base-hud') { ev.stopPropagation(); const h = getHero(el.dataset.slug); if (!h) return; const viewed = el.dataset.viewed && state.guide.tab === 'builds' ? h.builds?.[state.guide.buildIdx]?.id : ''; if (!pinBaseBuild(h.slug, viewed)) showToast(`Pinned ${h.name} to Floating HUD`); haptic('heavy'); return; }

  // Draft Setup & Enemy Actions
  if (act === 'set-draft-lane') {
    haptic('light');
    const prevLane = state.draft.lane;
    state.draft.lane = el.dataset.lane;
    if (prevLane !== state.draft.lane) {
      state.draft.selectedBuildId = 'auto';
      state.draft.excludedCounters = [];
      state.draft.activeSpareSwap = null;
      if (state.draft.lane !== 'Gold') state.draft.safeLane1v2 = false;
      if (state.draft.lane !== 'Gold' && state.draft.lane !== 'Roam') { state.draft.ally = null; state.draft.allySpell = ''; }
      else if ((prevLane === 'Gold' && state.draft.lane === 'Roam') || (prevLane === 'Roam' && state.draft.lane === 'Gold')) { state.draft.ally = null; state.draft.allySpell = ''; }
    }
    saveDraftStorage(); renderDraftTab(); refreshAnalysisIfOpen(); return;
  }
  if (act === 'toggle-pool-only') { haptic('light'); state.draft.poolOnly = !state.draft.poolOnly; saveDraftStorage(); renderDraftTab(); refreshAnalysisIfOpen(); return; }
  if (act === 'toggle-safe1v2') { haptic('light'); state.draft.safeLane1v2 = !state.draft.safeLane1v2; saveDraftStorage(); renderDraftTab(); refreshAnalysisIfOpen(); return; }
  if (act === 'toggle-draft-glory') { haptic('light'); state.draft.useGloryMeta = !state.draft.useGloryMeta; saveDraftStorage(); renderDraftTab(); refreshAnalysisIfOpen(); return; }
  if (act === 'toggle-setup-collapse') { state.draft.setupCollapsed = !state.draft.setupCollapsed; saveDraftStorage(); renderDraftTab(); return; }
  if (act === 'toggle-threats') { state.draft.threatsOpen = !state.draft.threatsOpen; renderDraftTab(); return; }
  if (act === 'toggle-draft-compare') { state.draft.compareOpen = !state.draft.compareOpen; if (state.lastAnalysis) renderDraftOutput(state.lastAnalysis); return; }
  if (act === 'toggle-manual-threat') { haptic('light'); const k = el.dataset.tkey, i = state.draft.manualThreats.indexOf(k); if (i >= 0) state.draft.manualThreats.splice(i,1); else state.draft.manualThreats.push(k); saveDraftStorage(); renderDraftTab(); refreshAnalysisIfOpen(); return; }
  if (act === 'set-build-path') { haptic('light'); state.draft.selectedBuildId = el.dataset.path; state.draft.activeSpareSwap = null; saveDraftStorage(); refreshAnalysisIfOpen(); return; }
  if (act === 'pick-counter-rec') { haptic('medium'); state.draft.you = el.dataset.slug; state.draft.selectedBuildId = 'auto'; state.draft.activeSpareSwap = null; if (state.draft.ally === el.dataset.slug) { state.draft.ally = null; state.draft.allySpell = ''; } recordChampPick('my', el.dataset.slug); saveDraftStorage(); runAnalysis({ scroll: false }); return; }
  if (act === 'pick-ally-rec') { haptic('light'); state.draft.ally = el.dataset.slug; state.draft.allySpell = ''; recordChampPick('ally', el.dataset.slug); saveDraftStorage(); renderDraftTab(); refreshAnalysisIfOpen(); return; }
  if (act === 'set-ally-spell') { haptic('light'); state.draft.allySpell = state.draft.allySpell === el.dataset.name ? '' : el.dataset.name; saveDraftStorage(); renderDraftTab(); refreshAnalysisIfOpen(); return; }
  if (act === 'run-analysis') { haptic('heavy'); runAnalysis({ scroll: true }); return; }

  if (act === 'toggle-ingame-focus') {
    haptic('light');
    state.inGameFocus = !state.inGameFocus;
    document.body.classList.toggle('ingame-focus', state.inGameFocus);
    if (state.inGameFocus) { state.draft.setupCollapsed = true; state.draft.threatsOpen = false; }
    else { state.draft.setupCollapsed = false; }
    renderDraftTab();
    if (state.lastAnalysis) renderDraftOutput(state.lastAnalysis);
    try { if (HAS_BRIDGE && window.AndroidBridge.syncDraftInGameState) window.AndroidBridge.syncDraftInGameState(state.inGameFocus); } catch (_) {}
    return;
  }

  if (act === 'toggle-swap-enemies') {
    if (!state.draft.enemies.some(Boolean)) { showToast('Add at least 1 enemy before swapping lanes.'); return; }
    haptic('light');
    state.swapEnemyMode = !state.swapEnemyMode;
    state.swapEnemySourceIdx = null;
    renderDraftTab(); return;
  }
  if (act === 'cancel-swap-enemies') { state.swapEnemyMode = false; state.swapEnemySourceIdx = null; renderDraftTab(); return; }
  if (act === 'swap-enemy-slot') {
    const idx = parseInt(el.dataset.enemyIdx, 10);
    if (state.swapEnemySourceIdx === null) {
      if (!state.draft.enemies[idx]) return;
      state.swapEnemySourceIdx = idx; haptic('light'); renderDraftTab(); return;
    }
    if (state.swapEnemySourceIdx === idx) { state.swapEnemySourceIdx = null; renderDraftTab(); return; }
    const tmp = state.draft.enemies[state.swapEnemySourceIdx];
    state.draft.enemies[state.swapEnemySourceIdx] = state.draft.enemies[idx];
    state.draft.enemies[idx] = tmp;
    state.swapEnemyMode = false; state.swapEnemySourceIdx = null;
    saveDraftStorage(); haptic('medium'); renderDraftTab(); refreshAnalysisIfOpen();
    return;
  }
  if (act === 'clear-enemies') {
    haptic('medium');
    state.draft.enemies = [null,null,null,null,null]; state.draft.fed = {}; state.draft.manualThreats = []; state.draft.excludedCounters = [];
    state.swapEnemyMode = false; state.swapEnemySourceIdx = null;
    saveDraftStorage(); renderDraftTab(); refreshAnalysisIfOpen();
    return;
  }

  if (act === 'clear-draft-slot') {
    ev.stopPropagation();
    const sid = el.dataset.slot;
    if (sid === 'you') { state.draft.you = null; state.draft.selectedBuildId = 'auto'; }
    else if (sid === 'ally') { state.draft.ally = null; state.draft.allySpell = ''; }
    else if (sid.startsWith('e')) { const i = parseInt(sid.slice(1),10); if (state.draft.enemies[i]) delete state.draft.fed[state.draft.enemies[i]]; state.draft.enemies[i] = null; }
    saveDraftStorage(); renderDraftTab(); refreshAnalysisIfOpen(); return;
  }
  if (act === 'toggle-enemy-fed') { ev.stopPropagation(); haptic('medium'); const s = el.dataset.slug; state.draft.fed[s] = !state.draft.fed[s]; if (state.draft.fed[s]) state.lastFedFlashSlug = s; saveDraftStorage(); renderDraftTab(); refreshAnalysisIfOpen(); return; }
  if (act === 'reset-draft') {
    haptic('medium');
    state.draft.you = null; state.draft.ally = null; state.draft.allySpell = '';
    state.draft.enemies = [null,null,null,null,null]; state.draft.fed = {}; state.draft.manualThreats = []; state.draft.excludedCounters = [];
    state.draft.selectedBuildId = 'auto'; state.draft.activeSpareSwap = null; state.lastAnalysis = null;
    state.swapEnemyMode = false; state.swapEnemySourceIdx = null;
    saveDraftStorage(); renderDraftTab();
    if (HAS_BRIDGE && window.AndroidBridge.clearOverlayHud) window.AndroidBridge.clearOverlayHud();
    return;
  }

  if (act === 'copy-current-build') {
    const r = state.lastAnalysis; if (!r) return;
    const txt = `⚔️ MLBBHub Build — ${r.hero.name} (${r.lane}) [${r.pathName}]\nItems: ${r.items.map(s => getItem(s)?.name || s).join(' → ')}\nEmblem: ${r.emblem?.name || '-'} (${(r.emblem?.talents || []).map(t => t.name).join(' / ')})\nSpell: ${r.spell?.name || 'Flicker'}${r.blessing ? ' + ' + r.blessing.name : ''}\nTotal: ${r.totalCost.toLocaleString()}g`;
    copyTextToClipboard(txt, `Copied ${r.hero.name} build!`); haptic('light'); return;
  }

  // Picker Actions (INCLUDING ✓ DONE AUTO-COMPUTE!)
  if (act === 'open-picker') { openPicker({ mode:'draft', slot:el.dataset.slot }); return; }
  if (act === 'add-next-enemy') { haptic('light'); openNextEnemyPicker(); return; }
  if (act === 'open-sim-picker') { openPicker({ mode:'sim', simTarget:{ side:el.dataset.side, kind:el.dataset.kind, idx:parseInt(el.dataset.idx,10) } }); return; }
  if (act === 'close-picker') { closePicker(); return; }
  if (act === 'picker-done') {
    ev.stopPropagation();
    haptic('heavy');
    const pickedCnt = state.draft.enemies.filter(Boolean).length;
    closePicker(() => {
      if (pickedCnt > 0 || state.draft.you) runAnalysis({ scroll: true });
    });
    return;
  }
  if (act === 'select-auto-champ') {
    haptic('medium');
    state.draft.you = null; state.draft.selectedBuildId = 'auto';
    saveDraftStorage();
    closePicker(() => { renderDraftTab(); refreshAnalysisIfOpen(); });
    return;
  }
  if (act === 'cycle-picker-sort') { haptic('light'); const seq = ['smart','az','wr']; state.picker.sort = seq[(seq.indexOf(state.picker.sort)+1)%seq.length]; state.prefs.pickerSort = state.picker.sort; savePrefsStorage(); renderPickerModal(); $('picker-grid').scrollTop = 0; return; }
  if (act === 'toggle-picker-search') {
    state.picker.searchOpen = !state.picker.searchOpen;
    if (!state.picker.searchOpen) { $('picker-search').value = ''; state.picker.q = ''; }
    renderPickerModal();
    if (state.picker.searchOpen) $('picker-search').focus();
    return;
  }
  if (act === 'clear-picker-search') { $('picker-search').value = ''; state.picker.q = ''; renderPickerModal(); return; }
  if (act === 'picker-clear-enemy-slot') {
    ev.stopPropagation();
    haptic('medium');
    const idx = parseInt(el.dataset.idx, 10);
    if (!isNaN(idx) && idx >= 0 && idx < 5) {
      const prev = state.draft.enemies[idx];
      if (prev) delete state.draft.fed[prev];
      state.draft.enemies[idx] = null;
      state.pickerSwapMode = false;
      state.pickerSwapSourceIdx = null;
      state.picker.slot = 'e' + idx;
      state.picker.lane = LANES[idx] || 'All';
      state.picker.q = '';
      $('picker-search').value = '';
      saveDraftStorage();
      renderPickerModal();
      renderDraftTab();
      refreshAnalysisIfOpen();
    }
    return;
  }
  if (act === 'picker-clear-all-enemies') {
    ev.stopPropagation();
    haptic('medium');
    state.draft.enemies = [null, null, null, null, null];
    state.draft.fed = {};
    state.draft.manualThreats = [];
    state.draft.excludedCounters = [];
    state.pickerSwapMode = false;
    state.pickerSwapSourceIdx = null;
    state.picker.slot = 'e0';
    state.picker.lane = LANES[0];
    state.picker.q = '';
    $('picker-search').value = '';
    saveDraftStorage();
    renderPickerModal();
    renderDraftTab();
    refreshAnalysisIfOpen();
    showToast('Cleared all enemy slots');
    return;
  }
  if (act === 'toggle-picker-swap') {
    ev.stopPropagation();
    haptic('light');
    state.pickerSwapMode = !state.pickerSwapMode;
    state.pickerSwapSourceIdx = null;
    renderPickerModal();
    return;
  }
  if (act === 'picker-select-slot') {
    haptic('light');
    const targetSlot = el.dataset.slot;
    if (state.pickerSwapMode && targetSlot.startsWith('e')) {
      const idx = parseInt(targetSlot.slice(1), 10);
      if (state.pickerSwapSourceIdx === null) {
        if (!state.draft.enemies[idx]) return;
        state.pickerSwapSourceIdx = idx;
        renderPickerModal();
        return;
      }
      if (state.pickerSwapSourceIdx === idx) {
        state.pickerSwapSourceIdx = null;
        renderPickerModal();
        return;
      }
      const tmp = state.draft.enemies[state.pickerSwapSourceIdx];
      state.draft.enemies[state.pickerSwapSourceIdx] = state.draft.enemies[idx];
      state.draft.enemies[idx] = tmp;
      state.pickerSwapMode = false;
      state.pickerSwapSourceIdx = null;
      saveDraftStorage();
      haptic('medium');
      renderPickerModal();
      renderDraftTab();
      refreshAnalysisIfOpen();
      return;
    }
    state.picker.slot = targetSlot;
    if (targetSlot.startsWith('e')) state.picker.lane = LANES[parseInt(targetSlot.slice(1), 10)] || 'All';
    renderPickerModal(); return;
  }
  if (act === 'picker-set-lane') { haptic('light'); state.picker.lane = el.dataset.lane; renderPickerModal(); return; }
  if (act === 'picker-choose-hero') {
    const slug = el.dataset.slug; haptic('medium');
    if (state.picker.mode === 'base') { recordChampPick('my', slug); closePicker(null, true); pinBaseBuild(slug, state.picker.lane); return; }
    if (state.picker.mode === 'sim') { const t = state.picker.simTarget; state.sim[t.side + t.kind][t.idx] = slug; recordChampPick('sim', slug); closePicker(); renderDraftSimTab(); return; }
    const sid = state.picker.slot;
    if (sid === 'you') {
      state.draft.you = slug; state.draft.selectedBuildId = 'auto'; state.draft.activeSpareSwap = null;
      if (state.draft.ally === slug) { state.draft.ally = null; state.draft.allySpell = ''; }
      recordChampPick('my', slug);
      saveDraftStorage();
      closePicker(() => { renderDraftTab(); refreshAnalysisIfOpen(); }, true);
      return;
    }
    if (sid === 'ally') {
      state.draft.ally = slug; state.draft.allySpell = '';
      recordChampPick('ally', slug);
      if (state.draft.you === slug) { state.draft.you = null; state.draft.activeSpareSwap = null; }
      saveDraftStorage();
      closePicker(() => { renderDraftTab(); refreshAnalysisIfOpen(); }, true);
      return;
    }
    if (sid.startsWith('e')) {
      const curIdx = parseInt(sid.slice(1), 10);
      // Prevent duplicate enemy across lanes by moving if already placed
      const prevIdx = state.draft.enemies.indexOf(slug);
      if (prevIdx !== -1 && prevIdx !== curIdx) state.draft.enemies[prevIdx] = null;
      const replaced = state.draft.enemies[curIdx];
      if (replaced && replaced !== slug) delete state.draft.fed[replaced];
      state.draft.enemies[curIdx] = slug;
      recordChampPick('enemy', slug, LANES[curIdx]);
      saveDraftStorage();
      const nxt = nextEmptyEnemySlot(curIdx);
      if (nxt !== null) {
        state.picker.slot = 'e' + nxt;
        state.picker.lane = LANES[nxt];
        state.picker.q = ''; $('picker-search').value = '';
        renderPickerModal();
        $('picker-grid').scrollTop = 0;
        renderDraftTab();
        // The picker can also be left with the arrow or the back button, so a shown result must not wait for Done.
        refreshAnalysisIfOpen();
      } else {
        // All 5 enemies filled -> auto-close & auto-compute immediately (WRF style)!
        closePicker(() => runAnalysis({ scroll: true }));
      }
    }
    return;
  }

  // Custom Loadout Editor Actions
  if (act === 'open-editor') { openEditor(el.dataset.slug); return; }
  if (act === 'close-editor') { closeEditor(); return; }
  if (act === 'editor-switch-slot') { haptic('light'); loadEditorSlot(state.editor.heroSlug, parseInt(el.dataset.snum, 10)); renderEditorModal(); return; }
  if (act === 'editor-switch-tab') { haptic('light'); state.editor.tab = el.dataset.etab; renderEditorModal(); return; }
  if (act === 'editor-select-slot') { state.editor.activeSlot = parseInt(el.dataset.idx, 10); renderEditorModal(); return; }
  if (act === 'editor-set-cat') { state.editor.cat = el.dataset.cat; renderEditorModal(); return; }
  if (act === 'editor-pick-item') { haptic('light'); state.editor.items[state.editor.activeSlot] = el.dataset.slug; state.editor.activeSlot = (state.editor.activeSlot + 1) % 6; renderEditorModal(); return; }
  if (act === 'editor-pick-emblem') { haptic('light'); state.editor.emblem.slug = el.dataset.slug; state.editor.emblem.name = el.dataset.name; renderEditorModal(); return; }
  if (act === 'editor-select-talent-slot') { state.editor.activeTalentIdx = parseInt(el.dataset.idx, 10); renderEditorModal(); return; }
  if (act === 'editor-pick-talent') { haptic('light'); state.editor.emblem.talents[state.editor.activeTalentIdx] = { slug:el.dataset.slug, name:el.dataset.name, bucket:el.dataset.bucket }; state.editor.activeTalentIdx = (state.editor.activeTalentIdx + 1) % 3; renderEditorModal(); return; }
  if (act === 'editor-pick-spell') { haptic('light'); state.editor.spell = { slug:el.dataset.slug, name:el.dataset.name }; renderEditorModal(); return; }
  if (act === 'editor-pick-blessing') { haptic('light'); state.editor.blessing = el.dataset.slug ? { slug:el.dataset.slug, name:el.dataset.name } : null; renderEditorModal(); return; }
  if (act === 'toggle-draft-skills') {
    haptic('light');
    state.draft.skillsCollapsed = !state.draft.skillsCollapsed;
    saveDraftStorage();
    if (state.lastAnalysis) renderDraftOutput(state.lastAnalysis);
    return;
  }
  if (act === 'editor-copy-base') {
    haptic('medium');
    const h = getHero(state.editor.heroSlug); if (!h) return;
    const base = getBaseBuild(h.slug, state.draft.lane);
    if (!base) return;
    state.editor.items = base.items.slice();
    state.editor.emblem = base.emblem ? JSON.parse(JSON.stringify(base.emblem)) : state.editor.emblem;
    state.editor.spell = base.spell ? Object.assign({}, base.spell) : state.editor.spell;
    state.editor.blessing = base.blessing ? Object.assign({}, base.blessing) : null;
    renderEditorModal();
    showToast(`📋 Copied ${h.name} base loadout`);
    return;
  }
  if (act === 'editor-reset-slot') {
    haptic('medium');
    const arr = getCustomSlots(state.editor.heroSlug); arr[state.editor.slotNum] = null; state.customBuilds[state.editor.heroSlug] = arr;
    saveCustomStorage();
    if (state.draft.you === state.editor.heroSlug && state.draft.selectedBuildId === 'custom_' + state.editor.slotNum) { state.draft.selectedBuildId = 'auto'; saveDraftStorage(); }
    closeEditor(); refreshAnalysisIfOpen(); showToast('Cleared Custom Slot #' + (state.editor.slotNum + 1)); return;
  }
  if (act === 'editor-save') {
    haptic('heavy');
    const arr = getCustomSlots(state.editor.heroSlug);
    arr[state.editor.slotNum] = { label:(state.editor.label || `Custom #${state.editor.slotNum+1}`).trim(), items:state.editor.items.slice(), emblem:JSON.parse(JSON.stringify(state.editor.emblem)), spell:Object.assign({}, state.editor.spell), blessing:state.editor.blessing ? Object.assign({}, state.editor.blessing) : null };
    state.customBuilds[state.editor.heroSlug] = arr; saveCustomStorage();
    if (state.draft.you === state.editor.heroSlug) { state.draft.selectedBuildId = 'custom_' + state.editor.slotNum; saveDraftStorage(); }
    closeEditor(); refreshAnalysisIfOpen(); showToast(`Saved ${arr[state.editor.slotNum].label}!`); return;
  }

  if (act === 'inspect-item') { ev.stopPropagation(); openItemModal(el.dataset.slug, el.dataset.slot ? state.lastAnalysis?.itemReasons[el.dataset.slot] : null); return; }
  if (act === 'inspect-codex') { openCodexModal(el.dataset.kind, el.dataset.slug); return; }
  if (act === 'close-item-modal') { animateModalClose($('item-modal')); return; }

  if (act === 'toggle-tier-glory') { haptic('light'); state.tierFilter.glory = !state.tierFilter.glory; renderHeroTiersTab(); return; }
  if (act === 'set-tier-lane') { haptic('light'); state.tierFilter.lane = el.dataset.lane; renderHeroTiersTab(); return; }
  if (act === 'toggle-items-view') { haptic('light'); state.itemFilter.tierView = !state.itemFilter.tierView; renderItemsTab(); return; }
  if (act === 'set-item-cat') { haptic('light'); state.itemFilter.cat = el.dataset.cat; renderItemsTab(); return; }
  if (act === 'set-emblem-sub') { haptic('light'); state.emblemSubTab = el.dataset.sub; renderEmblemsTab(); return; }
  if (act === 'set-chart-metric') { haptic('light'); state.statsFilter.chartMetric = el.dataset.metric; renderStatsTab(); return; }
  if (act === 'toggle-compare-hero') { haptic('light'); const s = el.dataset.slug, arr = state.statsFilter.compareSlugs, idx = arr.indexOf(s); if (idx >= 0) arr.splice(idx,1); else if (arr.length < 6) arr.push(s); else showToast('Max 6 heroes on compare chart'); renderStatsTab(); return; }
  if (act === 'set-stats-rank') { haptic('light'); state.statsFilter.rank = el.dataset.rank; renderStatsTab(); return; }
  if (act === 'set-stats-lane') { haptic('light'); state.statsFilter.lane = el.dataset.lane; renderStatsTab(); return; }
  if (act === 'sort-stats') { const c = el.dataset.col; if (state.statsFilter.sortCol === c) state.statsFilter.sortDir *= -1; else { state.statsFilter.sortCol = c; state.statsFilter.sortDir = -1; } renderStatsTab(); return; }
  if (act === 'set-patch-filter') { state.patchFilter = el.dataset.ptype; renderPatchesTab(); return; }
  if (act === 'reset-sim') { state.sim = { blueBans:[null,null,null], redBans:[null,null,null], bluePicks:[null,null,null,null,null], redPicks:[null,null,null,null,null] }; renderDraftSimTab(); return; }

  if (act === 'pin-current-hud') {
    haptic('heavy');
    if (!state.lastAnalysis) runAnalysis({ scroll: false, quiet: true });
    if (state.lastAnalysis && HAS_BRIDGE && window.AndroidBridge.pinToOverlay) pinDraftBuild(state.lastAnalysis);
    else showToast(state.lastAnalysis ? 'Pinned to Floating HUD!' : 'Compute a build first.');
    return;
  }
  if (act === 'toggle-hud') { haptic('medium'); const p = state.lastAnalysis ? buildHudPayload(state.lastAnalysis, false) : ''; if (HAS_BRIDGE && window.AndroidBridge.toggleSystemOverlay) window.AndroidBridge.toggleSystemOverlay(p); else showToast('Floating HUD runs natively inside Android.'); return; }
  if (act === 'launch-mlbb') { haptic('heavy'); const p = state.lastAnalysis ? buildHudPayload(state.lastAnalysis, false) : ''; if (HAS_BRIDGE && window.AndroidBridge.launchMlbbWithHud) window.AndroidBridge.launchMlbbWithHud(p); return; }
  if (act === 'clear-hud') { if (HAS_BRIDGE && window.AndroidBridge.clearOverlayHud) window.AndroidBridge.clearOverlayHud(); showToast('Floating HUD cleared.'); return; }
  if (act === 'open-sync-modal') { renderSyncModal(); animateModalOpen($('sync-modal')); return; }
  if (act === 'close-sync-modal') { animateModalClose($('sync-modal')); return; }
  if (act === 'trigger-live-sync' || act === 'run-ota-sync') {
    haptic('medium');
    otaCheckSilent = false; // the player asked, so say how it went even when an automatic check is running
    if ($('ota-result-msg')) $('ota-result-msg').textContent = '⏳ Downloading latest MLBBHub patch bundle...';
    showToast('Syncing latest MLBBHub data...');
    if (HAS_BRIDGE && window.AndroidBridge.syncOtaDatabase) window.AndroidBridge.syncOtaDatabase(DEFAULT_OTA_URL);
    return;
  }
  if (act === 'reset-ota') { if (HAS_BRIDGE && window.AndroidBridge.resetOtaDatabase) window.AndroidBridge.resetOtaDatabase(); return; }
  if (act === 'clear-custom-builds') { state.customBuilds = {}; saveCustomStorage(); renderSyncModal(); refreshAnalysisIfOpen(); showToast('Cleared custom loadout slots.'); return; }
  if (act === 'exclude-counter-pick') {
    ev.stopPropagation();
    haptic('medium');
    const slug = el.dataset.slug;
    if (!state.draft.excludedCounters.includes(slug)) state.draft.excludedCounters.push(slug);
    if (state.draft.you === slug) state.draft.you = null;
    saveDraftStorage();
    showToast(`Excluded ${getHero(slug)?.name || slug} (Taken/Banned)`);
    runAnalysis({ scroll: false, quiet: true });
    return;
  }
  if (act === 'replay-splash') {
    haptic('medium');
    const sp = document.createElement('div');
    sp.id = 'app-splash';
    sp.innerHTML = `<div class="relative w-48 h-48 flex items-center justify-center"><div class="splash-shockwave"></div><div class="splash-shockwave splash-shockwave-gold"></div><svg class="absolute inset-0 w-full h-full splash-ring-outer" viewBox="0 0 180 180" fill="none"><circle cx="90" cy="90" r="82" stroke="rgba(242, 193, 78,0.36)" stroke-width="1.2" stroke-dasharray="10 8"/><circle cx="90" cy="8" r="3" fill="#F2C14E"/><circle cx="90" cy="172" r="3" fill="#56B4FF"/></svg><svg class="absolute inset-3 w-[calc(100%-1.5rem)] h-[calc(100%-1.5rem)] splash-ring-inner" viewBox="0 0 156 156" fill="none"><circle cx="78" cy="78" r="68" stroke="rgba(86, 180, 255,0.44)" stroke-width="1.3" stroke-dasharray="22 12 4 12"/></svg><div class="splash-crest-pop w-24 h-24 rounded-3xl bg-gradient-to-br from-hexFire via-amber-500 to-hexGold flex items-center justify-center shadow-fireGlow border-2 border-amber-200/60"><span class="text-obsidian font-black text-5xl leading-none">M</span></div></div><div class="mt-5 text-center space-y-1.5"><div class="splash-title-in text-2xl font-black tracking-[0.22em] bg-gradient-to-r from-[#FCE8B2] via-hexGold to-hexCyan bg-clip-text text-transparent">MLBBHUB</div><div class="splash-sub-in text-[12px] font-extrabold uppercase tracking-[0.26em] text-hexCyan/90">ULTIMATE COMPANION ${esc($('app-version').textContent)}</div></div>`;
    document.body.appendChild(sp);
    const kill = () => { sp.classList.add('splash-exit'); setTimeout(() => sp.remove(), 420); };
    sp.addEventListener('click', kill);
    setTimeout(kill, 1300);
    return;
  }
  if (act === 'lock-counter-pick') {
    haptic('medium');
    const slug = el.dataset.slug;
    if (!slug) return;
    state.draft.you = slug;
    state.draft.selectedBuildId = 'auto';
    state.draft.activeSpareSwap = null;
    recordChampPick('my', slug);
    saveDraftStorage();
    runAnalysis({ scroll: false, quiet: true });
    showToast(`🔒 Locked ${getHero(slug)?.name || slug}`);
    return;
  }
  if (act === 'unlock-my-champ') {
    haptic('medium');
    state.draft.you = null; state.draft.selectedBuildId = 'auto'; state.draft.activeSpareSwap = null;
    saveDraftStorage();
    runAnalysis({ scroll: false, quiet: true });
    showToast('🔓 Unlocked — Auto-Picking Best Counter');
    return;
  }
  if (act === 'toggle-draft-counters') {
    haptic('light');
    state.draft.countersCollapsed = !state.draft.countersCollapsed;
    saveDraftStorage();
    if (state.lastAnalysis) renderDraftOutput(state.lastAnalysis);
    return;
  }
  if (act === 'toggle-why') {
    haptic('light');
    state.whyOpen = !state.whyOpen;
    if (state.lastAnalysis) renderDraftOutput(state.lastAnalysis);
    return;
  }
  if (act === 'toggle-draft-emblem') {
    haptic('light');
    state.draft.emblemCollapsed = !state.draft.emblemCollapsed;
    saveDraftStorage();
    if (state.lastAnalysis) renderDraftOutput(state.lastAnalysis);
    return;
  }
  if (act === 'apply-spare-swap') {
    haptic('medium');
    if (!state.lastAnalysis) return;
    const heroSlug = state.lastAnalysis.hero.slug, before = state.draft.activeSpareSwap;
    state.draft.activeSpareSwap = {
      heroSlug,
      items: [...(before?.heroSlug === heroSlug && before.items || []), { item: el.dataset.slug, replace: el.dataset.replace }]
    };
    saveDraftStorage();
    runAnalysis({ scroll: false, quiet: true });
    showToast(`⇄ Swapped in ${getItem(el.dataset.slug)?.name || el.dataset.slug}!`);
    return;
  }
  if (act === 'clear-spare-swap') {
    haptic('light');
    // One spare, or all of them when the button names none.
    const swap = state.draft.activeSpareSwap, left = el.dataset.slug ? (swap?.items || []).filter(step => step.item !== el.dataset.slug) : [];
    state.draft.activeSpareSwap = left.length ? { ...swap, items: left } : null;
    saveDraftStorage();
    runAnalysis({ scroll: false, quiet: true });
    showToast('↺ Swap undone');
    return;
  }
  if (act === 'restore-counter-pick') {
    haptic('light');
    state.draft.excludedCounters = (state.draft.excludedCounters || []).filter(s => s !== el.dataset.slug);
    saveDraftStorage();
    runAnalysis({ scroll: false, quiet: true });
    showToast(`Restored ${getHero(el.dataset.slug)?.name || el.dataset.slug}`);
    return;
  }
  if (act === 'editor-move-item') {
    haptic('light');
    const dir = parseInt(el.dataset.dir, 10), i = state.editor.activeSlot, j = i + dir;
    if (j >= 0 && j < 6) {
      const tmp = state.editor.items[i];
      state.editor.items[i] = state.editor.items[j];
      state.editor.items[j] = tmp;
      state.editor.activeSlot = j;
      renderEditorModal();
    }
    return;
  }
  if (act === 'reset-excluded-counters') {
    haptic('light');
    state.draft.excludedCounters = [];
    saveDraftStorage();
    showToast('Restored all excluded counters');
    runAnalysis({ scroll: false, quiet: true });
    return;
  }
  if (act === 'step-draft') {
    if (el._longPressFired) { el._longPressFired = false; return; }
    haptic('light');
    stepDraftSection(parseInt(el.dataset.dir, 10));
    return;
  }
});

$('builds-search').addEventListener('input', ev => { state.buildsFilter.q = ev.target.value.trim().toLowerCase(); renderBuildsTab(); });
$('items-search').addEventListener('input', ev => { state.itemFilter.q = ev.target.value.trim().toLowerCase(); renderItemsTab(); });
$('picker-search').addEventListener('input', ev => { state.picker.q = ev.target.value.trim().toLowerCase(); renderPickerModal(); });
$('hud-opacity-slider').addEventListener('input', ev => {
  const v = parseInt(ev.target.value, 10) || 92;
  state.prefs.opacity = v; $('hud-opacity-val').textContent = v + '%'; savePrefsStorage();
  if (HAS_BRIDGE && window.AndroidBridge.setOverlayOpacity) window.AndroidBridge.setOverlayOpacity(v);
});
['guide-modal','picker-modal','editor-modal','item-modal','sync-modal','more-sheet'].forEach(id => {
  $(id).addEventListener('click', ev => { if (ev.target.id === id) { if (id === 'picker-modal') closePicker(); else animateModalClose($(id)); } });
});
