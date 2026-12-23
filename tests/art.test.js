const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const { heroArtUrl, skinArtUrl, skinArtTag, artFile, ART_FOCUS } = new Function('window', `${read('web/ui/art-focus.js')}\n${read('web/ui/dom.js')}\nreturn { heroArtUrl, skinArtUrl, skinArtTag, artFile, ART_FOCUS };`)({});
const { heroes } = JSON.parse(read('app/src/main/assets/master_mlbb.json'));

test('every hero has large art with its own file name', () => {
  const files = heroes.map(h => artFile(heroArtUrl(h)));
  for (const f of files) assert.match(f, /^icons\/art\/[\w.-]+\.(webp|jpe?g|png)$/);
  assert.equal(new Set(files).size, heroes.length);
});

// tests/test_sync.py checks the same cases for the script that puts the pictures in the APK.
test('the default look comes first, then the smaller art', () => {
  const event = { tier: 'Common', hdUrl: 'https://x/event.webp' }, small = 'https://x/small.jpg';
  assert.equal(heroArtUrl({ skins: [event, { tier: 'Default', hdUrl: 'https://x/default.webp' }], splashArt: small }), 'https://x/default.webp');
  assert.equal(heroArtUrl({ skins: [event], splashArt: small }), small);
  assert.equal(heroArtUrl({ skins: [{ tier: 'Default', hdUrl: '' }], splashArt: small }), small);
  assert.equal(heroArtUrl({}), '');
});

test('every skin has a picture, and two different pictures never share a file name', () => {
  const urls = new Set(heroes.flatMap(h => (h.skins || []).map(skinArtUrl)));
  assert.ok(!urls.has(''));
  assert.equal(new Set([...urls].map(artFile)).size, urls.size);
});

test('a skin tries the app, then its large picture online, then its card', () => {
  const html = skinArtTag({ name: 'X', hdUrl: 'https://x/big.webp', cardUrl: 'https://x/card.webp' }, 'c');
  assert.match(html, /src="icons\/art\/big\.webp" data-next="https:\/\/x\/big\.webp https:\/\/x\/card\.webp"/);
});

test('art positions belong to real heroes', () => {
  const slugs = new Set(heroes.map(h => h.slug));
  for (const [slug, x] of Object.entries(ART_FOCUS)) assert.ok(slugs.has(slug) && x >= 0 && x <= 100, slug);
});
