// The 5 "capacitat sensorial" games (Perceptle-style). Each one gets its params, calls onSubmit(answer) once,
// and, when `result` is set, draws the solution on top of the player's answer.
import { useEffect, useRef, useState } from 'preact/hooks';
import { getState } from '../../core/store';
import { drawPaperBackground, sceneForThrow, SCENE_PEOPLE, type PaperScene, type SceneFace } from './paperScenes';
import { preloadArt, ballImage, fanBlades, fanBody } from './paperArt';
import { isIOS, isStandalone, prepareSession, silentStop, useAudioState } from './sound';
import { hasMusic, musicMuted, musicPlay, musicPrime, musicStop, setMusicMuted } from './paperMusic';
import {
  esquivaBalls, ESQ_H, ESQ_MAX_MS, ESQ_PR, type EsquivaP,
  sheepLayout, trackAt, TEMPO_REF, TEMPO_TAPS, TRACK_H, TRACK_W,
  PAPER, PAPER_THROWS, PAPER_TRIES, readSwipe, paperLevels, paperThrow, type PaperLevel, type PaperP, type PaperShot, type PaperVerdict,
  OV_NOUN, ovTheme, type OvTheme, type AngleP, type OvellesP, type SplitP, type TempoP, type TrackP, type TvGame, type SensParams,
} from './logic';

export interface GameProps<P> {
  params: P;
  /** The round was already started earlier (page reload): skip the "watch" part. */
  resumed: boolean;
  onSubmit: (answer: unknown) => void;
  /** Set after answering: shows the solution. */
  result: { answer: unknown } | null;
  busy: boolean;
}

function Countdown({ onDone }: { onDone: () => void }) {
  const [n, setN] = useState(3);
  useEffect(() => {
    if (n === 0) { onDone(); return; }
    const t = setTimeout(() => setN(n - 1), 600);
    return () => clearTimeout(t);
  }, [n]);
  return <div class="tv-count">{n || '!'}</div>;
}

// ───────────────────────── Contar polles (id 'ovelles') ─────────────────────────
/** Cartoon doodle (graffiti style): shaft + two balls + a little smile, pointing along its movement. */
function drawDoodle(g: CanvasRenderingContext2D, s: number) {
  g.lineWidth = Math.max(1.2, s * 0.07); g.strokeStyle = '#5a2b1c'; g.fillStyle = '#f2b28f';
  // balls
  for (const dy of [-0.22, 0.22]) { g.beginPath(); g.arc(-0.42 * s, dy * s, 0.24 * s, 0, Math.PI * 2); g.fill(); g.stroke(); }
  // shaft with rounded tip
  const r = 0.2 * s;
  g.beginPath();
  g.moveTo(-0.35 * s, -r); g.lineTo(0.3 * s, -r); g.arc(0.3 * s, 0, r, -Math.PI / 2, Math.PI / 2); g.lineTo(-0.35 * s, r); g.closePath();
  g.fill(); g.stroke();
  g.beginPath(); g.moveTo(0.38 * s, -0.08 * s); g.lineTo(0.38 * s, 0.08 * s); g.stroke(); // tip line
  // face
  g.fillStyle = '#3a1a10';
  g.beginPath(); g.arc(0.12 * s, -0.07 * s, 0.035 * s, 0, Math.PI * 2); g.arc(0.24 * s, -0.07 * s, 0.035 * s, 0, Math.PI * 2); g.fill();
  g.beginPath(); g.lineWidth = Math.max(1, s * 0.045); g.arc(0.18 * s, 0.02 * s, 0.07 * s, 0.15 * Math.PI, 0.85 * Math.PI); g.stroke();
}

function drawPits(g: CanvasRenderingContext2D, s: number) { // pair; nipples = eyes, little smile
  g.lineWidth=Math.max(1.2,s*0.07);g.strokeStyle='#5a2b1c';
  for(const dy of[-0.25,0.25]){g.fillStyle='#f2b28f';g.beginPath();g.arc(0,dy*s,0.27*s,0,Math.PI*2);g.fill();g.stroke();
    g.fillStyle='#d9776a';g.beginPath();g.arc(0.06*s,dy*s,0.085*s,0,Math.PI*2);g.fill();
    g.fillStyle='#3a1a10';g.beginPath();g.arc(0.07*s,dy*s,0.035*s,0,Math.PI*2);g.fill();}
}
function drawCony(g: CanvasRenderingContext2D, s: number) { // almond with a hair fan at the -x end
  g.lineWidth=Math.max(1.2,s*0.07);g.strokeStyle='#5a2b1c';
  g.fillStyle='#f2b28f';g.beginPath();g.moveTo(-0.5*s,0);g.quadraticCurveTo(0,-0.55*s,0.5*s,0);g.quadraticCurveTo(0,0.55*s,-0.5*s,0);g.closePath();g.fill();g.stroke();
  g.fillStyle='#e07a86';g.beginPath();g.moveTo(-0.33*s,0);g.quadraticCurveTo(0,-0.22*s,0.35*s,0);g.quadraticCurveTo(0,0.22*s,-0.33*s,0);g.closePath();g.fill();
  g.beginPath();g.lineWidth=Math.max(1,s*0.05);g.moveTo(-0.33*s,0);g.lineTo(0.35*s,0);g.stroke();
  g.fillStyle='#a8323f';g.beginPath();g.arc(-0.2*s,0,0.045*s,0,Math.PI*2);g.fill();
}
const DRAW: Record<OvTheme, (g: CanvasRenderingContext2D, s: number) => void> = { polles: drawDoodle, pits: drawPits, conys: drawCony };

