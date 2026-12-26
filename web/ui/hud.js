// ==================== NATIVE HUD PAYLOAD BUILDER ====================
const itemTip = (why, from, proOver) => [from ? `instead of ${from}` : (proOver && `pros prefer it to ${proOver}`), why?.answers, reasonLine(why?.basis)].filter(Boolean).join(' • ');
const HUD_SPARES = 4; // as many as fit next to six items; app versions before 3.17.0 show only the first

// MLBBHub writes the order as "3-2-1": the ultimate whenever it is ready, then skill 2, then skill 1.
function maxesSecondSkillFirst(skills) {
  const order = String(skills?.upgradePriority || ''), one = order.indexOf('1'), two = order.indexOf('2');
  return two >= 0 && (one < 0 || two < one);
}

function buildHudPayload(analysis, preferFull) {
  if (!analysis || !analysis.hero) return '';
  const h = analysis.hero;
  // The item the guide had in each changed slot, even when the slot changed more than once.
  const swapBySlot = new Map((analysis.swaps || []).slice().reverse().map(s => [s.slot, s]));
  const overGuide = new Map((analysis.proPicks || []).map(p => [p.item, getItem(p.from)?.name]));
  const slots = analysis.items.slice(0, 6).map((slug, idx) => {
    const it = getItem(slug), sw = swapBySlot.get(idx);
    return { name: it ? it.name : slug, url: itemIcon(slug), fallbackUrl: itemFb(slug), initials: String(it ? it.name : slug).slice(0,2).toUpperCase(), tier: it ? `T${it.tier}` : '', isWr:false, isBoot: BOOTS_SLUGS.has(slug), isSwapped: Boolean(sw), rushTip: itemTip(analysis.itemReasons[idx], sw?.from, overGuide.get(slug)) || it?.shortTag || '' };
  });
  const spareSlots = (analysis.spareItems || []).slice(0, HUD_SPARES).map(fx => {
    const it = getItem(fx.item);
    return { name: fx.itemName || (it ? it.name : fx.item), url: itemIcon(fx.item), fallbackUrl: itemFb(fx.item), initials: String(fx.itemName || fx.item).slice(0,2).toUpperCase(), tier:'FX', isWr:false, isBoot:false, isSwapped:false, badge: fx.tag, swapSlot: analysis.items.indexOf(fx.replace), rushTip:`Swap out ${fx.replaceName || fx.replace}: ${fx.trigger}` };
  });
  // No tier here: the bar would print it over the icon and hide the emblem.
  const runes = [];
  const talentSwap = new Map((analysis.loadoutSwaps?.talents || []).map(c => [c.slot, c])), spellSwap = analysis.loadoutSwaps?.spell;
  if (analysis.emblem?.slug) {
    runes.push({ name: analysis.emblem.name, url: emblemIcon(analysis.emblem.slug), fallbackUrl: emblemFb(analysis.emblem.slug), initials: analysis.emblem.name.slice(0,2).toUpperCase(), tier:'', isWr:false, isBoot:false, isSwapped:false, rushTip:'' });
    (analysis.emblem.talents || []).forEach((t, ti) => runes.push({ name: t.name, url: talentIcon(t.slug), fallbackUrl: talentFb(t.slug), initials:`T${ti+1}`, tier:'', isWr:false, isBoot:false, isSwapped:false, rushTip: talentSwap.has(ti) ? `instead of ${talentSwap.get(ti).from}: ${talentSwap.get(ti).reason}` : '' }));
  }
  const spells = [];
  if (analysis.spell?.slug) spells.push({ name: analysis.spell.name, url: spellIcon(analysis.spell.slug), fallbackUrl: spellFb(analysis.spell.slug), initials: analysis.spell.name.slice(0,2).toUpperCase(), tier:'Spell', isWr:false, isBoot:false, isSwapped:Boolean(spellSwap), rushTip: spellSwap ? `instead of ${spellSwap.from}: ${spellSwap.reason}` : '' });
  if (analysis.blessing?.slug) spells.push({ name: analysis.blessing.name, url: itemIcon(analysis.blessing.slug), fallbackUrl: itemFb(analysis.blessing.slug), initials:'BL', tier:'Blessing', isWr:false, isBoot:false, isSwapped:false, rushTip:'' });

  const rawActSkills = (h.skills?.list || []).filter(s => s.type !== 'Passive').slice(0, 3);
  const s2First = maxesSecondSkillFirst(h.skills);
  const orderedSk = rawActSkills.length === 3 ? (s2First ? [rawActSkills[1], rawActSkills[0], rawActSkills[2]] : [rawActSkills[0], rawActSkills[1], rawActSkills[2]]) : rawActSkills;
  const skills = orderedSk.map((s, idx) => {
    const isUlt = String(s.type || '').toLowerCase().includes('ult');
    const label = isUlt ? 'ULT' : (s === rawActSkills[0] ? 'S1' : (s === rawActSkills[1] ? 'S2' : `S${idx+1}`));
    return { name: s.name, url: skillIcon(s), fallbackUrl: skillFb(s), initials: label, tier: s.type || '', isWr:false, isBoot:false, isSwapped:false, rushTip: s.description ? s.description.slice(0,100) : '' };
  });
  const cleanSkillOrder = rawActSkills.length === 3 ? (s2First ? 'S2 > S1 > ULT' : 'S1 > S2 > ULT') : 'S1 > S2 > ULT';

  return JSON.stringify({
    champion: h.name, champUrl: heroIcon(h), champFallbackUrl: heroFb(h), champInitials: h.name.slice(0,2).toUpperCase(),
    tag: analysis.label ? `Base ${analysis.label}` : (analysis.lane || (h.lane && h.lane[0]) || 'MLBB'), sustainShort: analysis.pathName,
    opacity: state.prefs.opacity || 92, slots, spareSlots, runes, spells, skills,
    skillOrder: cleanSkillOrder, activeLane: analysis.label || analysis.lane, availableLanes: analysis.labels || getHeroLanes(h), preferFullLoadout: Boolean(preferFull)
  });
}

