// ==================== TABS 3–8 RENDERERS ====================
function renderHeroTiersTab() {
  if (!state.db) return;
  const f = state.tierFilter;
  $('btn-tier-glory').innerHTML = f.glory ? ic('trophy') + ' Mythical Glory+' : ic('globe') + ' All Ranks';
  $('tier-lane-filters').innerHTML = ['All', ...LANES].map(l => `<button type="button" data-action="set-tier-lane" data-lane="${l}" class="px-2.5 py-1 rounded-xl border text-[12px] font-extrabold whitespace-nowrap flex items-center gap-1.5 ${f.lane === l ? 'bg-hexCyan/20 border-hexCyan text-champagne' : 'bg-obsidian border-slate-800 text-slate-400'}">${laneMedallion(l, f.lane === l, 'w-5 h-5')}<span>${l}</span></button>`).join('');
  const groups = { S:[], A:[], B:[], C:[], D:[] };
  state.db.heroes.filter(h => f.lane === 'All' || getHeroLanes(h).includes(f.lane)).forEach(h => {
    let t = h.tier || 'B';
    if (f.glory) { const sc = getGloryWR(h) + getRankStat(h,'Ban Rate','mythical_glory') * 0.08; t = sc >= 55.5 ? 'S' : sc >= 52 ? 'A' : sc >= 49.5 ? 'B' : sc >= 47.5 ? 'C' : 'D'; }
    (groups[t] || groups.B).push(h);
  });
  $('tier-list-body').innerHTML = ['S','A','B','C','D'].map(t => {
    const arr = groups[t].sort((a, b) => f.glory ? getGloryWR(b) - getGloryWR(a) : Number(b.winRate || 0) - Number(a.winRate || 0));
    if (!arr.length) return '';
    return `<div class="hex-card rounded-2xl p-3 space-y-2"><div class="flex items-center justify-between"><span class="tier-${t} px-2.5 py-0.5 rounded-lg text-xs font-black">${t} TIER</span><span class="text-[12px] font-bold text-slate-400">${arr.length} Heroes</span></div><div class="grid grid-cols-4 sm:grid-cols-7 md:grid-cols-9 gap-2">${arr.map(h => `<div data-action="open-guide" data-slug="${h.slug}" class="cursor-pointer rounded-xl bg-obsidian/90 border border-slate-800 hover:border-hexGold p-1.5 text-center transition">${imgTag(heroIcon(h), heroFb(h), 'w-full aspect-square rounded-lg object-cover bg-cardLight', h.name)}<div class="text-[11px] font-extrabold text-champagne truncate mt-1">${esc(h.name)}</div><div class="text-[10.5px] font-black ${(f.glory ? getGloryWR(h) : Number(h.winRate||50)) >= 50 ? 'text-emerald-400' : 'text-rose-400'}">${(f.glory ? getGloryWR(h) : Number(h.winRate||50)).toFixed(1)}%</div></div>`).join('')}</div></div>`;
  }).join('');
}

