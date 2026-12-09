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
