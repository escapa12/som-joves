// Demo only: data for the app questions of «Qui vol ser milionari?». The real ones are built in the database (tv_milio_build in schema.sql).
import type { Api } from '../../core/api';
import type { AppData } from '../../core/types';
import { avgTier, personStats } from '../tierdia/logic';
import type { AppFacts } from './milio';
import { buildStats } from './stats';

/** Everything the app questions need. In the demo, what has no history yet is filled with made-up numbers. */
export async function gather(api: Api, { members, eventTypes }: Pick<AppData, 'members' | 'eventTypes'>): Promise<AppFacts> {
  const act = members.filter((m) => m.active);
  const ids = act.map((m) => m.id);
  const [eqs, tds, rows, days, fs] = await Promise.all([api.eqHistory(1000), api.tdHistory(60), api.tvStats(), api.tvHistory(1000), api.fsRanking(null)]);
  const eq: Record<string, number> = {};
  for (const d of eqs) if (d.author_id) eq[d.author_id] = (eq[d.author_id] ?? 0) + 1;
  const tiers = await Promise.all(tds.map(async (d) => ({ category: d.category, rows: personStats(await api.tdResults(d.day)).map((p) => ({ id: p.id, avg: p.avg, tier: avgTier(p.avg) as string })) })));
  const first = eqs.find((d) => /primer formatge|estrenar.*(seny|rauxa)/i.test(d.question)) ?? null;
  const rule = eventTypes.map((t) => t.rule).find((r) => r.kind === 'meet_time');
  const f: AppFacts = { members: act.map((m) => ({ id: m.id, name: m.nickname })), eq, tiers, stats: buildStats(ids, rows, days), fs, first,
    bike: rule?.kind === 'meet_time' ? { points: rule.early, cutoff: rule.cutoff } : null };
  if (api.demo) {
    const at = (k: number) => ids[k % ids.length];
    if (!Object.keys(eq).length) ids.forEach((id, k) => { f.eq[id] = [9, 3, 6, 1, 4, 0, 14, 2, 5, 1, 7, 3][k % 12]; });
    if (!tiers.some((t) => t.rows.length >= 4)) f.tiers = [{ category: 'Qui sobreviuria més dies en una illa deserta', rows: ids.map((_, k) => ({ id: at(k + 4), avg: 4.7 - k * 0.38, tier: avgTier(4.7 - k * 0.38) as string })) }];
    if (!first) f.first = { question: 'Qui traurà el primer formatget?', options: act.slice(1, 5).map((m) => m.nickname), counts: [4, 1, 3, 2] };
    if (fs.filter((x) => x.votes > 0).length < 4) f.fs = ids.map((id, k) => ({ member_id: id, fdp_pct: [71, 44, 38, 62, 55, 29, 83, 47, 66, 35, 58, 51][k % 12], sub_pct: null, votes: 9 }));
  }
  return f;
}
