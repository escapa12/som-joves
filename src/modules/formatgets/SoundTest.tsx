// #/formatgets/so — sound check for phones. Each test uses the SAME code path as the real game, so a «Sí» here means
// the game will sound, and a «No» comes with what to do (see sound.ts for the iPhone rules behind it).
import { useState } from 'preact/hooks';
import { audioCtx, isIOS, isStandalone, prepareSession, unlockAudio } from './sound';

declare const __BUILD__: string;
const BUILD = typeof __BUILD__ === 'string' ? __BUILD__ : 'dev';

type Res = 'ok' | 'no' | null;
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const appUrl = () => location.origin + location.pathname; // no hash: never leaks a join code

export function SoundTest() {
  const [log, setLog] = useState<string[]>([]);
  const [heard, setHeard] = useState<{ a: Res; b: Res; c: Res }>({ a: null, b: null, c: null });
  const [copied, setCopied] = useState('');
  const add = (s: string) => setLog((l) => [...l, s]);

  const testA = async () => { // Web Audio clicks on a fresh context, exactly like the Ritme game
    add('A · sessió: ' + prepareSession());
    const AC = (window as any).AudioContext || (window as any).webkitAudioContext;
    if (!AC) { add('A · Web Audio no existeix'); return; }
    let c: AudioContext;
    try { c = new AC(); } catch (e: any) { add('A · no es pot crear: ' + (e?.name || e)); return; }
    add('A · context creat: ' + c.state);
    try { await Promise.race([c.resume(), wait(1500)]); } catch (e: any) { add('A · resume ERROR ' + (e?.name || e)); }
    if (c.state !== 'running') { try { await Promise.race([c.resume(), wait(1000)]); } catch { /* ignore */ } }
    add('A · context: ' + c.state + ' · ' + c.sampleRate + ' Hz');
    if (c.state !== 'running') { add('A · EL SO NO ARRENCA'); c.close().catch(() => {}); return; }
    const t0 = c.currentTime + 0.2;
    for (let k = 0; k < 4; k++) {
      const o = c.createOscillator(), g = c.createGain(), at = t0 + k * 0.5;
      o.type = 'square'; o.frequency.value = k ? 1100 : 1500;
      g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(0.35, at + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, at + 0.08);
      o.connect(g).connect(c.destination); o.start(at); o.stop(at + 0.1);
    }
    const before = c.currentTime; await wait(600);
    add('A · rellotge: ' + (c.currentTime - before > 0.3 ? 'avança' : 'ATURAT'));
    setTimeout(() => c.close().catch(() => {}), 2500);
  };
  const testB = async () => { // music through the shared context, like La paperera
    const c = unlockAudio(true);
    if (!c) { add('B · Web Audio no existeix'); return; }
    add('B · context: ' + c.state);
    for (let k = 0; k < 25 && c.state !== 'running'; k++) await wait(100);
    add('B · després del toc: ' + c.state);
    if (c.state !== 'running') { add('B · EL SO NO ARRENCA'); return; }
    try {
      const buf = await fetch('music/banc.mp3').then((r) => r.arrayBuffer()).then((b) => new Promise<AudioBuffer>((ok, ko) => c.decodeAudioData(b, ok, ko)));
      const s = c.createBufferSource(), g = c.createGain(); g.gain.value = 0.5;
      s.buffer = buf; s.connect(g).connect(c.destination); s.start(); s.stop(c.currentTime + 4);
      add('B · música: ' + buf.duration.toFixed(1) + ' s, sonant 4 s');
    } catch (e: any) { add('B · música ERROR ' + (e?.name || e)); }
  };
  const testC = async () => { // a plain <audio> element: if even this is silent, the phone (not the game) is the problem
    prepareSession();
    const el = new Audio('music/banc.mp3');
    el.setAttribute('playsinline', '');
    try { await el.play(); add('C · <audio>: play acceptat'); } catch (e: any) { add('C · <audio> ERROR ' + (e?.name || e)); return; }
    await wait(1500);
    add('C · <audio>: ' + (el.currentTime > 0.5 ? 'avança (' + el.currentTime.toFixed(1) + ' s)' : 'ATURAT (' + el.currentTime.toFixed(2) + ' s)'));
    setTimeout(() => { try { el.pause(); } catch { /* ignore */ } }, 2500);
  };

  const yn = (r: Res) => (r === 'ok' ? 'SÍ' : r === 'no' ? 'NO' : '?');
  const env = `${isIOS() ? 'iPhone/iPad' : 'no iOS'} · ${isStandalone() ? 'icona de pantalla d\'inici' : 'navegador'} · sessió ${String((navigator as any).audioSession?.type ?? 'no suportada')}`;
  const report = [
    'PROVA DE SO · versió ' + BUILD,
    env,
    `A (ritme): ${yn(heard.a)} · B (música): ${yn(heard.b)} · C (àudio normal): ${yn(heard.c)}`,
    ...log,
    'context compartit: ' + (audioCtx()?.state ?? 'cap'),
    navigator.userAgent,
  ].join('\n');
  const anyNo = heard.a === 'no' || heard.b === 'no' || heard.c === 'no';
  const allOk = heard.a === 'ok' && heard.b === 'ok' && heard.c === 'ok';
  const copy = (what: string, text: string) => { navigator.clipboard?.writeText(text).then(() => setCopied(what)).catch(() => {}); };
  const row = (k: 'a' | 'b' | 'c', label: string, run: () => void) => (
    <div class="card stack center-text">
      <button class="btn primary block" onClick={run}>{label}</button>
      <div class="row" style={{ gap: '8px', justifyContent: 'center', alignItems: 'center' }}>
        <span class="small">L'has sentit?</span>
        <button class={'btn small' + (heard[k] === 'ok' ? ' primary' : '')} onClick={() => setHeard({ ...heard, [k]: 'ok' })}>Sí</button>
        <button class={'btn small' + (heard[k] === 'no' ? ' primary' : '')} onClick={() => setHeard({ ...heard, [k]: 'no' })}>No</button>
      </div>
    </div>
  );
  return (
    <div class="page">
      <div class="stack">
        <h2 style={{ margin: 0 }}>🔊 Prova de so</h2>
        <p class="small muted" style={{ margin: 0 }}>Deixa el mòbil com el portes sempre (amb el silenci posat, si el sols tenir així), puja el volum a mig i fes les tres proves.</p>
        {row('a', 'A · Ritme (4 clics)', testA)}
        {row('b', 'B · Música del joc (4 s)', testB)}
        {row('c', 'C · Àudio normal (4 s)', testC)}
        {allOk && <div class="card center-text"><b>✅ Tot bé: el joc sonarà en aquest mòbil.</b></div>}
        {anyNo && (
          <div class="tv-warn">
            <b>Què pots fer</b>
            {isIOS() && isStandalone() ? (
              <>
                <span class="small">Has obert el joc des de la icona de la pantalla d'inici. En alguns iPhones això deixa les webs sense so (és un error d'iOS, no del joc).</span>
                <span class="small"><b>1.</b> Obre el joc a Safari amb aquest enllaç: allà sí que sona. Hi hauràs d'entrar un cop amb el codi del grup i el teu PIN.</span>
                <button class="btn small" onClick={() => copy('url', appUrl())}>{copied === 'url' ? 'Enllaç copiat ✓' : '🔗 Copia l\'enllaç del joc'}</button>
                <span class="small"><b>2.</b> Per arreglar-ho del tot, actualitza l'iPhone: Configuració → General → Actualització de programari.</span>
              </>
            ) : isIOS() ? (
              <>
                <span class="small"><b>1.</b> Mentre sona una prova, puja el volum amb els botons del lateral (si no sona res, aquests botons mouen el volum del timbre i no el de la música).</span>
                <span class="small"><b>2.</b> Si tens uns auriculars Bluetooth connectats, el so surt per allà.</span>
                <span class="small"><b>3.</b> Tanca el joc del tot, torna'l a obrir i repeteix la prova.</span>
              </>
            ) : (
              <span class="small">Puja el volum de multimèdia (no el de trucades), tanca el joc del tot i torna'l a obrir.</span>
            )}
            <span class="small">Si segueix igual, envia el resultat de sota a l'Escarpa.</span>
          </div>
        )}
        <div class="card stack tight">
          <pre class="small" style={{ whiteSpace: 'pre-wrap', wordBreak: 'break-word', margin: 0 }}>{report}</pre>
          <div class="row" style={{ gap: '8px' }}>
            <button class="btn small grow" onClick={() => copy('rep', report)}>{copied === 'rep' ? 'Copiat ✓' : '📋 Copia el resultat'}</button>
            <a class="btn small grow" href={'https://wa.me/?text=' + encodeURIComponent(report)} target="_blank" rel="noopener">💬 Envia per WhatsApp</a>
          </div>
        </div>
        <a class="small muted center-text" href="#/formatgets">← Torna a Seny i Rauxa</a>
      </div>
    </div>
  );
}
