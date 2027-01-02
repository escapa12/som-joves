// Seny i Rauxa (module id `formatgets`): pure logic shared by the UI, the demo backend and the tests.
// The Supabase backend (supabase/schema.sql, section tv_) mirrors: dayKind, the round order, the sensorial generators'
// ranges and every score formula. Keep both in sync.

/** 'super' = Superdiumenge: a special Seny test + a special Rauxa test; the winner gets a wildcard wedge (comodí). */
export type TvKind = 'coneixement' | 'sensorial' | 'super';
export type TvGame = 'ovelles' | 'tempo' | 'angle' | 'split' | 'track' | 'esquiva' | 'paperera' | 'milio' | 'mida' | 'signe' | 'noms';
export type TvCat = 'lexic' | 'mates' | 'ciencia' | 'geo' | 'actualitat' | 'general' | 'esports' | 'cultura' | 'banderes';
export type ChoiceCat = 'lexic' | 'ciencia' | 'actualitat' | 'general' | 'esports' | 'cultura';

export const CHEESE = 6;                 // wedges per category
export const KNOW_CATS: TvCat[] = ['lexic', 'ciencia', 'actualitat', 'general', 'esports', 'cultura'];
/** Seny has 6 questions (+ esports, cultura) from SIX_FROM; before that, the first 4. */
export const SIX_FROM = '2026-12-17';
/** Question 2 was Matemàtiques (only sums) until SCI_FROM; since then Ciències: multiple choice, and a sum one day in four (SCI_SUMS). Same in tv_ensure_day. */
export const SCI_FROM = '2026-12-31';
export const SCI_SUMS = 0.25;
/** Question 3 was Geografia until the day before ACT_FROM; since then Actualitat (multiple choice, current affairs). Same in tv_ensure_day. */
export const ACT_FROM = '2027-01-04';
export const knowCats = (day?: string): TvCat[] =>
  (!day || day >= SIX_FROM ? KNOW_CATS : KNOW_CATS.slice(0, 4)).map((c) => (c === 'ciencia' && day && day < SCI_FROM ? 'mates' : c === 'actualitat' && day && day < ACT_FROM ? 'geo' : c));
export const GAMES: TvGame[] = ['ovelles', 'tempo', 'angle', 'split', 'track', 'esquiva'];
export const SENS_ROUNDS = GAMES.length;  // Rauxa day: one round of each game (GAMES order)
const EPOCH = Date.UTC(2026, 0, 1);

export const KIND_INFO: Record<TvKind, { name: string; emoji: string; color: string }> = {
  coneixement: { name: 'Seny', emoji: '🧠', color: '#5bc0ff' },   // coneixement
  sensorial: { name: 'Rauxa', emoji: '🔥', color: '#ff8a5b' },     // sentits / percepció
  super: { name: 'Superdiumenge', emoji: '🌑', color: '#c58bff' },
};
export const GAME_INFO: Record<TvGame, { name: string; emoji: string; how: string }> = {
  ovelles: { name: 'Contar polles', emoji: '🍆', how: 'Durant poc més de 3 segons veuràs un munt de polles, pits o conys passejant. Abans et direm què has de comptar: de vegades n\'hi ha d\'un sol tipus i de vegades barrejats, i només compten els que et diem. Després, endevina quants n\'hi havia.' },
  tempo: { name: 'Tempo', emoji: '🥁', how: 'Sonaran i es veuran 4 cops de ritme. Després continua tocant la pantalla 8 cops seguint el mateix ritme, en silenci. Només compta el temps entre tocs: ha de ser igual que el del ritme. El primer es compta des de l’últim cop que sona, així que entrar tard també resta.' },
  angle: { name: 'Angle', emoji: '📐', how: 'Arrossega l\'agulla en sentit antihorari des de la línia horitzontal (0°) fins a l\'angle que et demanem. Si passa de 360°, cal fer voltes senceres. Sense números! Tens 20 segons.' },
  split: { name: 'Fraccions', emoji: '📏', how: 'Marca sobre la línia la fracció que et demanem, comptant des de l\'extrem indicat. Tens 20 segons.' },
  track: { name: 'Track', emoji: '🏀', how: 'Una pilota surt disparada i desapareix a mig vol. Marca on tocarà a terra. Compte: pot rebotar a la paret del fons.' },
  paperera: { name: 'La paperera', emoji: '🗑️', how: 'Llença la bola de paper a la paperera: llisca el dit cap amunt des de la bola. Com més ràpid el gest, més lluny va (si et passes, cau darrere; després de cada fallada et diem quants metres t\'hi falten o te\'n passes), i la direcció del gest marca cap on va. Compte amb el ventilador: el vent la desvia. 10 tirs, cada cop més lluny i amb més vent, i 2 intents per tir: si falles el primer, tornes a provar el mateix tir. Desempata qui hagi fet servir menys intents.' },
  milio: { name: 'Qui vol ser milionari?', emoji: '🤑', how: '15 preguntes, cada cop més difícils. Si et plantes, et quedes el nivell on ets; si falles, caus a l\'última pregunta segura (la 5 o la 10) o a zero.' },
  mida: { name: 'La mida importa', emoji: '📏', how: 'Un dels dos objectes ja està a escala. Fes l\'altre més gran o més petit fins que la proporció sigui la real. Tens 20 segons per comparació.' },
  signe: { name: 'El signe perdut', emoji: '➗', how: 'Falta el signe de cada operació: dibuixa\'l amb el dit. 20 operacions contra rellotge. Cada error suma 2 segons.' },
  noms: { name: 'Els noms al ritme', emoji: '🎤', how: 'Canta el nom de cada cara al ritme de la música. Tres nivells, cada cop més ràpids i amb més trampes. Nota sobre 100 a cada nivell.' },
  esquiva: { name: 'Esquiva', emoji: '☄️', how: 'Posa el dit a la pantalla i no l\'aixequis: arrossega\'l per esquivar les boles, que cada cop van més ràpid. Si et toquen o aixeques el dit, s\'ha acabat.' },
};
export const CAT_INFO: Record<TvCat, { name: string; emoji: string }> = {
  lexic: { name: 'Lèxic', emoji: '✍️' },
  mates: { name: 'Matemàtiques', emoji: '🧮' },
  ciencia: { name: 'Ciències', emoji: '🧪' },
  geo: { name: 'Geografia', emoji: '🌍' },
  actualitat: { name: 'Actualitat', emoji: '📰' },
  general: { name: 'Cultura general', emoji: '📚' },
  esports: { name: 'Esports', emoji: '⚽' },
  cultura: { name: 'Cultura', emoji: '🎬' },
  banderes: { name: 'Banderes', emoji: '🏳️' },
};

