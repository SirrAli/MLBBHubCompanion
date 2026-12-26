// ==================== BEFORE THE MATCH, OR IN IT ====================
// Emblems, talents and the spell can be changed until the match starts, so the first pin against a team shows them.
// Once they were shown and the draft is in In-Game mode, the bar needs only the items.
const MATCH_MS = 40 * 60 * 1000;   // longer than a match: an older draft is not the one being played
const enemyTeam = () => state.draft.enemies.filter(Boolean).sort().join();
const showsEmblems = () => !state.inGameFocus || state.draft.emblemsShownFor !== enemyTeam();
const isMatchOn = () => state.draft.emblemsShownFor === enemyTeam() && Date.now() - state.draft.emblemsShownAt < MATCH_MS;
function emblemsWereShown() {
  state.draft.emblemsShownFor = enemyTeam();
  state.draft.emblemsShownAt = Date.now();
  saveDraftStorage();
}

// In-Game mode leaves only what is needed once the match has started. A new enemy team ends it.
function setInGameFocus(on) {
  state.inGameFocus = on;
  document.body.classList.toggle('ingame-focus', on);
  state.draft.setupCollapsed = on;
  if (on) state.draft.threatsOpen = false;
  try { if (HAS_BRIDGE && window.AndroidBridge.syncDraftInGameState) window.AndroidBridge.syncDraftInGameState(on); } catch (_) {}
}
const leaveInGameFocus = () => { if (state.inGameFocus) setInGameFocus(false); };
function toggleInGameFocus() {
  setInGameFocus(!state.inGameFocus);
  if (state.inGameFocus) emblemsWereShown(); // the player says the match has started
  renderDraftTab();
  if (state.lastAnalysis) renderDraftOutput(state.lastAnalysis);
}
