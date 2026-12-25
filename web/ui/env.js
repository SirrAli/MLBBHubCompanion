const IS_OVERLAY = new URLSearchParams(location.search).get('mode') === 'overlay';
const HAS_BRIDGE = typeof window.AndroidBridge !== 'undefined';
const DEFAULT_OTA_URL = 'https://raw.githubusercontent.com/SirrAli/MLBBHubCompanion/main/app/src/main/assets/master_mlbb.json';
const LANE_IMG = {
  All: 'icons/lanes/lane_all.png', EXP: 'icons/lanes/lane_exp.png',
  Jungle: 'icons/lanes/lane_jungle.png', Mid: 'icons/lanes/lane_mid.png',
  Gold: 'icons/lanes/lane_gold.png', Roam: 'icons/lanes/lane_roam.png'
};
const CHART_COLORS = ['#56B4FF', '#F2C14E', '#F43F5E', '#A855F7', '#38BDF8', '#10B981'];
const SPELL_DESCS = {
  flicker: 'Instant blink in target direction + brief Hybrid Defense boost. Universal playmaker & escape.',
  retribution: 'Required for Junglers — deals True Damage to creeps/objectives and unlocks Jungle Blessing.',
  inspire: 'Massive Attack Speed boost, ignores Physical Defense & heals per basic attack for 8 hits.',
  purify: 'Cleanses all debuffs (except Suppression) and grants 1.2s CC immunity + Movement Speed.',
  vengeance: '35% Damage Reduction for 3s while reflecting 35% of incoming damage back as Magic Damage.',
  flameshot: 'Long-range magic snipe that knocks back nearby enemies and deals scaling damage at distance.',
  execute: 'True Damage finisher scaling with enemy lost HP; resets 40% CD on kill.',
  sprint: 'Removes slows, grants slow immunity & massive decaying Movement Speed for 6s.',
  aegis: 'Grants an instant protective shield absorbing burst damage.',
  revitalize: 'Summons a Healing Spring restoring ally HP and boosting shield/regen effects.',
  petrify: 'Petrifies nearby enemies for 0.8s and slows them afterward — great for combo setups.',
  arrival: 'Teleports to an allied turret or minion with a burst of Movement Speed for split-pushing.'
};
const STORE_DRAFT_KEY = 'mlbbhub_draft_v3';
const STORE_CUSTOM_KEY = 'mlbbhub_custom_v3';
const STORE_FAVS_KEY = 'mlbbhub_favs_v3';
const STORE_RECENT_KEY = 'mlbbhub_recent_v3';
const STORE_HISTORY_KEY = 'mlbbhub_pick_history_v1';
const STORE_PREFS_KEY = 'mlbbhub_prefs_v3';

if (IS_OVERLAY) state.tab = 'draft';