// ───────────── day plan ─────────────
const dayNum = (day: string) => Math.round((Date.parse(day + 'T00:00:00Z') - EPOCH) / 864e5);
/**
 * Superdiumenges: each one has its own special tests, built by hand, so only the Sundays listed here are super
 * (any other Sunday is a normal day). `seny` / `rauxa` = the normal category/game it is a special version of
 * (what the roulette lands on). Same list as tv_super_for() in schema.sql.
 */
export interface SuperDef {
  seny: TvCat; rauxa: TvGame; senyTest: 'banderes' | 'milio' | 'signe'; rauxaTest: 'paperera' | 'mida' | 'noms';
  name: string; emoji: string; rounds: number;
  /** emoji of each test, for the short scores */ icons: [string, string];
}
export const SUPER_DAYS: Record<string, SuperDef> = {
  '2026-12-20': { seny: 'geo', rauxa: 'track', senyTest: 'banderes', rauxaTest: 'paperera', name: 'Superdiumenge', emoji: '🌑', rounds: 11, icons: ['🏳️', '🗑️'] },
  // Christmas Day: round 0 = the whole «Qui vol ser milionari?», rounds 1–12 = the comparisons of «La mida importa»
  '2026-12-25': { seny: 'general', rauxa: 'split', senyTest: 'milio', rauxaTest: 'mida', name: 'SuperNadal', emoji: '🎄', rounds: 13, icons: ['🤑', '📏'] },
  // round 0 = «El signe perdut» (20 operations), rounds 1–3 = the levels of «Els noms al ritme»
  '2027-01-03': { seny: 'ciencia', rauxa: 'tempo', senyTest: 'signe', rauxaTest: 'noms', name: 'Superdiumenge', emoji: '🌑', rounds: 4, icons: ['➗', '🎤'] },
};
export const superFor = (day: string): SuperDef | null => SUPER_DAYS[day] ?? null;
/** Demo only: the challenge of `day` plays as the Superdiumenge of another day (`as`). */
const superAlias: Record<string, string> = {};
export const setSuperAlias = (day: string, as: string | null) => { if (as) superAlias[day] = as; else delete superAlias[day]; };
/** Tests of a day already known to be super (without a day: the first Superdiumenge). */
export const superDef = (day?: string): SuperDef => (day && (SUPER_DAYS[superAlias[day] ?? day])) || SUPER_DAYS['2026-12-20'];
export const kindInfo = (kind: TvKind, day?: string) => (kind === 'super' ? { ...KIND_INFO.super, name: superDef(day).name, emoji: superDef(day).emoji } : KIND_INFO[kind]);
export const FLAG_ROUNDS = 10;
/** Superdiumenge hits: 1 per flag right + 1 per basket → out of 20 (the ranking is by places, see rankBoard). */
export const SUPER_MAX = FLAG_ROUNDS + 10;
/** Days alternate: even → coneixement, odd → sensorial (a listed Superdiumenge replaces that day). */
export const dayKind = (day: string): TvKind => (superFor(day) ? 'super' : ((dayNum(day) % 2) + 2) % 2 === 0 ? 'coneixement' : 'sensorial');
export const dayRounds = (kind: TvKind, day?: string) => (kind === 'coneixement' ? knowCats(day).length : kind === 'super' ? superDef(day).rounds : SENS_ROUNDS);

// ───────────── scoring ─────────────
/**
 * Perceptle's shared formula: error 0 → 100, ½ tolerance → 88, 1 tolerance → 60, 2 → 13.
 * Only a perfect answer gets 100: any error (measured at the precision shown to the player) is at most 99, rounded down.
 */
export const gauss = (err: number, tol: number) => (err < 1e-9 ? 100 : Math.max(0, Math.min(99, Math.floor(100 * Math.exp(-0.5 * (err / tol) ** 2)))));
export const TOL = { ovelles: 0.2, angle: 8, angleMulti: 14, split: 0.05, track: 60 } as const;
/**
 * Tempo = rhythm only: mean |interval − beat interval| over 8 intervals, tolerance 40 ms.
 * The 1st interval runs from the last reference beat (t = 0) to your 1st tap, so a late entry costs once
 * and an off-beat tap costs twice (the interval into it and the one out of it).
 */
export const TEMPO_TOL_IVL = 40;
export function tempoStats(bpm: number, taps: number[]) {
  const I = 60000 / bpm, t = taps.slice(0, TEMPO_TAPS);
  const ivl = t.map((v, i) => v - (i ? t[i - 1] : 0)); // the 1st one from the last reference beat
  const meanIvl = ivl.reduce((a, v) => a + v, 0) / ivl.length;
  const ivlErr = ivl.reduce((a, v) => a + Math.abs(v - I), 0) / ivl.length;
  return { I, meanIvl, ivlErr, ivl, score: gauss(Math.round(ivlErr), TEMPO_TOL_IVL) }; // to the ms, as shown
}
/** Esquiva: 100·(1 − e^(−s/ESQ_TAU)) for s seconds survived → 5 s ≈ 63, 10 s ≈ 86, 15 s ≈ 95. */
export const ESQ_TAU = 5;
export const ESQ_MAX_MS = 60000;
export const TEMPO_TAPS = 8;
export const TEMPO_REF = 4;
export const TRACK_W = 800;
export const TRACK_H = 500;

