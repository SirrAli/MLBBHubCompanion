// ==================== SVG RATING RINGS + SKILL MATRIX + GAMEPLAN ====================
function renderRatingRingCard(label, rawVal, strokeCol, emoji) {
  const val = Math.max(0, Math.min(100, Number(rawVal || 0)));
  const r = 30, circ = 2 * Math.PI * r, offset = (circ * (1 - val / 100)).toFixed(2);
  return `<div class="flex flex-col items-center gap-1"><div class="relative w-[70px] h-[70px] sm:w-[78px] sm:h-[78px] flex items-center justify-center"><svg viewBox="0 0 76 76" class="w-full h-full -rotate-90"><circle cx="38" cy="38" r="${r}" fill="none" stroke="rgba(242, 193, 78,0.14)" stroke-width="5.5" /><circle cx="38" cy="38" r="${r}" fill="none" stroke="${strokeCol}" stroke-width="5.5" stroke-linecap="round" stroke-dasharray="${circ.toFixed(2)}" stroke-dashoffset="${offset}" class="ring-sweep" style="--circ:${circ.toFixed(2)}" /></svg><span class="absolute inset-0 flex items-center justify-center text-xs sm:text-sm font-black text-champagne pb-1">${val}</span><span class="absolute -bottom-1 left-1/2 -translate-x-1/2 w-5 h-5 rounded-full bg-obsidian border border-hexGold/55 flex items-center justify-center text-[11px] shadow">${ic(emoji)}</span></div><span class="text-[11px] font-bold text-slate-300 mt-0.5">${esc(label)}</span></div>`;
}

// MLBBHub writes the order as "3-2-1": the ultimate whenever it is ready, then skill 2, then skill 1.
function maxesSecondSkillFirst(skills) {
  const order = String(skills?.upgradePriority || ''), one = order.indexOf('1'), two = order.indexOf('2');
  return two >= 0 && (one < 0 || two < one);
}

// MLBBHub's notes for a few heroes are in Indonesian.
const isIndonesian = text => /\b(dan|yang|untuk|dapat|terlebih|dahulu|ketika|naikkan)\b/i.test(text);
function renderSkillOrderCard(hero) {
  const sk = hero.skills || {}, activeSkills = (sk.list || []).filter(s => s.type !== 'Passive').slice(0, 3);
  if (activeSkills.length < 3) return '';
  const [primaryIdx, secondaryIdx] = maxesSecondSkillFirst(sk) ? [1, 0] : [0, 1];
  const seq = [primaryIdx, secondaryIdx, primaryIdx, 2, primaryIdx, primaryIdx, primaryIdx, 2, primaryIdx, secondaryIdx, secondaryIdx, 2, secondaryIdx, secondaryIdx, secondaryIdx];
  const rowColors = ['bg-hexGold text-obsidian', 'bg-hexCyan text-obsidian', 'bg-hexFire text-obsidian'];
  const rowLabels = ['S1', 'S2', 'ULT'];
  return `<div class="hex-card rounded-2xl p-3 space-y-2"><div class="flex items-center justify-between flex-wrap gap-2"><span class="text-[12px] font-black uppercase text-hexGold">${ic('zap')} Level 1–15 Skill Upgrade Matrix</span><span class="text-[11px] font-black text-hexCyan">Priority: ULT → ${rowLabels[primaryIdx]} → ${rowLabels[secondaryIdx]}</span></div>${sk.priorityTip && !isIndonesian(sk.priorityTip) ? `<div class="text-[12px] text-slate-300 leading-snug">${esc(sk.priorityTip)}</div>` : ''}<div class="overflow-x-auto no-scrollbar pb-1"><div class="min-w-[340px] space-y-1"><div class="skill-matrix-grid text-[10px] font-black text-slate-500 text-center"><span></span>${Array.from({length:15},(_,i)=>`<span>${i+1}</span>`).join('')}</div>${activeSkills.map((s, rIdx) => `<div class="skill-matrix-grid"><div class="flex items-center gap-1">${imgTag(skillIcon(s), skillFb(s), 'w-6 h-6 rounded-md border border-slate-700 object-cover', s.name)}</div>${seq.map((picked, lv) => picked === rIdx ? `<div class="h-5 rounded ${rowColors[rIdx]} text-[10px] font-black grid place-items-center shadow">${lv+1}</div>` : `<div class="h-5 rounded bg-obsidian/80 border border-slate-800/80"></div>`).join('')}</div>`).join('')}</div></div></div>`;
}