function renderItemsTab() {
  if (!state.db) return;
  const f = state.itemFilter;
  $('btn-items-view-mode').innerHTML = f.tierView ? ic('clipboard-copy') + ' Grid View' : ic('crown') + ' Tier View';
  const cats = ['All','Attack','Magic','Defense','Movement','Roaming','Jungling'];
  $('items-cat-filters').innerHTML = cats.map(c => `<button type="button" data-action="set-item-cat" data-cat="${c}" class="px-3 py-1 rounded-xl border text-[12px] font-extrabold whitespace-nowrap ${f.cat === c ? 'bg-hexFire/20 border-hexFire text-champagne' : 'bg-obsidian border-slate-800 text-slate-400'}">${c}</button>`).join('');
  const list = state.db.items.filter(it => (f.cat === 'All' || (it.categories || []).includes(f.cat)) && (!f.q || it.name.toLowerCase().includes(f.q) || (it.searchText || '').toLowerCase().includes(f.q))).sort((a, b) => (state.itemUsageMap.get(b.slug)?.length || 0) - (state.itemUsageMap.get(a.slug)?.length || 0) || b.tier - a.tier || b.cost - a.cost);
  if (f.tierView) {
    $('items-grid').classList.add('hidden'); $('items-tier-board').classList.remove('hidden');
    const t3 = list.filter(it => it.tier >= 3), maxUse = Math.max(1, ...t3.map(it => state.itemUsageMap.get(it.slug)?.length || 0));
    const groups = { S:[], A:[], B:[], C:[] };
    t3.forEach(it => { const r = (state.itemUsageMap.get(it.slug)?.length || 0) / maxUse; (r >= 0.55 ? groups.S : r >= 0.25 ? groups.A : r >= 0.08 ? groups.B : groups.C).push(it); });
    $('items-tier-board').innerHTML = ['S','A','B','C'].map(t => groups[t].length ? `<div class="hex-card rounded-2xl p-3 space-y-2"><div class="flex items-center justify-between"><span class="tier-${t} px-2.5 py-0.5 rounded-lg text-xs font-black">${t} META TIER</span><span class="text-[11px] text-slate-400 font-bold">${groups[t].length} Items</span></div><div class="grid grid-cols-4 sm:grid-cols-7 md:grid-cols-9 gap-2">${groups[t].map(it => `<div data-action="inspect-item" data-slug="${it.slug}" class="cursor-pointer rounded-xl bg-obsidian/90 border border-slate-800 hover:border-hexGold p-1.5 text-center">${imgTag(itemIcon(it.slug), itemFb(it.slug), 'w-11 h-11 rounded-full mx-auto object-cover bg-cardLight', it.name)}<div class="text-[10.5px] font-extrabold text-champagne truncate mt-1">${esc(it.name)}</div><div class="text-[10px] text-hexGold font-bold">${it.cost}g</div></div>`).join('')}</div></div>` : '').join('');
  } else {
    $('items-tier-board').classList.add('hidden'); $('items-grid').classList.remove('hidden');
    $('items-grid').innerHTML = list.map(it => { const stats = Object.entries(it.stats || {}).map(statText).join(' • '), used = state.itemUsageMap.get(it.slug)?.length || 0; return `<div data-action="inspect-item" data-slug="${it.slug}" class="cursor-pointer hex-card hex-card-hover rounded-2xl p-2.5 flex items-start gap-2.5">${imgTag(itemIcon(it.slug), itemFb(it.slug), 'w-12 h-12 rounded-full object-cover border border-hexGold/45 bg-obsidian shrink-0', it.name)}<div class="min-w-0 flex-1"><div class="flex items-center justify-between gap-1"><span class="font-black text-xs text-champagne truncate">${esc(it.name)}</span><span class="text-[11.5px] font-black text-hexGold shrink-0">${it.cost}g</span></div><div class="text-[11px] font-bold text-hexCyan truncate">${esc(stats || (it.categories || []).join(', '))}</div>${it.ability ? `<div class="text-[11px] font-extrabold text-amber-300 mt-0.5">${esc(it.ability.kind || 'Passive')}: ${esc(it.ability.name)}</div>` : ''}<div class="text-[10.5px] text-slate-400 truncate">${esc(it.shortTag || '')}${used ? ` • Built on ${used} heroes` : ''}</div></div></div>`; }).join('');
  }
}

