// iOS: Web Audio is muted by the silent switch unless the page's audio session is 'playback'.
// Safari 16.4+ has navigator.audioSession; older ones switch to 'playback' while an <audio> element plays,
// so loop a silent mp3 (a real file: iOS refuses some data-URI WAVs). Call inside a tap/click, before any await,
// and BEFORE creating the AudioContext.
let silentEl: HTMLAudioElement | null = null;
const BASE = ((import.meta as any).env?.BASE_URL as string | undefined) ?? '/';

export function setPlaybackSession(): string {
  try {
    const s = (navigator as any).audioSession;
    if (!s) return 'no suportat';
    if (s.type !== 'playback') s.type = 'playback';
    return s.type;
  } catch (e) { return 'error: ' + String(e); }
}
/** Returns the play() promise (for diagnostics); never throws. */
export function iosUnmute(): Promise<void> {
  setPlaybackSession();
  try {
    if (!silentEl) {
      silentEl = new Audio(BASE + 'silence.mp3');
      silentEl.loop = true; silentEl.preload = 'auto';
      silentEl.setAttribute('playsinline', ''); silentEl.setAttribute('webkit-playsinline', '');
    }
    if (!silentEl.paused) return Promise.resolve();
    const p = silentEl.play();
    return p ? p.catch((e) => { throw e; }) : Promise.resolve();
  } catch (e) { return Promise.reject(e); }
}
export function iosUnmuteStop() { try { silentEl?.pause(); } catch { /* ignore */ } }
