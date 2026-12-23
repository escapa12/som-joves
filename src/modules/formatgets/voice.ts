// Which of 2–4 known names was said on each beat? (test for a «sing the names» Superdiumenge game, #/formatgets/veu)
// No dictation and no server: every player first sings each name a few times, and each beat is compared with those samples of
// their own voice (MFCC + dynamic time warping). Pure functions on 16 kHz mono audio; UI in VoicePage.tsx.
export const SR = 16000;
const HOP = 160, WIN = 400, N = 512, MEL = 24, CEP = 12; // 10 ms steps, 25 ms windows
export const FPS = SR / HOP;

/** To 16 kHz, averaging (good enough as a low-pass for speech). */
export function to16k(x: Float32Array, from: number): Float32Array {
  const k = from / SR, out = new Float32Array(Math.floor(x.length / k));
  for (let i = 0; i < out.length; i++) {
    const a = Math.floor(i * k), b = Math.max(a + 1, Math.min(x.length, Math.floor((i + 1) * k)));
    let s = 0; for (let j = a; j < b; j++) s += x[j];
    out[i] = s / (b - a);
  }
  return out;
}

const cosT = Array.from({ length: N / 2 }, (_, i) => Math.cos((2 * Math.PI * i) / N)), sinT = Array.from({ length: N / 2 }, (_, i) => Math.sin((2 * Math.PI * i) / N));
function fft(re: Float64Array, im: Float64Array) {
  for (let i = 1, j = 0; i < N; i++) {
    let b = N >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b;
    if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; }
  }
  for (let len = 2; len <= N; len <<= 1) for (let i = 0; i < N; i += len) for (let k = 0, h = len >> 1; k < h; k++) {
    const t = (k * N) / len, a = i + k, b = a + h, xr = re[b] * cosT[t] + im[b] * sinT[t], xi = im[b] * cosT[t] - re[b] * sinT[t];
    re[b] = re[a] - xr; im[b] = im[a] - xi; re[a] += xr; im[a] += xi;
  }
}
const mel = (f: number) => 2595 * Math.log10(1 + f / 700), hz = (m: number) => 700 * (10 ** (m / 2595) - 1);
const EDGE = Array.from({ length: MEL + 2 }, (_, i) => (hz(mel(150) + ((mel(6500) - mel(150)) * i) / (MEL + 1)) * N) / SR);

export interface Feat { n: number; /** CEP cepstra + CEP deltas per frame */ v: Float32Array; /** speech-band level per frame, dB */ db: Float32Array }
export const DIM = CEP * 2;
export function features(x: Float32Array): Feat {
  const n = Math.max(0, Math.floor((x.length - WIN) / HOP) + 1), c = new Float32Array(n * CEP), db = new Float32Array(n), re = new Float64Array(N), im = new Float64Array(N), e = new Float64Array(MEL);
  for (let f = 0; f < n; f++) {
    re.fill(0); im.fill(0);
    for (let i = 0; i < WIN; i++) { const p = f * HOP + i; re[i] = (x[p] - (p ? 0.97 * x[p - 1] : 0)) * (0.54 - 0.46 * Math.cos((2 * Math.PI * i) / (WIN - 1))); }
    fft(re, im);
    let band = 0;
    for (let m = 0; m < MEL; m++) {
      const [a, b, d] = [EDGE[m], EDGE[m + 1], EDGE[m + 2]]; let s = 0;
      for (let k = Math.max(1, Math.ceil(a)); k < d; k++) s += (re[k] * re[k] + im[k] * im[k]) * (k < b ? (k - a) / (b - a) : (d - k) / (d - b));
      e[m] = Math.log(s + 1e-7);
      if (m >= 2 && m < 17) band += s; // ~300–3000 Hz: voice, hardly any kick or hi-hat
    }
    db[f] = 10 * Math.log10(band + 1e-9);
    for (let q = 1; q <= CEP; q++) { let s = 0; for (let m = 0; m < MEL; m++) s += e[m] * Math.cos((Math.PI * q * (m + 0.5)) / MEL); c[f * CEP + q - 1] = s * (1 + 5.5 * Math.sin((Math.PI * q) / 11)) * 0.15; }
  }
  const v = new Float32Array(n * DIM);
  for (let f = 0; f < n; f++) for (let q = 0; q < CEP; q++) {
    const at = (g: number) => c[Math.max(0, Math.min(n - 1, g)) * CEP + q];
    v[f * DIM + q] = c[f * CEP + q];
    v[f * DIM + CEP + q] = (at(f + 1) - at(f - 1) + 2 * (at(f + 2) - at(f - 2))) * 0.5;
  }
  return { n, v, db };
}