/** Lowercase, no accents/punctuation/leading article — for typed country/capital answers. */
export function norm(s: string): string {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
    .replace(/[·.'’`´\-]/g, ' ').replace(/[^a-z0-9 ]/g, '').replace(/\s+/g, ' ').trim()
    .replace(/^(el|la|les|els|l|the) /, '');
}

// ───────────── RNG ─────────────
export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export type Rand = () => number;
export const randInt = (r: Rand, lo: number, hi: number) => lo + Math.floor(r() * (hi - lo + 1));
export const pick = <T,>(r: Rand, a: readonly T[]) => a[Math.floor(r() * a.length)];
export function shuffle<T>(r: Rand, a: readonly T[]): T[] {
  const b = [...a];
  for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; }
  return b;
}

// ───────────── sensorial games ─────────────
/** theme: what runs around (from 2026-12-15; older days have none → polles). Same for everyone that day. */
export type OvTheme = 'polles' | 'pits' | 'conys';
/** others (from 2026-12-15, 60 % of days): other drawings mixed in as decoys, each with a different count. Only `theme` is counted. */
export interface OvellesP { n: number; seed: number; theme?: OvTheme; others?: Partial<Record<OvTheme, number>> }
export const OV_THEMES: OvTheme[] = ['polles', 'pits', 'conys'];
/** Plural noun for the count: "Hi havia 87 …", "Quant(e)s … hi havia?" */
export const OV_NOUN: Record<OvTheme, { many: string; q: string; count: string }> = {
  polles: { many: 'polles', q: 'Quantes polles hi havia?', count: 'Compta les polles' },
  pits: { many: 'parells de pits', q: 'Quants parells de pits hi havia?', count: 'Compta els parells de pits' },
  conys: { many: 'conys', q: 'Quants conys hi havia?', count: 'Compta els conys' },
};
export const ovTheme = (p: OvellesP): OvTheme => (p.theme && OV_THEMES.includes(p.theme) ? p.theme : 'polles');
export interface TempoP { bpm: number }
export interface AngleP { target: number }
export interface SplitP { label: string; from: 'left' | 'right'; target: number /* position from the left, 0..1 */ }
export interface TrackP { x0: number; y0: number; vx: number; vy: number; g: number; T: number; hide: number; land: number }
export interface EsquivaP { seed: number }
/** «La mida importa»: id of the comparison (MIDA_QS), real size of the target (cm) and tolerance. */
export interface MidaP { id: string; cm: number; tol: number }
/** guess in cm. Error on |ln(guess / real)|, at whole-% precision. Same as tv_answer in schema.sql. */
export function midaScore(cm: number, tol: number, guess: number | null): { score: number; pct: number } {
  if (guess === null || !(guess > 0)) return { score: 0, pct: -100 };
  const r = guess / cm, pct = Math.round((r - 1) * 100);
  return { score: pct === 0 ? 100 : gauss(Math.abs(Math.log(r)), tol), pct };
}
/** «El signe perdut»: the operations without their sign (each one has just one that fits). */
export interface SigneP { sums: { a: number; b: number; r: number }[] }
/** ms added per mistake (Arnau, 2027-01-02) · time of a lost game, always last. Same as tv_answer. */
export const SIGNE_PENALTY = 2000, SIGNE_LOST = 600000;
export interface SigneA { ms: number; given: string[] }
/** hits, mistakes (missing operations count) and total = time + penalties, which decides the place. */
export function signeResult(p: SigneP, a: SigneA | null | undefined): { hits: number; errs: number; total: number } {
  if (!a || !Array.isArray(a.given) || !(a.ms > 0)) return { hits: 0, errs: p.sums.length, total: SIGNE_LOST };
  const fits = (s: { a: number; b: number; r: number }, o: string) => (o === '+' ? s.a + s.b : o === '−' ? s.a - s.b : o === '×' ? s.a * s.b : o === '÷' ? s.a / s.b : NaN) === s.r;
  const hits = p.sums.filter((s, i) => fits(s, a.given[i])).length, errs = p.sums.length - hits;
  return { hits, errs, total: Math.min(SIGNE_LOST, Math.round(a.ms) + errs * SIGNE_PENALTY) };
}
/** «Els noms al ritme»: one level (REAL in rondes.ts) and the seed of its round, the same for everyone. */
export interface NomsP { level: number; seed: number }
/** Seeds of the official round of each level. Same as tv_ensure_day. */
export const NOMS_SEEDS = [270103, 270104, 270105];
/** good = names sung right (claims included), of = beats, claims = crosses of the app the player has appealed (everybody sees how many). */
export interface NomsA { good: number; of: number; claims?: number; /** times the take was cut and sung again */ again?: number }
export const NOMS_OF = [40, 48, 56], NOMS_CLAIMS = 3;
/** Only a perfect level gets 100 (rounded down). Same as tv_answer. */
export const nomsScore = (level: number, a: NomsA | null | undefined) => Math.floor((100 * Math.max(0, Math.min(NOMS_OF[level], Math.round(Number(a?.good) || 0)))) / NOMS_OF[level]);
export type SensParams = OvellesP | TempoP | AngleP | SplitP | TrackP | EsquivaP | PaperP | MidaP | SigneP | NomsP;

const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);

/**
 * 40 % one kind of drawing, 40 % two, 20 % three (which ones: random). The first one is counted.
 * Counts are all different and the total stays ≤ 120: 1 kind 40–120, 2 kinds 20–60 each, 3 kinds 15–40 each.
 * Same as tv_ensure_day in schema.sql.
 */
export function genOvelles(r: Rand): OvellesP {
  const u = r(), k = u < 0.4 ? 1 : u < 0.8 ? 2 : 3;
  const th = shuffle(r, OV_THEMES).slice(0, k);
  const [lo, hi] = k === 1 ? [40, 120] : k === 2 ? [20, 60] : [15, 40];
  let c: number[];
  do c = th.map(() => randInt(r, lo, hi)); while (new Set(c).size < k);
  const p: OvellesP = { n: c[0], seed: randInt(r, 1, 2 ** 31 - 1), theme: th[0] };
  if (k > 1) p.others = Object.fromEntries(th.slice(1).map((t, i) => [t, c[i + 1]]));
  return p;
}
export const ovTotal = (p: OvellesP) => p.n + Object.values(p.others ?? {}).reduce((a, v) => a + (v ?? 0), 0);

export function genSensorial(game: TvGame, r: Rand): SensParams {
  switch (game) {
    case 'paperera': case 'milio': case 'mida': case 'signe': case 'noms': return { seed: randInt(r, 1, 2 ** 31 - 1) };
    case 'ovelles': return genOvelles(r);
    case 'tempo': return { bpm: randInt(r, 80, 130) };
    case 'esquiva': return { seed: randInt(r, 1, 2 ** 31 - 1) };
    case 'angle': {
      // half of the rounds need more than one full turn (370°–1040°)
      const multi = r() < 0.5;
      let t: number;
      do t = multi ? randInt(r, 370, 1040) : randInt(r, 5, 355); while (t % 90 < 4 || t % 90 > 86);
      return { target: t };
    }
    case 'split': {
      // always a fraction (never a percentage)
      const from = r() < 0.5 ? 'left' : 'right';
      let den: number, num: number;
      do { den = pick(r, [3, 5, 6, 7, 8, 9, 11, 12]); num = randInt(r, 1, den - 1); } while (gcd(num, den) !== 1);
      const frac = num / den, label = `${num}/${den}`;
      return { label, from, target: from === 'left' ? frac : 1 - frac };
    }
    case 'track': {
      for (;;) {
        // half of the rounds bounce off the right wall: the "unfolded" landing is past TRACK_W and gets mirrored
        const bounce = r() < 0.5;
        const T = 1.5 + r() * 0.8, x0 = randInt(r, 30, 140), unf = bounce ? randInt(r, 850, 1450) : randInt(r, 300, 770), y0 = randInt(r, 40, 220), vy = randInt(r, 200, 420);
        const g = (2 * (y0 + vy * T)) / (T * T);
        if (y0 + (vy * vy) / (2 * g) > 470) continue;
        return { x0, y0, vx: (unf - x0) / T, vy, g, T, hide: T * (0.5 + r() * 0.15), land: bounce ? 2 * TRACK_W - unf : unf };
      }
    }
  }
}

/** Position of the projectile at time t (units, y up from the landing line); bounces off the right wall. */
export const trackAt = (p: TrackP, t: number) => {
  const x = p.x0 + p.vx * t;
  return { x: x > TRACK_W ? 2 * TRACK_W - x : x, y: p.y0 + p.vy * t - (p.g * t * t) / 2 };
};

