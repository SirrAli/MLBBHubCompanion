function aggregateBuildStats(itemSlugs) {
  const totals = { cost:0, physatk:0, magicpower:0, attackspeed:0, critchance:0, hp:0, physdefense:0, magicdefense:0, cdreduction:0, lifesteal:0 };
  (itemSlugs || []).forEach(s => {
    const it = getItem(typeof s === 'string' ? s : s.slug); if (!it) return;
    totals.cost += Number(it.cost || 0);
    const st = it.stats || {};
    totals.physatk += Number(st.physatk || 0) + Number(st.adaptiveatk || 0);
    totals.magicpower += Number(st.magicpower || 0) + Number(st.adaptiveatk || 0);
    totals.attackspeed += Number(st.attackspeed || 0);
    totals.critchance += Number(st.critchance || 0);
    totals.hp += Number(st.hp || 0);
    totals.physdefense += Number(st.physdefense || 0);
    totals.magicdefense += Number(st.magicdefense || 0);
    totals.cdreduction += Number(st.cdreduction || 0);
    totals.lifesteal += Number(st.lifesteal || 0) + Number(st.spellvamp || 0) + Number(st.hybridsteal || 0);
  });
  return totals;
}
