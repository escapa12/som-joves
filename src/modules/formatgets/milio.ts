// «Qui vol ser milionari?» (Superdiumenge, special version of Cultura general). Pure: questions, ladder and rules.
// 15 questions. Walk away = keep what you have. Fail or run out of time = fall to the last safe level (5 or 10), or to 0.
import type { FsRank } from '../../core/types';
import type { MemberStats } from './stats';

export const LADDER = [100, 200, 300, 500, 1000, 2000, 4000, 8000, 16000, 32000, 64000, 125000, 250000, 500000, 1000000];
export const SAFE = [5, 10];
export const N_Q = LADDER.length;
export const prize = (level: number) => (level ? LADDER[level - 1] : 0);
/** Level you fall to if you miss with `right` correct answers so far. */
export const fallTo = (right: number) => Math.max(0, ...SAFE.filter((s) => right >= s));
export const limitMs = (_i: number) => 30000; // same for every question; mirrored in tv_milio (SQL)

export interface MOpt { t: string; /** member id, to draw the face */ m?: string }
export interface MQ { id: string; app: boolean; q: string; opts: MOpt[]; ok: number; fact: string }

export interface AppFacts {
  members: { id: string; name: string }[];
  /** surveys proposed, per member */ eq: Record<string, number>;
  /** tier del dia: closed days, best average first */ tiers: { category: string; rows: { id: string; avg: number; tier: string }[] }[];
  stats: MemberStats[];
  fs: FsRank[];
  /** the survey «qui traurà el primer formatget?», once closed */ first: { question: string; options: string[]; counts: number[] } | null;
  /** points of a bike ride before the cutoff time */ bike: { points: number; cutoff: string } | null;
}

export function rng(seed: string) {
  let h = 2166136261;
  for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return () => { h = Math.imul(h ^ (h >>> 15), 2246822507) + 0x6d2b79f5; h ^= h >>> 13; return (h >>> 0) / 4294967296; };
}
function shuffle<T>(a: T[], r: () => number): T[] { const o = [...a]; for (let i = o.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [o[i], o[j]] = [o[j], o[i]]; } return o; }

interface Raw { id: string; app?: boolean; q: string; /** first = right */ o: MOpt[]; fact: string }
const g = (id: string, q: string, o: string[], fact: string): Raw => ({ id, q, o: o.map((t) => ({ t })), fact });

/** Used, in order, if the app has no data for one of its questions. */
const SPARE = [
  g('pop', 'Quants cors té un pop?', ['3', '1', '2', '8'], 'Dos per a les brànquies i un per a la resta del cos.'),
  g('dents', 'Quantes dents té un adult, comptant-hi els queixals del seny?', ['32', '28', '30', '36'], 'Si no te n\'han tret cap.'),
  g('h2o', 'Què és l\'H₂O?', ['Aigua', 'Oxigen', 'Sal', 'Un grup de reggaeton'], 'Allò que hi ha entre birra i birra.'),
  g('saturn', 'Quin planeta té els anells més vistosos?', ['Saturn', 'Júpiter', 'Mart', 'Venus'], 'Són sobretot trossos de gel.'),
  g('os', 'Quin és l\'os més llarg del cos humà?', ['El fèmur', 'La tíbia', 'L\'húmer', 'El peroné'], 'És el de la cuixa.'),
  g('quix', 'Qui va escriure «Tirant lo Blanc»?', ['Joanot Martorell', 'Ramon Llull', 'Ausiàs March', 'Miguel de Cervantes'], 'Es va publicar a València el 1490.'),
  g('gui', 'En quin país es va inventar la pólvora?', ['La Xina', 'Alemanya', 'L\'Índia', 'Turquia'], 'Buscaven l\'elixir de la immortalitat.'),
  g('dna', 'Quantes cordes té un violí?', ['4', '5', '6', '3'], 'Sol, re, la i mi.'),
];
/** General questions of one game: one pool per slot (positions 1 and 3; 6 and 9; then 11 to 15). */
export interface Pools { easy: Raw[]; mid: Raw[]; hard: Raw[][] }
/** No geography or sports in the general questions (they have their own categories).
 * SAMPLES, demo only, to judge the level without spoilers. The questions of the real Sunday must be others: never in the code (the repo is public), never in the demo. */
