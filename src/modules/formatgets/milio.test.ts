import { expect, it } from 'vitest';
import { answer, buildMilio, extra, playOf, view, fallTo, leftMs, level, lifeline, newGame, next, N_Q, PUBLIC_JOKES, rng, samples, SAMPLES, walk, type AppFacts, type MState } from './milio';

const members = Array.from({ length: 12 }, (_, i) => ({ id: 'm' + i, name: 'N' + i }));
const cat = (n: number, score: number, best: number) => ({ n, score, correct: 0, msCorrect: 0, best });
const facts: AppFacts = {
  members, eq: { m3: 9, m1: 4, m2: 4 }, fs: members.map((m, i) => ({ member_id: m.id, fdp_pct: 10 + i, sub_pct: 90 - i, votes: 3 })), bike: { points: -3, cutoff: '09:00' }, first: { question: 'Qui traurà el primer formatget?', options: ['N1', 'N2', 'N3', 'N4'], counts: [3, 2, 0, 5] },
  tiers: [{ category: 'X', rows: members.map((m, i) => ({ id: m.id, avg: 4.8 - i * 0.4, tier: i ? 'A' : 'S' })) }],
  stats: members.map((m, i) => ({ member_id: m.id, seny: { days: 1, wins: i, podiums: 0, dailyAvg: 1, hitPct: 1, avgMsHit: 1, cats: {} }, rauxa: { days: 1, wins: 0, podiums: 0, dailyAvg: 1, bestDay: 1, cats: { tempo: cat(5, 100 + i * 10, 50), esquiva: cat(5, 100, i === 7 ? 30 : i) } } })),
};
const empty: AppFacts = { members, eq: {}, fs: [], first: null, bike: null, tiers: [], stats: [] };
const right = (qs: any[], id: string) => { const q = qs.find((x) => x.id === id); return q.opts[q.ok].m; };

it('always 15 questions, 4 different options, the last 5 of general knowledge', () => {
  for (const f of [facts, empty]) for (let s = 0; s < 50; s++) {
    const qs = buildMilio(f, 's' + s, SAMPLES);
    expect(qs.length).toBe(N_Q);
    expect(new Set(qs.map((q) => q.id)).size).toBe(N_Q);
    for (const q of qs) { expect(new Set(q.opts.map((o) => o.t)).size, q.id).toBe(4); expect(q.ok).toBeGreaterThanOrEqual(0); }
    qs.slice(10).forEach((q, i) => expect(SAMPLES.hard[i].map((h) => h.id)).toContain(q.id));
    expect(qs.filter((q) => q.app).length).toBe(f === facts ? 6 : 0);
  }
});
it('app answers come from the data', () => {
  const qs = buildMilio(facts, 'a', SAMPLES);
  expect(['tier', 'tempo', 'esquiva', 'fdp', 'primer'].map((id) => right(qs, id))).toEqual(['m0', 'm0', 'm7', 'm11', 'm3']);
  expect(buildMilio({ ...facts, first: { ...facts.first!, counts: [1, 1, 4, 4] } }, 'a', SAMPLES).some((q) => q.id === 'primer')).toBe(false);
  // a tie for first place never leaves two right answers
  const tie = buildMilio({ ...facts, bike: null, eq: { m3: 9, m1: 9, m2: 4 } }, 'a', SAMPLES).find((q) => q.id === 'enq')!;
  expect(tie.opts.filter((o) => o.m === 'm3' || o.m === 'm1').length).toBe(1);
});
const play = (n: number): MState => { let s = newGame(buildMilio(facts, 'p', SAMPLES), 0, 0); for (let k = 0; k < n; k++) { s = answer(s, s.qs[s.i].ok, 0); if (k < n - 1) s = next(s, 0); } return s; };
it('safe levels at 5 and 10; walking away keeps everything', () => {
  expect([0, 4, 5, 9, 10, 14].map(fallTo)).toEqual([0, 0, 5, 5, 10, 10]);
  for (const [n, fall] of [[4, 0], [5, 5], [9, 5], [10, 10], [14, 10]]) {
    const s = next(play(n), 0);
    expect(level(s)).toBe(n);
    expect(level(answer(s, (s.qs[s.i].ok + 1) % 4, 0))).toBe(fall);
    expect(level(answer(s, null, 0))).toBe(fall);
    expect(level(walk(s))).toBe(n);
    expect(level(walk(play(n)))).toBe(n);
  }
  expect(play(15).status).toBe('won'); expect(level(play(15))).toBe(15);
});
it('clock and lifelines', () => {
  const s = newGame(buildMilio(facts, 'c', SAMPLES), 0, 0), ok = s.qs[0].ok;
  expect(answer(s, ok, 31000).status).toBe('ok');
  expect(answer(s, ok, 32000).status).toBe('lost');
  const e = lifeline(s, 'expert', rng('x'));
  expect(leftMs(e, 9e12)).toBe(Infinity); expect(answer(e, ok, 9e12).status).toBe('ok');
  expect(leftMs(next(answer(e, ok, 5), 5), 5)).toBe(30000); // only for that question
  const h = lifeline(s, 'fifty', rng('x'));
  expect(h.hidden.length).toBe(2); expect(h.hidden).not.toContain(ok); expect(lifeline(h, 'fifty', rng('y'))).toBe(h);
  expect(leftMs(lifeline(s, 'public', rng('x')), 0)).toBe(42000);
  for (const j of PUBLIC_JOKES) expect(j.o.reduce((a, x) => a + x[1], 0)).toBe(100);
});
it('level check shows every sample once', () => {
  const l = samples('x');
  expect(l.length).toBe(21); expect(new Set(l.map((x) => x.q.id)).size).toBe(21);
  for (const { q } of l) expect(q.opts[q.ok].t).toBe([...SAMPLES.easy, ...SAMPLES.mid, ...SAMPLES.hard.flat()].find((x) => x.id === q.id)!.o[0].t);
});
it('after the game the questions left can be tried, without changing the result', () => {
  let s = walk(next(play(3), 0)); // walked away in front of question 4: not revealed
  expect(view(s, 0).ok).toBeUndefined();
  let r = extra(s, null); expect(r.x.i).toBe(3); expect(r.x.ok).toBeUndefined();
  r = extra(r.s, 1); expect(r.x.ok).toBe(s.qs[3].ok);
  for (s = r.s; !extra(s, null).x.done;) s = extra(s, 0).s;
  expect(s.extra.length).toBe(12); expect(level(s)).toBe(3); expect(playOf(s).picks.length).toBe(3);
  const l = next(play(6), 0); expect(extra(answer(l, null, 0), null).x.i).toBe(7);
});
