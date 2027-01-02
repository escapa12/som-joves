import { expect, it } from 'vitest';
import { NOMS_OF, NOMS_SEEDS, SIGNE_LOST, knowCats, nomsScore, rankBoard, rng, signeResult, superFor, winners } from './logic';
import { REAL, round } from './rondes';
import { genSums } from './signe';
import { ACTUALITAT, CULTURA, GENERAL } from './bank';

it('Actualitat replaces Geografia from 2027-01-04', () => {
  expect(knowCats('2027-01-02')[2]).toBe('geo'); expect(knowCats('2027-01-04')[2]).toBe('actualitat');
  for (const q of [...ACTUALITAT, ...GENERAL, ...CULTURA]) { expect(new Set([q.a, ...q.w]).size).toBe(4); expect(q.easy).toBeFalsy(); }
  expect(ACTUALITAT.filter((q) => !q.fins).length).toBeGreaterThan(30); // there is always something to ask
});
it('El signe perdut: time + 2 s per mistake', () => {
  const s = genSums('x'), given = s.map((x) => x.op as string), p = { sums: s };
  expect(signeResult(p, { ms: 30000, given })).toEqual({ hits: 20, errs: 0, total: 30000 });
  expect(signeResult(p, { ms: 30000, given: given.slice(0, 18) }).total).toBe(34000);
  expect(signeResult(p, null).total).toBe(SIGNE_LOST);
});
it('Els noms al ritme: same official round for everyone, 100 only if perfect', () => {
  REAL.forEach((l, i) => { const a = round(l, rng(NOMS_SEEDS[i])); expect(a.cells.length).toBe(NOMS_OF[i]); expect(round(l, rng(NOMS_SEEDS[i]))).toEqual(a); });
  expect(nomsScore(2, { good: 56, of: 56 })).toBe(100); expect(nomsScore(2, { good: 55, of: 56 })).toBe(98); expect(nomsScore(0, null)).toBe(0);
});
it('2027-01-03: places by time and by names, ties for the first place share the wedge', () => {
  const day = '2027-01-03', r = (member_id: string, ms: number, hits: number, p2: number) => ({ member_id, ms, score: hits + p2, p2, answered: 4 });
  expect(superFor(day)?.rounds).toBe(4);
  const b = [r('a', 30000, 20, 250), r('b', 32000, 18, 280), r('c', 600000, 0, 200)];
  expect(rankBoard('super', b, day).map((x) => [x.member_id, x.sp])).toEqual([['b', 3], ['a', 3], ['c', 6]]);
  expect(winners('super', b, day)).toEqual(['b', 'a']);
});
