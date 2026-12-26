import { expect, it } from 'vitest';
import { BPM, REAL, TEST, round } from './rondes';

const lies = (l: (typeof REAL)[0], n: number) => { const p = round(l); return n < 0 ? [] : p.rows.map((r) => r.filter((c) => c.text !== c.show).length); };
it('the test shares no word with the game', () => {
  const real = new Set(REAL.flatMap((l) => l.words.map((w) => w.say))), test = TEST.flatMap((l) => l.words.map((w) => w.say));
  expect(real.size).toBe(12); expect(new Set(test).size).toBe(12); expect(test.some((w) => real.has(w))).toBe(false);
});
it('every level: 4 + 4, then 2 by 2, faster every row, and nothing impossible to answer', () => {
  for (const l of [...REAL, ...TEST]) for (let n = 0; n < 200; n++) {
    const p = round(l), of = (r: number) => p.rows[r].map((c) => c.show);
    expect(new Set(of(0).slice(0, 4)).size).toBe(1); expect(new Set(of(0)).size).toBe(2);
    expect(new Set(of(1)).size).toBe(4); for (let i = 0; i < 8; i += 2) expect(of(1)[i]).toBe(of(1)[i + 1]);
    expect(p.bpm[0]).toBe(BPM); for (let i = 1; i < p.bpm.length; i++) expect(p.bpm[i]).toBeGreaterThan(p.bpm[i - 1]);
    for (const r of p.rows) expect(r.length).toBe(8);
    for (const c of p.cells) { expect(c.show).toBeLessThan(4); expect(c.text).toBeLessThan(4); if (c.bare) { expect(c.text).toBe(c.show); expect(c.hide).toBeFalsy(); } }
  }
});
it('the tricks of each level (Arnau, 2026-12-26)', () => {
  expect(lies(REAL[0], 0)).toEqual([0, 0, 0, 0, 0]); expect(round(REAL[0]).cells.some((c) => c.hide || c.bare)).toBe(false);
  expect(lies(REAL[1], 0)).toEqual([0, 0, 0, 2, 3, 4]); expect(round(REAL[1]).rows.map((r) => r.every((c) => c.hide))).toEqual([false, false, true, false, false, false]);
  expect(lies(REAL[2], 0)).toEqual([0, 0, 0, 0, 4, 5, 5]); expect(round(REAL[2]).rows.map((r) => r.filter((c) => c.bare).length)).toEqual([0, 0, 0, 8, 0, 0, 2]);
});
