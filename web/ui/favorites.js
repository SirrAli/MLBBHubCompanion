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

function recordChampPick(slug) {
  if (!slug) return;
  state.recentPicks = [slug, ...state.recentPicks.filter(x => x !== slug)].slice(0, 8);
  try { localStorage.setItem(STORE_RECENT_KEY, JSON.stringify(state.recentPicks)); } catch (_) {}
}
