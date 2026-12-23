function renderBuildComparisonTable(pathsList) {
  if (!pathsList || pathsList.length < 2) return '';
  const cols = pathsList.map(p => ({ name: p.name || p.label || 'Build', stats: aggregateBuildStats(p.items) }));
  const rows = [['Gold Cost','cost','g',false],['Phys Attack','physatk','',true],['Magic Power','magicpower','',true],['Atk Speed','attackspeed','%',true],['Crit Chance','critchance','%',true],['Max HP','hp','',true],['Phys Def','physdefense','',true],['Magic Def','magicdefense','',true],['CD Reduction','cdreduction','%',true],['Lifesteal/Vamp','lifesteal','%',true]].filter(([, key]) => cols.some(c => c.stats[key] > 0));
  return `<div class="overflow-x-auto rounded-xl bg-obsidian/85 border border-slate-800"><table class="w-full text-[12px] border-collapse"><thead><tr class="border-b border-slate-800 text-[10.5px] uppercase text-slate-400"><th class="py-2 px-2.5 text-left">Stat</th>${cols.map(c => `<th class="py-2 px-2 text-right text-hexGold font-black">${esc(c.name.slice(0,16))}</th>`).join('')}</tr></thead><tbody class="divide-y divide-slate-800/60">${rows.map(([lbl, key, suf, highBest]) => { const vals = cols.map(c => c.stats[key]), best = highBest ? Math.max(...vals) : Math.min(...vals); return `<tr><td class="py-1.5 px-2.5 text-slate-300 font-bold">${lbl}</td>${vals.map(v => `<td class="py-1.5 px-2 text-right font-black ${v === best && v > 0 ? 'text-emerald-400' : 'text-slate-400'}">${v > 0 ? v.toLocaleString() + suf : '-'}</td>`).join('')}</tr>`; }).join('')}</tbody></table></div>`;
}

function buildSvgLineChart(xLabels, series) {
  const vals = series.flatMap(s => s.pts).filter(v => v != null && !isNaN(v));
  if (!vals.length) return `<div class="py-6 text-center text-xs text-slate-500">No stat points available yet.</div>`;
  const W = 520, H = 185, padL = 38, padR = 14, padT = 16, padB = 26;
  const rawMin = Math.min(...vals), rawMax = Math.max(...vals), pad = Math.max((rawMax - rawMin) * 0.22, 1.5);
  const minV = Math.max(0, rawMin - pad), maxV = rawMax + pad, span = (maxV - minV) || 1;
  const plotW = W - padL - padR, plotH = H - padT - padB;
  const xAt = i => padL + (xLabels.length > 1 ? (i / (xLabels.length - 1)) * plotW : plotW / 2);
  const yAt = v => padT + plotH - ((v - minV) / span) * plotH;
  let grid = '';
  for (let g = 0; g <= 3; g++) { const yv = minV + (span * g) / 3, y = yAt(yv).toFixed(1); grid += `<line x1="${padL}" y1="${y}" x2="${W - padR}" y2="${y}" stroke="rgba(148,163,184,0.14)" stroke-dasharray="3 3" /><text x="${padL - 5}" y="${Number(y)+3}" fill="#94A3B8" font-size="9" text-anchor="end">${yv.toFixed(1)}%</text>`; }
  const xTicks = xLabels.map((lbl, i) => `<text x="${xAt(i).toFixed(1)}" y="${H - 7}" fill="#94A3B8" font-size="9" text-anchor="middle">${esc(lbl)}</text>`).join('');
  const lines = series.map(s => {
    const coords = []; s.pts.forEach((v, i) => { if (v != null && !isNaN(v)) coords.push([xAt(i), yAt(v), v]); });
    if (!coords.length) return '';
    return `<polyline class="chart-draw" pathLength="1" fill="none" stroke="${s.color}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" points="${coords.map(c => `${c[0].toFixed(1)},${c[1].toFixed(1)}`).join(' ')}" />${coords.map(c => `<circle cx="${c[0].toFixed(1)}" cy="${c[1].toFixed(1)}" r="3.4" fill="${s.color}" stroke="#0B1120" stroke-width="1.2" class="chart-dot"><title>${esc(s.label)}: ${c[2].toFixed(2)}%</title></circle>`).join('')}`;
  }).join('');
  return `<svg viewBox="0 0 ${W} ${H}" class="w-full h-auto block">${grid}${xTicks}${lines}</svg>`;
}
