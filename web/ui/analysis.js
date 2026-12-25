// ==================== RUN ANALYSIS (AUTO-CALLED ON ✓ DONE OR ⚡ COMPUTE!) ====================
function runAnalysis(opts) {
  if (!state.db) return null;
  const d = state.draft;
  const ranked = recommendCounters(d.lane, d.enemies, d.fed, d.ally, d.safeLane1v2, d.useGloryMeta, d.poolOnly, d.excludedCounters);
  const targetSlug = d.you || (ranked[0] ? ranked[0].hero.slug : null);
  if (!targetSlug) {
    showToast('No hero available for this lane (check excluded counters).');
    return null;
  }
  const res = computeCounterBuild(targetSlug, d.lane, d.enemies, d.fed, d.safeLane1v2, d.selectedBuildId, d.manualThreats);
  if (!res) return null;
  const activeIdx = ranked.findIndex(x => x.hero.slug === res.hero.slug);
  res.activeRank = activeIdx >= 0 ? (activeIdx + 1) : null;
  res.activeCounterMeta = activeIdx >= 0 ? ranked[activeIdx] : null;
  // Top 4 alternative counter picks STRICTLY excluding the currently displayed #1 / active hero!
  res.altCounters = ranked
    .map((item, idx) => Object.assign({ rank: idx + 1 }, item))
    .filter(item => item.hero.slug !== res.hero.slug)
    .slice(0, 4);
  res.isAutoPicked = !d.you;
  state.lastAnalysis = res;
  renderDraftTab();
  renderDraftOutput(res);
  pushLiveOverlayUpdate(!opts?.quiet);
  updateDraftQuickNavVisibility();
  if (!opts || opts.scroll !== false) {
    setTimeout(() => {
      const targetEl = $('draft-hero-banner') || $('draft-output');
      if (targetEl && !targetEl.classList.contains('hidden')) scrollToDraftElement(targetEl);
    }, 60);
  }
  // In the floating window the message would cover the counter picks it announces.
  if (!IS_OVERLAY && (!opts || !opts.quiet)) {
    const eCnt = d.enemies.filter(Boolean).length;
    showToast(`⚡ Computed ${res.hero.name} (${d.lane})${eCnt ? ` vs ${eCnt}/5 Enemies` : ''}!`);
  }
  return res;
}

function refreshAnalysisIfOpen() {
  if (state.lastAnalysis) runAnalysis({ scroll: false, quiet: true });
}
