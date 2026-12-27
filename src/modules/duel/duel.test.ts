import { expect, it } from 'vitest';
import { act, newGame, type MState } from '../formatgets/milio';
import { ART, artLen } from '../formatgets/MidaArt';
import { midaLayout } from '../formatgets/midaLayout';
import { MIDA_QS, MIDA_TRAIN } from '../formatgets/mida';
import { seasons, type DayRow } from '../formatgets/logic';
import { DUEL_MIDA, DUEL_QS, DUEL_SUDDEN, duel, newP, newer, type P } from './duel';

const play = (right: number, end: 'left' | 'lost'): P['m'] => {
  let s: MState = newGame(DUEL_QS, 0, 0);
  for (let i = 0; i < right; i++) { s = act(s, 'answer', DUEL_QS[i].ok, 0); if (s.status === 'ok') s = act(s, 'next', null, 0); }
  if (s.status === 'q') s = end === 'left' ? act(s, 'walk', null, 0) : act(s, 'answer', (DUEL_QS[right].ok + 1) % 4, 0);
  const { qs: _, ...m } = s; return m;
};
const p = (id: string, x: Partial<P>): P => ({ ...newP(id, 1), ...x });
const exact = DUEL_MIDA.map((q) => q.target.cm), bad = exact.map((v) => v * 2);

it('15 questions, 4 different options, none about the app', () => {
  expect(DUEL_QS.length).toBe(15);
  for (const q of DUEL_QS) { expect(new Set(q.opts.map((o) => o.t)).size).toBe(4); expect(q.app).toBe(false); expect(q.opts[q.ok]).toBeTruthy(); }
  expect(new Set(DUEL_QS.map((q) => q.ok)).size).toBeGreaterThan(2);
});
it('new comparisons, all drawn at the right scale and with no members', () => {
  const old = new Set([...MIDA_QS, ...MIDA_TRAIN].map((q) => q.target.art));
  for (const q of [...DUEL_MIDA, ...DUEL_SUDDEN]) {
    expect(old.has(q.target.art)).toBe(false); expect(q.ref.who ?? q.target.who).toBeUndefined();
    const r = ART[q.ref.art], t = ART[q.target.art];
    const L = midaLayout(q, { w: r.w, h: r.h, len: artLen(r) }, { w: t.w, h: t.h, len: artLen(t) });
    expect((L.kReal * artLen(t)) / q.target.cm).toBeCloseTo((L.kRef * artLen(r)) / q.ref.cm, 8);
  }
});
it('stages, points and sudden death', () => {
  expect(duel()).toMatchObject({ stage: 1, on: false, over: false });
  expect(duel(p('a', { r: 1 }), p('b', { r: 1 }))).toMatchObject({ stage: 1, on: true });
  const a = p('a', { r: 1, m: play(7, 'left') }), b = p('b', { r: 1, m: play(7, 'lost') }); // 7 vs 5
  expect(duel(a, b)).toMatchObject({ stage: 2, on: false, pts: [1, 0] });
  expect(duel({ ...a, r: 2, mi: exact }, { ...b, r: 2, mi: bad })).toMatchObject({ over: true, win: 0, pts: [2, 0] });
  const x = { ...a, r: 2, mi: bad }, y = { ...b, r: 2, mi: exact };
  expect(duel(x, y)).toMatchObject({ stage: 3, on: false, over: false, pts: [1, 1] });
  expect(duel({ ...x, r: 3, sd: [18] }, { ...y, r: 3, sd: [25] })).toMatchObject({ over: true, win: 0 });
  expect(duel({ ...x, r: 3, sd: [18] }, { ...y, r: 3, sd: [18] })).toMatchObject({ over: false, stage: 4 });
});
it('newest state wins; a reset beats any version', () => {
  expect(newer(p('a', { n: 5 }), p('a', { n: 4 }))).toBe(false);
  expect(newer(p('a', { n: 5 }), p('a', { n: 0, g: 2 }))).toBe(true);
});
it('the duel wedge: a pick on a Superdiumenge they did not win counts from the duel day on', () => {
  const row = (member_id: string, score: number, p2: number) => ({ member_id, score, p2, ms: 0, answered: 13, t2: 0 });
  const nadal: DayRow = { day: '2026-12-25', kind: 'super', game: null, board: [row('a', 1010, 1000), row('b', 105, 100)], wild: { a: 'coneixement', b: 'sensorial' } };
  const duelDay: DayRow = { day: '2026-12-27', kind: 'sensorial', game: null, board: [] };
  expect(seasons([nadal]).cheeses.b).toBeUndefined();
  const s = seasons([nadal, duelDay]);
  expect(s.cheeses).toMatchObject({ a: { coneixement: 1, sensorial: 0 }, b: { coneixement: 0, sensorial: 1 } });
  expect(s.wins.b).toBeUndefined();
});