export const SHOW_MS = 3350; // 33% less than Perceptle-ish 5 s
export function Ovelles({ params, resumed, onSubmit, result, busy }: GameProps<OvellesP>) {
  const [phase, setPhase] = useState<'count' | 'show' | 'input'>(resumed || result ? 'input' : 'count');
  const [guess, setGuess] = useState('');
  const cv = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (phase !== 'show') return;
    const c = cv.current!, ctx = c.getContext('2d')!;
    const css = c.clientWidth, dpr = window.devicePixelRatio || 1;
    c.width = css * dpr; c.height = css * dpr; ctx.scale(dpr, dpr);
    const pts = sheepLayout(params).map((p) => ({ ...p }));
    const fs = Math.max(14, css * 0.052);
    const t0 = performance.now();
    let last = t0, raf = 0;
    const draw = (now: number) => {
      const dt = (now - last) / 1000; last = now;
      ctx.clearRect(0, 0, css, css);
      for (const p of pts) {
        p.x += p.vx * dt; p.y += p.vy * dt;
        if (p.x < 0.03 || p.x > 0.97) p.vx *= -1;
        if (p.y < 0.04 || p.y > 0.96) p.vy *= -1;
        ctx.save(); ctx.translate(p.x * css, p.y * css); ctx.rotate(Math.atan2(p.vy, p.vx)); DRAW[p.t](ctx, fs); ctx.restore();
      }
      if (now - t0 < SHOW_MS) raf = requestAnimationFrame(draw); else setPhase('input');
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [phase]);
  const send = (e: Event) => { e.preventDefault(); if (guess.trim()) onSubmit(Math.round(Number(guess))); };
  return (
    <div class="stack">
      {(phase === 'count' || phase === 'show') && (
        <p class="center-text" style={{ margin: 0 }}><b>{OV_NOUN[ovTheme(params)].count}</b>{params.others && <span class="muted small"><br />Només aquests! N'hi haurà d'altres pel mig.</span>}</p>
      )}
      {phase === 'count' && <div class="tv-field square"><Countdown onDone={() => setPhase('show')} /></div>}
      {phase === 'show' && <><div class="tv-field square"><canvas ref={cv} class="tv-canvas" /></div><Bar ms={SHOW_MS} /></>}
      {phase === 'input' && (
        <form class="card stack" onSubmit={send}>
          {resumed && !result && <p class="muted small" style={{ margin: 0 }}>Ja les havies vist: digues quantes n'hi havia.</p>}
          <label>{OV_NOUN[ovTheme(params)].q}</label>
          <input type="number" inputMode="numeric" min={0} value={result ? String(result.answer) : guess} disabled={!!result} autoFocus onInput={(e) => setGuess(e.currentTarget.value)} placeholder="Ex: 73" />
          {!result && <button class="btn primary block" disabled={busy || !guess.trim()}>{busy ? '…' : 'Enviar'}</button>}
        </form>
      )}
    </div>
  );
}

function Bar({ ms }: { ms: number }) {
  return <div class="tv-timer"><span style={{ animationDuration: ms + 'ms' }} class="run" /></div>;
}

/** Angle and Fraccions: 20 s to answer; at 0 whatever is on screen is sent (nothing touched = no answer). The server checks it too. */
export const TIME_MS = 20000;
export function TimeLimit({ onEnd }: { onEnd: () => void }) {
  const [left, setLeft] = useState(TIME_MS / 1000);
  const end = useRef(onEnd); end.current = onEnd;
  useEffect(() => {
    const t0 = performance.now();
    const iv = setInterval(() => {
      const l = Math.max(0, Math.ceil((TIME_MS - (performance.now() - t0)) / 1000));
      setLeft(l);
      if (l === 0) { clearInterval(iv); end.current(); }
    }, 200);
    return () => clearInterval(iv);
  }, []);
  return (
    <div class="row small-gap tv-limit">
      <div class="tv-timer grow"><span style={{ animationDuration: TIME_MS + 'ms' }} class={'run' + (left <= 5 ? ' hurry' : '')} /></div>
      <b class={left <= 5 ? 'hurry' : ''}>{left} s</b>
    </div>
  );
}

// ───────────────────────── Tempo ─────────────────────────
function click(ctx: AudioContext, at: number, accent: boolean) {
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = 'square'; o.frequency.value = accent ? 1500 : 1100;
  g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(0.35, at + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, at + 0.06);
  o.connect(g).connect(ctx.destination); o.start(at); o.stop(at + 0.08);
}

export function Tempo({ params, onSubmit, result, busy }: GameProps<TempoP>) {
  const I = 60000 / params.bpm;
  const [phase, setPhase] = useState<'ready' | 'listen' | 'tap' | 'done'>(result ? 'done' : 'ready');
  const [beat, setBeat] = useState(-1);
  const [n, setN] = useState(0);
  const [flash, setFlash] = useState(false);
  const taps = useRef<number[]>([]);
  const lastRef = useRef(0);
  const timers = useRef<any[]>([]);
  const sent = useRef(false);
  const ac = useRef<AudioContext | null>(null);
  const [noSound, setNoSound] = useState(false); // the phone wouldn't start the audio: visual beats only
  useEffect(() => () => { timers.current.forEach(clearTimeout); ac.current?.close().catch(() => {}); silentStop(); }, []);

  const finish = () => {
    if (sent.current) return;
    sent.current = true; timers.current.forEach(clearTimeout);
    setPhase('done'); onSubmit(taps.current.map((t) => Math.round(t)));
  };
  const start = async () => {
    if (phase !== 'ready') return;
    setPhase('listen');
    prepareSession(); // iPhone silent switch: must run inside the tap, before the context exists and before any await
    const AC = (window as any).AudioContext || (window as any).webkitAudioContext;
    let ctx: AudioContext | null = null;
    try { ctx = AC ? new AC() : null; } catch { ctx = null; }
    ac.current = ctx;
    if (ctx) { // unlock audio inside the tap itself (iOS): a silent blip before any await
      try { const o = ctx.createOscillator(), g = ctx.createGain(); g.gain.value = 0; o.connect(g).connect(ctx.destination); o.start(); o.stop(ctx.currentTime + 0.05); } catch { /* ignore */ }
    }
    // Wait until the audio clock really runs (resume is async; a suspended context's clock is frozen) and
    // give it a moment so getOutputTimestamp() is meaningful.
    if (ctx) {
      const c = ctx, wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
      try { await Promise.race([c.resume(), wait(1500)]); } catch { /* ignore */ }
      // iOS can sit in 'interrupted' for a moment while the audio session switches: one more try before giving up
      if (c.state !== 'running') { try { await Promise.race([c.resume(), wait(1000)]); } catch { /* ignore */ } }
      if (c.state !== 'running') { c.close().catch(() => {}); ctx = null; ac.current = null; }
      else await wait(200);
    }
    if (!ctx) setNoSound(true);
    if (sent.current) return;
    const lead = 600;
    // beatAt[k] = performance.now() time when beat k is HEARD. With audio, map the audio clock to the page clock
    // and add the output latency (speaker/Bluetooth): the old code assumed the click sounded the instant it was
    // scheduled, so the 1st interval (from the last beat) came out too long.
    let beatAt: number[];
    if (ctx) {
      const t0 = ctx.currentTime + lead / 1000;
      for (let k = 0; k < TEMPO_REF; k++) click(ctx, t0 + (k * I) / 1000, k === 0);
      const ts = (ctx as any).getOutputTimestamp?.() as { contextTime?: number; performanceTime?: number } | undefined;
      const lat = Number((ctx as any).outputLatency) || 0;
      const toPerf = ts && ts.performanceTime && ts.contextTime
        ? (T: number) => ts.performanceTime! + (T - ts.contextTime!) * 1000 // already at the output
        : (T: number) => performance.now() + (T - ctx!.currentTime) * 1000 + (lat || Number(ctx!.baseLatency) || 0) * 1000;
      beatAt = Array.from({ length: TEMPO_REF }, (_, k) => toPerf(t0 + (k * I) / 1000));
    } else {
      const base = performance.now() + lead;
      beatAt = Array.from({ length: TEMPO_REF }, (_, k) => base + k * I);
    }
    const now = performance.now();
    beatAt.forEach((at, k) => timers.current.push(setTimeout(() => { setBeat(k); timers.current.push(setTimeout(() => setBeat(-1), 130)); }, at - now)));
    lastRef.current = beatAt[TEMPO_REF - 1];
    const end = lastRef.current - now;
    timers.current.push(setTimeout(() => setPhase('tap'), Math.max(0, end + 60)));
    timers.current.push(setTimeout(finish, end + (TEMPO_TAPS + 1) * I + 3000));
  };
  const tap = (e?: Event) => {
    e?.preventDefault();
    if (phase !== 'tap' || sent.current) return;
    taps.current.push(performance.now() - lastRef.current);
    setN(taps.current.length); setFlash(true); setTimeout(() => setFlash(false), 90);
    if (taps.current.length >= TEMPO_TAPS) finish();
  };
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.code === 'Space') tap(e); };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  });

  const mine = result && Array.isArray(result.answer) ? (result.answer as number[]) : null;
  // every interval vs the beat; the 1st one runs from the last beat you heard (t = 0) to your 1st tap
  const dev = mine ? mine.slice(0, TEMPO_TAPS).map((t, k) => Math.round(t - (k ? mine[k - 1] : 0) - I)) : [];
  return (
    <div class="stack">
      {phase === 'ready' && (
        <div class="card stack center-text">
          <p class="small muted" style={{ margin: 0 }}>🔊 Puja el volum. Sonaran {TEMPO_REF} cops; després toca {TEMPO_TAPS} cops seguint el ritme.</p>
          <button class="btn primary block" onClick={start}>Escolta el ritme</button>
        </div>
      )}
      {(phase === 'listen' || phase === 'tap') && (
        <button type="button" class={'tv-pad' + (phase === 'listen' ? ' listen' : '') + (beat >= 0 ? ' beat' : '') + (flash ? ' flash' : '')}
          onPointerDown={tap} aria-label="Toca seguint el ritme">
          <span>{phase === 'listen' ? (beat >= 0 ? beat + 1 : '👂') : 'TOCA'}</span>
        </button>
      )}
      {phase === 'tap' && <div class="tv-dots">{Array.from({ length: TEMPO_TAPS }, (_, i) => <span class={i < n ? 'on' : ''} />)}</div>}
      {phase === 'listen' && <p class="muted small center-text" style={{ margin: 0 }}>Escolta… El 1r toc teu va on aniria el {TEMPO_REF + 1}è cop.</p>}
      {noSound && <p class="small tv-lost center-text" style={{ margin: 0 }}>🔇 Aquest mòbil no ha deixat arrencar el so: segueix els flaixos. <a href="#/formatgets/so">Per què?</a></p>}
      {phase === 'done' && !result && <p class="muted center-text">{busy ? 'Calculant…' : '…'}</p>}
      {mine && (
        <div class="card stack tight">
          <TempoChart dev={dev} />
          <span class="small muted">Temps entre tocs vs. el ritme ({Math.round(I)} ms). El 1r es compta des de l'últim cop que sona.</span>
          <div class="tv-taps">
            {Array.from({ length: TEMPO_TAPS }, (_, k) => {
              const d = dev[k];
              return <span class={d === undefined ? 'miss' : q(d, 25, 60)}>{d === undefined ? '—' : (d > 0 ? '+' : '') + d}</span>;
            })}
          </div>
          <span class="small muted">ms · + lent, − ràpid · verd = molt bé</span>
        </div>
      )}
    </div>
  );
}