function renderEmblemsTab() {
  if (!state.db) return;
  const sub = state.emblemSubTab;
  $('emblems-sub-filters').innerHTML = [['all','All'],['emblems',ic('shield') + ' Emblems'],['talents',ic('gem') + ' Talents'],['spells',ic('zap') + ' Spells'],['blessings',ic('footprints') + ' Blessings']].map(([k, lbl]) => `<button type="button" data-action="set-emblem-sub" data-sub="${k}" class="px-2.5 py-1 rounded-xl border text-[11.5px] font-black whitespace-nowrap ${sub === k ? 'bg-hexCyan/20 border-hexCyan text-hexCyan' : 'bg-obsidian border-slate-800 text-slate-400'}">${lbl}</button>`).join('');
  let html = '';
  if (sub === 'all' || sub === 'emblems') html += `<div class="hex-card rounded-2xl p-3 space-y-2"><div class="text-xs font-black uppercase text-hexGold">${ic('shield')} 7 Emblem Sets</div><div class="grid grid-cols-2 sm:grid-cols-4 gap-2">${(state.db.emblems || []).map(em => `<div data-action="inspect-codex" data-kind="emblem" data-slug="${em.slug}" class="cursor-pointer rounded-xl bg-obsidian/90 border border-slate-800 hover:border-hexGold p-2.5 flex items-center gap-2.5">${imgTag(emblemIcon(em.slug), emblemFb(em.slug), 'w-10 h-10 rounded-xl bg-cardLight shrink-0', em.name)}<div class="min-w-0"><div class="text-xs font-black text-champagne truncate">${esc(em.name)}</div><div class="text-[11px] text-hexCyan font-bold">${state.emblemUsageMap.get(em.slug)?.length || 0} heroes use it</div></div></div>`).join('')}</div></div>`;
  if (sub === 'all' || sub === 'talents') {
    const coreT = (state.db.talents || []).filter(t => t.bucket === 'core'), stdT = (state.db.talents || []).filter(t => t.bucket !== 'core');
    html += `<div class="hex-card rounded-2xl p-3 space-y-2.5"><div class="text-xs font-black uppercase text-hexCyan">${ic('gem')} Core &amp; Standard Talents</div><div class="grid grid-cols-2 sm:grid-cols-4 gap-2">${[...coreT, ...stdT].map(t => `<div data-action="inspect-codex" data-kind="talent" data-slug="${t.slug}" class="cursor-pointer rounded-xl bg-obsidian/90 border ${t.bucket === 'core' ? 'border-hexGold/45' : 'border-slate-800'} hover:border-hexCyan p-2 flex items-center gap-2">${imgTag(talentIcon(t.slug), talentFb(t.slug), 'w-9 h-9 rounded-lg bg-cardLight shrink-0', t.name)}<div class="min-w-0"><div class="text-[12px] font-black text-champagne truncate">${esc(t.name)}</div><div class="text-[10.5px] ${t.bucket === 'core' ? 'text-hexGold' : 'text-slate-400'} font-bold">${t.bucket === 'core' ? 'CORE' : 'Tier 1/2'} • ${state.talentUsageMap.get(t.slug)?.length || 0} heroes</div></div></div>`).join('')}</div></div>`;
  }
  if (sub === 'all' || sub === 'spells') html += `<div class="hex-card rounded-2xl p-3 space-y-2"><div class="text-xs font-black uppercase text-hexFire">${ic('zap')} 12 Battle Spells</div><div class="grid grid-cols-1 sm:grid-cols-3 gap-2">${(state.db.spells || []).map(sp => `<div data-action="inspect-codex" data-kind="spell" data-slug="${sp.slug}" class="cursor-pointer rounded-xl bg-obsidian/90 border border-slate-800 hover:border-hexFire p-2.5 flex items-start gap-2.5">${imgTag(spellIcon(sp.slug), spellFb(sp.slug), 'w-10 h-10 rounded-xl bg-cardLight shrink-0', sp.name)}<div class="min-w-0"><div class="flex items-center justify-between"><span class="text-xs font-black text-champagne">${esc(sp.name)}</span><span class="text-[10.5px] text-hexGold font-bold">${state.spellUsageMap.get(sp.slug)?.length || 0} heroes</span></div><div class="text-[11px] text-slate-400 leading-snug mt-0.5">${esc(SPELL_DESCS[sp.slug] || '')}</div></div></div>`).join('')}</div></div>`;
  if (sub === 'all' || sub === 'blessings') html += `<div class="hex-card rounded-2xl p-3 space-y-2"><div class="text-xs font-black uppercase text-emerald-400">${ic('footprints')} Jungle &amp; Roam Boots Blessings</div><div class="grid grid-cols-1 sm:grid-cols-2 gap-2">${[...JUNGLE_BLESSINGS, ...ROAM_BLESSINGS].map(bl => `<div data-action="inspect-item" data-slug="${bl.slug}" class="cursor-pointer rounded-xl bg-obsidian/90 border border-slate-800 hover:border-emerald-400 p-2.5 flex items-start gap-2.5">${imgTag(itemIcon(bl.slug), itemFb(bl.slug), 'w-10 h-10 rounded-full bg-cardLight shrink-0', bl.name)}<div><div class="text-xs font-black text-champagne">${esc(bl.name)}</div><div class="text-[11.5px] text-slate-400 leading-snug mt-0.5">${esc(bl.desc)}</div></div></div>`).join('')}</div></div>`;
  $('emblems-codex-body').innerHTML = html;
}

