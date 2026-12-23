// ==================== INSPECTOR & SYNC MODALS ====================
function openItemModal(slug, why) {
  const it = getItem(slug); if (!it) return;
  const stats = Object.entries(it.stats || {}).map(e => `<span class="px-2 py-0.5 rounded-lg bg-obsidian border border-slate-800 text-hexCyan text-[12px] font-bold">${esc(statText(e))}</span>`).join('');
  const usedHeroes = (state.itemUsageMap.get(slug) || []).slice(0, 12).map(s => getHero(s)).filter(Boolean);
  $('item-modal-content').innerHTML = `<div class="flex items-center justify-between gap-2"><div class="flex items-center gap-2.5">${imgTag(itemIcon(it.slug), itemFb(it.slug), 'w-12 h-12 rounded-full border border-hexGold', it.name)}<div><div class="font-black text-sm text-champagne">${esc(it.name)}</div><div class="text-xs font-black text-hexGold">${it.cost}g • Tier ${it.tier} • ${esc((it.categories || []).join(', '))}</div></div></div><button type="button" data-action="close-item-modal" class="px-2.5 py-1 rounded-lg bg-rose-500/20 text-rose-300 text-xs font-black">✕</button></div>${why ? `<div class="why-box"><span class="why-head">${sourceTag(why.basis.source)}<span class="why-basis">Why it is in this build</span></span><div class="why-text">${esc([why.answers, why.basis.text].filter(Boolean).join(', '))}</div></div>` : ''}${stats ? `<div class="flex flex-wrap gap-1.5">${stats}</div>` : ''}${it.ability ? `<div class="rounded-xl bg-obsidian/85 border border-hexGold/35 p-2.5 text-xs"><div class="font-black text-hexGold mb-1">${esc(it.ability.kind || 'Passive')}: ${esc(it.ability.name)}</div><div class="text-slate-300 leading-relaxed">${esc(it.searchText || '')}</div></div>` : ''}${usedHeroes.length ? `<div class="space-y-1.5"><div class="text-[11px] font-black uppercase text-hexCyan">${ic('flame')} Popular On (${(state.itemUsageMap.get(slug) || []).length} Heroes)</div><div class="flex flex-wrap gap-1.5">${usedHeroes.map(h => `<button type="button" data-action="jump-from-item" data-slug="${h.slug}" class="flex items-center gap-1 px-2 py-1 rounded-lg bg-obsidian border border-slate-800 hover:border-hexGold text-[11px] font-bold">${imgTag(heroIcon(h), heroFb(h), 'w-5 h-5 rounded object-cover', h.name)}<span>${esc(h.name)}</span></button>`).join('')}</div></div>` : ''}`;
  animateModalOpen($('item-modal'));
}