/** How far each interval between taps was from the beat (+ slow, − fast): the only thing Tempo scores. */
const q = (v: number, a: number, b: number) => (Math.abs(v) < a ? 'good' : Math.abs(v) < b ? 'meh' : 'bad');
export function TempoChart({ dev }: { dev: number[] }) {
  const M = Math.max(100, Math.ceil((Math.max(0, ...dev.map(Math.abs)) * 1.15) / 50) * 50); // headroom: points never touch the edge
  const L = 46, Rx = 330, T = 14, B = 150, mid = (T + B) / 2;
  const x = (k: number) => L + 14 + (k * (Rx - L - 28)) / (TEMPO_TAPS - 1);
  const y = (v: number) => mid - (Math.max(-M, Math.min(M, v)) / M) * ((B - T) / 2);
  const band = 25;
  return (
    <svg class="tv-tchart" viewBox="0 0 340 182" role="img" aria-label="Error de cada interval entre tocs">
      <rect x={L} y={y(band)} width={Rx - L} height={y(-band) - y(band)} class="band" />
      <line x1={L} x2={Rx} y1={mid} y2={mid} class="zero" />
      <line x1={L} x2={L} y1={T} y2={B} class="axis" />
      <text x={L - 6} y={y(M) + 4} class="lab" text-anchor="end">+{M}</text>
      <text x={L - 6} y={mid + 4} class="lab" text-anchor="end">0</text>
      <text x={L - 6} y={y(-M) + 4} class="lab" text-anchor="end">−{M}</text>
      <text x={L - 6} y={y(M) + 17} class="lab" text-anchor="end">lent</text>
      <text x={L - 6} y={y(-M) - 9} class="lab" text-anchor="end">ràpid</text>
      {dev.length > 1 && <polyline points={dev.map((v, k) => x(k) + ',' + y(v)).join(' ')} class="path" />}
      {dev.map((v, k) => <circle cx={x(k)} cy={y(v)} r={6} class={'dot ' + q(v, 25, 60)} />)}
      {Array.from({ length: TEMPO_TAPS }, (_, k) => <text x={x(k)} y={B + 14} class="lab" text-anchor="middle">{k === 0 ? '♪→1' : k + '→' + (k + 1)}</text>)}
      <text x={(L + Rx) / 2} y={B + 30} class="lab" text-anchor="middle">♪ = últim cop que sona · <tspan class="good">franja verda = molt bé</tspan></text>
    </svg>
  );
}

// ───────────────────────── Angle ─────────────────────────
const S = 300, C = 150, R = 118;
const pt = (deg: number, r = R) => [C + r * Math.cos((deg * Math.PI) / 180), C - r * Math.sin((deg * Math.PI) / 180)];
function svgPoint(svg: SVGSVGElement, e: PointerEvent, w: number, h: number) {
  const r = svg.getBoundingClientRect();
  return [((e.clientX - r.left) * w) / r.width, ((e.clientY - r.top) * h) / r.height];
}

export function Angle({ params, onSubmit, result, busy }: GameProps<AngleP>) {
  // acc = accumulated counterclockwise angle (can go past 360°); unwrapped from the pointer's raw angle
  const [acc, setAcc] = useState<number>(result ? Number(result.answer) : 0);
  const [moved, setMoved] = useState(!!result);
  const drag = useRef(false);
  const last = useRef(0);
  const svg = useRef<SVGSVGElement>(null);
  const rawAt = (e: PointerEvent) => {
    const [x, y] = svgPoint(svg.current!, e, S, S);
    return (((Math.atan2(C - y, x - C) * 180) / Math.PI) + 360) % 360;
  };
  const down = (e: PointerEvent) => {
    if (result) return;
    drag.current = true; (e.currentTarget as any).setPointerCapture?.(e.pointerId);
    last.current = ((acc % 360) + 360) % 360; // continue from where the hand is
    move(e);
  };
  const move = (e: PointerEvent) => {
    if (!drag.current || result) return;
    const raw = rawAt(e);
    let d = raw - last.current;
    if (d > 180) d -= 360; else if (d < -180) d += 360;
    last.current = raw;
    setAcc((v) => Math.max(0, v + d)); setMoved(true);
  };
  const a = ((acc % 360) + 360) % 360, turns = Math.floor(acc / 360);
  const arc = (deg: number, r: number) => {
    const [x, y] = pt(deg, r);
    return `M ${C} ${C} L ${C + r} ${C} A ${r} ${r} 0 ${deg > 180 ? 1 : 0} 0 ${x} ${y} Z`;
  };
  const [hx, hy] = pt(a);
  const [tx, ty] = pt(params.target, R + 14);
  const send = () => onSubmit(moved ? Math.round(acc * 10) / 10 : null);
  return (
    <div class="stack">
      <p class="tv-ask">Fes un angle de <b>{params.target}°</b></p>
      {!result && !busy && <TimeLimit onEnd={send} />}
      <svg ref={svg} viewBox={`0 0 ${S} ${S}`} class="tv-svg tv-angle"
        onPointerDown={down} onPointerMove={move} onPointerUp={() => { drag.current = false; }}>
        <circle cx={C} cy={C} r={R} class="tv-ring" />
        {turns > 0 && <circle cx={C} cy={C} r={R * 0.62} class="tv-turns" />}
        {moved && a > 0.5 && <path d={arc(a, R * 0.45)} class="tv-wedge" />}
        <text x={C} y={C + R * 0.45 + 30} class="tv-label" text-anchor="middle">{turns === 0 ? '' : `${turns} ${turns === 1 ? 'volta' : 'voltes'} ↺`}</text>
        <line x1={C} y1={C} x2={C + R} y2={C} class="tv-base" />
        <line x1={C} y1={C} x2={hx} y2={hy} class="tv-hand" />
        <circle cx={hx} cy={hy} r={15} class="tv-knob" />
        <circle cx={C} cy={C} r={5} class="tv-hub" />
        {result && <><line x1={C} y1={C} x2={tx} y2={ty} class="tv-target" /><circle cx={tx} cy={ty} r={6} class="tv-target-dot" /></>}
      </svg>
      {!result && <p class="muted small center-text" style={{ margin: 0 }}>Arrossega la bola. 0° és la línia de la dreta i es compta en sentit antihorari ↺{params.target > 360 ? '. Les voltes senceres compten!' : ''}</p>}
      {!result && <button class="btn primary block" disabled={busy || !moved} onClick={send}>{busy ? '…' : 'Enviar'}</button>}
    </div>
  );
}