export interface SensResult { score: number; err: number; expected: string }
/**
 * answer — ovelles: number guessed · tempo: TEMPO_TAPS tap times in ms after the last reference beat ·
 * angle: degrees 0..360 (counterclockwise from →) · split: position from the left 0..1 · track: x in 0..TRACK_W.
 */
export function scoreSensorial(game: TvGame, p: SensParams, answer: unknown): SensResult {
  if (answer === null || answer === undefined) return { score: 0, err: Infinity, expected: 'Sense resposta' };
  switch (game) {
    case 'paperera': { // answer: one {in, v} per throw; 1 point per basket (same as tv_answer)
      const n = paperBaskets(answer);
      return { score: n, err: PAPER_THROWS - n, expected: `${n} de ${PAPER_THROWS} a la paperera · ${paperAttempts(answer)} intents` };
    }
    case 'signe': {
      const x = signeResult(p as SigneP, answer as SigneA);
      return { score: x.hits, err: x.errs, expected: `${fmtMs(x.total)} (${x.errs} ${x.errs === 1 ? 'error' : 'errors'})` };
    }
    case 'noms': {
      const { level } = p as NomsP, a = answer as NomsA, n = nomsScore(level, a);
      return { score: n, err: 100 - n, expected: `${a.good} de ${NOMS_OF[level]} noms` };
    }
    case 'milio': return { score: 0, err: Infinity, expected: '' }; // scored by its own rules (milio.ts / tv_milio)
    case 'mida': {
      const { cm, tol } = p as MidaP, r = midaScore(cm, tol, Number(answer) || 0);
      return { score: r.score, err: Math.abs(r.pct), expected: Number(answer) > 0 ? `${r.pct} %` : 'Sense resposta' };
    }
    case 'ovelles': {
      const { n } = p as OvellesP, g = Math.max(0, Math.round(Number(answer) || 0)), noun = OV_NOUN[ovTheme(p as OvellesP)].many;
      const err = Math.abs(g - n) / n;
      return { score: gauss(err, TOL.ovelles), err, expected: `Hi havia ${n} ${noun} · has dit ${g}` };
    }
    case 'tempo': {
      const { bpm } = p as TempoP;
      const taps = Array.isArray(answer) ? answer.map(Number).filter(Number.isFinite) : [];
      if (taps.length < TEMPO_TAPS) return { score: 0, err: Infinity, expected: `Només ${taps.length} de ${TEMPO_TAPS} tocs` };
      const s = tempoStats(bpm, taps);
      return { score: s.score, err: s.ivlErr, expected: `Objectiu: un toc cada ${Math.round(s.I)} ms · tu: cada ${Math.round(s.meanIvl)} ms, error entre tocs ±${Math.round(s.ivlErr)} ms` };
    }
    case 'angle': {
      // > 360°: full accumulated angle (extra or missing turns count); otherwise shortest circular difference
      const { target } = p as AngleP, raw = Math.max(0, Math.round(Number(answer) || 0)); // whole degrees, as shown
      if (target > 360) {
        const err = Math.abs(raw - target);
        return { score: gauss(err, TOL.angleMulti), err, expected: `Objectiu ${target}° · has fet ${Math.round(raw)}°` };
      }
      const a = raw % 360, d = Math.abs(a - target) % 360, err = Math.min(d, 360 - d);
      return { score: gauss(err, TOL.angle), err, expected: `Objectiu ${target}° · has fet ${Math.round(raw)}°` };
    }
    case 'split': {
      const { target, from, label } = p as SplitP, x = Math.min(1.2, Math.max(-0.2, Number(answer) || 0));
      const err = Math.round(Math.abs(x - target) * 1000) / 1000; // to 0.1 %, as shown
      const yours = Math.round((from === 'left' ? x : 1 - x) * 1000) / 10;
      const goal = label.endsWith('%') ? label : `${label} = ${Math.round((from === 'left' ? target : 1 - target) * 1000) / 10}%`;
      return { score: gauss(err, TOL.split), err, expected: `Objectiu ${goal} · has marcat ${yours}%` };
    }
    case 'esquiva': {
      const ms = Math.min(ESQ_MAX_MS, Math.max(0, Number(answer) || 0)), s = ms / 1000;
      return { score: Math.round(100 * (1 - Math.exp(-s / ESQ_TAU))), err: s, expected: `Has aguantat ${s.toFixed(1).replace('.', ',')} s` };
    }
    case 'track': {
      const { land } = p as TrackP, x = Number(answer) || 0;
      const err = Math.round(Math.abs(x - land)); // whole units, as shown
      return { score: gauss(err, TOL.track), err, expected: `Has marcat ${Math.round(err)} ${x < land ? 'massa a l\'esquerra' : 'massa a la dreta'} (d'un camp de ${TRACK_W})` };
    }
  }
}

/** Deterministic sheep layout (normalized 0..1) with a minimum spacing, plus slow velocities. */
export function sheepLayout(p: OvellesP) {
  const N = ovTotal(p);
  const r = rng(p.seed), pts: { x: number; y: number; vx: number; vy: number; t: OvTheme }[] = [];
  const minD = Math.min(0.07, 0.55 / Math.sqrt(N));
  // which drawing each one is (own stream, so days without decoys keep their old layout)
  const kinds: OvTheme[] = [...Array(p.n).fill(ovTheme(p)), ...Object.entries(p.others ?? {}).flatMap(([t, v]) => Array(v ?? 0).fill(t as OvTheme))];
  const types = p.others ? shuffle(rng(p.seed ^ 0x5bd1e995), kinds) : kinds;
  let tries = 0;
  while (pts.length < N && tries < 40000) {
    tries++;
    const x = 0.04 + r() * 0.92, y = 0.05 + r() * 0.9;
    if (tries < 30000 && pts.some((q) => (q.x - x) ** 2 + (q.y - y) ** 2 < minD * minD)) continue;
    const a = r() * Math.PI * 2, v = 0.012 + r() * 0.02; // units per second
    pts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, t: types[pts.length] });
  }
  return pts;
}

/**
 * Esquiva: the same ball schedule for everyone (from the seed). Field is 1 wide × ESQ_H tall.
 * Speed and spawn rate ramp up hard so most people die before ~10 s.
 */
export const ESQ_H = 1.3, ESQ_PR = 0.035, ESQ_BR = 0.028;
export interface EsqBall { t: number; x: number; y: number; vx: number; vy: number; r: number }
export function esquivaBalls(p: EsquivaP): EsqBall[] {
  const r = rng(p.seed), out: EsqBall[] = [];
  let t = 0.6;
  while (t < ESQ_MAX_MS / 1000) {
    const speed = 0.26 + 0.12 * t + 0.006 * t * t;          // field widths per second
    const side = Math.floor(r() * 4);
    const x = side === 0 ? -0.05 : side === 1 ? 1.05 : r(), y = side === 2 ? -0.05 : side === 3 ? ESQ_H + 0.05 : r() * ESQ_H;
    const tx = 0.15 + r() * 0.7, ty = ESQ_H * (0.15 + r() * 0.7), d = Math.hypot(tx - x, ty - y);
    out.push({ t, x, y, vx: ((tx - x) / d) * speed, vy: ((ty - y) / d) * speed, r: ESQ_BR * (0.8 + r() * 0.6) });
    t += Math.max(0.08, 0.62 * Math.exp(-t / 5)) * (0.7 + r() * 0.6);
  }
  return out;
}

