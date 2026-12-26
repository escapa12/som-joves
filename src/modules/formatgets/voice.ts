// Which of 6 known names was said on each beat? (test for a «sing the names» Superdiumenge game, #/formatgets/veu)
// No dictation and no server: every player first sings each name a few times; a small linear classifier (ridge regression on the
// cepstra of each word, stretched to the same length) learns to tell them apart, and then learns again from the round itself.
// Tuned with Arnau's own recording (2026-12-23): 43/48 with the first engine (DTW), 48/48 with this one. Pure functions on 16 kHz mono audio; UI in VoicePage.tsx.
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

interface Feat { n: number; /** log energy per mel band and frame */ mel: Float32Array; /** speech-band level per frame, dB */ db: Float32Array }
function features(x: Float32Array): Feat {
  const n = Math.max(0, Math.floor((x.length - WIN) / HOP) + 1), e = new Float32Array(n * MEL), db = new Float32Array(n), re = new Float64Array(N), im = new Float64Array(N);
  for (let f = 0; f < n; f++) {
    re.fill(0); im.fill(0);
    for (let i = 0; i < WIN; i++) { const p = f * HOP + i; re[i] = (x[p] - (p ? 0.97 * x[p - 1] : 0)) * (0.54 - 0.46 * Math.cos((2 * Math.PI * i) / (WIN - 1))); }
    fft(re, im);
    let band = 0;
    for (let m = 0; m < MEL; m++) {
      const [a, b, d] = [EDGE[m], EDGE[m + 1], EDGE[m + 2]]; let s = 0;
      for (let k = Math.max(1, Math.ceil(a)); k < d; k++) s += (re[k] * re[k] + im[k] * im[k]) * (k < b ? (k - a) / (b - a) : (d - k) / (d - b));
      e[f * MEL + m] = Math.log(s + 1e-9);
      if (m >= 2 && m < 17) band += s; // ~300–3000 Hz: voice, hardly any kick or hi-hat
    }
    db[f] = 10 * Math.log10(band + 1e-9);
  }
  return { n, mel: e, db };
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

export const K = { clip: 8, bg: 1, len: 16, alpha: 100, tol: 0.25, friend: 0.12, near: 0.7 };
/** Cepstra + deltas of a take. What is far below the voice, or below the music and the hiss, stops counting. */
function cepstra(f: Feat, lv: Levels, quiet: number[]): Float32Array {
  const voiced: number[] = [], peak: number[] = [];
  for (let i = 0; i < f.n; i++) if (f.db[i] > lv.cut) { voiced.push(i); let m = -99; for (let q = 0; q < MEL; q++) m = Math.max(m, f.mel[i * MEL + q]); peak.push(m); }
  const low = pct(peak, 0.5) - K.clip, floor = Array.from({ length: MEL }, (_, m) => Math.max(low, K.bg ? Math.min(pct(quiet.map((i) => f.mel[i * MEL + m]), 0.7), low + K.clip * 0.6) : -99));
  const c = new Float32Array(f.n * CEP), mean = new Float64Array(CEP);
  for (let i = 0; i < f.n; i++) for (let q = 1; q <= CEP; q++) { let s = 0; for (let m = 0; m < MEL; m++) s += Math.max(f.mel[i * MEL + m], floor[m]) * COS[q][m]; c[i * CEP + q - 1] = s; }
  for (const i of voiced) for (let q = 0; q < CEP; q++) mean[q] += c[i * CEP + q] / voiced.length; // cancels microphone and room
  const v = new Float32Array(f.n * DIM), at = (g: number, q: number) => c[Math.max(0, Math.min(f.n - 1, g)) * CEP + q];
  for (let i = 0; i < f.n; i++) for (let q = 0; q < CEP; q++) { v[i * DIM + q] = c[i * CEP + q] - mean[q]; v[i * DIM + CEP + q] = (at(i + 1, q) - at(i - 1, q) + 2 * (at(i + 2, q) - at(i - 2, q))) * 0.5; }
  return v;
}
const DIM = CEP * 2;
const COS = Array.from({ length: CEP + 1 }, (_, q) => Array.from({ length: MEL }, (_, m) => Math.cos((Math.PI * q * (m + 0.5)) / MEL) * (1 + 5.5 * Math.sin((Math.PI * q) / 11)) * 0.15));

/** One beat: did anybody sing, and the word as vectors of one length (the first is the exact cut, the rest slightly moved cuts). */
export interface Word { spoke: boolean; v: Float32Array[] }
const MOVES = [[0, 0], [-4, 3], [3, -6], [5, 6], [-2, -4], [2, 8]];
function word(f: Feat, c: Float32Array, t: number, beat: number, lv: Levels): Word {
  let loud = 0; for (let i = Math.max(0, F(t - 0.05)); i < Math.min(f.n, F(t + beat * 0.8)); i++) if (f.db[i] > lv.cut) loud++;
  let a = Math.max(0, F(t)), top = -Infinity;
  for (let i = Math.max(8, F(t - beat * 0.3)); i < Math.min(f.n - 9, F(t + beat * 0.45)); i++) { // it starts at the steepest rise near the beat
    let r = 0; for (let k = 1; k <= 8; k++) r += f.db[i + k] - f.db[i - k];
    if (r > top) { top = r; a = i; }
  }
  let e = a, run = 0;
  for (let i = a; i < Math.min(f.n, F(t + beat * 0.95)); i++) if (f.db[i] > lv.cut - 2) { e = i; run = 0; } else if (++run > 16 && e - a > 10) break;
  a -= 4; e += 8;
  const v = MOVES.map(([p, q]) => {
    const lo = Math.max(0, a + p), hi = Math.max(lo + 4, Math.min(f.n - 1, e + q)), o = new Float32Array(K.len * DIM + 1);
    for (let i = 0; i < K.len; i++) { const x = lo + ((hi - lo) * i) / (K.len - 1), g = Math.min(f.n - 2, Math.floor(x)), w = x - g; for (let d = 0; d < DIM; d++) o[i * DIM + d] = c[g * DIM + d] * (1 - w) + c[(g + 1) * DIM + d] * w; }
    o[K.len * DIM] = 3 * Math.log(hi - lo);
    return o;
  });
  return { spoke: loud >= 7, v };
}

/** Ridge regression, one against the rest, on standardised features; solved in its dual form (few examples, many features). */
function train(ex: { v: Float32Array; w: number }[], words: number): (v: Float32Array) => number[] {
  const n = ex.length, D = ex[0].v.length, mu = new Float64Array(D), sd = new Float64Array(D);
  for (const { v } of ex) for (let d = 0; d < D; d++) mu[d] += v[d] / n;
  for (const { v } of ex) for (let d = 0; d < D; d++) sd[d] += (v[d] - mu[d]) ** 2 / n;
  for (let d = 0; d < D; d++) sd[d] = Math.sqrt(sd[d]) || 1;
  const z = (v: Float32Array) => { const o = new Float64Array(D); for (let d = 0; d < D; d++) o[d] = (v[d] - mu[d]) / sd[d]; return o; };
  const X = ex.map((e) => z(e.v)), L = X.map((_, i) => new Float64Array(i + 1));
  for (let i = 0; i < n; i++) for (let j = 0; j <= i; j++) { // Cholesky of XXᵀ + αI
    const a = X[i], b = X[j], p = L[i], q = L[j]; let s = i === j ? K.alpha : 0;
    for (let d = 0; d < D; d++) s += a[d] * b[d];
    for (let k = 0; k < j; k++) s -= p[k] * q[k];
    p[j] = i === j ? Math.sqrt(s) : s / q[j];
  }
  const model = Array.from({ length: words }, (_, w) => {
    const y = ex.map((e) => (e.w === w ? 1 : -1)), m = y.reduce((s, x) => s + x, 0) / n, u = new Float64Array(n), c = new Float64Array(D);
    for (let i = 0; i < n; i++) { let s = y[i] - m; for (let k = 0; k < i; k++) s -= L[i][k] * u[k]; u[i] = s / L[i][i]; }
    for (let i = n - 1; i >= 0; i--) { let s = u[i]; for (let k = i + 1; k < n; k++) s -= L[k][i] * u[k]; u[i] = s / L[i][i]; }
    for (let i = 0; i < n; i++) for (let d = 0; d < D; d++) c[d] += u[i] * X[i][d];
    return { m, c };
  });
  return (v) => { const x = z(v); return model.map(({ m, c }) => { let s = m; for (let d = 0; d < D; d++) s += c[d] * x[d]; return s; }); };
}
const top = (s: number[]) => s.indexOf(Math.max(...s));

/** From the raw take to one word per beat. `beat` = length of a beat, the shortest one if the tempo changes; `lens` = then, the length of each. ghosts = beats of silence where somebody was heard. */
export function listen(x: Float32Array, beats: number[], rests: number[], beat: number, lens?: number[]) {
  const f = features(x);
  let lv = levels(f, beats, rests, beat);
  const lag = findLag(f, beats, beat), calm = rests.map((t) => t + lag + beat * 0.15);
  lv = levels(f, beats.map((t) => t + lag), calm, beat);
  const quiet = calm.flatMap((t) => Array.from({ length: F(beat * 0.75) }, (_, i) => F(t) + i)).filter((i) => i >= 0 && i < f.n);
  const c = cepstra(f, lv, quiet);
  return { words: beats.map((t, i) => word(f, c, t + lag, lens?.[i] ?? beat, lv)), ghosts: rests.filter((t) => word(f, c, t + lag, beat, lv).spoke).length, lv, lag };
}

export interface Sample { word: number; v: Float32Array[] }
/** Samples of a training take; `bad` = names to sing again (missing, or they sound like another one). */
export function learn(x: Float32Array, plan: { t: number; word: number }[], rests: number[], beat: number, words: number) {
  const { words: l, lv, lag } = listen(x, plan.map((p) => p.t), rests, beat);
  const samples: Sample[] = l.map((q, i) => ({ word: plan[i].word, v: q.v, ok: q.spoke })).filter((q) => q.ok).map(({ word, v }) => ({ word, v }));
  const nth = samples.map((s, i) => samples.slice(0, i).filter((q) => q.word === s.word).length), miss = new Array(words).fill(0);
  for (let k = 0; k < 4; k++) { // each one judged by the others
    const rest = samples.filter((_, i) => nth[i] !== k); if (!rest.length) continue;
    const m = train(rest.flatMap((s) => s.v.map((v) => ({ v, w: s.word }))), words);
    samples.forEach((s, i) => { if (nth[i] === k && top(m(s.v[0])) !== s.word) miss[s.word]++; });
  }
  return { samples, bad: miss.map((_, w) => w).filter((w) => miss[w] > 1 || samples.filter((s) => s.word === w).length < 3), lv, lag };
}

/** Would the game put a cross here if the name to sing had been `w`? */
export const crossed = (score: number[], w: number, friend = false) => Math.max(...score) - score[w] > (friend ? K.friend : K.tol);

/** heard: index of the name, −1 = nothing. score: one per name, about 1 = this one, −1 = not at all. */
export interface Heard { heard: number; score: number[]; ok: boolean }
/** A whole round, knowing the face of each beat (what had to be sung) and the name written under it. First with the training alone;
 * then the beats that matched their face are examples too (same take, same way of singing) and every beat is judged by the others.
 * A cross needs another name to win clearly; a bit less clearly if it's the one written there, the usual mistake. */
export function judge(l: Word[], samples: Sample[], words: number, face: number[], text: number[] = face): Heard[] {
  const base = samples.flatMap((s) => s.v.map((v) => ({ v, w: s.word }))), first = train(base, words);
  let score = l.map((q) => first(q.v[0]));
  for (let pass = 0; pass < 2; pass++) {
    const good = l.map((q, i) => q.spoke && score[i][top(score[i])] - score[i][face[i]] < K.near), next = [...score];
    for (let k = 0; k < 6; k++) {
      const m = train([...base, ...l.flatMap((q, i) => (good[i] && i % 6 !== k ? q.v.slice(0, 4).map((v) => ({ v, w: face[i] })) : []))], words);
      l.forEach((q, i) => { if (i % 6 === k) next[i] = m(q.v[0]); });
    }
    score = next;
  }
  return l.map((q, i) => {
    if (!q.spoke) return { heard: -1, score: score[i], ok: false };
    const w = top(score[i]), ok = !crossed(score[i], face[i], w === text[i]);
    return { heard: ok ? face[i] : w, score: score[i], ok };
  });
}
