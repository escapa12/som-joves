// Seny i Rauxa stats page ("NBA" style): per-member numbers and the awards ("el que en sap més de…").
// Pure: built from tv_stats() rows (per member × category/game) and tv_history() boards (per day).
import { GAMES, KNOW_CATS, rankBoard, SENS_ROUNDS, winners, type DayRow, type TvGame, type TvKind } from './logic';
import type { TvStatRow } from '../../core/types';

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
        if (winners(d.kind, d.board).includes(id)) wins++;
        if (rankBoard(d.kind, d.board).findIndex((b) => b.member_id === id) < 3) podiums++;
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
interface AwardDef { id: string; kind: TvKind; title: string; emoji: string; what: string; get: (m: MemberStats) => number | null; n: (m: MemberStats) => number; lowWins?: boolean; show: (v: number) => string }

const catDef = (kind: TvKind, cat: string, title: string, emoji: string, what: string): AwardDef => ({
  id: kind + ':' + cat, kind, title, emoji, what,
  get: (m) => catValue(m, kind, cat),
  n: (m) => (kind === 'coneixement' ? m.seny.cats : m.rauxa.cats)[cat]?.n ?? 0,
  show: (v) => (kind === 'coneixement' ? `${Math.round(v)}% d'encerts` : `${fmt1(v)}/100 de mitjana`),
});

export const AWARDS: AwardDef[] = [
  { id: 'seny:mvp', kind: 'coneixement', title: 'El Cervell', emoji: '🧠', what: 'millor mitjana diària de Seny', get: (m) => m.seny.dailyAvg, n: (m) => m.seny.days, show: (v) => `${fmt1(v)}/4 per dia` },
  catDef('coneixement', 'lexic', 'El Pompeu Fabra', '✍️', 'el que en sap més de lèxic'),
  catDef('coneixement', 'mates', 'La Calculadora', '🧮', 'el que en sap més de mates'),
  catDef('coneixement', 'geo', 'El Geògraf', '🌍', 'el que en sap més de geografia'),
  catDef('coneixement', 'general', "L'Enciclopèdia", '📚', 'el que en sap més de cultura general'),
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
    pool.sort((x, y) => (a.lowWins ? x.v - y.v : y.v - x.v) || y.n - x.n);
    const w = pool[0];
    return { id: a.id, kind: a.kind, title: a.title, emoji: a.emoji, what: a.what, winner: w?.m.member_id ?? null, value: w ? a.show(w.v) : '—' };
  });
}

export const SENY_COLS = KNOW_CATS;
export const RAUXA_COLS: TvGame[] = GAMES;
