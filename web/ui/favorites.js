function toggleFav(slug) {
  const i = state.favorites.indexOf(slug);
  if (i >= 0) {
    state.favorites.splice(i, 1);
    showToast(`Removed ${getHero(slug)?.name || slug} from ★ Favorites`);
  } else {
    state.favorites.unshift(slug);
    showToast(`Added ${getHero(slug)?.name || slug} to ★ Favorites (Pinned First!)`);
  }
  try { localStorage.setItem(STORE_FAVS_KEY, JSON.stringify(state.favorites)); } catch (_) {}
  haptic('medium');
}

function loadPickHistory() {
  let saved = null;
  try { saved = JSON.parse(localStorage.getItem(STORE_HISTORY_KEY) || 'null'); } catch (_) {}
  const history = emptyPickHistory();
  if (saved && typeof saved === 'object') {
    PICK_BUCKETS.forEach(b => { if (saved[b] && typeof saved[b] === 'object') history[b] = saved[b]; });
  } else {
    // Versions before 3.26.0 kept only the player's last eight heroes, newest first.
    state.recentPicks.forEach((slug, i) => addToPickHistory(history, 'my', slug, '', Date.now() - i * 3600000));
  }
  state.pickHistory = history;
}

// bucket: 'my', 'ally', 'enemy' (with the enemy's lane) or 'sim'.
function recordChampPick(bucket, slug, lane) {
  if (!slug) return;
  // The app and the floating window save to the same place, so add to what is there now.
  loadPickHistory();
  addToPickHistory(state.pickHistory, bucket, slug, lane, Date.now());
  try { localStorage.setItem(STORE_HISTORY_KEY, JSON.stringify(state.pickHistory)); } catch (_) {}
  if (bucket !== 'my') return;
  state.recentPicks = [slug, ...state.recentPicks.filter(x => x !== slug)].slice(0, 8);
  try { localStorage.setItem(STORE_RECENT_KEY, JSON.stringify(state.recentPicks)); } catch (_) {}
}
