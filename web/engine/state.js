const STORE_DRAFT_KEY = 'mlbbhub_draft_v3';
const STORE_CUSTOM_KEY = 'mlbbhub_custom_v3';
const STORE_FAVS_KEY = 'mlbbhub_favs_v3';
const STORE_RECENT_KEY = 'mlbbhub_recent_v3';
const STORE_PREFS_KEY = 'mlbbhub_prefs_v3';

const state = {
  db: null,
  heroMap: new Map(),
  itemMap: new Map(),
  itemUsageMap: new Map(),
  emblemUsageMap: new Map(),
  talentUsageMap: new Map(),
  spellUsageMap: new Map(),
  tab: IS_OVERLAY ? 'draft' : 'builds',
  buildsFilter: { q: '', lane: 'All', sort: 'tier', glory: false, favsOnly: false },
  tierFilter: { lane: 'All', glory: true },
  itemFilter: { q: '', cat: 'All', tierView: false },
  emblemSubTab: 'all',
  statsFilter: { rank: 'mythical_glory', lane: 'All', sortCol: 'wr', sortDir: -1, chartMetric: 'Win Rate', compareSlugs: ['miya', 'hirara'] },
  patchFilter: 'ALL',
  draft: {
    lane: 'Gold', you: null, ally: null, allySpell: '',
    enemies: [null, null, null, null, null], // [EXP, Jungle, Mid, Gold, Roam]
    fed: {}, manualThreats: [], excludedCounters: [],
    poolOnly: false, safeLane1v2: false, useGloryMeta: true,
    selectedBuildId: 'auto',
    setupCollapsed: false, threatsOpen: false, compareOpen: false,
    emblemCollapsed: false, countersCollapsed: false, skillsCollapsed: false, activeSpareSwap: null,
  },
  swapEnemyMode: false,
  swapEnemySourceIdx: null,
  pickerSwapMode: false,
  pickerSwapSourceIdx: null,
  customBuilds: {},
  favorites: [],
  recentPicks: [],
  prefs: { otaUrl: DEFAULT_OTA_URL, opacity: 92, lastSilentOta: 0 },
  sim: { blueBans:[null,null,null], redBans:[null,null,null], bluePicks:[null,null,null,null,null], redPicks:[null,null,null,null,null] },
  guide: { slug: null, tab: 'overview', buildIdx: 0, showCompare: false },
  picker: { mode: 'draft', slot: 'you', lane: 'All', q: '', searchOpen: true, sort: 'smart', simTarget: null },
  editor: { heroSlug: null, slotNum: 0, label: 'Custom #1', tab: 'items', items: [], emblem: null, spell: null, blessing: null, activeSlot: 0, activeTalentIdx: 0, cat: 'All', q: '' },
  inGameFocus: false,
  lastAnalysis: null,
  lastFedFlashSlug: null,
};
