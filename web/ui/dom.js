const $ = id => document.getElementById(id);
const esc = s => String(s == null ? '' : s)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const ic = name => `<svg class="ic" aria-hidden="true"><use href="#i-${name}"/></svg>`;

function haptic(style) {
  try { if (HAS_BRIDGE && window.AndroidBridge.haptic) window.AndroidBridge.haptic(style || 'light'); } catch (_) {}
}

let toastTimer = null;
function showToast(msg) {
  const el = $('app-toast');
  if (!el) return;
  el.textContent = msg;
  el.classList.remove('toast-animate-in');
  void el.offsetWidth;
  el.classList.add('show', 'toast-animate-in');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show', 'toast-animate-in'), 2600);
}

function copyTextToClipboard(text, label) {
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(() => showToast(label || 'Copied!'));
      return;
    }
  } catch (_) {}
  const ta = document.createElement('textarea');
  ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
  document.body.appendChild(ta); ta.select();
  try { document.execCommand('copy'); showToast(label || 'Copied!'); } catch (_) { showToast('Copy not supported'); }
  ta.remove();
}

function animateModalOpen(el) {
  if (!el) return;
  el.classList.remove('hidden', 'modal-backdrop-closing');
  el.classList.add('modal-backdrop-open');
}
function animateModalClose(el, cb) {
  if (!el || el.classList.contains('hidden')) { if (cb) cb(); return; }
  el.classList.remove('modal-backdrop-open');
  el.classList.add('modal-backdrop-closing');
  setTimeout(() => {
    el.classList.add('hidden');
    el.classList.remove('modal-backdrop-closing');
    if (cb) cb();
  }, 190);
}

// HD PNG Offline Icons + Online CDN Fallback
const heroIcon = h => h ? `icons/heroes/${h.slug}.png` : '';
const heroFb = h => h ? (h.portrait || h.splashArt || '') : '';
// Large art. Each file is named after its address, so art that is new or changed after the APK was built
// is not found in the app and loads online. scripts/sync_mlbbhub.py (picture_urls) must pick the same addresses.
const heroArtUrl = h => h ? ((h.skins || []).find(s => s.tier === 'Default' && s.hdUrl)?.hdUrl || h.splashArt || '') : '';
const skinArtUrl = s => s ? (s.hdUrl || s.cardUrl || '') : '';
const artFile = url => url ? `icons/art/${url.split('/').pop()}` : '';
function artTag(url, spare, attrs) {
  if (!url) return '';
  const next = spare && spare !== url ? `${url} ${spare}` : url;
  return `<img src="${esc(artFile(url))}" data-next="${esc(next)}" ${attrs} onerror="window._artFallback(this)" />`;
}
const heroArtTag = (h, cls) => artTag(heroArtUrl(h), h.splashArt, `class="${cls}" style="--art-x:${ART_FOCUS[h.slug] ?? 50}%" alt=""`);
const skinArtTag = (s, cls) => artTag(skinArtUrl(s), s.cardUrl, `class="${cls}" style="object-position:50% 15%" alt="${esc(s.name)}" loading="lazy" decoding="async"`);
window._artFallback = function (img) {
  const [url, ...rest] = (img.dataset.next || '').split(' ');
  if (!url) { img.remove(); return; }
  img.dataset.next = rest.join(' ');
  img.src = url;
};
const itemIcon = slug => slug ? `icons/items/${slug}.png` : '';
const itemFb = slug => slug ? `https://mlbbhub.com/images/items/${slug}.webp` : '';
const emblemIcon = slug => slug ? `icons/emblems/${slug}.png` : '';
const emblemFb = slug => slug ? `https://mlbbhub.com/images/emblems/${slug}.webp` : '';
const talentIcon = slug => slug ? `icons/talents/${slug}.png` : '';
const talentFb = slug => slug ? `https://mlbbhub.com/images/talents/${slug}.webp` : '';
const spellIcon = slug => slug ? `icons/spells/${slug}.png` : '';
const spellFb = slug => slug ? `https://mlbbhub.com/images/spells/${slug}.webp` : '';
const skillIcon = sk => sk ? (sk.localIcon || sk.icon || '') : '';
const skillFb = sk => sk ? (sk.icon || '') : '';

window._imgFallback = function (img, fb) {
  if (!img.dataset.fb && fb) { img.dataset.fb = '1'; img.src = fb; }
  else if (img.dataset.fb !== '2') {
    img.dataset.fb = '2';
    const letters = (img.alt || '?').replace(/[^A-Za-z0-9 -]/g, '').split(/[ -]+/).map(w => w[0] || '').join('').slice(0, 2).toUpperCase() || '?';
    img.src = 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48"><rect width="48" height="48" fill="#1B2A4A"/><path d="M0 48 48 0v48z" fill="#22365E"/><text x="24" y="31" text-anchor="middle" font-family="sans-serif" font-weight="700" font-size="19" fill="#8FA9D6">${letters}</text></svg>`);
  }
};
function imgTag(primary, fallback, cls, alt) {
  const safeFb = (fallback || '').replace(/'/g, "\\'");
  return `<img src="${esc(primary)}" class="${cls || ''}" alt="${esc(alt || '')}" loading="lazy" onerror="window._imgFallback(this,'${safeFb}')" />`;
}

// Official MLBB Lane Icon Renderer: uses exact official MLBB in-game 192px HD PNG emblems!
function renderLaneGraphic(lane, szCls) {
  return `<img src="${LANE_IMG[lane] || LANE_IMG.All}" class="${szCls || 'w-4 h-4'} object-contain shrink-0" alt="${esc(lane)}" />`;
}

function laneMedallion(lane, active, sz) {
  const boxSz = sz || 'w-6 h-6';
  const innerSz = sz === 'w-4 h-4' ? 'w-3 h-3' : (sz === 'w-5 h-5' ? 'w-3.5 h-3.5' : 'w-4 h-4');
  return `<span class="lane-medallion ${active ? 'lane-medallion-active' : ''} ${boxSz} shrink-0">${renderLaneGraphic(lane, innerSz)}</span>`;
}