export const SAMPLES: Pools = {
  easy: [
    g('mesos', 'Quin mes té 28 dies?', ['Tots', 'El febrer', 'Cap', 'El que li toca'], 'Tots en tenen 28. Alguns, fins i tot més.'),
    g('aranya', 'Quantes potes té una aranya?', ['8', '6', '10', 'Massa'], 'Per això no és un insecte.'),
    g('jordi', 'Què se celebra el 23 d\'abril a Catalunya?', ['Sant Jordi', 'Sant Joan', 'La Mercè', 'La Castanyada'], 'Roses i llibres.'),
  ],
  mid: [
    g('ratpenat', 'Quin és l\'únic mamífer que vola de veritat, batent ales?', ['El ratpenat', 'L\'esquirol volador', 'El colugo', 'El petaure'], 'Els altres només planen.'),
    g('ketxup', 'Com què es venia el quètxup al segle XIX?', ['Com a medicament', 'Com a pintura', 'Com a perfum', 'Com a pinso'], 'Fins i tot en pastilles, contra la indigestió.'),
    g('cafe', 'Què és un gra de cafè, en realitat?', ['Una llavor', 'Una arrel', 'Un fruit sec', 'Una flor seca'], 'És la llavor d\'una mena de cirera vermella.'),
  ],
  hard: [
    [
      g('venus', 'Quin és el planeta més calent del sistema solar?', ['Venus', 'Mercuri', 'Mart', 'Júpiter'], 'Mercuri és més a prop del Sol, però l\'atmosfera de Venus fa d\'hivernacle.'),
      g('gas', 'Quin gas és el més abundant a l\'aire que respirem?', ['El nitrogen', 'L\'oxigen', 'El diòxid de carboni', 'L\'argó'], 'Un 78 %. D\'oxigen només n\'hi ha un 21 %.'),
      g('vaca', 'Quants compartiments té l\'estómac d\'una vaca?', ['4', '1', '2', '7'], 'El més gros es diu rumen.'),
    ],
    [
      g('bosch', 'Qui va pintar «El jardí de les delícies»?', ['El Bosch', 'Pieter Bruegel el Vell', 'Albrecht Dürer', 'Jan van Eyck'], 'És al Museu del Prado.'),
      g('palau', 'Quin arquitecte va fer el Palau de la Música Catalana?', ['Domènech i Montaner', 'Gaudí', 'Puig i Cadafalch', 'Jujol'], 'També va fer l\'Hospital de Sant Pau.'),
      g('platan', 'Quina d\'aquestes fruites és una baia, segons la botànica?', ['El plàtan', 'La maduixa', 'El gerd', 'La móra'], 'I la maduixa, no. Ningú ho entén.'),
    ],
    [
      g('koala', 'Quin animal té unes empremtes dactilars gairebé iguals que les humanes?', ['El coala', 'El ximpanzé', 'El gat', 'El porc'], 'Tant, que costa distingir-les fins i tot al microscopi.'),
      g('pallasso', 'Com es diu la por als pallassos?', ['Coulrofòbia', 'Agorafòbia', 'Tripofòbia', 'Misofòbia'], 'Pensa-hi el pròxim cop que miris el grup.'),
      g('antic', 'Quin d\'aquests invents és el més antic?', ['El paraigua', 'Les ulleres', 'La impremta', 'El termòmetre'], 'Fa milers d\'anys que n\'hi ha, sobretot per al sol.'),
    ],
    [
      g('const', 'En quin any van conquerir Constantinoble els otomans?', ['1453', '1492', '1389', '1521'], 'Fi de l\'Imperi Romà d\'Orient.'),
      g('pirineus', 'En quin any es va signar el Tractat dels Pirineus?', ['1659', '1640', '1714', '1700'], 'Catalunya hi va perdre el Rosselló.'),
      g('fanta', 'En quin país es va inventar la Fanta?', ['Alemanya', 'Els Estats Units', 'Itàlia', 'Mèxic'], 'Durant la Segona Guerra Mundial, quan no hi arribava el xarop de la Coca-Cola.'),
    ],
    [
      g('ravenna', 'Quina ciutat era la capital de l\'Imperi Romà d\'Occident quan va caure, l\'any 476?', ['Ravenna', 'Roma', 'Milà', 'Constantinoble'], 'La cort hi era des del 402, protegida pels aiguamolls.'),
      g('centanys', 'Quant va durar la Guerra dels Cent Anys?', ['116 anys', '100 anys', '99 anys', '87 anys'], 'Del 1337 al 1453, amb pauses.'),
      g('tungste', 'Quin element químic té el símbol W?', ['El tungstè', 'L\'estany', 'El vanadi', 'El zirconi'], 'La W ve de «wolframi», l\'altre nom que té.'),
    ],
  ],
};
const mix = (x: Raw, r: () => number): MQ => { const o = shuffle(x.o, r); return { id: x.id, app: !!x.app, q: x.q, opts: o, ok: o.indexOf(x.o[0]), fact: x.fact }; };
/** Reads a scrambled pack of questions (duelQs.ts, milionari/packs.ts). */
export const unpack = (pack: string) => {
  const key = 'formatget', by = Uint8Array.from(atob(pack), (c, i) => c.charCodeAt(0) ^ key.charCodeAt(i % key.length));
  return JSON.parse(new TextDecoder().decode(by)) as { q: string; o: string[]; f: string }[];
};
/** A fixed game (the duel): the questions in this order, the first option is the right one. */
export const buildFixed = (qs: { q: string; o: string[]; f: string }[], seed: string): MQ[] => { const r = rng(seed); return qs.map((x, i) => mix(g('f' + i, x.q, x.o, x.f), r)); };
/** Every general sample with its position, in order: the level check. */
export const samples = (seed: string): { at: string; q: MQ }[] => {
  const r = rng(seed);
  return [...SAMPLES.easy.map((x) => ({ at: 'Fàcils (1 i 3)', q: mix(x, r) })), ...SAMPLES.mid.map((x) => ({ at: 'Mitjanes (6 i 9)', q: mix(x, r) })), ...SAMPLES.hard.flatMap((p, i) => p.map((x) => ({ at: `Pregunta ${11 + i}`, q: mix(x, r) })))];
};

