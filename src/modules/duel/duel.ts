// «Duel a mort» (2026-12-27): two members, live, everyone else watches. Pure logic (tested); UI in index.tsx.
// Stages: 1 = «Qui vol ser milionari?», 2 = «La mida importa», 3… = sudden death, only at 1–1 or 0–0 (one comparison: the closest wins).
// No referee: each player publishes their own state (`P`) and every device works out the rest from the two of them.
import { buildFixed, level, type MQ, type MState } from '../formatgets/milio';
import { scoreMida, type MidaQ, type MidaThing } from '../formatgets/mida';
import { PACK } from './duelQs';

export const DUEL_DAY = '2026-12-27', DUEL_SHOW_UNTIL = '2026-12-29';
export interface P {
  id: string; /** game number: the admin's reset raises it */ g: number; /** version */ n: number;
  /** last stage this player said «a punt» to */ r: number;
  /** milionari, without the questions */ m: Omit<MState, 'qs'> | null; /** option being considered */ sel: number | null;
  /** La mida: size given (cm) in each comparison */ mi: number[]; /** size on screen right now (cm) */ k: number | null;
  /** sudden death */ sd: number[];
}
export const newP = (id: string, g: number): P => ({ id, g, n: 0, r: 0, m: null, sel: null, mi: [], k: null, sd: [] });
/** Does `b` replace `a`? */
export const newer = (a: P | undefined, b: P) => !a || b.g > a.g || (b.g === a.g && b.n > a.n);

const unpack = () => {
  const key = 'formatget', raw = atob(PACK), by = Uint8Array.from(raw, (c, i) => c.charCodeAt(0) ^ key.charCodeAt(i % key.length));
  return JSON.parse(new TextDecoder().decode(by)) as { q: string; o: string[]; f: string }[];
};
export const DUEL_QS: MQ[] = buildFixed(unpack(), 'duel-' + DUEL_DAY);

const t = (art: string, name: string, dim: string, cm: number): MidaThing => ({ art, name, dim, cm });
const q = (id: string, layout: MidaQ['layout'], ref: MidaThing, target: MidaThing, fact: string): MidaQ => ({ id, layout, ref, target, fact });
/** General things only: nobody of the group, nothing from the app. */
export const DUEL_MIDA: MidaQ[] = [
  q('d-rei', 'side', t('d_carta', 'Carta de pòquer', 'alçada', 8.9), t('d_rei', 'Rei d\'escacs de torneig', 'alçada', 9.5), 'Gairebé iguals. El rei guanya per la creu.'),
  q('d-violi', 'side', t('d_a4', 'Full DIN A4', 'alçada', 29.7), t('d_violi', 'Violí', 'llargada', 60), 'Dos fulls, un damunt de l\'altre.'),
  q('d-bitllet', 'stack', t('d_targeta', 'Targeta de crèdit', 'amplada', 8.56), t('d_bitllet', 'Bitllet de 50 €', 'amplada', 14), 'Una targeta i mitja, i una mica més.'),
  q('d-piano', 'stack', t('d_mini', 'Mini clàssic', 'llargada', 305), t('d_piano', 'Piano de gran cua', 'llargada', 274), 'Dins del Mini hi cabria… de llarg.'),
  q('d-bigben', 'side', t('d_crist', 'Crist Redemptor, amb pedestal', 'alçada', 3800), t('d_bigben', 'Torre del Big Ben', 'alçada', 9600), 'Dos Crists i mig.'),
  q('d-hinden', 'stack', t('d_titanic', 'El Titanic', 'llargada', 26900), t('d_zeppelin', 'Zepelí Hindenburg', 'llargada', 24500), 'Tots dos enormes. Tots dos van acabar malament.'),
  q('d-empire', 'side', t('d_piramide', 'Gran Piràmide de Gizeh', 'alçada', 13850), t('d_empire', 'Empire State, amb l\'antena', 'alçada', 44300), 'Més de tres piràmides.'),
  q('d-neptu', 'side', t('earth', 'La Terra', 'diàmetre', 12742e5), t('d_neptu', 'Neptú', 'diàmetre', 49244e5), 'Gairebé quatre Terres de costat a costat.'),
];
export const DUEL_SUDDEN: MidaQ[] = [
  q('d-vhs', 'stack', t('d_casset', 'Cinta de casset', 'amplada', 10), t('d_vhs', 'Cinta de VHS', 'amplada', 18.7), 'Gairebé dues cassets.'),
  q('d-arc', 'side', t('d_arc', 'Arc de Triomf de París', 'alçada', 5000), t('d_aqueducte', 'Aqüeducte de Segòvia', 'alçada màxima', 2810), 'Una mica més de la meitat.'),
  q('d-gani', 'side', t('d_mercuri', 'Mercuri', 'diàmetre', 4879e5), t('d_ganimedes', 'Ganimedes, lluna de Júpiter', 'diàmetre', 5268e5), 'Una lluna més gran que un planeta.'),
];

export const milioOver = (p?: P) => !!p?.m && ['lost', 'left', 'won'].includes(p.m.status);
export const milioLevel = (p?: P) => (p?.m ? level(p.m as MState) : 0);
export const midaPts = (p: P | undefined, i: number) => (p?.mi[i] === undefined ? 0 : scoreMida(DUEL_MIDA[i], p.mi[i]).score);
export const midaTotal = (p?: P) => (p?.mi ?? []).reduce((a, _, i) => a + midaPts(p, i), 0);
/** Has this player finished stage s? */
export const done = (p: P | undefined, s: number) => !!p && (s === 1 ? milioOver(p) : s === 2 ? p.mi.length >= DUEL_MIDA.length : p.sd.length >= s - 2);

const cmp = (a: number, b: number): [number, number] => (a > b ? [1, 0] : b > a ? [0, 1] : [0, 0]);
export const suddenErr = (p: P, j: number) => Math.abs(Math.log(p.sd[j] / DUEL_SUDDEN[j].target.cm));
export interface Duel {
  /** stage being played or about to be */ stage: number; /** both said «a punt» to it */ on: boolean; over: boolean;
  /** tests won by each one */ pts: [number, number]; /** 0 | 1, null = still open (or a draw, if over) */ win: 0 | 1 | null;
}
export function duel(a?: P, b?: P): Duel {
  const both = (s: number) => done(a, s) && done(b, s);
  const add = (x: [number, number], y: [number, number]): [number, number] => [x[0] + y[0], x[1] + y[1]];
  let pts: [number, number] = [0, 0], stage = 1;
  const end = (over: boolean, win: Duel['win'] = null): Duel => ({ stage, on: !over && (a?.r ?? 0) >= stage && (b?.r ?? 0) >= stage, over, pts, win });
  if (!both(1)) return end(false);
  pts = add(pts, cmp(milioLevel(a), milioLevel(b))); stage = 2;
  if (!both(2)) return end(false);
  pts = add(pts, cmp(midaTotal(a), midaTotal(b)));
  if (pts[0] !== pts[1]) return end(true, pts[0] > pts[1] ? 0 : 1);
  for (let j = 0; j < DUEL_SUDDEN.length; j++) {
    stage = 3 + j;
    if (!both(stage)) return end(false);
    const x = suddenErr(a!, j), y = suddenErr(b!, j);
    if (x !== y) return end(true, x < y ? 0 : 1);
  }
  return end(true);
}
