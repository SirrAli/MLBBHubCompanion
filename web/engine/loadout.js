// The battle spell and emblem talents against this enemy team. What each talent does is from MLBBHub's build simulator
// (December 2026). No public data says which talents pros take against whom. What MLBBHub's guides change in their paths
// against dive and tanks, compared with the same hero's ordinary path, is the best there is: Tenacity for Bargain Hunter
// or Festival of Blood, and Impure Rage for Lethal Ignition or Temporal Reign. See eval/README.md, "Talents".
const GIVES_WAY = {
  tenacity: new Set(['bargain-hunter', 'festival-of-blood']),
  'impure-rage': new Set(['lethal-ignition', 'temporal-reign']),
};
const KEEPS_FROM_PURIFY = new Set(['weapon-master']);   // 8% more attack is worth more than Purify 11 seconds sooner
// Spells that only add damage or speed, so a defensive one may take their place. Flicker stays: it is an escape already.
const SPELLS_TO_GIVE_UP = new Set(['inspire', 'execute', 'flameshot', 'sprint', 'arrival']);
const BURST_TEAM = 3, TANK_TEAM = 3, CONTROL_TEAM = 3;
const DRAFT_SIZE = 5, PURIFY_LINE = 2;   // a build with Purify keeps it from this many heavy crowd control enemies on

/** Changes the talents in place and returns what changed, as { slot, from, to, reason }. */
function counterTalents({ hero, lane, emblem, spell, threat, manual, magic, isFrontline }) {
  const talents = emblem?.talents || [], changes = [], marksman = (hero.role || [])[0] === 'Marksman';
  const said = (k, trait) => manual.has(k) ? 'the threat you marked' : countEnemies(threat, trait);
  const take = (slot, slug, reason) => {
    const to = (state.db.talents || []).find(t => t.slug === slug), from = talents[slot];
    if (!to || !from || changes.some(c => c.slot === slot) || from.slug === slug) return;
    talents[slot] = { slug, name: to.name, bucket: to.bucket };
    changes.push({ slot, from: from.name, to: to.name, reason });
  };
  const tanks = manual.has('tanks') || threat.fedTank || threat.who.tanks.length >= TANK_TEAM;
  const burst = burstNames(threat), burstTeam = manual.has('physBurst') || manual.has('magicBurst') || burst.length >= BURST_TEAM;
  const burstWho = manual.has('physBurst') || manual.has('magicBurst') ? 'the threat you marked' : `${burst.length} burst heroes (${burst.join(', ')})`;

  // The jungler's second talent is for the Lord and the Turtle, whoever the enemy is.
  if (lane !== 'Jungle' && spell?.slug === 'purify' && threat.active.has('heavyCC') && !KEEPS_FROM_PURIFY.has(talents[1]?.slug)) take(1, 'pull-yourself-together', 'brings Purify back sooner');
  if (burstTeam && lane !== 'Jungle' && (isFrontline || GIVES_WAY.tenacity.has(talents[1]?.slug))) take(1, 'tenacity', `5% less damage taken below half HP, vs ${burstWho}`);
  // Rupture is no answer to tanks: its 5 penetration is a fixed number, so it does the least where defense is high.
  if (tanks && !isFrontline && !marksman && GIVES_WAY['impure-rage'].has(talents[2]?.slug)) take(2, 'impure-rage', `skills deal 4% of the target's Max HP, vs ${said('tanks', 'tanks')}`);
  if (marksman && !magic && (manual.has('asBasic') || threat.who.asBasic.length >= 2)) take(2, 'weakness-finder', `your basic attacks slow them and cut their Attack Speed, vs ${said('asBasic', 'asBasic')}`);
  return changes;
}

const burstNames = threat => [...new Set([...threat.who.magicBurst, ...threat.who.physBurst])];

/** The spell for this draft and why, or null to keep the one the build has. `usual` is the spell of the hero's usual build. */
function counterSpell({ lane, spell, usual, threat, manual, isFrontline, hero, enemies, magic }) {
  if (lane === 'Jungle') return null;   // always Retribution
  const control = manual.has('heavyCC') || threat.who.heavyCC.length >= CONTROL_TEAM || (threat.active.has('heavyCC') && threat.severity.heavyCC >= 1);
  const carry = !isFrontline && (lane === 'Gold' || lane === 'Mid' || (lane === 'EXP' && !['vengeance', 'petrify', 'arrival', 'revitalize'].includes(spell.slug) && (hero.stats?.durability || 50) < 60));
  // Purify does nothing against suppression, so it is no answer to a team that relies on it.
  if (carry && control && !threat.active.has('suppress') && spell.slug !== 'purify') {
    return { slug: 'purify', name: 'Purify', reason: `removes crowd control, vs ${manual.has('heavyCC') ? 'the threat you marked' : countEnemies(threat, 'heavyCC')}` };
  }
  const burst = burstNames(threat), burstMarked = manual.has('physBurst') || manual.has('magicBurst'), idle = idlePurify(spell, threat, manual);
  if (((carry && SPELLS_TO_GIVE_UP.has(spell.slug)) || idle) && (burst.length >= BURST_TEAM || threat.fedPhys || burstMarked)) {
    const who = burst.length >= BURST_TEAM ? `${burst.length} burst heroes (${burst.join(', ')})` : (threat.fedPhys ? 'a fed enemy' : 'the threat you marked');
    return { slug: 'aegis', name: 'Aegis', reason: `a shield, vs ${who}${idle ? `. ${idle}` : ''}` };
  }
  if (idle) {
    const assassins = enemies.map(getHero).filter(h => h && (h.role || []).includes('Assassin')).map(h => h.name);
    if (assassins.length >= 2) return { slug: 'flicker', name: 'Flicker', reason: `an escape, vs ${assassins.length} assassins (${assassins.join(', ')}). ${idle}` };
    if (usual.slug !== 'purify') return { ...usual, reason: idle };
    if (!magic && hero.role?.[0] === 'Marksman' && AS_BASIC_HEROES.has(hero.slug)) return { slug: 'inspire', name: 'Inspire', reason: `more Attack Speed. ${idle}` };
    return { slug: 'flicker', name: 'Flicker', reason: idle };
  }
  if (spell.slug === 'aegis' && threat.count === DRAFT_SIZE && !burst.length && !threat.fedPhys && !burstMarked) {
    return { slug: 'flicker', name: 'Flicker', reason: 'Aegis is for burst, and no enemy here is a burst hero' };
  }
  return null;
}

/** Why Purify is wasted on this team, or null when it isn't. Enemies not picked yet may still bring crowd control. */
function idlePurify(spell, threat, manual) {
  if (spell.slug !== 'purify' || manual.has('heavyCC')) return null;
  const who = threat.who.heavyCC, count = who.length + who.filter(n => n.endsWith(', fed')).length;   // a fed enemy counts as two
  if (count + DRAFT_SIZE - threat.count >= PURIFY_LINE) return null;
  return `Purify is for crowd control, and ${who.length ? `only ${who[0]} has a lot of it` : 'no enemy here has a lot of it'}`;
}