// ───────────────────────── Fraccions (id 'split') ─────────────────────────
const SW = 400, X0 = 24, X1 = 376, LY = 46;
export function Split({ params, onSubmit, result, busy }: GameProps<SplitP>) {
  const [x, setX] = useState<number | null>(result ? Number(result.answer) : null);
  const drag = useRef(false);
  const svg = useRef<SVGSVGElement>(null);
  const move = (e: PointerEvent) => {
    if (!drag.current || result) return;
    const [px] = svgPoint(svg.current!, e, SW, 90);
    setX(Math.min(1, Math.max(0, (px - X0) / (X1 - X0))));
  };
  const toX = (f: number) => X0 + f * (X1 - X0);
  const left = params.from === 'left';
  const send = () => onSubmit(x === null ? null : Math.round(x * 10000) / 10000);
  return (
    <div class="stack">
      <p class="tv-ask">Marca <b>{params.label}</b> des de l'extrem <b>{left ? 'esquerre ⬅️' : 'dret ➡️'}</b></p>
      {!result && !busy && <TimeLimit onEnd={send} />}
      <svg ref={svg} viewBox={`0 0 ${SW} 90`} class="tv-svg tv-split"
        onPointerDown={(e) => { drag.current = true; (e.currentTarget as any).setPointerCapture?.(e.pointerId); move(e); }}
        onPointerMove={move} onPointerUp={() => { drag.current = false; }}>
        <rect x="0" y="0" width={SW} height="90" fill="transparent" />
        {x !== null && <rect x={Math.min(toX(x), left ? X0 : X1)} y={LY - 14} width={Math.abs(toX(x) - (left ? X0 : X1))} height={28} rx={6} class="tv-sel" />}
        <line x1={X0} y1={LY} x2={X1} y2={LY} class="tv-line" />
        <line x1={X0} y1={LY - 12} x2={X0} y2={LY + 12} class="tv-line" />
        <line x1={X1} y1={LY - 12} x2={X1} y2={LY + 12} class="tv-line" />
        <circle cx={left ? X0 : X1} cy={LY} r={7} class="tv-start" />
        <text x={left ? X0 : X1} y={LY + 34} class="tv-label" text-anchor="middle">0</text>
        {x !== null && <><line x1={toX(x)} y1={LY - 22} x2={toX(x)} y2={LY + 22} class="tv-mark" /><circle cx={toX(x)} cy={LY - 24} r={8} class="tv-knob" /></>}
        {result && <><line x1={toX(params.target)} y1={LY - 16} x2={toX(params.target)} y2={LY + 16} class="tv-target" /></>}
      </svg>
      {!result && <p class="muted small center-text" style={{ margin: 0 }}>Toca o arrossega sobre la línia.</p>}
      {!result && <button class="btn primary block" disabled={busy || x === null} onClick={send}>{busy ? '…' : 'Enviar'}</button>}
    </div>
  );
}