/** Short "what did they actually do" text for a sensorial answer (results tables). */
export function exactLabel(game: TvGame, p: SensParams, answer: unknown): string {
  const sign = (v: number, d = 0) => (v > 0 ? '+' : v < 0 ? '−' : '±') + Math.abs(v).toFixed(d).replace('.', ',');
  if (answer === null || answer === undefined) return '';
  switch (game) {
    case 'paperera': return `${paperBaskets(answer)}/${PAPER_THROWS} cistelles · ${paperAttempts(answer)} intents`;
    case 'milio': {
      const a = answer as { right?: number; status?: string }, n = a.right ?? 0, hits = `${n} ${n === 1 ? 'encertada' : 'encertades'}`;
      return a.status === 'won' ? 'les 15 encertades 🤑' : a.status === 'left' ? `s'ha plantat amb ${hits}` : a.status === 'lost' ? `ha caigut després de ${hits}` : `a mitges, ${hits}`;
    }
    case 'signe': { const x = signeResult(p as SigneP, answer as SigneA); return x.errs ? `${x.errs} ${x.errs === 1 ? 'error' : 'errors'} (+${(x.errs * SIGNE_PENALTY) / 1000} s)` : 'cap error'; }
    case 'noms': { const a = answer as NomsA; return `${a.good}/${NOMS_OF[(p as NomsP).level]} noms${a.claims ? ` · ${a.claims} ${a.claims === 1 ? 'reclamat' : 'reclamats'}` : ''}${a.again ? ` · repetit ${a.again} ${a.again === 1 ? 'cop' : 'cops'}` : ''}`; }
    case 'mida': { const pct = midaScore((p as MidaP).cm, (p as MidaP).tol, Number(answer) || 0).pct; return pct >= 200 ? `×${Math.round(pct / 100 + 1)} de la mida` : `${sign(pct)} %`; }
    case 'ovelles': { const g = Math.round(Number(answer) || 0), n = (p as OvellesP).n; return `ha dit ${g} (${sign(g - n)})`; }
    case 'tempo': {
      const t = Array.isArray(answer) ? answer.map(Number) : [];
      if (t.length < TEMPO_TAPS) return `només ${t.length} de ${TEMPO_TAPS} tocs`;
      const s = tempoStats((p as TempoP).bpm, t);
      return `cada ${Math.round(s.meanIvl)} ms (${sign(Math.round(s.meanIvl - s.I))}) · ±${Math.round(s.ivlErr)} entre tocs`;
    }
    case 'angle': { const a = Math.max(0, Number(answer) || 0), t = (p as AngleP).target; return `ha fet ${Math.round(a)}° (${sign(Math.round(t > 360 ? a - t : ((((a % 360) - t + 540) % 360) - 180)))}°)`; }
    case 'split': {
      const s = p as SplitP, x = Number(answer) || 0, yours = (s.from === 'left' ? x : 1 - x) * 100, goal = (s.from === 'left' ? s.target : 1 - s.target) * 100;
      return `ha marcat ${yours.toFixed(1).replace('.', ',')}% (${sign(yours - goal, 1)})`;
    }
    case 'track': { const x = Number(answer) || 0, l = (p as TrackP).land; return `${Math.round(Math.abs(x - l))} ${x < l ? 'a l\'esquerra' : 'a la dreta'}`; }
    case 'esquiva': return `ha aguantat ${(Math.min(ESQ_MAX_MS, Math.max(0, Number(answer) || 0)) / 1000).toFixed(1).replace('.', ',')} s`;
  }
}

// ───────────── knowledge ─────────────
/** easy: too easy, never asked (general, cultura) · fins: last day it can be asked (actualitat: who holds a post now). */
export interface BankQ { id: number; q: string; a: string; w: string[]; easy?: boolean; fins?: string }
export interface Place { iso: string; country: string; capital: string; country_alts: string[]; capital_alts: string[]; de: string }

export type KnowItem =
  | { cat: ChoiceCat; input: 'choice'; q: string; options: string[]; limit_s: number }
  | { cat: 'mates' | 'ciencia'; input: 'number'; q: string; limit_s: number }
  | { cat: 'geo'; input: 'country' | 'capital'; q: string; flag?: string; limit_s: number }
  /** img: id of an image in public/flags/ (real and fake flags look the same; the id doesn't tell which). */
  | { cat: 'banderes'; input: 'choice'; q: string; options: string[]; img: string; limit_s: number };
export type KnowSecret = { answer: number; label?: string } | { answer: number; num: true } | { accept: string[]; show: string };
export const LIMIT = { choice: 10, number: 10, text: 10 } as const; // max 10 s: no time to google it
/** Grace for network latency on top of the visible limit. */
export const GRACE_MS = 2500;

export function genChoice(r: Rand, cat: ChoiceCat, b: BankQ): { item: KnowItem; secret: KnowSecret } {
  const options = shuffle(r, [b.a, ...b.w]);
  return { item: { cat, input: 'choice', q: b.q, options, limit_s: LIMIT.choice }, secret: { answer: options.indexOf(b.a) } };
}

export function genMath(r: Rand, cat: 'mates' | 'ciencia' = 'mates'): { item: KnowItem; secret: KnowSecret } {
  const t = randInt(r, 0, 4);
  let q: string, ans: number;
  // mental-arithmetic level: quick for a person, too short to reach for a calculator (12 s)
  if (t === 0) { const a = randInt(r, 3, 9), b = randInt(r, 6, 19); q = `${a} × ${b}`; ans = a * b; }
  else if (t === 1) { const p = pick(r, [10, 20, 25, 50, 75]), n = 20 * randInt(r, 2, 20); q = `${p}% de ${n}`; ans = (n * p) / 100; }
  else if (t === 2) { const a = randInt(r, 11, 15); q = `${a}²`; ans = a * a; }
  else if (t === 3) { const a = randInt(r, 20, 99), b = randInt(r, 11, 59), c = randInt(r, 10, a + b - 1); q = `${a} + ${b} − ${c}`; ans = a + b - c; }
  else { const b = randInt(r, 3, 9), k = randInt(r, 6, 15); q = `${b * k} ÷ ${b}`; ans = k; }
  return { item: { cat, input: 'number', q: `Quant fa ${q}?`, limit_s: LIMIT.number }, secret: { answer: ans, num: true } };
}

