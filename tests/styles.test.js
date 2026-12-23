const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path');
const html = fs.readFileSync(path.join(__dirname, '../app/src/main/assets/mlbb_companion.html'), 'utf8');

test('the page needs no script or stylesheet from the internet', () => {
  assert.doesNotMatch(html, /<script[^>]+src=|<link[^>]+stylesheet/i);
});

test('every class has a style: after adding a new one, run "npm run css"', () => {
  const css = [...html.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].map(m => m[1]).join('\n').replace(/\\/g, '');
  const markup = html.replace(/<style[\s\S]*?<\/style>/g, '');
  // Names that only mark elements for scripts.
  const hooks = new Set(['picker-chain-drag', 'enemy-drag-card', 'brand-logo-btn', 'overlay-hide', 'dark']);
  const used = new Set();
  for (const m of markup.matchAll(/class="((?:\$\{[^}]*\}|[^"])*)"/g))
    m[1].replace(/\$\{[^}]*\}\S*/g, ' ').split(/\s+/).forEach(c => { if (/^[a-z][\w\-:./%[\]#()]*$/i.test(c)) used.add(c); });
  const missing = [...used].filter(c => !hooks.has(c) && !css.includes('.' + c));
  assert.ok(used.size > 200);
  assert.deepEqual(missing, []);
});

test('every icon that is used exists', () => {
  const have = new Set([...html.matchAll(/<symbol id="i-([\w-]+)"/g)].map(m => m[1]));
  const used = [...html.matchAll(/href="#i-([\w-]+)"|\bic\('([\w-]+)'\)/g)].map(m => m[1] || m[2]);
  assert.deepEqual([...new Set(used)].filter(n => !have.has(n)), []);
});