const f1 = (v: number) => v.toFixed(1).replace('.', ',');

/** Question «who is first?» from a ranking (best first). null if there aren't 4 different people or nobody stands out. */
function who(id: string, q: string, rows: { id: string; v: number }[], show: (v: number) => string, f: AppFacts, r: () => number): Raw | null {
  const top = rows[0];
  if (!top) return null;
  const rest = rows.filter((x) => x.v !== top.v && f.members.some((m) => m.id === x.id)); // someone tied with the first can't be a wrong option
  const name = (x: string) => f.members.find((m) => m.id === x)?.name;
  if (rest.length < 3 || !name(top.id)) return null;
  const wrong = [rest[0], ...shuffle(rest.slice(1), r).slice(0, 2)]; // the runner-up is always there
  return { id, app: true, q, o: [top, ...wrong].map((x) => ({ t: name(x.id)!, m: x.id })), fact: show(top.v) };
}

export function buildMilio(f: AppFacts, seed: string, pools: Pools): MQ[] {
  const r = rng(seed);
  const easy = shuffle(pools.easy, r), mid = shuffle(pools.mid, r), hard = pools.hard.map((p) => shuffle(p, r)[0]);
  const desc = (a: { id: string; v: number }[]) => a.sort((x, y) => y.v - x.v);
  const game = (cat: string, get: (c: { n: number; score: number; best: number | null }) => number | null) => {
    const all = f.stats.flatMap((m) => { const c = m.rauxa.cats[cat], v = c?.n ? get(c) : null; return v === null ? [] : [{ id: m.member_id, v, n: c.n }]; });
    const many = all.filter((x) => x.n >= 3);
    return many.length >= 4 ? many : all;
  };
  const tier = shuffle(f.tiers.filter((t) => t.rows.length >= 4 && t.rows[0].tier === 'S' && t.rows[1].tier !== 'S'), r)[0];
  // least voted option of that survey; no question if two options tie for last
  const least = (): Raw | null => {
    if (!f.first || f.first.options.length !== 4) return null;
    const o = f.first.options.map((t, i) => ({ t, n: f.first!.counts[i] ?? 0 })).sort((a, b) => a.n - b.n);
    if (o[0].n === o[1].n) return null;
    const id = (t: string) => f.members.find((m) => m.name.toLowerCase() === t.trim().toLowerCase())?.id;
    return { id: 'primer', app: true, q: `Qui va ser el menys votat a l'enquesta «${f.first.question}»?`, o: o.map((x) => ({ t: x.t, m: id(x.t) })),
      fact: o[0].n === 0 ? 'No el va votar ningú.' : `Només ${o[0].n} ${o[0].n === 1 ? 'vot' : 'vots'}.` };
  };
  const avg = (c: { n: number; score: number }) => c.score / c.n, low = (cat: string) => game(cat, avg).sort((a, b) => a.v - b.v);
  const bici = f.bike && { id: 'bici', app: true, q: `Quants punts de rànquing val una sortida en bici si quedeu abans de les ${Number(f.bike.cutoff.slice(0, 2))}?`,
    o: [f.bike.points, f.bike.points + 2, f.bike.points - 2, 1].map((v) => ({ t: String(v).replace('-', '−') })), fact: 'Llevar-se d\'hora té càstig.' };
  const best = tier ? who('tier', `Qui va quedar S a la tier «${tier.category}»?`, tier.rows.map((x) => ({ id: x.id, v: x.avg })), () => 'Ho vau votar vosaltres.', f, r) : null;
  const sr = shuffle([
    who('ovelles', 'Qui té la pitjor mitjana a Contar polles?', low('ovelles'), (v) => `${f1(v)} sobre 100 de mitjana. Li ballen.`, f, r),
    who('tempo', 'Qui té la pitjor mitjana al Tempo?', low('tempo'), (v) => `${f1(v)} sobre 100 de mitjana. Al ball, millor que s'assegui.`, f, r),
    who('esquiva', 'Qui té el rècord de temps a l\'Esquiva?', desc(game('esquiva', (c) => c.best)), (v) => `Va aguantar ${f1(v)} segons.`, f, r),
  ], r).sort((a, b) => (a ? 0 : 1) - (b ? 0 : 1));
  const fdp = who('fdp', 'Qui és el més fill de puta, segons els vots de tothom?', desc(f.fs.filter((x) => x.fdp_pct !== null && x.votes > 0).map((x) => ({ id: x.member_id, v: x.fdp_pct! }))), (v) => `Un ${Math.round(v)} % fill de puta. Enhorabona.`, f, r);
  const enq = who('enq', 'Qui ha proposat més enquestes del dia?', desc(f.members.map((m) => ({ id: m.id, v: f.eq[m.id] ?? 0 }))).filter((x, i) => i > 0 || x.v > 0), (v) => `N'ha proposat ${v}.`, f, r);
  // 6 app questions; one without data is replaced by a reserve, then by a general one
  const reserve = [enq, sr[2]].filter(Boolean) as Raw[], spare = [...SPARE];
  const a = [bici, least(), best, sr[0], sr[1], fdp].map((x) => x || reserve.shift() || spare.shift()!);
  const raw = [easy[0], a[0], easy[1], a[1], a[2], mid[0], a[3], a[4], mid[1], a[5], ...hard];
  return raw.map((x) => mix(x, r));
}

