// ==================== ENEMY PROFILER & SMART COUNTER ENGINE ====================
const heroTraitCache = new Map();
// Traits read from each hero's own skill text, so new and reworked heroes need no manual list.
function getHeroTraits(h) {
  const hit = heroTraitCache.get(h.slug);
  if (hit && hit.hero === h) return hit.traits;
  const text = (h.skills?.list || []).map(s => s.description || '').join('\n');
  const roles = h.role || [], sp = (h.specialty || []).join(' ').toLowerCase();
  const magicHits = (text.match(/Magic Damage/g) || []).length, physHits = (text.match(/Physical Damage/g) || []).length;
  const taggedMagic = roles.includes('Mage') || sp.includes('magic damage') || MAGIC_DPS_HEROES.has(h.slug) || MAGIC_BURST_HEROES.has(h.slug);
  const traits = {
    magic: magicHits === physHits ? taggedMagic : magicHits > physHits,
    suppress: text ? /suppress(?:es|ing)\b/i.test(text) : SUPPRESS_HEROES.has(h.slug),
    teamHeal: (roles[0] === 'Support' && /(?:all(?:y|ied|ies))[^.\n]*(?:HP|heal)|(?:HP|heal)[^.\n]*all(?:y|ied|ies)/i.test(text)),
    selfHeal: sp.includes('regen'),
    someHeal: HEAL_SHIELD_HEROES.has(h.slug) || sp.includes('guard') || sp.includes('shield')
  };
  heroTraitCache.set(h.slug, { hero: h, traits });
  return traits;
}

function analyzeEnemies(enemies, fedMap, manualThreats) {
  const info = { count:0, physical:0, magic:0, tanks:0, healers:0, magicBurst:0, magicDps:0, physBurst:0, asBasic:0, heavyCC:0, suppress:0, suppressNames:[], fedPhys:false, fedMagic:false, fedTank:false, fedHealer:false, severity:{}, detected:new Set(), active:new Set(),
    who: { healers:[], shielders:[], magic:[], magicBurst:[], magicDps:[], physical:[], physBurst:[], asBasic:[], tanks:[], heavyCC:[] } };
  (enemies || []).forEach(slug => {
    const h = getHero(slug); if (!h) return;
    info.count++;
    const fed = !!(fedMap && fedMap[slug]), w = fed ? 1.85 : 1.0;
    const r = h.role || [], sp = (h.specialty || []).join(' ').toLowerCase(), tr = getHeroTraits(h);
    const st = h.stats || {}, dur = st.durability || 0, cc = st.controlEffect || 0;
    const isDamage = r.some(x => x === 'Mage' || x === 'Assassin' || x === 'Marksman' || x === 'Fighter');
    const mB = tr.magic && (MAGIC_BURST_HEROES.has(slug) || (r.includes('Mage') && sp.includes('burst')));
    const mD = tr.magic && !mB && isDamage;
    if (tr.magic) { info.magic += w; if (mB) info.magicBurst += w; else if (mD) info.magicDps += w; if (fed && isDamage) info.fedMagic = true; }
    else info.physical += w;
    if (r.includes('Tank') || dur >= 70) { info.tanks += w; if (fed) info.fedTank = true; }
    else if (r.includes('Fighter') && dur >= 55) info.tanks += w * 0.5;
    if (tr.teamHeal || tr.selfHeal || tr.someHeal) { info.healers += w * (tr.teamHeal ? 1.5 : (tr.selfHeal ? 1.1 : 0.5)); if (fed) info.fedHealer = true; }
    if (!tr.magic) {
      if (r.includes('Assassin') || (r.includes('Fighter') && sp.includes('burst'))) { info.physBurst += w; if (fed) info.fedPhys = true; }
      else if (r.includes('Marksman') && sp.includes('burst')) info.physBurst += w * 0.5;
    }
    if (AS_BASIC_HEROES.has(slug) || r.includes('Marksman')) { info.asBasic += w; if (fed && !tr.magic) info.fedPhys = true; }
    if (cc >= 65 || sp.includes('control')) info.heavyCC += w;
    if (tr.suppress) { info.suppress += 1; info.suppressNames.push(h.name); }
    const has = { healers: tr.teamHeal || tr.selfHeal, shielders: !tr.teamHeal && !tr.selfHeal && tr.someHeal, magic: tr.magic, magicBurst: mB, magicDps: mD, physical: !tr.magic,
      physBurst: !tr.magic && (r.includes('Assassin') || (r.includes('Fighter') && sp.includes('burst'))), asBasic: AS_BASIC_HEROES.has(slug) || r.includes('Marksman'),
      tanks: r.includes('Tank') || dur >= 70, heavyCC: cc >= 65 || sp.includes('control') };
    Object.keys(has).forEach(k => { if (has[k]) info.who[k].push(h.name + (fed ? ', fed' : '')); });
  });
  // Severity 1.0 = just worth reacting to. It decides which threat gets the limited swap slots.
  const sev = { antiHeal: info.healers / 1.5, tanks: info.tanks / 2, magicBurst: info.magicBurst / 1.5, magicDps: info.magicDps / 1.5, physBurst: info.physBurst / 2, asBasic: info.asBasic / 1.8, heavyCC: info.heavyCC / 3, suppress: info.suppress };
  if (info.fedHealer) sev.antiHeal = Math.max(sev.antiHeal, 1.2);
  if (info.fedTank) sev.tanks = Math.max(sev.tanks, 1.2);
  if (info.fedMagic) sev[info.magicBurst >= info.magicDps ? 'magicBurst' : 'magicDps'] = Math.max(1.2, info.magicBurst >= info.magicDps ? sev.magicBurst : sev.magicDps);
  if (info.fedPhys) sev.physBurst = Math.max(sev.physBurst, 1.2);
  Object.keys(sev).forEach(k => { if (sev[k] >= 1) info.detected.add(k); });
  info.detected.forEach(k => info.active.add(k));
  (manualThreats || []).forEach(k => { info.active.add(k); sev[k] = Math.max(sev[k] || 0, 1.5); });
  info.severity = sev;
  return info;
}
// The usual build is the same against anyone, so it is worked out against nobody.
const NO_THREAT = analyzeEnemies([], {}, []);
