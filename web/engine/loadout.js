// The battle spell and emblem talents against this enemy team. What each talent does is from MLBBHub's build simulator
// (December 2026). No public data says which talents pros take against whom, so the lines here are our own judgement.
// Spells that only add damage or speed, so a defensive one may take their place. Flicker stays: it is an escape already.
const SPELLS_TO_GIVE_UP = new Set(['inspire', 'execute', 'flameshot', 'sprint', 'arrival']);
const BURST_TEAM = 3, TANK_TEAM = 3, CONTROL_TEAM = 3;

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
  if (lane !== 'Jungle' && spell?.slug === 'purify' && threat.active.has('heavyCC')) take(1, 'pull-yourself-together', 'brings Purify back sooner');
  if (burstTeam && isFrontline && lane !== 'Jungle') take(1, 'tenacity', `5% less damage taken below half HP, vs ${burstWho}`);
  if (burstTeam && !isFrontline) take(0, 'firmness', `8 Physical and Magic Defense, vs ${burstWho}`);
  if (tanks && !isFrontline) {
    if (marksman) take(0, 'rupture', `penetration, vs ${said('tanks', 'tanks')}`);
    else take(2, 'impure-rage', `skills deal 4% of the target's Max HP, vs ${said('tanks', 'tanks')}`);
  }
  if (marksman && !magic && (manual.has('asBasic') || threat.who.asBasic.length >= 2)) take(2, 'weakness-finder', `your basic attacks slow them and cut their Attack Speed, vs ${said('asBasic', 'asBasic')}`);
  return changes;
}

const burstNames = threat => [...new Set([...threat.who.magicBurst, ...threat.who.physBurst])];

/** The spell for this draft and why, or null to keep the one the build has. */
function counterSpell({ lane, spell, threat, manual, isFrontline, hero }) {
  if (lane === 'Jungle') return null;
  const control = manual.has('heavyCC') || threat.who.heavyCC.length >= CONTROL_TEAM || (threat.active.has('heavyCC') && threat.severity.heavyCC >= 1);
  const carry = !isFrontline && (lane === 'Gold' || lane === 'Mid' || (lane === 'EXP' && !['vengeance', 'petrify', 'arrival', 'revitalize'].includes(spell.slug) && (hero.stats?.durability || 50) < 60));
  if (!carry) return null;
  // Purify does nothing against suppression, so it is no answer to a team that relies on it.
  if (control && !threat.active.has('suppress') && spell.slug !== 'purify') {
    return { slug: 'purify', name: 'Purify', reason: `removes crowd control, vs ${manual.has('heavyCC') ? 'the threat you marked' : countEnemies(threat, 'heavyCC')}` };
  }
  const burst = burstNames(threat);
  if (SPELLS_TO_GIVE_UP.has(spell.slug) && (burst.length >= BURST_TEAM || threat.fedPhys || manual.has('physBurst') || manual.has('magicBurst'))) {
    const who = burst.length >= BURST_TEAM ? `${burst.length} burst heroes (${burst.join(', ')})` : (threat.fedPhys ? 'a fed enemy' : 'the threat you marked');
    return { slug: 'aegis', name: 'Aegis', reason: `a shield, vs ${who}` };
  }
  return null;
}
