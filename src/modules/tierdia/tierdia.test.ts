import { describe, expect, it } from 'vitest';
import sql from '../../../supabase/schema.sql?raw';
import { TD_BANK } from './bank';
import { avgTier, pct100, pctLabel, personStats } from './logic';

describe('tier del dia bank', () => {
  it('30 unique categories, starting with the most guarro', () => {
    expect(TD_BANK.length).toBeGreaterThanOrEqual(30);
    expect(new Set(TD_BANK.map((b) => b.id)).size).toBe(TD_BANK.length);
    expect(TD_BANK[0]).toMatchObject({ id: 1 });
    expect(TD_BANK[0].category).toMatch(/guarro|marrà/);
    for (const b of TD_BANK) expect(b.category.length).toBeLessThanOrEqual(120);
  });
  it('matches the td_bank seed in schema.sql', () => {
    for (const b of TD_BANK) expect(sql).toContain(`(${b.id}, '${b.category.replace(/'/g, "''")}')`);
  });
});

describe('tier del dia stats', () => {
  it('80/10/10 example and ordering', () => {
    const rows = [
      { target_id: 'arnau', tier: 'S' as const, n: 8 }, { target_id: 'arnau', tier: 'A' as const, n: 1 }, { target_id: 'arnau', tier: 'B' as const, n: 1 },
      { target_id: 'pere', tier: 'E' as const, n: 10 },
    ];
    const s = personStats(rows);
    expect(s.map((x) => x.id)).toEqual(['arnau', 'pere']);
    expect(pctLabel(s[0])).toBe('80% S · 10% A · 10% B');
    expect(avgTier(s[0].avg)).toBe('S');
    expect(avgTier(s[1].avg)).toBe('E');
  });
  it('percentages always add up to 100', () => {
    const p = pct100({ S: 1, A: 1, B: 1, C: 0, D: 0, E: 0 });
    expect(p.S + p.A + p.B).toBe(100);
  });
});
