// Generates the "Banderes de mentida" flag images and bank.
//   - real flags: copied as-is from flag-icons (MIT, node_modules/flag-icons/flags/4x3)
//   - fake flags: hand-written SVG in the same 640x480 flat style, colours taken from flag-icons
// Writes public/flags/<id>.svg (opaque ids, nothing reveals real/fake) and src/modules/formatgets/bank/banderes.json.
// Run:  node scripts/gen-flags.ts
import { readFileSync, writeFileSync, mkdirSync, readdirSync, rmSync, statSync } from 'node:fs';
import { createHash } from 'node:crypto';

const SRC = new URL('../node_modules/flag-icons/flags/4x3/', import.meta.url);
const OUT = new URL('../public/flags/', import.meta.url);
const BANK = new URL('../src/modules/formatgets/bank/banderes.json', import.meta.url);
const MAX_REAL_BYTES = 40 * 1024;
const MAX_FILES = 125;

const svgOf = (iso: string) => readFileSync(new URL(`${iso}.svg`, SRC), 'utf8');
const idOf = (base: string, kind: string) => createHash('sha1').update(`somjoves-flags-v1:${base}:${kind}`).digest('hex').slice(0, 10);

// Catalan country names: paisos.json first, then these extras.
const paisos = JSON.parse(readFileSync(new URL('../src/modules/formatgets/bank/paisos.json', import.meta.url), 'utf8')) as { iso: string; country: string }[];
const EXTRA_NAMES: Record<string, string> = {
  bt: 'Bhutan', ki: 'Kiribati', sc: 'Seychelles', lk: 'Sri Lanka', bz: 'Belize', fj: 'Fiji', mv: 'Maldives',
  km: 'Comores', sz: 'Eswatini', ls: 'Lesotho', tt: 'Trinitat i Tobago', bb: 'Barbados', bw: 'Botswana', np: 'Nepal',
};
const nameOf = (iso: string) => paisos.find((p) => p.iso === iso.toUpperCase())?.country ?? EXTRA_NAMES[iso] ?? (() => { throw new Error(`No name for ${iso}`); })();

// ---------- real flags ----------
/** Real flags everybody knows: never asked as real (too easy); their fakes still are. */
const EASY = new Set(['it', 'de', 'gb', 'nl', 'ch', 'se', 'no', 'fi', 'dk', 'us', 'ca', 'br', 'ar', 'cn', 'jp', 'kr', 'in', 'gr', 'tr', 'pt', 'be', 'at', 'pl', 'ru', 'ua', 'au', 'ie']);
const REAL = [
  // Europe
  'fr', 'es', 'pt', 'it', 'de', 'gb', 'ie', 'nl', 'be', 'lu', 'ch', 'at', 'pl', 'cz', 'sk', 'hu', 'ro', 'bg', 'gr', 'hr', 'si',
  'rs', 'ba', 'al', 'se', 'no', 'fi', 'dk', 'is', 'ee', 'lv', 'lt', 'ua', 'ru', 'tr', 'cy', 'mt', 'ge',
  // Americas
  'us', 'ca', 'mx', 'br', 'ar', 'cl', 'pe', 'co', 've', 'uy', 'py', 'bo', 'ec', 'cu', 'cr', 'pa', 'do',
  // Asia
  'cn', 'jp', 'kr', 'in', 'pk', 'id', 'th', 'vn', 'ph', 'sa', 'ir', 'bd',
  // Africa
  'eg', 'ma', 'za', 'ng', 'ke', 'et', 'gh', 'sn', 'dz', 'tn',
  // Oceania
  'au', 'nz',
  // less known (to make it tricky)
  'bt', 'ki', 'sc', 'np', 'kz', 'lk', 'jm', 'bz', 'fj', 'mv', 'km', 'sz', 'ls', 'mn', 'tt',
];

// ---------- fake flag helpers ----------
const wrap = (body: string) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 480">\n${body}\n</svg>\n`;
const v3 = (a: string, b: string, c: string) => wrap(
  `  <path fill="${a}" d="M0 0h213.3v480H0z"/>\n  <path fill="${b}" d="M213.3 0h213.4v480H213.3z"/>\n  <path fill="${c}" d="M426.7 0H640v480H426.7z"/>`);
const h3 = (a: string, b: string, c: string) => wrap(
  `  <path fill="${a}" d="M0 0h640v160H0z"/>\n  <path fill="${b}" d="M0 160h640v160H0z"/>\n  <path fill="${c}" d="M0 320h640v160H0z"/>`);