function buildOfflineGameplan(analysis) {
  const h = analysis.hero, lane = analysis.lane, act = analysis.threat.active, gp = h.counterData?.gamePhase || {};
  const early = lane === 'Gold'
    ? (state.draft.safeLane1v2 ? `1v2 Safe Mode active: freeze wave just outside turret range, concede risky Gold Crab contests, and rush ${getItem(analysis.items[0])?.name || 'Tough Boots'} before trading.` : `Last-hit Siege Minions for bonus gold and trade around ${getItem(analysis.items[1])?.name || 'your first core item'} power spike.`)
    : lane === 'Jungle' ? `Full-clear toward the Turtle side by 2:00, save ${analysis.spell?.name || 'Retribution'} for Turtle secure, and punish overextended lanes.`
    : lane === 'Mid' ? `Fast-clear Wave 1 and rotate immediately with your Roam/Jungle to contest Lithowanderer and pressure side lanes.`
    : lane === 'Roam' ? `Provide river vision before 1:45 Turtle spawn, track enemy Jungler buff start, and unlock ${analysis.blessing?.name || 'your Roam Blessing'} swiftly.`
    : `Hit Level 4 before the first Turtle fight at 2:00 and zone the enemy Jungler from the pit.`;
  const mid = act.has('antiHeal') ? `Prioritize your Lifebane anti-heal timing (${analysis.items.find(s => LIFEBANE_SLUGS.has(s)) ? getItem(analysis.items.find(s => LIFEBANE_SLUGS.has(s)))?.name : 'Anti-Heal'}) before major Turtle/Lord skirmishes.`
    : act.has('tanks') ? `Group for mid outer turret push and kite front-to-back once your penetration/shred core comes online.`
    : `Play around vision and pick off isolated targets between waves; respect enemy engage when ${analysis.spell?.name || 'your Battle Spell'} is down.`;
  const late = gp.strongestPhase === 'late' ? `${h.name} peaks in Late Game — protect your positioning around Lord dances, hold defensive actives (${analysis.items.includes('wind-of-nature') ? 'Wind of Nature' : analysis.items.includes('winter-crown') ? 'Winter Crown' : 'Immortality/Flicker'}), and melt whoever steps up.`
    : gp.strongestPhase === 'early' ? `${h.name} spikes Early/Mid — force Enhanced Lord before 16 minutes to close before enemy hyper-carries outscale.`
    : `Control Lord bushes first, bait key enemy ultimates${act.has('suppress') ? ' (especially Suppression!)' : ''}, and end cleanly off a pick.`;
  let duoTip = '';
  if ((lane === 'Gold' || lane === 'Roam') && state.draft.ally) {
    const allyH = getHero(state.draft.ally);
    const asp = state.draft.allySpell || '';
    if (allyH) {
      if (lane === 'Gold') {
        if (asp === 'Conceal') duoTip = ` Sync with ${allyH.name}'s Conceal engage for surprise backline picks.`;
        else if (asp === 'Favor') duoTip = ` Take extended trades around ${allyH.name}'s Favor heal procs.`;
        else if (asp === 'Encourage') duoTip = ` Stay inside ${allyH.name}'s Encourage aura during skirmishes for bonus defense.`;
        else if (asp === 'Dire Hit') duoTip = ` Follow up immediately on ${allyH.name}'s CC to proc Dire Hit burst.`;
        else duoTip = ` Play around ${allyH.name}'s engage/peel timings in lane and Turtle fights.`;
      } else {
        if (asp === 'Inspire') duoTip = ` Peel & lock targets during ${allyH.name}'s Inspire 8-hit burst window.`;
        else if (asp === 'Purify') duoTip = ` ${allyH.name} brings Purify — you can engage aggressively without babysitting every CC.`;
        else if (asp === 'Flicker') duoTip = ` Track ${allyH.name}'s Flicker cooldown before forcing deep tower dives.`;
        else if (asp === 'Aegis') duoTip = ` Bait enemy dive onto ${allyH.name}'s Aegis shield then counter-engage.`;
        else duoTip = ` Anchor bush vision for ${allyH.name} and peel dive threats off Gold Lane.`;
      }
    }
  }
  return { early: early + duoTip, mid, late };
}
