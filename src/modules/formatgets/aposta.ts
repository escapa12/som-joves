// «Què t'hi jugues?» (prototype of a Superdiumenge test, special version of Esports). Pure: money rules and TRAINING questions.
// 10 questions, harder and harder. You see the topic, bet 10–90 % of your money, and only then see the question. Most money at the end wins.
// NO SPOILERS: Arnau plays too. The repo is public, so the real questions never go here: only `TRAIN`.
import { rng } from './milio';

export type Topic = 'futbol' | 'basquet' | 'ciclisme' | 'general';
export const TOPIC: Record<Topic, { e: string; t: string }> = {
  futbol: { e: '⚽', t: 'Futbol' }, basquet: { e: '🏀', t: 'Bàsquet' }, ciclisme: { e: '🚴', t: 'Ciclisme' }, general: { e: '🏅', t: 'Esports en general' },
};
/** Topic of each question, easiest first: 3 football, 3 basketball, 1 cycling, 3 general. */
export const ORDER: Topic[] = ['general', 'basquet', 'futbol', 'general', 'basquet', 'futbol', 'ciclisme', 'general', 'basquet', 'futbol'];
export const N_BET = ORDER.length;
export const START = 10000;
export const MIN_PCT = 10, MAX_PCT = 90, STEP_PCT = 5;
export const BET_MS = 20000;
/** Part of the bet lost when giving up. */
export const GIVE_UP = 0.5; // decided by Arnau: the same a blind guess loses on average

export type End = 'ok' | 'ko' | 'rendit' | 'temps';
export const stakeOf = (money: number, pct: number) => Math.round((money * Math.min(MAX_PCT, Math.max(MIN_PCT, pct))) / 100);
/** Money won (+) or lost (−). Never leaves anybody at zero: there is always something to bet. */
export function delta(money: number, stake: number, end: End) {
  if (end === 'ok') return stake;
  return -Math.min(money - 1, end === 'rendit' ? Math.round(stake * GIVE_UP) : stake);
}

export interface BetQ { q: string; opts: string[]; ok: number; fact: string }
/** First option = right one. */
export type RawBet = [q: string, o: [string, string, string, string], fact: string];
export function mixBet([q, o, fact]: RawBet, r: () => number): BetQ {
  const opts: string[] = [...o];
  for (let i = opts.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [opts[i], opts[j]] = [opts[j], opts[i]]; }
  return { q, opts, ok: opts.indexOf(o[0]), fact };
}

/** Two per position, so that two training games in a row share no question. Never Real Madrid, never ACB. */
export const TRAIN: [RawBet, RawBet][] = [
  [['Quantes anelles té la bandera olímpica?', ['5', '4', '6', '7'], 'Blava, negra, vermella, groga i verda.'],
    ['Quants jugadors té un equip de voleibol a la pista?', ['6', '5', '7', '8'], 'Tres a davant i tres a darrere.']],
  [['Quants punts val un tir lliure?', ['1', '2', '3', 'Mig'], 'I tot i així se\'n fallen molts.'],
    ['Quants jugadors té cada equip de bàsquet a la pista?', ['5', '6', '7', '4'], 'La resta, a la banqueta.']],
  [['En quin país va guanyar Messi el Mundial?', ['Qatar', 'Rússia', 'El Brasil', 'Sud-àfrica'], 'El desembre del 2022, contra França i als penals.'],
    ['Quin número s\'associa sempre amb Johan Cruyff?', ['14', '10', '7', '11'], 'Al Barça, però, sovint duia el 9.']],
  [['Quin d\'aquests grans torneigs de tennis es juga sobre gespa?', ['Wimbledon', 'Roland Garros', 'Obert dels Estats Units', 'Obert d\'Austràlia'], 'I vestits de blanc.'],
    ['Quants punts val un assaig al rugbi a 15?', ['5', '3', '4', '7'], 'Amb la transformació, dos més.']],
  [['En quin equip de l\'NBA va jugar tota la carrera Dirk Nowitzki?', ['Dallas Mavericks', 'San Antonio Spurs', 'Houston Rockets', 'Indiana Pacers'], '21 temporades i l\'anell del 2011.'],
    ['En quin jugador es va inspirar la silueta del logotip de l\'NBA?', ['Jerry West', 'Bill Russell', 'Larry Bird', 'Magic Johnson'], 'Ho va explicar el dissenyador, Alan Siegel. L\'NBA mai ho ha volgut confirmar.']],
  [['A quin estadi va marcar Iniesta el gol del minut 93 de la semifinal de Champions del 2009?', ['Stamford Bridge', 'Old Trafford', 'Anfield', 'Emirates Stadium'], '1 a 1 contra el Chelsea, i cap a Roma.'],
    ['Contra quin equip va fer el Barça la remuntada del 6 a 1, el 2017?', ['PSG', 'AC Milan', 'Chelsea', 'Bayern de Munic'], 'A l\'anada havien perdut 4 a 0.']],
  [['Quina clàssica ciclista és coneguda com «l\'Infern del Nord»?', ['París-Roubaix', 'Tour de Flandes', 'Milà-San Remo', 'Lieja-Bastogne-Lieja'], 'Al guanyador li donen una llamborda.'],
    ['Quants Tours de França va guanyar Miguel Induráin?', ['5', '4', '6', '7'], 'Seguits, del 1991 al 1995.']],
  [['On es van fer els primers Jocs Olímpics d\'hivern, el 1924?', ['Chamonix', 'Saint-Moritz', 'Oslo', 'Innsbruck'], 'Saint-Moritz va ser la seu següent, el 1928.'],
    ['Quant pesa la bola del llançament de pes masculí?', ['7,26 kg', '5 kg', '6,25 kg', '8 kg'], 'Són 16 lliures.']],
  [['Qui va ser el número 1 del draft de l\'NBA del 1984, el de Michael Jordan?', ['Hakeem Olajuwon', 'Sam Bowie', 'Charles Barkley', 'John Stockton'], 'Bowie va ser el 2 i Jordan, el 3.'],
    ['Contra quin equip va fer Kobe Bryant 81 punts en un partit?', ['Toronto Raptors', 'Sacramento Kings', 'Phoenix Suns', 'New York Knicks'], 'El 22 de gener del 2006.']],
  [['En quina ciutat va guanyar el Barça la seva primera Recopa, el 1979?', ['Basilea', 'Rotterdam', 'Berna', 'Brussel·les'], '4 a 3 al Fortuna de Düsseldorf, a la pròrroga.'],
    ['Qui va marcar 13 gols en un sol Mundial, el rècord de sempre?', ['Just Fontaine', 'Gerd Müller', 'Pelé', 'Eusébio'], 'A Suècia, el 1958, amb França.']],
];
/** A training game. `turn` 0, 1, 2…: odd games use the questions the previous one didn't. */
export function trainGame(seed: string, turn: number): BetQ[] {
  const pick = rng(seed), r = rng(seed + '·' + turn);
  return TRAIN.map((two) => mixBet(two[(pick() < 0.5 ? 0 : 1) ^ (turn % 2)], r));
}