const h2 = (a: string, b: string) => wrap(`  <path fill="${a}" d="M0 0h640v240H0z"/>\n  <path fill="${b}" d="M0 240h640v240H0z"/>`);
const v2 = (a: string, b: string) => wrap(`  <path fill="${a}" d="M0 0h320v480H0z"/>\n  <path fill="${b}" d="M320 0h320v480H320z"/>`);
// Swap colours in a flag-icons SVG (all occurrences, simultaneously).
const swap = (svg: string, pairs: [string, string][]) => {
  let s = svg;
  pairs.forEach(([a], i) => { s = s.split(`fill="${a}"`).join(`fill="@@${i}@@"`); });
  pairs.forEach(([, b], i) => { s = s.split(`fill="@@${i}@@"`).join(`fill="${b}"`); });
  return s;
};
// Replace only the first occurrence of each fill.
const swapFirst = (svg: string, pairs: [string, string][]) => {
  let s = svg;
  pairs.forEach(([a], i) => { s = s.replace(`fill="${a}"`, `fill="@@${i}@@"`); });
  pairs.forEach(([, b], i) => { s = s.replace(`fill="@@${i}@@"`, `fill="${b}"`); });
  return s;
};
const dropId = (svg: string) => svg.replace(/ id="flag-icons-[a-z]+"/, '');

// Colours from flag-icons
const C = {
  fr: { b: '#002654', w: '#fff', r: '#ce1126' },
  nl: { r: '#ae1c28', w: '#fff', b: '#21468b' },
  it: { g: '#009246', w: '#fff', r: '#ce2b37' },
  de: { k: '#000001', r: '#dd0000', y: '#ffce00' },
  be: { k: '#000001', y: '#ffd90c', r: '#f31830' },
  ee: { b: '#0072ce', k: '#000001', w: '#fff' },
  at: { r: '#c8102e', w: '#fff' },
  ng: { g: '#008753', w: '#fff' },
  ru: { w: '#fff', b: '#0039a6', r: '#d52b1e' },
  hu: { r: '#ce2939', w: '#fff', g: '#477050' },
  ua: { b: '#0057b8', y: 'gold' },
  id: { r: '#e70011', w: '#fff' },
  pe: { r: '#d91023', w: '#fff' },
  co: { y: '#ffcd00', b: '#003087', r: '#c8102e' },
};

