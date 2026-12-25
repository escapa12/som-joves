// «La mida importa: la cadena»: a relaxed mode for whoever has finished the SuperNadal. 10 comparisons drawn at random from THINGS;
// the object you have just sized becomes the reference of the next one. No clock, no ranking. Pure (tested).
import { HEIGHTS, MIDA_TOL, type MidaQ, type MidaThing } from './mida';

export const CHAIN_N = 10, NADAL = '2026-12-25';
/** The lock: every round of the SuperNadal answered. That day, from today's state; afterwards, from the day's results (`plays`). */
export const playedNadal = (st: { day: string; finished: boolean }, plays: { member_id: string; answered: boolean }[] | null, me: string, rounds: number) =>
  st.day < NADAL ? false : st.day === NADAL ? st.finished : !!plays && plays.filter((p) => p.member_id === me && p.answered).length >= rounds;
export interface ChainThing extends MidaThing { id: string; fact: string; person?: boolean }
const T = (art: string, name: string, dim: string, cm: number, fact: string, more: Partial<ChainThing> = {}): ChainThing => ({ id: art, art, name, dim, cm, fact, ...more });
const P = (who: string, fact: string): ChainThing => ({ id: who, art: 'person', who, name: who, dim: 'alçada', cm: HEIGHTS[who], fact, person: true });

/** Sizes in cm. Living things are typical adults. */
export const THINGS: ChainThing[] = [
  P('Escarpa', 'I la modèstia, a part.'), P('Markina', 'Sense comptar el teclat.'), P('Pere3', 'Tres Peres farien 5,43 m.'), P('DjNovita', 'Amb els auriculars posats, una mica més.'),
  P('MonkiBusiness', 'El subdirector no necessita tamboret.'), P('Hanamichi', 'I tot i així, salta a rebot.'), P('Roc', 'Ferm com una roca.'), P('Granate', 'De puntetes, més.'), P('WillyBux', 'El mig centímetre també compta.'),
  T('aniol', 'L\'Aniol', 'alçada', 174, 'Tot ell, no només la part famosa.', { person: true }),
  T('hand', 'El dit del Karbon', 'gruix', 2, 'Una moneda d\'euro el tapa just.', { who: 'KarbonEnergy' }),
  T('beard', 'La barbeta de Fletxa Bava', 'llargada', 5, 'Una pila AA, però punxa més.', { who: 'Fletxa Bava' }),
  T('censored', 'El penis de l\'Aniol', 'llargada', 35, 'Encara no cal que ho comproveu.'),
  T('euro', 'Moneda d\'1 euro', 'diàmetre', 2.325, 'El que val una cervesa… en un altre segle.'),
  T('pila', 'Pila AA', 'llargada amb el born', 5.05, 'Sempre en falta una al comandament.'),
  T('ou', 'Ou de gallina', 'alçada', 5.7, 'Un de mida L, més o menys.'),
  T('padel', 'Pilota de pàdel', 'diàmetre', 6.6, 'La que es queda sempre a la reixa.'),
  T('llauna', 'Llauna de 33 cl', 'alçada', 11.5, 'La clàssica, no la fineta.'),
  T('cd', 'Un CD', 'diàmetre', 12, 'Pregunteu als vostres fills què és.'),
  T('flask', 'Matràs Erlenmeyer de 250 ml', 'alçada', 14.5, 'Propietat del Karbon.'),
  T('boli', 'Bolígraf', 'llargada', 14.9, 'Desapareix sol al cap de tres dies.'),
  T('broccoli', 'Bròquil', 'alçada', 20, 'El del Pere3.'),
  T('futbol', 'Pilota de futbol', 'diàmetre', 22, 'Talla 5, la dels grans.'),
  T('gat', 'Gat', 'alçada a l\'espatlla', 25, 'I el seu ego no hi cap.'),
  T('wine', 'Ampolla de vi', 'alçada', 30, 'Buida fa el mateix.'),
  T('vinil', 'Disc de vinil (LP)', 'diàmetre', 30, 'Edició limitada d\'Els Sords.'),
  T('bitlla', 'Bitlla de bowling', 'alçada', 38.1, 'La que mai cau.'),
  T('raqueta', 'Raqueta de pàdel', 'llargada', 45.5, 'El màxim que permet el reglament.'),
  T('snack', 'Cartró de LM + Aquarius + palitos', 'alçada de tots tres', 70, 'El berenar del Monki.'),
  T('copa', 'Una Champions', 'alçada', 73.5, 'Pesa set quilos i mig. L\'orella no es menja.'),
  T('guitar', 'Guitarra acústica', 'llargada', 103, 'Afinada, sona millor.'),
  T('pingui', 'Pingüí emperador', 'alçada', 115, 'Va mudat tot l\'any.'),
  T('van', 'Volkswagen T3 vermella', 'alçada', 196, 'La del Markina.'),
  T('porta', 'Porta de casa', 'alçada', 203, 'L\'Escarpa hi passa just.'),
  T('porteria', 'Porteria de futbol', 'alçada', 244, 'I 7,32 m d\'ample.'),
  T('stego', 'Estegosaure', 'alçada', 290, 'Fins a la punta de les plaques.'),
  T('tiger', 'Tigre de Bengala', 'llargada amb la cua', 290, 'Millor mirar-lo de lluny.'),
  T('hoop', 'Cistella de bàsquet', 'alçada fins a l\'anella', 305, 'Més d\'un metre per sobre de l\'Escarpa.'),
  T('elefant', 'Elefant africà', 'alçada a l\'espatlla', 320, 'Un mascle adult.'),
  T('seat600', 'SEAT 600', 'llargada', 329.5, 'I hi anava tota la família.'),
  T('girafa', 'Girafa', 'alçada', 530, 'Tres amics i una mica més.'),
  T('orca', 'Orca', 'llargada', 700, 'Un mascle adult.'),
  T('cups', '15 Champions, una sobre l\'altra', 'alçada', 1102.5, 'El Granate hi té una opinió.'),
  T('bus', 'Autobús urbà', 'llargada', 1200, 'I sempre se n\'acaba d\'anar un.'),
  T('trex', 'Tiranosaure rex', 'llargada', 1230, 'Com un autobús, però amb dents.'),
  T('balena', 'Balena blava', 'llargada', 2500, 'L\'animal més gran que hi ha hagut mai.'),
  T('dragonkhan', 'Dragon Khan', 'alçada', 4510, 'Vuit inversions i un entrepà mal paït.'),
  T('pisa', 'Torre de Pisa', 'alçada', 5700, 'Dreta faria gairebé el mateix.'),
  T('colom', 'Monument a Colom', 'alçada', 6000, 'I ni així assenyala bé Amèrica.'),
  T('avio', 'Boeing 747-8', 'llargada', 7630, 'El jumbo més llarg.'),
  T('llibertat', 'Estàtua de la Llibertat', 'alçada amb el pedestal', 9300, 'La meitat és pedestal.'),
  T('coet', 'Coet Saturn V', 'alçada', 11060, 'El que va portar gent a la Lluna.'),
  T('glories', 'Torre Glòries', 'alçada', 14400, 'Ja sabem què sembla.'),
  T('needle', 'El Cavall Bernat de Montserrat', 'alçada de l\'agulla', 15000, 'El favorit del Willy.'),
  T('sagrada', 'Sagrada Família', 'alçada', 17250, 'L\'església més alta del món.'),
  T('collserola', 'Torre de Collserola', 'alçada', 28800, 'I fa més de trenta anys que hi és.'),
  T('eiffel', 'Torre Eiffel', 'alçada', 33000, 'Amb les antenes.'),
  T('burj', 'Burj Khalifa', 'alçada', 82800, 'L\'edifici més alt del món.'),
  T('mola', 'La Mola', 'altitud', 110400, 'I a dalt, el monestir de Sant Llorenç.'),
  T('pedraforca', 'Pedraforca', 'altitud', 250600, 'Dos pollegons i una enforcadura.'),
  T('everest', 'Everest', 'altitud', 884900, 'Més de tres Pedraforques.'),
];
/** The space trip: only as the end of a game, from the Everest upwards, in this order (nothing else is near these sizes). */
export const SPACE: ChainThing[] = [
  T('fobos', 'Fobos, lluna de Mart', 'diàmetre', 22.5e5, 'Té forma de patata.'),
  T('mimas', 'Mimas, lluna de Saturn', 'diàmetre', 396e5, 'Amb aquest cràter, sembla que hagi de disparar.'),
  T('moon', 'La Lluna', 'diàmetre', 3474e5, 'S\'allunya de nosaltres uns 4 cm cada any.'),
  T('mart', 'Mart', 'diàmetre', 6779e5, 'La meitat de la Terra.'),
  T('earth', 'La Terra', 'diàmetre', 12742e5, 'Aquí hi som tots.'),
  T('jupiter', 'Júpiter', 'diàmetre', 139820e5, 'Hi cabrien onze Terres de costat a costat.'),
  T('sol', 'El Sol', 'diàmetre', 1391400e5, 'Fi del trajecte. Poseu-vos crema.'),
];
export const MAX_RATIO = 9, MIN_RATIO = 1.15, SPACE_P = 0.25, MAX_PEOPLE = 3;

