const getHero = slug => state.heroMap.get(slug) || null;
const getItem = slug => state.itemMap.get(slug) || null;
const isFav = slug => state.favorites.includes(slug);