// ───────────────────────── Track ─────────────────────────
const GY = TRACK_H + 20; // ground line (svg y)
export function Track({ params, resumed, onSubmit, result, busy }: GameProps<TrackP>) {
  const [phase, setPhase] = useState<'count' | 'fly' | 'input'>(resumed || result ? 'input' : 'count');
  const [ball, setBall] = useState<{ x: number; y: number } | null>(null);
  const [x, setX] = useState<number | null>(result ? Number(result.answer) : null);
  const drag = useRef(false);
  const svg = useRef<SVGSVGElement>(null);
  useEffect(() => {
    if (phase !== 'fly') return;
    const t0 = performance.now();
    let raf = 0;
    const step = (now: number) => {
      const t = (now - t0) / 1000;
      if (t >= params.hide) { setBall(null); setPhase('input'); return; }
      setBall(trackAt(params, t));
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [phase]);
  const move = (e: PointerEvent) => {
    if (!drag.current || result || phase !== 'input') return;
    const [px] = svgPoint(svg.current!, e, TRACK_W, GY + 30);
    setX(Math.min(TRACK_W, Math.max(0, px)));
  };
  const path = result ? Array.from({ length: 121 }, (_, i) => { const p = trackAt(params, (params.T * i) / 120); return `${p.x},${GY - p.y}`; }).join(' ') : '';
  return (
    <div class="stack">
      <svg ref={svg} viewBox={`0 0 ${TRACK_W} ${GY + 30}`} class="tv-svg tv-track"
        onPointerDown={(e) => { drag.current = true; (e.currentTarget as any).setPointerCapture?.(e.pointerId); move(e); }}
        onPointerMove={move} onPointerUp={() => { drag.current = false; }}>
        <rect x="0" y="0" width={TRACK_W} height={GY + 30} class="tv-sky" />
        <line x1="0" y1={GY} x2={TRACK_W} y2={GY} class="tv-ground" />
        <line x1={TRACK_W - 3} y1="0" x2={TRACK_W - 3} y2={GY} class="tv-wall" />
        <circle cx={params.x0} cy={GY - params.y0} r={6} class="tv-launch" />
        {phase === 'count' && <foreignObject x="0" y="0" width={TRACK_W} height={GY}><Countdown onDone={() => setPhase('fly')} /></foreignObject>}
        {ball && <Basketball x={ball.x} y={GY - ball.y} rot={ball.x * 1.4} />}
        {result && <polyline points={path} class="tv-path" />}
        {result && <circle cx={params.land} cy={GY} r={9} class="tv-target-dot" />}
        {x !== null && <><line x1={x} y1={GY - 40} x2={x} y2={GY + 18} class="tv-mark" /><circle cx={x} cy={GY - 46} r={11} class="tv-knob" /></>}
      </svg>
      {phase === 'input' && !result && <p class="muted small center-text" style={{ margin: 0 }}>{resumed ? 'Ja havies vist el llançament. ' : ''}Toca o arrossega on caurà la pilota.</p>}
      {phase === 'input' && !result && <button class="btn primary block" disabled={busy || x === null} onClick={() => onSubmit(Math.round(x!))}>{busy ? '…' : 'Enviar'}</button>}
    </div>
  );
}

function Basketball({ x, y, rot }: { x: number; y: number; rot: number }) {
  return (
    <g transform={`translate(${x} ${y}) rotate(${rot}) scale(1.05)`} class="tv-ball">
      <circle r="15" fill="#e8762b" stroke="#2a1306" stroke-width="2" />
      <path d="M -15 0 H 15 M 0 -15 V 15 M -10.6 -10.6 Q -4 0 -10.6 10.6 M 10.6 -10.6 Q 4 0 10.6 10.6" fill="none" stroke="#2a1306" stroke-width="1.8" stroke-linecap="round" />
    </g>
  );
}

// ───────────────────────── Esquiva ─────────────────────────
export function Esquiva({ params, onSubmit, result, busy }: GameProps<EsquivaP>) {
  const [phase, setPhase] = useState<'ready' | 'play' | 'dead'>(result ? 'dead' : 'ready');
  const [why, setWhy] = useState('');
  const [secs, setSecs] = useState(result ? Number(result.answer) / 1000 : 0);
  const cv = useRef<HTMLCanvasElement>(null);
  const st = useRef({ px: 0.5, py: ESQ_H / 2, t0: 0, raf: 0, over: false });
  const balls = useRef(esquivaBalls(params));

  const size = () => { const c = cv.current!; return { w: c.clientWidth, h: c.clientWidth * ESQ_H }; };
  const draw = (tSec: number, hitIdx = -1) => {
    const c = cv.current; if (!c) return;
    const { w, h } = size(), dpr = window.devicePixelRatio || 1;
    if (c.width !== Math.round(w * dpr)) { c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); }
    const g = c.getContext('2d')!;
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h);
    balls.current.forEach((b, i) => {
      if (b.t > tSec) return;
      const dt = tSec - b.t, x = b.x + b.vx * dt, y = b.y + b.vy * dt;
      if (x < -0.2 || x > 1.2 || y < -0.2 || y > ESQ_H + 0.2) return;
      g.beginPath(); g.arc(x * w, y * w, b.r * w, 0, Math.PI * 2);
      g.fillStyle = i === hitIdx ? '#ff6b6b' : '#ff8a5b'; g.fill();
    });
    const s = st.current;
    g.beginPath(); g.arc(s.px * w, s.py * w, ESQ_PR * w, 0, Math.PI * 2); g.fillStyle = '#5be3a8'; g.fill();
    g.lineWidth = 2; g.strokeStyle = '#0006'; g.stroke();
  };
  useEffect(() => { if (phase === 'ready') draw(0); }, [phase]);
  useEffect(() => () => cancelAnimationFrame(st.current.raf), []);

  const die = (reason: string) => {
    const s = st.current;
    if (s.over) return;
    s.over = true; cancelAnimationFrame(s.raf);
    const ms = Math.min(ESQ_MAX_MS, Math.round(performance.now() - s.t0));
    setSecs(ms / 1000); setWhy(reason); setPhase('dead');
    onSubmit(ms);
  };
  const loop = () => {
    const s = st.current;
    if (s.over) return;
    const t = (performance.now() - s.t0) / 1000;
    if (t * 1000 >= ESQ_MAX_MS) return die('Temps màxim!');
    let hit = -1;
    balls.current.forEach((b, i) => {
      if (hit >= 0 || b.t > t) return;
      const dt = t - b.t, x = b.x + b.vx * dt, y = b.y + b.vy * dt;
      if (Math.hypot(x - s.px, y - s.py) < b.r + ESQ_PR * 0.85) hit = i;
    });
    draw(t, hit);
    setSecs(t);
    if (hit >= 0) return die('T\'han tocat 💥');
    s.raf = requestAnimationFrame(loop);
  };
  const toField = (e: PointerEvent) => {
    const r = cv.current!.getBoundingClientRect();
    // the dot sits a bit above the finger (touch only) so the finger doesn't hide it
    const lift = e.pointerType === 'touch' ? 0.09 : 0;
    return { x: Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), y: Math.min(ESQ_H, Math.max(0, (e.clientY - r.top) / r.width - lift)) };
  };
  const down = (e: PointerEvent) => {
    e.preventDefault();
    if (phase !== 'ready' || result) return;
    (e.currentTarget as any).setPointerCapture?.(e.pointerId);
    const p = toField(e), s = st.current;
    s.px = p.x; s.py = p.y; s.t0 = performance.now(); s.over = false;
    setPhase('play'); s.raf = requestAnimationFrame(loop);
  };
  const move = (e: PointerEvent) => {
    if (phase !== 'play') return;
    e.preventDefault();
    const p = toField(e); st.current.px = p.x; st.current.py = p.y;
  };
  const up = () => { if (phase === 'play') die('Has aixecat el dit ☝️'); };

  return (
    <div class="stack">
      <div class="tv-esq-wrap">
        <canvas ref={cv} class="tv-esq" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onLostPointerCapture={up} />
        {phase === 'ready' && <div class="tv-esq-hint">👆 Posa el dit aquí i no l'aixequis</div>}
        {phase === 'play' && <div class="tv-esq-time">{secs.toFixed(1).replace('.', ',')} s</div>}
        {phase === 'dead' && <div class="tv-esq-hint dead">{why || 'Fi'}<br /><b>{secs.toFixed(1).replace('.', ',')} s</b>{busy && ' …'}</div>}
      </div>
    </div>
  );
}


