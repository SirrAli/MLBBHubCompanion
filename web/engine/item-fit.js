// How likely an item is to belong in a build: what MPL pros bought on this hero and lane, blended with the guide.
// The shares and lifts below were measured on the 2,172 finished builds before 5 October 2026; eval/README.md explains how.
const GUIDE_SHARE = { path: 0.55, otherPath: 0.22, flex: 0.15 };
const GUIDE_BUILDS = 5;    // the guide counts as much as this many pro builds
const CLASS_TRUST = 0.5;   // items other heroes of the same role buy in this lane
// How much more often pros buy an answer when its threat is really there. Tanks are in nearly every draft, so they change nothing.
const THREAT_LIFT = { antiHeal: 1.3, tanks: 1, magicBurst: 1.4, magicDps: 1.15, physBurst: 1.2, asBasic: 1.4, heavyCC: 1.1 };
const SWAP_MARGIN = 1.15;  // a swap must be clearly better, or the guide's item stays

const classItems = new Map();
function getClassItems(role, lane) {
  const data = state.db?.proItems?.heroes || {}, key = `${role}|${lane}`, hit = classItems.get(key);
  if (hit && hit.data === data) return hit;
  const sum = { data, builds: 0, items: {} };
  Object.keys(data).forEach(slug => {
    const row = data[slug][lane];
    if (!row || (getHero(slug)?.role || [])[0] !== role) return;
    sum.builds += row[0];
    Object.entries(row[1]).forEach(([item, n]) => { sum.items[item] = (sum.items[item] || 0) + n; });
  });
  classItems.set(key, sum);
  return sum;
}

const getProItems = (hero, lane) => state.db?.proItems?.heroes?.[hero.slug]?.[lane] || [0, {}];

// Returns a function from item to fit. Pass the chosen path, or null to judge all of the hero's paths alike.
function getItemFit(hero, lane, path, threat) {
  const [builds, bought] = getProItems(hero, lane), peers = getClassItems((hero.role || [])[0], lane), guide = {};
  const slugs = b => (b.items || []).map(it => typeof it === 'string' ? it : it.slug);
  buildsForLane(hero, lane).forEach(b => {
    (b.flexItems || []).forEach(fx => { guide[fx.item] = Math.max(guide[fx.item] || 0, GUIDE_SHARE.flex); });
    slugs(b).forEach(s => { guide[s] = Math.max(guide[s] || 0, GUIDE_SHARE.otherPath); });
  });
  if (path) slugs(path).forEach(s => { guide[s] = GUIDE_SHARE.path; });
  return slug => {
    const expected = Math.max(guide[slug] || 0, CLASS_TRUST * (peers.items[slug] || 0) / (peers.builds + 5));
    const share = ((bought[slug] || 0) + GUIDE_BUILDS * expected) / (builds + GUIDE_BUILDS);
    const lift = (ITEM_ANSWERS[slug] || []).reduce((best, k) => threat.active.has(k)
      ? Math.max(best, 1 + (THREAT_LIFT[k] - 1) * Math.min(2, threat.severity[k] || 1)) : best, 1);
    return share * lift;
  };
}
