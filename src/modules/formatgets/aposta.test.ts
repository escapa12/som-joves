import { describe, expect, it } from 'vitest';
import { delta, N_BET, ORDER, stakeOf, START, TRAIN, trainGame } from './aposta';

describe('Què t\'hi jugues?', () => {
  it('3 de futbol, 3 de bàsquet, 1 de ciclisme i 3 generals', () => {
    const n = (t: string) => ORDER.filter((x) => x === t).length;
    expect([N_BET, n('futbol'), n('basquet'), n('ciclisme'), n('general')]).toEqual([10, 3, 3, 1, 3]);
    expect(TRAIN.length).toBe(N_BET);
  });
  it('aposta entre el 10 i el 90 %', () => {
    expect([stakeOf(START, 0), stakeOf(START, 50), stakeOf(START, 100)]).toEqual([1000, 5000, 9000]);
  });
  it('guanya, perd o es rendeix', () => {
    expect([delta(10000, 4000, 'ok'), delta(10000, 4000, 'ko'), delta(10000, 4000, 'temps'), delta(10000, 4000, 'rendit')]).toEqual([4000, -4000, -4000, -2000]);
  });
  it('mai deixa ningú a zero', () => {
    let m = START; for (let i = 0; i < 50; i++) m += delta(m, stakeOf(m, 90), 'ko');
    expect(m).toBe(1);
  });
  it('quatre opcions diferents, la bona és la bona, i dues partides seguides no repeteixen', () => {
    const a = trainGame('x', 0), b = trainGame('x', 1), right = new Map(TRAIN.flat().map((t) => [t[0], t[1][0]]));
    for (const q of [...a, ...b]) { expect(new Set(q.opts).size).toBe(4); expect(q.opts[q.ok]).toBe(right.get(q.q)); }
    expect(a.some((q) => b.some((p) => p.q === q.q))).toBe(false);
    expect(TRAIN.flat().some((t) => /madrid/i.test(JSON.stringify(t)))).toBe(false);
  });
});