/** 11 things in a row → 10 comparisons. `avoid`: things of the last game, left out while there are others. */
export function chain(rnd: () => number = Math.random, avoid: string[] = []): ChainThing[] {
  const pick = <X,>(xs: X[]) => xs[Math.min(xs.length - 1, Math.floor(rnd() * xs.length))];
  const need = CHAIN_N + 1, end = THINGS.find((t) => t.id === 'everest')!;
  for (;;) { // almost always the first try
    const trip = rnd() < SPACE_P, tail = trip ? SPACE.slice(0, 4 + Math.floor(rnd() * 4)) : [];
    // with a trip, the walk is made backwards from the Everest; otherwise from a person or anything else
    const fresh = THINGS.filter((t) => !avoid.includes(t.id));
    const first = trip ? end : pick(rnd() < 0.5 ? fresh.filter((t) => t.person) : fresh);
    const out = [first ?? pick(THINGS)];
    while (out.length < need - tail.length) {
      const cur = out[out.length - 1], people = out.filter((t) => t.person).length;
      const ok = THINGS.filter((t) => { const r = Math.max(t.cm, cur.cm) / Math.min(t.cm, cur.cm); return !out.includes(t) && r >= MIN_RATIO && r <= MAX_RATIO && !(t.person && people >= MAX_PEOPLE); });
      if (!ok.length) break;
      const f = ok.filter((t) => !avoid.includes(t.id));
      out.push(pick(f.length >= 3 ? f : ok));
    }
    if (out.length === need - tail.length) return trip ? [...out.reverse(), ...tail] : out;
  }
}
/** Lying things next to each other don't fit on a phone: two lengths go one above the other. `flat` = art measured horizontally. */
export function chainQs(things: ChainThing[], flat: (art: string) => boolean): MidaQ[] {
  return things.slice(1).map((t, i) => {
    const ref = things[i], r = Math.max(t.cm, ref.cm) / Math.min(t.cm, ref.cm);
    return { id: ref.id + '>' + t.id, ref, target: t, fact: t.fact, layout: flat(ref.art) && flat(t.art) ? 'stack' : 'side', tol: r > 5 ? MIDA_TOL * 2 : MIDA_TOL * 1.5 };
  });
}
