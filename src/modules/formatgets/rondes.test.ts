import { expect, it } from 'vitest';
import { BPM, ROUNDS, WORDS, round } from './rondes';

it('three rounds: 4 + 4 and 2 by 2 first, always a bit faster, and the lies are lies', () => {
  for (let k = 0; k < 3; k++) for (let n = 0; n < 300; n++) {
    const p = round(k), of = (r: number) => p.rows[r].map((c) => c.show), last = p.rows.length - 1;
    expect(new Set(of(0)).size).toBe(2); expect(of(0).slice(0, 4).every((w) => w === of(0)[0])).toBe(true);
    expect(new Set(of(1)).size).toBe(4); for (let i = 0; i < 8; i += 2) expect(of(1)[i]).toBe(of(1)[i + 1]);
    expect(p.bpm[0]).toBe(BPM); for (let i = 1; i < p.bpm.length; i++) expect(p.bpm[i]).toBeGreaterThan(p.bpm[i - 1]);
    for (const r of p.rows) expect(r.length).toBe(8);
    for (const c of p.cells) { expect(c.show).toBeLessThan(ROUNDS[k].people); expect(c.text).toBeLessThan(ROUNDS[k].people); if (c.red) expect(c.text).not.toBe(c.show); }
    const lies = p.rows.map((r) => r.filter((c) => c.text !== c.show).length), hidden = p.rows.map((r) => r.every((c) => c.hide));
    if (k === 0) { expect(lies.every((x) => x === 0)).toBe(true); expect(hidden).toEqual([false, false, false, true, true]); }
    if (k === 1) { expect(lies).toEqual([0, 0, 0, 0, 3, 4, 5]); expect(hidden).toEqual([false, false, true, true, false, false, false]); }
    if (k === 2) { expect(lies).toEqual([0, 0, 0, 0, 4, 5, 6]); expect(new Set(of(last)).size).toBe(WORDS.length); }
    expect(p.at.length).toBe(p.beats + 1);
  }
});
