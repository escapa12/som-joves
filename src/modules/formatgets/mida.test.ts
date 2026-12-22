import schema from '../../../supabase/schema.sql?raw';
import { expect, it } from 'vitest';
import { MIDA_QS, MIDA_TRAIN, midaParams, fmtSize, scoreMida } from './mida';
import { ART, artLen } from './MidaArt';
import { midaLayout } from './midaLayout';

it('one comparison per member, every one solvable with no size limit', () => {
  expect(MIDA_QS.length).toBe(12);
  for (const q of [...MIDA_TRAIN, ...MIDA_QS]) {
    const r = ART[q.ref.art], t = ART[q.target.art];
    const L = midaLayout(q, { w: r.w, h: r.h, len: artLen(r) }, { w: t.w, h: t.h, len: artLen(t) });
    // both start drawn at the same size, whatever their real sizes are
    const ax = q.layout === 'stack' ? 'w' : 'h';
    expect(L.kStart * t[ax], q.id + ' start').toBeCloseTo(L.kRef * r[ax], 8);
    for (const f of [3, 50]) { // any size: the camera zooms out until it fits
      const big = midaLayout(q, { w: r.w, h: r.h, len: artLen(r) }, { w: t.w, h: t.h, len: artLen(t) }, L.kReal * f);
      expect(t.h * L.kReal * f * big.z, q.id + ' ×' + f).toBeLessThanOrEqual(400);
      expect(t.w * L.kReal * f * big.z, q.id + ' ×' + f).toBeLessThanOrEqual(360);
    }
    // both drawn at the same scale: px per cm
    expect((L.kReal * artLen(t)) / q.target.cm).toBeCloseTo((L.kRef * artLen(r)) / q.ref.cm, 8);
  }
});
it('scores by proportion', () => {
  const q = MIDA_QS.find((x) => x.id === 'aniol')!;
  expect(q.target.cm).toBe(35);
  expect(scoreMida(q, 35).score).toBe(100);
  expect(scoreMida(q, 38.5).score).toBe(89);
  expect(scoreMida(q, 70).score).toBeLessThan(2);
  expect(scoreMida(q, null).score).toBe(0);
});
it('formats sizes', () => {
  expect([3, 184, 1327, 33000, 3474e5].map(fmtSize)).toEqual(['3 cm', '1,84 m', '13,27 m', '330 m', '3.474 km']);
});
it('the server has the same comparisons (scripts/gen-mida-sql.ts)', () => {
  const sql = schema.split('-- >>> mida\n')[1].split('-- <<< mida')[0];
  const rows = [...sql.matchAll(/\((\d+), '([^']+)', ([\d.]+)::float8, ([\d.]+)::float8\)/g)].map((m) => [Number(m[1]), m[2], Number(m[3]), Number(m[4])]);
  expect(rows).toEqual(MIDA_QS.map((q, i) => { const p = midaParams(q); return [i + 1, p.id, p.cm, p.tol]; }));
});
