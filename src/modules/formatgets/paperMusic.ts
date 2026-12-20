// Background music for La paperera: one looping track per scene (public/music/<scene>.mp3), Web Audio so the loop is gapless.
// The AudioContext is only created inside a touch/click (iOS: after switching the audio session to 'playback',
// otherwise the silent switch mutes it). Cross-fades on scene change, 🔇 remembered per device.
import type { PaperScene } from './paperScenes';
import { iosUnmute, iosUnmuteStop } from './iosAudio';

const TRACKS: Partial<Record<PaperScene, string>> = { banc: 'music/banc.mp3', assaig: 'music/assaig.mp3', bici: 'music/bici.mp3' };
const VOL = 0.35, FADE = 0.7;
const KEY = 'somjoves-paper-music';

let ctx: AudioContext | null = null;
let cur: { scene: PaperScene; src: AudioBufferSourceNode; gain: GainNode } | null = null;
let want: PaperScene | null = null;
const raw = new Map<string, Promise<ArrayBuffer>>();
const decoded = new Map<string, Promise<AudioBuffer>>();

export const hasMusic = (scene: PaperScene) => !!TRACKS[scene];
export function musicMuted(): boolean { try { return localStorage.getItem(KEY) === 'off'; } catch { return false; } }

function fetchTrack(url: string): Promise<ArrayBuffer> {
  if (!raw.has(url)) raw.set(url, fetch(url).then((r) => r.arrayBuffer()));
  return raw.get(url)!;
}
function decode(c: AudioContext, url: string): Promise<AudioBuffer> {
  if (!decoded.has(url)) {
    decoded.set(url, fetchTrack(url).then((b) => new Promise<AudioBuffer>((ok, ko) => c.decodeAudioData(b.slice(0), ok, ko))));
  }
  return decoded.get(url)!;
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
  listen(!!scene);
  if (!scene || musicMuted() || !TRACKS[scene]) { fadeOut(); return; }
  fetchTrack(TRACKS[scene]!).catch(() => {}); // download now, decode once there's a context
  const c = ctx;
  if (!c || c.state !== 'running') return; // waits for the first touch (musicUnlock)
  if (cur?.scene === scene) return;
  let buf: AudioBuffer;
  try { buf = await decode(c, TRACKS[scene]!); } catch { return; }
  if (want !== scene || cur?.scene === scene || musicMuted()) return; // changed while loading
  fadeOut();
  const src = c.createBufferSource(), gain = c.createGain();
  src.buffer = buf; src.loop = true; src.connect(gain).connect(c.destination);
  const t = c.currentTime; gain.gain.setValueAtTime(0, t); gain.gain.linearRampToValueAtTime(VOL, t + FADE);
  src.start(); cur = { scene, src, gain };
}
/** Call from a touch/click: switches iOS to 'playback', creates/resumes the context, then starts the track. */
export function musicUnlock() {
  if (musicMuted() || !want) return;
  if (ctx && ctx.state === 'running') { if (!cur) musicPlay(want); return; }
  iosUnmute().catch(() => {}); // first, so the context is born in the 'playback' session
  if (!ctx) {
    const AC = (window as any).AudioContext || (window as any).webkitAudioContext;
    try { ctx = AC ? new AC() : null; } catch { ctx = null; }
  }
  const c = ctx; if (!c) return;
  try { const o = c.createOscillator(), g = c.createGain(); g.gain.value = 0; o.connect(g).connect(c.destination); o.start(); o.stop(c.currentTime + 0.05); } catch { /* ignore */ }
  c.resume().then(() => musicPlay(want)).catch(() => {});
}
// iOS only counts touchend / click as a gesture that may start audio (not pointerdown / touchstart),
// so listen for any of them anywhere while music is wanted.
const GESTURES = ['touchend', 'pointerup', 'click', 'keydown'] as const;
let listening = false;
const onGesture = () => musicUnlock();
function listen(on: boolean) {
  if (on === listening || typeof document === 'undefined') return;
  listening = on;
  GESTURES.forEach((ev) => (on ? document.addEventListener(ev, onGesture, true) : document.removeEventListener(ev, onGesture, true)));
}
export function musicStop() { want = null; fadeOut(); listen(false); iosUnmuteStop(); }
export function setMusicMuted(m: boolean) {
  try { localStorage.setItem(KEY, m ? 'off' : 'on'); } catch { /* ignore */ }
  if (m) fadeOut(); else musicUnlock();
}
