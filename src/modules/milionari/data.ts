// Pure part of the «milionari» for everyone (tested): games, results and how two devices agree on them.
import { buildFixed, unpack, type MPlay, type MQ } from '../formatgets/milio';
import { PACKS } from './packs';

export const GAMES: MQ[][] = PACKS.map((p, i) => buildFixed(unpack(p), 'milionari-' + (i + 1)));
/** A finished game of one member. */
export interface R { id: string; /** game, from 0 */ g: number; level: number; play: MPlay; at: number }
export type Results = Record<string, R>;
export const rk = (r: { id: string; g: number }) => r.g + ':' + r.id;
/** One scored attempt: the first result stays; the same one with more «no compta» answers replaces it. Returns null if nothing changes. */
export function merge(have: Results, more: R[]): Results | null {
  let out: Results | null = null;
  for (const r of more) {
    if (!r?.id || !GAMES[r.g] || !r.play?.picks || typeof r.at !== 'number') continue;
    const o = (out ?? have)[rk(r)];
    if (!o || r.at < o.at || (r.at === o.at && r.play.extra.length > o.play.extra.length)) (out ??= { ...have })[rk(r)] = r;
  }
  return out;
}
export const table = (rs: Results, g: number): R[] => Object.values(rs).filter((r) => r.g === g).sort((a, b) => b.level - a.level || b.play.right - a.play.right || a.at - b.at);
/** All games together: sum of levels. */
export function total(rs: Results): { id: string; sum: number; n: number }[] {
  const by: Record<string, { id: string; sum: number; n: number }> = {};
  for (const r of Object.values(rs)) { const x = (by[r.id] ??= { id: r.id, sum: 0, n: 0 }); x.sum += r.level; x.n++; }
  return Object.values(by).sort((a, b) => b.sum - a.sum || a.n - b.n);
}