const sameName = (p: Place) => norm(p.capital) === norm(p.country);
export function genGeo(r: Rand, p: Place, type?: 0 | 1 | 2): { item: KnowItem; secret: KnowSecret } {
  const t = type ?? (sameName(p) ? 1 : randInt(r, 0, 2));
  const countryAcc = [p.country, ...p.country_alts].map(norm);
  const capAcc = [p.capital, ...p.capital_alts].map(norm);
  if (t === 0) return { item: { cat: 'geo', input: 'capital', q: `Quina és la capital ${p.de}?`, limit_s: LIMIT.text }, secret: { accept: capAcc, show: p.capital } };
  if (t === 1) return { item: { cat: 'geo', input: 'country', q: 'De quin país és aquesta bandera?', flag: p.iso.toLowerCase(), limit_s: LIMIT.text }, secret: { accept: countryAcc, show: p.country } };
  return { item: { cat: 'geo', input: 'country', q: `De quin país és capital ${p.capital}?`, limit_s: LIMIT.text }, secret: { accept: countryAcc, show: p.country } };
}

export function checkKnow(item: KnowItem, secret: KnowSecret, answer: unknown): { correct: boolean; expected: string } {
  if (item.input === 'choice') {
    const s = secret as { answer: number; label?: string };
    return { correct: Number(answer) === s.answer, expected: item.options[s.answer] + (s.label ? ` (${s.label})` : '') };
  }
  if (item.input === 'number') {
    const s = secret as { answer: number };
    const v = Number(String(answer ?? '').replace(/\./g, '').replace(',', '.'));
    return { correct: v === s.answer, expected: String(s.answer) };
  }
  const s = secret as { accept: string[]; show: string };
  return { correct: s.accept.includes(norm(String(answer ?? ''))), expected: s.show };
}

// ───────────── winners & seasons ─────────────
/**
 * p2: points from the games part of the day (Superdiumenge: its Rauxa test; Seny test = score − p2). t2: paper bin attempts (its play's ms); ms excludes it.
 * Superdiumenge only, set by rankBoard: posA / posB = place in flags / paper bin, sp = posA + posB (lower is better).
 */
export interface BoardRow { member_id: string; score: number; ms: number; answered: number; p2?: number; t2?: number; posA?: number; posB?: number; sp?: number }
/** wild: Superdiumenge only, where each winner put the wildcard wedge (member_id → kind). */
export interface DayRow { day: string; kind: TvKind; game: TvGame | null; board: BoardRow[]; wild?: Record<string, 'coneixement' | 'sensorial'> | null }

/** Sorted board: coneixement → more correct, then less total time; sensorial → higher total score. */
/** Competition ranking (1, 1, 3…): place of each row by `better` (negative = a before b, 0 = tie). */
function places<T>(rows: T[], better: (a: T, b: T) => number): Map<T, number> {
  const s = [...rows].sort(better), out = new Map<T, number>();
  s.forEach((r, i) => out.set(r, i > 0 && better(s[i - 1], r) === 0 ? out.get(s[i - 1])! : i + 1));
  return out;
}
/** From this day on, everyone tied on points for the first place of a Superdiumenge wins the wildcard wedge (before, the tie-break decided). */
export const SHARED_FROM = '2026-12-21';
/**
 * Superdiumenge: 1 point per place in each test, summed; fewest points wins. Then a tie-break, only to order the table.
 * - Flags + paper bin: places by hits then time / baskets then fewer attempts. Tie-break: more hits in total, less time on the flags, fewer attempts.
 * - Milionari + La mida importa: places by level (ties share the place) / total score. Tie-break: total score of La mida importa.
 * - El signe perdut + Els noms al ritme: places by total time (penalties included) / total score. Tie-break: score of the names, then time.
 */
function rankSuper(board: BoardRow[], day?: string): BoardRow[] {
  if (superDef(day).senyTest === 'signe') {
    const a = places(board, (x, y) => x.ms - y.ms), b = places(board, (x, y) => (y.p2 ?? 0) - (x.p2 ?? 0));
    return board.map((r) => ({ ...r, posA: a.get(r)!, posB: b.get(r)!, sp: a.get(r)! + b.get(r)! })).sort((x, y) => x.sp! - y.sp! || (y.p2 ?? 0) - (x.p2 ?? 0) || x.ms - y.ms);
  }
  if (superDef(day).senyTest === 'milio') {
    const lv = (r: BoardRow) => r.score - (r.p2 ?? 0), a = places(board, (x, y) => lv(y) - lv(x)), b = places(board, (x, y) => (y.p2 ?? 0) - (x.p2 ?? 0));
    return board.map((r) => ({ ...r, posA: a.get(r)!, posB: b.get(r)!, sp: a.get(r)! + b.get(r)! })).sort((x, y) => x.sp! - y.sp! || (y.p2 ?? 0) - (x.p2 ?? 0));
  }
  const flags = (r: BoardRow) => r.score - (r.p2 ?? 0);
  const a = places(board, (x, y) => flags(y) - flags(x) || x.ms - y.ms), b = places(board, (x, y) => (y.p2 ?? 0) - (x.p2 ?? 0) || (x.t2 ?? 0) - (y.t2 ?? 0));
  return board.map((r) => ({ ...r, posA: a.get(r)!, posB: b.get(r)!, sp: a.get(r)! + b.get(r)! }))
    .sort((x, y) => x.sp! - y.sp! || y.score - x.score || x.ms - y.ms || (x.t2 ?? 0) - (y.t2 ?? 0));
}
export function rankBoard(kind: TvKind, board: BoardRow[], day?: string): BoardRow[] {
  if (kind === 'super') return rankSuper(board, day);
  return [...board].sort((a, b) => (b.score - a.score) || (kind !== 'sensorial' ? a.ms - b.ms : 0)); // Seny and Superdiumenge: time breaks ties
}
/**
 * Guaranteed cheese (from SURE_FROM on): Rauxa ≥ SURE_RAUXA points, or Seny with every answer right.
 * Everyone who gets there wins a wedge, on top of the day's winner (who may be one of them).
 */
export const SURE_FROM = '2026-12-15';
export const SURE_RAUXA = 500;
export const sureCheese = (kind: TvKind, r: BoardRow, day?: string) =>
  !!day && day >= SURE_FROM && kind !== 'super' && (kind === 'sensorial' ? r.score >= SURE_RAUXA : r.score >= dayRounds(kind, day));
/** Winners of a day (ties share the cheese) plus, from SURE_FROM, everyone with a guaranteed cheese. Nobody wins with 0 points. */
export function winners(kind: TvKind, board: BoardRow[], day?: string): string[] {
  const s = rankBoard(kind, board, day);
  if (!s.length || s[0].score <= 0) return [];
  if (kind === 'super' && day && day >= SHARED_FROM) return s.filter((r) => r.sp === s[0].sp && r.score > 0).map((r) => r.member_id);
  const top = s.filter((r) => r.score === s[0].score && (kind === 'sensorial' || r.ms === s[0].ms) && (kind !== 'super' || r.sp === s[0].sp));
  return s.filter((r) => top.includes(r) || sureCheese(kind, r, day)).map((r) => r.member_id);
}

