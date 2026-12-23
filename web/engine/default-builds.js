// Draft paths for this lane first: a Jungle path must never win for an EXP pick when an EXP path exists.
function buildsForLane(hero, lane) {
  const all = (hero.builds || []);
  const fit = all.filter(b => String(b.roleContext || '').toLowerCase().includes(String(lane || '').toLowerCase()));
  return fit.length ? fit : all;
}

function inferFallbackBuild(h, lane) {
  const r = h.role || [], magic = isMagicHero(h), eff = lane || (h.lane && h.lane[0]) || 'Gold';
  if (r.includes('Marksman')) return { id:'auto-mm', name:'Gold Lane Crit Default', roleContext:eff, notes:'Balanced crit core with sustain and armor penetration.', items:['swift-boots','windtalker','berserkers-fury','haass-claws','malefic-gun','rose-gold-meteor'], coreItems:['windtalker','berserkers-fury','haass-claws'], emblem:{slug:'marksman',name:'Marksman Emblem',talents:[{slug:'fatal',name:'Fatal',bucket:'standard'},{slug:'bargain-hunter',name:'Bargain Hunter',bucket:'standard'},{slug:'quantum-charge',name:'Quantum Charge',bucket:'core'}]}, spell:{slug:eff==='Jungle'?'retribution':'flicker',name:eff==='Jungle'?'Retribution':'Flicker'}, blessing:null, flexItems:[] };
  if (magic && !r.includes('Tank')) return { id:'auto-mage', name:'Mid Burst Default', roleContext:eff, notes:'Standard magic damage progression with burn and penetration.', items:['arcane-boots','glowing-wand','lightning-truncheon','holy-crystal','divine-glaive','blood-wings'], coreItems:['glowing-wand','holy-crystal','divine-glaive'], emblem:{slug:'mage',name:'Mage Emblem',talents:[{slug:'rupture',name:'Rupture',bucket:'standard'},{slug:'weapons-master',name:'Weapons Master',bucket:'standard'},{slug:'lethal-ignition',name:'Lethal Ignition',bucket:'core'}]}, spell:{slug:eff==='Jungle'?'retribution':'flicker',name:eff==='Jungle'?'Retribution':'Flicker'}, blessing:null, flexItems:[] };
  if (r.includes('Tank') || r.includes('Support')) return { id:'auto-tank', name:'Roam Frontline Default', roleContext:eff, notes:'Durable teamfight engagement with anti-heal and mixed resistances.', items:['tough-boots','dominance-ice','antique-cuirass','athenas-shield','immortality','guardian-helmet'], coreItems:['dominance-ice','antique-cuirass','athenas-shield'], emblem:{slug:'tank',name:'Tank Emblem',talents:[{slug:'vitality',name:'Vitality',bucket:'standard'},{slug:'tenacity',name:'Tenacity',bucket:'standard'},{slug:'concussive-blast',name:'Concussive Blast',bucket:'core'}]}, spell:{slug:'flicker',name:'Flicker'}, blessing:eff==='Roam'?ROAM_BLESSINGS[0]:null, flexItems:[] };
  if (r.includes('Assassin')) return { id:'auto-assn', name:'Jungle Burst Default', roleContext:eff, notes:'High mobility burst core targeting backline carries.', items:['magic-boots','hunter-strike','blade-of-the-heptaseas','malefic-roar','blade-of-despair','rose-gold-meteor'], coreItems:['hunter-strike','malefic-roar','blade-of-despair'], emblem:{slug:'assassin',name:'Assassin Emblem',talents:[{slug:'thrill',name:'Thrill',bucket:'standard'},{slug:'seasoned-hunter',name:'Seasoned Hunter',bucket:'standard'},{slug:'lethal-ignition',name:'Lethal Ignition',bucket:'core'}]}, spell:{slug:eff==='Jungle'?'retribution':'execute',name:eff==='Jungle'?'Retribution':'Execute'}, blessing:eff==='Jungle'?JUNGLE_BLESSINGS[0]:null, flexItems:[] };
  return { id:'auto-fighter', name:'EXP Sustain Bruiser', roleContext:eff, notes:'Balanced fighter sustain and frontline durability.', items:['tough-boots','war-axe','brute-force-breastplate','queens-wings','malefic-roar','immortality'], coreItems:['war-axe','brute-force-breastplate','queens-wings'], emblem:{slug:'fighter',name:'Fighter Emblem',talents:[{slug:'thrill',name:'Thrill',bucket:'standard'},{slug:'festival-of-blood',name:'Festival of Blood',bucket:'standard'},{slug:'brave-smite',name:'Brave Smite',bucket:'core'}]}, spell:{slug:eff==='Jungle'?'retribution':'vengeance',name:eff==='Jungle'?'Retribution':'Vengeance'}, blessing:null, flexItems:[] };
}

function enforceMlbbRules(slugs, lockedSet, reasons) {
  const out = [], seen = new Set();
  let hasBoots = false, hasLifebane = false, hasArmorBuster = false;
  const hasGS = slugs.includes('golden-staff');
  for (let s of slugs) {
    if (!s || seen.has(s)) continue;
    if (BOOTS_SLUGS.has(s)) { if (hasBoots) continue; hasBoots = true; }
    if (LIFEBANE_SLUGS.has(s)) { if (hasLifebane) { reasons.push({ text:`Rule Guard: avoided duplicate Lifebane (${getItem(s)?.name || s})`, safe:false }); continue; } hasLifebane = true; }
    if (ARMOR_BUSTER_SLUGS.has(s)) { if (hasArmorBuster) { reasons.push({ text:`Rule Guard: avoided duplicate Armor Buster (${getItem(s)?.name || s})`, safe:false }); continue; } hasArmorBuster = true; }
    if (hasGS && CRIT_CORE_SLUGS.has(s) && !lockedSet.has(s)) {
      reasons.push({ text:`Golden Staff Guard: prevented Crit conflict (${getItem(s)?.name || s})`, safe:false });
      s = seen.has('demon-hunter-sword') ? 'corrosion-scythe' : 'demon-hunter-sword';
      if (seen.has(s)) continue;
    }
    seen.add(s); out.push(s);
  }
  return out.slice(0, 6);
}