type Fake = { base: string; kind: string; label: string; svg: string };
const N = nameOf;
const FAKES: Fake[] = [
  // blue-white-red horizontal: Russia is white-blue-red, Netherlands red-white-blue, Slovenia/Slovakia white-blue-red + arms. No country uses it.
  { base: 'fr', kind: 'horizontal', label: `${N('fr')} en horitzontal`, svg: h3(C.fr.b, C.fr.w, C.fr.r) },
  // red-white-blue vertical (France reversed): no country uses it.
  { base: 'nl', kind: 'vertical', label: `${N('nl')} en vertical`, svg: v3(C.nl.r, C.nl.w, C.nl.b) },
  // white-green-red vertical: Italy/Mexico are green-white-red; Madagascar has a vertical white band + horizontal red/green. Not a flag.
  { base: 'it', kind: 'order', label: `${N('it')} amb els colors en un altre ordre`, svg: v3(C.it.w, C.it.g, C.it.r) },
  // black-red-gold vertical: Belgium is black-YELLOW-RED (different order). Not a flag.
  { base: 'de', kind: 'vertical', label: `${N('de')} en vertical`, svg: v3(C.de.k, C.de.r, C.de.y) },
  // red-black-gold horizontal: no country uses it.
  { base: 'de', kind: 'order', label: `${N('de')} amb el negre i el vermell intercanviats`, svg: h3(C.de.r, C.de.k, C.de.y) },
  // black-yellow-red horizontal: Germany is black-red-gold. Not a flag.
  { base: 'be', kind: 'horizontal', label: `${N('be')} en horitzontal`, svg: h3(C.be.k, C.be.y, C.be.r) },
  // blue-black-white vertical: no country uses it.
  { base: 'ee', kind: 'vertical', label: `${N('ee')} en vertical`, svg: v3(C.ee.b, C.ee.k, C.ee.w) },
  // white-red-white horizontal: Lebanon is red-white-red with a cedar. Not a flag.
  { base: 'at', kind: 'swap', label: `${N('at')} amb els colors invertits`, svg: h3(C.at.w, C.at.r, C.at.w) },
  // white-green-white vertical: no country uses it (Nigeria is green-white-green).
  { base: 'ng', kind: 'swap', label: `${N('ng')} amb els colors invertits`, svg: v3(C.ng.w, C.ng.g, C.ng.w) },
  // white-blue-red vertical: no country uses it.
  { base: 'ru', kind: 'vertical', label: `${N('ru')} en vertical`, svg: v3(C.ru.w, C.ru.b, C.ru.r) },
  // red-green-white horizontal: Bulgaria is white-green-red, Iran green-white-red. Not a flag.
  { base: 'hu', kind: 'order', label: `${N('hu')} amb el blanc i el verd intercanviats`, svg: h3(C.hu.r, C.hu.g, C.hu.w) },
  // yellow over blue: Ukraine is blue over yellow. Not a current flag.
  { base: 'ua', kind: 'swap', label: `${N('ua')} amb els colors invertits`, svg: h2(C.ua.y, C.ua.b) },
  // blue|yellow vertical bicolour: no country uses it.
  { base: 'ua', kind: 'vertical', label: `${N('ua')} en vertical`, svg: v2(C.ua.b, C.ua.y) },
  // red|white vertical bicolour: Malta is white|red with the George Cross. Not a flag.
  { base: 'id', kind: 'vertical', label: `${N('id')} en vertical`, svg: v2(C.id.r, C.id.w) },
  // white-red-white vertical: Peru is red-white-red, Canada red-white-red + leaf. Not a flag.
  { base: 'pe', kind: 'swap', label: `${N('pe')} amb els colors invertits`, svg: v3(C.pe.w, C.pe.r, C.pe.w) },
  // blue band twice as big: Colombia has the YELLOW half; Ecuador/Venezuela are yellow on top too. Not a flag.
  { base: 'co', kind: 'bigblue', label: `${N('co')} amb la franja blava com a més gran`, svg: wrap(
    `  <path fill="${C.co.b}" d="M0 0h640v240H0z"/>\n  <path fill="${C.co.y}" d="M0 240h640v120H0z"/>\n  <path fill="${C.co.r}" d="M0 360h640v120H0z"/>`) },
  // yellow field, blue Nordic cross: Sweden is the reverse. Not a flag.
  { base: 'se', kind: 'swap', label: `${N('se')} amb els colors invertits`, svg: swap(dropId(svgOf('se')), [['#005293', '#fecb00'], ['#fecb00', '#005293']]) },
  // blue field, white Nordic cross: Finland is the reverse. Not a flag.
  { base: 'fi', kind: 'swap', label: `${N('fi')} amb els colors invertits`, svg: swap(dropId(svgOf('fi')), [['#fff', '#002f6c'], ['#002f6c', '#fff']]) },
  // white field, red Nordic cross: Denmark is the reverse. Not a flag.
  { base: 'dk', kind: 'swap', label: `${N('dk')} amb els colors invertits`, svg: swap(dropId(svgOf('dk')), [['#c8102e', '#fff'], ['#fff', '#c8102e']]) },
  // white disc on red: Japan is red on white. Not a flag.
  { base: 'jp', kind: 'swap', label: `${N('jp')} amb els colors invertits`, svg: swap(dropId(svgOf('jp')), [['#fff', '#bc002d'], ['#bc002d', '#fff']]) },
  // red band on top, white at the bottom (star stays white): Chile is white on top. Not a flag.
  { base: 'cl', kind: 'swap', label: `${N('cl')} amb el vermell a dalt`, svg: swapFirst(dropId(svgOf('cl')), [['#fff', '#d52b1e'], ['#d52b1e', '#fff']]) },
  // red on top, white at the bottom, blue wedge: Czechia is white on top; Philippines is blue/red with a white wedge. Not a flag.
  { base: 'cz', kind: 'swap', label: `${N('cz')} amb el vermell a dalt`, svg: swap(dropId(svgOf('cz')), [['#fff', '#d7141a'], ['#d7141a', '#fff']]) },
  // white-blue-white with the sun: Argentina is blue-white-blue. Not a flag.
  { base: 'ar', kind: 'swap', label: `${N('ar')} amb el blau i el blanc intercanviats`, svg: swap(dropId(svgOf('ar')), [['#74acdf', '#fff'], ['#fff', '#74acdf']]) },
  // white stripes/canton swapped with blue: Greece is the reverse. Not a flag.
  { base: 'gr', kind: 'swap', label: `${N('gr')} amb el blau i el blanc intercanviats`, svg: swap(dropId(svgOf('gr')), [['#0d5eaf', '#fff'], ['#fff', '#0d5eaf']]) },
  // yellow field, green rhombus: Brazil is green field, yellow rhombus. Not a flag.
  { base: 'br', kind: 'swap', label: `${N('br')} amb el verd i el groc intercanviats`, svg: swapFirst(dropId(svgOf('br')), [['#229e45', '#f8e509'], ['#f8e509', '#229e45']]) },
  // blue bands and leaf: Canada is red. Not a flag.
  { base: 'ca', kind: 'blue', label: `${N('ca')} en blau`, svg: swap(dropId(svgOf('ca')), [['#d52b1e', '#003087']]) },
  // red crescent and star on white: Turkey is white on red. Not a flag.
  { base: 'tr', kind: 'swap', label: `${N('tr')} amb els colors invertits`, svg: swap(dropId(svgOf('tr')), [['#e30a17', '#fff'], ['#fff', '#e30a17']]) },
  // green disc on red: Bangladesh is red disc on green. Not a flag.
  { base: 'bd', kind: 'swap', label: `${N('bd')} amb els colors invertits`, svg: swap(dropId(svgOf('bd')), [['#006a4e', '#f42a41'], ['#f42a41', '#006a4e']]) },
  // red star on yellow: Vietnam is yellow star on red. Not a flag.
  { base: 'vn', kind: 'swap', label: `${N('vn')} amb els colors invertits`, svg: swap(dropId(svgOf('vn')), [['#da251d', '#ff0'], ['#ff0', '#da251d']]) },
];

