// Seny i Rauxa stats page ("NBA" style): per-member numbers and the awards ("el que en sap més de…").
// Pure: built from tv_stats() rows (per member × category/game) and tv_history() boards (per day).
import { GAMES, KNOW_CATS, rankBoard, scoreSensorial, SENS_ROUNDS, winners, type DayRow, type SensParams, type TvCat, type TvGame, type TvKind } from './logic';
import type { TvDay, TvPlay, TvRoundRow, TvStatRow } from '../../core/types';

export interface CatStat { n: number; score: number; correct: number; msCorrect: number; best: number | null }
export interface MemberStats {
  member_id: string;
  seny: { days: number; wins: number; podiums: number; dailyAvg: number | null; hitPct: number | null; avgMsHit: number | null; cats: Record<string, CatStat> };
  rauxa: { days: number; wins: number; podiums: number; dailyAvg: number | null; bestDay: number | null; cats: Record<string, CatStat> };
}

const empty = (): CatStat => ({ n: 0, score: 0, correct: 0, msCorrect: 0, best: null });

export function buildStats(memberIds: string[], rows: TvStatRow[], days: DayRow[]): MemberStats[] {
  return memberIds.map((id) => {
    const mine = rows.filter((r) => r.member_id === id);
    const cats = (kind: TvKind) => {
      const o: Record<string, CatStat> = {};
      for (const r of mine.filter((x) => x.kind === kind)) {
        const c = (o[r.cat] ??= empty());
        c.n += r.n; c.score += r.score; c.correct += r.correct; c.msCorrect += r.ms_correct;
        if (r.best !== null && (c.best === null || r.best > c.best)) c.best = r.best;
      }
      return o;
    };
    const per = (kind: TvKind) => {
      const ds = days.filter((d) => d.kind === kind && d.board.some((b) => b.member_id === id));
      const scores = ds.map((d) => d.board.find((b) => b.member_id === id)!.score);
      let wins = 0, podiums = 0;
      for (const d of ds) {
        if (winners(d.kind, d.board, d.day).includes(id)) wins++;
        if (rankBoard(d.kind, d.board, d.day).findIndex((b) => b.member_id === id) < 3) podiums++;
      }
      return { days: ds.length, wins, podiums, dailyAvg: scores.length ? scores.reduce((a, b) => a + b, 0) / scores.length : null, best: scores.length ? Math.max(...scores) : null };
    };
    const sc = cats('coneixement'), rc = cats('sensorial');
    const s = per('coneixement'), r = per('sensorial');
    const tot = Object.values(sc).reduce((a, c) => ({ n: a.n + c.n, correct: a.correct + c.correct, ms: a.ms + c.msCorrect }), { n: 0, correct: 0, ms: 0 });
    return {
      member_id: id,
      seny: { days: s.days, wins: s.wins, podiums: s.podiums, dailyAvg: s.dailyAvg, hitPct: tot.n ? (100 * tot.correct) / tot.n : null, avgMsHit: tot.correct ? tot.ms / tot.correct : null, cats: sc },
      rauxa: { days: r.days, wins: r.wins, podiums: r.podiums, dailyAvg: r.dailyAvg, bestDay: r.best, cats: rc },
    };
  });
}

/** % hits (Seny) or average /100 (Rauxa) for one category. null if never played. */
export function catValue(m: MemberStats, kind: TvKind, cat: string): number | null {
  const c = (kind === 'coneixement' ? m.seny.cats : m.rauxa.cats)[cat];
  if (!c || !c.n) return null;
  return kind === 'coneixement' ? (100 * c.correct) / c.n : c.score / c.n;
}

export interface Award { id: string; kind: TvKind; title: string; emoji: string; what: string; winner: string | null; value: string }
export const MIN_SAMPLE = 3; // rounds in that category to qualify (falls back to anyone if nobody has that many)

const fmt1 = (v: number) => (Math.round(v * 10) / 10).toString().replace('.', ',');
interface AwardDef { id: string; kind: TvKind; title: string; emoji: string; what: string; get: (m: MemberStats) => number | null; n: (m: MemberStats) => number; lowWins?: boolean; show: (v: number) => string; /** tie-break: lower wins (Seny: mean ms per hit) */ tie?: (m: MemberStats) => number | null }

const catDef = (kind: TvKind, cat: string, title: string, emoji: string, what: string): AwardDef => ({
  id: kind + ':' + cat, kind, title, emoji, what,
  get: (m) => catValue(m, kind, cat),
  n: (m) => (kind === 'coneixement' ? m.seny.cats : m.rauxa.cats)[cat]?.n ?? 0,
  show: (v) => (kind === 'coneixement' ? `${Math.round(v)}% d'encerts` : `${fmt1(v)}/100 de mitjana`),
  tie: kind === 'coneixement' ? (m) => { const c = m.seny.cats[cat]; return c?.correct ? c.msCorrect / c.correct : null; } : undefined,
});

