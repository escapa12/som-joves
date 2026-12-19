import { describe, expect, it } from 'vitest';
import {
  checkKnow, dayKind, esquivaBalls, exactLabel, tempoStats, gauss, genChoice, genGeo, genMath, genSensorial, GAMES, norm, rng, scoreSensorial,
  seasons, sheepLayout, winners, type DayRow, type OvellesP, type TrackP, trackAt, TRACK_H,
} from './logic';
import lexic from './bank/lexic.json';
import general from './bank/general.json';
import esports from './bank/esports.json';
import cultura from './bank/cultura.json';
import paisos from './bank/paisos.json';

describe('scoring (Perceptle formula)', () => {
  it('matches the reference values', () => {
    expect(gauss(0, 8)).toBe(100);
    expect(gauss(4, 8)).toBe(88);
    expect(gauss(8, 8)).toBe(60);
    expect(gauss(16, 8)).toBe(13);
    expect(gauss(0.5, 8)).toBe(99); // any error → at most 99
  });
  it('tempo: only the 8 intervals (the 1st from the last reference beat)', () => {
    const I = 600, taps = (f: (k: number) => number) => Array.from({ length: 8 }, (_, k) => (k + 1) * I + f(k));
    const sc = (t: number[]) => scoreSensorial('tempo', { bpm: 100 }, t).score;
    expect(sc(taps(() => 0))).toBe(100);
    expect(sc(taps(() => 100))).toBe(94);                  // entered 100 ms late, then perfect rhythm: one bad interval
    expect(sc(taps((k) => (k === 3 ? 150 : 0)))).toBe(63); // one tap off the beat: two bad intervals
    expect(sc(taps((k) => 25 * (k + 1)))).toBe(82);        // a bit slow all along
    expect(sc(taps((k) => (k % 2 ? 60 : -60)))).toBeLessThan(5); // all over the place
    const s = tempoStats(100, taps((k) => 100 + 10 * k));
    expect(s.ivl).toEqual([700, 610, 610, 610, 610, 610, 610, 610]);
    expect(s.meanIvl).toBeCloseTo(621.25); expect(s.ivlErr).toBeCloseTo(21.25);
    expect(scoreSensorial('tempo', { bpm: 100 }, [1, 2]).score).toBe(0);
  });
  it('count, angle (circular), split, track', () => {
    expect(scoreSensorial('ovelles', { n: 60, seed: 1 }, 66).score).toBe(88);
    expect(scoreSensorial('angle', { target: 2 }, 358).score).toBe(88);
    expect(scoreSensorial('angle', { target: 450 }, 457).score).toBe(88);   // 7° off, tolerance 14
    expect(scoreSensorial('angle', { target: 450 }, 90).score).toBe(0);     // a full turn short
    expect(scoreSensorial('angle', { target: 90 }, 452).score).toBe(96);
    expect(scoreSensorial('angle', { target: 136 }, 135).score).toBe(99);   // 1° off: no longer 100
    expect(scoreSensorial('angle', { target: 136 }, 136.3).score).toBe(100); // shown as 136°: perfect
    expect(scoreSensorial('angle', { target: 500 }, 499).score).toBe(99);    // single-turn targets stay circular (2° off)
    expect(scoreSensorial('split', { label: '1/2', from: 'left', target: 0.5 }, 0.55).score).toBe(60);
    expect(scoreSensorial('track', { land: 500 } as TrackP, 440).score).toBe(60);
    expect(scoreSensorial('esquiva', { seed: 1 }, 5000).score).toBe(63);
    expect(scoreSensorial('esquiva', { seed: 1 }, 10000).score).toBe(86);
    expect(scoreSensorial('esquiva', { seed: 1 }, 999999).score).toBe(100);
  });
});

