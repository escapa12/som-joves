// #/formatgets/so — sound check for phones (iPhone silent switch etc.). Uses the SAME path as Tempo and La paperera.
import { useState } from 'preact/hooks';
import { iosUnmute, setPlaybackSession } from './iosAudio';

type Res = 'ok' | 'no' | null;

export function SoundTest() {
  const [log, setLog] = useState<string[]>([]);
  const [heard, setHeard] = useState<{ a: Res; b: Res }>({ a: null, b: null });
  const [copied, setCopied] = useState(false);
  const add = (s: string) => setLog((l) => [...l, s]);

  const testA = async () => { // Web Audio clicks, exactly like Tempo
    add('A · sessió: ' + setPlaybackSession());
    const p = iosUnmute();
    const AC = (window as any).AudioContext || (window as any).webkitAudioContext;
    if (!AC) { add('A · Web Audio no existeix'); return; }
    const c: AudioContext = new AC();
    add('A · context creat: ' + c.state);
    try { await p; add('A · àudio silenciós: sona'); } catch (e: any) { add('A · àudio silenciós: ERROR ' + (e?.name || e)); }
    try { await Promise.race([c.resume(), new Promise((r) => setTimeout(r, 1500))]); } catch (e: any) { add('A · resume ERROR ' + (e?.name || e)); }
    add('A · context: ' + c.state + ' · ' + c.sampleRate + ' Hz');
    const t0 = c.currentTime + 0.2;
    for (let k = 0; k < 4; k++) {
      const o = c.createOscillator(), g = c.createGain(), at = t0 + k * 0.5;
      o.type = 'square'; o.frequency.value = k ? 1100 : 1500;
      g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(0.35, at + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, at + 0.08);
      o.connect(g).connect(c.destination); o.start(at); o.stop(at + 0.1);
    }
    setTimeout(() => c.close().catch(() => {}), 3000);
  };
  const testB = async () => { // music file through Web Audio, like La paperera
    setPlaybackSession(); iosUnmute().catch(() => {});
    const AC = (window as any).AudioContext || (window as any).webkitAudioContext;
    const c: AudioContext = new AC();
    try { await c.resume(); } catch { /* ignore */ }
    add('B · context: ' + c.state);
    try {
      const buf = await fetch('music/banc.mp3').then((r) => r.arrayBuffer()).then((b) => new Promise<AudioBuffer>((ok, ko) => c.decodeAudioData(b, ok, ko)));
      const s = c.createBufferSource(), g = c.createGain(); g.gain.value = 0.5;
      s.buffer = buf; s.connect(g).connect(c.destination); s.start(); s.stop(c.currentTime + 4);
      add('B · música: ' + buf.duration.toFixed(1) + ' s, sonant 4 s');
      setTimeout(() => c.close().catch(() => {}), 4500);
    } catch (e: any) { add('B · música ERROR ' + (e?.name || e)); }
  };

  const report = [
    'PROVA DE SO',
    'A (ritme): ' + (heard.a === 'ok' ? 'SÍ' : heard.a === 'no' ? 'NO' : '?'),
    'B (música): ' + (heard.b === 'ok' ? 'SÍ' : heard.b === 'no' ? 'NO' : '?'),
    ...log,
    navigator.userAgent,
  ].join('\n');
  const yn = (k: 'a' | 'b') => (
    <div class="row" style={{ gap: '8px', justifyContent: 'center' }}>
      <span class="small">L'has sentit?</span>
      <button class={'btn' + (heard[k] === 'ok' ? ' primary' : '')} onClick={() => setHeard({ ...heard, [k]: 'ok' })}>Sí</button>
      <button class={'btn' + (heard[k] === 'no' ? ' primary' : '')} onClick={() => setHeard({ ...heard, [k]: 'no' })}>No</button>
    </div>
  );
  return (
    <div class="stack">
      <h2>🔊 Prova de so</h2>
      <p class="small muted" style={{ margin: 0 }}>Deixa el mòbil com el tens normalment (amb el silenci posat, si el sols tenir així) i el volum a mig.</p>
      <div class="card stack center-text">
        <button class="btn primary block" onClick={testA}>A · Prova el ritme (4 clics)</button>
        {yn('a')}
      </div>
      <div class="card stack center-text">
        <button class="btn primary block" onClick={testB}>B · Prova la música (4 s)</button>
        {yn('b')}
      </div>
      <div class="card stack tight">
        <pre class="small" style={{ whiteSpace: 'pre-wrap', margin: 0 }}>{report}</pre>
        <button class="btn block" onClick={() => { navigator.clipboard?.writeText(report).then(() => setCopied(true)).catch(() => {}); }}>{copied ? 'Copiat ✓' : '📋 Copia el resultat'}</button>
      </div>
    </div>
  );
}
