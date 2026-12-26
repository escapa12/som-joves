// The rounds of «sing the names»: who, in which order, what is written under each picture and how fast. Pure (tested).
// Two sets that share no word: REAL = the game (#/formatgets/noms, Arnau 2026-12-26) and TEST = the voice test for friends
// (#/formatgets/veu): other words, as hard to tell apart, so that trying the recognition doesn't train anybody for the game.
export interface Word { say: string; /** a member's face */ nick?: string; emoji?: string; /** drawn in VoicePage */ foot?: boolean }
export interface Level { name: string; emoji: string; about: string; words: Word[]; faster: number; rows: (r: Row) => Face[][] }
export const BPM = 96, BAR = 4;

/** One beat to sing. show = the picture, and always the word to sing (index in the level's words); text = the one written under it (a false friend if it's another one). */
export interface Cell { beat: number; show: number; text: number; /** the lie is marked */ red?: boolean; /** nothing written */ hide?: boolean; /** no picture: read the word */ bare?: boolean }
type Face = Omit<Cell, 'beat'>;
export interface Plan { cells: Cell[]; rows: Cell[][]; rests: number[]; beats: number; /** when each beat starts, in seconds (the last one = the end) */ at: number[]; /** speed of each row */ bpm: number[] }
/** Rows of n beats with a 4-beat break before each one (the new row is already on screen: time to read it). Each row goes `faster` BPM
 * more than the one before, and its break is already at its speed, to catch it. */
export function layout(rows: Face[][], faster = 0): Plan {
  const out: Plan = { cells: [], rows: [], rests: [], beats: 0, at: [0], bpm: rows.map((_, i) => BPM + i * faster) };
  let b = BAR;
  for (const r of rows) {
    const l = r.map((c, k) => ({ ...c, beat: b + k }));
    out.rows.push(l); out.cells.push(...l); b += r.length;
    for (let k = 1; k < BAR; k++) out.rests.push(b + k);
    b += BAR;
  }
  out.beats = b;
  // beat → the row it belongs to (its break included; the last break keeps the last speed)
  for (let k = 0; k < b; k++) { const r = out.rows.findIndex((l) => k <= l[l.length - 1].beat); out.at.push(out.at[k] + 60 / out.bpm[r < 0 ? rows.length - 1 : r]); }
  return out;
}
export const plain = (l: number[]): Face[] => l.map((w) => ({ show: w, text: w }));
const blind = (l: number[]): Face[] => plain(l).map((q) => ({ ...q, hide: true }));
const bare = (l: number[]): Face[] => plain(l).map((q) => ({ ...q, bare: true }));
/** Learning the four words of a level: 4 times each, then all of them mixed, as they will be sung. */
export const TRAIN = () => layout([...[0, 1, 2, 3].map((w) => plain([w, w, w, w])), plain([0, 1, 2, 3]), plain([2, 0, 3, 1])]);

