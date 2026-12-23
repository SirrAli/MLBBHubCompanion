// ==================== TAB 1: GUIDES (PROMINENT ★ FAVORITE BUTTON + ALWAYS PINNED TOP!) ====================
function renderBuildsTab() {
  if (!state.db) return;
  const f = state.buildsFilter;
  $('btn-clear-builds-search')?.classList.toggle('hidden', !f.q);
  const bFav = $('btn-builds-favs');
  bFav.className = `px-2.5 py-2 rounded-xl border text-[12px] font-extrabold transition whitespace-nowrap ${f.favsOnly ? 'bg-hexGold/25 border-hexGold text-hexGold shadow-goldGlow' : 'bg-obsidian border-slate-700 text-slate-300'}`;
  bFav.textContent = state.favorites.length ? `★ Favorites (${state.favorites.length})` : '★ Favorites';
  $('btn-builds-glory').className = `px-2.5 py-2 rounded-xl border text-[12px] font-extrabold transition whitespace-nowrap ${f.glory ? 'bg-hexGold/20 border-hexGold text-hexGold' : 'bg-obsidian border-slate-700 text-slate-300'}`;
  $('btn-builds-sort').textContent = ({ tier:'⇅ Tier', wr:'⇅ Win %', ban:'⇅ Ban %', name:'⇅ A-Z' })[f.sort] || '⇅ Tier';

  $('builds-lane-filters').innerHTML = ['All', ...LANES].map(l => `
    <button type="button" data-action="set-builds-lane" data-lane="${l}" class="px-2.5 py-1 rounded-xl border text-[12px] font-extrabold transition whitespace-nowrap flex items-center gap-1.5 ${f.lane === l ? 'bg-hexCyan/20 border-hexCyan text-champagne shadow-cyanGlow' : 'bg-obsidian border-slate-800 text-slate-400 hover:border-hexGold/50'}">${laneMedallion(l, f.lane === l, 'w-5 h-5')}<span>${l}</span></button>
  `).join('');

  const recWrap = $('builds-recent-wrap');
  const recHeroes = state.recentPicks.map(s => getHero(s)).filter(Boolean);
  if (recHeroes.length) {
    recWrap.classList.remove('hidden');
    recWrap.innerHTML = `<span class="text-[10.5px] font-black uppercase text-slate-500 shrink-0">Recent:</span>` + recHeroes.map(h => `<button type="button" data-action="open-guide" data-slug="${h.slug}" class="shrink-0 flex items-center gap-1 px-2 py-0.5 rounded-lg bg-obsidian border border-slate-800 hover:border-hexGold text-[11px] font-bold">${imgTag(heroIcon(h), heroFb(h), 'w-4 h-4 rounded object-cover', h.name)}<span>${esc(h.name)}</span></button>`).join('');
  } else recWrap.classList.add('hidden');

  const tierOrd = { S:0, A:1, B:2, C:3, D:4 };
  let list = state.db.heroes.filter(h => {
    if (f.favsOnly && !isFav(h.slug)) return false;
    if (f.lane !== 'All' && !getHeroLanes(h).includes(f.lane)) return false;
    if (f.q && !`${h.name} ${h.title} ${(h.role||[]).join(' ')} ${(h.lane||[]).join(' ')}`.toLowerCase().includes(f.q)) return false;
    return true;
  });
  list.sort((a, b) => {
    // ALWAYS pin ★ Favorites at the very top of every lane/sort!
    const fa = isFav(a.slug) ? 0 : 1, fb = isFav(b.slug) ? 0 : 1;
    if (fa !== fb) return fa - fb;
    if (fa === 0) return state.favorites.indexOf(a.slug) - state.favorites.indexOf(b.slug);
    const wa = f.glory ? getGloryWR(a) : Number(a.winRate || 50);
    const wb = f.glory ? getGloryWR(b) : Number(b.winRate || 50);
    if (f.sort === 'tier') return (tierOrd[a.tier] ?? 9) - (tierOrd[b.tier] ?? 9) || wb - wa;
    if (f.sort === 'wr') return wb - wa;
    if (f.sort === 'ban') return Number(b.banRate || 0) - Number(a.banRate || 0);
    return a.name.localeCompare(b.name);
  });

  $('builds-count-badge').textContent = `${list.length}`;
  $('builds-grid').innerHTML = list.map(h => {
    const wr = f.glory ? getGloryWR(h) : Number(h.winRate || 50), fav = isFav(h.slug);
    const b0 = (h.builds && h.builds[0]) || inferFallbackBuild(h, h.lane && h.lane[0]);
    const bItems = (b0.items || []).slice(0, 6).map(x => typeof x === 'string' ? x : x.slug);
    const cCount = getCustomSlots(h.slug).filter(Boolean).length;
    return `
      <div class="hex-card hex-card-hover hero-card edge-${h.tier || 'B'} rounded-2xl p-2.5 space-y-2 cursor-pointer ${fav ? 'border-hexGold shadow-goldGlow' : ''}" data-action="open-guide" data-slug="${h.slug}">
        <div class="flex items-center gap-2.5">
          <div class="relative shrink-0">
            ${imgTag(heroIcon(h), heroFb(h), 'w-14 h-14 rounded-xl object-cover border ' + (fav ? 'border-hexGold' : 'border-hexGold/45') + ' bg-obsidian', h.name)}
            <span class="tier-${h.tier || 'B'} absolute -top-1 -left-1 px-1.5 text-[12px] font-black">${h.tier || 'B'}</span>
          </div>
          <div class="min-w-0 flex-1">
            <div class="flex items-center justify-between gap-1.5">
              <span class="font-black text-base leading-tight text-white truncate">${esc(h.name)}</span>
              <div class="flex items-center gap-1.5 shrink-0">
                <span class="text-sm font-black ${wr >= 50 ? 'text-emerald-400' : 'text-rose-400'}">${wr.toFixed(1)}%</span>
                <button type="button" data-action="toggle-fav" data-slug="${h.slug}" title="${fav ? 'Remove from ★ Favorites' : 'Pin to ★ Favorites'}" class="w-7 h-7 rounded-lg border flex items-center justify-center text-sm font-black transition ${fav ? 'bg-hexGold/25 border-hexGold text-hexGold shadow-goldGlow' : 'bg-obsidian border-slate-700 text-slate-400 hover:border-hexGold hover:text-hexGold'}">${fav ? '★' : '☆'}</button>
              </div>
            </div>
            <div class="text-[11px] text-slate-400 truncate">${esc((h.role || []).join(' / '))} • ${esc(getHeroLanes(h).join(', '))}</div>
            <div class="flex items-center gap-2 mt-0.5 text-[10.5px] font-bold">
              <span class="text-slate-400">Pick ${(h.pickRate || 0).toFixed(1)}%</span>
              <span class="${(h.banRate || 0) >= 20 ? 'text-rose-400' : 'text-slate-500'}">Ban ${(h.banRate || 0).toFixed(1)}%</span>
              ${cCount ? `<span class="text-hexCyan">${ic('star')} ${cCount} Custom</span>` : (h.builds?.length ? `<span class="text-hexGold">${h.builds.length} Paths</span>` : '')}
            </div>
          </div>
        </div>
        <div class="grid grid-cols-6 gap-1">${bItems.map(slug => imgTag(itemIcon(slug), itemFb(slug), 'w-full aspect-square rounded-full object-cover border border-slate-700/80 bg-obsidian', slug)).join('')}</div>
        <div class="flex items-center justify-between gap-1.5 pt-0.5">
          <div class="flex items-center gap-1 min-w-0">
            ${b0.emblem ? imgTag(emblemIcon(b0.emblem.slug), emblemFb(b0.emblem.slug), 'w-5 h-5 rounded-md bg-obsidian', b0.emblem.name) : ''}
            ${b0.spell ? imgTag(spellIcon(b0.spell.slug), spellFb(b0.spell.slug), 'w-5 h-5 rounded-md bg-obsidian', b0.spell.name) : ''}
            <span class="text-[11px] text-slate-400 font-semibold truncate">${esc(b0.name || 'Curated')}</span>
          </div>
          <div class="flex items-center gap-1 shrink-0">
            <button type="button" data-action="pin-guide-base-hud" data-slug="${h.slug}" title="1-Tap Pin Base Build to Floating HUD" class="px-1.5 py-1 rounded-lg bg-obsidian border border-hexCyan/50 text-hexCyan text-[11px] font-black hover:bg-hexCyan hover:text-obsidian transition">${ic('pin')}</button>
            <button type="button" data-action="quick-draft-hero" data-slug="${h.slug}" class="px-2 py-1 rounded-lg bg-hexFire/20 border border-hexFire/50 text-hexFire text-[11px] font-black hover:bg-hexFire hover:text-obsidian transition">${ic('swords')} Draft</button>
            <button type="button" data-action="open-guide" data-slug="${h.slug}" class="px-2 py-1 rounded-lg bg-obsidian border border-hexGold/45 text-hexGold text-[11px] font-black hover:bg-hexGold hover:text-obsidian transition">Guide</button>
          </div>
        </div>
      </div>
    `;
  }).join('') || `<div class="col-span-full text-center py-10 text-slate-400 text-xs">${f.favsOnly ? 'No ★ Favorites yet — tap the ☆ star button on any hero card to pin your Mains!' : 'No heroes match your filter.'}</div>`;
}
