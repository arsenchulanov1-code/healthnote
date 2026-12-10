// Writes the SHA-384 hash of every library in vendor/ into js/loader.js. Run after updating a library: npm run sri
import {readFileSync, writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
const file = new URL('../js/loader.js', import.meta.url);
const src = readFileSync(file, 'utf8');
const out = src.replace(/("[a-z]+":")(vendor\/[^ ]+) sha384-[^"]*"/g, (_, key, path) => {
  const hash = createHash('sha384').update(readFileSync(new URL('../' + path, import.meta.url))).digest('base64');
  return `${key}${path} sha384-${hash}"`;
});
writeFileSync(file, out);
console.log(out === src ? 'SRI hashes already up to date' : 'SRI hashes updated in js/loader.js');
