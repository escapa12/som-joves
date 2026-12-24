// Background music: one looping track per scene of La paperera + «milio» and «mida» for the SuperNadal games (public/music/<id>.mp3), Web Audio so the loop is gapless.
// The game is played with swipes, and on iPhone a swipe can never start sound (see sound.ts): the context is unlocked
// by the taps on «Entrenar» / «Jugar la partida» (musicPrime) and, failing that, by the «activa la música» button.
// Cross-fades on scene change, 🔇 remembered per device.
import type { PaperScene } from './paperScenes';
import { audioCtx, audioState, onAudioState, silentStop, unlockAudio } from './sound';

export type Track = PaperScene | 'milio' | 'mida';
const PAPER: Partial<Record<Track, string>> = { banc: 'music/banc.mp3', assaig: 'music/assaig.mp3', bici: 'music/bici.mp3' };
const TRACKS: Partial<Record<Track, string>> = { ...PAPER, milio: 'music/milio.mp3', mida: 'music/mida.mp3' };
// Exact loop [start, length] in s. These files carry 150 ms of the loop on each side, so the silence an mp3 adds at its
// ends (and that iOS may not trim) never falls inside the loop. Without an entry the whole file loops.
const LOOP: Partial<Record<Track, [number, number]>> = { milio: [0.15, (64 * 60) / 112], mida: [0.15, (64 * 60) / 132] };
const VOL = 0.35, FADE = 0.7;
const KEY = 'somjoves-paper-music';

let cur: { scene: Track; src: AudioBufferSourceNode; gain: GainNode } | null = null;
let want: Track | null = null;
const raw = new Map<string, Promise<ArrayBuffer>>();
let decodedFor: AudioContext | null = null;
const decoded = new Map<string, Promise<AudioBuffer>>();

export const hasMusic = (scene: PaperScene) => !!TRACKS[scene];
export function musicMuted(): boolean { try { return localStorage.getItem(KEY) === 'off'; } catch { return false; } }

function fetchTrack(url: string): Promise<ArrayBuffer> {
  if (!raw.has(url)) {
    const p = fetch(url).then((r) => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.arrayBuffer(); });
    p.catch(() => raw.delete(url)); // let a later call retry
    raw.set(url, p);
  }
  return raw.get(url)!;
}
function decode(c: AudioContext, url: string): Promise<AudioBuffer> {
  if (decodedFor !== c) { decoded.clear(); decodedFor = c; }
  if (!decoded.has(url)) {
    const p = fetchTrack(url).then((b) => new Promise<AudioBuffer>((ok, ko) => c.decodeAudioData(b.slice(0), ok, ko)));
    p.catch(() => decoded.delete(url));
    decoded.set(url, p);
  }
  return decoded.get(url)!;
}
function fadeOut() {
  const c = audioCtx();
  if (!cur || !c) { cur = null; return; }
  const { src, gain } = cur, t = c.currentTime;
  try {
    gain.gain.cancelScheduledValues(t); gain.gain.setValueAtTime(gain.gain.value, t); gain.gain.linearRampToValueAtTime(0, t + FADE);
    src.stop(t + FADE + 0.05);
  } catch { /* ignore */ }
  cur = null;
}

/** Download the tracks while the player reads the rules, so the music starts at once. */
export function musicPreload(only?: Track) { if (!musicMuted()) (only ? [TRACKS[only]] : Object.values(PAPER)).forEach((u) => fetchTrack(u!).catch(() => {})); }

/** Call from the onClick of a real button (a tap): the only moment an iPhone lets the sound start. */
export function musicPrime() { if (!musicMuted()) unlockAudio(true); }

/** Play this scene's track (or fade out if it has none / music is muted). Safe to call repeatedly. */
export async function musicPlay(scene: Track | null) {
  want = scene;
  listen(!!scene);
  if (!scene || musicMuted() || !TRACKS[scene]) { fadeOut(); return; }
  fetchTrack(TRACKS[scene]!).catch(() => {});
  const c = audioCtx();
  if (!c || c.state !== 'running') return; // starts by itself once a tap unlocks the context (onAudioState below)
  if (cur?.scene === scene) return;
  let buf: AudioBuffer;
  try { buf = await decode(c, TRACKS[scene]!); } catch { return; }
  if (want !== scene || cur?.scene === scene || musicMuted() || c.state !== 'running') return; // changed while loading
  fadeOut();
  const src = c.createBufferSource(), gain = c.createGain();
  src.buffer = buf; src.loop = true; src.connect(gain).connect(c.destination);
  const t = c.currentTime; gain.gain.setValueAtTime(0, t); gain.gain.linearRampToValueAtTime(VOL, t + FADE);
  const loop = LOOP[scene];
  if (loop) { src.loopStart = loop[0]; src.loopEnd = loop[0] + loop[1]; }
  src.start(0, loop ? loop[0] : 0); cur = { scene, src, gain };
}
onAudioState(() => { if (want && audioState() === 'running') musicPlay(want); }); // also catches a scene change made while locked

// While music is wanted and the context isn't running, any touch tries to unlock it. Only a click is surely a tap;
// the end of a swipe works on Android / desktop and is ignored by iOS.
const onTap = () => { if (want && !musicMuted() && audioState() !== 'running') unlockAudio(true); };
const onWeak = () => { if (want && !musicMuted() && audioState() !== 'running') unlockAudio(false); };
let listening = false;
function listen(on: boolean) {
  if (on === listening || typeof document === 'undefined') return;
  listening = on;
  const set = (ev: string, fn: () => void) => (on ? document.addEventListener(ev, fn, true) : document.removeEventListener(ev, fn, true));
  set('click', onTap);
  ['touchend', 'pointerup', 'keydown'].forEach((ev) => set(ev, onWeak));
}
export function musicStop() { want = null; fadeOut(); listen(false); silentStop(); }
export function setMusicMuted(m: boolean) {
  try { localStorage.setItem(KEY, m ? 'off' : 'on'); } catch { /* ignore */ }
  if (m) { fadeOut(); return; }
  unlockAudio(true); // called from the 🔊 button's click
  musicPlay(want);
}