/** Patterns over four words. All shuffled, none of them just random: names that go away and come back. */
function row(rnd: () => number) {
  const mix = <T,>(l: T[]): T[] => { const a = [...l]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const pat = (p: string) => { const m = mix([0, 1, 2, 3]); return [...p].map((c) => m[c.charCodeAt(0) - 65]); };
  let first: number[] = [];
  return {
    by4: () => { first = pat('AAAABBBB'); return first; },
    by2: () => pat('AABBCCDD'),
    swing: () => pat('ABABCDCD'),
    pivot: () => pat('ABACADAB'),
    mirror: () => pat('ABBACDDC'),
    mess: () => pat(['ABCDBADC', 'ABCADCBD', 'ACBDCADB'][Math.floor(rnd() * 3)]),
    /** `many` false words. `pairs` = who gets whose name more often (the ones that sound alike). */
    lies: (l: number[], many: number, red = false, pairs: number[] = []): Face[] => {
      const bad = mix(l.map((_, k) => k)).slice(0, many);
      return l.map((show, k) => { if (!bad.includes(k)) return { show, text: show }; const other = [0, 1, 2, 3].filter((w) => w !== show); return { show, text: pairs.length && rnd() < 0.7 ? pairs[show] : other[Math.floor(rnd() * 3)], red }; });
    },
    /** Takes the picture away from `many` of the cells that tell the truth. */
    strip: (l: Face[], many: number): Face[] => { const ok = mix(l.map((_, k) => k).filter((k) => l[k].show === l[k].text)).slice(0, many); return l.map((q, k) => (ok.includes(k) ? { ...q, bare: true } : q)); },
  };
}
type Row = ReturnType<typeof row>;

export const REAL: Level[] = [
  { name: 'Fàcil', emoji: '🙂', about: '5 files. Sense trampes: el nom escrit és sempre el bo.', faster: 4,
    words: [{ say: 'Willy', nick: 'WillyBux' }, { say: 'Uri', nick: 'KarbonEnergy' }, { say: 'Arni', nick: 'Escarpa' }, { say: 'Roc', nick: 'Roc' }],
    rows: (r) => [r.by4(), r.by2(), r.swing(), r.pivot(), r.mess()].map(plain) },
  { name: 'Mitjà', emoji: '😈', about: '6 files. Una sense noms escrits i, després, noms que menteixen: primer en vermell, després sense avisar.', faster: 6,
    words: [{ say: 'Pau', nick: 'Fletxa Bava' }, { say: 'Pol', nick: 'DjNovita' }, { say: 'Pere', nick: 'Pere3' }, { say: 'Peu', foot: true }],
    rows: (r) => [plain(r.by4()), plain(r.by2()), blind(r.swing()), r.lies(r.mirror(), 2, true, [1, 0, 3, 2]), r.lies(r.pivot(), 3, false, [1, 0, 3, 2]), r.lies(r.mess(), 4, false, [1, 0, 3, 2])] },
  { name: 'Difícil', emoji: '🔥', about: '7 files, la més ràpida. Desapareixen els noms, després les cares, i al final tot barrejat i ple de mentides.', faster: 7,
    words: [{ say: 'Marqui', nick: 'Markina' }, { say: 'Marc', nick: 'Granate' }, { say: 'Monki', nick: 'MonkiBusiness' }, { say: 'Martí', nick: 'Hanamichi' }],
    rows: (r) => [plain(r.by4()), plain(r.by2()), blind(r.pivot()), bare(r.mirror()), r.lies(r.swing(), 4, false, [3, 0, 0, 1]), r.lies(r.pivot(), 5, false, [3, 0, 0, 1]), r.strip(r.lies(r.mess(), 5, false, [3, 0, 0, 1]), 2)] },
];
const quick = (r: Row): Face[][] => [plain(r.by4()), plain(r.by2()), plain(r.swing()), r.lies(r.mess(), 3)];
export const TEST: Level[] = [
  { name: 'Paraules diferents', emoji: '1️⃣', about: '4 files curtes. Per escalfar.', faster: 5, words: [{ say: 'Gat', emoji: '🐱' }, { say: 'Lluna', emoji: '🌙' }, { say: 'Foca', emoji: '🦭' }, { say: 'Sol', emoji: '☀️' }], rows: quick },
  { name: 'Paraules curtes', emoji: '2️⃣', about: '4 files amb paraules que s\'assemblen.', faster: 9, words: [{ say: 'Nou', emoji: '9️⃣' }, { say: 'Nas', emoji: '👃' }, { say: 'Nen', emoji: '👶' }, { say: 'Neu', emoji: '❄️' }], rows: quick },
  { name: 'Embarbussament', emoji: '3️⃣', about: '4 files, les més ràpides i les que més costen de distingir.', faster: 14, words: [{ say: 'Barca', emoji: '⛵' }, { say: 'Bar', emoji: '🍻' }, { say: 'Boira', emoji: '🌫️' }, { say: 'Bastó', emoji: '🦯' }], rows: quick },
];
export const round = (l: Level, rnd: () => number = Math.random): Plan => layout(l.rows(row(rnd)), l.faster);
