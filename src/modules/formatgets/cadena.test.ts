import { expect, it } from 'vitest';
import { CHAIN_N, MAX_PEOPLE, SPACE, THINGS, chain, chainQs, playedNadal } from './cadena';
import { MIDA_QS } from './mida';
import { ART, artLen } from './MidaArt';
import { MH, MW, midaLayout } from './midaLayout';

const seeded = (a: number) => () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const flat = (art: string) => { const a = ART[art]; return a.m[1] === a.m[3] && a.w > a.h * 1.5; };
const box = (art: string) => ({ w: ART[art].w, h: ART[art].h, len: artLen(ART[art]) });

it('things: drawn, unique and with the same sizes as the real game', () => {
  const all = [...THINGS, ...SPACE];
  expect(new Set(all.map((t) => t.id)).size).toBe(all.length);
  for (const t of all) expect(ART[t.art], t.id).toBeTruthy();
  for (const q of MIDA_QS) for (const t of [q.ref, q.target]) expect(all.find((x) => x.art === t.art && x.who === t.who)?.cm, t.name).toBe(t.cm);
});

it('2000 games: 11 different things, never too similar nor too far apart, and both fit on the screen', () => {
  const rnd = seeded(7), seen = new Set<string>(), games = new Set<string>(); let last: string[] = [], trips = 0;
  for (let n = 0; n < 2000; n++) {
    const c = chain(rnd, last); last = c.map((t) => t.id);
    expect(new Set(last).size).toBe(CHAIN_N + 1);
    expect(c.filter((t) => t.person).length).toBeLessThanOrEqual(MAX_PEOPLE);
    if (SPACE.some((s) => last.includes(s.id))) trips++;
    last.forEach((x) => seen.add(x)); games.add(last.join());
    for (const q of chainQs(c, flat)) {
      const r = Math.max(q.ref.cm, q.target.cm) / Math.min(q.ref.cm, q.target.cm);
      expect(r, q.id).toBeGreaterThanOrEqual(1.15); expect(r, q.id).toBeLessThanOrEqual(18);
      const R = box(q.ref.art), T = box(q.target.art), L = midaLayout(q, R, T);
      for (const k of [L.kStart, L.kReal, L.kReal * 4]) {
        const M = midaLayout(q, R, T, k);
        expect(T.w * k * M.z, q.id).toBeLessThanOrEqual(MW); expect(T.h * k * M.z, q.id).toBeLessThanOrEqual(MH);
      }
      const big = Math.max(R.h * L.kRef * L.z, T.h * L.kReal * L.z, R.w * L.kRef * L.z, T.w * L.kReal * L.z), small = Math.min(Math.max(R.h, R.w) * L.kRef, Math.max(T.h, T.w) * L.kReal) * L.z;
      expect(big, q.id + ' visible').toBeGreaterThan(60); expect(small, q.id + ' visible').toBeGreaterThan(4);
    }
  }
  expect(seen.size).toBe(THINGS.length + SPACE.length); expect(games.size).toBeGreaterThan(1900);
  expect(trips / 2000).toBeGreaterThan(0.2); expect(trips / 2000).toBeLessThan(0.3);
});

it('the lock: only whoever has answered the whole SuperNadal', () => {
  const rows = (id: string, n: number, answered = true) => Array.from({ length: n }, () => ({ member_id: id, answered }));
  const nadal = (finished: boolean) => playedNadal({ day: '2026-12-25', finished }, null, 'a', 13);
  expect([playedNadal({ day: '2026-12-24', finished: true }, null, 'a', 13), nadal(false), nadal(true)]).toEqual([false, false, true]);
  const after = (ps: ReturnType<typeof rows>) => playedNadal({ day: '2026-12-26', finished: true }, ps, 'a', 13);
  expect(after(rows('a', 13))).toBe(true);
  expect(after(rows('b', 13))).toBe(false); // somebody else played it
  expect(after([...rows('a', 4), ...rows('b', 13)])).toBe(false); // left half-way
  expect(after([...rows('a', 12), ...rows('a', 1, false)])).toBe(false);
  expect(after([])).toBe(false);
});