// While a base build is pinned, the bar keeps it until the player changes the draft or asks for its build.
// Without this, returning to the app or opening the Base picker put the draft's counter build back.
let draftUnderBase = null;
const draftPicks = () => { const d = state.draft; return JSON.stringify([d.lane, d.you, d.ally, d.allySpell, d.enemies, d.fed, d.manualThreats, d.excludedCounters, d.safeLane1v2, d.poolOnly, d.selectedBuildId, d.activeSpareSwap]); };

/** Pins the guide's own build, by lane or label; false when this is not running inside the app. */
function pinBaseBuild(heroSlug, wanted) {
  const base = getBaseBuild(heroSlug, wanted);
  if (!base || !HAS_BRIDGE || !window.AndroidBridge.pinToOverlay) return false;
  window.AndroidBridge.pinToOverlay(buildHudPayload(base, true));
  draftUnderBase = draftPicks();
  return true;
}
/** The draft's build for a button that puts it on the bar, or '' without one. */
function draftHud() {
  if (!state.lastAnalysis) return '';
  const payload = buildHudPayload(state.lastAnalysis, showsEmblems());
  emblemsWereShown();
  return payload;
}
function pinDraftBuild() {
  draftUnderBase = null;
  window.AndroidBridge.pinToOverlay(draftHud());
}

function pushLiveOverlayUpdate(asked) {
  if (!IS_OVERLAY || !HAS_BRIDGE || !state.lastAnalysis) return;
  if (!asked && draftUnderBase === draftPicks()) return;
  draftUnderBase = null;
  try { if (window.AndroidBridge.updateOverlayPayload) window.AndroidBridge.updateOverlayPayload(buildHudPayload(state.lastAnalysis, false)); } catch (_) {}
}