export interface Cheeses { coneixement: number; sensorial: number }
export interface SeasonState {
  season: number;               // 1-based, current
  since: string | null;         // first day of the current season
  cheeses: Record<string, Cheeses>;
  champions: { season: number; day: string; members: string[] }[];
  wins: Record<string, number>; // all-time day wins
  dayWinners: Record<string, string[]>;
}
/**
 * Replays the history (any order) and returns the current season. A season ends the day someone completes
 * both cheeses (6 + 6); everybody who completes them that day is champion, and next day all cheeses reset.
 */
/** The «Duel a mort» wedge (modules/duel): its winner puts it with tv_wild_pick on one of these Superdiumenges, one they didn't win. It counts from DUEL_FROM on. */
export const DUEL_FROM = '2026-12-27', DUEL_SLOTS = ['2026-12-25', '2026-12-20'];
export function seasons(days: DayRow[]): SeasonState {
  let duel: Record<string, 'coneixement' | 'sensorial'> = {};
  const st: SeasonState = { season: 1, since: null, cheeses: {}, champions: [], wins: {}, dayWinners: {} };
  for (const d of [...days].sort((a, b) => a.day.localeCompare(b.day))) {
    const w = winners(d.kind, d.board, d.day);
    st.dayWinners[d.day] = w;
    if (!st.since) st.since = d.day;
    for (const m of w) {
      st.wins[m] = (st.wins[m] ?? 0) + 1;
      const c = (st.cheeses[m] ??= { coneixement: 0, sensorial: 0 });
      // Superdiumenge: the wildcard wedge goes where the winner chose (not counted until they choose)
      const k = d.kind === 'super' ? d.wild?.[m] : d.kind;
      if (k === 'coneixement' || k === 'sensorial') c[k] = Math.min(CHEESE, c[k] + 1);
    }
    if (DUEL_SLOTS.includes(d.day)) for (const [m, k] of Object.entries(d.wild ?? {})) if (!w.includes(m)) duel[m] = k;
    if (d.day >= DUEL_FROM) {
      for (const [m, k] of Object.entries(duel)) { const c = (st.cheeses[m] ??= { coneixement: 0, sensorial: 0 }); c[k] = Math.min(CHEESE, c[k] + 1); }
      duel = {};
    }
    const champs = Object.entries(st.cheeses).filter(([, c]) => c.coneixement >= CHEESE && c.sensorial >= CHEESE).map(([m]) => m);
    if (champs.length) {
      st.champions.push({ season: st.season, day: d.day, members: champs });
      st.season++; st.cheeses = {}; st.since = null;
    }
  }
  return st;
}

export const fmtMs = (ms: number) => (ms / 1000).toFixed(1).replace('.', ',') + ' s';


// ───────────── Superdiumenge ─────────────
/** Flags (bank/banderes.json, generated by scripts/gen-flags.ts; same as tv_flags in schema.sql): real and fake, all as images. */
/** easy: a real flag everybody knows → never asked as real (its fakes still are). */
export interface FlagQ { id: string; real: boolean; label: string; easy?: boolean }
export const FLAG_OPTIONS = ['Existeix', 'És inventada'];
export const flagSrc = (id: string) => `${import.meta.env.BASE_URL}flags/${id}.svg`;
export function genFlags(r: Rand, flags: FlagQ[]): { item: KnowItem; secret: KnowSecret }[] {
  // almost half and half: 5 fakes half of the days, 4 or 6 otherwise (same as tv_ensure_day)
  const u = r(), nFake = u < 0.5 ? 5 : u < 0.75 ? 4 : 6;
  const qs = shuffle(r, [...shuffle(r, flags.filter((f) => !f.real)).slice(0, nFake), ...shuffle(r, flags.filter((f) => f.real && !f.easy)).slice(0, FLAG_ROUNDS - nFake)]);
  return qs.map((f) => ({
    item: { cat: 'banderes', input: 'choice', q: 'Aquesta bandera existeix?', options: FLAG_OPTIONS, img: f.id, limit_s: 8 },
    secret: { answer: f.real ? 0 : 1, label: f.label },
  }));
}

/**
 * La paperera: throw a paper ball into a bin with a fan blowing sideways. World in metres: x to the right, y up,
 * z away from the player. The ball leaves the hand at (0, Y0, 0); every throw is the ideal shot for the bin
 * (paperThrow) scaled in depth by the swipe's power (paperDepth: wide sweet spot), aimed by the swipe's angle. Wind = sideways acceleration. Same levels for everyone (seed).
 */
export interface PaperP { seed: number }
export interface PaperLevel { D: number; wind: number } // bin distance (m), wind (+ = to the right)
export const PAPER = { g: 9.8, y0: 1.0, rim: 0.55, rOpen: 0.33, rBall: 0.07, kWind: 0.45, tNear: 0.95, tFar: 1.35, dNear: 2.5, dFar: 6.5, hSens: 0.78, angMax: (40 * Math.PI) / 180, catchK: 0.03 };
/** Swipe → raw power 0–1, mostly from the swipe's LENGTH (fingers control length far better than speed), a bit from its
 * average speed. Lengths in viewport heights, speeds in viewport heights per second, so it feels the same on every screen. */
export const PAPER_INPUT = { dead: 0.04, d0: 0.05, dSpan: 0.35, s0: 0.4, sSpan: 2.2, wDist: 0.65, win: 100, startFrac: 0.2 };
const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
export const paperRawPower = (up: number, speed: number) => {
  const { d0, dSpan, s0, sSpan, wDist } = PAPER_INPUT;
  return wDist * clamp01((up - d0) / dSpan) + (1 - wDist) * clamp01((speed - s0) / sSpan);
};
/** Raw power → depth factor (landing distance / bin distance): short if too soft, a wide plateau around 1 (the sweet spot:
 * any normal, decided swipe reaches the bin, near or far), long if overdone. Smoothstep inside each stretch. */
