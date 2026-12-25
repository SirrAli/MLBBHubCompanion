// The guide's own builds, untouched: what the Builds tab shows and what the Base button pins.
// computeCounterBuild is for a draft, and changes items even before an enemy is picked.
const ON_HIT_SLUGS = ['corrosion-scythe', 'demon-hunter-sword', 'golden-staff'];

/** 'On-Hit' or 'Crit' for a build that is fully one of the two, or ''. */
function getAttackStyle(build) {
  const slugs = (build.items || []).map(it => typeof it === 'string' ? it : it.slug), core = build.coreItems || [];
  if (ON_HIT_SLUGS.every(s => slugs.includes(s))) return 'On-Hit';
  return core.filter(s => CRIT_CORE_SLUGS.has(s)).length >= 2 ? 'Crit' : '';
}

/**
 * The hero's base builds, the main one first: the guide's first build for each lane it covers. Where
 * the guide has a full crit and a full on-hit build for the same lane, both are main builds. A build
 * written to survive dives is not one.
 */
function getBaseBuilds(hero) {
  const guide = hero.builds?.length ? hero.builds : [inferFallbackBuild(hero, getHeroLanes(hero)[0])];
  return [...new Set(guide.map(b => b.roleContext))].flatMap(lane => {
    const [main, ...others] = guide.filter(b => b.roleContext === lane), style = getAttackStyle(main);
    const second = style && others.find(b => getAttackStyle(b) && getAttackStyle(b) !== style && !PATH_NAME_WORDS.physBurst.test(b.name));
    return second
      ? [main, second].map(build => ({ label: `${lane} ${getAttackStyle(build)}`, lane, build }))
      : [{ label: lane, lane, build: main }];
  });
}

/** One of the guide's builds, by base build label, lane or build id, in the shape the floating bar takes. The main one if there is no such build. */
function getBaseBuild(heroSlug, wanted = '') {
  const hero = getHero(heroSlug);
  if (!hero) return null;
  const all = getBaseBuilds(hero), key = String(wanted).toLowerCase();
  const byId = (hero.builds || []).find(b => wanted && b.id === wanted);
  const { label, lane, build } = all.find(o => o.label.toLowerCase() === key) || all.find(o => o.lane.toLowerCase() === key) || all.find(o => byId && o.build === byId)
    || (byId ? { label: byId.roleContext, lane: byId.roleContext, build: byId } : all[0]);
  const items = build.items.map(it => typeof it === 'string' ? it : it.slug);
  return {
    hero, lane, label, labels: all.map(o => o.label), pathId: build.id, pathName: build.name,
    items, swaps: [], spareItems: (build.flexItems || []).filter(fx => getItem(fx.item) && !items.includes(fx.item)).map(fx => ({ ...fx, tag: spareTag(fx.item) })),
    emblem: build.emblem, spell: build.spell, blessing: build.blessing,
    itemReasons: items.map(slug => ({ answers: '', basis: itemBasis(hero, lane, build, slug) }))
  };
}
