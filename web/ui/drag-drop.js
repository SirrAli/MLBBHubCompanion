// ==================== DRAG & DROP REORDER ====================
let _suppressDragClickUntil = 0;
function wireEnemyDragDrop(selector, dataAttr, onSwapped) {
  const cards = document.querySelectorAll(selector);
  let dragIdx = null, ghost = null, pressTimer = null, dragging = false, startX = 0, startY = 0;
  function cleanup() {
    clearTimeout(pressTimer); pressTimer = null;
    window.removeEventListener('pointermove', onWinMove);
    window.removeEventListener('pointerup', onWinUp);
    window.removeEventListener('pointercancel', cleanup);
    if (ghost) { ghost.remove(); ghost = null; }
    document.querySelectorAll('.enemy-slot-dragging-src,.enemy-slot-drop-hover').forEach(el => el.classList.remove('enemy-slot-dragging-src','enemy-slot-drop-hover'));
    dragIdx = null; dragging = false;
  }
  function onWinMove(ev) {
    if (!dragging) {
      if (pressTimer && Math.hypot(ev.clientX - startX, ev.clientY - startY) > 10) {
        cleanup();
      }
      return;
    }
    if (!ghost) return;
    ev.preventDefault();
    ghost.style.left = ev.clientX + 'px'; ghost.style.top = ev.clientY + 'px';
    document.querySelectorAll('.enemy-slot-drop-hover').forEach(x => x.classList.remove('enemy-slot-drop-hover'));
    const hit = document.elementFromPoint(ev.clientX, ev.clientY)?.closest(selector);
    if (hit && parseInt(hit.dataset[dataAttr], 10) !== dragIdx) hit.classList.add('enemy-slot-drop-hover');
  }
  function onWinUp(ev) {
    const wasDragging = dragging;
    const srcIdx = dragIdx;
    if (wasDragging) {
      _suppressDragClickUntil = Date.now() + 320;
      const hit = document.elementFromPoint(ev.clientX, ev.clientY)?.closest(selector);
      if (hit) {
        const targetIdx = parseInt(hit.dataset[dataAttr], 10);
        if (!isNaN(targetIdx) && targetIdx !== srcIdx) {
          const tmp = state.draft.enemies[srcIdx];
          state.draft.enemies[srcIdx] = state.draft.enemies[targetIdx];
          state.draft.enemies[targetIdx] = tmp;
          saveDraftStorage(); haptic('light');
        }
      }
    }
    cleanup();
    if (wasDragging && onSwapped) onSwapped();
  }
  cards.forEach(card => {
    const idx = parseInt(card.dataset[dataAttr], 10);
    if (isNaN(idx) || !state.draft.enemies[idx]) return;
    card.addEventListener('contextmenu', ev => ev.preventDefault());
    // Otherwise the browser takes the drag for a scroll, ends it when the finger moves up or down, and swallows the next tap.
    card.addEventListener('touchmove', ev => { if (dragging) ev.preventDefault(); }, { passive: false });
    card.addEventListener('pointerdown', ev => {
      if (ev.button && ev.button !== 0) return;
      if (ev.target.closest('button[data-action="clear-draft-slot"],button[data-action="toggle-enemy-fed"],button[data-action="picker-clear-enemy-slot"]')) return;
      cleanup();
      startX = ev.clientX; startY = ev.clientY;
      window.addEventListener('pointermove', onWinMove, { passive: false });
      window.addEventListener('pointerup', onWinUp);
      window.addEventListener('pointercancel', cleanup);
      pressTimer = setTimeout(() => {
        pressTimer = null;
        dragging = true; dragIdx = idx; haptic('medium');
        card.classList.add('enemy-slot-dragging-src');
        const eh = getHero(state.draft.enemies[idx]);
        if (!eh) { cleanup(); return; }
        ghost = document.createElement('div');
        ghost.id = 'enemy-drag-ghost';
        ghost.innerHTML = `${imgTag(heroIcon(eh), heroFb(eh), 'w-11 h-11 rounded-xl object-cover', eh.name)}<span class="text-[10px] font-black text-hexGold truncate w-full text-center">${esc(eh.name)}</span>`;
        ghost.style.left = startX + 'px'; ghost.style.top = startY + 'px';
        document.body.appendChild(ghost);
      }, 260);
    });
  });
}
