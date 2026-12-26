// The rounds of «sing the names» (#/formatgets/veu): who, in which order, what is written under each face and how fast. Pure (tested).
export const WORDS = [{ say: 'Willy', nick: 'WillyBux' }, { say: 'Marqui', nick: 'Markina' }, { say: 'Pere', nick: 'Pere3' }, { say: 'Roc', nick: 'Roc' }, { say: 'Pol', nick: 'DjNovita' }, { say: 'Pau', nick: 'Fletxa Bava' }, { say: 'Aniol', nick: 'Aniol' }, { say: 'Carbó', nick: 'KarbonEnergy' }];
export const BPM = 96, BAR = 4;

/** One beat to sing. show = the face, and always the name to sing; text = the name written under it (a false friend if it's another one); red = the lie is marked. */
export interface Cell { beat: number; show: number; text: number; red?: boolean; /** no name under the face */ hide?: boolean }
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
export const TRAIN = () => layout(WORDS.map((_, w) => plain([w, w, w, w])));

/** Three rounds (Arnau, 2026-12-26). All start 4 + 4, then 2 by 2, and speed up little by little. */
export const ROUNDS = [
  { name: 'Escalfament', emoji: '🙂', people: 4, about: '5 files i 4 noms. A les dues últimes ja no hi ha noms escrits, només cares.' },
  { name: 'Amb mentides', emoji: '😈', people: 6, about: '7 files i 6 noms, més ràpida. Primer desapareixen els noms escrits i després tornen, però alguns són mentida: primer en vermell, després sense avisar.' },
  { name: 'Embarbussament', emoji: '🔥', people: 8, about: '7 files i 8 noms, la més ràpida. Els mateixos noms van i tornen, i al final gairebé tot el que hi ha escrit és mentida.' },
] as const;

export function round(which: number, rnd: () => number = Math.random): Plan {
  const mix = <T,>(l: T[]): T[] => { const a = [...l]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const people = Array.from({ length: ROUNDS[which].people }, (_, w) => w), n = people.length;
  /** Everybody comes out: each call hands out the next ones of a shuffled pack. */
  let pack: number[] = [];
  const take = (k: number) => { const out: number[] = []; while (out.length < k) { if (!pack.length) pack = mix(people); const i = pack.findIndex((w) => !out.includes(w)); if (i < 0) { pack = mix(people.filter((w) => !out.includes(w))); continue; } out.push(pack.splice(i, 1)[0]); } return out; };
  const by4 = () => { const [a, b] = take(2); return [a, a, a, a, b, b, b, b]; };
  const by2 = () => take(4).flatMap((w) => [w, w]);
  const any = () => { const r: number[] = []; while (r.length < 8) { const w = people[Math.floor(rnd() * n)]; if (w !== r[r.length - 1]) r.push(w); } return r; };
  /** Back and forth: one name keeps coming back between the others («Willy, Marqui, Willy, Pere, Willy…»). */
  const pivot = () => { const [a, b, c, d] = take(4); return [a, b, a, c, a, d, a, b]; };
  const swing = () => { const [a, b, c] = take(3); return [a, b, a, b, a, c, a, c]; };
  const mirror = () => { const [a, b, c] = take(3); return [a, b, b, a, c, a, a, c]; };
  /** `many` false names, taken from the row itself when possible: the ones that trip you up. */
  const lies = (l: number[], many: number, red = false): Face[] => {
    const bad = mix(l.map((_, k) => k)).slice(0, many);
    return l.map((show, k) => { if (!bad.includes(k)) return { show, text: show }; const near = [...new Set(l)].filter((w) => w !== show), far = people.filter((w) => w !== show); const from = rnd() < 0.7 && near.length ? near : far; return { show, text: from[Math.floor(rnd() * from.length)], red }; });
  };
  if (which === 0) return layout([plain(by4()), plain(by2()), plain(swing()), blind(by2()), blind(any())], 4); // 96 → 112
  if (which === 1) return layout([plain(by4()), plain(by2()), blind(any()), blind(any()), lies(any(), 3, true), lies(any(), 4), lies(any(), 5)], 6); // 96 → 132
  return layout([plain(by4()), plain(by2()), plain(swing()), blind(pivot()), lies(mirror(), 4), lies(pivot(), 5), lies(take(8), 6)], 7); // 96 → 138
}
