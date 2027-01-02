// «El signe perdut» (prototype, demo only): a ▢ b = r, draw the missing sign. Inspired by the sign game of Brain Training (Nintendo DS).
// Pure logic: the 20 operations and the reading of what's drawn. UI in SignePage.tsx.
import { rng } from './milio';
import { SIGNE_PENALTY } from './logic';

export type Op = '+' | '−' | '×' | '÷';
export const OPS: Op[] = ['+', '−', '×', '÷'];
export interface Sum { a: number; b: number; r: number; op: Op }
export const N_SUMS = 20;
/** The 20 operations of the day, the same for everyone. Change the text to get another set. */
export const OFFICIAL_SEED = 'oficial-1';
/** ms added per mistake */ export const PENALTY = SIGNE_PENALTY;

export const calc = (a: number, b: number, op: Op) => (op === '+' ? a + b : op === '−' ? a - b : op === '×' ? a * b : a / b);
/** Every sign that makes it true: a valid operation has just one (2 ▢ 2 = 4 is out). */
export const signs = (a: number, b: number, r: number) => OPS.filter((o) => calc(a, b, o) === r);

export function genSums(seed: string, n = N_SUMS): Sum[] {
  const rnd = rng(seed), int = (lo: number, hi: number) => lo + Math.floor(rnd() * (hi - lo + 1));
  // 4 of each sign + the rest at random (so counting them doesn't give the last ones away), never 3 in a row
  const bag: Op[] = Array.from({ length: n }, (_, i) => (i < 16 ? OPS[i % 4] : OPS[int(0, 3)]));
  for (let t = 0; t < 500; t++) {
    for (let i = n - 1; i > 0; i--) { const k = int(0, i); [bag[i], bag[k]] = [bag[k], bag[i]]; }
    if (!bag.some((o, i) => i > 1 && o === bag[i - 1] && o === bag[i - 2])) break;
  }
  const seen = new Set<string>();
  return bag.map((op) => {
    for (;;) {
      let a: number, b: number;
      if (op === '+') { a = rnd() < 0.3 ? int(10, 19) : int(1, 9); b = int(1, 9); }
      else if (op === '−') { a = rnd() < 0.5 ? int(10, 19) : int(2, 9); b = int(1, Math.min(9, a)); }
      else if (op === '×') { a = int(2, 9); b = int(2, 9); }
      else { b = int(2, 9); a = b * int(1, 9); }
      const r = calc(a, b, op), key = `${a} ${b} ${r}`;
      if (signs(a, b, r).length !== 1 || seen.has(key)) continue;
      seen.add(key);
      return { a, b, r, op };
    }
  });
}

// ───────────── Reading the drawing ─────────────
export interface Pt { x: number; y: number }
export type Stroke = Pt[];
/**
 * op: what it looks like now. wait: ms without drawing before taking it as good (0 = can't be anything else; a − may still become a + or a ÷).
 * op null: not a sign yet; after `wait` it's rubbed out. split: the last stroke belongs to the next sign (two separate horizontal lines).
 */
export interface Read { op: Op | null; wait: number; split?: boolean }

