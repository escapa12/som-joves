// «El signe perdut» (Superdiumenge of 2027-01-03; training at #/formatgets/signe/entrena). 20 operations, draw the missing sign; fastest time wins, +2 s per mistake.
// The clock never counts the time the app waits to be sure a drawing is finished (a − could still become a + or a ÷): it stops when the finger lifts.
import { useEffect, useRef, useState } from 'preact/hooks';
import { api } from '../../core/store';
import { Header } from '../../ui/components';
import type { SigneP } from './logic';
import { signs, genSums, N_SUMS, OFFICIAL_SEED, OPS, PENALTY, readSign, type Op, type Stroke, type Sum } from './signe';

const NAME: Record<Op, string> = { '+': 'suma', '−': 'resta', '×': 'multiplicació', '÷': 'divisió' };
const secs = (ms: number) => (ms / 1000).toFixed(1).replace('.', ',') + ' s';
const buzz = (ms: number) => { try { navigator.vibrate?.(ms); } catch { /* not available */ } };

/** Where you draw. onSign(sign, when the finger was lifted) · onHold(t): waiting since t to see if there's more (null = drawing again) · onMiss: not a sign. */
function Pad({ onSign, onHold, onMiss, hint }: { onSign: (op: Op, at: number) => void; onHold?: (at: number | null) => void; onMiss?: () => void; hint?: string }) {
  const cv = useRef<HTMLCanvasElement>(null);
  const cb = useRef({ onSign, onHold, onMiss }); cb.current = { onSign, onHold, onMiss };
  const [empty, setEmpty] = useState(true);
  useEffect(() => {
    const c = cv.current!, x = c.getContext('2d')!;
    let strokes: Stroke[] = [], ends: number[] = [], id: number | null = null, timer = 0, W = 0, H = 0;
    const paint = () => {
      x.clearRect(0, 0, W, H);
      x.lineWidth = 9; x.lineCap = x.lineJoin = 'round'; x.strokeStyle = x.fillStyle = '#ffcc33';
      for (const s of strokes) {
        x.beginPath(); x.moveTo(s[0].x, s[0].y);
        for (const p of s) x.lineTo(p.x, p.y);
        x.lineTo(s[s.length - 1].x + 0.1, s[s.length - 1].y); x.stroke();
      }
    };
    const fit = () => { const r = c.getBoundingClientRect(), d = Math.min(3, devicePixelRatio || 1); W = r.width; H = r.height; c.width = W * d; c.height = H * d; x.setTransform(d, 0, 0, d, 0, 0); paint(); };
    const at = (e: PointerEvent) => { const r = c.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
    const wipe = () => { strokes = []; ends = []; paint(); };
    const think = () => {
      const r = readSign(strokes, H), last = ends[ends.length - 1];
      if (r.split) { // two separate minus signs: the first one is done, the second is for the next operation
        const s = strokes.pop()!, t = ends.pop()!, first = ends[ends.length - 1];
        wipe(); cb.current.onSign('−', first);
        strokes = [s]; ends = [t]; paint();
        return think();
      }
      const done = () => { wipe(); if (r.op) cb.current.onSign(r.op, last); else cb.current.onMiss?.(); };
      if (r.op && !r.wait) return done();
      if (r.op) cb.current.onHold?.(last);
      timer = window.setTimeout(done, r.wait);
    };
    const down = (e: PointerEvent) => {
      if (id !== null) return;
      e.preventDefault(); id = e.pointerId; clearTimeout(timer); cb.current.onHold?.(null); setEmpty(false);
      try { c.setPointerCapture(id); } catch { /* synthetic event */ }
      strokes.push([at(e)]); paint();
    };
    const move = (e: PointerEvent) => {
      if (e.pointerId !== id) return;
      const l = e.getCoalescedEvents?.() ?? [];
      strokes[strokes.length - 1].push(...(l.length ? l : [e]).map(at)); paint();
    };
    const up = (e: PointerEvent) => { if (e.pointerId !== id) return; id = null; ends.push(performance.now()); think(); };
    const still = (e: Event) => e.preventDefault(); // no scroll, no long-press menu
    fit();
    const ro = new ResizeObserver(fit); ro.observe(c);
    c.addEventListener('pointerdown', down); c.addEventListener('pointermove', move); c.addEventListener('pointerup', up); c.addEventListener('pointercancel', up);
    c.addEventListener('touchstart', still, { passive: false }); c.addEventListener('contextmenu', still);
    return () => { ro.disconnect(); clearTimeout(timer); };
  }, []);
  return <div class="sig-pad"><canvas ref={cv} aria-label="Dibuixa aquí el signe" />{empty && hint && <span>{hint}</span>}</div>;
}

const Row = ({ s, op, cls }: { s: Sum; op?: Op; cls: string }) => (
  <div class={'sig-row ' + cls}><b>{s.a}</b><i>{op ?? ''}</i><b>{s.b}</b><em>=</em><b>{s.r}</b></div>
);

export interface Result { ms: number; given: Op[]; sums: Sum[] }
/** The official game: the operations come from the server, without their sign. */
export const SigneGame = ({ p, onEnd }: { p: SigneP; onEnd: (r: Result) => void }) => <Game tap={false} n={p.sums.length} seed="" from={p} onEnd={onEnd} />;
function Game({ tap, n, seed, from, onEnd }: { tap: boolean; n: number; seed: string; from?: SigneP; onEnd: (r: Result) => void }) {
  const [sums] = useState<Sum[]>(() => (from ? from.sums.map((s) => ({ ...s, op: signs(s.a, s.b, s.r)[0] })) : genSums(seed, n)));
  const g = useRef({ t0: 0, free: 0, hold: null as number | null, given: [] as Op[], over: false }).current;
  const [count, setCount] = useState(3);
  const [, draw] = useState(0);
  const redraw = () => draw((n) => n + 1);
  useEffect(() => {
    if (count > 0) { const t = setTimeout(() => setCount(count - 1), 700); return () => clearTimeout(t); }
    g.t0 = performance.now();
    const id = setInterval(redraw, 100);
    return () => clearInterval(id);
  }, [count]);
  const errs = g.given.filter((o, i) => o !== sums[i].op).length, i = g.given.length, go = count === 0;
  const time = go && g.t0 ? Math.max(0, (g.hold ?? performance.now()) - g.t0 - g.free) : 0;
  const sign = (op: Op, at: number) => {
    if (!g.t0 || g.over) return;
    const k = g.given.length;
    g.free += Math.max(0, performance.now() - at); g.hold = null; g.given = [...g.given, op];
    if (op !== sums[k].op) buzz(80);
    if (g.given.length === sums.length) { g.over = true; const ms = performance.now() - g.t0 - g.free; setTimeout(() => onEnd({ ms, given: g.given, sums }), 350); }
    redraw();
  };
  const last = i ? g.given[i - 1] === sums[i - 1].op : null;
  return (
    <div class="stack sig">
      <div class="sig-top"><span><b>{Math.min(i + 1, n)}</b>/{n}</span><b class="sig-time">{secs(time + errs * PENALTY)}</b><span class={errs ? 'bad' : ''}>{errs ? `${errs} ✗ +${errs * (PENALTY / 1000)} s` : 'cap error'}</span></div>
      <div class="sig-win">
        {go ? <div class="sig-track" style={{ transform: `translateY(calc(var(--sig-h) * ${1 - i}))` }}>
          {sums.map((s, k) => (Math.abs(k - i) <= 2 ? <div key={k} class="sig-slot" style={{ top: `calc(var(--sig-h) * ${k})` }}><Row s={s} op={g.given[k]} cls={k === i ? 'cur' : k < i ? (g.given[k] === s.op ? 'ok' : 'ko') : 'nxt'} /></div> : null))}
        </div> : <div class="sig-count">{count}</div>}
      </div>
      {tap
        ? <div class="sig-tap">{OPS.map((o) => <button aria-label={NAME[o]} disabled={!go} onPointerDown={(e) => { e.preventDefault(); sign(o, performance.now()); }}>{o}</button>)}</div>
        : go ? <div key="pad" class={'sig-fb' + (last === null ? '' : last ? ' ok' : ' ko') + (i % 2 ? ' a' : ' b')}><Pad hint="Dibuixa el signe aquí" onSign={sign} onHold={(t) => { g.hold = t; }} /></div>
          : <div class="sig-pad"><span>Dibuixa el signe aquí</span></div>}
    </div>
  );
}

/** The 20 operations once played, mistakes in red. */
export const SigneList = ({ res }: { res: Pick<Result, 'sums' | 'given'> }) => <div class="card sig-list">{res.sums.map((s, i) => { const ok = res.given[i] === s.op; return <div class={ok ? '' : 'ko'}>{s.a} <b>{s.op}</b> {s.b} = {s.r}{!ok && <small> · hi has posat {res.given[i]}</small>}</div>; })}</div>;

const KEY = (official: boolean) => 'sj.signe.' + (official ? 'oficial' : 'draw');
const best = (official: boolean): number | null => { try { return Number(localStorage.getItem(KEY(official))) || null; } catch { return null; } };

/** Try out how the app reads your signs. */
export function SignePad() {
  const [seen, setSeen] = useState<Op | 'miss' | null>(null);
  return (
    <>
      <b class="small">Prova com te'ls llegeix</b>
      <Pad hint="+  −  ×  ÷" onSign={(o) => setSeen(o)} onMiss={() => setSeen('miss')} />
      <span class="small" aria-live="polite">{seen === null ? <span class="muted">Per dividir pots fer ÷, / o dos punts (:).</span> : seen === 'miss' ? 'No l\'he entès. Torna-hi.' : <>He llegit: <b class="sig-read">{seen}</b> ({NAME[seen]})</>}</span>
    </>
  );
}
/** test: 6 operations, drawing or with buttons, no record · train: 20 random ones · official: the 20 of the day. */
/** onExit: opened from the day's challenge, to go back there. */
export function SignePage({ mode, onExit }: { mode: 'test' | 'train' | 'official'; onExit?: () => void }) {
  const test = mode === 'test', official = mode === 'official';
  const count = test ? 6 : N_SUMS;
  const [on, setOn] = useState<'intro' | 'play' | 'end'>('intro');
  const [tap, setTap] = useState(false);
  const [n, setN] = useState(0);
  const [res, setRes] = useState<Result | null>(null);
  const [rec, setRec] = useState<{ old: number | null; now: boolean }>({ old: null, now: false });
  const play = (t: boolean) => { setTap(t); setN(n + 1); setOn('play'); window.scrollTo(0, 0); };
  const end = (r: Result) => {
    const total = r.ms + r.given.filter((o, i) => o !== r.sums[i].op).length * PENALTY, old = best(official);
    if (!test && (!old || total < old)) { try { localStorage.setItem(KEY(official), String(total)); } catch { /* private mode */ } }
    setRec({ old, now: !old || total < old }); setRes(r); setOn('end'); window.scrollTo(0, 0);
  };
  const errs = res ? res.given.filter((o, i) => o !== res.sums[i].op).length : 0;
  return (
    <div class="page">
      <Header title={'El signe perdut' + (test ? ' · test' : official ? '' : ' · entrenament')} back={api.demo && !onExit ? 'formatgets/super' : 'formatgets'} />
      {on === 'intro' && (
        <div class="card stack center-text tv-intro">
          <span class="big">➗</span><h2>El signe perdut</h2>
          <div class="sig-demo"><Row s={{ a: 7, b: 7, r: 14, op: '+' }} cls="cur" /></div>
          <p style={{ margin: 0 }}>Falta el signe: <b>dibuixa'l</b> amb el dit. {count} operacions, i guanya el temps més ràpid. Cada error suma <b>{PENALTY / 1000} segons</b>.</p>
          <p class="small muted" style={{ margin: 0 }}>Sota de la que resols ja veus la següent. El rellotge s'atura quan aixeques el dit: el que triga l'app a llegir el signe no compta.</p>
          <p class="small muted" style={{ margin: 0 }}>{official ? 'Com el dia de veritat. Aquell dia les operacions seran unes altres, les mateixes per a tothom.' : test ? 'Curta, per comprovar que llegeix bé els signes.' : 'Entrenament il·limitat: no compta i cada partida és diferent.'}</p>
          <SignePad />
          <button class="btn primary block" onClick={() => play(false)}>✍️ Jugar dibuixant</button>
          {onExit && <button class="btn block" onClick={onExit}>‹ Tornar al repte</button>}
          {test && <button class="btn block" onClick={() => play(true)}>🔘 Jugar amb botons (per comparar)</button>}
        </div>
      )}
      {on === 'play' && <Game key={n} tap={tap} n={count} seed={official ? OFFICIAL_SEED : 'signe-' + n + Date.now() + Math.random()} onEnd={end} />}
      {on === 'end' && res && (
        <>
          <div class="card stack center-text tv-intro">
            <span class="big">{errs === 0 ? '🧠' : errs < 4 ? '😎' : '🫠'}</span>
            <span class="tv-score">{secs(res.ms + errs * PENALTY)}</span>
            <span>{secs(res.ms)} de temps {errs ? <>+ {errs * (PENALTY / 1000)} s per <b>{errs} {errs === 1 ? 'error' : 'errors'}</b></> : 'i cap error'}</span>
            {!test && <span class="small muted">{rec.now ? (rec.old ? `Nou rècord! Abans: ${secs(rec.old)}` : 'Primera marca') : `El teu rècord: ${secs(rec.old!)}`}</span>}
            <button class="btn primary block" onClick={() => play(tap)}>Tornar-hi</button>
            {test && <button class="btn block" onClick={() => play(!tap)}>{tap ? '✍️ Provar dibuixant' : '🔘 Provar amb botons'}</button>}
          </div>
          {onExit && <button class="btn block" onClick={onExit}>✅ Ja he entrenat prou</button>}
          <SigneList res={res} />
        </>
      )}
    </div>
  );
}
