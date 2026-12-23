// Joins the files in web/ into the single page that phones download.
//   node scripts/build_page.mjs           writes app/src/main/assets/mlbb_companion.html
//   node scripts/build_page.mjs --check   fails if that file is out of date
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
export const WEB = path.join(ROOT, 'web');
export const PAGE = path.join(ROOT, 'app/src/main/assets/mlbb_companion.html');
const INCLUDE = /^([ \t]*)(?:\/\*|<!--) @include (\S+) (?:\*\/|-->)$/gm;

// A line such as "    /* @include engine/state.js */" is replaced by that file, indented like the line.
export function buildPage() {
  return fs.readFileSync(path.join(WEB, 'page.html'), 'utf8').replace(INCLUDE, (_, indent, file) =>
    fs.readFileSync(path.join(WEB, file), 'utf8').replace(/\n$/, '').replace(/^(?=.)/gm, indent));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const page = buildPage();
  if (process.argv.includes('--check')) {
    if (fs.readFileSync(PAGE, 'utf8') !== page) {
      console.error('mlbb_companion.html is out of date. Run: npm run build');
      process.exit(1);
    }
  } else {
    fs.writeFileSync(PAGE, page);
    console.log(`Wrote ${(page.length / 1024).toFixed(0)} KB`);
  }
}
