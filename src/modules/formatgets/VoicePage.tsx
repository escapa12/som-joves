// #/formatgets/veu — voice test: can the app tell which name is sung on each beat? Decides if the «sing the names» game can score itself.
// Nothing is uploaded: the takes live in memory and only the text summary is copied by the player.
import { useEffect, useRef, useState } from 'preact/hooks';
import { api, getState } from '../../core/store';
import { Avatar, Header } from '../../ui/components';
import { isIOS, isStandalone, setPlaybackSession } from './sound';
import { NOMS_CLAIMS, nomsScore, rng, type NomsA, type NomsP } from './logic';
import { crossed, judge, learn, listen, to16k, type Heard, type Sample } from './voice';

import { groove } from './groove';
import { BAR, BPM, REAL, TEST, TRAIN, layout, plain, round, type Cell, type Plan, type Word } from './rondes';

declare const __BUILD__: string;
const face = (w: Word) => getState().data.members.find((m) => m.nickname === w.nick || (w.nick === 'Roc' && m.nickname === 'Roco'));
/** The picture of a word: a member's face, an emoji, or a foot. */
function Pic({ w, size }: { w: Word; size: number }) {
  if (w.nick) return <Avatar m={face(w)} size={size} />;
  const box = { width: size + 'px', height: size + 'px', fontSize: size * 0.72 + 'px' };
  if (!w.foot) return <span class="voc-pic" style={box} role="img" aria-label={w.say}>{w.emoji}</span>;
  return (
    <svg class="voc-pic" style={box} viewBox="0 0 100 100" role="img" aria-label="Peu" stroke="#15121f" stroke-width="3" stroke-linejoin="round" stroke-linecap="round">
      <path d="M30 40Q24 28 38 26Q62 22 74 34Q84 46 74 60Q66 72 64 84Q60 97 47 95Q34 92 36 76Q38 58 30 40z" fill="#f0b48c" />
      <ellipse cx="29" cy="22" rx="11" ry="13" fill="#f0b48c" /><ellipse cx="48" cy="14" rx="7.5" ry="9" fill="#f0b48c" /><ellipse cx="62" cy="15" rx="6.5" ry="8" fill="#f0b48c" /><ellipse cx="74" cy="20" rx="6" ry="7" fill="#f0b48c" /><ellipse cx="83" cy="29" rx="5" ry="6" fill="#f0b48c" />
      <path d="M23 16q5-5 11-1M44 9q4-3 8 0M59 10q3-3 7 0M72 15q3-2 6 0" fill="none" stroke="#fff" stroke-width="2.5" /><path d="M46 60q8 8 4 20" fill="none" stroke="#c98457" />
    </svg>);
}

// ── sound: the tune is in groove.ts; here, the raw recording ──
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
/** Ways of getting the tune out while the microphone is open. iPhones treat that as a phone call: the volume drops, or the sound goes to the
 * earpiece or nowhere (webkit.org/b/218012, b/236219), and which way works depends on the iOS version. So the player is asked whether they
 * hear it, and a «no» tries the next one. aec = echo cancelling (on iPhones it turns the music down); el = through an <audio> element. */
interface Route { aec: boolean; el: boolean }
const routes = (phones: boolean): Route[] => (isIOS() ? [{ aec: false, el: false }, { aec: false, el: true }, { aec: true, el: true }, { aec: true, el: false }] : [{ aec: !phones, el: false }, { aec: !phones, el: true }]);
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

interface Take { x: Float32Array; lag: number }
interface Row { c: Cell; h: Heard; /** what was really sung, once checked */ real: number | null }

interface Score { /** 0–2 */ round: number; name: string; phones: boolean; right: number; of: number; unfair: number; good: number; /** wrong names the app would have caught, had the face been another one */ caught: number; other: number; /** silent beats where it heard somebody */ ghosts: number; rests: number; /** real mistakes, and how many said the wrong name written there */ slips: number; fooled: number; lag: number; snr: number; retry: number; conf: string }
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

/** Why it couldn't record, for people. */
const fail = (e: any): string => e?.name === 'NotAllowedError' ? 'No tinc permís per fer servir el micròfon. Activa\'l per a aquesta pàgina i torna-hi. A l\'app mòbil de Claude no funciona: obre la pàgina al navegador.'
        : e?.name === 'NotFoundError' || e?.message === 'mic' ? 'Aquest dispositiu o navegador no deixa gravar des d\'aquí.'
          : e?.message === 'so' ? 'El so no arrenca. Torna a tocar el botó; si no, prova-ho a Safari o Chrome.'
            : e?.message === 'tall' ? 'S\'ha tallat el so a mitja gravació. Torna-hi sense sortir de la pàgina.'
              : e?.message === 'mut' ? 'No he sentit res. Mira si el micròfon està tapat o silenciat.' : `No s'ha pogut gravar (${e?.message || e?.name || e}).`;
/** «Els noms al ritme», the game: same rounds for everyone (seed), one score per level, the app judges and up to NOMS_CLAIMS crosses per level can be appealed.
 * from = first level still to play · free = the trial page (any level, as many times as you like, nothing is saved). */
