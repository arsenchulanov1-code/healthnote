// Собирает vendor/ из node_modules. Чтобы обновить библиотеку: поменяйте версию в package.json, выполните npm install и npm run vendor, проверьте сайт и тесты.
import {readFileSync, writeFileSync} from 'node:fs';
import {build} from 'esbuild';

const root = new URL('..', import.meta.url).pathname;
const from = p => root + 'node_modules/' + p, to = p => root + 'vendor/' + p;

writeFileSync(to('supabase.min.js'), readFileSync(from('@supabase/supabase-js/dist/umd/supabase.js'), 'utf8').replace(/\n\/\/# sourceMappingURL=.*$/m, ''));
await build({entryPoints: [from('qrcode-generator/qrcode.js')], minify: true, legalComments: 'inline', outfile: to('qrcode.min.js'), logLevel: 'warning'});
// только те части three.js, которые нужны модели (scripts/three-entry.js)
await build({entryPoints: [root + 'scripts/three-entry.js'], bundle: true, minify: true, format: 'esm', legalComments: 'inline', outfile: to('three.min.js'), logLevel: 'warning'});
console.log('vendor/ обновлён');
