// The tune of the «sing the names» test (#/formatgets/veu). Our own: only the idea of the TikTok challenge is borrowed
// (a phrase to listen to, then a dry beat to talk over). Played live with oscillators, so every beat falls exactly on the clock.
// While you read (4-beat break): marimba riff. While you sing: kick + clap + bass + bells, all out of the voice's way.
import type { Plan } from './rondes';

const f = (m: number) => 440 * 2 ** ((m - 69) / 12);
/** Riffs of the break: [sixteenth, MIDI note]. C major pentatonic, and the last one asks for more. */
const RIFFS: [number, number][][] = [
  [[0, 72], [3, 76], [4, 79], [6, 76], [8, 81], [10, 79], [12, 76], [14, 74]],
  [[0, 74], [3, 77], [4, 81], [6, 77], [8, 82], [10, 81], [12, 77], [14, 79]],
  [[0, 72], [2, 72], [3, 76], [6, 79], [8, 84], [11, 81], [12, 79], [14, 83]],
];
const BASS = [36, 36, 41, 43]; // one note per beat pair: C C F G

/** Schedules the whole take. Each row is a bit faster and a semitone higher, and its break already runs at the new speed: riff, steady
 * hi-hats and snaps that get closer, so that you have the pulse before the first name. Returns the off switch. */
export function groove(c: BaseAudioContext, t0: number, p: Plan, phones: boolean, dest: AudioNode = c.destination): () => void {
  const { beats, rows } = p;
  const out = c.createGain(); out.gain.value = phones ? 0.55 : 0.42; out.connect(dest);
  const nb = c.createBuffer(1, Math.ceil(c.sampleRate * 0.2), c.sampleRate), d = nb.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const env = (at: number, v: number, len: number) => { const g = c.createGain(); g.gain.setValueAtTime(0.0001, at); g.gain.linearRampToValueAtTime(v, at + 0.003); g.gain.exponentialRampToValueAtTime(0.001, at + len); g.connect(out); return g; };
  const tone = (at: number, a: number, b: number, v: number, len: number, type: OscillatorType = 'sine') => { const o = c.createOscillator(); o.type = type; o.frequency.setValueAtTime(a, at); o.frequency.exponentialRampToValueAtTime(b, at + len * 0.6); o.connect(env(at, v, len)); o.start(at); o.stop(at + len); };
  const hiss = (at: number, freq: number, v: number, len: number) => { const s = c.createBufferSource(), q = c.createBiquadFilter(); s.buffer = nb; q.type = 'highpass'; q.frequency.value = freq; s.connect(q).connect(env(at, v, len)); s.start(at); s.stop(at + len); };
  const marimba = (at: number, m: number, v: number) => { tone(at, f(m), f(m), v, 0.32); tone(at, f(m + 24), f(m + 24), v * 0.3, 0.09); };
  const rowAt = new Map<number, number>(); rows.forEach((r, i) => r.forEach((x) => rowAt.set(x.beat, i)));
  let brk = -1;
  for (let b = 0; b < beats; b++) {
    const at = t0 + p.at[b], B = p.at[b + 1] - p.at[b], row = rowAt.get(b);
    const next = row ?? rows.findIndex((r) => r[0].beat > b), up = next < 0 ? rows.length - 1 : next, key = p.bpm[0] === p.bpm[p.bpm.length - 1] ? 0 : up, bass = BASS[(b >> 1) % 4] + key;
    if (row === undefined) { // break: the riff, and three snaps to come in on time
      const k = rowAt.has(b - 1) || b === 0 ? 0 : -1;
      if (!k) {
        brk++;
        const last = b + 4 >= beats, r = last ? [[0, 72], [3, 76], [4, 79], [6, 84]] as [number, number][] : RIFFS[brk % 3];
        for (const [s, m] of r) marimba(at + (s * B) / 4, m + key, phones ? 0.4 : 0.2);
        for (let j = 0; j < 4; j++) { // bass on the beat, snaps on 2, 3 and 4 (louder and louder)
          if (last && j > 1) break;
          tone(at + j * B, 130, 46, j % 2 ? 0.45 : 0.75, 0.18);
          if (last) continue;
          hiss(at + (j + 0.5) * B, 8000, 0.13, 0.04);
          if (j) hiss(at + j * B, 2500, 0.12 + 0.07 * j, 0.06);
          if (j === 3) hiss(at + (j + 0.5) * B, 2500, 0.26, 0.05); // … 4-and: in you go
        }
      }
      continue;
    }
    tone(at, 160, 48, 1, 0.2); // every beat is a kick: a name
    if (b % 2) hiss(at, 4500, 0.32, 0.1); // clap
    tone(at + B / 2, f(bass), f(bass), 0.5, B * 0.42, 'triangle'); tone(at + (B * 3) / 4, f(bass + 12), f(bass + 12), 0.28, B * 0.2, 'triangle');
    hiss(at + B / 2, 8000, 0.2, 0.05);
    if (row > 1) { hiss(at + B / 4, 9000, 0.08, 0.03); hiss(at + (B * 3) / 4, 9000, 0.1, 0.03); }
    if (row > 2) tone(at + B / 2, f(bass + 72), f(bass + 72), 0.05, 0.12); // little bells, 4 kHz and up
  }
  return () => { try { out.disconnect(); } catch { /* ignore */ } };
}
