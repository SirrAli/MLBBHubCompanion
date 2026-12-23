// Compiles the Tailwind classes used in mlbb_companion.html and stores them inside it,
// so phones do not download and run Tailwind on every start. Run: npm install && npm run css
const fs = require('fs'), path = require('path');
const postcss = require('postcss'), tailwind = require('tailwindcss');
const FILE = path.join(__dirname, '../app/src/main/assets/mlbb_companion.html');
const BLOCK = /\/\*css:start\*\/[\s\S]*?\/\*css:end\*\//;

(async () => {
  const html = fs.readFileSync(FILE, 'utf8');
  if (!BLOCK.test(html)) throw new Error('CSS markers not found in mlbb_companion.html');
  const config = Object.assign({}, require('../tailwind.config.js'), { content: [{ raw: html.replace(BLOCK, ''), extension: 'html' }] });
  const out = await postcss([tailwind(config), require('cssnano')({ preset: 'default' })])
    .process('@tailwind base;@tailwind components;@tailwind utilities;', { from: undefined });
  fs.writeFileSync(FILE, html.replace(BLOCK, () => `/*css:start*/${out.css}/*css:end*/`));
  console.log(`Wrote ${(out.css.length / 1024).toFixed(1)} KB of CSS`);
})().catch(e => { console.error(e); process.exit(1); });