export interface Official {
  from: number; free?: boolean;
  /** Opens the level (from here on, leaving loses it). Called again after a cut take: same round. null = it was already lost. */
  start: (level: number) => Promise<NomsP | null>;
  /** What counts if the player leaves before confirming. */ draft: (a: NomsA) => void;
  submit: (level: number, a: NomsA) => Promise<number>;
  end: () => void;
}
/** off = the game with its own words and tricks; otherwise the voice test for friends, with other words (#/formatgets/veu). */
export function VoicePage({ off }: { off?: Official }) {
  const game = !!off;
  const LEVELS = game ? REAL : TEST;
  const [step, setStep] = useState<'intro' | 'sound' | 'deaf' | 'pick' | 'train' | 'trained' | 'sing' | 'ask' | 'check' | 'end'>('intro');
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
  const [marks, setMarks] = useState<(number | null)[]>([null, null, null]); // official scores of this visit
  const [claims, setClaims] = useState<number[]>([]); // crosses appealed
  const [turn, setTurn] = useState(off?.from ?? 0); // round to sing, or the one just sung
  const [way, setWay] = useState(0); // sound route in use
  const [sel, setSel] = useState(-1); // face being checked
  const [heard, setHeard] = useState(-1); // face sounding now
  const g = useRef({ c: null as AudioContext | null, stream: null as MediaStream | null, samples: [] as Sample[], train: null as Float32Array | null, take: null as Take | null, retry: 0, run: 0, words: null as null | ReturnType<typeof listen>['words'], again: 0, began: false, done: false, plan: null as Plan | null, ghosts: 0, rests: 0, snr: 0, stop: null as null | (() => void), src: null as AudioBufferSourceNode | null, out: null as AudioNode | null, el: null as HTMLAudioElement | null, loop: null as null | (() => void), way: 0, deaf: false, info: '' }).current;

  const WORDS = LEVELS[turn].words, name = (w: number) => (w < 0 ? 'res' : WORDS[w].say);

  const release = () => {
    g.run++; g.stop?.(); g.stop = null; g.loop?.(); g.loop = null;
    if (g.el) { g.el.pause(); g.el.srcObject = null; g.el = null; } g.out = null;
    g.stream?.getTracks().forEach((t) => t.stop()); g.stream = null;
    g.c?.close().catch(() => {}); g.c = null;
    setPlaybackSession(); // back to normal for the rest of the games
  };
  useEffect(() => release, []);

  const open = async (): Promise<AudioContext> => {
    if (g.c && g.stream?.active) { if (g.c.state !== 'running') await Promise.race([g.c.resume(), wait(1500)]); return g.c; }
    if (!navigator.mediaDevices?.getUserMedia) throw new Error('mic');
    try { const s = (navigator as any).audioSession; if (s) s.type = 'play-and-record'; } catch { /* older iOS */ } // 'playback' blocks the microphone
    const via = routes(phones)[g.way];
    g.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: via.aec, noiseSuppression: false, autoGainControl: false } });
    const AC = (window as any).AudioContext || (window as any).webkitAudioContext; // after the microphone: iOS changes the sample rate when it opens
    const c: AudioContext = new AC(); g.c = c;
    // iPhone: louder (call volume is low), with a limiter so that it doesn't break up
    const boost = c.createGain(), lim = c.createDynamicsCompressor(); boost.gain.value = isIOS() ? 2.4 : 1; lim.threshold.value = -4; lim.ratio.value = 12; lim.attack.value = 0.002; lim.release.value = 0.08;
    const trim = c.createGain(); trim.gain.value = isIOS() ? 0.58 : 1; // the compressor adds gain of its own
    boost.connect(lim).connect(trim); g.out = boost;
    if (via.el) {
      const d = c.createMediaStreamDestination(); trim.connect(d);
      const el = new Audio(); el.setAttribute('playsinline', ''); el.srcObject = d.stream; g.el = el; el.play().catch(() => {});
    } else trim.connect(c.destination);
    await Promise.race([c.resume(), wait(1500)]);
    if (isIOS()) { await wait(150); await Promise.race([c.suspend(), wait(400)]); await Promise.race([c.resume(), wait(1500)]); } // now that the microphone is on: back to full volume (b/218012)
    return c;
  };

  const soundInfo = () => `${g.c?.state ?? 'tancat'}, ${g.c?.sampleRate ?? '?'} Hz, sessió ${(navigator as any).audioSession?.type ?? '—'}`;
  /** Sound check: the tune over and over with the microphone already open, as in the real thing. Call it from a tap. */
  const check = async (next: number) => {
    setErr(''); setBusy(true); release(); g.way = next; setWay(next);
    const run = g.run;
    try {
      const c = await open();
      if (run !== g.run) return;
      const p = layout(Array.from({ length: 4 }, () => plain([0, 0, 0, 0]))), len = p.at[p.beats - BAR];
      let off = () => {}, id: any = 0;
      const turn = () => { off(); off = groove(c, c.currentTime + 0.1, p, phones, g.out!); id = setTimeout(turn, len * 1000); };
      turn(); g.loop = () => { off(); clearTimeout(id); };
      setStep('sound'); window.scrollTo(0, 0);
    } catch (e: any) { if (run === g.run) { setErr(fail(e)); release(); setStep('intro'); } } finally { setBusy(false); }
  };
  /** A tap is the best moment to wake the sound up, should it be asleep. */
  const poke = () => { g.c?.resume().catch(() => {}); g.el?.play().catch(() => {}); };

  /** Plays the beat, moves the highlight and returns the take (16 kHz, starting at beat 0). null = stopped or failed. */
  const record = async (p: Plan, on: 'train' | 'sing'): Promise<Float32Array | null> => {
    setErr(''); setBusy(true);
    const run = ++g.run;
    try {
      g.loop?.(); g.loop = null;
      const c = await open();
      if (c.state !== 'running') throw new Error('so');
      const blocks: [number, Float32Array][] = [];
      let peak = 0;
      const off = await tap(c, g.stream!, (f, x) => { blocks.push([f, x]); let s = 0; for (const v of x) s += v * v; peak = Math.max(peak * 0.9, Math.sqrt(s / x.length)); });
      if (run !== g.run) { off(); return null; }
      setPlan(p); setBeat(-1); setStep(on); window.scrollTo(0, 0);
      const t0 = c.currentTime + 0.35, end = t0 + p.at[p.beats], mute = groove(c, t0, p, phones, g.out!);
      g.stop = () => { mute(); off(); };
      const late = (c as any).outputLatency || c.baseLatency || 0;
      while (c.currentTime < end) {
        if (run !== g.run) return null;
        if (c.state !== 'running' || document.hidden) throw new Error('tall');
        { const now = c.currentTime - late - t0; let k = -1; while (k + 1 < p.beats && p.at[k + 1] <= now) k++; setBeat(k); } setLevel(peak);
        await wait(25);
      }
      g.stop(); g.stop = null;
      const x = new Float32Array(Math.ceil((p.at[p.beats] + 0.5) * c.sampleRate)), f0 = Math.round(t0 * c.sampleRate);
      let got = 0;
      for (const [f, b] of blocks) for (let i = 0; i < b.length; i++) { const k = f - f0 + i; if (k >= 0 && k < x.length) { x[k] = b[i]; got++; } }
      if (got < x.length * 0.8) throw new Error('buit');
      let max = 0; for (const v of x) max = Math.max(max, Math.abs(v));
      if (max < 0.002) throw new Error('mut');
      return to16k(x, c.sampleRate);
    } catch (e: any) {
      const m = fail(e);
      release(); setErr(m);
      if (g.words) { setPlan(g.plan); setStep('ask'); } else setStep(g.samples.length ? 'trained' : 'intro');
      return null;
    } finally { setBusy(false); }
  };

  const train = async (k: number) => {
    setTurn(k); if (k !== turn) { g.samples = []; g.train = null; }
    const p = TRAIN(), x = await record(p, 'train');
    if (!x) return;
    const r = learn(x, p.cells.map((c) => ({ t: p.at[c.beat], word: c.show })), p.rests.map((b) => p.at[b]), 60 / BPM, 4);
    if (r.bad.length) g.retry++;
    g.train = x; g.samples = r.samples; setBad(r.bad);
    if (off && g.words && g.samples.length) assess(); else setStep('trained'); // recorded again after the round: the same round, judged again
  };
  /** The official game: marks the round just sung. */
  const assess = (p: Plan = g.plan!) => {
    const h = judge(g.words!, g.samples, 4, p.cells.map((c) => c.show), p.cells.map((c) => c.text));
    const l = p.cells.map((c, i) => ({ c, h: h[i], real: h[i].heard }));
    setPlan(p); setRows(l); setSel(-1); setClaims([]); window.scrollTo(0, 0);
    const a = answer(l, []); off!.draft(a);
    if (a.good === a.of) send(a); else setStep('ask');
  };
  const answer = (l: Row[], cl: number[]): NomsA => ({ good: l.filter((q) => q.h.heard === q.c.show).length + cl.length, of: l.length, ...(cl.length ? { claims: cl.length } : {}), ...(g.again ? { again: g.again } : {}) });
  const send = async (a: NomsA) => {
    setBusy(true); setErr('');
    try { const n = await off!.submit(turn, a); g.words = null; g.again = 0; g.began = false; setMarks((m) => m.map((v, i) => (i === turn ? n : v))); setStep('end'); }
    catch { setErr('No s\'ha pogut enviar el resultat. Mira la connexió i torna-hi: no surtis d\'aquesta pantalla.'); setStep('ask'); }
    setBusy(false); window.scrollTo(0, 0);
  };
  const sing = async () => {
    let p: Plan;
    if (off) {
      setBusy(true);
      try { const q = await off.start(turn); if (!q) return; p = round(LEVELS[q.level], rng(q.seed)); } catch { setErr('No hi ha connexió. Torna-hi.'); return; } finally { setBusy(false); }
      if (g.began) g.again++; g.began = true;
    } else p = round(LEVELS[turn]);
    const x = await record(p, 'sing');
    if (!x) return;
    const r = listen(x, p.cells.map((c) => p.at[c.beat]), p.rests.map((b) => p.at[b]), 60 / Math.max(...p.bpm), p.cells.map((c) => p.at[c.beat + 1] - p.at[c.beat]));
    g.ghosts = r.ghosts; g.rests = p.rests.length;
    g.done = false; g.take = { x, lag: r.lag }; g.snr = r.lv.voice - r.lv.bg;
    if (off) { g.words = r.words; g.plan = p; return assess(p); }
    const h = judge(r.words, g.samples, 4, p.cells.map((c) => c.show), p.cells.map((c) => c.text));
    const l = p.cells.map((c, i) => ({ c, h: h[i], real: h[i].heard === c.show ? c.show : null }));
    setRows(l); setSel(-1); window.scrollTo(0, 0);
    if (l.some((q) => q.real === null)) setStep('ask'); else finish(l);
  };
  /** Listen to the faces a…b of the take, lighting up each one as it sounds. */
  const play = (a: number, b: number) => {
    const c = g.c, t = g.take; if (!c || !t) return;
    if (c.state !== 'running') c.resume().catch(() => {});
    try { g.src?.stop(); } catch { /* already over */ }
    const at = (i: number, k = 0) => plan!.at[rows[i].c.beat + k] + t.lag, from = Math.max(0, at(a) - 0.1);
    const x = t.x.slice(Math.round(from * 16000), Math.round((at(b, 1) + 0.05) * 16000)); let max = 0.01; for (const v of x) max = Math.max(max, Math.abs(v));
    const buf = c.createBuffer(1, Math.max(1, x.length), 16000); buf.getChannelData(0).set(x.map((v) => (v / max) * 0.9));
    const s = c.createBufferSource(); s.buffer = buf; s.connect(g.out ?? c.destination); s.start(); g.src = s;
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
    const meta = { phones, game, bpm: plan!.bpm, words: WORDS.map((w) => w.say), train: g.train.length, ua: navigator.userAgent, turn, round: rows.map((q) => [q.c.beat, q.c.show, q.h.heard, q.real, q.c.text]) };
    const a = document.createElement('a'); a.href = URL.createObjectURL(wav([g.train, g.take.x], meta)); a.download = `prova-de-veu-${phones ? 'auriculars' : 'altaveu'}.wav`; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  };
  const finish = (l: Row[]) => {
    const s: Score = { round: turn, name: LEVELS[turn].name, phones, right: 0, of: l.length, unfair: 0, good: 0, caught: 0, other: 0, ghosts: g.ghosts, rests: g.rests, slips: 0, fooled: 0, lag: Math.round((g.take?.lag ?? 0) * 1000), snr: Math.round(g.snr), retry: g.retry, conf: '' };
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
  /** Mark out of 100: beats sung right. */
  const mark = (a: number, b: number) => (b ? Math.round((a / b) * 100) : 0);
  const pc = (a: number, b: number) => (b ? Math.round((a / b) * 100) : 0);
  const report = () => [`${game ? 'Els noms al ritme' : 'Prova de veu'} · ${getState().data.members.find((m) => m.id === getState().meId)?.nickname ?? '?'} · ${isIOS() ? 'iPhone' : /Android/.test(ua) ? 'Android' : 'ordinador'} ${phone}${isStandalone() ? ' (app)' : ''} · so: ${g.deaf ? `no se sent amb cap de les ${routes(phones).length} maneres` : `manera ${g.way + 1}`} (${g.deaf ? g.info : soundInfo()}) · ${typeof __BUILD__ === 'string' ? __BUILD__ : 'dev'}`,
    ...scores.map((s) => `${game ? 'Nivell' : 'Prova'} ${s.round + 1} (${s.name}): NOTA ${mark(s.good, s.of)}/100 · ${s.phones ? '🎧 amb auriculars' : '🔊 sense auriculars'}: ${s.right}/${s.of} noms (${Math.round((s.right / s.of) * 100)} %) · creus injustes ${s.unfair}/${s.good} · errors caçats ${pc(s.caught, s.other)} % · silencis amb veu ${s.ghosts}/${s.rests} · errors teus ${s.slips} (${s.fooled} pel nom escrit) · retard ${s.lag} ms · veu +${s.snr} dB${s.retry ? ` · repeticions ${s.retry}` : ''}${s.conf ? ` · confon: ${s.conf}` : ''}`)].join('\n');
  const copy = async () => { try { await navigator.clipboard.writeText(report()); setCopied('Copiat! Enganxa-ho a l\'Arnau ✅'); } catch { setCopied('No s\'ha pogut copiar: fes-ne una captura.'); } };

  const switchTo = (p: boolean) => { release(); g.samples = []; g.train = null; g.take = null; g.retry = 0; setPhones(p); setBad([]); setTurn(0); setStep('intro'); window.scrollTo(0, 0); };
  /** So many mistakes that it says more about the microphone than about the player. */
  const many = rows.filter((q) => q.real === null).length > rows.length * 0.25;
  const left = rows.filter((q) => q.real === null).length, s = scores[scores.length - 1], p = s ? Math.round((s.right / s.of) * 100) : 0;
  const lost = !!s && s.good < s.of * 0.75;
  // the row on screen: during the break, already the next one
  const now = plan ? Math.min(plan.rows.length - 1, Math.max(0, plan.rows.findIndex((r) => beat < r[r.length - 1].beat + 1))) : 0;
  /** The round as it was sung: under each face, what was written and what the app heard. */
  const review = (edit: boolean) => plan!.rows.map((_, r) => (
    <div class="card stack tight">
      <div class="row small-gap"><b class="grow">Fila {r + 1}</b><button class="btn small" onClick={() => play(r * 8, r * 8 + 7)}>▶️ Escoltar la fila</button></div>
      <div class="voc-rev">{rows.slice(r * 8, r * 8 + 8).map((q, k) => {
        const i = r * 8 + k, st = off ? (claims.includes(i) ? 'open' : q.h.heard === q.c.show ? 'ok' : 'ko') : q.real === null ? 'open' : q.h.heard === q.real ? 'ok' : 'ko';
        return (
          <button id={'voc-' + i} class={st + (sel === i ? ' sel' : '') + (heard === i ? ' on' : '')} aria-label={`Fila ${r + 1}, cara ${k + 1}: tocava ${name(q.c.show)}, l'app ha sentit ${name(q.h.heard)}`} onClick={() => (edit ? pick(i) : play(i, i))}>
            <i>{st === 'open' ? '?' : st === 'ok' ? '✓' : '✗'}</i>
            <Pic w={WORDS[q.c.show]} size={40} />
            <small>Tocava</small><b>{name(q.c.show)}</b>
            {q.c.text !== q.c.show && <><small>Hi posava</small><b class="voc-red">{WORDS[q.c.text].say}</b></>}
            <small>App</small><b>{name(q.h.heard)}</b>
            {!off && q.real !== null && q.real !== q.c.show && <><small>Vas dir</small><b>{name(q.real)}</b></>}
          </button>);
      })}</div>
      {off && edit && sel >= r * 8 && sel < r * 8 + 8 && rows[sel].h.heard !== rows[sel].c.show && (
        <div class="row small-gap voc-ask">
          <button class="btn small" onClick={() => play(sel, sel)}>🔁 Repetir</button>
          {claims.includes(sel) ? <button class="btn small grow" onClick={() => setClaims(claims.filter((x) => x !== sel))}>Desfer la reclamació</button>
            : <button class="btn small primary grow" disabled={claims.length >= NOMS_CLAIMS} onClick={() => setClaims([...claims, sel])}>{claims.length >= NOMS_CLAIMS ? 'Ja n\'has reclamat 3' : <>✋ Vaig dir «{name(rows[sel].c.show)}»</>}</button>}
        </div>
      )}
      {!off && edit && sel >= r * 8 && sel < r * 8 + 8 && (
        <div class="stack tight voc-ask">
          <div class="row small-gap"><b class="grow small">Cara {sel - r * 8 + 1}: què vas dir de veritat?</b><button class="btn small" onClick={() => play(sel, sel)}>🔁 Repetir</button></div>
          <div class="voc-pick">{[0, 1, 2, 3, -1].map((w) => <button class={'btn small' + (rows[sel].real === w ? ' primary' : '')} aria-pressed={rows[sel].real === w} onClick={() => settle(sel, w)}><span>{w < 0 ? 'Res' : WORDS[w].say}</span><small>{[w === rows[sel].c.show && 'tocava', w === rows[sel].h.heard && 'app'].filter(Boolean).join(' · ') || '\u00a0'}</small></button>)}</div>
        </div>
      )}
    </div>));
  const recording = step === 'train' || step === 'sing';
  return (
    <div class="page">
      <Header title={game ? 'Els noms al ritme' : 'Prova de veu'} back={api.demo && (!off || off.free) ? 'formatgets/super' : 'formatgets'} />
      {err && <div class="card" style={{ borderColor: 'var(--red)' }} role="alert">{err}</div>}
      {step === 'intro' && (
        <div class="card stack center-text tv-intro">
          <span class="big">🎤</span><h2>{game ? 'Canta els noms al ritme' : 'Et reconeix la veu?'}</h2>
          {game ? <p style={{ margin: 0 }}>Tres nivells. A cadascun, primer l'app aprèn com dius quatre noms i després els cantes al ritme. Cada nivell val <b>100 punts</b>: els noms que dius bé, al seu temps.</p>
            : <p style={{ margin: 0 }}>Un entrenament de <b>5 minuts</b> per comprovar que l'app t'entén. Té nota sobre 100, però <b>no compta per a res</b>. Les paraules no són les del joc de debò.</p>}
          <div class="row small-gap">{[true, false].map((v) => <button class={'btn grow' + (phones === v ? ' primary' : '')} aria-pressed={phones === v} onClick={() => setPhones(v)}>{v ? '🎧 Amb auriculars' : '🔊 Sense'}</button>)}</div>
          <p class="small muted" style={{ margin: 0 }}>{phones ? 'Posa\'t els auriculars ara. Millor amb cable: els Bluetooth poden empitjorar el micròfon.' : 'Puja el volum a la meitat i parla a un pam del mòbil.'}</p>
          {game && LEVELS.some((l) => l.words.some((w) => w.nick && !face(w)?.avatar_data)) && <p class="small" role="alert" style={{ margin: 0, color: 'var(--accent)' }}>⚠️ No veus les cares, i sense cares la prova no serveix. Entra primer a <a href="../">l'app oficial</a> <b>en aquest mateix navegador</b> i després torna a obrir aquest enllaç.</p>}
          {off && !off.free && <div class="tv-warn"><b>⚠️ Cada nivell només es canta un cop</b><span class="small">Gravar la veu no compta i ho pots repetir. Quan comenci la ronda, si surts perds el nivell. Busca un lloc tranquil i obre-ho a Safari o Chrome si aquí no et deixa gravar.</span></div>}
          {off && !off.free && <a class="btn block" href="#/formatgets/veu">🏋️ Entrenar amb altres paraules (il·limitat)</a>}
          <button class="btn primary block" disabled={busy} onClick={() => { g.deaf = false; check(0); }}>{busy ? '…' : '🎙️ Començar'}</button>
          <p class="small muted" style={{ margin: 0 }}>Et demanarà permís per al micròfon. La gravació no surt del teu mòbil i s'esborra en tancar la pàgina.</p>
          <p class="small muted" style={{ margin: 0 }}>Quan soni, digues cada {game ? 'nom quan s\'il·lumina la seva cara' : 'paraula quan s\'il·lumina el seu dibuix'}.</p>
          <p class="small muted" style={{ margin: 0 }}>A la ronda, cada fila va una mica més ràpida. La melodia d'abans de cada fila ja va a la velocitat nova: fes-la servir per agafar el ritme.</p>
        </div>
      )}
      {step === 'sound' && (
        <div class="card stack center-text tv-intro" onClick={poke}>
          <span class="big">🔊</span><h2>Sents la música?</h2>
          <p style={{ margin: 0 }}>Ha de sonar ara mateix. <b>Puja el volum amb els botons del mòbil</b> fins que la sentis bé.</p>
          <button class="btn primary block" disabled={busy} onClick={() => { poke(); setStep('pick'); }}>👍 Sí, la sento bé</button>
          {way + 1 < routes(phones).length
            ? <button class="btn block" disabled={busy} onClick={() => check(way + 1)}>{busy ? '…' : '🔇 No la sento, prova-ho d\'una altra manera'}</button>
            : <button class="btn block" disabled={busy} onClick={() => { g.deaf = true; g.info = soundInfo(); setCopied(''); release(); setStep('deaf'); }}>🔇 Tampoc, no hi ha manera</button>}
          <span class="small muted">Prova {way + 1} de {routes(phones).length}{way > 0 ? ' · Si dius que no, en provarem una altra.' : ''}</span>
          {isIOS() && <p class="small muted" style={{ margin: 0 }}>Amb el micròfon obert, l'iPhone fa servir el volum de les trucades, que és un altre. Si portes auriculars Bluetooth, prova sense.</p>}
        </div>
      )}
      {step === 'deaf' && (
        <div class="card stack center-text tv-intro">
          <span class="big">😕</span><h2>No hi ha hagut manera</h2>
          <p style={{ margin: 0 }}>Copia això i envia-ho a l'Arnau: ens serveix per arreglar-ho.</p>
          <button class="btn primary block" onClick={copy}>📋 Copiar</button>{copied && <span class="small muted">{copied}</span>}
          <button class="btn block" disabled={busy} onClick={() => { g.deaf = false; check(0); }}>Tornar-hi</button>
          {off && <button class="btn block" onClick={() => setStep('pick')}>👀 Jugar sense música, seguint la cara que s'il·lumina</button>}
        </div>
      )}
      {recording && plan && (
        <div class="stack voc">
          <div class="row small-gap"><b class="grow">{step === 'train' ? `Aprenent la teva veu · ${now + 1}/${plan.rows.length}` : `${LEVELS[turn].emoji} ${LEVELS[turn].name} · fila ${now + 1}/${plan.rows.length}${now ? ' · 🏃' : ''}`}</b><span class="voc-rec">● Gravant</span></div>
          <div class="voc-count">{beat < 0 ? 'Prepara\'t' : beat < BAR ? BAR - beat : beat < plan.rows[now][0].beat ? plan.rows[now][0].beat - beat : <>&nbsp;</>}</div>
          <div class="voc-grid">{plan.rows[now].map((c) => (
            <div class={'voc-cell' + (c.beat === beat ? ' on' : c.beat < beat ? ' past' : '')}>
              {c.bare ? <span class="voc-pic voc-bare" style={{ width: '62px', height: '62px' }} /> : <Pic w={WORDS[c.show]} size={62} />}
              <b class={c.red ? 'voc-red' : ''}>{c.hide ? '\u00a0' : WORDS[c.text].say}</b>
            </div>
          ))}</div>
          <div class="voc-level"><i style={{ width: Math.min(100, Math.sqrt(level) * 220) + '%' }} /></div>
          {(!off || off.free || step === 'train') && <button class="btn ghost block" onClick={() => { release(); if (g.words) { setPlan(g.plan); setStep('ask'); } else setStep(g.samples.length ? 'trained' : 'intro'); }}>Parar</button>}
        </div>
      )}
      {step === 'pick' && (
        <div class="card stack tv-intro">
          <b class="center-text">{off ? off.free ? 'Tria el nivell' : `Nivell ${turn + 1} de 3` : 'Són tres proves. Fes-les en ordre.'}</b>
          {LEVELS.map((q, k) => (off && !off.free && k !== turn ? null : <button class={'btn block' + (k === 0 || (off && !off.free) ? ' primary' : '')} style={{ textAlign: 'left' }} disabled={busy} onClick={() => { poke(); g.loop?.(); g.loop = null; train(k); }}><span>{q.emoji} <b>{q.name}</b><br /><small>{q.words.map((w) => w.say).join(', ')} · {q.about}</small></span></button>))}
          <span class="small muted center-text">Primer digues cada {game ? 'nom' : 'paraula'} quatre cops i un parell de files barrejades: així l'app aprèn la teva veu.</span>
        </div>
      )}
      {step === 'trained' && (
        <div class="card stack center-text tv-intro">
          <span class="big">{bad.length ? '⚠️' : '👂'}</span>
          <h2>{!g.samples.length ? 'No t\'he sentit' : bad.length ? 'Encara no et reconec prou bé' : 'Ja et reconec la veu'}</h2>
          <p style={{ margin: 0 }}>{bad.length ? <>{g.samples.length > 0 && <>Confonc <b>{bad.map((w) => WORDS[w].say).join(', ')}</b>. </>}Acosta't el mòbil a un pam, parla clar i entra just a sobre del cop.{!phones && ' Amb auriculars va millor.'}</> : <>{LEVELS[turn].about} Entre fila i fila tens 4 temps per mirar la següent, i cada fila va una mica més ràpida.</>}</p>
          <p class="small muted" style={{ margin: 0 }}>{game ? <>Si hi ha <b>cara</b>, mana la cara, hi hagi el que hi hagi escrit. Si no n'hi ha, digues el nom escrit.</> : <>Mana sempre el <b>dibuix</b>, hi hagi el que hi hagi escrit a sota: a l'última fila hi ha trampes.</>}</p>
          {bad.length > 0 && <button class="btn primary block" disabled={busy} onClick={() => train(turn)}>🎙️ Tornar a gravar</button>}
          <button class={'btn block' + (bad.length ? '' : ' primary')} disabled={busy || !g.samples.length} onClick={sing}>{busy ? '…' : bad.length ? 'Continuar igualment' : '🎤 Som-hi!'}</button>
          {!bad.length && <button class="btn ghost block" disabled={busy} onClick={() => train(turn)}>Tornar a gravar {game ? 'els noms' : 'les paraules'}</button>}
        </div>
      )}
      {off && step === 'ask' && (() => { const a = answer(rows, claims), miss = a.of - a.good; return (
        <div class="card stack center-text tv-intro">
          <span class="tv-score">{nomsScore(turn, a)}<small>/100</small></span>
          <p style={{ margin: 0 }}><b>{a.good} de {a.of}</b> noms bé.{miss > 0 && <> L'app ha sentit {miss === 1 ? 'un error' : `${miss} errors`}.</>}</p>
          {miss > a.of * 0.25 && !claims.length && <><p class="small" role="alert" style={{ margin: 0, color: 'var(--accent)' }}>⚠️ Són molts: potser l'app no t'ha après bé la veu. Pots tornar a gravar els quatre noms i et corregirà la mateixa ronda, sense tornar-la a cantar.</p>
            <button class="btn block" disabled={busy} onClick={() => train(turn)}>🎙️ Gravar la veu i tornar a corregir</button></>}
          <button class="btn primary block" disabled={busy} onClick={() => send(a)}>{busy ? '…' : '👍 D\'acord, envia-ho'}</button>
          <button class="btn block" disabled={busy} onClick={() => { setStep('check'); window.scrollTo(0, 0); }}>🔍 Escoltar-ho i reclamar</button>
          <span class="small muted">Si l'app t'ha entès malament, pots reclamar fins a {NOMS_CLAIMS} noms. Tothom veurà quants n'has reclamat.</span>
        </div>); })()}
      {off && step === 'check' && (
        <>
          <div class="card stack tight">
            <b>Escolta't i reclama</b>
            <span class="small">Toca una cara en vermell per sentir-te. Si vas dir el nom bo, reclama-la. Et queden <b>{NOMS_CLAIMS - claims.length}</b> reclamacions.</span>
          </div>
          {review(true)}
          <button class="btn primary block" disabled={busy} onClick={() => send(answer(rows, claims))}>{busy ? '…' : `Enviar: ${nomsScore(turn, answer(rows, claims))}/100`}</button>
        </>
      )}
      {off && step === 'end' && (() => { const a = answer(rows, claims), last = turn === LEVELS.length - 1, sum = marks.reduce<number>((t, v) => t + (v ?? 0), 0); return (
        <>
          <div class="card stack center-text tv-intro">
            <b class="small muted">{LEVELS[turn].emoji} {LEVELS[turn].name}</b>
            <span class="tv-score">{marks[turn]}<small>/100</small></span>
            <b>{a.good === a.of ? 'Perfecte! 🎯' : `${a.good} de ${a.of} noms bé`}</b>
            {marks.filter((v) => v !== null).length > 1 && <span class="small">{off.free ? 'Suma dels nivells fets' : 'Total fins ara'}: <b>{sum}</b>{last && off.from === 0 ? '/300' : ''}</span>}
            {!last && <button class="btn primary block" disabled={busy} onClick={() => train(turn + 1)}>{busy ? '…' : <>{LEVELS[turn + 1].emoji} Següent: {LEVELS[turn + 1].name}</>}</button>}
            {last && !off.free && <button class="btn primary block" onClick={off.end}>Veure la classificació ›</button>}
            {off.free && <button class={'btn block' + (last ? ' primary' : '')} disabled={busy} onClick={sing}>🔁 Repetir el nivell</button>}
            {off.free && <button class="btn block" disabled={busy} onClick={() => { setStep('pick'); window.scrollTo(0, 0); }}>Triar un altre nivell</button>}
            {off.free && <button class="btn block" onClick={save}>💾 Baixar la gravació</button>}
            {off.free && <span class="small muted">Pàgina de prova: no es desa res. El dia de veritat surt exactament aquesta ronda.</span>}
          </div>
          <div class="card stack tight"><b>Cara per cara</b><span class="small muted">✓ bé · ✗ malament{claims.length ? ' · ? reclamat' : ''}. Toca una cara per sentir-la.</span></div>
          {review(false)}
        </>); })()}
      {!off && step === 'ask' && (
        <div class="card stack center-text tv-intro">
          <span class="tv-score">{mark(rows.length - left, rows.length)}<small>/100</small></span>
          <p style={{ margin: 0 }}>L'app creu que t'has equivocat en <b>{left}</b> {left === 1 ? 'cop' : 'cops'} de {rows.length}. És veritat?</p>
          <div class="stack tight small">{rows.filter((q) => q.real === null).slice(0, 6).map((q) => <span>Tocava <b>{name(q.c.show)}</b> i ha sentit <b>{name(q.h.heard)}</b></span>)}{left > 6 && <span class="muted">i {left - 6} més</span>}</div>
          {many && <p class="small" role="alert" style={{ margin: 0, color: 'var(--accent)' }}>⚠️ Són molts. El més probable és que l'app no t'hagi sentit bé: torna a gravar la veu més a prop del mòbil{phones ? '' : ' o amb auriculars'}.</p>}
          {many && <button class="btn primary block" disabled={busy} onClick={() => train(turn)}>🎙️ Tornar a gravar la meva veu</button>}
          <button class={'btn block' + (many ? '' : ' primary')} onClick={() => finish(rows.map((q) => (q.real === null ? { ...q, real: q.h.heard } : q)))}>👍 Sí, m'he equivocat jo</button>
          <button class="btn block" onClick={() => { setStep('check'); window.scrollTo(0, 0); }}>🔍 No ho tinc clar: escoltar-ho</button>
        </div>
      )}
      {!off && step === 'check' && (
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
      {!off && step === 'end' && s && (
        <>
          <div class="card stack center-text tv-intro">
            <b class="small muted">{LEVELS[turn].emoji} {LEVELS[turn].name}</b>
            <span class="tv-score">{mark(s.good, s.of)}<small>/100</small></span>
            <b>{s.good === s.of ? 'Perfecte! 🎯' : `${s.good} de ${s.of} bé`}</b>
            <div class="card stack tight" style={{ borderColor: lost ? 'var(--accent)' : p >= 97 ? 'var(--green)' : p >= 90 ? 'var(--accent)' : 'var(--red)' }} role="status">
              <b>{lost ? '🤔 Massa errors per saber si et reconeix' : p >= 97 ? '✅ L\'app et reconeix bé' : p >= 90 ? '🟡 Et reconeix, amb algun dubte' : '⚠️ L\'app no et reconeix prou bé'}</b>
              {lost ? <span class="small">Torna-hi: si et torna a passar, grava la veu de nou.</span> : <span class="small">Ha entès <b>{s.right} de {s.of}</b> {game ? 'noms' : 'paraules'}{s.unfair > 0 && <>, i {s.unfair === 1 ? 'un cop' : `${s.unfair} cops`} t'ha posat malament una de bona</>}.{p < 97 && (s.snr < 8 ? ' Se\'t sent fluix: acosta\'t el mòbil o abaixa la música.' : !phones ? ' Prova-ho amb auriculars.' : ' Torna a gravar-te parlant més clar.')}</span>}
            </div>
            {turn < LEVELS.length - 1 && <button class="btn primary block" disabled={busy} onClick={() => train(turn + 1)}>{busy ? '…' : <>{LEVELS[turn + 1].emoji} Següent: {LEVELS[turn + 1].name}</>}</button>}
            <button class={'btn block' + (turn === LEVELS.length - 1 ? ' primary' : '')} onClick={copy}>📋 Copiar {scores.length > 1 ? `els ${scores.length} resultats` : 'el resultat'}</button>
            {copied && <span class="small" role="status">{copied}</span>}
            <button class="btn block" onClick={save}>💾 Baixar la gravació</button>
            <span class="small muted">Només si vols que l'Arnau la faci servir per millorar el reconeixement. Hi surt la teva veu.</span>
            <button class="btn block" disabled={busy} onClick={sing}>🔁 Repetir-la</button>
            {(p < 97 || lost) && <button class="btn block" disabled={busy} onClick={() => train(turn)}>🎙️ Tornar a gravar la meva veu</button>}
            <button class="btn block" onClick={() => switchTo(!phones)}>{phones ? '🔊 Repetir sense auriculars' : '🎧 Repetir amb auriculars'}</button>
          </div>
          <div class="card stack tight"><b>Cara per cara</b><span class="small muted">✓ l'app ho ha entès bé · ✗ s'ha confós. Toca una cara per sentir-la.</span><button class="btn small" onClick={() => setStep('check')}>✏️ Canviar alguna resposta</button></div>
          {review(false)}
        </>
      )}
    </div>
  );
}
