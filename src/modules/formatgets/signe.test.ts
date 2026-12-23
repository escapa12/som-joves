import { describe, expect, it } from 'vitest';
import { genSums, N_SUMS, OFFICIAL_SEED, OPS, readSign, signs, type Pt, type Stroke } from './signe';

const line = (x1: number, y1: number, x2: number, y2: number, n = 20, j = 0): Stroke => Array.from({ length: n }, (_, i) => { const t = i / (n - 1); return { x: x1 + (x2 - x1) * t + (j ? Math.sin(i * 2.1) * j : 0), y: y1 + (y2 - y1) * t + (j ? Math.cos(i * 1.7) * j : 0) }; });
const path = (...p: [number, number][]): Stroke => p.slice(1).flatMap(([x, y], i) => line(p[i][0], p[i][1], x, y, 12));
const dot = (x: number, y: number): Stroke => [{ x, y }, { x: x + 1, y: y + 2 }];
const rot = (s: Stroke[], deg: number): Stroke[] => { const a = (deg * Math.PI) / 180, f = (p: Pt) => ({ x: 150 + (p.x - 150) * Math.cos(a) - (p.y - 120) * Math.sin(a), y: 120 + (p.x - 150) * Math.sin(a) + (p.y - 120) * Math.cos(a) }); return s.map((q) => q.map(f)); };
const H = line(90, 120, 210, 122), V = line(150, 60, 150, 180), D1 = line(100, 70, 200, 170), D2 = line(200, 70, 100, 170);

describe('El signe perdut', () => {
  it('20 operacions fàcils, cada una amb un sol signe possible, sense repetir', () => {
    for (let k = 0; k < 400; k++) {
      const s = genSums('t' + k);
      expect(s.length).toBe(N_SUMS);
      expect(new Set(s.map((x) => `${x.a} ${x.b} ${x.r}`)).size).toBe(N_SUMS);
      for (const x of s) { expect(signs(x.a, x.b, x.r)).toEqual([x.op]); expect(x.a).toBeLessThan(100); expect(x.b).toBeLessThan(10); expect(Number.isInteger(x.r) && x.r >= 0).toBe(true); }
      for (const o of OPS) expect(s.filter((x) => x.op === o).length).toBeGreaterThanOrEqual(4);
    }
    expect(genSums('a')).toEqual(genSums('a'));
    expect(genSums(OFFICIAL_SEED).map((x) => x.op).join('')).toHaveLength(N_SUMS);
  });
  it('llegeix els quatre signes, també torts, tremolosos, petits o en un altre ordre', () => {
    for (const d of [-15, -8, 0, 8, 15]) {
      expect(readSign(rot([H, V], d))).toMatchObject({ op: '+', wait: 0 });
      expect(readSign(rot([V, H], d))).toMatchObject({ op: '+', wait: 0 });
      expect(readSign(rot([D1, D2], d))).toMatchObject({ op: '×', wait: 0 });
      expect(readSign(rot([H], d)).op).toBe('−');
      expect(readSign(rot([H, dot(150, 80), dot(150, 160)], d))).toMatchObject({ op: '÷', wait: 0 });
      expect(readSign(rot([dot(150, 80), H, dot(150, 160)], d))).toMatchObject({ op: '÷', wait: 0 });
    }
    expect(readSign([line(90, 120, 210, 122, 30, 4), line(150, 60, 150, 180, 30, 4)]).op).toBe('+');
    expect(readSign([line(130, 100, 170, 140), line(170, 100, 130, 140)]).op).toBe('×');
    expect(readSign([line(130, 120, 170, 121), line(150, 102, 150, 140)]).op).toBe('+');
    expect(readSign([dot(150, 90), dot(150, 150)]).op).toBe('÷'); // «:»
    expect(readSign([line(110, 95, 190, 145), line(190, 95, 110, 145)]).op).toBe('×'); // aixafada
  });
  it('la divisió també val amb «/» i amb «:»', () => {
    for (const s of [D2, [...D2].reverse(), line(175, 60, 125, 180), line(170, 100, 130, 140)]) { const r = readSign([s]); expect(r.op).toBe('÷'); expect(r.wait).toBeGreaterThan(300); }
    expect(readSign([D2, D1])).toMatchObject({ op: '×', wait: 0 }); // començant per la barra segueix sent ×
    expect(readSign([D1]).op).toBeNull(); // «\\» no és res
    expect(readSign([[{ x: 150, y: 90 }], [{ x: 150, y: 150 }]]).op).toBe('÷');
    expect(readSign([path([145, 88], [152, 86], [154, 93], [147, 95], [145, 89]), path([146, 148], [152, 147], [153, 154], [146, 154], [146, 149])]).op).toBe('÷'); // rodonetes
  });
  it('sense aixecar el dit', () => {
    expect(readSign([path([150, 60], [150, 180], [90, 120], [210, 120])]).op).toBe('+');
    expect(readSign([path([90, 120], [210, 120], [150, 60], [150, 180])]).op).toBe('+');
    expect(readSign([path([100, 70], [200, 170], [200, 70], [100, 170])]).op).toBe('×');
    expect(readSign([path([200, 70], [100, 170], [100, 70], [200, 170])]).op).toBe('×');
  });
  it('mig signe espera, un gargot s\'esborra, i dos menys seguits són de dues operacions', () => {
    expect(readSign([H]).wait).toBeGreaterThan(300);
    expect(readSign([V])).toMatchObject({ op: null }); expect(readSign([D1]).op).toBeNull(); expect(readSign([dot(1, 1)]).op).toBeNull();
    expect(readSign([H, dot(150, 80)]).wait).toBeGreaterThan(300);
    expect(readSign([H, line(90, 150, 210, 150)])).toEqual({ op: '−', wait: 0, split: true });
    expect(readSign([H, V, D1]).op).toBeNull();
  });
});
