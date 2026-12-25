// ==================== TAB 2: DRAFT COACH (EXACT WRF WORKFLOW) ====================
let shownEnemies = [], shownResult = '';
function renderDraftTab() {
  if (!state.db) return;
  const d = state.draft;

  // In-Game Focus button UI
  const igBtn = $('btn-ingame-focus');
  if (igBtn) {
    igBtn.textContent = state.inGameFocus ? '▾ Pre-Game' : '▴ In-Game';
    igBtn.className = state.inGameFocus
      ? 'px-2 py-1 rounded-lg bg-hexCyan text-obsidian border border-hexCyan text-[11.5px] font-black transition'
      : 'px-2 py-1 rounded-lg bg-obsidian border border-hexCyan/55 text-hexCyan hover:bg-hexCyan/15 text-[11.5px] font-extrabold transition';
  }

  // Setup Collapse
  $('draft-top-grid').classList.toggle('setup-collapsed', d.setupCollapsed);
  $('draft-setup-body').classList.toggle('hidden', d.setupCollapsed);
  $('draft-setup-collapsed-summary').classList.toggle('hidden', !d.setupCollapsed);
  $('btn-draft-collapse').textContent = d.setupCollapsed ? '▸' : '▾';
  if (d.setupCollapsed) {
    const yh = d.you ? getHero(d.you) : null;
    $('draft-setup-collapsed-summary').innerHTML = `${laneMedallion(d.lane, true, 'w-5 h-5')}<span class="text-xs font-black text-champagne truncate">${yh ? esc(yh.name) : 'AUTO ' + d.lane}</span>`;
  }

  // ★ My Pool Only Button (WRF Parity!)
  const favInLane = state.db.heroes.filter(h => isFav(h.slug) && getHeroLanes(h).includes(d.lane)).length;
  const pBtn = $('btn-pool-only');
  pBtn.textContent = d.poolOnly ? `★ Pool ON (${favInLane})` : `★ My Pool (${favInLane})`;
  pBtn.className = d.poolOnly
    ? 'px-2 py-1 rounded-lg bg-hexGold/25 border border-hexGold text-hexGold shadow-goldGlow text-[11px] font-black transition whitespace-nowrap'
    : 'px-2 py-1 rounded-lg bg-obsidian border border-slate-700 text-slate-300 hover:border-hexGold text-[11px] font-extrabold transition whitespace-nowrap';

  // Safe 1v2 & Glory+ toggles (1v2 Safe only shown for Gold Lane!)
  const bSafe = $('btn-draft-safe1v2');
  bSafe.classList.toggle('hidden', d.lane !== 'Gold');
  bSafe.className = `${d.lane !== 'Gold' ? 'hidden ' : ''}px-2 py-1 rounded-lg border text-[11px] font-extrabold transition whitespace-nowrap ${d.safeLane1v2 ? 'bg-hexCyan/20 border-hexCyan text-hexCyan shadow-cyanGlow' : 'bg-obsidian border-slate-700 text-slate-300'}`;
  bSafe.innerHTML = d.safeLane1v2 ? ic('shield') + ' 1v2 ON' : ic('shield') + ' 1v2 Safe';

  const bGl = $('btn-draft-glory');
  bGl.className = `px-2 py-1 rounded-lg border text-[11px] font-extrabold transition whitespace-nowrap ${d.useGloryMeta ? 'bg-hexGold/20 border-hexGold text-hexGold' : 'bg-obsidian border-slate-700 text-slate-400'}`;
  bGl.innerHTML = d.useGloryMeta ? ic('trophy') + ' Glory+' : 'All Ranks';

  // 5 Official MLBB Lane Pills
  $('draft-lane-pills').innerHTML = LANES.map(l => `
    <button type="button" data-action="set-draft-lane" data-lane="${l}" class="py-1.5 px-1 rounded-xl border text-[11px] font-black transition flex flex-col items-center gap-1 ${d.lane === l ? 'active-gold-pulse bg-hexGold/20 text-hexGold' : 'bg-obsidian border-slate-800 text-slate-400 hover:border-slate-600'}">
      ${laneMedallion(l, d.lane === l, 'w-6 h-6')}<span>${l}</span>
    </button>
  `).join('');

  // Pinned Favorites & Recent Quick Bar
  const quickPool = [...new Set([...state.favorites, ...state.recentPicks])].map(s => getHero(s)).filter(Boolean).slice(0, 8);
  const mainsWrap = $('draft-mains-wrap');
  if (quickPool.length) {
    mainsWrap.classList.remove('hidden');
    $('draft-mains-bar').innerHTML = quickPool.map(h => `
      <button type="button" data-action="pick-counter-rec" data-slug="${h.slug}" class="shrink-0 flex items-center gap-1.5 px-2 py-1 rounded-lg border transition ${d.you === h.slug ? 'bg-hexGold/25 border-hexGold text-hexGold' : 'bg-card border-slate-700 text-champagne hover:border-hexGold'}">
        ${imgTag(heroIcon(h), heroFb(h), 'w-5 h-5 rounded-md object-cover', h.name)}
        <span class="text-[11px] font-black">${isFav(h.slug) ? '★ ' : ''}${esc(h.name)}</span>
      </button>
    `).join('');
  } else mainsWrap.classList.add('hidden');

  // Your Hero Card (AUTO Counter mode when empty — exact WRF style!)
  const yh = d.you ? getHero(d.you) : null;
  $('my-champ-clear').classList.toggle('hidden', !yh);
  $('draft-you-card').innerHTML = yh
    ? `${imgTag(heroIcon(yh), heroFb(yh), 'w-10 h-10 rounded-xl object-cover border border-hexGold shrink-0 bg-cardLight', yh.name)}
       <div class="min-w-0 flex-1">
         <div class="text-sm font-black text-champagne truncate">${esc(yh.name)}</div>
         <div class="text-[11.5px] text-hexGold font-bold truncate">Tier ${yh.tier || 'B'} • ${(yh.role || []).join(' / ')} • Glory+ ${getGloryWR(yh).toFixed(1)}%</div>
       </div>`
    : `<div class="w-10 h-10 rounded-xl bg-hexCyan/15 border border-hexCyan/50 flex items-center justify-center text-hexCyan font-black text-xs shrink-0">AUTO</div>
       <div class="min-w-0 flex-1">
         <div class="text-xs sm:text-sm font-extrabold text-champagne truncate">Auto-Pick Best ${esc(d.lane)} Counter</div>
         <div class="text-[11px] text-slate-400 truncate">Scores matchups &amp; threats across ${state.db.heroes.length} MLBB heroes</div>
       </div>`;

  // ALLY ROAM SYNERGY / ALLY GOLD SYNERGY — STRICTLY ONLY FOR GOLD & ROAM!
  const allyWrap = $('ally-partner-wrap');
  const showDuo = d.lane === 'Gold' || d.lane === 'Roam';
  allyWrap.classList.toggle('hidden', !showDuo);
  if (showDuo) {
    const isGold = d.lane === 'Gold';
    const partnerLabel = isGold ? 'Ally Roam Synergy' : 'Ally Gold Synergy';
    const partnerShort = isGold ? 'Roam' : 'Gold';
    $('ally-partner-label').innerHTML = `${ic('handshake')} ${partnerLabel} (Optional)`;
    const ah = d.ally ? getHero(d.ally) : null;
    $('ally-partner-clear').classList.toggle('hidden', !ah);
    $('draft-ally-card').innerHTML = ah
      ? `${imgTag(heroIcon(ah), heroFb(ah), 'w-9 h-9 rounded-xl object-cover border border-emerald-400 shrink-0 bg-cardLight', ah.name)}
         <div class="min-w-0 flex-1">
           <div class="text-xs font-black text-champagne truncate">${esc(ah.name)}</div>
           <div class="text-[11px] text-emerald-300 font-bold truncate">Ally ${partnerShort}${d.allySpell ? ' • ' + esc(d.allySpell) : ''}</div>
         </div>`
      : `<div class="w-9 h-9 rounded-xl bg-emerald-500/10 border border-emerald-500/35 border-dashed flex items-center justify-center text-emerald-300 font-black text-sm shrink-0">+</div>
         <div class="min-w-0 flex-1">
           <div class="text-xs font-extrabold text-slate-200 truncate">Add ${partnerLabel}</div>
           <div class="text-[11px] text-slate-400 truncate">Unlocks Duo Synergy Picks &amp; ${isGold ? 'Roam Blessing' : 'Gold Spell'} Sync</div>
         </div>`;

    // Ally Spell / Roam Blessing Sync Pills
    const spWrap = $('ally-partner-spell-wrap');
    if (ah) {
      const choices = isGold
        ? [
            { slug: 'conceal', name: 'Conceal', isItem: true },
            { slug: 'favor', name: 'Favor', isItem: true },
            { slug: 'encourage', name: 'Encourage', isItem: true },
            { slug: 'dire-hit', name: 'Dire Hit', isItem: true }
          ]
        : [
            { slug: 'flicker', name: 'Flicker', isItem: false },
            { slug: 'inspire', name: 'Inspire', isItem: false },
            { slug: 'purify', name: 'Purify', isItem: false },
            { slug: 'aegis', name: 'Aegis', isItem: false }
          ];
      spWrap.classList.remove('hidden');
      spWrap.innerHTML = `
        <div class="text-[10.5px] font-bold text-slate-400">Ally ${partnerShort} ${isGold ? 'Roam Blessing' : 'Battle Spell'}</div>
        <div class="grid grid-cols-4 gap-1">
          ${choices.map(c => {
            const act = d.allySpell === c.name;
            return `<button type="button" data-action="set-ally-spell" data-name="${esc(c.name)}" class="py-1 px-1 rounded-lg border text-[10.5px] font-extrabold flex items-center justify-center gap-1 transition ${act ? 'bg-hexGold/20 border-hexGold text-hexGold' : 'bg-obsidian border-slate-800 text-slate-400 hover:border-slate-600'}">
              ${imgTag(c.isItem ? itemIcon(c.slug) : spellIcon(c.slug), c.isItem ? itemFb(c.slug) : spellFb(c.slug), 'w-4 h-4 rounded-full object-cover shrink-0', c.name)}
              <span class="truncate">${esc(c.name)}</span>
            </button>`;
          }).join('')}
        </div>`;
    } else {
      spWrap.classList.add('hidden');
      spWrap.innerHTML = '';
    }

    // Best 4 Duo Partners quick cards (when Your Hero or computed hero exists)
    const refHero = yh || state.lastAnalysis?.hero || null;
    const synRecsEl = $('ally-synergy-recs');
    if (refHero) {
      const partners = computeBestDuoPartners(d.lane, refHero);
      if (partners.length) {
        synRecsEl.classList.remove('hidden');
        synRecsEl.innerHTML = `
          <div class="text-[10.5px] font-black uppercase tracking-wider text-emerald-300">Best 4 ${partnerShort}s for ${esc(refHero.name)}</div>
          <div class="grid grid-cols-2 gap-1.5">
            ${partners.map(p => {
              const locked = d.ally === p.hero.slug;
              return `<button type="button" data-action="pick-ally-rec" data-slug="${p.hero.slug}" class="p-1.5 rounded-xl border text-left flex items-center gap-1.5 transition ${locked ? 'bg-emerald-500/20 border-emerald-400' : 'bg-obsidian border-slate-800 hover:border-emerald-400'}">
                ${imgTag(heroIcon(p.hero), heroFb(p.hero), 'w-7 h-7 rounded-lg object-cover shrink-0', p.hero.name)}
                <div class="min-w-0 flex-1">
                  <div class="text-[11px] font-black text-champagne truncate">${esc(p.hero.name)}</div>
                  <div class="text-[10px] font-bold ${locked ? 'text-emerald-300' : (p.isIconic ? 'text-hexGold' : 'text-slate-400')} truncate">${locked ? '✓ Locked' : esc(p.tag)}</div>
                </div>
              </button>`;
            }).join('')}
          </div>`;
      } else synRecsEl.classList.add('hidden');
    } else {
      synRecsEl.classList.add('hidden');
      synRecsEl.innerHTML = '';
    }
  }

  // Dynamic Top 3 Bans
  const banCandidates = state.db.heroes.slice().filter(h => !d.enemies.includes(h.slug));
  banCandidates.sort((a, b) => {
    const aC = yh && (yh.counterData?.countersThisHero || []).some(x => x.heroSlug === a.slug) ? 25 : 0;
    const bC = yh && (yh.counterData?.countersThisHero || []).some(x => x.heroSlug === b.slug) ? 25 : 0;
    return (bC + getRankStat(b, 'Ban Rate', 'mythical_glory')) - (aC + getRankStat(a, 'Ban Rate', 'mythical_glory'));
  });
  $('smart-bans-title').innerHTML = yh ? `${ic('ban')} Top 3 Bans for ${esc(yh.name)}` : `${ic('ban')} Top 3 Glory+ Bans (${d.lane})`;
  $('draft-smart-bans').innerHTML = banCandidates.slice(0, 3).map(h => `
    <button type="button" data-action="open-guide" data-slug="${h.slug}" class="ban-tile p-1.5 rounded-xl bg-obsidian/90 border border-threatRed/35 hover:border-threatRed flex items-center gap-1.5 min-w-0 text-left transition">
      ${imgTag(heroIcon(h), heroFb(h), 'w-7 h-7 rounded-lg object-cover border border-threatRed/50 shrink-0', h.name)}
      <div class="min-w-0">
        <div class="text-[11px] font-black text-champagne truncate">${esc(h.name)}</div>
        <div class="text-[10px] font-bold text-rose-300 truncate">${Math.round(getRankStat(h, 'Ban Rate', 'mythical_glory'))}% Ban</div>
      </div>
    </button>
  `).join('');

  // Swap Mode UI
  const pickedEnemyCount = d.enemies.filter(Boolean).length;
  if (pickedEnemyCount === 0 && state.swapEnemyMode) { state.swapEnemyMode = false; state.swapEnemySourceIdx = null; }
  const swapBtn = $('btn-swap-enemies');
  swapBtn.textContent = state.swapEnemyMode ? '✕ Cancel Swap' : '⇄ Swap';
  swapBtn.className = state.swapEnemyMode
    ? 'px-2 py-1 rounded-lg bg-hexGold text-obsidian border border-hexGold shadow-goldGlow text-[11.5px] font-black transition'
    : `px-2 py-1 rounded-lg bg-obsidian border text-[11.5px] font-extrabold transition ${pickedEnemyCount ? 'border-hexGold/55 text-hexGold hover:bg-hexGold/15' : 'border-slate-700 text-slate-500 opacity-60'}`;

  const swapBanner = $('enemy-swap-banner');
  if (state.swapEnemyMode) {
    const srcSlug = state.swapEnemySourceIdx !== null ? d.enemies[state.swapEnemySourceIdx] : null;
    const srcName = srcSlug ? (getHero(srcSlug)?.name || srcSlug) : '';
    const srcLane = state.swapEnemySourceIdx !== null ? LANES[state.swapEnemySourceIdx] : '';
    swapBanner.className = 'px-2.5 py-1.5 rounded-xl bg-hexGold/10 border border-hexGold/55 flex items-center justify-between gap-2 text-[11.5px] font-bold text-champagne';
    swapBanner.innerHTML = srcName
      ? `<span>⇄ Moving <strong class="text-hexGold">${esc(srcName)}</strong> (${srcLane}) — tap target lane</span><button type="button" data-action="cancel-swap-enemies" class="text-rose-300 font-black">Cancel</button>`
      : `<span>⇄ Swap Mode — tap an enemy lane to move, then tap target lane</span><button type="button" data-action="cancel-swap-enemies" class="text-rose-300 font-black">Cancel</button>`;
  } else { swapBanner.className = 'hidden'; swapBanner.innerHTML = ''; }

  // 5 REAL MLBB LANE ENEMY SLOTS (EXP / JUNGLE / MID / GOLD / ROAM) WITH YOUR-LANE MIRROR GLOW!
  $('draft-enemy-slots').innerHTML = d.enemies.map((slug, idx) => {
    const slotLane = LANES[idx];
    const isMirror = slotLane === d.lane;
    const eh = slug ? getHero(slug) : null;
    const isFed = slug && d.fed[slug];
    const isSwapSrc = state.swapEnemyMode && state.swapEnemySourceIdx === idx;
    const isSwapDst = state.swapEnemyMode && state.swapEnemySourceIdx !== null && state.swapEnemySourceIdx !== idx;
    const flash = slug && state.lastFedFlashSlug === slug ? 'fed-flash' : (slug && shownEnemies[idx] !== slug ? 'lock-in' : '');

    const borderCls = isSwapSrc ? 'border-hexGold ring-2 ring-hexGold/70 bg-hexGold/15 shadow-goldGlow'
      : isSwapDst ? 'border-hexCyan border-dashed bg-hexCyan/10'
      : isFed ? 'border-rose-500 shadow-fireGlow bg-rose-500/10'
      : eh ? (isMirror ? 'border-hexCyan bg-obsidian shadow-cyanGlow' : 'border-threatRed/65 bg-obsidian')
      : (isMirror ? 'border-hexCyan/65 border-dashed bg-hexCyan/5' : 'border-slate-700/80 border-dashed bg-obsidian');

    const actAttr = state.swapEnemyMode ? 'swap-enemy-slot' : 'open-picker';
    return `
      <div class="flex flex-col gap-1 min-w-0">
        <div class="enemy-drag-card ${flash} relative rounded-xl border ${borderCls} p-1.5 flex flex-col items-center gap-1 cursor-pointer transition" data-action="${actAttr}" data-slot="e${idx}" data-enemy-idx="${idx}">
          ${isMirror ? `<span class="absolute -top-2 left-1/2 -translate-x-1/2 px-1.5 rounded-full bg-hexCyan text-obsidian text-[9px] font-black uppercase tracking-tight whitespace-nowrap shadow z-10">YOUR LANE</span>` : ''}
          ${eh && !state.swapEnemyMode ? `<button type="button" data-action="clear-draft-slot" data-slot="e${idx}" class="hit-larger absolute top-1 left-1 w-4 h-4 rounded-full bg-card/95 border border-slate-700 text-[10px] text-rose-300 font-black grid place-items-center z-10">✕</button>` : ''}
          ${eh && !state.swapEnemyMode ? `<button type="button" data-action="toggle-enemy-fed" data-slug="${eh.slug}" title="Mark Enemy Fed" class="hit-larger absolute top-1 right-1 w-5 h-5 rounded-full border text-[10.5px] grid place-items-center z-10 ${isFed ? 'bg-rose-500 border-rose-200 shadow-fireGlow' : 'bg-card/90 border-slate-700 opacity-80'}">${ic('flame')}</button>` : ''}
          <div class="mt-1">${eh ? imgTag(heroIcon(eh), heroFb(eh), 'w-11 h-11 rounded-xl object-cover bg-cardLight', eh.name) : `<div class="w-11 h-11 rounded-xl bg-cardLight/60 grid place-items-center">${renderLaneGraphic(slotLane, 'w-6 h-6 opacity-80')}</div>`}</div>
          <div class="text-[10.5px] font-extrabold ${eh ? 'text-champagne' : (isMirror ? 'text-hexCyan' : 'text-slate-400')} truncate w-full text-center">${eh ? esc(eh.name) : '+ Pick'}</div>
        </div>
        <div class="flex items-center justify-center gap-1 py-0.5 px-1 rounded-lg border text-[10px] font-black ${isMirror ? 'bg-hexCyan/15 border-hexCyan/60 text-hexCyan' : 'bg-obsidian/90 border-slate-800 text-slate-400'}">
          ${renderLaneGraphic(slotLane, 'w-3 h-3')}<span class="truncate">${slotLane}</span>
        </div>
      </div>
    `;
  }).join('');
  state.lastFedFlashSlug = null;
  shownEnemies = d.enemies.slice();
  if (!state.swapEnemyMode) wireEnemyDragDrop('#draft-enemy-slots .enemy-drag-card', 'enemyIdx', () => { renderDraftTab(); refreshAnalysisIfOpen(); });

  // Update Compute Button Label
  $('btn-compute-label').textContent = pickedEnemyCount > 0
    ? `Compute ${yh ? yh.name : d.lane + ' Counter'} vs ${pickedEnemyCount}/5 Enemies`
    : `Compute ${yh ? yh.name + ' Build' : 'Best ' + d.lane + ' Meta Picks & Build'}`;

  // Live Enemy Damage Split & 4 Threat Progress Meters
  const threat = analyzeEnemies(d.enemies, d.fed, d.manualThreats);
  const dmgEl = $('enemy-dmg-split');
  if (threat.count === 0) { dmgEl.classList.add('hidden'); dmgEl.innerHTML = ''; }
  else {
    const total = (threat.physical + threat.magic) || 1;
    const physPct = Math.round((threat.physical / total) * 100), magPct = 100 - physPct;
    const lbl = physPct >= 65 ? `HEAVY PHYS (${threat.count}/5)` : (magPct >= 65 ? `HEAVY MAGIC (${threat.count}/5)` : `MIXED DMG (${threat.count}/5)`);
    const tankBar = Math.min(100, Math.round((threat.tanks / 3.5) * 100)), healBar = Math.min(100, Math.round((threat.healing / 5) * 100));
    const ccBar = Math.min(100, Math.round((threat.heavyCC / 3.5) * 100)), burstBar = Math.min(100, Math.round(((threat.physBurst + threat.magicBurst) / 4.0) * 100));
    dmgEl.classList.remove('hidden');
    renderBars(dmgEl, `
      <div class="rounded-xl bg-obsidian/85 border border-slate-800 px-2.5 py-2 space-y-2">
        <div class="space-y-1">
          <div class="flex items-center justify-between text-[11px] font-black"><span class="text-amber-400">${ic('swords')} ${physPct}% PHYS</span><span class="text-slate-300 text-[10px] tracking-wider">${lbl}${threat.suppress ? ' • ' + ic('octagon-x') + ' SUPPRESS' : ''}</span><span class="text-sky-400">${magPct}% MAGIC ${ic('wand-sparkles')}</span></div>
          <div class="w-full h-1.5 rounded-full bg-slate-800 overflow-hidden flex"><div class="h-full bg-gradient-to-r from-amber-500 to-orange-500 transition-all duration-500" data-bar style="width:${physPct}%"></div><div class="h-full bg-gradient-to-r from-sky-400 to-violet-500 transition-all duration-500" data-bar style="width:${magPct}%"></div></div>
        </div>
        <div class="grid grid-cols-4 gap-1.5 text-[10px] font-extrabold">
          ${[['Frontline',tankBar,'bg-amber-400'],['Sustain',healBar,'bg-emerald-400'],['Control',ccBar,'bg-cyan-400'],['Burst',burstBar,'bg-rose-400']].map(([n,pct,col]) => `<div class="space-y-0.5"><div class="flex justify-between text-slate-400"><span>${n}</span><span class="text-champagne">${pct}%</span></div><div class="h-1 rounded-full bg-slate-800 overflow-hidden"><div class="h-full ${col} transition-all duration-500" data-bar style="width:${pct}%"></div></div></div>`).join('')}
        </div>
      </div>
    `);
  }

  const actBadge = $('threats-active-badge');
  if (threat.active.size > 0) { actBadge.textContent = `${threat.active.size} ACTIVE`; actBadge.classList.remove('hidden'); }
  else actBadge.classList.add('hidden');
  $('draft-threats-body').classList.toggle('hidden', !d.threatsOpen);
  $('draft-threat-chevron').textContent = d.threatsOpen ? 'Hide ▴' : 'Show ▾';
  $('draft-threats-body').innerHTML = THREAT_VECTORS.map(t => {
    const isAuto = threat.detected.has(t.key), isManual = d.manualThreats.includes(t.key), on = isAuto || isManual;
    return `<button type="button" data-action="toggle-manual-threat" data-tkey="${t.key}" class="px-2 py-1 rounded-lg border text-[11px] font-extrabold transition flex items-center gap-1 ${on ? (isAuto ? 'bg-rose-500/20 border-rose-500 text-rose-200' : 'bg-hexGold/20 border-hexGold text-hexGold') : 'bg-card border-slate-700/80 text-slate-400 hover:border-slate-500'}">${ic(t.icon)}<span>${t.label}</span>${isAuto ? '<span class="text-[9.5px] px-1 rounded bg-rose-500/30">AUTO</span>' : isManual ? '<span class="text-[9.5px] px-1 rounded bg-hexGold/30">ON</span>' : ''}</button>`;
  }).join('');

  // Hide draft-output if not yet computed!
  if (!state.lastAnalysis) {
    $('draft-output').classList.add('hidden');
  }
  updateDraftQuickNavVisibility();
}