describe('exact results', () => {
  it('shows what the player actually did', () => {
    expect(exactLabel('ovelles', { n: 87, seed: 1 }, 80)).toBe('ha dit 80 (−7)');
    expect(exactLabel('angle', { target: 450 }, 457)).toBe('ha fet 457° (+7°)');
    expect(exactLabel('angle', { target: 5 }, 355)).toBe('ha fet 355° (−10°)');
    expect(exactLabel('split', { label: '1/4', from: 'right', target: 0.75 }, 0.7)).toBe('ha marcat 30,0% (+5,0)');
    expect(exactLabel('track', { land: 500 } as TrackP, 470)).toBe("30 a l'esquerra");
    expect(exactLabel('tempo', { bpm: 100 }, Array.from({ length: 8 }, (_, k) => (k + 1) * 600 + 60))).toBe('cada 608 ms (+8) · ±8 entre tocs');
    expect(exactLabel('esquiva', { seed: 1 }, 7400)).toBe('ha aguantat 7,4 s');
    expect(scoreSensorial('ovelles', { n: 87, seed: 1 }, 80).expected).toBe('Hi havia 87 polles · has dit 80');
  });
});

describe('day plan (same as tv_kind_for in SQL)', () => {
  it('alternates coneixement / sentits', () => {
    expect(dayKind('2026-12-09')).toBe('coneixement');
    expect(dayKind('2026-12-08')).toBe('sensorial');
    expect(dayKind('2026-12-10')).toBe('sensorial');
    expect(dayKind('2027-03-28')).not.toBe(dayKind('2027-03-29')); // across DST
  });
});

describe('generators', () => {
  it('sensorial params stay in range', () => {
    const r = rng(42);
    for (let i = 0; i < 300; i++) for (const g of GAMES) {
      const p: any = genSensorial(g, r);
      if (g === 'ovelles') expect(p.n).toBeGreaterThanOrEqual(15), expect(p.n).toBeLessThanOrEqual(120);
      if (g === 'angle') expect(p.target % 90 >= 4 && p.target % 90 <= 86 && p.target <= 1040).toBe(true);
      if (g === 'split') { expect(p.target > 0 && p.target < 1).toBe(true); expect(p.label).toMatch(/^\d+\/\d+$/); }
      if (g === 'track') {
        const t: TrackP = p;
        expect(trackAt(t, t.T).y).toBeCloseTo(0, 6);
        expect(trackAt(t, t.T).x).toBeCloseTo(t.land, 6);
        expect(t.land).toBeGreaterThan(100); expect(t.land).toBeLessThanOrEqual(800);
        for (let k = 0; k <= 20; k++) expect(trackAt(t, (t.T * k) / 20).x).toBeLessThanOrEqual(800);
        expect(t.hide).toBeLessThan(t.T);
        for (let k = 0; k <= 20; k++) expect(trackAt(t, (t.T * k) / 20).y).toBeLessThanOrEqual(TRACK_H);
      }
    }
  });
  it('esquiva: same schedule for a seed, faster and denser over time', () => {
    const a = esquivaBalls({ seed: 5 });
    expect(esquivaBalls({ seed: 5 })).toEqual(a);
    const sp = (b: { vx: number; vy: number }) => Math.hypot(b.vx, b.vy);
    const early = a.filter((b) => b.t < 2), late = a.filter((b) => b.t > 8 && b.t < 10);
    expect(late.length).toBeGreaterThan(early.length * 2);
    expect(Math.min(...late.map(sp))).toBeGreaterThan(Math.max(...early.map(sp)));
  });
  it('sheep layout has exactly n sheep', () => {
    for (const n of [40, 87, 120]) expect(sheepLayout({ n, seed: 7 } as OvellesP)).toHaveLength(n);
    // decoys: everything is laid out, and exactly n of the counted kind
    const mix = sheepLayout({ n: 30, seed: 9, theme: 'pits', others: { polles: 45, conys: 20 } });
    expect(mix).toHaveLength(95);
    expect(mix.filter((q) => q.t === 'pits')).toHaveLength(30);
    expect(sheepLayout({ n: 50, seed: 7 }).every((q) => q.t === 'polles')).toBe(true);
  });
  it('maths answers are integers', () => {
    const r = rng(3);
    for (let i = 0; i < 200; i++) {
      const { item, secret } = genMath(r);
      expect(Number.isInteger((secret as any).answer)).toBe(true);
      expect(checkKnow(item, secret, String((secret as any).answer)).correct).toBe(true);
    }
  });
  it('choice questions keep the right answer', () => {
    const r = rng(9);
    for (const b of [...lexic, ...general, ...esports, ...cultura]) {
      const { item, secret } = genChoice(r, 'lexic', b);
      expect(checkKnow(item, secret, (secret as any).answer)).toEqual({ correct: true, expected: b.a });
    }
  });
  it('geo accepts sloppy spelling', () => {
    const fr = paisos.find((p) => p.iso === 'FR')!;
    const g = genGeo(rng(1), fr, 0);
    expect(g.item.q).toBe('Quina és la capital de França?');
    expect(checkKnow(g.item, g.secret, ' paris ').correct).toBe(true);
    const us = paisos.find((p) => p.iso === 'US')!;
    const f = genGeo(rng(1), us, 1);
    for (const a of ['Estats Units', 'els estats units', 'EUA']) expect(checkKnow(f.item, f.secret, a).correct).toBe(true);
    expect(checkKnow(f.item, f.secret, 'Canadà').correct).toBe(false);
    expect(norm("L'Havana")).toBe('havana');
    expect(norm('Brussel·les')).toBe(norm('Brussel.les'));
  });
  it('bank data is sane', () => {
    for (const b of [...lexic, ...general, ...esports, ...cultura]) expect(new Set([b.a, ...b.w]).size).toBe(4);
    expect(new Set(paisos.map((p) => p.iso)).size).toBe(paisos.length);
  });
});

