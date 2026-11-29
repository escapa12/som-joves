import { TIERS, type Tier } from '../../core/types';

export const TIER_SCORE: Record<Tier, number> = { S: 5, A: 4, B: 3, C: 2, D: 1, E: 0 };

export interface PersonStat { id: string; total: number; counts: Record<Tier, number>; pct: Record<Tier, number>; avg: number }

/** Rounded percentages that add up to exactly 100 (largest remainder). */
export function pct100(counts: Record<Tier, number>): Record<Tier, number> {
  const total = TIERS.reduce((a, t) => a + counts[t], 0);
  const out = Object.fromEntries(TIERS.map((t) => [t, 0])) as Record<Tier, number>;
  if (!total) return out;
  const raw = TIERS.map((t) => ({ t, v: (counts[t] * 100) / total }));
  for (const r of raw) out[r.t] = Math.floor(r.v);
  let left = 100 - TIERS.reduce((a, t) => a + out[t], 0);
  for (const r of [...raw].sort((a, b) => (b.v % 1) - (a.v % 1))) { if (left-- <= 0) break; out[r.t]++; }
  return out;
}

/** Per-person tier distribution, best average first. */
export function personStats(rows: { target_id: string; tier: Tier; n: number }[]): PersonStat[] {
  const by = new Map<string, Record<Tier, number>>();
  for (const r of rows) {
    const c = by.get(r.target_id) ?? (Object.fromEntries(TIERS.map((t) => [t, 0])) as Record<Tier, number>);
    c[r.tier] += r.n;
    by.set(r.target_id, c);
  }
  return [...by.entries()].map(([id, counts]) => {
    const total = TIERS.reduce((a, t) => a + counts[t], 0);
    const avg = total ? TIERS.reduce((a, t) => a + counts[t] * TIER_SCORE[t], 0) / total : 0;
    return { id, total, counts, pct: pct100(counts), avg };
  }).sort((a, b) => b.avg - a.avg || b.total - a.total);
}

/** "80% S · 10% A · 10% B" */
export const pctLabel = (s: PersonStat) => TIERS.filter((t) => s.counts[t]).map((t) => `${s.pct[t]}% ${t}`).join(' · ');

/** Average score → closest tier letter. */
export const avgTier = (avg: number): Tier => TIERS[Math.min(5, Math.max(0, 5 - Math.round(avg)))];