// ───────────────────────── La paperera (Superdiumenge) ─────────────────────────
const PAPER_VERDICT: Record<PaperVerdict, string> = {
  in: 'Dins! 🎉', rim: 'Ha tocat la vora 😬', long: 'Massa fort', short: 'Massa fluix', left: 'Desviada a l\'esquerra ←', right: 'Desviada a la dreta →',
};
const PAPER_TIME = 1; // animation speed (× real time): the flight time is already tuned to be readable (paperFlight)
/** Camera behind the thrower: world (m) → canvas px. */
function paperCam(w: number, h: number) {
  const camH = 1.5, zc = 0.6, F = w * 0.95, hy = h * 0.3;
  return (x: number, y: number, z: number) => { const k = F / (z + zc); return { x: w / 2 + x * k, y: hy + (camH - y) * k, k }; };
}
/** Face cutouts of the people in a scene (member avatars, loaded once). */
const faceCache = new Map<string, HTMLImageElement | null>();
function sceneFaces(scene: PaperScene): SceneFace[] {
  return SCENE_PEOPLE[scene].map((nick) => {
    if (!faceCache.has(nick)) {
      const m = getState().data.members.find((x) => x.nickname.toLowerCase() === nick.toLowerCase());
      let img: HTMLImageElement | null = null;
      if (m?.avatar_data) { img = new Image(); img.src = m.avatar_data; }
      faceCache.set(nick, img);
    }
    return { nickname: nick, img: faceCache.get(nick)! };
  });
}
function drawPaperScene(c: HTMLCanvasElement, l: PaperLevel, ball: { x: number; y: number; z: number } | null, inside: boolean, fanA: number, scene: PaperScene) {
  // the scene is laid out for a 1 : 1.3 field; a taller canvas (full screen on a phone) shows it at full height and crops its sides
  const cw = c.clientWidth, h = c.clientHeight || cw * 1.3, w = Math.max(cw, h / 1.3), off = (w - cw) / 2, dpr = window.devicePixelRatio || 1;
  if (c.width !== Math.round(cw * dpr) || c.height !== Math.round(h * dpr)) { c.width = Math.round(cw * dpr); c.height = Math.round(h * dpr); }
  const g = c.getContext('2d')!, P = paperCam(w, h);
  g.setTransform(dpr, 0, 0, dpr, -off * dpr, 0);
  drawPaperBackground(g, w, h, scene, P, sceneFaces(scene), performance.now() / 1000);
  // fan (on the side the wind comes from)
  if (l.wind) {
    // small floor fan (illustrated body 274x600: cage centre (137,137) r 137, base centre y 570), kept low so it hides less of the scene
    const side = l.wind > 0 ? -1 : 1, fz = Math.max(2, l.D * 0.6), fx = side * (scene === 'bici' ? 0.45 : Math.min(1.4, 0.32 * (fz + 0.6))), base = P(fx, 0, fz), top = P(fx, 0.62, fz); // on the road (not over the riders) in bici
    const k = (base.y - top.y) / 433, r = 137 * k, body = fanBody(), bl = fanBlades();
    if (bl) { const s = r * 1.85; g.save(); g.translate(top.x, top.y); g.rotate(fanA * 2); g.drawImage(bl, -s / 2, -s / 2, s, s); g.restore(); }
    if (body) g.drawImage(body, top.x - 137 * k, top.y - 137 * k, 274 * k, 600 * k);
    else {
      g.strokeStyle = '#9aa3b8'; g.lineWidth = Math.max(2, 0.04 * top.k); g.beginPath(); g.moveTo(base.x, base.y); g.lineTo(top.x, top.y + r); g.stroke();
      g.strokeStyle = '#555'; g.lineWidth = 1.5; g.beginPath(); g.arc(top.x, top.y, r, 0, Math.PI * 2); g.stroke();
    }
    // wind streaks
    g.strokeStyle = '#ffffff30'; g.lineWidth = 2;
    for (let i = 0; i < 3; i++) { const y = top.y - r * 0.6 + i * r * 0.6, x0 = top.x - side * r * 1.2, len = Math.min(w * 0.35, 18 * Math.abs(l.wind)); g.beginPath(); g.moveTo(x0, y); g.lineTo(x0 - side * len, y); g.stroke(); }
  }
  // bin
  const top = P(0, PAPER.rim, l.D), bot = P(0, 0, l.D), rx = PAPER.rOpen * top.k, ry = rx * Math.min(0.55, Math.max(0.12, (1.5 - PAPER.rim) / (l.D + 0.6) * 1.3));
  const brx = PAPER.rOpen * 0.78 * bot.k, bry = brx * 0.3;
  const drawBall = (b: { x: number; y: number; z: number }) => {
    const s = P(b.x, 0, b.z), p = P(b.x, b.y, b.z), r = Math.max(3, Math.min(34, PAPER.rBall * p.k)), rot = b.z * 2.2 + b.x;
    if (!inside) { g.fillStyle = '#0005'; g.beginPath(); g.ellipse(s.x, s.y, r, r * 0.35, 0, 0, Math.PI * 2); g.fill(); }
    drawCrumple(g, p.x, p.y, r, rot, scene);
  };
  // wire-mesh bin: back half → (ball inside) → front half, so a basket is seen through the mesh
  const ring = (u: number) => ({ x: top.x + (bot.x - top.x) * u, y: top.y + (bot.y - top.y) * u, rx: rx + (brx - rx) * u, ry: ry + (bry - ry) * u });
  const mesh = (front: boolean) => {
    const a0 = front ? 0 : Math.PI, a1 = front ? Math.PI : 2 * Math.PI, lw = Math.max(1, 0.012 * top.k);
    g.strokeStyle = front ? '#c9cfdc' : '#7d8496'; g.lineWidth = lw;
    for (let k = 0; k <= 12; k++) {
      const a = a0 + ((a1 - a0) * k) / 12;
      g.beginPath(); g.moveTo(top.x + rx * Math.cos(a), top.y + ry * Math.sin(a)); g.lineTo(bot.x + brx * Math.cos(a), bot.y + bry * Math.sin(a)); g.stroke();
    }
    for (const u of [0.25, 0.5, 0.75]) { const q = ring(u); g.beginPath(); g.ellipse(q.x, q.y, q.rx, q.ry, 0, a0, a1); g.stroke(); }
  };
  const behind = ball && (inside || ball.z > l.D);
  g.fillStyle = '#0006'; g.beginPath(); g.ellipse(bot.x, bot.y, brx * 1.15, bry * 1.3, 0, 0, Math.PI * 2); g.fill();
  if (ball && behind && !inside) drawBall(ball);
  g.fillStyle = '#2a2836'; g.beginPath(); g.ellipse(bot.x, bot.y, brx, bry, 0, 0, Math.PI * 2); g.fill(); // floor of the bin
  mesh(false);
  if (ball && inside) drawBall(ball);
  g.fillStyle = '#a8afc222'; g.beginPath(); g.moveTo(top.x - rx, top.y); g.lineTo(bot.x - brx, bot.y); g.ellipse(bot.x, bot.y, brx, bry, 0, Math.PI, 0, true); g.lineTo(top.x + rx, top.y); g.ellipse(top.x, top.y, rx, ry, 0, 0, Math.PI); g.closePath(); g.fill();
  mesh(true);
  g.strokeStyle = '#e4e8f0'; g.lineWidth = Math.max(1.5, 0.03 * top.k); g.beginPath(); g.ellipse(top.x, top.y, rx, ry, 0, 0, Math.PI * 2); g.stroke();
  g.lineWidth = Math.max(1.2, 0.022 * bot.k); g.beginPath(); g.ellipse(bot.x, bot.y, brx, bry, 0, 0, Math.PI); g.stroke();
  if (ball && !behind) drawBall(ball);
}

