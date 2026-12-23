// #/formatgets/veu — voice test: can the app tell which name is sung on each beat? Decides if the «sing the names» game can score itself.
// Nothing is uploaded: the takes live in memory and only the text summary is copied by the player.
import { useEffect, useRef, useState } from 'preact/hooks';
import { api, getState } from '../../core/store';
import { Avatar, Header } from '../../ui/components';
import { isIOS, isStandalone, setPlaybackSession } from './sound';
import { crossed, judge, learn, listen, to16k, type Heard, type Sample } from './voice';

declare const __BUILD__: string;
const WORDS = [{ say: 'Willy', nick: 'WillyBux' }, { say: 'Marqui', nick: 'Markina' }, { say: 'Pere', nick: 'Pere3' }, { say: 'Roc', nick: 'Roc' }, { say: 'Pol', nick: 'DjNovita' }, { say: 'Pau', nick: 'Fletxa Bava' }];
const BPM = 103, B = 60 / BPM, BAR = 4;
const face = (w: number) => getState().data.members.find((m) => m.nickname === WORDS[w].nick);

/** One beat to sing. show = the face, and always the name to sing; text = the name written under it (a false friend if it's another one); red = the lie is marked. */
interface Cell { beat: number; show: number; text: number; red?: boolean }
interface Plan { cells: Cell[]; rows: Cell[][]; rests: number[]; beats: number }
/** Rows of n beats with a 4-beat break before each one (the new row is already on screen: time to read it). */
function layout(rows: Omit<Cell, 'beat'>[][]): Plan {
  const out: Plan = { cells: [], rows: [], rests: [], beats: 0 };
  let b = BAR;
  for (const r of rows) {
    const l = r.map((c, k) => ({ ...c, beat: b + k }));
    out.rows.push(l); out.cells.push(...l); b += r.length;
    for (let k = 1; k < BAR; k++) out.rests.push(b + k);
    b += BAR;
  }
  out.beats = b;
  return out;
}
const plain = (l: number[]) => l.map((w) => ({ show: w, text: w }));
const TRAIN = () => layout(WORDS.map((_, w) => plain([w, w, w, w])));
const mix = <T,>(l: T[]): T[] => { const a = [...l]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
/** Six levels (Arnau, 2026-12-23): 4 + 4 · 2 + 2 + 2 + 2 · one by one · 3 wrong names in red · 4 and 5 wrong names, not marked. The face always rules. */
function round(): Plan {
  const n = WORDS.length, a = mix(WORDS.map((_, w) => w)), b = [...a.slice(2), ...a.slice(0, 2)];
  const any = () => { const r: number[] = []; while (r.length < 8) { const w = Math.floor(Math.random() * n); if (w !== r[r.length - 1]) r.push(w); } return r; };
  const lies = (many: number, red: boolean) => {
    const bad = mix([0, 1, 2, 3, 4, 5, 6, 7]).slice(0, many);
    return any().map((show, k) => (bad.includes(k) ? { show, text: (show + 1 + Math.floor(Math.random() * (n - 1))) % n, red } : { show, text: show }));
  };
  return layout([plain([a[0], a[0], a[0], a[0], a[1], a[1], a[1], a[1]]), plain([b[0], b[0], b[1], b[1], b[2], b[2], b[3], b[3]]), plain(any()), lies(3, true), lies(4, false), lies(5, false)]);
}

// ── sound: a small drum loop (kick, clap and hi-hat: it stays out of the voice's frequencies) and raw recording ──
function groove(c: AudioContext, t0: number, beats: number, loud: number): () => void {
  const out = c.createGain(); out.gain.value = loud; out.connect(c.destination);
  const nb = c.createBuffer(1, c.sampleRate * 0.2, c.sampleRate), d = nb.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const env = (at: number, v: number, len: number) => { const g = c.createGain(); g.gain.setValueAtTime(v, at); g.gain.exponentialRampToValueAtTime(0.001, at + len); g.connect(out); return g; };
  const tone = (at: number, f0: number, f1: number, v: number, len: number, type: OscillatorType = 'sine') => { const o = c.createOscillator(); o.type = type; o.frequency.setValueAtTime(f0, at); o.frequency.exponentialRampToValueAtTime(f1, at + len * 0.6); o.connect(env(at, v, len)); o.start(at); o.stop(at + len); };
  const hiss = (at: number, freq: number, v: number, len: number) => { const s = c.createBufferSource(), f = c.createBiquadFilter(); s.buffer = nb; f.type = 'highpass'; f.frequency.value = freq; s.connect(f).connect(env(at, v, len)); s.start(at); s.stop(at + len); };
  const bass = [55, 55, 65.4, 49];
  for (let b = 0; b < beats; b++) {
    const at = t0 + b * B;
    if (b < BAR) { tone(at, b ? 1000 : 1500, b ? 1000 : 1500, 0.3, 0.07, 'square'); continue; } // count-in
    tone(at, 150, 48, 0.9, 0.2);
    tone(at + B / 2, bass[Math.floor(b / 4) % 4] * 2, bass[Math.floor(b / 4) % 4] * 2, 0.35, B * 0.4, 'triangle');
    if (b % 2) hiss(at, 5000, 0.3, 0.1);
    hiss(at + B / 2, 8000, 0.18, 0.05);
  }
  return () => { try { out.disconnect(); } catch { /* ignore */ } };
}
const WORKLET = `registerProcessor('tap',class extends AudioWorkletProcessor{process(i){const x=i[0]&&i[0][0];if(x)this.port.postMessage([currentFrame,x.slice(0)]);return true}})`;
/** Records the microphone sample by sample on the context's own clock, so every beat can be found in it. */
async function tap(c: AudioContext, stream: MediaStream, sink: (frame: number, x: Float32Array) => void): Promise<() => void> {
  const src = c.createMediaStreamSource(stream), mute = c.createGain(); mute.gain.value = 0; mute.connect(c.destination);
  let node: AudioNode;
  try {
    const url = URL.createObjectURL(new Blob([WORKLET], { type: 'text/javascript' }));
    await c.audioWorklet.addModule(url); URL.revokeObjectURL(url);
    const w = new AudioWorkletNode(c, 'tap'); w.port.onmessage = (e) => sink(e.data[0], e.data[1]); node = w;
  } catch { // old phones, or pages that can't load worklets
    const p = c.createScriptProcessor(2048, 1, 1); p.onaudioprocess = (e) => sink(Math.round(e.playbackTime * c.sampleRate) - 2048, e.inputBuffer.getChannelData(0).slice(0)); node = p;
  }
  src.connect(node).connect(mute);
  return () => { try { src.disconnect(); node.disconnect(); mute.disconnect(); } catch { /* ignore */ } };
}
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

interface Take { x: Float32Array; lag: number }
interface Row { c: Cell; h: Heard; /** what was really sung, once checked */ real: number | null }

interface Score { phones: boolean; right: number; of: number; unfair: number; good: number; /** wrong names the app would have caught, had the face been another one */ caught: number; other: number; /** silent beats where it heard somebody */ ghosts: number; rests: number; /** real mistakes, and how many said the wrong name written there */ slips: number; fooled: number; lag: number; snr: number; retry: number; conf: string }
const name = (w: number) => (w < 0 ? 'res' : WORDS[w].say);
/** Both takes in one WAV (training, then round); what had to be sung travels in an extra chunk that players ignore. */
function wav(parts: Float32Array[], plan: unknown): Blob {
  let t = JSON.stringify(plan); while (t.length % 4) t += ' ';
  const n = parts.reduce((q, x) => q + x.length, 0), v = new DataView(new ArrayBuffer(52 + t.length + n * 2));
  const str = (o: number, x: string) => { for (let i = 0; i < x.length; i++) v.setUint8(o + i, x.charCodeAt(i)); };
  str(0, 'RIFF'); v.setUint32(4, v.byteLength - 8, true); str(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, 16000, true); v.setUint32(28, 32000, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
  str(36, 'plan'); v.setUint32(40, t.length, true); str(44, t);
  let o = 44 + t.length; str(o, 'data'); v.setUint32(o + 4, n * 2, true); o += 8;
  for (const x of parts) for (const y of x) { v.setInt16(o, Math.max(-1, Math.min(1, y)) * 32767, true); o += 2; }
  return new Blob([v.buffer], { type: 'audio/wav' });
}

export function VoicePage() {
  const [step, setStep] = useState<'intro' | 'train' | 'trained' | 'sing' | 'check' | 'end'>('intro');
  const [phones, setPhones] = useState(true);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [plan, setPlan] = useState<Plan | null>(null);
  const [beat, setBeat] = useState(-1);
  const [level, setLevel] = useState(0);
  const [bad, setBad] = useState<number[]>([]);
  const [rows, setRows] = useState<Row[]>([]);
  const [scores, setScores] = useState<Score[]>([]);
  const [copied, setCopied] = useState('');
  const [sel, setSel] = useState(-1); // face being checked
  const [heard, setHeard] = useState(-1); // face sounding now
  const g = useRef({ c: null as AudioContext | null, stream: null as MediaStream | null, samples: [] as Sample[], train: null as Float32Array | null, take: null as Take | null, retry: 0, run: 0, done: false, ghosts: 0, rests: 0, snr: 0, stop: null as null | (() => void), src: null as AudioBufferSourceNode | null }).current;

  const release = () => {
    g.run++; g.stop?.(); g.stop = null;
    g.stream?.getTracks().forEach((t) => t.stop()); g.stream = null;
    g.c?.close().catch(() => {}); g.c = null;
    setPlaybackSession(); // back to normal for the rest of the games
  };
  useEffect(() => release, []);

  const open = async (): Promise<AudioContext> => {
    if (g.c && g.stream?.active) { if (g.c.state !== 'running') await Promise.race([g.c.resume(), wait(1500)]); return g.c; }
    if (!navigator.mediaDevices?.getUserMedia) throw new Error('mic');
    try { const s = (navigator as any).audioSession; if (s) s.type = 'play-and-record'; } catch { /* older iOS */ } // 'playback' blocks the microphone
    g.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: !phones, noiseSuppression: false, autoGainControl: false } });
    const AC = (window as any).AudioContext || (window as any).webkitAudioContext; // after the microphone: iOS changes the sample rate when it opens
    const c: AudioContext = new AC(); g.c = c;
    await Promise.race([c.resume(), wait(1500)]);
    if (c.state !== 'running') throw new Error('so');
    return c;
  };

  /** Plays the beat, moves the highlight and returns the take (16 kHz, starting at beat 0). null = stopped or failed. */
  const record = async (p: Plan, on: 'train' | 'sing'): Promise<Float32Array | null> => {
    setErr(''); setBusy(true);
    const run = ++g.run;
    try {
      const c = await open();
      const blocks: [number, Float32Array][] = [];
      let peak = 0;
      const off = await tap(c, g.stream!, (f, x) => { blocks.push([f, x]); let s = 0; for (const v of x) s += v * v; peak = Math.max(peak * 0.9, Math.sqrt(s / x.length)); });
      if (run !== g.run) { off(); return null; }
      setPlan(p); setBeat(-1); setStep(on); window.scrollTo(0, 0);
      const t0 = c.currentTime + 0.35, end = t0 + p.beats * B, mute = groove(c, t0, p.beats, phones ? 0.55 : 0.4);
      g.stop = () => { mute(); off(); };
      const late = (c as any).outputLatency || c.baseLatency || 0;
      while (c.currentTime < end) {
        if (run !== g.run) return null;
        if (c.state !== 'running' || document.hidden) throw new Error('tall');
        setBeat(Math.floor((c.currentTime - late - t0) / B)); setLevel(peak);
        await wait(25);
      }
      g.stop(); g.stop = null;
      const x = new Float32Array(Math.ceil((p.beats * B + 0.5) * c.sampleRate)), f0 = Math.round(t0 * c.sampleRate);
      let got = 0;
      for (const [f, b] of blocks) for (let i = 0; i < b.length; i++) { const k = f - f0 + i; if (k >= 0 && k < x.length) { x[k] = b[i]; got++; } }
      if (got < x.length * 0.8) throw new Error('buit');
      let max = 0; for (const v of x) max = Math.max(max, Math.abs(v));
      if (max < 0.002) throw new Error('mut');
      return to16k(x, c.sampleRate);
    } catch (e: any) {
      const m = e?.name === 'NotAllowedError' ? 'No tinc permís per fer servir el micròfon. Activa\'l per a aquesta pàgina i torna-hi. A l\'app mòbil de Claude no funciona: obre la pàgina al navegador.'
        : e?.name === 'NotFoundError' || e?.message === 'mic' ? 'Aquest dispositiu o navegador no deixa gravar des d\'aquí.'
          : e?.message === 'so' ? 'El so no arrenca. Torna a tocar el botó; si no, prova-ho a Safari o Chrome.'
            : e?.message === 'tall' ? 'S\'ha tallat el so a mitja gravació. Torna-hi sense sortir de la pàgina.'
              : e?.message === 'mut' ? 'No he sentit res. Mira si el micròfon està tapat o silenciat.' : `No s'ha pogut gravar (${e?.message || e?.name || e}).`;
      release(); setErr(m); setStep(on === 'train' ? (g.samples.length ? 'trained' : 'intro') : 'trained');
      return null;
    } finally { setBusy(false); }
  };

  const train = async () => {
    const p = TRAIN(), x = await record(p, 'train');
    if (!x) return;
    const r = learn(x, p.cells.map((c) => ({ t: c.beat * B, word: c.show })), p.rests.map((b) => b * B), B, WORDS.length);
    if (r.bad.length) g.retry++;
    g.train = x; g.samples = r.samples; setBad(r.bad); setStep('trained');
  };
  const sing = async () => {
    const p = round(), x = await record(p, 'sing');
    if (!x) return;
    const r = listen(x, p.cells.map((c) => c.beat * B), p.rests.map((b) => b * B), B);
    g.ghosts = r.ghosts; g.rests = p.rests.length;
    g.done = false; g.take = { x, lag: r.lag }; g.snr = r.lv.voice - r.lv.bg;
    const h = judge(r.words, g.samples, WORDS.length, p.cells.map((c) => c.show), p.cells.map((c) => c.text));
    const l = p.cells.map((c, i) => ({ c, h: h[i], real: h[i].heard === c.show ? c.show : null }));
    setRows(l); setSel(-1); setStep('check'); window.scrollTo(0, 0);
  };
  /** Listen to the faces a…b of the take, lighting up each one as it sounds. */
  const play = (a: number, b: number) => {
    const c = g.c, t = g.take; if (!c || !t) return;
    if (c.state !== 'running') c.resume().catch(() => {});
    try { g.src?.stop(); } catch { /* already over */ }
    const at = (i: number) => rows[i].c.beat * B + t.lag, from = Math.max(0, at(a) - 0.1);
    const x = t.x.slice(Math.round(from * 16000), Math.round((at(b) + B + 0.05) * 16000)); let max = 0.01; for (const v of x) max = Math.max(max, Math.abs(v));
    const buf = c.createBuffer(1, Math.max(1, x.length), 16000); buf.getChannelData(0).set(x.map((v) => (v / max) * 0.9));
    const s = c.createBufferSource(); s.buffer = buf; s.connect(c.destination); s.start(); g.src = s;
    const t0 = c.currentTime; let id = 0;
    const tick = () => { const now = from + c.currentTime - t0; let k = a; while (k < b && at(k + 1) <= now) k++; setHeard(k); id = requestAnimationFrame(tick); };
    tick(); s.onended = () => { cancelAnimationFrame(id); if (g.src === s) setHeard(-1); };
  };
  const pick = (i: number) => { setSel(i); play(i, i); };
  /** What was really sung at face i; then on to the next one still open. */
  const settle = (i: number, real: number) => {
    const l = rows.map((q, k) => (k === i ? { ...q, real } : q)); setRows(l);
    const open = (k: number) => l[k].real === null, next = l.map((_, k) => k).filter(open);
    const to = next.find((k) => k > i) ?? next[0] ?? -1;
    if (rows[i].real !== null) return; // changing an answer: stay here
    if (to < 0) { setSel(-1); return; }
    pick(to); setTimeout(() => document.getElementById('voc-' + to)?.scrollIntoView({ block: 'center', behavior: 'smooth' }), 60);
  };
  const save = () => {
    if (!g.train || !g.take) return;
    const plan = { phones, bpm: BPM, words: WORDS.map((w) => w.say), train: g.train.length, ua: navigator.userAgent, round: rows.map((q) => [q.c.beat, q.c.show, q.h.heard, q.real, q.c.text]) };
    const a = document.createElement('a'); a.href = URL.createObjectURL(wav([g.train, g.take.x], plan)); a.download = `prova-de-veu-${phones ? 'auriculars' : 'altaveu'}.wav`; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  };
  const finish = (l: Row[]) => {
    const s: Score = { phones, right: 0, of: l.length, unfair: 0, good: 0, caught: 0, other: 0, ghosts: g.ghosts, rests: g.rests, slips: 0, fooled: 0, lag: Math.round((g.take?.lag ?? 0) * 1000), snr: Math.round(g.snr), retry: g.retry, conf: '' };
    const conf: string[] = [];
    for (const { c, h, real } of l) {
      if (h.heard === real) s.right++; else conf.push(`${name(real!)}→${name(h.heard)}`);
      if (real === c.show) { s.good++; if (!h.ok) s.unfair++; } else { s.slips++; if (real === c.text) s.fooled++; }
      WORDS.forEach((_, w) => { if (real! >= 0 && w !== real) { s.other++; if (crossed(h.score, w)) s.caught++; } });
    }
    s.conf = conf.join(', ');
    setScores((q) => [...(g.done ? q.slice(0, -1) : q), s]); g.done = true; setCopied(''); setStep('end'); window.scrollTo(0, 0);
  };
  const ua = navigator.userAgent, phone = /iPhone OS ([\d_]+)/.exec(ua)?.[1].replace(/_/g, '.') ?? /Android ([\d.]+)/.exec(ua)?.[1] ?? '';
  const pc = (a: number, b: number) => (b ? Math.round((a / b) * 100) : 0);
  const report = () => [`Prova de veu · ${getState().data.members.find((m) => m.id === getState().meId)?.nickname ?? '?'} · ${isIOS() ? 'iPhone' : /Android/.test(ua) ? 'Android' : 'ordinador'} ${phone}${isStandalone() ? ' (app)' : ''} · ${typeof __BUILD__ === 'string' ? __BUILD__ : 'dev'}`,
    ...scores.map((s) => `${s.phones ? '🎧 amb auriculars' : '🔊 sense auriculars'}: ${s.right}/${s.of} noms (${Math.round((s.right / s.of) * 100)} %) · creus injustes ${s.unfair}/${s.good} · errors caçats ${pc(s.caught, s.other)} % · silencis amb veu ${s.ghosts}/${s.rests} · errors teus ${s.slips} (${s.fooled} pel nom escrit) · retard ${s.lag} ms · veu +${s.snr} dB${s.retry ? ` · repeticions ${s.retry}` : ''}${s.conf ? ` · confon: ${s.conf}` : ''}`)].join('\n');
  const copy = async () => { try { await navigator.clipboard.writeText(report()); setCopied('Copiat! Enganxa-ho a l\'Arnau ✅'); } catch { setCopied('No s\'ha pogut copiar: fes-ne una captura.'); } };

  const switchTo = (p: boolean) => { release(); g.samples = []; g.train = null; g.take = null; g.retry = 0; setPhones(p); setBad([]); setStep('intro'); window.scrollTo(0, 0); };
  const left = rows.filter((q) => q.real === null).length, s = scores[scores.length - 1], p = s ? Math.round((s.right / s.of) * 100) : 0;
  // the row on screen: during the break, already the next one
  const now = plan ? Math.min(plan.rows.length - 1, Math.max(0, plan.rows.findIndex((r) => beat < r[r.length - 1].beat + 1))) : 0;
  /** The round as it was sung: under each face, what was written and what the app heard. */
  const review = (edit: boolean) => plan!.rows.map((_, r) => (
    <div class="card stack tight">
      <div class="row small-gap"><b class="grow">Fila {r + 1}</b><button class="btn small" onClick={() => play(r * 8, r * 8 + 7)}>▶️ Escoltar la fila</button></div>
      <div class="voc-rev">{rows.slice(r * 8, r * 8 + 8).map((q, k) => {
        const i = r * 8 + k, st = q.real === null ? 'open' : q.h.heard === q.real ? 'ok' : 'ko';
        return (
          <button id={'voc-' + i} class={st + (sel === i ? ' sel' : '') + (heard === i ? ' on' : '')} aria-label={`Fila ${r + 1}, cara ${k + 1}: tocava ${name(q.c.show)}, l'app ha sentit ${name(q.h.heard)}`} onClick={() => (edit ? pick(i) : play(i, i))}>
            <i>{st === 'open' ? '?' : st === 'ok' ? '✓' : '✗'}</i>
            <Avatar m={face(q.c.show)} size={40} />
            <small>Tocava</small><b>{name(q.c.show)}</b>
            {q.c.text !== q.c.show && <><small>Hi posava</small><b class="voc-red">{WORDS[q.c.text].say}</b></>}
            <small>App</small><b>{name(q.h.heard)}</b>
            {q.real !== null && q.real !== q.c.show && <><small>Vas dir</small><b>{name(q.real)}</b></>}
          </button>);
      })}</div>
      {edit && sel >= r * 8 && sel < r * 8 + 8 && (
        <div class="stack tight voc-ask">
          <div class="row small-gap"><b class="grow small">Cara {sel - r * 8 + 1}: què vas dir de veritat?</b><button class="btn small" onClick={() => play(sel, sel)}>🔁 Repetir</button></div>
          <div class="voc-pick">{[0, 1, 2, 3, 4, 5, -1].map((w) => <button class={'btn small' + (rows[sel].real === w ? ' primary' : '')} aria-pressed={rows[sel].real === w} onClick={() => settle(sel, w)}><span>{w < 0 ? 'Res' : WORDS[w].say}</span><small>{[w === rows[sel].c.show && 'tocava', w === rows[sel].h.heard && 'app'].filter(Boolean).join(' · ') || '\u00a0'}</small></button>)}</div>
        </div>
      )}
    </div>));
  const recording = step === 'train' || step === 'sing';
  return (
    <div class="page">
      <Header title="Prova de veu" back={api.demo ? 'formatgets/super' : 'formatgets'} />
      {err && <div class="card" style={{ borderColor: 'var(--red)' }} role="alert">{err}</div>}
      {step === 'intro' && (
        <div class="card stack center-text tv-intro">
          <span class="big">🎤</span><h2>Canta els noms al ritme</h2>
          <p style={{ margin: 0 }}>Volem saber si l'app reconeix quin nom dius. Són <b>2 minuts</b>: primer aprèn la teva veu i després cantes una ronda.</p>
          <div class="row small-gap">{[true, false].map((v) => <button class={'btn grow' + (phones === v ? ' primary' : '')} aria-pressed={phones === v} onClick={() => setPhones(v)}>{v ? '🎧 Amb auriculars' : '🔊 Sense'}</button>)}</div>
          <p class="small muted" style={{ margin: 0 }}>{phones ? 'Posa\'t els auriculars ara. Millor amb cable: els Bluetooth poden empitjorar el micròfon.' : 'Puja el volum a la meitat i parla a un pam del mòbil.'}</p>
          <button class="btn primary block" disabled={busy} onClick={train}>{busy ? '…' : '🎙️ Començar'}</button>
          <p class="small muted" style={{ margin: 0 }}>Et demanarà permís per al micròfon. La gravació no surt del teu mòbil i s'esborra en tancar la pàgina.</p>
          <p class="small muted" style={{ margin: 0 }}>Quan soni, digues cada nom quan s'il·lumina la seva cara: {WORDS.map((w) => w.say).join(', ')}.</p>
        </div>
      )}
      {recording && plan && (
        <div class="stack voc">
          <div class="row small-gap"><b class="grow">{step === 'train' ? `Aprenent la teva veu · ${now + 1}/${plan.rows.length}` : `Ronda · ${now + 1}/${plan.rows.length}`}</b><span class="voc-rec">● Gravant</span></div>
          <div class="voc-count">{beat < 0 ? 'Prepara\'t' : beat < BAR ? BAR - beat : beat < plan.rows[now][0].beat ? plan.rows[now][0].beat - beat : <>&nbsp;</>}</div>
          <div class="voc-grid">{plan.rows[now].map((c) => (
            <div class={'voc-cell' + (c.beat === beat ? ' on' : c.beat < beat ? ' past' : '')}>
              <Avatar m={face(c.show)} size={62} />
              <b class={c.red ? 'voc-red' : ''}>{WORDS[c.text].say}</b>
            </div>
          ))}</div>
          <div class="voc-level"><i style={{ width: Math.min(100, Math.sqrt(level) * 220) + '%' }} /></div>
          <button class="btn ghost block" onClick={() => { release(); setStep(g.samples.length ? 'trained' : 'intro'); }}>Parar</button>
        </div>
      )}
      {step === 'trained' && (
        <div class="card stack center-text tv-intro">
          <span class="big">{bad.length ? '🤔' : '👂'}</span>
          <h2>{bad.length ? 'No ho tinc del tot clar' : 'Ja conec la teva veu'}</h2>
          <p style={{ margin: 0 }}>{bad.length ? <>Em costa distingir <b>{bad.map((w) => WORDS[w].say).join(', ')}</b>. Repeteix-ho més clar i a sobre del cop.</> : 'Ara 6 files de 8 cares, cada cop més difícils. Entre fila i fila tens 4 temps per mirar la següent.'}</p>
          <p class="small muted" style={{ margin: 0 }}>Digues sempre el nom de la <b>cara</b>. A partir de la fila 4, a sota hi pot haver un nom que no és el seu: primer en <b class="voc-red">vermell</b>, després sense avisar.</p>
          {bad.length > 0 && <button class="btn primary block" disabled={busy} onClick={train}>🎙️ Repetir els noms</button>}
          <button class={'btn block' + (bad.length ? '' : ' primary')} disabled={busy || !g.samples.length} onClick={sing}>{busy ? '…' : bad.length ? 'Cantar igualment' : '🎤 Cantar la ronda'}</button>
          {!bad.length && <button class="btn ghost block" disabled={busy} onClick={train}>Tornar a gravar els noms</button>}
        </div>
      )}
      {step === 'check' && (
        <>
          <div class="card stack">
            <b>Qui té raó, tu o l'app?</b>
            <span class="small">{left ? <>En <b>{left}</b> {left === 1 ? 'cara' : 'cares'} (en groc) l'app no ha sentit el que tocava. Toca-les per escoltar-te i marca què vas dir <b>de veritat</b>.</> : 'Tot revisat.'} Si et vas equivocar tu, no passa res: marca-ho i compta com a encert de l'app.</span>
            <span class="small muted">També pots tocar les verdes, per si l'app ha donat per bo un error teu.</span>
          </div>
          {review(true)}
          <button class="btn primary block" disabled={left > 0} onClick={() => finish(rows)}>{left ? `En falten ${left}` : 'Veure el resultat'}</button>
        </>
      )}
      {step === 'end' && s && (
        <>
          <div class="card stack center-text tv-intro">
            <span class="big">{p >= 97 ? '🎯' : p >= 90 ? '👍' : '🙉'}</span>
            <span class="tv-score">{p}<small>%</small></span>
            <b>{s.right} de {s.of} noms ben reconeguts</b>
            <span class="small">En una partida, l'app t'hauria posat <b>{s.unfair}</b> {s.unfair === 1 ? 'creu injusta' : 'creus injustes'} i, si t'equivoquessis de nom, ho veuria el <b>{pc(s.caught, s.other)} %</b> dels cops.</span>
            <button class="btn primary block" onClick={copy}>📋 Copiar el resultat</button>
            {copied && <span class="small" role="status">{copied}</span>}
            <button class="btn block" onClick={save}>💾 Baixar la gravació</button>
            <span class="small muted">Només si vols que l'Arnau la faci servir per millorar el reconeixement. Hi surt la teva veu.</span>
            <button class="btn block" disabled={busy} onClick={sing}>Cantar una altra ronda</button>
            <button class="btn block" onClick={() => switchTo(!phones)}>{phones ? '🔊 Repetir sense auriculars' : '🎧 Repetir amb auriculars'}</button>
          </div>
          <div class="card stack tight"><b>Cara per cara</b><span class="small muted">✓ l'app ho ha entès bé · ✗ s'ha confós. Toca una cara per sentir-la.</span><button class="btn small" onClick={() => setStep('check')}>✏️ Canviar alguna resposta</button></div>
          {review(false)}
        </>
      )}
    </div>
  );
}
