// «La mida importa» (Superdiumenge, special version of Fraccions): one object is drawn to scale, you resize the other one.
// Pure data + scoring. Sizes in cm. Drawings in MidaArt.tsx.
import { midaScore } from './logic';

export const MIDA_TOL = 0.2; // on |ln(guess / real)|: 10 % off ≈ 88 points, 20 % ≈ 65, half or double ≈ 0

/** Heights in cm. Escarpa, Markina, MonkiBusiness, Pere3, DjNovita, Granate, Hanamichi, WillyBux and Aniol are real; Roc is 175 until Arnau has his. */
export const HEIGHTS: Record<string, number> = { Escarpa: 193, Markina: 178, Pere3: 181, DjNovita: 174, MonkiBusiness: 193, Hanamichi: 173, Roc: 175, Granate: 178, WillyBux: 175.5 };

export interface MidaThing { art: string; name: string; /** what is measured */ dim: string; cm: number; who?: string; /** the size is already in the name, on purpose (a joke) */ said?: boolean }
export interface MidaQ {
  id: string; ref: MidaThing; target: MidaThing;
  /** side = next to each other on the ground · stack = one above the other (lengths). */
  layout: 'side' | 'stack';
  fact: string;
  /** Wider tolerance where one of the two is only a few pixels tall. */
  tol?: number;
}
const person = (n: string): MidaThing => ({ art: 'person', who: n, name: n, dim: 'alçada', cm: HEIGHTS[n] });

/** Training: 5 examples, not scored, no time limit, never asked for real. */
export const MIDA_TRAIN: MidaQ[] = [
  { id: 'e-aniol', layout: 'side', fact: 'Això només és l\'exemple. A la partida la cosa es posa seriosa.',
    ref: { art: 'aniol', name: 'L\'Aniol (1,74 m)', dim: 'alçada', cm: 174, said: true }, target: { art: 'censored', name: 'La seva polla (0,35 m)', dim: 'llargada', cm: 35, said: true } },
  { id: 'e-duel', layout: 'side', fact: 'Quinze centímetres de diferència.',
    ref: person('Escarpa'), target: person('Markina') },
  { id: 'e-trex', layout: 'stack', fact: 'Un T. rex és com un bus urbà: igual de llarg i tampoc no t\'espera.',
    ref: { art: 'bus', name: 'Autobús urbà', dim: 'llargada', cm: 1200 }, target: { art: 'trex', name: 'Tiranosaure rex', dim: 'llargada', cm: 1230 } },
  { id: 'e-torres', layout: 'side', fact: 'La Sagrada Família és l\'església més alta del món, però la torre Eiffel gairebé la dobla.',
    ref: { art: 'sagrada', name: 'Sagrada Família', dim: 'alçada', cm: 17250 }, target: { art: 'eiffel', name: 'Torre Eiffel', dim: 'alçada', cm: 33000 } },
  { id: 'e-lluna', layout: 'side', fact: 'Al diàmetre de la Terra hi caben gairebé quatre Llunes.',
    ref: { art: 'earth', name: 'La Terra', dim: 'diàmetre', cm: 12742e5 }, target: { art: 'moon', name: 'La Lluna', dim: 'diàmetre', cm: 3474e5 } },
];

