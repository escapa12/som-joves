// Shared audio plumbing: one AudioContext for the background music + everything an iPhone needs before it lets a web
// page make sound. The iOS rules this file exists for (checked against WebKit's bug tracker, Dec 2026):
//
// 1. Sound may only START inside a tap: a click, or a touchend WITHOUT finger movement. The touchend / pointerup of
//    a swipe does not count (webkit.org/b/212117), and neither do pointerdown / touchstart. Chrome/Android only
//    wants one earlier interaction with the page, so there a late resume() just works. → unlock in a button's onClick.
// 2. Web Audio obeys the silent switch unless the page's audio session is 'playback' (navigator.audioSession,
//    iOS 17+). Older iOS only switches while an <audio> element plays → loop a silent one there.
// 3. Home-screen web apps: some iOS 26 builds leave audio dead after the first launch (b/291892, b/295518):
//    resume() never settles and even <audio> is silent. No fix from code → detect it ('broken') and tell the player.
import { useEffect, useState } from 'preact/hooks';

export type AudioState = 'off' | 'locked' | 'running' | 'broken';

let ctx: AudioContext | null = null;
let broken = false;
let watch: any = 0;
const subs = new Set<() => void>();
const emit = () => subs.forEach((f) => { try { f(); } catch { /* ignore */ } });

const ua = () => (typeof navigator === 'undefined' ? '' : navigator.userAgent);
export const isIOS = () => /iP(hone|ad|od)/.test(ua()) || (typeof navigator !== 'undefined' && navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
export const isStandalone = () => {
  try { return (navigator as any).standalone === true || matchMedia('(display-mode: standalone)').matches; } catch { return false; }
};

/** The context that plays the music (null until the first unlock). */
export const audioCtx = () => ctx;
export function audioState(): AudioState {
  if (!ctx) return 'off';
  if (ctx.state === 'running') return 'running';
  return broken ? 'broken' : 'locked';
}
export function onAudioState(cb: () => void): () => void { subs.add(cb); return () => { subs.delete(cb); }; }
export function useAudioState(): AudioState {
  const [s, set] = useState(audioState());
  useEffect(() => { set(audioState()); return onAudioState(() => set(audioState())); }, []);
  return s;
}

// ── audio session (silent switch) ──
/** Ask iOS to treat the page as media ('playback': ignores the silent switch, uses the media volume). */
export function setPlaybackSession(): string {
  try {
    const s = (navigator as any).audioSession;
    if (!s) return 'no suportat';
    if (s.type !== 'playback') s.type = 'playback';
    return String(s.type);
  } catch (e) { return 'error: ' + String(e); }
}
// iOS < 17: no (working) audioSession; the session only becomes 'playback' while an <audio> element plays.
function needsSilentEl(): boolean {
  if (!isIOS()) return false;
  const m = /OS (\d+)_/.exec(ua());
  return !(navigator as any).audioSession || (m ? Number(m[1]) < 17 : false);
}
let silentEl: HTMLAudioElement | null = null;
const BASE = ((import.meta as any).env?.BASE_URL as string | undefined) ?? './';
function silentPlay() {
  try {
    if (!silentEl) {
      silentEl = new Audio(BASE + 'silence.mp3'); // 1 s, 44.1 kHz stereo: a low-quality file degrades what Web Audio outputs
      silentEl.loop = true; silentEl.preload = 'auto';
      silentEl.setAttribute('playsinline', ''); silentEl.setAttribute('x-webkit-airplay', 'deny');
    }
    if (silentEl.paused) silentEl.play()?.catch(() => {});
  } catch { /* ignore */ }
}
/** Stop the old-iOS helper (call when no sound is needed any more). */
export function silentStop() { try { silentEl?.pause(); } catch { /* ignore */ } }

/** Session + old-iOS helper. Call synchronously inside a tap, BEFORE creating / resuming an AudioContext. */
export function prepareSession(): string {
  const t = setPlaybackSession();
  if (needsSilentEl()) silentPlay();
  return t;
}

let hooked = false;
function hook() {
  if (hooked || typeof document === 'undefined') return;
  hooked = true;
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { silentStop(); return; }
    // back from another app: iOS leaves the context 'interrupted'. Try (Android resumes; iOS wants a tap) and repaint.
    if (ctx && ctx.state !== 'running') ctx.resume().catch(() => {});
    emit();
  });
}

/**
 * Create / resume the shared context. Call synchronously inside a touch handler (before any await).
 * `tap` = this is certainly a real tap (a click): if the context still isn't running a moment later, audio is broken
 * on this device (rule 3) and the UI can say so. Swipe ends call it with tap = false: they are allowed to fail.
 */
export function unlockAudio(tap = false): AudioContext | null {
  prepareSession();
  if (!ctx || ctx.state === 'closed') {
    const AC = (window as any).AudioContext || (window as any).webkitAudioContext;
    try { ctx = AC ? new AC() : null; } catch { ctx = null; }
    if (!ctx) return null;
    const c = ctx;
    c.addEventListener('statechange', () => { if (c.state === 'running') { broken = false; clearTimeout(watch); } emit(); });
    hook();
  }
  const c = ctx;
  if (c.state !== 'running') {
    try { const o = c.createOscillator(), g = c.createGain(); g.gain.value = 0; o.connect(g).connect(c.destination); o.start(); o.stop(c.currentTime + 0.05); } catch { /* ignore */ }
    c.resume().then(() => { if (c.state === 'running') { broken = false; clearTimeout(watch); } emit(); }, () => {});
    if (tap) {
      clearTimeout(watch);
      watch = setTimeout(() => { if (ctx === c && c.state !== 'running') { broken = true; emit(); } }, 2500);
    }
  }
  emit();
  return c;
}
