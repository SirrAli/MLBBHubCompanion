const IS_OVERLAY = new URLSearchParams(location.search).get('mode') === 'overlay';
const HAS_BRIDGE = typeof window.AndroidBridge !== 'undefined';
const DEFAULT_OTA_URL = 'https://raw.githubusercontent.com/SirrAli/MLBBHubCompanion/main/app/src/main/assets/master_mlbb.json';