describe('winners & seasons', () => {
  const row = (member_id: string, score: number, ms = 0) => ({ member_id, score, ms, answered: 4 });
  it('coneixement: most correct, then fastest; sensorial: ties share', () => {
    expect(winners('coneixement', [row('a', 3, 9000), row('b', 3, 8000), row('c', 2, 1000)])).toEqual(['b']);
    expect(winners('sensorial', [row('a', 250), row('b', 250), row('c', 100)])).toEqual(['a', 'b']);
    expect(winners('coneixement', [row('a', 0, 100)])).toEqual([]);
    // guaranteed cheese from SURE_FROM: Rauxa >= 500, Seny all right
    expect(winners('sensorial', [row('a', 560), row('b', 510), row('c', 499)], '2026-12-15')).toEqual(['a', 'b']);
    expect(winners('sensorial', [row('a', 560), row('b', 510)], '2026-12-14')).toEqual(['a']);
    expect(winners('sensorial', [row('a', 480), row('b', 470)], '2026-12-17')).toEqual(['a']);
    expect(winners('coneixement', [row('a', 4, 9000), row('b', 4, 8000), row('c', 3, 1000)], '2026-12-16')).toEqual(['b', 'a']);
    expect(winners('coneixement', [row('a', 4, 9000), row('b', 4, 8000)], '2026-12-14')).toEqual(['b']);
    expect(winners('coneixement', [row('a', 3, 9000), row('b', 3, 8000)], '2026-12-16')).toEqual(['b']);
  });
  it('season ends when someone completes 6 + 6, then resets', () => {
    const days: DayRow[] = [];
    for (let i = 0; i < 12; i++) {
      const day = `2026-01-${String(i + 1).padStart(2, '0')}`;
      days.push({ day, kind: i % 2 ? 'sensorial' : 'coneixement', game: null, board: [row('a', 4), row('b', i === 0 ? 4 : 1, 99999)] });
    }
    days.push({ day: '2026-01-13', kind: 'coneixement', game: null, board: [row('b', 4)] });
    const s = seasons(days);
    expect(s.champions).toEqual([{ season: 1, day: '2026-01-12', members: ['a'] }]);
    expect(s.season).toBe(2);
    expect(s.cheeses).toEqual({ b: { coneixement: 1, sensorial: 0 } });
    expect(s.wins.a).toBe(12);
    expect(s.dayWinners['2026-01-01']).toEqual(['a']); // b was slower
  });
  it('cheeses cap at 6 per category', () => {
    const days: DayRow[] = Array.from({ length: 9 }, (_, i) => ({ day: `2026-02-0${i + 1}`, kind: 'coneixement', game: null, board: [row('a', 1)] }));
    expect(seasons(days).cheeses.a).toEqual({ coneixement: 6, sensorial: 0 });
  });
});