const pct = (a: number[], p: number) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.min(s.length - 1, Math.floor(s.length * p))] : -90; };
const F = (sec: number) => Math.round(sec * FPS);

/** Levels of one take: background (from the beats where nobody sings, music included) and voice. */
export interface Levels { bg: number; voice: number; cut: number }
export function levels(f: Feat, beats: number[], rests: number[], beat: number): Levels {
  const slice = (t: number) => Array.from(f.db.subarray(Math.max(0, F(t)), Math.max(0, F(t + beat * 0.8))));
  const bg = pct(rests.map((t) => pct(slice(t), 0.75)), 0.5), voice = pct(beats.map((t) => pct(slice(t), 0.8)), 0.5);
  return { bg, voice, cut: bg + Math.max(4, (voice - bg) * 0.45) };
}

/** Delay of the voice against the beats (speaker + ears + mouth + microphone): the shift where the starts of the words fit best. */
export function findLag(f: Feat, beats: number[], beat: number): number {
  let best = 0, top = -Infinity;
  for (let lag = -0.12; lag <= Math.min(0.42, beat * 0.75); lag += 0.01) {
    let s = 0;
    for (const t of beats) {
      const c = F(t + lag); let a = 0, b = 0;
      for (let k = 1; k <= 9; k++) { a += f.db[Math.max(0, Math.min(f.n - 1, c + k))]; b += f.db[Math.max(0, Math.min(f.n - 1, c - k))]; }
      s += Math.max(-10, Math.min(25, (a - b) / 9));
    }
    if (s > top + 1e-6) { top = s; best = lag; }
  }
  return best;
}

export interface Sample { word: number; v: Float32Array; n: number }
/** Cut out the word sung around t (null = nothing loud enough there). */
export function cut(f: Feat, t: number, beat: number, word: number, lv: Levels): Sample | null {
  const a = Math.max(0, F(t - beat * 0.25)), b = Math.min(f.n, F(t + beat * 0.95)); let s = -1, e = -1, quiet = 0;
  for (let i = a; i < b; i++) {
    if (f.db[i] > lv.cut) { if (s < 0) s = i; e = i; quiet = 0; } else if (s >= 0 && ++quiet > 14 && e - s > 12) break;
  }
  if (s < 0 || e - s < 8) return null;
  s = Math.max(0, s - 3); e = Math.min(f.n, e + 4);
  return { word, n: e - s, v: f.v.slice(s * DIM, e * DIM) };
}

/** Cepstral mean of the voiced frames: taking it away cancels microphone and room. */
export function normalise(f: Feat, lv: Levels): Feat {
  const mean = new Float64Array(DIM); let k = 0;
  for (let i = 0; i < f.n; i++) if (f.db[i] > lv.cut) { k++; for (let q = 0; q < CEP; q++) mean[q] += f.v[i * DIM + q]; }
  const v = f.v.slice();
  if (k) for (let i = 0; i < f.n; i++) for (let q = 0; q < CEP; q++) v[i * DIM + q] -= mean[q] / k;
  return { ...f, v };
}