/** The thrown "ball": crumpled banknotes (bank), a crumpled sheet of song lyrics (rehearsal room), an energy-bar wrapper (road). */
function drawCrumple(g: CanvasRenderingContext2D, x: number, y: number, r: number, rot: number, scene: PaperScene) {
  const im = ballImage(scene);
  if (im) { const s = r * 2.3; g.save(); g.translate(x, y); g.rotate(rot); g.drawImage(im, -s / 2, -s / 2, s, s * (im.naturalHeight / im.naturalWidth)); g.restore(); return; }
  const N = 9, pts: [number, number][] = [];
  for (let i = 0; i < N; i++) { const a = rot + (i / N) * Math.PI * 2, rr = r * (0.86 + 0.14 * Math.abs(Math.sin(i * 2.7 + 1.3))); pts.push([x + Math.cos(a) * rr, y + Math.sin(a) * rr]); }
  const path = () => { g.beginPath(); pts.forEach(([px, py], i) => (i ? g.lineTo(px, py) : g.moveTo(px, py))); g.closePath(); };
  const base = scene === 'banc' ? '#a9d48f' : scene === 'bici' ? '#c9ced8' : '#f6f3ea';
  g.save(); path(); g.fillStyle = base; g.fill(); g.clip();
  const lw = Math.max(1, r * 0.1), ca = Math.cos(rot), sa = Math.sin(rot);
  const L = (ax: number, ay: number, bx: number, by: number) => { g.beginPath(); g.moveTo(x + (ax * ca - ay * sa) * r, y + (ax * sa + ay * ca) * r); g.lineTo(x + (bx * ca - by * sa) * r, y + (bx * sa + by * ca) * r); g.stroke(); };
  if (scene === 'banc') { // euro notes: green with a beige band and a €
    g.fillStyle = '#e9dcb5'; g.beginPath(); g.ellipse(x - r * 0.25 * ca, y - r * 0.25 * sa, r * 0.45, r * 0.25, rot, 0, Math.PI * 2); g.fill();
    g.strokeStyle = '#5e9a4c'; g.lineWidth = lw; L(-0.8, -0.1, 0.1, 0.25); L(0.1, 0.25, 0.7, -0.4); L(-0.3, 0.6, 0.4, 0.4);
    if (r > 7) { g.fillStyle = '#2f6b2a'; g.font = `800 ${Math.round(r * 0.8)}px system-ui, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('€', x + r * 0.28, y + r * 0.1); }
  } else if (scene === 'bici') { // foil wrapper with a coloured band
    g.fillStyle = '#ff7a2f'; g.beginPath(); g.moveTo(x + (-1 * ca - -0.15 * sa) * r, y + (-1 * sa + -0.15 * ca) * r); g.lineTo(x + (1 * ca - -0.35 * sa) * r, y + (1 * sa + -0.35 * ca) * r); g.lineTo(x + (1 * ca - 0.15 * sa) * r, y + (1 * sa + 0.15 * ca) * r); g.lineTo(x + (-1 * ca - 0.35 * sa) * r, y + (-1 * sa + 0.35 * ca) * r); g.closePath(); g.fill();
    g.strokeStyle = '#ffffffcc'; g.lineWidth = lw; L(-0.6, -0.55, -0.1, -0.7); L(0.2, 0.55, 0.65, 0.35);
    g.strokeStyle = '#8b93a3'; L(-0.7, 0.5, 0.2, -0.1); L(0.3, -0.5, 0.8, 0.1);
  } else { // song lyrics: ruled lines + scribbles + a note
    g.strokeStyle = '#8fb3e8'; g.lineWidth = Math.max(0.8, r * 0.06);
    for (const v of [-0.5, -0.15, 0.2, 0.55]) L(-1, v, 1, v);
    g.strokeStyle = '#33313d'; g.lineWidth = Math.max(0.8, r * 0.07);
    L(-0.7, -0.3, 0.1, -0.3); L(-0.6, 0.05, 0.5, 0.05); L(-0.5, 0.38, 0.2, 0.38);
    g.strokeStyle = '#b9b2a3'; g.lineWidth = lw; L(-0.8, -0.7, 0.3, 0.6);
    if (r > 7) { g.fillStyle = '#c0392b'; g.font = `700 ${Math.round(r * 0.7)}px system-ui, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('♪', x + r * 0.45, y - r * 0.35); }
  }
  g.restore();
  path(); g.strokeStyle = '#00000040'; g.lineWidth = Math.max(1, r * 0.08); g.stroke();
}