/** One per member, each with something of theirs. From a finger to a mountain needle. */
export const MIDA_QS: MidaQ[] = [
  { id: 'pere3', layout: 'side', fact: 'Nou bròquils, un damunt de l\'altre.',
    ref: { art: 'broccoli', name: 'Bròquil', dim: 'alçada', cm: 20 }, target: person('Pere3') },
  { id: 'karbon', layout: 'side', fact: 'Amb aquests dits, el matràs l\'agafa amb pinces.',
    ref: { art: 'flask', name: 'Matràs Erlenmeyer de 250 ml', dim: 'alçada', cm: 14.5 }, target: { art: 'hand', who: 'KarbonEnergy', name: 'El dit del Karbon (2 cm de gruix)', dim: 'gruix', cm: 2, said: true } },
  { id: 'fletxa', layout: 'side', fact: 'Amb la punxa pot tocar la guitarra sense pua.',
    ref: { art: 'guitar', name: 'Guitarra acústica', dim: 'llargada', cm: 103 }, target: { art: 'beard', who: 'Fletxa Bava', name: 'La barbeta de Fletxa Bava (5 cm)', dim: 'llargada', cm: 5, said: true } },
  { id: 'aniol', layout: 'side', fact: 'No cal que ho comproveu.',
    ref: { art: 'wine', name: 'Ampolla de vi', dim: 'alçada', cm: 30 }, target: { art: 'censored', name: 'El penis de l\'Aniol (35 cm)', dim: 'llargada', cm: 35, said: true } },
  { id: 'djnovita', layout: 'side', fact: 'Unes vint-i-sis pilotes apilades.',
    ref: { art: 'padel', name: 'Pilota de pàdel', dim: 'diàmetre', cm: 6.6 }, target: person('DjNovita') },
  { id: 'monki', layout: 'side', fact: 'El Monki fa gairebé tres berenars seus d\'alt.',
    ref: { art: 'snack', name: 'Cartró de LM + Aquarius 0,5 l + palitos', dim: 'alçada de tots tres', cm: 70 }, target: person('MonkiBusiness') },
  { id: 'hanamichi', layout: 'side', fact: 'Del morro a la punta de la cua. Dret, el Martí no li arribaria ni al coll.',
    ref: person('Hanamichi'), target: { art: 'tiger', name: 'Tigre de Bengala', dim: 'llargada amb la cua', cm: 290 } },
  { id: 'escarpa', layout: 'side', fact: 'Més d\'un metre de l\'anella al cap: a saltar.',
    ref: { art: 'hoop', name: 'Cistella de bàsquet', dim: 'alçada fins a l\'anella', cm: 305 }, target: person('Escarpa') },
  { id: 'markina', layout: 'side', fact: 'Dret al costat de la furgo, el sostre li queda un pam per sobre.',
    ref: person('Markina'), target: { art: 'van', name: 'Volkswagen T3 vermella', dim: 'alçada', cm: 196 } },
  { id: 'granate', layout: 'side', fact: 'Onze metres de copes. Ningú és perfecte.',
    ref: person('Granate'), target: { art: 'cups', name: '15 Champions, una sobre l\'altra', dim: 'alçada', cm: 1102.5 } },
  { id: 'roc', layout: 'side', fact: 'És la Sophie, del museu de Londres: fins a la punta de les plaques. El Roc li arriba al llom.',
    ref: person('Roc'), target: { art: 'stego', name: 'Estegosaure', dim: 'alçada', cm: 290 } },
  { id: 'willy', layout: 'side', tol: 0.35, fact: 'L\'agulla, des del peu. Uns vuitanta-cinc Willys.',
    ref: person('WillyBux'), target: { art: 'needle', name: 'El Cavall Bernat de Montserrat', dim: 'alçada de l\'agulla', cm: 15000 } },
];
export const MIDA_MAX = MIDA_QS.length * 100;

export interface MidaScore { score: number; pct: number /* signed error, whole % */ }
/** guess: size given to the target, in cm. */
export function scoreMida(q: MidaQ, guess: number | null): MidaScore {
  return midaScore(q.target.cm, q.tol ?? MIDA_TOL, guess);
}
const nf = (v: number, d: number) => v.toLocaleString('ca-ES', { maximumFractionDigits: d, useGrouping: 'always' as any });
export function fmtSize(cm: number): string {
  if (cm < 100) return `${nf(cm, 1)} cm`;
  if (cm < 1e5) return `${nf(cm / 100, cm === 175.5 ? 3 : cm < 1e4 ? 2 : 1)} m`;
  return `${nf(Math.round(cm / 1e5), 0)} km`;
}
/** Round data of the real day (same rows as tv_ensure_day; regenerate them with scripts/gen-mida-sql.ts). */
export const midaParams = (q: MidaQ) => ({ id: q.id, cm: q.target.cm, tol: q.tol ?? MIDA_TOL });