/** Distance from a sample to the best stretch of `f` starting between frames a0 and a1 and ending before b. */
export function match(s: Sample, f: Feat, a0: number, a1: number, b: number): number {
  const lo = Math.max(0, a0), hi = Math.min(f.n, b), W = hi - lo, H = s.n;
  if (W < H * 0.4) return Infinity;
  const d = (i: number, j: number) => { let t = 0; for (let q = 0, x = i * DIM, y = (lo + j) * DIM; q < DIM; q++) { const z = s.v[x + q] - f.v[y + q]; t += z * z; } return Math.sqrt(t); };
  let p2 = new Float64Array(W).fill(Infinity), p1 = new Float64Array(W).fill(Infinity);
  for (let j = 0; j < W; j++) if (lo + j <= a1) p1[j] = d(0, j);
  for (let i = 1; i < H; i++) {
    const cur = new Float64Array(W).fill(Infinity);
    for (let j = 1; j < W; j++) { // slopes ½–2: every sample frame counts once, so distances compare
      const best = Math.min(p1[j - 1], j > 1 ? p1[j - 2] + 0.3 : Infinity, p2[j - 1] + (i > 1 ? 0.3 : Infinity), p1[j] + 1.2);
      if (best < Infinity) cur[j] = best + d(i, j);
    }
    p2 = p1; p1 = cur;
  }
  let m = Infinity; for (let j = 0; j < W; j++) if (p1[j] < m) m = p1[j];
  return m / H;
}

/** heard: index of the name, −1 = nothing sung. sure: 0–1, how far the second candidate is. */
export interface Heard { heard: number; dist: number[]; sure: number }
export function hear(f: Feat, t: number, beat: number, lv: Levels, samples: Sample[], words: number): Heard {
  const a = Math.max(0, F(t - 0.05)), b = Math.min(f.n, F(t + beat * 0.8));
  let loud = 0; for (let i = a; i < b; i++) if (f.db[i] > lv.cut) loud++;
  const dist = Array.from({ length: words }, (_, w) => {
    const l = samples.filter((s) => s.word === w).map((s) => match(s, f, F(t - beat * 0.3), F(t + beat * 0.4), F(t + beat * 1.15))).sort((x, y) => x - y);
    return l.length > 1 ? l[0] * 0.6 + l[1] * 0.4 : l[0] ?? Infinity;
  });
  if (loud < 7) return { heard: -1, dist, sure: 1 };
  const o = dist.map((x, i) => [x, i]).sort((x, y) => x[0] - y[0]);
  return { heard: o[0][1], dist, sure: o.length > 1 ? Math.min(1, (o[1][0] - o[0][0]) / o[0][0] / 0.25) : 1 };
}
export const DOUBT = 0.2;
/** What the game would do: a cross only when it's clear that something else (or nothing) was sung. */
export const verdict = (h: Heard, expected: number): 'ok' | 'ko' | 'doubt' => {
  if (h.heard === expected) return 'ok';
  if (h.heard < 0 || expected < 0) return 'ko';
  return (h.dist[expected] - h.dist[h.heard]) / h.dist[h.heard] / 0.25 < DOUBT ? 'doubt' : 'ko';
};

/** From the raw take to levels, delay and normalised features. */
export function listen(x: Float32Array, beats: number[], rests: number[], beat: number) {
  const f = features(x);
  let lv = levels(f, beats, rests, beat);
  const lag = findLag(f, beats, beat);
  lv = levels(f, beats.map((t) => t + lag), rests.map((t) => t + lag + beat * 0.15), beat);
  return { f: normalise(f, lv), lv, lag };
}
/** Samples of a training take; `bad` = names to sing again (too quiet, or they sound like another one). */
export function learn(x: Float32Array, plan: { t: number; word: number }[], rests: number[], beat: number, words: number) {
  const { f, lv, lag } = listen(x, plan.map((p) => p.t), rests, beat);
  const samples = plan.map((p) => cut(f, p.t + lag, beat, p.word, lv)).filter((s): s is Sample => !!s);
  const bad = Array.from({ length: words }, (_, w) => w).filter((w) => {
    const mine = plan.filter((p) => p.word === w);
    if (samples.filter((s) => s.word === w).length < Math.max(2, mine.length - 1)) return true;
    return mine.filter((p, i) => { // each one judged by the others
      const rest = samples.filter((s) => s !== samples.filter((q) => q.word === w)[i]);
      return hear(f, p.t + lag, beat, lv, rest, words).heard !== w;
    }).length > 1;
  });
  return { samples, bad, lv, lag };
}
