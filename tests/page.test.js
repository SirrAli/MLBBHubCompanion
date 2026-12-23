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
