// Scene geometry for «La mida importa» (pure, tested): where each drawing goes and how big it can get.
import type { MidaQ } from './mida';
export const MW = 360, MH = 400;
const PAD = 14, DIM = 20; // DIM: room for the size arrow
export interface Box { w: number; h: number; len: number } // art box and measured length, in art units
export interface MidaLayout {
  /** Base scale (before zooming out), px per art unit: the reference, and the target at its real size. */
  kRef: number; kReal: number;
  /** Where the target starts: drawn exactly as big as the reference, so the start gives nothing away. */
  kStart: number;
  /** Camera zoom ≤ 1: the target has no size limit, so when it doesn't fit both objects shrink together. */
  fit: number;
  /** fit × the player's zoom: what is drawn. */
  z: number;
  ref: { x: number; y: number }; // centre x (side) or left x (stack), ground y
  tgt: { x: number; y: number };
}
/** k: current base scale of the target (default: its real size). user: the player's own zoom (🔍 buttons); above 1 things may run off the screen. */
export function midaLayout(q: MidaQ, r: Box, t: Box, k?: number, user = 1): MidaLayout {
  const ur = q.ref.cm / r.len, ut = q.target.cm / t.len; // cm per art unit
  const wr = r.w * ur, hr = r.h * ur; // cm
  if (q.layout === 'stack') {
    const maxW = MW - 2 * PAD, maxH = MH / 2 - 44;
    const B = Math.min(240, (maxH * r.w) / r.h, (maxH * t.w) / t.h), c = B / wr; // px per cm: same width at the start
    const kk = k ?? c * ut, fit = Math.min(1, maxW / (t.w * kk), maxH / (t.h * kk));
    return { kRef: c * ur, kReal: c * ut, kStart: B / t.w, fit, z: fit * user, ref: { x: PAD, y: MH / 2 - 16 }, tgt: { x: PAD, y: MH - 16 } };
  }
  const maxH = MH - 52, free = MW - 2 * PAD - 2 * DIM - 8;
  const B = Math.min(190, free / (r.w / r.h + t.w / t.h)), c = B / hr; // px per cm: same height at the start
  const kk = k ?? c * ut, fit = Math.min(1, maxH / (t.h * kk), free / (wr * c + t.w * kk)), z = fit * user;
  const refW = wr * c * z, room = free - refW;
  const tw = t.w * kk * z, tx = PAD + refW + DIM + 8 + Math.max(room, tw) / 2;
  // zoomed in past the screen: keep the smaller of the two in view (the reference is on the left, the target on the right)
  const over = tx + tw / 2 + DIM - (MW - PAD), dx = over > 0 && tw < refW ? -over : 0;
  return { kRef: c * ur, kReal: c * ut, kStart: B / t.h, fit, z, ref: { x: PAD + refW / 2 + dx, y: MH - 18 }, tgt: { x: tx + dx, y: MH - 18 } };
}
