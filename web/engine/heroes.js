function getCustomSlots(heroSlug) {
  const raw = state.customBuilds[heroSlug];
  if (!raw) return [null, null, null];
  if (Array.isArray(raw)) return [raw[0] || null, raw[1] || null, raw[2] || null];
  return [Object.assign({ label: 'Custom #1' }, raw), null, null];
}
function countAllCustomSlots() {
  let n = 0;
  Object.keys(state.customBuilds).forEach(k => getCustomSlots(k).forEach(s => { if (s && s.items && s.items.length === 6) n++; }));
  return n;
}

function getHeroLanes(h) {
  if (!h) return ['Gold'];
  const out = new Set();
  (h.lane || []).forEach(l => out.add(l));
  (h.flexLanes || []).forEach(l => out.add(l));
  if (!out.size) {
    const r = h.role || [];
    if (r.includes('Marksman')) out.add('Gold');
    if (r.includes('Mage')) out.add('Mid');
    if (r.includes('Assassin')) out.add('Jungle');
    if (r.includes('Fighter')) out.add('EXP');
    if (r.includes('Tank') || r.includes('Support')) out.add('Roam');
  }
  return Array.from(out);
}

function getRankStat(h, metric, rankKey) {
  try {
    if (rankKey === 'all') {
      if (metric === 'Win Rate') return Number(h.winRate || 50);
      if (metric === 'Pick Rate') return Number(h.pickRate || 0);
      if (metric === 'Ban Rate') return Number(h.banRate || 0);
    }
    const v = h.rankStats?.[metric]?.[rankKey];
    if (typeof v === 'number' && !isNaN(v)) return v;
  } catch (_) {}
  if (metric === 'Win Rate') return Number(h.winRate || 50);
  if (metric === 'Pick Rate') return Number(h.pickRate || 0);
  return Number(h.banRate || 0);
}
const getGloryWR = h => getRankStat(h, 'Win Rate', 'mythical_glory');
const isMagicHero = h => h && ((h.role || []).includes('Mage') || (h.specialty || []).join(' ').toLowerCase().includes('magic') || MAGIC_DPS_HEROES.has(h.slug) || MAGIC_BURST_HEROES.has(h.slug));
const isTankSup = h => h && ((h.role || [])[0] === 'Tank' || (h.role || [])[0] === 'Support');