function renderStatsTab() {
  if (!state.db) return;
  const f = state.statsFilter;
  $('stats-metric-pills').innerHTML = ['Win Rate','Pick Rate','Ban Rate'].map(m => `<button type="button" data-action="set-chart-metric" data-metric="${m}" class="px-2.5 py-1 rounded-lg border text-[11px] font-black ${f.chartMetric === m ? 'bg-hexCyan/20 border-hexCyan text-hexCyan' : 'bg-obsidian border-slate-800 text-slate-400'}">${m.replace(' Rate','')}</button>`).join('');
  f.compareSlugs = f.compareSlugs.filter(s => getHero(s)).slice(0, 6);
  $('stats-compare-chips').innerHTML = f.compareSlugs.map((slug, idx) => { const h = getHero(slug), col = CHART_COLORS[idx % CHART_COLORS.length]; return `<span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-obsidian border border-slate-700 text-[12px] font-black text-champagne"><span class="w-2.5 h-2.5 rounded-full" style="background:${col}"></span><span>${esc(h.name)}</span><button type="button" data-action="toggle-compare-hero" data-slug="${slug}" class="text-slate-400 hover:text-rose-400">✕</button></span>`; }).join('') || `<span class="text-[12px] text-slate-400">Tap <strong>+</strong> on any row below to plot heroes on the curve!</span>`;
  const series = f.compareSlugs.map((slug, idx) => { const h = getHero(slug); return { label: h.name, color: CHART_COLORS[idx % CHART_COLORS.length], pts: RANK_BRACKETS.map(b => getRankStat(h, f.chartMetric, b.key)) }; });
  $('stats-chart-wrap').innerHTML = series.length ? buildSvgLineChart(RANK_BRACKETS.map(b => b.label), series) : `<div class="py-8 text-center text-xs text-slate-400">Select heroes below to compare ${esc(f.chartMetric)} across rank brackets.</div>`;
  const ranks = [['all','All'],['epic','Epic'],['legend','Legend'],['mythic','Mythic'],['mythical_honor','Honor'],['mythical_glory','Glory+']];
  $('stats-rank-pills').innerHTML = ranks.map(([k, lbl]) => `<button type="button" data-action="set-stats-rank" data-rank="${k}" class="px-2.5 py-1 rounded-lg border text-[11px] font-black whitespace-nowrap ${f.rank === k ? 'bg-hexGold/20 border-hexGold text-hexGold' : 'bg-obsidian border-slate-800 text-slate-400'}">${lbl}</button>`).join('');
  $('stats-lane-filters').innerHTML = ['All', ...LANES].map(l => `<button type="button" data-action="set-stats-lane" data-lane="${l}" class="px-2.5 py-1 rounded-xl border text-[12px] font-extrabold whitespace-nowrap flex items-center gap-1.5 ${f.lane === l ? 'bg-hexCyan/20 border-hexCyan text-champagne' : 'bg-obsidian border-slate-800 text-slate-400'}">${laneMedallion(l, f.lane === l, 'w-5 h-5')}<span>${l}</span></button>`).join('');
  const tierOrd = { S:0, A:1, B:2, C:3, D:4 };
  const rows = state.db.heroes.filter(h => f.lane === 'All' || getHeroLanes(h).includes(f.lane)).map(h => ({ h, wr:getRankStat(h,'Win Rate',f.rank), pr:getRankStat(h,'Pick Rate',f.rank), br:getRankStat(h,'Ban Rate',f.rank) })).sort((a, b) => f.sortCol === 'tier' ? ((tierOrd[a.h.tier] ?? 9) - (tierOrd[b.h.tier] ?? 9)) * -f.sortDir : (a[f.sortCol] - b[f.sortCol]) * f.sortDir);
  $('stats-table-body').innerHTML = rows.map(r => { const inCmp = f.compareSlugs.includes(r.h.slug); return `<tr class="hover:bg-cardLight/50 transition"><td class="py-2 px-2 text-center"><button type="button" data-action="toggle-compare-hero" data-slug="${r.h.slug}" class="w-6 h-6 rounded-lg border text-[12px] font-black ${inCmp ? 'bg-hexCyan/25 border-hexCyan text-hexCyan' : 'bg-obsidian border-slate-700 text-slate-400'}">${inCmp ? '✓' : '+'}</button></td><td data-action="open-guide" data-slug="${r.h.slug}" class="cursor-pointer py-2 px-2 flex items-center gap-2">${imgTag(heroIcon(r.h), heroFb(r.h), 'w-8 h-8 rounded-lg object-cover shrink-0', r.h.name)}<div class="min-w-0"><div class="font-black text-champagne truncate">${esc(r.h.name)}</div><div class="text-[10.5px] text-slate-400">${esc(getHeroLanes(r.h).join(', '))}</div></div></td><td class="py-2 px-2 text-center"><span class="tier-${r.h.tier || 'B'} px-1.5 py-0.5 rounded text-[11px] font-black">${r.h.tier || 'B'}</span></td><td class="py-2 px-2 text-right font-black ${r.wr >= 50 ? 'text-emerald-400' : 'text-rose-400'}">${r.wr.toFixed(2)}%</td><td class="py-2 px-2 text-right font-bold text-slate-300">${r.pr.toFixed(2)}%</td><td class="py-2 px-3 text-right font-bold ${r.br >= 20 ? 'text-rose-400' : 'text-slate-400'}">${r.br.toFixed(2)}%</td></tr>`; }).join('');
}

