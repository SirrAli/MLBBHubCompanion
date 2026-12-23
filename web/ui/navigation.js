// ==================== TAB NAVIGATION ====================
const TAB_ORDER = ['builds','draft','hero-tiers','stats','item-tiers','emblems','patches','draft-sim'];
const MORE_TABS = ['item-tiers','emblems','patches','draft-sim'];
let shownTab = null;
function switchTab(tab) {
  const changed = shownTab !== tab, dir = Math.sign(TAB_ORDER.indexOf(tab) - TAB_ORDER.indexOf(shownTab));
  const firstShow = shownTab === null;
  shownTab = tab;
  state.tab = tab;
  if (changed) $('view-' + tab)?.style.setProperty('--dx', firstShow ? '0px' : dir * 28 + 'px');
  if (changed && !firstShow) window.scrollTo(0, 0);
  animateModalClose($('more-sheet'));
  ['builds','draft','hero-tiers','item-tiers','emblems','stats','patches','draft-sim'].forEach(t => {
    const sec = $('view-' + t);
    if (sec) sec.classList.toggle('hidden', t !== tab);
  });
  document.querySelectorAll('[data-action="switch-tab"]').forEach(b => b.classList.toggle('active', b.dataset.tab === tab));
  $('nav-more').classList.toggle('active', MORE_TABS.includes(tab));
  const navIdx = [...$('bottom-nav').querySelectorAll('.nav-btn')].findIndex(b => b.classList.contains('active'));
  $('bottom-nav').style.setProperty('--nav-i', Math.max(0, navIdx));
  updateDraftQuickNavVisibility();
  if (tab === 'builds') renderBuildsTab();
  if (tab === 'draft') renderDraftTab();
  if (tab === 'hero-tiers') renderHeroTiersTab();
  if (tab === 'item-tiers') renderItemsTab();
  if (tab === 'emblems') renderEmblemsTab();
  if (tab === 'stats') renderStatsTab();
  if (tab === 'patches') renderPatchesTab();
  if (tab === 'draft-sim') renderDraftSimTab();
  if (changed) staggerIn(tab);
}

// Cards rise in one after another when a tab opens, but not on every filter tap or keystroke.
function staggerIn(tab) {
  const list = $({ builds:'builds-grid', 'hero-tiers':'tier-list-body', 'item-tiers':'items-grid', emblems:'emblems-codex-body', stats:'stats-table-body', patches:'patches-list', 'draft-sim':'sim-teams-grid' }[tab]);
  if (!list || IS_OVERLAY) return;
  [...list.children].slice(0, 8).forEach((el, i) => { el.style.setProperty('--slot-i', i); el.classList.add('slot-pop-in'); });
}

// Bars slide from their old value to the new one even though the markup is rebuilt.
function renderBars(el, html) {
  const old = [...el.querySelectorAll('[data-bar]')].map(b => b.style.width);
  el.innerHTML = html;
  const bars = [...el.querySelectorAll('[data-bar]')], target = bars.map(b => b.style.width);
  bars.forEach((b, i) => { b.style.width = old[i] || '0%'; });
  void el.offsetWidth;
  bars.forEach((b, i) => { b.style.width = target[i]; });
}