// ---------- warm-up ----------
const spain = dropId(svgOf('es'));
const mirrored = spain.replace(/(<svg[^>]*>)([\s\S]*)(<\/svg>)/, '$1\n<g transform="translate(640 0) scale(-1 1)">$2</g>\n$3');
const WARMUP_REAL = 'fr';

// ---------- write ----------
mkdirSync(OUT, { recursive: true });
for (const f of readdirSync(OUT)) rmSync(new URL(f, OUT), { recursive: true });

const files = new Map<string, string>();
const put = (id: string, svg: string) => {
  if (files.has(id)) throw new Error(`Duplicate id ${id}`);
  files.set(id, svg);
};

const flags: { id: string; real: boolean; base: string; label: string; easy?: boolean }[] = [];
const skipped: string[] = [];
for (const iso of REAL) {
  const bytes = statSync(new URL(`${iso}.svg`, SRC)).size;
  if (bytes > MAX_REAL_BYTES) { skipped.push(`${iso} (${(bytes / 1024).toFixed(0)} KB)`); continue; }
  const id = idOf(iso, 'real');
  put(id, svgOf(iso));
  if (iso !== WARMUP_REAL) flags.push({ id, real: true, base: iso, label: nameOf(iso), ...(EASY.has(iso) ? { easy: true } : {}) });
}
for (const f of FAKES) {
  const id = idOf(f.base, f.kind);
  put(id, f.svg);
  flags.push({ id, real: false, base: f.base, label: f.label });
}
if (!files.has(idOf(WARMUP_REAL, 'real'))) throw new Error('Warm-up real flag missing');
const warmFakeId = idOf('es', 'mirror');
put(warmFakeId, mirrored);
const warmup = [
  { id: idOf(WARMUP_REAL, 'real'), real: true, label: nameOf(WARMUP_REAL) },
  { id: warmFakeId, real: false, label: 'Espanya girada com en un mirall' },
];

if (files.size > MAX_FILES) throw new Error(`Too many flag files: ${files.size} > ${MAX_FILES}`);
let total = 0;
for (const [id, svg] of files) { writeFileSync(new URL(`${id}.svg`, OUT), svg); total += Buffer.byteLength(svg); }
writeFileSync(BANK, JSON.stringify({ flags, warmup }, null, 2) + '\n');

console.log(`real: ${flags.filter((f) => f.real).length} (+1 warm-up), fake: ${flags.filter((f) => !f.real).length} (+1 warm-up)`);
console.log(`files: ${files.size}, total ${(total / 1024).toFixed(1)} KB`);
if (skipped.length) console.log(`skipped (>40 KB): ${skipped.join(', ')}`);
