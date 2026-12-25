// ==================== EXACT WRF v4.7.0 QUICK-NAV STEPPER + HOLD TOP/BOTTOM ====================
function getDraftHeaderOffset() {
  const hdr = $('app-header');
  const hdrH = (hdr && !hdr.classList.contains('hidden') && hdr.offsetParent !== null) ? hdr.getBoundingClientRect().height : 0;
  return hdrH > 0 ? (hdrH + 10) : 6;
}

function getDraftNavSections() {
  const ids = [
    'draft-left-col',
    'draft-right-col',
    'draft-hero-banner',
    'draft-counters-section',
    'draft-emblem-section',
    'draft-build-section',
    'draft-skills-section',
    'draft-spare-section',
    'draft-logic-section',
    'draft-gameplan-section'
  ];
  const hdrOffset = getDraftHeaderOffset();
  const maxScroll = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
  const raw = [];
  ids.forEach(id => {
    const el = $(id);
    if (!el || el.classList.contains('hidden') || el.offsetParent === null) return;
    const rect = el.getBoundingClientRect();
    if (rect.height < 12) return;
    const absTop = rect.top + window.scrollY;
    const targetY = Math.min(maxScroll, Math.max(0, Math.round(absTop - hdrOffset)));
    raw.push({ id, el, absTop, targetY });
  });
  raw.sort((a, b) => a.absTop - b.absTop);

  // Deduplicate side-by-side rows (<28px) & clamped scroll stops (<20px)
  const stops = [];
  raw.forEach(s => {
    if (!stops.length) { stops.push(s); return; }
    const prev = stops[stops.length - 1];
    if (Math.abs(s.absTop - prev.absTop) < 28) return;
    if (Math.abs(s.targetY - prev.targetY) < 20) return;
    stops.push(s);
  });
  if (stops.length && stops[0].targetY <= 55) stops[0].targetY = 0;
  return stops;
}

function flashDraftSection(el) {
  if (!el) return;
  el.classList.remove('section-focus-flash');
  void el.offsetWidth;
  el.classList.add('section-focus-flash');
}

function scrollToDraftElement(targetEl) {
  if (!targetEl) { window.scrollTo({ top: 0, behavior: 'auto' }); return; }
  const hdrOffset = getDraftHeaderOffset();
  // offsetTop, because a new result is still sliding into place while this runs.
  let top = 0;
  for (let el = targetEl; el; el = el.offsetParent) top += el.offsetTop;
  const destY = Math.max(0, Math.round(top - hdrOffset));
  window.scrollTo({ top: destY, behavior: 'auto' });
  flashDraftSection(targetEl);
  syncDraftQuickNavState();
}

function syncDraftQuickNavState() {
  const nav = $('draft-quick-nav');
  if (!nav || nav.classList.contains('hidden')) return;
  const upBtn = $('btn-draft-nav-up');
  const dnBtn = $('btn-draft-nav-down');
  const sections = getDraftNavSections();
  const curY = window.scrollY;
  const maxScroll = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
  const firstY = sections.length ? sections[0].targetY : 0;
  const lastY = sections.length ? Math.min(maxScroll, sections[sections.length - 1].targetY) : maxScroll;
  const atTop = curY <= firstY + 14;
  const atBottom = curY >= lastY - 14 || maxScroll <= 18;
  if (upBtn) { upBtn.classList.toggle('opacity-35', atTop); upBtn.setAttribute('aria-disabled', atTop ? 'true' : 'false'); }
  if (dnBtn) { dnBtn.classList.toggle('opacity-35', atBottom); dnBtn.setAttribute('aria-disabled', atBottom ? 'true' : 'false'); }
}

function updateDraftQuickNavVisibility() {
  const nav = $('draft-quick-nav');
  if (!nav) return;
  const onDraft = state.tab === 'draft';
  // Before a result there is nothing to jump to, and the buttons would cover the last lane.
  const show = onDraft && Boolean(state.lastAnalysis);
  const picked = state.draft.enemies.filter(Boolean).length;
  nav.classList.toggle('hidden', !show);
  document.body.classList.toggle('has-draft-nav', show);
  $('btn-draft-add-enemy').classList.toggle('hidden', picked === 5);
  $('draft-add-enemy-count').textContent = `${picked}/5`;
  if (show) requestAnimationFrame(syncDraftQuickNavState);
}

function stepDraftSection(dir) {
  if (state.tab !== 'draft') switchTab('draft');
  const sections = getDraftNavSections();
  if (!sections.length) {
    window.scrollTo({ top: dir < 0 ? 0 : document.documentElement.scrollHeight, behavior: 'auto' });
    return;
  }
  const curY = Math.round(window.scrollY);
  const tol = 14;
  let chosen = null;
  if (dir > 0) {
    chosen = sections.find(s => s.targetY > curY + tol) || null;
  } else {
    for (let i = sections.length - 1; i >= 0; i--) {
      if (sections[i].targetY < curY - tol) { chosen = sections[i]; break; }
    }
  }
  if (chosen) {
    window.scrollTo({ top: chosen.targetY, behavior: 'auto' });
    flashDraftSection(chosen.el);
  } else if (dir < 0 && curY > 4) {
    window.scrollTo({ top: 0, behavior: 'auto' });
  } else if (dir > 0) {
    const maxS = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
    if (curY < maxS - 4) window.scrollTo({ top: maxS, behavior: 'auto' });
  }
  syncDraftQuickNavState();
}

function jumpDraftBoundary(toBottom) {
  if (state.tab !== 'draft') switchTab('draft');
  haptic('medium');
  const sections = getDraftNavSections();
  if (!toBottom) {
    window.scrollTo({ top: 0, behavior: 'auto' });
    if (sections[0]) flashDraftSection(sections[0].el);
    showToast('▲ Top');
  } else {
    const destY = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
    window.scrollTo({ top: destY, behavior: 'auto' });
    if (sections.length) flashDraftSection(sections[sections.length - 1].el);
    showToast('▼ Bottom');
  }
  syncDraftQuickNavState();
}

function bindDraftQuickNavStepper() {
  const bindHold = (btnId, toBottom) => {
    const btn = $(btnId);
    if (!btn || btn._stepperBound) return;
    btn._stepperBound = true;
    let holdTimer = null;
    const cancelHold = () => { if (holdTimer) { clearTimeout(holdTimer); holdTimer = null; } };
    btn.addEventListener('pointerdown', ev => {
      if (ev.button && ev.button !== 0) return;
      btn._longPressFired = false;
      cancelHold();
      holdTimer = setTimeout(() => {
        holdTimer = null;
        btn._longPressFired = true;
        jumpDraftBoundary(toBottom);
      }, 420);
    });
    btn.addEventListener('pointerup', cancelHold);
    btn.addEventListener('pointercancel', cancelHold);
    btn.addEventListener('pointerleave', cancelHold);
    btn.addEventListener('contextmenu', ev => ev.preventDefault());
  };
  bindHold('btn-draft-nav-up', false);
  bindHold('btn-draft-nav-down', true);

  let scrollRaf = null;
  window.addEventListener('scroll', () => {
    if (scrollRaf) return;
    scrollRaf = requestAnimationFrame(() => { scrollRaf = null; syncDraftQuickNavState(); });
  }, { passive: true });
  window.addEventListener('resize', () => { updateDraftQuickNavVisibility(); }, { passive: true });
}
