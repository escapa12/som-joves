// iOS: Web Audio is muted by the silent switch unless the page's audio session is 'playback'.
// Safari 16.4+ has navigator.audioSession; older ones switch when an <audio> element plays, so loop a silent one.
// Must be called inside a user gesture (touchend / click), before any await.
let silentEl: HTMLAudioElement | null = null;
function silentWav(): string {
  const n = 800, b = new Uint8Array(44 + n), v = new DataView(b.buffer);
  const w = (o: number, t: string) => [...t].forEach((c, i) => (b[o + i] = c.charCodeAt(0)));
  w(0, 'RIFF'); v.setUint32(4, 36 + n, true); w(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true);
  v.setUint16(22, 1, true); v.setUint32(24, 8000, true); v.setUint32(28, 8000, true); v.setUint16(32, 1, true);
  v.setUint16(34, 8, true); w(36, 'data'); v.setUint32(40, n, true); b.fill(128, 44);
  return 'data:audio/wav;base64,' + btoa(String.fromCharCode(...b));
}
export function iosUnmute() {
  try { const s = (navigator as any).audioSession; if (s && s.type !== 'playback') s.type = 'playback'; } catch { /* ignore */ }
  try {
    if (!silentEl) { silentEl = new Audio(silentWav()); silentEl.loop = true; silentEl.setAttribute('playsinline', ''); }
    if (silentEl.paused) silentEl.play()?.catch(() => {});
  } catch { /* ignore */ }
}
export function iosUnmuteStop() { try { silentEl?.pause(); } catch { /* ignore */ } }
