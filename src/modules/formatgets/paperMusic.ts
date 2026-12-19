// Background music for La paperera: one looping track per scene (public/music/<scene>.mp3), Web Audio so the loop is gapless.
// Starts on the first touch (browsers only allow sound after a gesture), cross-fades on scene change, 🔇 remembered per device.
import type { PaperScene } from './paperScenes';

const TRACKS: Partial<Record<PaperScene, string>> = { banc: 'music/banc.mp3', assaig: 'music/assaig.mp3', bici: 'music/bici.mp3' };
const VOL = 0.35, FADE = 0.7;
const KEY = 'somjoves-paper-music';

let ctx: AudioContext | null = null;
let cur: { scene: PaperScene; src: AudioBufferSourceNode; gain: GainNode } | null = null;
let want: PaperScene | null = null;
const buffers = new Map<string, Promise<AudioBuffer>>();

export const hasMusic = (scene: PaperScene) => !!TRACKS[scene];
export function musicMuted(): boolean { try { return localStorage.getItem(KEY) === 'off'; } catch { return false; } }

function audio(): AudioContext | null {
  if (ctx) return ctx;
  const AC = (window as any).AudioContext || (window as any).webkitAudioContext;
  try { ctx = AC ? new AC() : null; } catch { ctx = null; }
  return ctx;
}
function load(url: string): Promise<AudioBuffer> {
  if (!buffers.has(url)) {
    const c = audio()!;
    buffers.set(url, fetch(url).then((r) => r.arrayBuffer()).then((b) => new Promise<AudioBuffer>((ok, ko) => c.decodeAudioData(b, ok, ko))));
  }
  return buffers.get(url)!;
}
function fadeOut() {
  if (!cur || !ctx) return;
  const { src, gain } = cur, t = ctx.currentTime;
  gain.gain.cancelScheduledValues(t); gain.gain.setValueAtTime(gain.gain.value, t); gain.gain.linearRampToValueAtTime(0, t + FADE);
  try { src.stop(t + FADE + 0.05); } catch { /* ignore */ }
  cur = null;
}

/** Play this scene's track (or fade out if it has none / music is muted). Safe to call repeatedly. */
export async function musicPlay(scene: PaperScene | null) {
  want = scene;
  if (!scene || musicMuted() || !TRACKS[scene]) { fadeOut(); return; }
  if (cur?.scene === scene) return;
  const c = audio(); if (!c) return;
  let buf: AudioBuffer;
  try { buf = await load(TRACKS[scene]!); } catch { return; }
  if (want !== scene || cur?.scene === scene || musicMuted()) return; // changed while loading
  fadeOut();
  const src = c.createBufferSource(), gain = c.createGain();
  src.buffer = buf; src.loop = true; src.connect(gain).connect(c.destination);
  const t = c.currentTime; gain.gain.setValueAtTime(0, t); gain.gain.linearRampToValueAtTime(VOL, t + FADE);
  src.start(); cur = { scene, src, gain };
}
/** Call from a touch/click: lets the audio start (iOS/Chrome keep it suspended until a gesture). */
export function musicUnlock() { const c = audio(); if (c && c.state !== 'running') c.resume().catch(() => {}); }
export function musicStop() { want = null; fadeOut(); }
export function setMusicMuted(m: boolean) {
  try { localStorage.setItem(KEY, m ? 'off' : 'on'); } catch { /* ignore */ }
  if (m) fadeOut(); else { musicUnlock(); musicPlay(want); }
}
