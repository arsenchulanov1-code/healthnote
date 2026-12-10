// Copies the libraries from node_modules into vendor/ and fonts/, builds a slim three.js, then updates the SRI hashes.
// To update a library: change its version in package.json, run `npm install`, then `npm run vendor`, check the site and run the tests.
import {copyFileSync, readFileSync, writeFileSync, mkdirSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {build} from 'esbuild';

const root = new URL('..', import.meta.url).pathname;
const nm = p => root + 'node_modules/' + p;
mkdirSync(root + 'vendor', {recursive: true});
mkdirSync(root + 'fonts', {recursive: true});

const stripMap = f => writeFileSync(f, readFileSync(f, 'utf8').replace(/\n\/\/# sourceMappingURL=.*$/m, ''));
for (const [from, to] of [
  ['gsap/dist/gsap.min.js', 'gsap.min.js'],
  ['gsap/dist/ScrollTrigger.min.js', 'ScrollTrigger.min.js'],
  ['lenis/dist/lenis.min.js', 'lenis.min.js'],
  ['@supabase/supabase-js/dist/umd/supabase.js', 'supabase.min.js'],
]) { copyFileSync(nm(from), root + 'vendor/' + to); stripMap(root + 'vendor/' + to); }

await build({entryPoints: [nm('qrcode-generator/dist/qrcode.js')], minify: true, legalComments: 'inline', outfile: root + 'vendor/qrcode.min.js', logLevel: 'warning'});
// only the parts of three.js the site uses (scripts/three-entry.js), as one classic script that defines window.THREE
await build({entryPoints: [root + 'scripts/three-entry.js'], bundle: true, minify: true, format: 'iife', globalName: 'THREE',
  legalComments: 'inline', target: 'es2020', outfile: root + 'vendor/three.min.js', logLevel: 'warning'});

for (const sub of ['cyrillic-ext', 'cyrillic', 'latin-ext', 'latin']) {
  copyFileSync(nm(`@fontsource-variable/onest/files/onest-${sub}-wght-normal.woff2`), root + `fonts/onest-${sub}-wght-normal.woff2`);
  for (const w of [700, 800, 900]) {
    const f = `fira-sans-extra-condensed-${sub}-${w}-normal.woff2`;
    copyFileSync(nm('@fontsource/fira-sans-extra-condensed/files/' + f), root + 'fonts/' + f);
  }
}
execFileSync(process.execPath, [root + 'scripts/sri.mjs'], {stdio: 'inherit'});
console.log('vendor/ and fonts/ are up to date');