export const AWARDS: AwardDef[] = [
  { id: 'seny:mvp', kind: 'coneixement', title: 'El Cervell', emoji: '🧠', what: 'millor mitjana diària de Seny', get: (m) => m.seny.dailyAvg, n: (m) => m.seny.days, tie: (m) => m.seny.avgMsHit, show: (v) => `${fmt1(v)} encerts per dia` },
  catDef('coneixement', 'lexic', 'El Pompeu Fabra', '✍️', 'el que en sap més de lèxic'),
  catDef('coneixement', 'ciencia', 'El Nobel', '🧪', 'el que en sap més de ciències'),
  catDef('coneixement', 'actualitat', 'El Telenotícies', '📰', "el que està més al dia de l'actualitat"),
  catDef('coneixement', 'general', "L'Enciclopèdia", '📚', 'el que en sap més de cultura general'),
  catDef('coneixement', 'esports', 'El Cruyff', '⚽', "el que en sap més d'esports"),
  catDef('coneixement', 'cultura', 'El Crític', '🎬', 'el que en sap més de música, cinema i literatura'),
  catDef('coneixement', 'mates', 'La Calculadora', '🧮', 'el rei de les mates (prova retirada, premi per sempre)'),
  catDef('coneixement', 'geo', 'El Geògraf', '🌍', 'el que en sap més de geografia (prova retirada, premi per sempre)'),
  { id: 'seny:speed', kind: 'coneixement', title: 'El Llamp', emoji: '⚡', what: 'el més ràpid encertant', get: (m) => m.seny.avgMsHit, n: (m) => Object.values(m.seny.cats).reduce((a, c) => a + c.correct, 0), lowWins: true, show: (v) => `${fmt1(v / 1000)} s per encert` },
  { id: 'rauxa:mvp', kind: 'sensorial', title: 'La Bèstia', emoji: '🔥', what: 'millor mitjana diària de Rauxa', get: (m) => m.rauxa.dailyAvg, n: (m) => m.rauxa.days, show: (v) => `${Math.round(v)}/${SENS_ROUNDS * 100} per dia` },
  catDef('sensorial', 'ovelles', 'El Comptapolles', '🍆', 'el que compta millor polles'),
  catDef('sensorial', 'tempo', 'El Metrònom', '🥁', 'el que té més ritme'),
  catDef('sensorial', 'angle', "L'Escaire", '📐', 'el millor geòmetre'),
  catDef('sensorial', 'split', 'El Fuster', '📏', 'el que talla millor les fraccions'),
  catDef('sensorial', 'track', 'El Triplista', '🏀', 'el que calcula millor on cau la pilota'),
  { ...catDef('sensorial', 'esquiva', 'Neo', '☄️', 'el que esquiva millor'), },
  { id: 'rauxa:esqrec', kind: 'sensorial', title: 'Rècord d\'Esquiva', emoji: '⏱️', what: 'més temps aguantat en una partida', get: (m) => m.rauxa.cats.esquiva?.best ?? null, n: (m) => m.rauxa.cats.esquiva?.n ?? 0, show: (v) => `${fmt1(v)} s` },
];

export function awards(stats: MemberStats[]): Award[] {
  return AWARDS.map((a) => {
    const cand = stats.map((m) => ({ m, v: a.get(m), n: a.n(m) })).filter((x) => x.v !== null && x.n > 0) as { m: MemberStats; v: number; n: number }[];
    const pool = cand.some((x) => x.n >= MIN_SAMPLE) ? cand.filter((x) => x.n >= MIN_SAMPLE) : cand;
    const t = (m: MemberStats) => a.tie?.(m) ?? Infinity;
    pool.sort((x, y) => (a.lowWins ? x.v - y.v : y.v - x.v) || (a.tie ? t(x.m) - t(y.m) : 0) || y.n - x.n);
    const w = pool[0];
    const tie = w && a.tie ? a.tie(w.m) : null;
    return { id: a.id, kind: a.kind, title: a.title, emoji: a.emoji, what: a.what, winner: w?.m.member_id ?? null,
      value: w ? a.show(w.v) + (tie !== null ? ` · ${fmt1(tie / 1000)} s per encert` : '') : '—' };
  });
}

/** Matemàtiques became Ciències on SCI_FROM: a new category that starts from zero; the maths results stay, closed, at the end. The same with Geografia → Actualitat on ACT_FROM. */
export const SENY_COLS: TvCat[] = [...KNOW_CATS, 'geo', 'mates'];
export const RAUXA_COLS: TvGame[] = GAMES;