function renderPatchesTab() {
  if (!state.db) return;
  const m = state.db.meta || {};
  $('meta-sync-subtitle').textContent = `Patch ${m.patch || state.db.patch || '2.2.38'} • ${state.db.heroCount} Heroes • Last Synced: ${String(m.syncedAt || '').slice(0,10)}`;
  $('patches-type-filters').innerHTML = ['ALL','BUFF','NERF','ADJUST','NEW'].map(t => `<button type="button" data-action="set-patch-filter" data-ptype="${t}" class="px-2.5 py-1 rounded-lg border text-[11px] font-black ${state.patchFilter === t ? 'bg-hexGold/20 border-hexGold text-hexGold' : 'bg-obsidian border-slate-800 text-slate-400'}">${t}</button>`).join('');
  const entries = [];
  state.db.heroes.forEach(h => (h.patches || []).slice(0, 3).forEach(p => { if (state.patchFilter === 'ALL' || p.type === state.patchFilter) entries.push({ h, p }); }));
  entries.sort((a, b) => String(b.p.date || '').localeCompare(String(a.p.date || '')));
  const pBadge = t => t === 'BUFF' ? 'bg-emerald-500/20 text-emerald-300' : t === 'NERF' ? 'bg-rose-500/20 text-rose-300' : t === 'NEW' ? 'bg-sky-500/20 text-sky-300' : 'bg-amber-500/20 text-amber-300';
  $('patches-list').innerHTML = entries.slice(0, 45).map(({ h, p }) => `<div data-action="open-guide" data-slug="${h.slug}" class="cursor-pointer hex-card hex-card-hover rounded-2xl p-3 space-y-1.5"><div class="flex items-center justify-between gap-2"><div class="flex items-center gap-2">${imgTag(heroIcon(h), heroFb(h), 'w-8 h-8 rounded-lg object-cover', h.name)}<span class="font-black text-xs text-champagne">${esc(h.name)}</span><span class="px-1.5 py-0.5 rounded text-[10.5px] font-black ${pBadge(p.type)}">${esc(p.type)}</span><span class="text-[11px] font-bold text-hexGold">Patch ${esc(p.version)}</span></div><span class="text-[11px] text-slate-400">${esc(p.date)}</span></div>${p.summary ? `<div class="text-xs text-slate-300 leading-relaxed">${esc(p.summary)}</div>` : ''}</div>`).join('') || `<div class="hex-card rounded-2xl p-6 text-center text-xs text-slate-400">Sync full database to load balance changes.</div>`;
}