const size = (s: Stroke) => Math.max(Math.max(...s.map((p) => p.x)) - Math.min(...s.map((p) => p.x)), Math.max(...s.map((p) => p.y)) - Math.min(...s.map((p) => p.y)));
const dist = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.y - b.y);
/** Direction of a line, 0–180° (0 = horizontal, 90 = vertical). */
const ang = (a: Pt, b: Pt) => ((Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI + 360) % 180;
/** Degrees away from horizontal / from the nearest axis. */
const offH = (a: number) => Math.min(a, 180 - a);
const offAxis = (a: number) => Math.min(offH(a), Math.abs(90 - a));
const between = (a: number, b: number) => { const d = Math.abs(a - b); return Math.min(d, 180 - d); };
const cross = (a: number, b: number): Op => (offAxis(a) + offAxis(b) < 45 ? '+' : '×');

function resample(s: Stroke, n = 48): Stroke {
  let len = 0;
  for (let i = 1; i < s.length; i++) len += dist(s[i - 1], s[i]);
  if (!len) return [s[0]];
  const out = [s[0]], step = len / (n - 1);
  let acc = 0;
  for (let i = 1; i < s.length; i++) {
    let p = s[i - 1], d = dist(p, s[i]);
    while (acc + d >= step && out.length < n) {
      const t = (step - acc) / d;
      p = { x: p.x + (s[i].x - p.x) * t, y: p.y + (s[i].y - p.y) * t };
      out.push(p); d = dist(p, s[i]); acc = 0;
    }
    acc += d;
  }
  return out;
}
/** A + or × drawn without lifting the finger: the line crosses itself; the two directions at the crossing say which one it is. */
function loop(s: Stroke): Op | null {
  const q = resample(s), k = 4;
  for (let i = 0; i < q.length - 1; i++) for (let j = q.length - 2; j > i + 6; j--) {
    const a = q[i], b = q[i + 1], c = q[j], d = q[j + 1];
    const o = (p: Pt, r: Pt, t: Pt) => (r.x - p.x) * (t.y - p.y) - (r.y - p.y) * (t.x - p.x);
    if (o(a, b, c) * o(a, b, d) < 0 && o(c, d, a) * o(c, d, b) < 0) {
      const at = (m: number) => ang(q[Math.max(0, m - k)], q[Math.min(q.length - 1, m + 1 + k)]);
      const x = at(i), y = at(j);
      return between(x, y) > 35 ? cross(x, y) : null;
    }
  }
  return null;
}

/** `unit`: height of the pad in px. */
export function readSign(strokes: Stroke[], unit = 240): Read {
  const st = strokes.filter((s) => s.length);
  if (!st.length) return { op: null, wait: 0 };
  const big = Math.max(...st.map(size)), DOT = unit * 0.09;
  // a dot: a touch, a small blob, or anything tiny next to the line
  const isDot = (s: Stroke) => { const z = size(s); return z < DOT * 0.6 || (z < DOT * 1.8 && dist(s[0], s[s.length - 1]) < z * 0.6) || (st.length > 1 && big > DOT * 1.5 && z < big * 0.3); };
  const dots = st.filter(isDot), lines = st.filter((s) => !isDot(s));
  if (lines.length > 2 || (lines.length === 2 && dots.length > 1)) return { op: null, wait: 250 };
  if (!lines.length) return dots.length >= 3 ? { op: null, wait: 250 } : dots.length === 2 ? { op: '÷', wait: 450 } : { op: null, wait: 1200 };
  const dir = (s: Stroke) => ang(s[0], s[s.length - 1]);
  if (lines.length === 2) {
    const [a, b] = lines.map(dir);
    if (between(a, b) > 35) return { op: cross(a, b), wait: 0 };
    if (!dots.length && offH(a) < 25 && offH(b) < 25) return { op: '−', wait: 0, split: true };
    return { op: null, wait: 250 };
  }
  const l = lines[0];
  if (dots.length) return dots.length >= 2 ? { op: '÷', wait: 0 } : { op: '÷', wait: 700 };
  const w = Math.max(...l.map((p) => p.x)) - Math.min(...l.map((p) => p.x)), h = Math.max(...l.map((p) => p.y)) - Math.min(...l.map((p) => p.y));
  const one = h > w * 0.3 ? loop(l) : null; // (a shaky − with a hook is still a −)
  if (one) return { op: one, wait: 0 };
  const straight = dist(l[0], l[l.length - 1]) / Math.max(1, size(l));
  if (straight > 0.75 && offH(dir(l)) < 30) return { op: '−', wait: 450 };
  // «/» is also a division, unless the other half of a × comes (y grows downwards: 90–180° leans like a slash)
  if (straight > 0.75 && dir(l) > 104 && dir(l) < 150) return { op: '÷', wait: 600 };
  return { op: null, wait: 1200 }; // half a + or half a ×
}
