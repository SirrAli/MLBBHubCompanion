/* MLBBHub Companion Main App Controller v1.0.0 */
(function () {
  const E = window.MLBBEngine;
  const hasNative = typeof window.MLBBBridge !== "undefined";

  const state = {
    page: "draft",
    draft: {
      lane: "Gold",
      you: null,
      ally: null,
      enemies: [null, null, null, null, null],
      fed: {},
      safeLane1v2: false,
      useGloryMeta: true,
      selectedBuildId: "auto"
    },
    activeSlot: "you",
    customBuilds: {},
    heroFilter: { q: "", lane: "All", sort: "tier" },
    tierFilter: { lane: "All", glory: false },
    itemFilter: { q: "", cat: "All" },
    detailHeroSlug: null,
    detailTab: "overview",
    detailBuildIdx: 0,
    appInfo: { version: "1.0.0", hasOtaBundle: false, otaUrl: "", pinned: false }
  };

  function esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }

  function loadPersisted() {
    try {
      const rawDraft = hasNative ? window.MLBBBridge.getDraftState() : localStorage.getItem("mlbb_draft");
      if (rawDraft && rawDraft.startsWith("{")) {
        const parsed = JSON.parse(rawDraft);
        state.draft = Object.assign(state.draft, parsed);
        if (!Array.isArray(state.draft.enemies) || state.draft.enemies.length !== 5) {
          state.draft.enemies = [null, null, null, null, null];
        }
        state.draft.fed = state.draft.fed || {};
      }
      const rawCustom = hasNative ? window.MLBBBridge.getCustomBuilds() : localStorage.getItem("mlbb_custom");
      if (rawCustom && rawCustom.startsWith("{")) {
        state.customBuilds = JSON.parse(rawCustom);
      }
      if (hasNative) {
        state.appInfo = JSON.parse(window.MLBBBridge.getAppInfo());
      }
    } catch (e) {}
  }

  function saveDraft() {
    const raw = JSON.stringify(state.draft);
    if (hasNative) {
      window.MLBBBridge.saveDraftState(raw);
      const h = state.draft.you ? E.getHero(state.draft.you) : null;
      const eCnt = state.draft.enemies.filter(Boolean).length;
      window.MLBBBridge.saveHudSummary(JSON.stringify({
        heroName: h ? h.name : "",
        lane: state.draft.lane,
        enemyCount: eCnt
      }));
    } else {
      localStorage.setItem("mlbb_draft", raw);
    }
  }

  function saveCustomBuilds() {
    const raw = JSON.stringify(state.customBuilds);
    if (hasNative) window.MLBBBridge.saveCustomBuilds(raw);
    else localStorage.setItem("mlbb_custom", raw);
  }

  async function loadBundle() {
    let data = null;
    if (hasNative && state.appInfo.hasOtaBundle) {
      try {
        const r = await fetch("/ota/mlbb_bundle.json?t=" + Date.now());
        if (r.ok) data = await r.json();
      } catch (e) {}
    }
    if (!data) {
      const r = await fetch("data/mlbb_bundle.json");
      data = await r.json();
    }
    E.setBundle(data);
    document.getElementById("patchBadge").textContent = "Patch " + (data.patch || "2.2.38");
    renderAll();
  }

  // Native callbacks
  window.onNativeStateSync = function () {
    loadPersisted();
    renderDraft();
    renderSettings();
  };
  window.onNativeBundleUpdated = function () {
    loadPersisted();
    loadBundle();
  };
  window.onOtaSyncResult = function (res) {
    const el = document.getElementById("otaStatusMsg");
    if (el) el.textContent = (res.ok ? "✅ " : "❌ ") + res.message;
    if (res.ok) {
      state.appInfo.hasOtaBundle = true;
      loadBundle();
    }
  };
  window.handleAndroidBack = function () {
    const modal = document.getElementById("modalBackdrop");
    if (modal.classList.contains("open")) {
      closeModal();
      return true;
    }
    const sheet = document.getElementById("heroDetailSheet");
    if (sheet.classList.contains("open")) {
      closeHeroDetail();
      return true;
    }
    if (state.page !== "draft") {
      switchPage("draft");
      return true;
    }
    return false;
  };

  function switchPage(page) {
    state.page = page;
    document.querySelectorAll(".page").forEach(p => p.classList.toggle("active", p.id === "page-" + page));
    document.querySelectorAll(".nav-btn").forEach(b => b.classList.toggle("active", b.dataset.page === page));
    if (page === "draft") renderDraft();
    if (page === "heroes") renderHeroes();
    if (page === "tier") renderTierList();
    if (page === "items") renderItems();
    if (page === "settings") renderSettings();
  }

  function renderAll() {
    renderDraft();
    renderHeroes();
    renderTierList();
    renderItems();
    renderSettings();
  }

  // ==================== PAGE 1: DRAFT ====================
  function renderDraft() {
    const d = state.draft;
    // Lane chips
    document.getElementById("draftLaneChips").innerHTML = E.LANES.map(l =>
      `<button class="chip ${d.lane === l ? "active" : ""}" data-dlane="${l}">${l}</button>`
    ).join("");
    document.querySelectorAll("[data-dlane]").forEach(btn => {
      btn.onclick = () => {
        d.lane = btn.dataset.dlane;
        d.selectedBuildId = "auto";
        saveDraft();
        renderDraft();
      };
    });

    // Safe 1v2 & Glory+ buttons
    const bSafe = document.getElementById("btnSafe1v2");
    bSafe.className = "btn btn-xs " + (d.safeLane1v2 ? "chip safe-on" : "");
    bSafe.textContent = d.safeLane1v2 ? "🛡️ 1v2 Safe: ON" : "🛡️ 1v2 Safe";

    const bGl = document.getElementById("btnGloryMeta");
    bGl.className = "btn btn-xs " + (d.useGloryMeta ? "btn-gold" : "");
    bGl.textContent = d.useGloryMeta ? "🏆 Glory+" : "All Ranks";

    // 7 Chain Picker Slots
    const slots = [
      { id: "you", label: "YOU", cls: "you", slug: d.you },
      { id: "ally", label: "ALLY", cls: "ally", slug: d.ally },
      ...d.enemies.map((s, idx) => ({ id: "e" + idx, label: "E" + (idx + 1), cls: "enemy", slug: s, eIdx: idx }))
    ];

    document.getElementById("draftSlots").innerHTML = slots.map(sl => {
      const h = sl.slug ? E.getHero(sl.slug) : null;
      const active = state.activeSlot === sl.id ? "active-slot" : "";
      const isFed = sl.slug && sl.cls === "enemy" && d.fed[sl.slug];
      return `
        <div class="slot-box ${sl.cls} ${active}" data-slot="${sl.id}">
          ${h ? `<button class="slot-clear-x" data-clear="${sl.id}">✕</button>` : ""}
          ${h && sl.cls === "enemy" ? `<button class="slot-fed-btn ${isFed ? "fed" : ""}" data-fed="${h.slug}" title="Mark Fed">🔥</button>` : ""}
          ${h ? E.imgTag(E.heroIconUrl(h), E.heroFallbackUrl(h), "slot-avatar", h.name) : `<div class="slot-placeholder">+</div>`}
          <div class="slot-label">${h ? esc(h.name) : sl.label}</div>
        </div>
      `;
    }).join("");

    document.querySelectorAll("[data-slot]").forEach(el => {
      el.onclick = (ev) => {
        if (ev.target.dataset.clear || ev.target.dataset.fed) return;
        state.activeSlot = el.dataset.slot;
        renderDraft();
        openHeroPickerModal(el.dataset.slot);
      };
    });
    document.querySelectorAll("[data-clear]").forEach(btn => {
      btn.onclick = (ev) => {
        ev.stopPropagation();
        const sid = btn.dataset.clear;
        if (sid === "you") { d.you = null; d.selectedBuildId = "auto"; }
        else if (sid === "ally") d.ally = null;
        else if (sid.startsWith("e")) {
          const i = parseInt(sid.slice(1), 10);
          const old = d.enemies[i];
          if (old) delete d.fed[old];
          d.enemies[i] = null;
        }
        saveDraft();
        renderDraft();
      };
    });
    document.querySelectorAll("[data-fed]").forEach(btn => {
      btn.onclick = (ev) => {
        ev.stopPropagation();
        const slug = btn.dataset.fed;
        d.fed[slug] = !d.fed[slug];
        saveDraft();
        renderDraft();
      };
    });

    renderSmartBuild();
    renderCounterRecs();
  }

  function renderSmartBuild() {
    const card = document.getElementById("smartBuildCard");
    const d = state.draft;
    if (!d.you) {
      card.style.display = "none";
      return;
    }
    const res = E.computeSmartBuild({
      heroSlug: d.you,
      lane: d.lane,
      enemies: d.enemies,
      fedMap: d.fed,
      safeLane1v2: d.safeLane1v2,
      customBuilds: state.customBuilds,
      selectedBuildId: d.selectedBuildId
    });
    if (!res) { card.style.display = "none"; return; }
    card.style.display = "block";

    const pathChips = [
      `<button class="chip ${d.selectedBuildId === "auto" ? "active" : ""}" data-bpath="auto">⚡ Auto Smart</button>`,
      ...res.availablePaths.map((p, i) =>
        `<button class="chip ${d.selectedBuildId === p.id ? "active" : ""}" data-bpath="${esc(p.id)}">0${i + 1} ${esc(p.name)}</button>`
      ),
      res.hasCustom ? `<button class="chip ${d.selectedBuildId === "custom" ? "active" : ""}" data-bpath="custom">⭐ Custom</button>` : ""
    ].join("");

    const threatBadges = (res.threat.tags || []).map(t =>
      `<span class="patch-badge pb-ADJUST" style="margin-right:4px;">${esc(t)}</span>`
    ).join("");

    card.innerHTML = `
      <div class="card-title">
        <span>🛡️ ${esc(res.hero.name)} • ${esc(res.pathName)}</span>
        <div style="display:flex;gap:6px;align-items:center;">
          <span class="small gold">${res.totalCost.toLocaleString()}g</span>
          <button id="btnOpenHeroFromDraft" class="btn btn-xs">8 Tabs ↗</button>
        </div>
      </div>

      <div class="chip-row" style="margin-bottom:8px;">${pathChips}</div>
      ${threatBadges ? `<div style="margin-bottom:8px;">${threatBadges}</div>` : ""}

      <div class="build-items-row">
        ${res.items.map((slug, idx) => {
          const it = E.getItem(slug);
          const isSwap = res.swappedIndices.has(idx);
          const isCore = res.coreSet.has(slug);
          return `
            <div class="item-tile ${isSwap ? "swapped" : isCore ? "core" : ""}" data-edit-slot="${idx}">
              ${isSwap ? `<span class="it-tag">SWAP</span>` : ""}
              ${E.imgTag(E.itemIconUrl(slug), E.itemFallbackUrl(slug), "", it ? it.name : slug)}
              <div class="it-name">${esc(it ? it.name : slug)}</div>
            </div>
          `;
        }).join("")}
      </div>
      <div class="small muted" style="text-align:center;margin-top:4px;">Tap any item above to customize & save Custom Build</div>

      <div class="emblem-spell-grid">
        <div class="es-box">
          ${res.emblem ? E.imgTag(E.emblemIconUrl(res.emblem.slug), E.emblemFallbackUrl(res.emblem.slug), "", res.emblem.name) : ""}
          <div>
            <div class="es-label">Emblem</div>
            <div class="es-val">${esc(res.emblem ? res.emblem.name : "Custom")}</div>
          </div>
        </div>
        <div class="es-box">
          ${res.spell ? E.imgTag(E.spellIconUrl(res.spell.slug), E.spellFallbackUrl(res.spell.slug), "", res.spell.name) : ""}
          <div>
            <div class="es-label">Spell${res.blessing ? " + Blessing" : ""}</div>
            <div class="es-val">${esc(res.spell ? res.spell.name : "Flicker")}${res.blessing ? " • " + esc(res.blessing.name) : ""}</div>
          </div>
        </div>
      </div>

      ${res.emblem && res.emblem.talents && res.emblem.talents.length ? `
        <div class="talents-row">
          ${res.emblem.talents.map(t => `
            <div class="talent-pill">
              ${E.imgTag(E.talentIconUrl(t.slug), E.talentFallbackUrl(t.slug), "", t.name)}
              <span>${esc(t.name)}</span>
            </div>
          `).join("")}
        </div>
      ` : ""}

      ${res.reasons.length ? `
        <div class="reason-list">
          ${res.reasons.map(r => `<div class="reason-item ${r.safe ? "safe" : ""}">${esc(r.text)}</div>`).join("")}
        </div>
      ` : ""}
    `;

    card.querySelectorAll("[data-bpath]").forEach(btn => {
      btn.onclick = () => {
        d.selectedBuildId = btn.dataset.bpath;
        saveDraft();
        renderSmartBuild();
      };
    });
    const btnOpen = document.getElementById("btnOpenHeroFromDraft");
    if (btnOpen) btnOpen.onclick = () => openHeroDetail(res.hero.slug);

    card.querySelectorAll("[data-edit-slot]").forEach(el => {
      el.onclick = () => openItemSwapModal(res, parseInt(el.dataset.editSlot, 10));
    });
  }

  function renderCounterRecs() {
    const d = state.draft;
    const recs = E.recommendCounters({
      lane: d.lane,
      enemies: d.enemies,
      fedMap: d.fed,
      allySlug: d.ally,
      safeLane1v2: d.safeLane1v2,
      useGloryMeta: d.useGloryMeta
    });
    document.getElementById("counterMetaLabel").textContent =
      `${d.lane} • ${d.useGloryMeta ? "Glory+" : "All Ranks"}${d.safeLane1v2 && d.lane === "Gold" ? " • 1v2 Safe" : ""}`;

    document.getElementById("counterRecsList").innerHTML = recs.map(r => `
      <div class="rec-row" data-pick-rec="${r.hero.slug}">
        ${E.imgTag(E.heroIconUrl(r.hero), E.heroFallbackUrl(r.hero), "", r.hero.name)}
        <div class="rec-main">
          <div class="rec-name">
            <span>${esc(r.hero.name)}</span>
            <span class="tier-badge tier-${r.hero.tier || "B"}">${r.hero.tier || "B"}</span>
          </div>
          <div class="rec-sub">${esc(r.why)}</div>
        </div>
        <div class="rec-score">
          <div>${r.wr.toFixed(1)}%</div>
          <div class="small muted">WR</div>
        </div>
      </div>
    `).join("") || `<div class="small muted">No heroes found for this lane filter.</div>`;

    document.querySelectorAll("[data-pick-rec]").forEach(el => {
      el.onclick = () => {
        d.you = el.dataset.pickRec;
        d.selectedBuildId = "auto";
        saveDraft();
        renderDraft();
      };
    });
  }

  // ==================== HERO PICKER & ITEM SWAP MODALS ====================
  function openModal(title, html) {
    document.getElementById("modalTitle").textContent = title;
    document.getElementById("modalBody").innerHTML = html;
    document.getElementById("modalBackdrop").classList.add("open");
  }
  function closeModal() {
    document.getElementById("modalBackdrop").classList.remove("open");
  }

  function advanceChainSlot(currentSlot) {
    const order = ["you", "e0", "e1", "e2", "e3", "e4", "ally"];
    const d = state.draft;
    const isFilled = (sid) => {
      if (sid === "you") return !!d.you;
      if (sid === "ally") return !!d.ally;
      return !!d.enemies[parseInt(sid.slice(1), 10)];
    };
    const startIdx = order.indexOf(currentSlot);
    for (let step = 1; step <= order.length; step++) {
      const next = order[(startIdx + step) % order.length];
      if (!isFilled(next)) return next;
    }
    return currentSlot;
  }

  function openHeroPickerModal(slotId) {
    const label = slotId === "you" ? "Pick Your Hero" : slotId === "ally" ? "Pick Ally Synergy Hero" : `Pick Enemy #${parseInt(slotId.slice(1), 10) + 1}`;
    const b = E.getBundle();
    if (!b) return;
    openModal(label, `
      <input id="modalHeroSearch" class="search-input" type="search" placeholder="Type hero name..." style="margin-bottom:8px;" />
      <div id="modalLaneChips" class="chip-row" style="margin-bottom:8px;"></div>
      <div id="modalHeroGrid" class="hero-grid"></div>
    `);
    let laneF = (slotId === "you") ? state.draft.lane : "All";
    let q = "";
    const draw = () => {
      document.getElementById("modalLaneChips").innerHTML = ["All", ...E.LANES].map(l =>
        `<button class="chip ${laneF === l ? "active" : ""}" data-ml="${l}">${l}</button>`
      ).join("");
      document.querySelectorAll("[data-ml]").forEach(btn => {
        btn.onclick = () => { laneF = btn.dataset.ml; draw(); };
      });
      const list = b.heroes.filter(h => {
        if (laneF !== "All" && !E.getHeroLanes(h).includes(laneF)) return false;
        if (q && !h.name.toLowerCase().includes(q) && !h.slug.includes(q)) return false;
        return true;
      });
      document.getElementById("modalHeroGrid").innerHTML = list.map(h => `
        <div class="hero-card" data-choose-hero="${h.slug}">
          <span class="tier-badge tier-${h.tier || "B"}">${h.tier || "B"}</span>
          ${E.imgTag(E.heroIconUrl(h), E.heroFallbackUrl(h), "", h.name)}
          <div class="hc-name">${esc(h.name)}</div>
        </div>
      `).join("");
      document.querySelectorAll("[data-choose-hero]").forEach(el => {
        el.onclick = () => {
          const slug = el.dataset.chooseHero;
          const d = state.draft;
          if (slotId === "you") { d.you = slug; d.selectedBuildId = "auto"; }
          else if (slotId === "ally") d.ally = slug;
          else if (slotId.startsWith("e")) d.enemies[parseInt(slotId.slice(1), 10)] = slug;
          state.activeSlot = advanceChainSlot(slotId);
          saveDraft();
          closeModal();
          renderDraft();
        };
      });
    };
    const inp = document.getElementById("modalHeroSearch");
    inp.oninput = () => { q = inp.value.trim().toLowerCase(); draw(); };
    draw();
  }

  function openItemSwapModal(buildRes, slotIndex) {
    const b = E.getBundle();
    if (!b) return;
    const isBootsSlot = E.BOOTS_SLUGS.has(buildRes.items[slotIndex]);
    openModal(`Customize Slot #${slotIndex + 1} (${buildRes.hero.name})`, `
      <input id="modalItemSearch" class="search-input" type="search" placeholder="Search item to put in slot #${slotIndex + 1}..." style="margin-bottom:8px;" />
      <div id="modalItemCat" class="chip-row" style="margin-bottom:8px;"></div>
      <div id="modalItemList"></div>
    `);
    let cat = isBootsSlot ? "Movement" : "All";
    let q = "";
    const draw = () => {
      document.getElementById("modalItemCat").innerHTML = ["All", "Attack", "Magic", "Defense", "Movement"].map(c =>
        `<button class="chip ${cat === c ? "active" : ""}" data-mic="${c}">${c}</button>`
      ).join("");
      document.querySelectorAll("[data-mic]").forEach(btn => {
        btn.onclick = () => { cat = btn.dataset.mic; draw(); };
      });
      const list = b.items.filter(it => {
        if (it.tier < 3) return false;
        if (cat !== "All" && !(it.categories || []).includes(cat)) return false;
        if (q && !it.name.toLowerCase().includes(q) && !(it.searchText || "").includes(q)) return false;
        return true;
      });
      document.getElementById("modalItemList").innerHTML = list.map(it => `
        <div class="rec-row" data-pick-item="${it.slug}">
          ${E.imgTag(E.itemIconUrl(it.slug), E.itemFallbackUrl(it.slug), "", it.name)}
          <div class="rec-main">
            <div class="rec-name">${esc(it.name)} <span class="small gold">${it.cost}g</span></div>
            <div class="rec-sub">${esc(it.shortTag || (it.ability && it.ability.name) || (it.categories || []).join(", "))}</div>
          </div>
        </div>
      `).join("");
      document.querySelectorAll("[data-pick-item]").forEach(el => {
        el.onclick = () => {
          const newItems = buildRes.items.slice();
          newItems[slotIndex] = el.dataset.pickItem;
          state.customBuilds[buildRes.hero.slug] = {
            items: newItems,
            emblem: buildRes.emblem,
            spell: buildRes.spell,
            blessing: buildRes.blessing
          };
          state.draft.selectedBuildId = "custom";
          saveCustomBuilds();
          saveDraft();
          closeModal();
          renderSmartBuild();
          if (hasNative) window.MLBBBridge.showToast("Saved Custom Build for " + buildRes.hero.name);
        };
      });
    };
    const inp = document.getElementById("modalItemSearch");
    inp.oninput = () => { q = inp.value.trim().toLowerCase(); draw(); };
    draw();
  }

  // ==================== PAGE 2: HEROES & 8-TAB DETAIL ====================
  function renderHeroes() {
    const b = E.getBundle();
    if (!b) return;
    const f = state.heroFilter;
    document.getElementById("heroLaneFilter").innerHTML = ["All", ...E.LANES].map(l =>
      `<button class="chip ${f.lane === l ? "active" : ""}" data-hl="${l}">${l}</button>`
    ).join("");
    document.querySelectorAll("[data-hl]").forEach(btn => {
      btn.onclick = () => { f.lane = btn.dataset.hl; renderHeroes(); };
    });

    const sorts = [
      { id: "tier", lbl: "Sort: Tier" },
      { id: "wr", lbl: "Win Rate" },
      { id: "glory", lbl: "Glory+ WR" },
      { id: "ban", lbl: "Ban Rate" },
      { id: "name", lbl: "A-Z" }
    ];
    document.getElementById("heroSortFilter").innerHTML = sorts.map(s =>
      `<button class="chip ${f.sort === s.id ? "active" : ""}" data-hs="${s.id}">${s.lbl}</button>`
    ).join("");
    document.querySelectorAll("[data-hs]").forEach(btn => {
      btn.onclick = () => { f.sort = btn.dataset.hs; renderHeroes(); };
    });

    const tierOrd = { S: 0, A: 1, B: 2, C: 3, D: 4 };
    let list = b.heroes.filter(h => {
      if (f.lane !== "All" && !E.getHeroLanes(h).includes(f.lane)) return false;
      if (f.q && !h.name.toLowerCase().includes(f.q) && !(h.role || []).join(" ").toLowerCase().includes(f.q)) return false;
      return true;
    });

    list.sort((a, b2) => {
      if (f.sort === "tier") return (tierOrd[a.tier] ?? 9) - (tierOrd[b2.tier] ?? 9) || (b2.winRate || 0) - (a.winRate || 0);
      if (f.sort === "wr") return (b2.winRate || 0) - (a.winRate || 0);
      if (f.sort === "glory") return E.getGloryWinRate(b2) - E.getGloryWinRate(a);
      if (f.sort === "ban") return (b2.banRate || 0) - (a.banRate || 0);
      return a.name.localeCompare(b2.name);
    });

    document.getElementById("heroesGrid").innerHTML = list.map(h => {
      const wr = f.sort === "glory" ? E.getGloryWinRate(h) : (h.winRate || 50);
      return `
        <div class="hero-card" data-open-hero="${h.slug}">
          <span class="tier-badge tier-${h.tier || "B"}">${h.tier || "B"}</span>
          ${E.imgTag(E.heroIconUrl(h), E.heroFallbackUrl(h), "", h.name)}
          <div class="hc-name">${esc(h.name)}</div>
          <div class="hc-wr">${wr.toFixed(1)}%</div>
        </div>
      `;
    }).join("");

    document.querySelectorAll("[data-open-hero]").forEach(el => {
      el.onclick = () => openHeroDetail(el.dataset.openHero);
    });
  }

  function openHeroDetail(slug, tab) {
    state.detailHeroSlug = slug;
    state.detailTab = tab || "overview";
    state.detailBuildIdx = 0;
    renderHeroDetail();
    const sheet = document.getElementById("heroDetailSheet");
    sheet.classList.add("open");
    sheet.scrollTop = 0;
  }

  function closeHeroDetail() {
    document.getElementById("heroDetailSheet").classList.remove("open");
    state.detailHeroSlug = null;
  }

  function renderHeroDetail() {
    const h = E.getHero(state.detailHeroSlug);
    if (!h) return;
    const tabs = [
      { id: "overview", lbl: "Overview" },
      { id: "builds", lbl: "Builds" },
      { id: "matchups", lbl: "Matchups" },
      { id: "skills", lbl: "Skills" },
      { id: "stats", lbl: "Stats" },
      { id: "patches", lbl: "Patches" },
      { id: "skins", lbl: "Skins" },
      { id: "lore", lbl: "Lore" }
    ];

    const diffLabel = h.difficulty <= 1 ? "Easy" : h.difficulty === 2 ? "Medium" : "Hard";
    const sheet = document.getElementById("heroDetailSheet");
    sheet.innerHTML = `
      <div class="detail-banner" style="${h.splashArt ? `background-image:linear-gradient(180deg, rgba(11,13,18,0.55), var(--bg) 92%), url('${h.splashArt}');background-size:cover;background-position:center;` : ""}">
        <div style="display:flex;justify-content:space-between;align-items:center;">
          <button id="btnDetailBack" class="btn btn-sm">← Back</button>
          <button id="btnUseInDraft" class="btn btn-gold btn-sm">⚔️ Pick in Draft</button>
        </div>
        <div class="detail-head">
          ${E.imgTag(E.heroIconUrl(h), E.heroFallbackUrl(h), "detail-portrait", h.name)}
          <div>
            <div style="font-size:21px;font-weight:900;line-height:1.15;">${esc(h.name)}</div>
            <div class="small muted" style="font-style:italic;margin-bottom:5px;">"${esc(h.title || "")}"</div>
            <div style="display:flex;flex-wrap:wrap;gap:4px;">
              <span class="tier-badge tier-${h.tier || "B"}">TIER ${h.tier || "B"}</span>
              ${(h.role || []).map(r => `<span class="tier-badge" style="background:rgba(255,255,255,0.08);">${esc(r)}</span>`).join("")}
              ${(h.lane || []).map(l => `<span class="tier-badge" style="background:rgba(230,184,76,0.14);color:var(--gold-bright);">${esc(l)}</span>`).join("")}
              <span class="tier-badge" style="background:rgba(255,255,255,0.06);">${diffLabel}</span>
            </div>
          </div>
        </div>
        <div class="detail-stats-strip">
          <div class="stat-mini">
            <div class="val green">${(h.winRate || 0).toFixed(2)}%</div>
            <div class="lbl">Win Rate ${h.wrDelta ? `(${h.wrDelta > 0 ? "+" : ""}${h.wrDelta})` : ""}</div>
          </div>
          <div class="stat-mini">
            <div class="val">${(h.pickRate || 0).toFixed(2)}%</div>
            <div class="lbl">Pick Rate</div>
          </div>
          <div class="stat-mini">
            <div class="val red">${(h.banRate || 0).toFixed(2)}%</div>
            <div class="lbl">Ban Rate</div>
          </div>
        </div>
      </div>

      <div class="hero-tabs-bar">
        ${tabs.map(t => `<button class="htab ${state.detailTab === t.id ? "active" : ""}" data-htab="${t.id}">${t.lbl}</button>`).join("")}
      </div>

      <div id="heroTabContent" class="detail-body">${renderHeroTabContent(h, state.detailTab)}</div>
    `;

    document.getElementById("btnDetailBack").onclick = closeHeroDetail;
    document.getElementById("btnUseInDraft").onclick = () => {
      state.draft.you = h.slug;
      state.draft.lane = (h.lane && h.lane[0]) || state.draft.lane;
      state.draft.selectedBuildId = "auto";
      saveDraft();
      closeHeroDetail();
      switchPage("draft");
    };
    sheet.querySelectorAll("[data-htab]").forEach(btn => {
      btn.onclick = () => {
        state.detailTab = btn.dataset.htab;
        renderHeroDetail();
      };
    });
    wireHeroTabEvents(h);
  }

  function renderBuildBlock(b) {
    if (!b) return `<div class="small muted">Run OTA Sync to download curated builds for all 134 heroes.</div>`;
    const items = (b.items || []).map(it => typeof it === "string" ? it : it.slug);
    return `
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
        <strong>${esc(b.name)}</strong>
        <span class="small gold">${(b.cost || 0).toLocaleString()}g</span>
      </div>
      ${b.summary ? `<div class="small muted" style="margin-bottom:8px;">${esc(b.summary)}</div>` : ""}
      <div class="build-items-row">
        ${items.map(slug => {
          const it = E.getItem(slug);
          return `
            <div class="item-tile">
              ${E.imgTag(E.itemIconUrl(slug), E.itemFallbackUrl(slug), "", it ? it.name : slug)}
              <div class="it-name">${esc(it ? it.name : slug)}</div>
            </div>
          `;
        }).join("")}
      </div>
      ${b.emblem || b.spell ? `
        <div class="emblem-spell-grid">
          <div class="es-box">
            ${b.emblem ? E.imgTag(E.emblemIconUrl(b.emblem.slug), E.emblemFallbackUrl(b.emblem.slug), "", b.emblem.name) : ""}
            <div><div class="es-label">Emblem</div><div class="es-val">${esc(b.emblem ? b.emblem.name : "-")}</div></div>
          </div>
          <div class="es-box">
            ${b.spell ? E.imgTag(E.spellIconUrl(b.spell.slug), E.spellFallbackUrl(b.spell.slug), "", b.spell.name) : ""}
            <div><div class="es-label">Spell</div><div class="es-val">${esc(b.spell ? b.spell.name : "-")}${b.blessing ? " • " + esc(b.blessing.name) : ""}</div></div>
          </div>
        </div>
      ` : ""}
      ${b.emblem && b.emblem.talents && b.emblem.talents.length ? `
        <div class="talents-row">
          ${b.emblem.talents.map(t => `
            <div class="talent-pill">
              ${E.imgTag(E.talentIconUrl(t.slug), E.talentFallbackUrl(t.slug), "", t.name)}
              <span>${esc(t.name)}</span>
            </div>
          `).join("")}
        </div>
      ` : ""}
    `;
  }

  function renderHeroTabContent(h, tab) {
    // 1. OVERVIEW
    if (tab === "overview") {
      const st = h.stats || {};
      const cd = h.counterData || {};
      const weak = (cd.countersThisHero || []).slice(0, 3);
      const strong = (cd.thisHeroCounters || []).slice(0, 3);
      return `
        ${h.overviewLede ? `<div class="card"><div class="card-title"><span>Overview</span></div><div>${esc(h.overviewLede)}</div></div>` : ""}
        <div class="card">
          <div class="card-title"><span>Default Curated Build</span></div>
          ${renderBuildBlock((h.builds || [])[0])}
        </div>
        ${Object.keys(st).length ? `
          <div class="card">
            <div class="card-title"><span>Hero Attributes</span></div>
            ${[["Offense", st.offense, "#EF4444"], ["Durability", st.durability, "#22C55E"], ["Control Effect", st.controlEffect, "#38BDF8"], ["Difficulty", st.difficulty, "#E6B84C"]].map(([lbl, v, col]) => `
              <div class="bar-row">
                <div class="bar-lbl">${lbl}</div>
                <div class="bar-track"><div class="bar-fill" style="width:${Math.min(100, v || 0)}%;background:${col};"></div></div>
                <div class="bar-num">${v || 0}</div>
              </div>
            `).join("")}
          </div>
        ` : ""}
        ${(weak.length || strong.length) ? `
          <div class="card">
            <div class="card-title"><span>Quick Counter Snapshot</span></div>
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
              <div>
                <div class="small red" style="font-weight:800;margin-bottom:6px;">WEAK AGAINST</div>
                ${weak.map(c => `<div class="small" style="margin-bottom:4px;cursor:pointer;" data-jump-hero="${c.heroSlug}">• ${esc(c.heroName)} <span class="red">+${c.advantagePp}</span></div>`).join("")}
              </div>
              <div>
                <div class="small green" style="font-weight:800;margin-bottom:6px;">STRONG AGAINST</div>
                ${strong.map(c => `<div class="small" style="margin-bottom:4px;cursor:pointer;" data-jump-hero="${c.heroSlug}">• ${esc(c.heroName)} <span class="green">+${c.advantagePp}</span></div>`).join("")}
              </div>
            </div>
          </div>
        ` : ""}
      `;
    }

    // 2. BUILDS
    if (tab === "builds") {
      const builds = h.builds || [];
      if (!builds.length) return `<div class="card small muted">No detailed builds cached yet for ${esc(h.name)}. Run GitHub Sync to pull all 134 hero guides.</div>`;
      const cur = builds[state.detailBuildIdx] || builds[0];
      return `
        <div class="card">
          <div class="card-title">
            <span>Curated Build Paths (${builds.length})</span>
            ${h.buildsPatch ? `<span class="small muted">Reviewed ${esc(h.buildsReviewed || h.buildsPatch)}</span>` : ""}
          </div>
          <div class="chip-row" style="margin-bottom:10px;">
            ${builds.map((b, i) => `<button class="chip ${i === state.detailBuildIdx ? "active" : ""}" data-dbidx="${i}">0${i + 1} ${esc(b.name)}</button>`).join("")}
          </div>
          ${renderBuildBlock(cur)}
        </div>
        ${cur.flexItems && cur.flexItems.length ? `
          <div class="card">
            <div class="card-title"><span>Flex & Situational Swaps</span></div>
            ${cur.flexItems.map(fx => `
              <div class="reason-item" style="margin-bottom:6px;">
                <div><strong>${esc(fx.itemName || fx.item)}</strong> <span class="muted">replaces</span> <strong>${esc(fx.replaceName || fx.replace)}</strong></div>
                <div class="small muted" style="margin-top:2px;">${esc(fx.trigger)}</div>
              </div>
            `).join("")}
          </div>
        ` : ""}
      `;
    }

    // 3. MATCHUPS
    if (tab === "matchups") {
      const cd = h.counterData || {};
      const gp = cd.gamePhase || {};
      const renderList = (arr, isWeak) => arr.map(c => {
        const ch = E.getHero(c.heroSlug);
        const dur = c.winRateByDuration || {};
        return `
          <div class="rec-row" data-jump-hero="${c.heroSlug}">
            ${ch ? E.imgTag(E.heroIconUrl(ch), E.heroFallbackUrl(ch), "", c.heroName) : ""}
            <div class="rec-main">
              <div class="rec-name">
                <span>${esc(c.heroName)}</span>
                <span class="${isWeak ? "red" : "green"}" style="font-size:11px;">+${c.advantagePp} pp</span>
              </div>
              <div class="small muted" style="white-space:normal;">${esc(c.tip || "")}</div>
              ${dur.early ? `<div class="small muted" style="margin-top:3px;">Early ${Math.round(dur.early * 100)}% • Mid ${Math.round(dur.mid * 100)}% • Late ${Math.round(dur.late * 100)}%</div>` : ""}
            </div>
          </div>
        `;
      }).join("") || `<div class="small muted">No matchup data yet.</div>`;

      return `
        ${gp.strongestPhase ? `
          <div class="card">
            <div class="card-title"><span>Game Phase Power Curve</span></div>
            <div class="small">Strongest: <strong class="green" style="text-transform:uppercase;">${esc(gp.strongestPhase)}</strong> • Weakest: <strong class="red" style="text-transform:uppercase;">${esc(gp.weakestPhase || "-")}</strong></div>
          </div>
        ` : ""}
        <div class="card">
          <div class="card-title"><span class="red">⚠️ Counters ${esc(h.name)} (Weak Against)</span></div>
          ${renderList(cd.countersThisHero || [], true)}
        </div>
        <div class="card">
          <div class="card-title"><span class="green">⚔️ ${esc(h.name)} Counters (Strong Against)</span></div>
          ${renderList(cd.thisHeroCounters || [], false)}
        </div>
        ${(h.synergies || []).length ? `
          <div class="card">
            <div class="card-title"><span style="color:var(--blue);">🤝 Best Team Synergies</span></div>
            ${h.synergies.map(s => {
              const sh = E.getHero(s.heroSlug);
              return `
                <div class="rec-row" data-jump-hero="${s.heroSlug}">
                  ${sh ? E.imgTag(E.heroIconUrl(sh), E.heroFallbackUrl(sh), "", s.heroName) : ""}
                  <div class="rec-main">
                    <div class="rec-name">${esc(s.heroName)} <span class="small gold">Synergy ${s.synergyScore}/10</span></div>
                    <div class="small muted" style="white-space:normal;">${esc(s.reason)}</div>
                  </div>
                </div>
              `;
            }).join("")}
          </div>
        ` : ""}
      `;
    }

    // 4. SKILLS & COMBOS
    if (tab === "skills") {
      const sk = h.skills || {};
      const list = sk.list || [];
      return `
        ${sk.upgradePriority || sk.priorityTip ? `
          <div class="card card-gold">
            <div class="card-title"><span>Skill Upgrade Priority</span><span class="gold">${esc(sk.upgradePriority || "")}</span></div>
            <div class="small">${esc(sk.priorityTip || "")}</div>
          </div>
        ` : ""}
        ${list.map(s => `
          <div class="card">
            <div style="display:flex;gap:10px;align-items:center;margin-bottom:6px;">
              ${s.icon ? `<img src="${s.icon}" style="width:42px;height:42px;border-radius:10px;background:var(--surface-3);" loading="lazy" />` : ""}
              <div>
                <div style="font-weight:800;">${esc(s.name)} <span class="tier-badge" style="background:rgba(230,184,76,0.16);color:var(--gold-bright);">${esc(s.type)}</span></div>
                <div class="small muted">
                  ${s.cooldown ? `CD: ${esc(s.cooldown)}` : ""}${s.cooldown && s.manaCost ? " • " : ""}${s.manaCost ? `Mana: ${esc(s.manaCost)}` : ""}
                </div>
              </div>
            </div>
            <div class="small" style="white-space:pre-line;color:#CBD5E1;">${esc(s.description)}</div>
          </div>
        `).join("") || `<div class="card small muted">No skills cached yet for ${esc(h.name)}.</div>`}
        ${(h.combos || []).length ? `
          <div class="card">
            <div class="card-title"><span>⚡ Hero Combos</span></div>
            ${h.combos.map(cb => `
              <div style="margin-bottom:10px;padding-bottom:8px;border-bottom:1px solid var(--border);">
                <div style="font-weight:800;font-size:12px;color:var(--gold-bright);margin-bottom:6px;">${esc(cb.title || cb.type)}</div>
                <div style="display:flex;align-items:center;gap:6px;margin-bottom:6px;flex-wrap:wrap;">
                  ${(cb.skillSequence || []).map((sq, i) => `
                    ${i > 0 ? `<span class="gold">→</span>` : ""}
                    ${sq.skillIcon ? `<img src="${sq.skillIcon}" style="width:32px;height:32px;border-radius:8px;" loading="lazy" />` : `<span class="chip">S${sq.skillId}</span>`}
                  `).join("")}
                </div>
                <div class="small muted">${esc(cb.description)}</div>
              </div>
            `).join("")}
          </div>
        ` : ""}
      `;
    }

    // 5. STATS BY RANK & HISTORY
    if (tab === "stats") {
      const rs = h.rankStats || {};
      const ranks = [
        ["epic", "Epic"], ["legend", "Legend"], ["mythic", "Mythic"],
        ["mythical_honor", "Honor"], ["mythical_glory", "Glory+"]
      ];
      const metrics = Object.keys(rs);
      const hist = h.statsHistory || [];
      return `
        <div class="card">
          <div class="card-title"><span>Win / Pick / Ban Rate by Rank</span></div>
          ${metrics.length ? `
            <div style="overflow-x:auto;">
              <table class="data-table">
                <thead><tr><th>Metric</th>${ranks.map(r => `<th>${r[1]}</th>`).join("")}</tr></thead>
                <tbody>
                  ${metrics.map(m => `
                    <tr>
                      <td><strong>${esc(m)}</strong></td>
                      ${ranks.map(r => {
                        const v = rs[m] && rs[m][r[0]];
                        const cls = m === "Win Rate" ? (v >= 50 ? "green" : "red") : (m === "Ban Rate" && v >= 20 ? "red" : "");
                        return `<td class="${cls}">${v != null ? v + "%" : "-"}</td>`;
                      }).join("")}
                    </tr>
                  `).join("")}
                </tbody>
              </table>
            </div>
          ` : `<div class="small muted">Rank breakdown not synced yet for ${esc(h.name)}.</div>`}
        </div>
        ${hist.length ? `
          <div class="card">
            <div class="card-title"><span>Recent Trend History</span></div>
            <table class="data-table">
              <thead><tr><th>Date</th><th>Win %</th><th>Pick %</th><th>Ban %</th></tr></thead>
              <tbody>
                ${hist.slice().reverse().map(row => `
                  <tr>
                    <td>${esc(row.date)}</td>
                    <td class="${row.winRate >= 50 ? "green" : "red"}">${row.winRate}%</td>
                    <td>${row.pickRate}%</td>
                    <td>${row.banRate}%</td>
                  </tr>
                `).join("")}
              </tbody>
            </table>
          </div>
        ` : ""}
      `;
    }

    // 6. PATCHES
    if (tab === "patches") {
      const patches = h.patches || [];
      if (!patches.length) return `<div class="card small muted">No patch history cached yet for ${esc(h.name)}.</div>`;
      return patches.map(p => `
        <div class="card">
          <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:6px;">
            <div>
              <strong>Patch ${esc(p.version)}</strong>
              <span class="patch-badge pb-${esc(p.type)}" style="margin-left:6px;">${esc(p.type)}</span>
            </div>
            <span class="small muted">${esc(p.date)}</span>
          </div>
          ${p.summary ? `<div class="small" style="margin-bottom:6px;color:#E2E8F0;">${esc(p.summary)}</div>` : ""}
          ${(p.details || []).length ? `
            <ul style="margin:0;padding-left:16px;font-size:11.5px;color:var(--muted);">
              ${p.details.map(d => `<li style="margin-bottom:2px;">${esc(d)}</li>`).join("")}
            </ul>
          ` : ""}
        </div>
      `).join("");
    }

    // 7. SKINS
    if (tab === "skins") {
      const skins = h.skins || [];
      if (!skins.length) return `<div class="card small muted">No skins cached yet for ${esc(h.name)}.</div>`;
      return `
        <div class="skins-grid">
          ${skins.map((s, idx) => `
            <div class="skin-card" data-skin-idx="${idx}">
              <img src="${esc(s.cardUrl || s.hdUrl)}" alt="${esc(s.name)}" loading="lazy" />
              <div class="skin-meta">
                <div class="skin-name">${esc(s.name)}</div>
                <div class="skin-sub">${esc(s.tier || "Skin")}${s.price ? " • " + esc(s.price) : ""}</div>
              </div>
            </div>
          `).join("")}
        </div>
      `;
    }

    // 8. LORE
    if (tab === "lore") {
      const l = h.lore || {};
      return `
        <div class="card">
          <div class="card-title"><span>📖 Backstory</span></div>
          <div style="white-space:pre-line;color:#CBD5E1;">${esc(l.backstory || "No lore text available for this hero yet.")}</div>
        </div>
        ${(l.allies || []).length ? `
          <div class="card">
            <div class="card-title"><span class="green">Allies</span></div>
            ${l.allies.map(a => `
              <div class="rec-row" data-jump-hero="${a.heroSlug}">
                <div class="rec-main">
                  <div class="rec-name">${esc(a.heroName)}</div>
                  <div class="small muted">${esc(a.relationship || "")}</div>
                </div>
              </div>
            `).join("")}
          </div>
        ` : ""}
        ${(l.rivals || []).length ? `
          <div class="card">
            <div class="card-title"><span class="red">Rivals</span></div>
            ${l.rivals.map(r => `
              <div class="rec-row" data-jump-hero="${r.heroSlug}">
                <div class="rec-main">
                  <div class="rec-name">${esc(r.heroName)}</div>
                  <div class="small muted">${esc(r.relationship || "")}</div>
                </div>
              </div>
            `).join("")}
          </div>
        ` : ""}
      `;
    }
    return "";
  }

  function wireHeroTabEvents(h) {
    const body = document.getElementById("heroTabContent");
    if (!body) return;
    body.querySelectorAll("[data-dbidx]").forEach(btn => {
      btn.onclick = () => {
        state.detailBuildIdx = parseInt(btn.dataset.dbidx, 10);
        renderHeroDetail();
      };
    });
    body.querySelectorAll("[data-jump-hero]").forEach(el => {
      el.onclick = () => {
        const target = el.dataset.jumpHero;
        if (E.getHero(target)) openHeroDetail(target, "overview");
      };
    });
    body.querySelectorAll("[data-skin-idx]").forEach(el => {
      el.onclick = () => {
        const s = (h.skins || [])[parseInt(el.dataset.skinIdx, 10)];
        if (!s) return;
        openModal(`${h.name} — ${s.name}`, `
          <img src="${esc(s.hdUrl || s.cardUrl)}" style="width:100%;border-radius:10px;display:block;margin-bottom:8px;" />
          <div class="small muted">${esc(s.tier || "")}${s.price ? " • Price: " + esc(s.price) : ""}</div>
        `);
      };
    });
  }

  // ==================== PAGE 3: TIER LIST ====================
  function renderTierList() {
    const b = E.getBundle();
    if (!b) return;
    const f = state.tierFilter;
    const btnRank = document.getElementById("btnTierRankToggle");
    btnRank.textContent = f.glory ? "🏆 Mythical Glory+" : "All Ranks";

    document.getElementById("tierLaneFilter").innerHTML = ["All", ...E.LANES].map(l =>
      `<button class="chip ${f.lane === l ? "active" : ""}" data-tl="${l}">${l}</button>`
    ).join("");
    document.querySelectorAll("[data-tl]").forEach(btn => {
      btn.onclick = () => { f.lane = btn.dataset.tl; renderTierList(); };
    });

    const filtered = b.heroes.filter(h => f.lane === "All" || E.getHeroLanes(h).includes(f.lane));
    const groups = { S: [], A: [], B: [], C: [], D: [] };
    filtered.forEach(h => {
      let tier = h.tier || "B";
      if (f.glory) {
        const gwr = E.getGloryWinRate(h);
        const gbr = (h.rankStats && h.rankStats["Ban Rate"] && h.rankStats["Ban Rate"]["mythical_glory"]) || h.banRate || 0;
        const sc = gwr + gbr * 0.08;
        tier = sc >= 55.5 ? "S" : sc >= 52 ? "A" : sc >= 49.5 ? "B" : sc >= 47.5 ? "C" : "D";
      }
      (groups[tier] || groups.B).push(h);
    });

    document.getElementById("tierListContainer").innerHTML = ["S", "A", "B", "C", "D"].map(t => {
      const arr = groups[t].sort((a, b2) => (f.glory ? E.getGloryWinRate(b2) - E.getGloryWinRate(a) : (b2.winRate || 0) - (a.winRate || 0)));
      if (!arr.length) return "";
      return `
        <div class="card">
          <div class="card-title">
            <span><span class="tier-badge tier-${t}">${t} TIER</span> (${arr.length})</span>
          </div>
          <div class="hero-grid">
            ${arr.map(h => {
              const wr = f.glory ? E.getGloryWinRate(h) : (h.winRate || 50);
              return `
                <div class="hero-card" data-tier-hero="${h.slug}">
                  ${E.imgTag(E.heroIconUrl(h), E.heroFallbackUrl(h), "", h.name)}
                  <div class="hc-name">${esc(h.name)}</div>
                  <div class="hc-wr">${wr.toFixed(1)}%</div>
                </div>
              `;
            }).join("")}
          </div>
        </div>
      `;
    }).join("");

    document.querySelectorAll("[data-tier-hero]").forEach(el => {
      el.onclick = () => openHeroDetail(el.dataset.tierHero);
    });
  }

  // ==================== PAGE 4: ITEMS ====================
  function renderItems() {
    const b = E.getBundle();
    if (!b) return;
    const f = state.itemFilter;
    const cats = ["All", "Attack", "Magic", "Defense", "Movement", "Roaming", "Jungling"];
    document.getElementById("itemCatFilter").innerHTML = cats.map(c =>
      `<button class="chip ${f.cat === c ? "active" : ""}" data-ic="${c}">${c}</button>`
    ).join("");
    document.querySelectorAll("[data-ic]").forEach(btn => {
      btn.onclick = () => { f.cat = btn.dataset.ic; renderItems(); };
    });

    const list = b.items.filter(it => {
      if (f.cat !== "All" && !(it.categories || []).includes(f.cat)) return false;
      if (f.q && !it.name.toLowerCase().includes(f.q) && !(it.searchText || "").toLowerCase().includes(f.q)) return false;
      return true;
    }).sort((a, b2) => (b2.tier - a.tier) || (b2.cost - a.cost));

    document.getElementById("itemsList").innerHTML = list.map(it => {
      const statsStr = Object.entries(it.stats || {}).map(([k, v]) => `+${v} ${k}`).join(" • ");
      return `
        <div class="card" style="padding:10px;margin-bottom:8px;">
          <div style="display:flex;gap:10px;align-items:center;">
            ${E.imgTag(E.itemIconUrl(it.slug), E.itemFallbackUrl(it.slug), "", it.name).replace("<img ", '<img style="width:44px;height:44px;border-radius:50%;flex-shrink:0;" ')}
            <div style="flex:1;min-width:0;">
              <div style="display:flex;justify-content:space-between;align-items:center;">
                <strong>${esc(it.name)}</strong>
                <span class="small gold">${it.cost}g • T${it.tier}</span>
              </div>
              <div class="small" style="color:var(--blue);">${esc(statsStr || (it.categories || []).join(", "))}</div>
              ${it.ability ? `<div class="small gold">${esc(it.ability.kind || "Passive")}: ${esc(it.ability.name)}</div>` : ""}
              ${it.searchText ? `<div class="small muted" style="margin-top:2px;">${esc(it.searchText)}</div>` : ""}
            </div>
          </div>
        </div>
      `;
    }).join("");
  }

  // ==================== PAGE 5: SETTINGS ====================
  function renderSettings() {
    const b = E.getBundle();
    const diag = document.getElementById("syncDiagnostics");
    if (diag && b) {
      const fullCnt = (b.heroes || []).filter(h => h.builds && h.builds.length > 0).length;
      diag.innerHTML = `Version: <strong>v${esc(state.appInfo.version)}</strong> • Patch: <strong class="gold">${esc(b.patch)}</strong> • Heroes: <strong>${b.heroCount}</strong> (Full 8-Tab: ${fullCnt}) • Items: <strong>${b.itemCount}</strong><br/>Synced: ${esc(b.syncedAt || "-")} • OTA Active: ${state.appInfo.hasOtaBundle ? "Yes" : "Bundled"}`;
    }
    const otaInp = document.getElementById("otaUrlInput");
    if (otaInp && !otaInp.value) otaInp.value = state.appInfo.otaUrl || "";
    const pinBtn = document.getElementById("btnTogglePin");
    if (pinBtn) pinBtn.textContent = `📌 Pin Pill: ${state.appInfo.pinned ? "ON" : "OFF"}`;
    const cc = document.getElementById("customBuildsCount");
    if (cc) cc.textContent = `Saved Custom Builds: ${Object.keys(state.customBuilds).length} heroes`;
  }

  // ==================== GLOBAL WIRE-UP ====================
  document.querySelectorAll(".nav-btn").forEach(b => {
    b.onclick = () => switchPage(b.dataset.page);
  });
  document.getElementById("modalCloseBtn").onclick = closeModal;
  document.getElementById("modalBackdrop").onclick = (ev) => {
    if (ev.target.id === "modalBackdrop") closeModal();
  };

  document.getElementById("btnTopOverlay").onclick = () => {
    if (hasNative) window.MLBBBridge.startOverlay();
    else alert("Overlay runs natively inside the Android APK.");
  };
  document.getElementById("btnStartOv").onclick = () => hasNative && window.MLBBBridge.startOverlay();
  document.getElementById("btnStopOv").onclick = () => hasNative && window.MLBBBridge.stopOverlay();
  document.getElementById("btnTogglePin").onclick = () => {
    state.appInfo.pinned = !state.appInfo.pinned;
    if (hasNative) window.MLBBBridge.setPinned(state.appInfo.pinned);
    renderSettings();
  };
  document.getElementById("btnResetPill").onclick = () => hasNative && window.MLBBBridge.resetPillPosition();

  document.getElementById("btnSafe1v2").onclick = () => {
    state.draft.safeLane1v2 = !state.draft.safeLane1v2;
    saveDraft(); renderDraft();
  };
  document.getElementById("btnGloryMeta").onclick = () => {
    state.draft.useGloryMeta = !state.draft.useGloryMeta;
    saveDraft(); renderDraft();
  };
  document.getElementById("btnResetDraft").onclick = () => {
    state.draft.you = null;
    state.draft.ally = null;
    state.draft.enemies = [null, null, null, null, null];
    state.draft.fed = {};
    state.draft.selectedBuildId = "auto";
    state.activeSlot = "you";
    saveDraft(); renderDraft();
  };

  document.getElementById("heroSearch").oninput = (ev) => {
    state.heroFilter.q = ev.target.value.trim().toLowerCase();
    renderHeroes();
  };
  document.getElementById("btnTierRankToggle").onclick = () => {
    state.tierFilter.glory = !state.tierFilter.glory;
    renderTierList();
  };
  document.getElementById("itemSearch").oninput = (ev) => {
    state.itemFilter.q = ev.target.value.trim().toLowerCase();
    renderItems();
  };

  document.getElementById("btnSaveOta").onclick = () => {
    const url = document.getElementById("otaUrlInput").value.trim();
    state.appInfo.otaUrl = url;
    if (hasNative) {
      window.MLBBBridge.setOtaUrl(url);
      window.MLBBBridge.showToast("OTA URL saved");
    }
  };
  document.getElementById("btnSyncOta").onclick = () => {
    const url = document.getElementById("otaUrlInput").value.trim();
    document.getElementById("otaStatusMsg").textContent = "⏳ Syncing latest MLBBHub data...";
    if (hasNative) {
      window.MLBBBridge.setOtaUrl(url);
      window.MLBBBridge.syncOtaNow(url);
    }
  };
  document.getElementById("btnClearCustom").onclick = () => {
    state.customBuilds = {};
    saveCustomBuilds();
    renderSettings();
    renderDraft();
  };

  loadPersisted();
  loadBundle();
})();