function renderDraftSimTab() {
  if (!state.db) return;
  const s = state.sim;
  const calcTeam = (picks, opp) => {
    let sc = 0;
    picks.filter(Boolean).forEach(slug => {
      const h = getHero(slug); if (!h) return;
      sc += (getGloryWR(h) - 50) * 1.2;
      opp.filter(Boolean).forEach(os => { const m = getMatchup(h, os); if (m && m.pp > 0) sc += m.pp * (m.src === 'est' ? 0.9 : 1.8); });
      picks.filter(Boolean).forEach(as => { if (as !== slug && (h.synergies || []).some(x => x.heroSlug === as)) sc += 2.5; });
    });
    return sc;
  };
  const bluePct = Math.max(15, Math.min(85, Math.round(50 + (calcTeam(s.bluePicks, s.redPicks) - calcTeam(s.redPicks, s.bluePicks)) * 1.6)));
  renderBars($('sim-advantage-bar'), `<div class="flex items-center justify-between text-[12px] font-black"><span class="text-sky-400">BLUE TEAM ${bluePct}%</span><span class="text-hexGold">LIVE DRAFT PREDICTOR</span><span class="text-rose-400">${100 - bluePct}% RED TEAM</span></div><div class="h-2.5 rounded-full bg-rose-500/70 overflow-hidden"><div class="h-full bg-gradient-to-r from-sky-500 to-cyan-300 transition-all duration-500" data-bar style="width:${bluePct}%"></div></div>`);
  const renderSide = (side, label, colorCls, bans, picks) => `<div class="hex-card rounded-2xl p-3 space-y-2.5"><div class="text-xs font-black uppercase ${colorCls}">${label}</div><div class="grid grid-cols-3 gap-1.5">${bans.map((slug, i) => { const h = slug ? getHero(slug) : null; return `<div data-action="open-sim-picker" data-side="${side}" data-kind="Bans" data-idx="${i}" class="cursor-pointer rounded-xl bg-obsidian border border-slate-800 p-1.5 flex items-center gap-1.5">${h ? imgTag(heroIcon(h), heroFb(h), 'w-7 h-7 rounded-lg object-cover grayscale', h.name) : `<div class="w-7 h-7 rounded-lg bg-cardLight grid place-items-center text-[11px] text-slate-500">✕</div>`}<span class="text-[11px] font-bold truncate">${h ? esc(h.name) : `Ban ${i+1}`}</span></div>`; }).join('')}</div><div class="space-y-1.5">${picks.map((slug, i) => { const h = slug ? getHero(slug) : null; return `<div data-action="open-sim-picker" data-side="${side}" data-kind="Picks" data-idx="${i}" class="cursor-pointer rounded-xl bg-obsidian/90 border border-slate-800 hover:border-hexGold p-2 flex items-center gap-2.5">${laneMedallion(LANES[i], !!h, 'w-6 h-6')}${h ? imgTag(heroIcon(h), heroFb(h), 'w-9 h-9 rounded-xl object-cover', h.name) : `<div class="w-9 h-9 rounded-xl bg-cardLight grid place-items-center text-slate-500 font-black">+</div>`}<div class="min-w-0 flex-1"><div class="text-xs font-black text-champagne truncate">${h ? esc(h.name) : `Pick ${LANES[i]}`}</div>${h ? `<div class="text-[11px] text-slate-400">Tier ${h.tier} • Glory+ ${getGloryWR(h).toFixed(1)}% WR</div>` : ''}</div></div>`; }).join('')}</div></div>`;
  $('sim-teams-grid').innerHTML = renderSide('blue', 'Blue Side', 'text-sky-400', s.blueBans, s.bluePicks) + renderSide('red', 'Red Side', 'text-rose-400', s.redBans, s.redPicks);
}
