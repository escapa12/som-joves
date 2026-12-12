import { describe, expect, it } from 'vitest';
import { awards, buildStats, catValue } from './stats';
import type { DayRow } from './logic';
import type { TvStatRow } from '../../core/types';

const row = (member_id: string, kind: 'coneixement' | 'sensorial', cat: string, n: number, score: number, correct = 0, ms_correct = 0, best: number | null = null): TvStatRow =>
  ({ member_id, kind, cat, n, score, correct, ms_correct, best });

describe('stats page', () => {
  const rows: TvStatRow[] = [
    row('a', 'coneixement', 'lexic', 4, 3, 3, 9000), row('a', 'coneixement', 'geo', 4, 1, 1, 4000),
    row('b', 'coneixement', 'lexic', 4, 2, 2, 4000), row('b', 'coneixement', 'geo', 4, 4, 4, 8000),
    row('c', 'coneixement', 'lexic', 1, 1, 1, 500), // too few rounds to qualify for lexic
    row('a', 'sensorial', 'tempo', 4, 320, 0, 0, 95), row('b', 'sensorial', 'tempo', 4, 280, 0, 0, 90),
    row('a', 'sensorial', 'esquiva', 4, 200, 0, 0, 6.2), row('b', 'sensorial', 'esquiva', 4, 260, 0, 0, 11.4),
  ];
  const b = (m: string, score: number, ms = 0) => ({ member_id: m, score, ms, answered: 4 });
  const days: DayRow[] = [
    { day: '2026-01-01', kind: 'coneixement', game: null, board: [b('a', 3, 9000), b('b', 3, 8000), b('c', 1)] },
    { day: '2026-01-03', kind: 'coneixement', game: null, board: [b('a', 1), b('b', 3)] },
    { day: '2026-01-02', kind: 'sensorial', game: null, board: [b('a', 500), b('b', 410)] },
  ];
  const st = buildStats(['a', 'b', 'c', 'd'], rows, days);
  const S = (id: string) => st.find((m) => m.member_id === id)!;

  it('per member numbers', () => {
    expect(S('a').seny.days).toBe(2);
    expect(S('a').seny.dailyAvg).toBe(2);
    expect(S('b').seny.wins).toBe(2);              // day 1 tie on hits, b faster; day 3 b
    expect(S('a').seny.hitPct).toBe(50);
    expect(S('b').seny.avgMsHit).toBe(2000);
    expect(catValue(S('a'), 'coneixement', 'lexic')).toBe(75);
    expect(catValue(S('a'), 'sensorial', 'tempo')).toBe(80);
    expect(S('a').rauxa.wins).toBe(1);
    expect(S('d').seny.days).toBe(0);
  });

  it('awards: best per category, min sample, lower is better for speed', () => {
    const aw = Object.fromEntries(awards(st).map((a) => [a.id, a]));
    expect(aw['coneixement:lexic'].winner).toBe('a');   // c has 100% but only 1 round
    expect(aw['coneixement:geo'].winner).toBe('b');
    expect(aw['seny:speed'].winner).toBe('b');
    expect(aw['sensorial:tempo'].winner).toBe('a');
    expect(aw['sensorial:tempo'].value).toBe('80/100 de mitjana');
    expect(aw['rauxa:esqrec'].winner).toBe('b');
    expect(aw['rauxa:esqrec'].value).toBe('11,4 s');
    expect(aw['coneixement:mates'].winner).toBeNull();
  });
});

import { buildProva, naturalErr, roundOrder } from './stats';
import type { TvPlay, TvRoundRow } from '../../core/types';