// ───────────── detailed stats of one prova (a Seny category or a Rauxa game) ─────────────
export interface ProvaStat {
  member_id: string;
  n: number;            // rounds played
  avg: number;          // Seny: % hits · Rauxa: mean /100
  best: number;         // best /100 (Rauxa)
  correct: number;      // Seny: hits
  avgMs: number | null; // Seny: mean time of a hit
  bestMs: number | null;// Seny: fastest hit
  streak: number;       // Seny: longest run of hits in a row
  blank: number;        // Seny: «No ho sé» / out of time
  nailed: number;       // Rauxa: rounds ≥ 90
  err: number | null;   // Rauxa: mean error in the game's own unit (esquiva: mean seconds)
  bestErr: number | null; // Rauxa: smallest error (esquiva: longest seconds)
  sd: number | null;    // Rauxa: spread of the /100 (lower = more regular)
}

/** Error of one Rauxa round in the game's own unit (polles, ms, °, % points, px; esquiva: seconds survived). */
export function naturalErr(game: TvGame, params: SensParams, answer: unknown): number | null {
  const r = scoreSensorial(game, params, answer);
  if (!Number.isFinite(r.err)) return null;
  if (game === 'ovelles') return Math.round(r.err * (params as { n: number }).n);
  if (game === 'split') return r.err * 100;
  return r.err;
}

export function buildProva(rows: TvRoundRow[], kind: TvKind, cat: string): ProvaStat[] {
  const by = new Map<string, TvRoundRow[]>();
  for (const r of rows) if (r.kind === kind && r.cat === cat) (by.get(r.member_id) ?? by.set(r.member_id, []).get(r.member_id)!).push(r);
  return [...by.entries()].map(([member_id, rs]) => {
    rs.sort((a, b) => a.day.localeCompare(b.day));
    const n = rs.length, scores = rs.map((r) => r.score);
    const mean = scores.reduce((a, v) => a + v, 0) / n;
    const s: ProvaStat = { member_id, n, avg: mean, best: Math.max(...scores), correct: 0, avgMs: null, bestMs: null, streak: 0, blank: 0, nailed: 0, err: null, bestErr: null, sd: null };
    if (kind === 'coneixement') {
      const hits = rs.filter((r) => r.correct), ms = hits.map((r) => r.ms).filter((v): v is number => v !== null);
      s.correct = hits.length; s.avg = (100 * hits.length) / n;
      s.avgMs = ms.length ? ms.reduce((a, v) => a + v, 0) / ms.length : null;
      s.bestMs = ms.length ? Math.min(...ms) : null;
      let run = 0; for (const r of rs) { run = r.correct ? run + 1 : 0; s.streak = Math.max(s.streak, run); }
      s.blank = rs.filter((r) => r.answer === null || r.answer === undefined).length;
    } else {
      s.nailed = scores.filter((v) => v >= 90).length;
      s.sd = n > 1 ? Math.sqrt(scores.reduce((a, v) => a + (v - mean) ** 2, 0) / (n - 1)) : null;
      const errs = rs.map((r) => { const d = r.data as { game: TvGame; params: SensParams }; return naturalErr(d.game, d.params, r.answer); }).filter((v): v is number => v !== null);
      if (errs.length) {
        s.err = errs.reduce((a, v) => a + v, 0) / errs.length;
        s.bestErr = cat === 'esquiva' ? Math.max(...errs) : Math.min(...errs);
      }
    }
    return s;
  });
}

/** One round's answers, best first: Rauxa by /100; Seny hits first and then the fastest. Not answered goes last. */
export function roundOrder(ids: string[], play: (m: string) => TvPlay | undefined, kind: TvKind): string[] {
  const key = (m: string): [number, number] => {
    const p = play(m);
    if (!p?.answered) return [-2, 0];
    if (kind === 'sensorial') return [p.score ?? 0, 0];
    return [p.correct ? 1 : p.answer === null ? -1 : 0, -(p.ms ?? Infinity)];
  };
  return [...ids].sort((a, b) => { const x = key(a), y = key(b); return y[0] - x[0] || y[1] - x[1]; });
}

/**
 * Entrena attempts per day = your position in the last closed Rauxa day (1st → 1, 2nd → 2, …; ties share the
 * better position). Didn't play it (or no Rauxa yet) → TRAIN_DEFAULT.
 */
export const TRAIN_DEFAULT = 3;
export function trainLimit(days: TvDay[], meId: string | null, today: string): { max: number; pos: number | null } {
  const last = days.filter((d) => d.kind === 'sensorial' && d.day < today && d.board.length).sort((a, b) => b.day.localeCompare(a.day))[0];
  const mine = last?.board.find((r) => r.member_id === meId);
  if (!last || !mine) return { max: TRAIN_DEFAULT, pos: null };
  const pos = 1 + last.board.filter((r) => r.score > mine.score).length;
  return { max: pos, pos };
}