/** La paperera: 10 throws (one attempt each) or, with `train`, unlimited practice at any level. */
export function Paperera({ params, onSubmit, result, busy, train = false }: GameProps<PaperP> & { train?: boolean }) {
  const levels = useRef(paperLevels(params)).current;
  const [i, setI] = useState(0);
  const [tLevel, setTLevel] = useState(0);
  const [trainL, setTrainL] = useState<PaperLevel>(() => paperLevels({ seed: (Math.random() * 2 ** 31) | 0 })[0]);
  const [shots, setShots] = useState<{ in: boolean; v: PaperVerdict; n: number }[]>(() => (Array.isArray(result?.answer) ? (result!.answer as any) : []));
  const [tryN, setTryN] = useState(1); // attempt of the current throw (1..PAPER_TRIES)
  const [flying, setFlying] = useState(false);
  const [verdict, setVerdict] = useState<PaperVerdict | null>(null);
  const [miss, setMiss] = useState(0);
  const [pow, setPow] = useState<number | null>(null); // training only: power of the last throw (to tune the feel)
  const cv = useRef<HTMLCanvasElement>(null);
  const drag = useRef<{ x: number; y: number } | null>(null);
  const raf = useRef(0), fly = useRef(0), fanA = useRef(0), sent = useRef(false);
  // finger trail: drawn bright while swiping, then kept faint (to aim the next attempt) until the next swipe
  const trail = useRef<{ x: number; y: number; t: number }[]>([]), live = useRef(false);
  const drawTrail = () => {
    const c = cv.current, t = trail.current; if (!c || t.length < 2) return;
    const g = c.getContext('2d')!, dpr = window.devicePixelRatio || 1;
    g.save(); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.lineCap = 'round'; g.lineJoin = 'round';
    g.strokeStyle = live.current ? '#ffffffb0' : '#ffffff55'; g.lineWidth = live.current ? 10 : 7;
    g.shadowColor = '#0008'; g.shadowBlur = 6;
    g.beginPath(); g.moveTo(t[0].x, t[0].y); for (const p of t) g.lineTo(p.x, p.y); g.stroke();
    g.shadowBlur = 0; g.fillStyle = g.strokeStyle; g.beginPath(); g.arc(t[0].x, t[0].y, g.lineWidth * 0.9, 0, Math.PI * 2); g.fill();
    g.restore();
  };
  useEffect(() => { preloadArt(); return () => cancelAnimationFrame(fly.current); }, []);
  const done = !train && (shots.length >= PAPER_THROWS || !!result);
  const level = train ? trainL : levels[Math.min(i, PAPER_THROWS - 1)];
  const scene = sceneForThrow(train ? tLevel : Math.min(i, PAPER_THROWS - 1));
  const [muted, setMuted] = useState(musicMuted());
  const au = useAudioState();
  const [late, setLate] = useState(false); // give the unlock a moment before offering the «activa la música» button
  const [help, setHelp] = useState(false);
  useEffect(() => { const t = setTimeout(() => setLate(true), 700); return () => clearTimeout(t); }, []);
  useEffect(() => { musicPlay(done ? null : scene); }, [scene, done]);
  useEffect(() => () => musicStop(), []);
  const idle = () => {
    const loop = () => { fanA.current += 0.02 + Math.abs(level.wind) * 0.06; if (cv.current) { drawPaperScene(cv.current, level, { x: 0, y: PAPER.y0, z: 0 }, false, fanA.current, scene); drawTrail(); } raf.current = requestAnimationFrame(loop); };
    cancelAnimationFrame(raf.current); raf.current = requestAnimationFrame(loop);
  };
  useEffect(() => { if (!flying && !done) idle(); else if (done && cv.current) { cancelAnimationFrame(raf.current); drawPaperScene(cv.current, level, null, false, fanA.current, scene); } return () => cancelAnimationFrame(raf.current); }, [flying, done, level, scene]);

  const throwIt = (power: number, ang: number) => {
    const s: PaperShot = paperThrow(level, power, ang), t0 = performance.now();
    setFlying(true); setVerdict(null); cancelAnimationFrame(raf.current); // (the idle loop uses raf, the flight uses fly)
    const tRim = s.T - (s.inBin ? 0.25 : 0);
    const loop = () => {
      const t = ((performance.now() - t0) / 1000) * PAPER_TIME;
      fanA.current += 0.02 + Math.abs(level.wind) * 0.06;
      const b = s.pos(Math.min(t, s.T));
      if (cv.current) { drawPaperScene(cv.current, level, b, s.inBin && t > tRim, fanA.current, scene); drawTrail(); }
      if (t < s.T + 0.35) { fly.current = requestAnimationFrame(loop); return; }
      setVerdict(s.verdict); setMiss(s.miss);
      setTimeout(() => {
        setVerdict(null); setFlying(false);
        if (train) { setTrainL(paperLevels({ seed: (Math.random() * 2 ** 31) | 0 })[tLevel]); return; }
        if (!s.inBin && tryN < PAPER_TRIES) { setTryN(tryN + 1); return; } // missed: another attempt at the same throw
        const next = [...shots, { in: s.inBin, v: s.verdict, n: tryN }];
        setShots(next); setI(next.length); setTryN(1); trail.current = [];
        if (next.length >= PAPER_THROWS && !sent.current) { sent.current = true; onSubmit(next); }
      }, 1100);
    };
    fly.current = requestAnimationFrame(loop);
  };
  const down = (e: PointerEvent) => {
    if (flying || done || busy) return;
    e.preventDefault(); (e.currentTarget as any).setPointerCapture?.(e.pointerId);
    drag.current = { x: e.clientX, y: e.clientY };
    const rc = cv.current!.getBoundingClientRect();
    trail.current = [{ x: e.clientX - rc.left, y: e.clientY - rc.top, t: e.timeStamp }]; live.current = true;
  };
  const move = (e: PointerEvent) => {
    if (!drag.current) return;
    const rc = cv.current!.getBoundingClientRect();
    trail.current.push({ x: e.clientX - rc.left, y: e.clientY - rc.top, t: e.timeStamp });
  };
  const up = (e: PointerEvent) => {
    const d = drag.current; drag.current = null; live.current = false;
    if (!d || flying || done) return;
    const rc = cv.current!.getBoundingClientRect();
    const tr = trail.current.length > 1 ? trail.current : [...trail.current, { x: e.clientX - rc.left, y: e.clientY - rc.top, t: e.timeStamp }];
    // power mostly from the swipe's length (in viewport heights), aim from its smoothed direction (readSwipe)
    const sw = readSwipe(tr, window.innerHeight || rc.height);
    if (!sw) { trail.current = []; return; } // too short or downwards: no throw
    if (train) setPow(Math.round(sw.raw * 100));
    throwIt(sw.raw, sw.ang);
  };
  const pickLevel = (n: number) => { const k = (n + PAPER_THROWS) % PAPER_THROWS; setTLevel(k); setTrainL(paperLevels({ seed: (Math.random() * 2 ** 31) | 0 })[k]); };
  const made = shots.filter((s) => s.in).length;
  return (
    <div class="stack">
      {train ? (
        <div class="row small-gap" style={{ justifyContent: 'center' }}>
          <button class="btn small" disabled={flying} onClick={() => pickLevel(tLevel - 1)}>‹</button>
          <b class="small">Nivell {tLevel + 1} de {PAPER_THROWS}</b>
          <button class="btn small" disabled={flying} onClick={() => pickLevel(tLevel + 1)}>›</button>
        </div>
      ) : (
        <div class="tv-paper-dots">{Array.from({ length: PAPER_THROWS }, (_, k) => <span class={k < shots.length ? (shots[k].in ? (shots[k].n > 1 ? 'in two' : 'in') : 'out') : k === i ? 'cur' + (tryN > 1 ? ' two' : '') : ''} />)}</div>
      )}
      <div class="tv-esq-wrap">
        <canvas ref={cv} class={'tv-esq tv-paper' + (train ? ' train' : '')} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={() => { drag.current = null; live.current = false; trail.current = []; }} />
        {hasMusic(scene) && !done && <button type="button" class="tv-paper-mute" aria-label={muted ? 'Activa la música' : 'Silencia la música'}
          onClick={() => { setMusicMuted(!muted); setMuted(!muted); }}>{muted ? '🔇' : '🔊'}</button>}
        {/* An iPhone only lets sound start in a tap, never in a swipe: if the music isn't running, offer a real button */}
        {hasMusic(scene) && !done && !muted && late && au !== 'running' && !help && (
          <button type="button" class="tv-paper-sound" onClick={() => { if (au === 'broken') setHelp(true); else musicPrime(); }}>
            {au === 'broken' ? '🔇 Sense so? Toca aquí' : '🔇 Toca aquí per activar la música'}
          </button>
        )}
        {help && (
          <div class="tv-paper-help">
            <b>🔇 Aquest {isIOS() ? 'iPhone' : 'mòbil'} no deixa arrencar el so</b>
            {isIOS() && isStandalone()
              ? <span class="small">Passa en alguns iPhones quan el joc s'obre des de la icona de la pantalla d'inici (és un error d'iOS). Obre'l a Safari i hi sonarà, o actualitza l'iPhone.</span>
              : <span class="small">Tanca el joc del tot, torna'l a obrir i puja el volum amb els botons del lateral.</span>}
            <span class="small">Pots seguir jugant sense música: no afecta la partida.</span>
            <div class="row" style={{ gap: '.5rem', justifyContent: 'center' }}>
              <button type="button" class="btn small" onClick={() => { setHelp(false); musicPrime(); }}>Torna-ho a provar</button>
              <button type="button" class="btn small" onClick={() => { setHelp(false); setMusicMuted(true); setMuted(true); }}>Jugar sense música</button>
            </div>
          </div>
        )}
        <div class="tv-paper-hud">
          <span>{train ? 'Entrenament' : `Tir ${Math.min(i + 1, PAPER_THROWS)}/${PAPER_THROWS}` + (done ? '' : ` · intent ${tryN}/${PAPER_TRIES}`)}</span>
          <span>📏 {String(level.D).replace('.', ',')} m</span>
          <span>{level.wind ? `💨 ${level.wind > 0 ? '→' : '←'} ${String(Math.abs(level.wind)).replace('.', ',')}` : '💨 0'}</span>
          {train && pow !== null && <span>💪 {pow} %</span>}
        </div>
        {!flying && !done && !verdict && <div class="tv-esq-hint">👆 Llisca cap amunt: com més llarg, més fort</div>}
        {verdict && <div class={'tv-esq-hint dead' + (verdict === 'in' ? ' good' : '')}>{PAPER_VERDICT[verdict]}{(verdict === 'short' || verdict === 'long') && miss !== 0 && <><br /><span class="small">{verdict === 'short' ? 'Hi falten' : 'Te\'n passes'} {String(Math.abs(miss)).replace('.', ',')} m</span></>}{!train && verdict !== 'in' && tryN < PAPER_TRIES && <><br /><span class="small">Segon intent!</span></>}</div>}
        {done && <div class="tv-esq-hint dead">Fi!<br /><b>{made}/{PAPER_THROWS}</b><br /><span class="small">{shots.reduce((a, s) => a + (s.n ?? 1), 0)} intents</span>{busy && ' …'}</div>}
      </div>
    </div>
  );
}

export function Game({ game, ...p }: { game: TvGame } & GameProps<SensParams>) {
  if (game === 'ovelles') return <Ovelles {...(p as GameProps<OvellesP>)} />;
  if (game === 'tempo') return <Tempo {...(p as GameProps<TempoP>)} />;
  if (game === 'angle') return <Angle {...(p as GameProps<AngleP>)} />;
  if (game === 'split') return <Split {...(p as GameProps<SplitP>)} />;
  if (game === 'esquiva') return <Esquiva {...(p as GameProps<EsquivaP>)} />;
  if (game === 'paperera') return <Paperera {...(p as GameProps<PaperP>)} />;
  return <Track {...(p as GameProps<TrackP>)} />;
}
