import { expect, it } from 'vitest';
import { DUEL_QS } from '../duel/duel';
import { GAMES, merge, table, total, type R } from './data';

const r = (id: string, g: number, level: number, at: number, extra: number[] = []): R => ({ id, g, level, at, play: { right: level, status: 'left', picks: [], used: {}, extra } });
it('every game: 15 questions, 4 different options, none repeated', () => {
  const all = GAMES.flat();
  for (const g of GAMES) { expect(g.length).toBe(15); expect(new Set(g.map((q) => q.ok)).size).toBeGreaterThan(2); }
  for (const q of all) { expect(new Set(q.opts.map((o) => o.t)).size).toBe(4); expect(q.app).toBe(false); }
  expect(new Set([...all, ...DUEL_QS].map((q) => q.q)).size).toBe(all.length + DUEL_QS.length);
});
it('the first result stays, whatever the order they arrive in', () => {
  const a = merge({}, [r('x', 0, 5, 10), r('x', 0, 15, 20)])!, b = merge({}, [r('x', 0, 15, 20), r('x', 0, 5, 10)])!;
  expect(a).toEqual(b); expect(a['0:x'].level).toBe(5);
  expect(merge(a, [r('x', 0, 5, 10)])).toBeNull();
  expect(merge(a, [r('x', 0, 5, 10, [1])])!['0:x'].play.extra).toEqual([1]);
  expect(merge({}, [{ id: 'x', g: 99 } as R])).toBeNull();
});
it('ranking', () => {
  const s = merge({}, [r('x', 0, 5, 1), r('y', 0, 9, 2), r('x', 1, 10, 3)])!;
  expect(table(s, 0).map((v) => v.id)).toEqual(['y', 'x']);
  expect(total(s).map((v) => [v.id, v.sum])).toEqual([['x', 15], ['y', 9]]);
});