const DEPTH_KNOTS: [number, number][] = [[0, 0.72], [0.22, 0.94], [0.78, 1.06], [1, 1.2]];
export function paperDepth(raw: number): number {
  const x = clamp01(raw);
  for (let k = 1; k < DEPTH_KNOTS.length; k++) {
    const [x0, y0] = DEPTH_KNOTS[k - 1], [x1, y1] = DEPTH_KNOTS[k];
    if (x <= x1) { const u = (x - x0) / (x1 - x0), sm = u * u * (3 - 2 * u); return y0 + (y1 - y0) * sm; }
  }
  return DEPTH_KNOTS[DEPTH_KNOTS.length - 1][1];
}
export type SwipePt = { x: number; y: number; t: number };
/** Reads a swipe (points in CSS px, vh = viewport height in px). null = cancelled (too short, or downwards). */
export function readSwipe(tr: SwipePt[], vh: number): { raw: number; up: number; speed: number; ang: number } | null {
  if (tr.length < 2) return null;
  const { dead, win, startFrac } = PAPER_INPUT;
  let e = 0; tr.forEach((p, i) => { if (p.y < tr[e].y) e = i; }); // highest point = end of the upward movement
  let s = 0; while (s < e && tr[s + 1].y >= tr[0].y - 6) s++; // finger resting before it starts moving
  const upPx = tr[s].y - tr[e].y, up = upPx / vh;
  if (up < dead || tr[tr.length - 1].y > tr[s].y) return null;
  const speed = up / (Math.max(40, tr[e].t - tr[s].t) / 1000);
  // release point: mean of the last `win` ms of the upward stroke, without the last sample if the finger braked hard (lift-off jitter)
  let last = tr.slice(s, e + 1).filter((p) => tr[e].t - p.t <= win);
  if (last.length >= 3) {
    const sp = (a: SwipePt, b: SwipePt) => Math.hypot(b.x - a.x, b.y - a.y) / Math.max(1, b.t - a.t), n = last.length;
    if (sp(last[n - 2], last[n - 1]) < 0.4 * sp(last[n - 3], last[n - 2])) last = last.slice(0, -1);
  }
  const rel = { x: last.reduce((a, p) => a + p.x, 0) / last.length, y: last.reduce((a, p) => a + p.y, 0) / last.length };
  // aim: from the point at 20 % of the stroke to the smoothed release point
  let k = s; while (k < e && tr[s].y - tr[k].y < startFrac * upPx) k++;
  const from = tr[k === e ? s : k];
  const ang = Math.atan2(rel.x - from.x, Math.max(1, from.y - rel.y));
  return { raw: paperRawPower(up, speed), up, speed, ang };
}
const PAPER_BASE: PaperLevel[] = [
  { D: 2.5, wind: 0 }, { D: 3.5, wind: 0 }, { D: 4.5, wind: 0 }, { D: 3.5, wind: 1 }, { D: 4.5, wind: 1.5 },
  { D: 5.5, wind: 2 }, { D: 4.5, wind: 3 }, { D: 5.5, wind: 3.5 }, { D: 6.5, wind: 4 }, { D: 6.5, wind: 5 },
];
export const PAPER_THROWS = PAPER_BASE.length;
export function paperLevels(p: PaperP): PaperLevel[] {
  const r = rng(p.seed);
  // wind: the level's base ± up to 0.8, to one decimal (e.g. 2.7, 3.4…), random side
  return PAPER_BASE.map((l) => ({
    D: Math.round((l.D + (r() - 0.5) * 0.6) * 10) / 10,
    wind: l.wind ? (r() < 0.5 ? -1 : 1) * Math.max(0.3, Math.round((l.wind + (r() - 0.5) * 1.6) * 10) / 10) : 0,
  }));
}
/** Flight time to the rim height: readable, a bit longer for far bins. */
export const paperFlight = (D: number) => { const { tNear, tFar, dNear, dFar } = PAPER; return tNear + (tFar - tNear) * clamp01((D - dNear) / (dFar - dNear)); };
export type PaperVerdict = 'in' | 'rim' | 'long' | 'short' | 'left' | 'right';
export interface PaperShot { inBin: boolean; verdict: PaperVerdict; x: number; z: number; miss: number; T: number; pos: (t: number) => { x: number; y: number; z: number } }
/** raw: 0–1 swipe power (readSwipe); ang: swipe angle from straight up (rad, + = right).
 * The ideal shot for this bin (lands in its centre after paperFlight(D), coming down) is scaled in depth by paperDepth(raw). */
export function paperThrow(l: PaperLevel, raw: number, ang: number): PaperShot {
  const { g, y0, rim, rOpen, rBall, kWind, hSens, angMax, catchK } = PAPER;
  const T = paperFlight(l.D), f = paperDepth(raw);
  const vz = (f * l.D) / T, vy = (rim - y0 + 0.5 * g * T * T) / T;
  const a = Math.max(-angMax, Math.min(angMax, ang * hSens)), vx = vz * Math.tan(a), ax = kWind * l.wind;
  const at = (t: number) => ({ x: vx * t + 0.5 * ax * t * t, y: y0 + vy * t - 0.5 * g * t * t, z: vz * t });
  const tRim = T;
  const p = at(tRim), d = Math.hypot(p.x, p.z - l.D);
  const inBin = d < rOpen - rBall + catchK * l.D; // a little more forgiving the further the bin
  const verdict: PaperVerdict = inBin ? 'in' : d < rOpen + rBall + catchK * l.D ? 'rim'
    : Math.abs(p.z - l.D) >= Math.abs(p.x) ? (p.z > l.D ? 'long' : 'short') : p.x > 0 ? 'right' : 'left';
  if (inBin) { // drops into the bin
    const T = tRim + 0.25;
    return { inBin, verdict, x: p.x, z: p.z, miss: 0, T, pos: (t) => (t <= tRim ? at(t) : { x: p.x + (0 - p.x) * 0.3 * (t - tRim) / 0.25, y: rim - (rim - 0.15) * Math.min(1, (t - tRim) / 0.25), z: p.z + (l.D - p.z) * 0.3 * (t - tRim) / 0.25 }) };
  }
  const tFloor = (vy + Math.sqrt(vy * vy + 2 * g * y0)) / g;
  return { inBin, verdict, x: p.x, z: p.z, miss: Math.round((p.z - l.D) * 10) / 10, T: tFloor, pos: (t) => at(Math.min(t, tFloor)) };
}
export const paperBaskets = (answer: unknown) =>
  Array.isArray(answer) ? answer.slice(0, PAPER_THROWS).filter((x) => !!x && typeof x === 'object' && (x as any).in === true).length : 0;
/** 2 attempts per throw: answer entries are {in, v, n} (n = attempts used, 1 or 2). Attempts = 2 per throw, minus 1 per first-attempt basket (missing throws count 2). Stored as the play's ms (same as tv_answer). */
export const PAPER_TRIES = 2;
export const paperAttempts = (answer: unknown) =>
  PAPER_THROWS * PAPER_TRIES - (Array.isArray(answer) ? answer.slice(0, PAPER_THROWS).filter((x) => !!x && typeof x === 'object' && (x as any).in === true && ((x as any).n ?? 1) === 1).length : 0);
/** Rounds whose time doesn't count for the board. */
export const isUntimed = (data: unknown) => ['paperera', 'milio', 'mida', 'noms'].includes((data as any)?.game);
/** The Seny test of a Superdiumenge that is a game and not questions: its score is not part of p2. */
export const isSenyGame = (data: unknown) => ['milio', 'signe'].includes((data as any)?.game);
export const isPaperData = (data: unknown) => !!data && typeof data === 'object' && (data as any).game === 'paperera';
