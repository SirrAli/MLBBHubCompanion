const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const page = import('../scripts/build_page.mjs');

test('the page phones download matches web/: after a change, run "npm run build"', async () => {
  const { buildPage, PAGE } = await page;
  assert.ok(fs.readFileSync(PAGE, 'utf8') === buildPage(), 'mlbb_companion.html is out of date');
});

test('every file in web/ is part of the page, once', async () => {
  const { WEB } = await page;
  const used = [...fs.readFileSync(path.join(WEB, 'page.html'), 'utf8').matchAll(/@include (\S+)/g)].map(m => m[1]).sort();
  const files = ['engine', 'styles', 'ui'].flatMap(d => fs.readdirSync(path.join(WEB, d)).map(f => `${d}/${f}`)).sort();
  assert.deepEqual(used, files);
});

test('phones accept the page as an update', async () => {
  const { buildPage } = await page, html = buildPage();
  // The checks MainActivity.kt and OtaDbHelper.kt make before replacing the page on a phone.
  assert.match(html, /^<!DOCTYPE html>/i);
  assert.match(html, /<\/html>/i);
  assert.match(Buffer.from(html).subarray(0, 1024).toString(), /OTA_ENGINE_VER\s*:\s*\d+(\.\d+)*/);
  assert.ok(html.length > 40000 && html.length < 4000000 && html.includes('computeCounterBuild') && !html.includes('@include'));
  for (const m of html.matchAll(/<script>([\s\S]*?)<\/script>/g)) new Function(m[1]);
});

test('a picture\'s address and name cannot add code to the page', () => {
  const load = require('./load_engine');
  const { imgTag } = load({ ui: ['ui/dom.js'], names: 'imgTag', globals: { window: {}, document: {}, HAS_BRIDGE: false } });
  const odd = `x"'><script>alert(1)</script>`;
  const tag = imgTag(odd, odd, '', odd);
  assert.equal(tag.match(/[<>]/g).length, 2);
  assert.doesNotMatch(tag.replace(/&quot;/g, ''), /x"/);
  assert.match(tag, /onerror="window\._imgFallback\(this\)" \/>$/);
});

test('every screen shows the same version', () => {
  const ui = fs.readdirSync(path.join(ROOT, 'web/ui')).map(f => fs.readFileSync(path.join(ROOT, 'web/ui', f), 'utf8')).join('\n');
  assert.doesNotMatch(ui, /(?:MLBBHub|COMPANION) v\d/);
  const versions = [...fs.readFileSync(path.join(ROOT, 'web/page.html'), 'utf8').matchAll(/(?:OTA_ENGINE_VER: |(?:Companion |MLBBHub |>)v)(\d+\.\d+\.\d+)/g)].map(m => m[1]);
  assert.ok(versions.length >= 4);
  assert.equal(new Set(versions).size, 1);
});

test('a page that fails to start asks for a repaired version', async () => {
  const { buildPage } = await page;
  const [, code] = buildPage().match(/<script>([\s\S]*?)<\/script>/);
  const run = (started, stored = {}, search = '') => {
    const asked = [];
    let later;
    require('vm').runInNewContext(code, {
      window: { appStarted: started, AndroidBridge: { syncOtaDatabase: url => asked.push(url) } },
      URLSearchParams, location: { search }, setTimeout: f => { later = f; },
      localStorage: { getItem: k => stored[k] ?? null, setItem: (k, v) => { stored[k] = v; } },
    });
    later?.();
    return asked;
  };
  assert.deepEqual(run(true), []);
  assert.deepEqual(run(undefined, {}, '?mode=overlay'), []);
  const stored = {};
  assert.deepEqual(run(undefined, stored), ['']);
  assert.deepEqual(run(undefined, stored), [], 'not again right away');
});