// ── state of a game (saved after every step, so the app can be closed and reopened) ──
export interface MState {
  qs: MQ[]; i: number; status: 'q' | 'ok' | 'lost' | 'left' | 'won';
  /** when the current question was shown (epoch ms) */ at: number;
  hidden: number[];
  /** question where each lifeline was used */ used: { fifty?: number; public?: number; expert?: number };
  pick: number | null; timeout?: boolean;
  /** which silly survey the audience answers */ joke: number;
  /** option picked in each question, in order */ picks: number[];
  /** options picked in the questions tried after the game, for fun */ extra: number[];
}
export const newGame = (qs: MQ[], now: number, joke: number): MState => ({ qs, i: 0, status: 'q', at: now, hidden: [], used: {}, pick: null, joke, picks: [], extra: [] });
/** Level already won. */
export const level = (s: MState) => (s.status === 'won' ? N_Q : s.status === 'ok' ? s.i + 1 : s.status === 'lost' ? fallTo(s.i) : s.i);
export const noLimit = (s: MState) => s.used.expert === s.i;
export const leftMs = (s: MState, now: number) => (noLimit(s) ? Infinity : Math.max(0, s.at + limitMs(s.i) - now));

export function answer(s: MState, pick: number | null, now: number): MState {
  if (s.status !== 'q') return s;
  // 1.5 s of grace, for the tap that lands on the bell
  if (pick === null || leftMs(s, now - 1500) <= 0) return { ...s, status: 'lost', pick: null, timeout: true };
  if (pick !== s.qs[s.i].ok) return { ...s, status: 'lost', pick, picks: [...s.picks, pick] };
  return { ...s, status: s.i === N_Q - 1 ? 'won' : 'ok', pick, picks: [...s.picks, pick] };
}
export const next = (s: MState, now: number): MState => (s.status === 'ok' ? { ...s, i: s.i + 1, status: 'q', at: now, hidden: [], pick: null } : s);
/** Walk away: with the question in front (keeps i) or right after a hit (keeps i + 1). */
export const walk = (s: MState): MState => (s.status === 'ok' ? { ...s, i: s.i + 1, status: 'left' } : s.status === 'q' ? { ...s, status: 'left' } : s);
/** What the player gets to see of a game: the right answer only once answered. Same JSON as tv_milio() in schema.sql. */
export interface MView {
  i: number; status: MState['status']; hidden: number[]; used: MState['used']; pick: number | null; timeout?: boolean; joke: number;
  /** ms left; null = no clock */ left: number | null; level: number;
  q: { q: string; app: boolean; opts: MOpt[] }; ok?: number; fact?: string;
  /** right option, whispered by the audience */ hint?: number;
}
export type MAct = 'get' | 'answer' | 'next' | 'walk' | 'fifty' | 'public' | 'expert';
export function view(s: MState, now: number): MView {
  const q = s.qs[s.i - (s.status === 'left' && s.pick !== null ? 1 : 0)], left = s.status === 'q' ? leftMs(s, now) : Infinity;
  return { i: s.i, status: s.status, hidden: s.hidden, used: s.used, pick: s.pick, timeout: s.timeout, joke: s.joke, left: left === Infinity ? null : left, level: level(s),
    q: { q: q.q, app: q.app, opts: q.opts }, ...(s.status === 'left' && s.pick === null ? {} : s.status !== 'q' ? { ok: q.ok, fact: q.fact } : s.used.public === s.i ? { hint: q.ok } : {}) };
}
/** One step of a game kept on the device (demo). */
export function act(s: MState, a: MAct, arg: number | null, now: number): MState {
  if (s.status === 'q' && leftMs(s, now - 2500) <= 0) return answer(s, null, now);
  return a === 'answer' ? answer(s, arg, now) : a === 'next' ? next(s, now) : a === 'walk' ? walk(s) : a === 'get' ? s : lifeline(s, a, Math.random);
}
/** Questions left once the game is over: no clock, no points. A question you walked away from can still be tried. */
export interface MExtra { i: number; done: boolean; q: MView['q'] | null; pick?: number; ok?: number; fact?: string }
export const extraFrom = (status: string, right: number) => (status === 'lost' ? right + 1 : right);
export function extra(s: MState, pick: number | null): { s: MState; x: MExtra } {
  const i = extraFrom(s.status, s.i) + s.extra.length, q = s.qs[i];
  if (!q) return { s, x: { i, done: true, q: null } };
  const x: MExtra = { i, done: false, q: { q: q.q, app: q.app, opts: q.opts } };
  return pick === null ? { s, x } : { s: { ...s, extra: [...s.extra, pick] }, x: { ...x, pick, ok: q.ok, fact: q.fact } };
}
/** The answer of the round, as everyone sees it in the results. */
export interface MPlay { right: number; status: MState['status']; timeout?: boolean; picks: number[]; used: MState['used']; extra: number[] }
export const playOf = (s: MState): MPlay => ({ right: s.status === 'won' ? 15 : s.status === 'ok' ? s.i + 1 : s.i, status: s.status, timeout: s.timeout, picks: s.picks, used: s.used, extra: s.extra });
export const PUBLIC_MS = 12000; // the clock waits while the audience votes
export function lifeline(s: MState, l: 'fifty' | 'public' | 'expert', r: () => number): MState {
  if (s.status !== 'q' || s.used[l] !== undefined) return s;
  const used = { ...s.used, [l]: s.i };
  if (l === 'fifty') return { ...s, used, hidden: shuffle([0, 1, 2, 3].filter((x) => x !== s.qs[s.i].ok), r).slice(0, 2) };
  return { ...s, used, at: l === 'public' ? s.at + PUBLIC_MS : s.at };
}
export const PUBLIC_JOKES: { q: string; o: [string, number][] }[] = [
  { q: 'Pinya a la pizza?', o: [['Sí, i què', 11], ['Ni de conya', 68], ['Només si paga un altre', 17], ['Què és una pizza?', 4]] },
  { q: 'Quina birra demanem?', o: [['La més barata', 23], ['La més gran', 61], ['Jo una aigua', 2], ['Ja en porto tres', 14]] },
  { q: 'A quina hora hem quedat?', o: [['A les 9', 7], ['A les 9 i mitja', 12], ['Ja surto de casa', 74], ['Era avui?', 7]] },
];