import { genOvelles, ovTotal, knowCats, dayRounds } from './logic';
describe('genOvelles / Seny 6', () => {
  const row = (member_id: string, score: number, ms = 0) => ({ member_id, score, ms, answered: 6 });
  it('40/40/20 kinds, different counts, total <= 120', () => {
    const r = rng(42), k = [0, 0, 0, 0];
    for (let i = 0; i < 5000; i++) {
      const p = genOvelles(r), n = 1 + Object.keys(p.others ?? {}).length;
      k[n]++;
      const c = [p.n, ...Object.values(p.others ?? {})];
      expect(new Set(c).size).toBe(c.length);
      expect(ovTotal(p)).toBeLessThanOrEqual(120);
      expect(Object.keys(p.others ?? {})).not.toContain(p.theme);
    }
    expect(k[1] / 5000).toBeCloseTo(0.4, 1); expect(k[2] / 5000).toBeCloseTo(0.4, 1); expect(k[3] / 5000).toBeCloseTo(0.2, 1);
  });
  it('Seny: 4 questions until 2026-12-16, 6 from 2026-12-17', () => {
    expect(knowCats('2026-12-15')).toHaveLength(4);
    expect(knowCats('2026-12-17')).toHaveLength(6);
    expect(winners('coneixement', [row('a', 4, 9000), row('b', 5, 9000), row('c', 6, 9999)], '2026-12-17')).toEqual(['c']);
    expect(winners('coneixement', [row('a', 4, 9000), row('b', 4, 8000)], '2026-12-15')).toEqual(['b', 'a']);
    expect(dayRounds('coneixement', '2026-12-19')).toBe(6);
  });
});

import { paperThrow, paperLevels, paperBaskets, genFlags, superFor, rankBoard, FLAG_ROUNDS } from './logic';
import banderes from './bank/banderes.json';
describe('Superdiumenge', () => {
  const row = (member_id: string, score: number, ms = 0) => ({ member_id, score, ms, answered: 11 });
  it('only listed Sundays are super', () => {
    expect(dayKind('2026-12-20')).toBe('super');
    expect(dayKind('2026-12-27')).not.toBe('super');
    expect(superFor('2026-12-20')?.seny).toBe('geo');
  });
  it('ranks by places (flags + paper bin), then hits, then time; no guaranteed cheese; wildcard goes where chosen', () => {
    const r2 = (m: string, flags: number, paper: number, ms: number) => ({ member_id: m, score: flags + paper, p2: paper, ms, answered: 11 });
    // a: flags 1st, paper 3rd → 4 · b: flags 2nd, paper 1st → 3 · c: flags 3rd, paper 2nd → 5
    const b = [r2('a', 9, 2, 40000), r2('b', 7, 8, 50000), r2('c', 5, 5, 30000)];
    const s = rankBoard('super', b);
    expect(s.map((r) => r.member_id)).toEqual(['b', 'a', 'c']);
    expect(s.map((r) => r.sp)).toEqual([3, 4, 5]);
    expect(winners('super', b, '2026-12-20')).toEqual(['b']);
    // same places → more hits wins; then less time
    expect(winners('super', [r2('a', 9, 3, 40000), r2('b', 8, 6, 50000)], '2026-12-20')).toEqual(['b']); // 1+2=3 vs 2+1=3, hits 12 vs 14
    expect(winners('super', [r2('a', 8, 3, 40000), r2('b', 8, 3, 50000)], '2026-12-20')).toEqual(['a']); // flags tie broken by time
    expect(rankBoard('super', [r2('a', 8, 3, 40000), r2('b', 8, 3, 50000)]).map((r) => [r.posA, r.posB])).toEqual([[1, 1], [2, 1]]);
    const days: DayRow[] = [
      { day: '2026-12-20', kind: 'super' as const, game: null, board: [row('a', 15, 1), row('b', 9, 1)], wild: { a: 'sensorial' } },
      { day: '2026-12-27', kind: 'super' as const, game: null, board: [row('b', 15, 1)], wild: {} },
    ];
    const st = seasons(days);
    expect(st.cheeses.a).toEqual({ coneixement: 0, sensorial: 1 });
    expect(st.cheeses.b).toEqual({ coneixement: 0, sensorial: 0 }); // not chosen yet
    expect(st.wins.b).toBe(1);
  });
  it('flags: 10 different, 4–6 fakes, answer = fake; warm-up never asked', () => {
    for (const w of banderes.warmup) expect(banderes.flags.some((b) => b.id === w.id)).toBe(false);
    const r = rng(3);
    for (let k = 0; k < 200; k++) {
      const f = genFlags(r, banderes.flags);
      expect(f).toHaveLength(FLAG_ROUNDS);
      expect(new Set(f.map((x) => (x.item as any).img)).size).toBe(FLAG_ROUNDS);
      const fakes = f.filter((x) => (x.secret as any).answer === 1).length;
      expect(fakes).toBeGreaterThanOrEqual(4); expect(fakes).toBeLessThanOrEqual(6);
      for (const x of f) expect(banderes.flags.find((b) => b.id === (x.item as any).img)!.easy).not.toBe(true);
      for (const x of f) expect((x.secret as any).answer).toBe(banderes.flags.find((b) => b.id === (x.item as any).img)!.real ? 0 : 1);
    }
  });
  it('paper bin: every level can be scored, too strong goes long', () => {
    for (const l of paperLevels({ seed: 11 })) {
      let hit = false;
      for (let a = -1; a <= 1 && !hit; a += 0.01) for (let len = 0; len <= 1 && !hit; len += 0.005) hit = paperThrow(l, len, a).inBin;
      expect(hit).toBe(true);
    }
    const l = { D: 4, wind: 0 };
    expect(paperThrow(l, 1, 0).verdict).toBe('long');
    expect(paperThrow(l, 0.05, 0).verdict).toBe('short');
    expect(paperBaskets([{ in: true }, { in: false }, { in: true }, 'x'])).toBe(2);
  });
});


