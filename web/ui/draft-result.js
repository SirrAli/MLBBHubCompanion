// ==================== RENDER COMPUTED OUTPUT (TOP 4 COUNTER-PICKS + SMART BUILD + GAMEPLAN) ====================
const SPARE_TAG_LABELS = { HEAL: 'Anti-heal', MAGIC: 'Magic defense', TANKS: 'Vs tanks', PHYS: 'Vs physical', BOOTS: 'Boots', FLEX: 'Flex' };

function renderDraftOutput(res) {
  const out = $('draft-output');
  const d = state.draft;
  if (!res) { out.classList.add('hidden'); updateDraftQuickNavVisibility(); return; }
  const resultKey = [res.hero.slug, res.lane, ...res.items].join();
  out.classList.toggle('reveal', resultKey !== shownResult);
  shownResult = resultKey;
  out.classList.remove('hidden');

  const pathChips = [
    `<button type="button" data-action="set-build-path" data-path="auto" class="px-2.5 py-1 rounded-xl border text-[11.5px] font-black transition whitespace-nowrap ${d.selectedBuildId === 'auto' ? 'bg-hexFire/25 border-hexFire text-champagne' : 'bg-obsidian border-slate-800 text-slate-400'}">${ic('zap')} Auto Smart</button>`,
    ...res.availablePaths.map((p, i) => `<button type="button" data-action="set-build-path" data-path="${esc(p.id)}" class="px-2.5 py-1 rounded-xl border text-[11.5px] font-black transition whitespace-nowrap ${d.selectedBuildId === p.id ? 'bg-hexGold/25 border-hexGold text-hexGold' : 'bg-obsidian border-slate-800 text-slate-400'}">0${i + 1} ${esc(p.name)}</button>`),
    ...res.customSlots.map((cs, si) => cs ? `<button type="button" data-action="set-build-path" data-path="custom_${si}" class="px-2.5 py-1 rounded-xl border text-[11.5px] font-black transition whitespace-nowrap ${d.selectedBuildId === 'custom_' + si ? 'bg-hexCyan/25 border-hexCyan text-hexCyan' : 'bg-obsidian border-slate-800 text-slate-400'}">${ic('star')} ${esc(cs.label || 'Custom #' + (si+1))}</button>` : '')
  ].join('');

  const comparePaths = [...res.availablePaths, ...res.customSlots.filter(Boolean).map((cs, i) => ({ name: cs.label || `Custom #${i+1}`, items: cs.items }))];
  const gameplan = buildOfflineGameplan(res);
  const altPicks = res.altCounters || [];
  const exclCnt = (d.excludedCounters || []).length;
  const altHeading = res.activeRank === 1
    ? `Next ${altPicks.length} ${d.lane} Counters`
    : `Other ${d.lane} Counters`;

  // 1) #1 ACTIVE HERO BANNER (ALWAYS FIRST AT THE TOP!)
  const heroBannerHtml = state.inGameFocus ? '' : `
    <div id="draft-hero-banner" class="hex-card-cyan rounded-2xl p-3 space-y-2.5 border-hexGold/60">
      ${IS_OVERLAY ? '' : heroArtTag(res.hero, 'banner-art')}
      <div class="relative flex flex-wrap items-center justify-between gap-2">
        <div class="flex items-center gap-2.5 min-w-0">
          <div class="relative shrink-0">
            ${imgTag(heroIcon(res.hero), heroFb(res.hero), 'w-12 h-12 rounded-2xl object-cover border-2 border-hexGold shadow-goldGlow bg-obsidian', res.hero.name)}
            ${res.activeRank ? `<span class="absolute -top-1.5 -left-1.5 px-1.5 py-0.5 rounded-md bg-hexCyan text-obsidian text-[10px] font-black shadow">#${res.activeRank}</span>` : ''}
          </div>
          <div class="min-w-0">
            <div class="flex items-center gap-1.5 flex-wrap">
              <span class="text-sm sm:text-base font-black text-champagne truncate">${esc(res.hero.name)}</span>
              ${res.activeRank === 1 ? `<span class="px-2 py-0.5 rounded-full bg-hexCyan/20 border border-hexCyan/60 text-hexCyan text-[10.5px] font-black uppercase">#1 Best Counter</span>` : ''}
              <span class="tier-${res.hero.tier || 'B'} px-1.5 py-0.5 rounded text-[10.5px] font-black">Tier ${res.hero.tier || 'B'}</span>
            </div>
            <div class="text-[11.5px] text-slate-300 font-semibold truncate">${res.lane} • <span class="text-hexGold font-black">${esc(res.pathName)}</span> • <span class="text-amber-300 font-black">${res.totalCost.toLocaleString()}g</span></div>
          </div>
        </div>
        <div class="flex items-center gap-1.5 flex-wrap">
          ${res.isAutoPicked ? `<button type="button" data-action="lock-counter-pick" data-slug="${res.hero.slug}" title="Lock this hero as Your Hero" class="px-2.5 py-1.5 rounded-xl bg-emerald-500/20 border border-emerald-400/60 text-emerald-200 text-[11px] font-black hover:bg-emerald-400 hover:text-obsidian transition">${ic('lock')} Lock</button><button type="button" data-action="exclude-counter-pick" data-slug="${res.hero.slug}" title="Hero banned/taken? Swap to next counter" class="px-2 py-1.5 rounded-xl bg-rose-500/20 border border-rose-500/50 text-rose-300 text-[11px] font-black hover:bg-rose-500 hover:text-white transition">✕ Taken/Banned</button>` : `<button type="button" data-action="unlock-my-champ" title="Unlock back to AUTO Best Counter" class="px-2 py-1.5 rounded-xl bg-obsidian border border-hexCyan/55 text-hexCyan text-[11px] font-black hover:bg-hexCyan hover:text-obsidian transition">${ic('lock-open')} Unlock</button>`}
          <button type="button" data-action="copy-current-build" class="px-2 py-1.5 rounded-xl bg-obsidian border border-slate-700 text-slate-300 hover:border-hexGold text-[11px] font-black">${ic('clipboard-copy')} Copy</button>
          ${comparePaths.length > 1 ? `<button type="button" data-action="toggle-draft-compare" class="px-2 py-1.5 rounded-xl bg-obsidian border border-slate-700 text-slate-300 hover:border-hexGold text-[11px] font-black">${ic('scale')} Compare</button>` : ''}
          <button type="button" data-action="open-editor" data-slug="${res.hero.slug}" class="px-2.5 py-1.5 rounded-xl bg-cardLight border border-hexCyan/50 text-hexCyan text-[11.5px] font-black hover:bg-hexCyan hover:text-obsidian transition">${ic('pencil')} Loadouts (3)</button>
          <button type="button" data-action="open-guide" data-slug="${res.hero.slug}" class="overlay-hide px-2.5 py-1.5 rounded-xl bg-obsidian border border-hexGold/50 text-hexGold text-[11.5px] font-black">Guide ↗</button>
          <button type="button" data-action="pin-current-hud" class="btn-fire-shimmer px-2.5 py-1.5 rounded-xl btn-gold text-obsidian text-[11.5px] font-black">${ic('pin')} Pin HUD</button>
        </div>
      </div>
      ${res.activeCounterMeta ? whyBox(res.activeCounterMeta, state.whyOpen) : ''}
    </div>
  `;

  // 2) TOP 4 ALTERNATIVE COUNTER PICKS — COLLAPSIBLE + INDIVIDUAL RESTORE CHIPS!
  const exclChipsHtml = exclCnt ? `
    <div class="flex items-center gap-1.5 flex-wrap pt-1 border-t border-slate-800/80">
      <span class="text-[10.5px] font-black uppercase text-rose-300">Excluded:</span>
      ${(d.excludedCounters || []).map(sl => `<button type="button" data-action="restore-counter-pick" data-slug="${sl}" title="Tap to restore" class="px-2 py-0.5 rounded-lg bg-rose-500/15 border border-rose-500/45 text-rose-200 hover:bg-rose-500/30 text-[10.5px] font-bold">${esc(getHero(sl)?.name || sl)} ↺</button>`).join('')}
      <button type="button" data-action="reset-excluded-counters" class="ml-auto px-2 py-0.5 rounded-lg bg-obsidian border border-slate-700 text-slate-300 hover:text-white text-[10.5px] font-black">Restore All</button>
    </div>` : '';

  const countersHtml = (!state.inGameFocus && (altPicks.length || exclCnt)) ? (d.countersCollapsed ? `
    <button type="button" id="draft-counters-section" data-action="toggle-draft-counters" class="w-full hex-card rounded-2xl px-3 py-2 border-emerald-500/35 hover:border-hexGold flex items-center justify-between gap-2 text-left transition">
      <div class="flex items-center gap-2 min-w-0">
        <span class="text-[12px] font-black uppercase text-emerald-400 whitespace-nowrap">${ic('crosshair')} Next ${altPicks.length} Counters</span>
        <div class="flex items-center gap-1 overflow-hidden">${altPicks.map(r => imgTag(heroIcon(r.hero), heroFb(r.hero), 'w-6 h-6 rounded-md object-cover border border-slate-700', r.hero.name)).join('')}</div>
      </div>
      <span class="text-[11px] font-black text-hexCyan shrink-0">Show ▾</span>
    </button>` : `
    <div id="draft-counters-section" class="hex-card rounded-2xl p-3 space-y-2 border-emerald-500/35">
      <div class="flex items-center justify-between flex-wrap gap-2">
        <span class="text-[12px] font-black uppercase tracking-wide text-emerald-400">${ic('crosshair')} ${esc(altHeading)} ${d.poolOnly ? '• ★ My Pool' : ''}</span>
        <button type="button" data-action="toggle-draft-counters" class="px-2 py-0.5 rounded-lg bg-obsidian border border-slate-700 text-slate-300 hover:text-hexGold text-[10.5px] font-black">Hide ▴</button>
      </div>
      <div class="text-[11px] text-slate-400">Tap a hero to lock it, or ✕ if it is taken or banned.</div>
      <div id="draft-counters-grid" class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
        ${altPicks.map(r => `
          <div data-action="pick-counter-rec" data-slug="${r.hero.slug}" class="relative cursor-pointer rounded-xl p-2 pr-7 flex items-center gap-2 border bg-obsidian/90 border-slate-800 hover:border-hexGold transition">
            <button type="button" data-action="exclude-counter-pick" data-slug="${r.hero.slug}" title="Mark Taken / Banned" class="absolute top-1.5 right-1.5 w-5 h-5 rounded-md bg-card border border-slate-700 hover:border-rose-400 text-[10.5px] text-slate-400 hover:text-rose-300 font-black grid place-items-center z-10">✕</button>
            <div class="relative shrink-0">
              ${imgTag(heroIcon(r.hero), heroFb(r.hero), 'w-10 h-10 rounded-xl object-cover border border-slate-700', r.hero.name)}
              <span class="absolute -top-1.5 -left-1.5 px-1 rounded bg-hexGold text-obsidian text-[10px] font-black">#${r.rank}</span>
            </div>
            <div class="min-w-0 flex-1">
              <div class="flex items-center gap-1">
                <span class="text-xs font-black text-champagne truncate">${esc(r.hero.name)}</span>
                ${isFav(r.hero.slug) ? '<span class="text-hexGold text-[11px]">★</span>' : ''}
                <span class="tier-${r.hero.tier || 'B'} px-1 rounded text-[9.5px] font-black">${r.hero.tier || 'B'}</span>
              </div>
              ${whyLine(r)}
            </div>
          </div>
        `).join('')}
      </div>
      ${exclChipsHtml}
    </div>
  `) : '';

  // 3) EMBLEM + TALENTS + SPELL SECTION (1-TAP COLLAPSIBLE!)
  const emblemHtml = state.inGameFocus ? '' : (d.emblemCollapsed ? `
    <button type="button" id="draft-emblem-section" data-action="toggle-draft-emblem" class="w-full hex-card rounded-2xl px-3 py-2 border-hexGold/35 hover:border-hexCyan flex items-center justify-between gap-2 text-left transition">
      <div class="flex items-center gap-2 min-w-0">
        <span class="text-[12px] font-black uppercase text-hexGold whitespace-nowrap">${ic('gem')} Emblem &amp; Spell</span>
        <div class="flex items-center gap-1">
          ${res.emblem ? imgTag(emblemIcon(res.emblem.slug), emblemFb(res.emblem.slug), 'w-6 h-6 rounded-md bg-obsidian', res.emblem.name) : ''}
          ${(res.emblem?.talents || []).map(t => imgTag(talentIcon(t.slug), talentFb(t.slug), 'w-5 h-5 rounded bg-obsidian', t.name)).join('')}
          ${res.spell ? imgTag(spellIcon(res.spell.slug), spellFb(res.spell.slug), 'w-6 h-6 rounded-md bg-obsidian ml-1 border border-hexGold/50', res.spell.name) : ''}
        </div>
      </div>
      <span class="text-[11px] font-black text-hexCyan shrink-0">Show ▾</span>
    </button>` : `
    <div id="draft-emblem-section" class="hex-card rounded-2xl p-3 space-y-2">
      <div class="flex items-center justify-between">
        <span class="text-[11.5px] font-black uppercase tracking-wider text-hexGold">${ic('gem')} Emblem, 3 Talents &amp; Battle Spell</span>
        <button type="button" data-action="toggle-draft-emblem" class="px-2 py-0.5 rounded-lg bg-obsidian border border-slate-700 text-slate-300 hover:text-hexGold text-[10.5px] font-black">Hide ▴</button>
      </div>
      <div id="draft-emblem-grid" class="grid grid-cols-1 sm:grid-cols-12 gap-2">
        <div class="sm:col-span-5 rounded-xl bg-obsidian/85 border border-slate-800 p-2.5 flex items-center justify-between gap-2">
          <div class="flex items-center gap-2 min-w-0">
            ${res.emblem ? imgTag(emblemIcon(res.emblem.slug), emblemFb(res.emblem.slug), 'w-9 h-9 rounded-lg bg-cardLight shrink-0', res.emblem.name) : ''}
            <div class="min-w-0"><div class="text-[10px] font-black uppercase text-slate-400">Emblem</div><div class="text-xs font-black text-champagne truncate">${esc(res.emblem ? res.emblem.name : 'Custom')}</div></div>
          </div>
          <div class="flex items-center gap-2 shrink-0 pl-2 border-l border-slate-800">
            ${res.spell ? imgTag(spellIcon(res.spell.slug), spellFb(res.spell.slug), 'w-9 h-9 rounded-lg bg-cardLight', res.spell.name) : ''}
            <div><div class="text-[10px] font-black uppercase text-slate-400">Spell</div><div class="text-xs font-black text-hexGold">${esc(res.spell ? res.spell.name : 'Flicker')}</div>${res.loadoutSwaps.spell ? `<div class="text-[10px] font-bold text-slate-400">instead of ${esc(res.loadoutSwaps.spell.from)}</div>` : ''}${res.blessing ? `<div class="text-[10px] font-bold text-hexCyan">+ ${esc(res.blessing.name)}</div>` : ''}</div>
          </div>
        </div>
        <div class="sm:col-span-7 grid grid-cols-3 gap-1.5">
          ${(res.emblem?.talents || []).map((t, ti) => { const sw = res.loadoutSwaps.talents.find(c => c.slot === ti); return `<div class="rounded-xl bg-obsidian/85 border ${sw ? 'border-hexGold' : 'border-slate-800'} p-2 flex items-center gap-1.5">${imgTag(talentIcon(t.slug), talentFb(t.slug), 'w-7 h-7 rounded-lg bg-cardLight shrink-0', t.name)}<div class="min-w-0"><div class="text-[10px] font-black uppercase ${t.bucket === 'core' ? 'text-hexGold' : 'text-slate-500'}">${t.bucket === 'core' ? 'Core' : 'Tier ' + (ti+1)}</div><div class="text-[11px] font-extrabold text-champagne truncate">${esc(t.name)}</div>${sw ? `<div class="text-[10px] font-bold text-slate-400 truncate">instead of ${esc(sw.from)}</div>` : ''}</div></div>`; }).join('')}
        </div>
      </div>
    </div>
  `);

  // 4) 6-ITEM DYNAMIC COUNTER-BUILD SECTION
  const buildHtml = `
    <div id="draft-build-section" class="hex-card rounded-2xl p-3 space-y-2.5 border-hexGold/45">
      <div class="flex items-center justify-between gap-2 flex-wrap">
        <span class="text-[12px] font-black uppercase tracking-wider text-hexGold">${ic('shield')} 6-Item Counter Build • ${esc(res.hero.name)} (${res.totalCost.toLocaleString()}g)</span>
        ${res.buildConfidence ? `<span class="build-conf">${confidenceChip(res.buildConfidence.confidence)}<span class="why-basis">${esc(res.buildConfidence.basis)}</span></span>` : ''}
        ${state.inGameFocus ? `<button type="button" data-action="pin-current-hud" class="btn-fire-shimmer px-2.5 py-1 rounded-lg btn-gold text-obsidian text-[11px] font-black">${ic('pin')} Pin HUD</button>` : ''}
      </div>
      <div class="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">${pathChips}</div>
      ${res.notes ? `<div class="text-[12px] text-slate-300 bg-obsidian/70 border border-slate-800 rounded-xl px-3 py-2 leading-relaxed">${esc(res.notes)}</div>` : ''}
      ${d.compareOpen && comparePaths.length > 1 ? renderBuildComparisonTable(comparePaths) : ''}
      <div id="draft-build-grid" class="grid grid-cols-3 sm:grid-cols-6 gap-2">
        ${res.items.map((slug, idx) => {
          const it = getItem(slug), isSw = res.swappedIdx.has(idx), isPro = res.proPicks.some(p => p.item === slug), isCore = res.fixed.includes(slug);
          return `
            <div data-action="inspect-item" data-slug="${slug}" data-slot="${idx}" style="--slot-i:${idx}" class="slot-pop-in cursor-pointer relative rounded-xl bg-obsidian/90 border ${isSw ? 'border-hexGold bg-hexGold/10 shadow-goldGlow' : isCore ? 'border-hexCyan/45' : 'border-slate-800'} p-2 flex flex-col items-center text-center gap-1 hover:border-hexFire transition">
              ${isSw ? `<span class="absolute top-1 right-1 px-1 rounded bg-hexGold text-obsidian text-[9.5px] font-black">SWAP</span>` : isPro ? `<span class="absolute top-1 right-1 px-1 rounded bg-slate-700 text-slate-200 text-[9.5px] font-black">PRO</span>` : isCore ? `<span class="absolute top-1 right-1 px-1 rounded bg-hexCyan/25 text-hexCyan text-[9.5px] font-black">CORE</span>` : ''}
              <span class="absolute top-1 left-1.5 text-[10px] font-black text-slate-500">#${idx + 1}</span>
              ${imgTag(itemIcon(slug), itemFb(slug), 'w-11 h-11 rounded-full object-cover bg-cardLight mt-1', it ? it.name : slug)}
              <div class="text-[11px] font-extrabold text-champagne leading-tight line-clamp-2 min-h-[24px]">${esc(it ? it.name : slug)}</div>
              <div class="text-[10px] text-hexGold font-bold">${it ? it.cost + 'g' : ''}</div>
              ${itemWhy(res.itemReasons[idx])}
            </div>
          `;
        }).join('')}
      </div>
    </div>
  `;

  // 4B) COLLAPSIBLE SKILL ORDER CARD IN DRAFT (WRF v4.7.0 PARITY!)
  const rawSkOrderHtml = renderSkillOrderCard(res.hero);
  let draftSkillsHtml = '';
  if (rawSkOrderHtml) {
    if (d.skillsCollapsed) {
      const skList = (res.hero.skills?.list || []).filter(s => s.type !== 'Passive').slice(0, 3);
      draftSkillsHtml = `
        <button type="button" id="draft-skills-section" data-action="toggle-draft-skills" class="w-full hex-card rounded-2xl px-3 py-2 border-hexCyan/35 hover:border-hexGold flex items-center justify-between gap-2 text-left transition">
          <div class="flex items-center gap-2 min-w-0">
            <span class="text-[12px] font-black uppercase text-hexGold whitespace-nowrap">${ic('zap')} Skill Order</span>
            <div class="flex items-center gap-1">${skList.map(s => imgTag(skillIcon(s), skillFb(s), 'w-6 h-6 rounded-md border border-slate-700 object-cover', s.name)).join('')}</div>
          </div>
          <span class="text-[11px] font-black text-hexCyan shrink-0">Show ▾</span>
        </button>`;
    } else {
      draftSkillsHtml = `<div id="draft-skills-section" class="space-y-1"><div class="flex justify-end"><button type="button" data-action="toggle-draft-skills" class="px-2 py-0.5 rounded-lg bg-obsidian border border-slate-700 text-slate-300 hover:text-hexGold text-[10.5px] font-black">Hide ▴</button></div>${rawSkOrderHtml}</div>`;
    }
  }

  // 5) SPARE ITEMS: what to swap in when the match asks for it, and which item of the build above goes
  const spareCard = (slug, name, tag, title, text, applied, replace = '') => `
            <div class="rounded-xl bg-obsidian/85 border ${applied ? 'border-hexGold bg-hexGold/10 shadow-goldGlow' : 'border-slate-800 hover:border-hexCyan'} p-2 flex items-start gap-2 transition">
              <button type="button" data-action="inspect-item" data-slug="${slug}" class="shrink-0">${imgTag(itemIcon(slug), itemFb(slug), 'w-9 h-9 rounded-full object-cover bg-cardLight', name)}</button>
              <div class="min-w-0 flex-1 space-y-1">
                <div class="flex items-center gap-1.5"><span class="text-[12px] font-black text-champagne truncate">${esc(name)}</span><span class="spare-tag spare-${tag}">${SPARE_TAG_LABELS[tag]}</span></div>
                <div class="text-[11px] font-extrabold text-hexCyan leading-snug">${esc(title)}</div>
                ${text ? `<div class="text-[11px] text-slate-300 leading-snug">${esc(text)}</div>` : ''}
                <button type="button" data-action="${applied ? 'clear-spare-swap' : 'apply-spare-swap'}" data-slug="${slug}" data-replace="${replace}" class="px-2 py-0.5 rounded-lg text-[10.5px] font-black transition ${applied ? 'bg-hexGold text-obsidian' : 'bg-hexCyan/15 border border-hexCyan/50 text-hexCyan hover:bg-hexCyan hover:text-obsidian'}">${applied ? '✓ Applied (Undo)' : '⇄ Apply Swap'}</button>
              </div>
            </div>`;
  const spareHtml = res.spareItems.length || res.appliedSpares.length ? `
    <div id="draft-spare-section" class="hex-card rounded-2xl p-3 space-y-2">
      <div class="flex items-center justify-between gap-2">
        <span class="text-[11.5px] font-black uppercase tracking-wider text-hexCyan">${ic('refresh-cw')} Spare Items (1-Tap Apply)</span>
        ${res.appliedSpares.length ? `<button type="button" data-action="clear-spare-swap" class="px-2 py-0.5 rounded-lg bg-rose-500/20 border border-rose-500/45 text-rose-300 text-[10.5px] font-black">↺ Undo Swap</button>` : ''}
      </div>
      <div id="draft-spare-grid" class="grid grid-cols-1 sm:grid-cols-3 gap-2">
        ${res.appliedSpares.map(slug => spareCard(slug, getItem(slug).name, spareTag(slug), 'You swapped it in', '', true)).join('')}
        ${res.spareItems.map(fx => spareCard(fx.item, fx.itemName, fx.tag, `Swap out ${fx.replaceName}`, fx.trigger, false, fx.replace)).join('')}
      </div>
    </div>
  ` : '';

  // 6) APPLIED COUNTER LOGIC & LIVE MATCHUP COACHING SECTION
  const logicHtml = (res.reasons.length || res.liveMatchups.length) ? `
    <div id="draft-logic-section" class="hex-card rounded-2xl p-3 space-y-2.5">
      ${res.reasons.length ? `<div class="space-y-1"><div class="text-[11.5px] font-black uppercase tracking-wider text-hexGold">${ic('zap')} Applied Counter Logic</div>${res.reasons.map(r => `<div class="text-[12px] font-semibold px-2.5 py-1.5 rounded-r-xl border-l-[3px] ${r.safe ? 'border-hexCyan bg-hexCyan/10 text-sky-100' : 'border-hexGold bg-hexGold/10 text-amber-50'}">${esc(r.text.replace(/^[^\w]+/, ''))}</div>`).join('')}</div>` : ''}
      ${res.liveMatchups.length ? `<div class="space-y-1.5"><div class="text-[11.5px] font-black uppercase tracking-wider text-hexCyan">${ic('brain')} Live Matchup Coaching</div><div class="grid grid-cols-1 sm:grid-cols-2 gap-2">${res.liveMatchups.map(m => `<div class="rounded-xl bg-obsidian/85 border ${m.kind === 'weak' ? 'border-rose-500/45' : 'border-emerald-500/45'} p-2.5 space-y-1"><div class="flex items-center justify-between gap-2"><div class="flex items-center gap-2">${imgTag(heroIcon(m.enemy), heroFb(m.enemy), 'w-7 h-7 rounded-lg object-cover', m.enemy.name)}<span class="text-xs font-black text-champagne">vs ${esc(m.enemy.name)} <span class="text-[10.5px] text-slate-400">(${m.enemyLane})</span></span>${m.isMirror ? '<span class="px-1 rounded bg-hexCyan/20 text-hexCyan text-[9.5px] font-black">MIRROR</span>' : ''}</div><span class="px-1.5 py-0.5 rounded text-[10.5px] font-black ${m.kind === 'weak' ? 'bg-rose-500/20 text-rose-300' : 'bg-emerald-500/20 text-emerald-300'}">${m.kind === 'weak' ? ic('triangle-alert') + ' THREAT' : ic('swords') + ' FAVORED'} ${m.src === 'data' ? `+${m.adv.toFixed(1)}%` : ''}</span></div><div>${sourceTag({ data: 'games', guide: 'guide', est: 'estimate' }[m.src])}</div><div class="text-[11.5px] text-slate-300 leading-snug">${esc(m.tip)}</div>${m.dur?.early ? `<div class="text-[10.5px] font-bold text-slate-400">Early ${Math.round(m.dur.early*100)}% • Mid ${Math.round(m.dur.mid*100)}% • Late ${Math.round(m.dur.late*100)}%</div>` : ''}</div>`).join('')}</div></div>` : ''}
    </div>
  ` : '';

  // 7) TACTICAL MATCH GAMEPLAN SECTION
  const gameplanHtml = `
    <div id="draft-gameplan-section" class="hex-card rounded-2xl p-3 space-y-1.5 border-hexCyan/35">
      <div class="text-[11.5px] font-black uppercase tracking-wider text-hexCyan">${ic('compass')} Tactical Match Gameplan (Early / Mid / Late)</div>
      <div class="grid grid-cols-1 sm:grid-cols-3 gap-2 text-[11.5px]">
        <div class="rounded-lg bg-obsidian/80 border border-slate-800 p-2"><div class="font-black text-emerald-400 text-[10.5px] uppercase mb-0.5">01 Early &amp; First Turtle</div><div class="text-slate-300 leading-snug">${esc(gameplan.early)}</div></div>
        <div class="rounded-lg bg-obsidian/80 border border-slate-800 p-2"><div class="font-black text-hexGold text-[10.5px] uppercase mb-0.5">02 Mid Rotations</div><div class="text-slate-300 leading-snug">${esc(gameplan.mid)}</div></div>
        <div class="rounded-lg bg-obsidian/80 border border-slate-800 p-2"><div class="font-black text-hexFire text-[10.5px] uppercase mb-0.5">03 Late &amp; Lord Fight</div><div class="text-slate-300 leading-snug">${esc(gameplan.late)}</div></div>
      </div>
    </div>
  `;

  // Exact WRF Section Ordering:
  // - In-Game Focus: 6-Item Build + Logic + Spare + Gameplan at the top
  // - Pre-Game Auto (#1 Counter): #1 Hero Banner -> Next 4 Counter Picks (#2-#5) -> Emblem/Spell -> 6-Item Build -> Spare -> Logic -> Gameplan
  // - Pre-Game Locked Hero: Hero Banner -> Emblem/Spell -> 6-Item Build -> 4 Other Counter Picks -> Spare -> Logic -> Gameplan
  out.innerHTML = state.inGameFocus
    ? (buildHtml + draftSkillsHtml + logicHtml + spareHtml + gameplanHtml)
    : (res.isAutoPicked
        ? (heroBannerHtml + countersHtml + emblemHtml + buildHtml + draftSkillsHtml + spareHtml + logicHtml + gameplanHtml)
        : (heroBannerHtml + emblemHtml + buildHtml + draftSkillsHtml + countersHtml + spareHtml + logicHtml + gameplanHtml));

  updateDraftQuickNavVisibility();
}
