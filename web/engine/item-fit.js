// How likely an item is to belong in a build: what MPL pros bought on this hero and lane, blended with the guide.
// The shares and lifts below were measured on the 2,172 finished builds before 5 October 2026; eval/README.md explains how.
const GUIDE_SHARE = { path: 0.55, otherPath: 0.22, flex: 0.15 };
const GUIDE_BUILDS = 5;    // the guide counts as much as this many pro builds
const CLASS_TRUST = 0.5;   // items other heroes of the same role buy in this lane
// How the enemy team changes what pros buy: log-odds for each enemy more than usual with that trait.
// Fitted by eval/fit_threat_weights.js on the games before 3 October 2026. Only pairs of item and trait that
// make sense in the game and also held in the later games are here; the numbers are in eval/README.md.
const THREAT_WEIGHTS = {
  'sea-halberd': { healers: 0.35 }, 'dominance-ice': { healers: 0.24, magic: 0.21 },
  'malefic-roar': { tanks: 0.26 }, 'wishing-lantern': { tanks: 0.24 }, 'blood-wings': { magicBurst: 0.20 },
  'athenas-shield': { magicBurst: 1.29 }, 'radiant-armor': { magic: 0.33 }, 'rose-gold-meteor': { magicBurst: 0.33 },
  'wind-of-nature': { magic: -0.15 }, 'antique-cuirass': { magic: -0.50 }, 'brute-force-breastplate': { magic: -0.24 },
  'chastise-pauldron': { asBasic: 1.44 }, 'blade-armor': { asBasic: 0.95 },
  'tough-boots': { magicBurst: 0.58, heavyCC: 0.13 }, 'warrior-boots': { magic: -0.38 }
};
// What a usual team of five has of each trait, on the scale of analyzeEnemies.
const USUAL_TEAM = { magic: 2.38, healers: 1.66, magicBurst: 0.66, asBasic: 0.80, heavyCC: 2.08, tanks: 1.85 };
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

/** An item's share of builds, moved by how this enemy team differs from a usual one. Unknown enemies count as usual. */
function withThreats(slug, share, threat) {
  const weights = THREAT_WEIGHTS[slug];
  if (!weights || !threat.count || !(share > 0)) return share;
  const shift = Object.keys(weights).reduce((sum, k) => sum + weights[k] * (threat[k] - USUAL_TEAM[k] * threat.count / 5), 0);
  const p = Math.min(0.98, share);
  return 1 / (1 + (1 - p) / p * Math.exp(-shift));
}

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
    return withThreats(slug, share, threat);
  };
}
