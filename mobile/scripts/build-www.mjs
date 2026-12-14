// Builds mobile/www (what the Android and iOS apps load) from ../site (the website).
// The website files are never changed. The app copy gets these tweaks:
//   - three.js is bundled locally instead of loaded from cdnjs/jsDelivr (works offline, no CDN outage risk)
//   - no service worker, no "Get the app" install button, no Netlify RUM script
//   - no web ad pixels (Meta/TikTok/GA would need Apple's tracking prompt; add native SDKs later if wanted)
//   - Cash Shop hidden unless APP_SHOP=1 (store rules: in-game currency must use Apple/Google billing)
//   - Privacy/Terms links open the live pages in the phone's browser
// Each tweak must match exactly once, so a change to the website that breaks one fails the build loudly.
import { cpSync, rmSync, readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const site = join(root, '..', 'site');
const www = join(root, 'www');
const LIVE = 'https://streethustlegang.com';
const SHOW_SHOP = process.env.APP_SHOP === '1';

rmSync(www, { recursive: true, force: true });
cpSync(site, www, {
  recursive: true,
  filter: (p) => !/(^|[\\/])(sw\.js|track\.js|play\.html)$/.test(p),
});

const three = join(root, 'node_modules', 'three', 'build', 'three.min.js');
if (!existsSync(three)) throw new Error('three.js missing: run npm install in mobile/ first');
mkdirSync(join(www, 'lib'), { recursive: true });
cpSync(three, join(www, 'lib', 'three.min.js'));

function patch(file, edits) {
  const path = join(www, file);
  let s = readFileSync(path, 'utf8');
  for (const [from, to, opts = {}] of edits) {
    const isRe = from instanceof RegExp;
    const n = isRe ? (s.match(new RegExp(from.source, from.flags.includes('g') ? from.flags : from.flags + 'g')) || []).length : s.split(from).length - 1;
    const want = opts.count ?? 1;
    if (want === 'any' ? n < 1 : n !== want) throw new Error(`${file}: expected ${want} match(es) for ${from}, found ${n}`);
    s = isRe ? s.replace(new RegExp(from.source, from.flags.includes('g') ? from.flags : from.flags + 'g'), to) : s.split(from).join(to);
  }
  writeFileSync(path, s);
}

const RUM = /<script async id="netlify-rum-container"[^>]*><\/script>/;
const APP_HEAD = `<script>window.SH_APP=true;</script>
<style>#appBtn,#appGuide{display:none!important}${SHOW_SHOP ? '' : '#cashBtn,#tCashBtn,#cshop{display:none!important}'}
body{-webkit-user-select:none;user-select:none;-webkit-touch-callout:none;overscroll-behavior:none}</style>`;

patch('index.html', [
  ['<script src="/track.js" defer></script>', APP_HEAD],
  ['<script src="https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js"></script>', '<script src="lib/three.min.js"></script>'],
  ["if('serviceWorker' in navigator&&location.protocol==='https:')", 'if(false)'],
  ['const btn=document.getElementById(\'appBtn\')', 'const btn=null'],
  ['href="/privacy"', `href="${LIVE}/privacy"`],
  ['href="/terms"', `href="${LIVE}/terms"`],
  ["href='/terms'", `href='${LIVE}/terms'`],
  // Capacitor's local server doesn't map folders to index.html, so point the boss games at the file
  ["url='/pinks/?'+q", "url='pinks/index.html?'+q"],
  ["url='/boxing/?'+q", "url='boxing/index.html?'+q"],
  [RUM, ''],
]);
// Boxing loads three.js r170 from jsDelivr: bundle it so the fight works offline and without the CDN.
const t170 = join(root, 'node_modules', 'three170');
if (!existsSync(t170)) throw new Error('three170 missing: run npm install in mobile/ first');
const lib170 = join(www, 'boxing', 'lib');
mkdirSync(join(lib170, 'jsm', 'loaders'), { recursive: true });
cpSync(join(t170, 'build', 'three.module.js'), join(lib170, 'three.module.js'));
cpSync(join(t170, 'examples', 'jsm', 'loaders', 'GLTFLoader.js'), join(lib170, 'jsm', 'loaders', 'GLTFLoader.js'));
for (const d of ['environments', 'utils', 'postprocessing', 'shaders']) cpSync(join(t170, 'examples', 'jsm', d), join(lib170, 'jsm', d), { recursive: true });
patch('boxing/index.html', [
  [RUM, ''],
  ['"three":"https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js","three/addons/":"https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/"',
   '"three":"./lib/three.module.js","three/addons/":"./lib/jsm/"'],
]);
patch('pinks/index.html', [[RUM, '']]);

console.log(`www built from ../site (Cash Shop ${SHOW_SHOP ? 'shown' : 'hidden'})`);
