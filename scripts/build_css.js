// Compiles the Tailwind classes used in web/ into the page, so phones do not download and run
// Tailwind on every start. Run "npm install" once, then "npm run build".
const fs = require('fs'), path = require('path');
const postcss = require('postcss'), tailwind = require('tailwindcss');
const WEB = path.join(__dirname, '../web');
const SHELL = path.join(WEB, 'page.html');
const BLOCK = /\/\*css:start\*\/[\s\S]*?\/\*css:end\*\//;

(async () => {
  const shell = fs.readFileSync(SHELL, 'utf8');
  if (!BLOCK.test(shell)) throw new Error('CSS markers not found in web/page.html');
  const sources = ['styles', 'engine', 'ui'].flatMap(dir => fs.readdirSync(path.join(WEB, dir)).map(f => fs.readFileSync(path.join(WEB, dir, f), 'utf8')));
  const config = Object.assign({}, require('../tailwind.config.js'), { content: [shell.replace(BLOCK, ''), ...sources].map(raw => ({ raw, extension: 'html' })) });
  const out = await postcss([tailwind(config), require('cssnano')({ preset: 'default' })])
    .process('@tailwind base;@tailwind components;@tailwind utilities;', { from: undefined });
  fs.writeFileSync(SHELL, shell.replace(BLOCK, () => `/*css:start*/${out.css}/*css:end*/`));
  console.log(`Wrote ${(out.css.length / 1024).toFixed(1)} KB of CSS`);
})().catch(e => { console.error(e); process.exit(1); });