describe('per-prova stats', () => {
  const k = (m: string, day: string, correct: boolean, ms: number | null, answer: unknown = 'x'): TvRoundRow =>
    ({ member_id: m, day, kind: 'coneixement', cat: 'geo', data: {} as any, answer, score: correct ? 1 : 0, correct, ms });
  it('Seny: % hits, times, streak and blanks', () => {
    const rows = [k('a', '2026-01-01', true, 3000), k('a', '2026-01-03', true, 2000), k('a', '2026-01-05', false, 10000, null), k('a', '2026-01-07', true, 5000),
      { ...k('a', '2026-01-01', true, 1000), cat: 'lexic' }];
    const [a] = buildProva(rows, 'coneixement', 'geo');
    expect(a.n).toBe(4); expect(a.avg).toBe(75); expect(a.correct).toBe(3);
    expect(a.avgMs).toBeCloseTo(10000 / 3); expect(a.bestMs).toBe(2000); expect(a.streak).toBe(2); expect(a.blank).toBe(1);
  });
  it('Rauxa: mean, best, ≥90, natural error and spread', () => {
    const r = (m: string, n: number, said: number, score: number): TvRoundRow =>
      ({ member_id: m, day: '2026-01-0' + said % 9, kind: 'sensorial', cat: 'ovelles', data: { game: 'ovelles', params: { n, seed: 1 } } as any, answer: said, score, correct: null, ms: null });
    const [a] = buildProva([r('a', 50, 47, 92), r('a', 80, 80, 100), r('a', 60, 70, 40)], 'sensorial', 'ovelles');
    expect(a.avg).toBeCloseTo(232 / 3); expect(a.best).toBe(100); expect(a.nailed).toBe(2);
    expect(a.err).toBeCloseTo(13 / 3); expect(a.bestErr).toBe(0); expect(a.sd).toBeGreaterThan(30);
    expect(naturalErr('esquiva', { } as any, 7400)).toBeCloseTo(7.4);
    expect(naturalErr('tempo', { bpm: 100 } as any, [1, 2])).toBeNull();
  });
  it('round order: best first, not played last', () => {
    const p = (score: number | null, correct: boolean | null, ms: number | null, answered = true, answer: unknown = 1): TvPlay => ({ member_id: '', idx: 0, answered, score, ms, correct, answer });
    const seny: Record<string, TvPlay | undefined> = { a: p(0, false, 4000), b: p(1, true, 6000), c: p(1, true, 2500), d: undefined, e: p(0, false, 10000, true, null) };
    expect(roundOrder(['a', 'b', 'c', 'd', 'e'], (m) => seny[m], 'coneixement')).toEqual(['c', 'b', 'a', 'e', 'd']);
    const rx: Record<string, TvPlay | undefined> = { a: p(40, null, null), b: p(97, null, null), c: undefined };
    expect(roundOrder(['a', 'b', 'c'], (m) => rx[m], 'sensorial')).toEqual(['b', 'a', 'c']);
  });
});

describe('awards tie-break', () => {
  it('Seny: same % → the faster on average wins', () => {
    const r = (m: string, ms: number): TvStatRow => ({ member_id: m, kind: 'coneixement', cat: 'geo', n: 4, score: 3, correct: 3, ms_correct: ms, best: null });
    const st = buildStats(['a', 'b'], [r('a', 15000), r('b', 9000)], []);
    const geo = awards(st).find((x) => x.id === 'coneixement:geo')!;
    expect(geo.winner).toBe('b');
    expect(geo.value).toBe("75% d'encerts · 3 s per encert");
  });
});

import { trainLimit, TRAIN_DEFAULT } from './stats';
describe('Entrena attempts = position in the last Rauxa', () => {
  const b = (m: string, score: number) => ({ member_id: m, score, ms: 0, answered: 6 });
  const days = [
    { day: '2026-12-10', kind: 'sensorial' as const, game: null, board: [b('a', 400), b('b', 500)] },
    { day: '2026-12-11', kind: 'coneixement' as const, game: null, board: [b('a', 4)] },
    { day: '2026-12-12', kind: 'sensorial' as const, game: null, board: [b('a', 450), b('b', 520), b('c', 450), b('d', 300)] },
  ];
  it('1st → 1, ties share the better position, last → n', () => {
    expect(trainLimit(days, 'b', '2026-12-13')).toEqual({ max: 1, pos: 1 });
    expect(trainLimit(days, 'a', '2026-12-13')).toEqual({ max: 2, pos: 2 });
    expect(trainLimit(days, 'c', '2026-12-13')).toEqual({ max: 2, pos: 2 });
    expect(trainLimit(days, 'd', '2026-12-13')).toEqual({ max: 4, pos: 4 });
  });
  it('the Rauxa of today does not count yet; not played → default', () => {
    expect(trainLimit(days, 'a', '2026-12-12')).toEqual({ max: 2, pos: 2 }); // uses 2026-12-10
    expect(trainLimit(days, 'zz', '2026-12-13')).toEqual({ max: TRAIN_DEFAULT, pos: null });
    expect(trainLimit([], 'a', '2026-12-13')).toEqual({ max: TRAIN_DEFAULT, pos: null });
  });
});