function openCodexModal(kind, slug) {
  let obj = null, ico = '', fb = '', desc = '', used = [];
  if (kind === 'emblem') { obj = (state.db.emblems || []).find(x => x.slug === slug); ico = emblemIcon(slug); fb = emblemFb(slug); used = state.emblemUsageMap.get(slug) || []; }
  else if (kind === 'talent') { obj = (state.db.talents || []).find(x => x.slug === slug); ico = talentIcon(slug); fb = talentFb(slug); used = state.talentUsageMap.get(slug) || []; }
  else { obj = (state.db.spells || []).find(x => x.slug === slug); ico = spellIcon(slug); fb = spellFb(slug); desc = SPELL_DESCS[slug] || ''; used = state.spellUsageMap.get(slug) || []; }
  if (!obj) return;
  const heroes = used.slice(0, 14).map(s => getHero(s)).filter(Boolean);
  $('item-modal-content').innerHTML = `<div class="flex items-center justify-between gap-2"><div class="flex items-center gap-2.5">${imgTag(ico, fb, 'w-12 h-12 rounded-xl border border-hexCyan', obj.name)}<div><div class="font-black text-sm text-champagne">${esc(obj.name)}</div><div class="text-[12px] font-bold text-hexGold uppercase">${kind} • ${used.length} heroes</div></div></div><button type="button" data-action="close-item-modal" class="px-2.5 py-1 rounded-lg bg-rose-500/20 text-rose-300 text-xs font-black">✕</button></div>${desc ? `<div class="rounded-xl bg-obsidian/85 border border-slate-800 p-2.5 text-xs text-slate-300">${esc(desc)}</div>` : ''}<div class="space-y-1.5"><div class="text-[11px] font-black uppercase text-hexCyan">${ic('flame')} Top Heroes Using ${esc(obj.name)}</div><div class="flex flex-wrap gap-1.5">${heroes.map(h => `<button type="button" data-action="jump-from-item" data-slug="${h.slug}" class="flex items-center gap-1 px-2 py-1 rounded-lg bg-obsidian border border-slate-800 hover:border-hexGold text-[11px] font-bold">${imgTag(heroIcon(h), heroFb(h), 'w-5 h-5 rounded object-cover', h.name)}<span>${esc(h.name)}</span></button>`).join('') || '<span class="text-xs text-slate-500">Sync full DB to see usage.</span>'}</div></div>`;
  animateModalOpen($('item-modal'));
}

function openSkinPreview(idx) {
  const h = getHero(state.guide.slug), s = h?.skins?.[idx]; if (!s) return;
  $('item-modal-content').innerHTML = `<div class="flex items-center justify-between"><div><div class="font-black text-sm text-champagne">${esc(s.name)}</div><div class="text-[12px] text-hexGold font-bold">${esc(h.name)} • ${esc(s.tier || 'Skin')}</div></div><button type="button" data-action="close-item-modal" class="px-2.5 py-1 rounded-lg bg-rose-500/20 text-rose-300 text-xs font-black">✕</button></div>${s.hdUrl && s.hdUrl === heroArtUrl(h) ? heroArtTag(h, 'w-full rounded-xl object-cover bg-obsidian') : `<img src="${esc(s.hdUrl || s.cardUrl)}" class="w-full rounded-xl object-cover bg-obsidian" />`}${s.price ? `<div class="text-xs text-slate-300 font-semibold">Obtain: ${esc(s.price)}</div>` : ''}`;
  animateModalOpen($('item-modal'));
}

function renderSyncModal() {
  const m = (state.db && state.db.meta) || {};
  const fullCnt = state.db ? state.db.heroes.filter(h => h.builds && h.builds.length > 0).length : 0;
  const laneSvgCnt = state.db?.laneSvgs ? Object.keys(state.db.laneSvgs).length : 0;
  $('sync-status-box').innerHTML = `<div class="flex items-center justify-between"><span class="font-black text-champagne">MLBBHub v3.9.0 ULTIMATE</span><span class="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 font-black text-[11px]">Patch ${esc(m.patch || state.db?.patch || '2.2.38')}</span></div><div class="text-slate-400">Heroes: <strong class="text-champagne">${state.db?.heroCount || 0}</strong> (Full 8-Tab: ${fullCnt}) • Items: <strong class="text-champagne">${state.db?.itemCount || 0}</strong>${laneSvgCnt ? ` • ${laneSvgCnt} Official Lane SVGs` : ' • 192px HD Lane Emblems'}</div><div class="text-slate-500 text-[11px]">Last Synced: ${esc(m.syncedAt || state.db?.syncedAt || '-')}</div>`;
  $('ota-url-input').value = state.prefs.otaUrl || DEFAULT_OTA_URL;
  $('hud-opacity-slider').value = state.prefs.opacity || 92;
  $('hud-opacity-val').textContent = (state.prefs.opacity || 92) + '%';
  $('custom-builds-summary').textContent = `${countAllCustomSlots()} custom slots • ${state.favorites.length} ★ favorites`;
}