import { paperAttempts as _pa, rankBoard as _rb } from './logic';
describe('paperera: 2 intents', () => {
  it('compta intents (2 per tir, -1 per cistella al primer)', () => {
    const a = Array.from({ length: 10 }, (_, k) => (k < 6 ? { in: true, n: 1 } : k < 8 ? { in: true, n: 2 } : { in: false, n: 2 }));
    expect(_pa(a)).toBe(14); expect(_pa(null)).toBe(20);
  });
  it('a la paperera desempata qui fa menys intents', () => {
    const b = _rb('super', [
      { member_id: 'a', score: 15, p2: 8, t2: 15, ms: 1000, answered: 11 },
      { member_id: 'b', score: 15, p2: 8, t2: 12, ms: 1000, answered: 11 },
    ]);
    expect(b[0].member_id).toBe('b'); expect(b[0].posB).toBe(1); expect(b[1].posB).toBe(2);
  });
});

import { paperThrow as _pt, paperLevels as _pl, paperSpeedFor as _sf, paperPower as _pp, swipeSpeed as _sw } from './logic';
describe('paperera: força per velocitat', () => {
  it('cada nivell té una finestra de velocitat assumible i s\'arriba sense anar al màxim', () => {
    for (let seed = 1; seed < 40; seed++) for (const l of _pl({ seed })) {
      let lo = 2, hi = -1;
      for (let p = 0; p <= 1; p += 0.002) for (let a = -1; a <= 1; a += 0.02) if (_pt(l, p, a).inBin) { lo = Math.min(lo, p); hi = Math.max(hi, p); break; }
      const rel = _sf(hi) / _sf(lo); // speed window, relative (±rel/2 around the middle)
      expect(rel).toBeGreaterThan(1.25); // ≥ ±12 % at every level (the linear scale gave ±7 % far away)
      expect(hi).toBeLessThan(0.92);
    }
  });
});

describe('paperera: escala logarítmica', () => {
  it('doblar la velocitat sempre suma la mateixa força', () => {
    expect(_pp(0.8) - _pp(0.4)).toBeCloseTo(_pp(4) - _pp(2), 6);
    expect(_pp(0.1)).toBe(0); expect(_pp(50)).toBe(1);
  });
  it('la velocitat és la mitjana del gest, sense la pausa inicial ni la final', () => {
    // rest 200 ms, then 300 px up in 150 ms, then a 100 ms pause before lifting: 300/1000 h in 0.15 s = 2 h/s
    const tr = [{ y: 800, t: 0 }, { y: 801, t: 200 }, ...[1, 2, 3, 4, 5, 6].map((k) => ({ y: 800 - 50 * k, t: 200 + 25 * k })), { y: 500, t: 450 }];
    expect(_sw(tr, 1000)).toBeCloseTo(2, 1);
  });
});
