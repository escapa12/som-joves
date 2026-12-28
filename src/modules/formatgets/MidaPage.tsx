// «La mida importa»: Superdiumenge test, special version of Fraccions (like Magnitudle's Size It Up).
// MidaIntro + Round: the real day (Play, in index.tsx; the server keeps time and score). MidaPage: demo page (#/formatgets/mida).
import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { Avatar, Header } from '../../ui/components';
import { getState, memberById } from '../../core/store';
import { TimeLimit } from './games';
import { ART, artLen, type Art } from './MidaArt';
import { MH, MW, midaLayout } from './midaLayout';
import { musicMuted, musicPlay, musicPreload, musicPrime, musicStop, setMusicMuted } from './paperMusic';
import { useAudioState } from './sound';
import { MIDA_MAX, MIDA_QS, MIDA_TRAIN, fmtSize, scoreMida, type MidaQ, type MidaThing } from './mida';

const AKA: Record<string, string> = { Roc: 'Roco' }; // changed his nickname in the app
export const faceOf = (who?: string) => (who ? getState().data.members.find((m) => m.nickname === who || m.nickname === AKA[who])?.avatar_data ?? (window as any).__DEMO_AVATARS?.[who] : null);
export const box = (a: Art) => ({ w: a.w, h: a.h, len: artLen(a) });

/** Size arrow along the measured segment (stage px). */
function Dim({ a, k, cls }: { a: Art; k: number; cls: string }) {
  const [x0, y0, x1, y1] = a.m, v = x0 === x1;
  // the arrow keeps a constant distance to the drawing whatever its size
  const off = 9;
  const X0 = v ? (x0 > a.w ? a.w * k + off : x0 * k) : x0 * k, X1 = v ? X0 : x1 * k, Y0 = v ? y0 * k : -off, Y1 = v ? y1 * k : -off;
  const t = 5;
  return (
    <g class={'mida-dim ' + cls}>
      <line x1={X0} y1={Y0} x2={X1} y2={Y1} />
      {v ? <><line x1={X0 - t} y1={Y0} x2={X0 + t} y2={Y0} /><line x1={X0 - t} y1={Y1} x2={X0 + t} y2={Y1} /></>
        : <><line x1={X0} y1={Y0 - t} x2={X0} y2={Y0 + t} /><line x1={X1} y1={Y0 - t} x2={X1} y2={Y0 + t} /></>}
    </g>
  );
}

export function Stage({ q, zoom, k: baseK, setK, locked, guessK: baseGuess }: { q: MidaQ; zoom: number; k: number; setK: (f: (k: number) => number) => void; locked: boolean; guessK: number | null }) {
  const ra = ART[q.ref.art], ta = ART[q.target.art], real = midaLayout(q, box(ra), box(ta)).kReal;
  // after locking, keep the player's size in view too (unless it's huge: then it runs off the screen)
  const L = midaLayout(q, box(ra), box(ta), baseGuess === null ? baseK : Math.max(baseK, Math.min(baseGuess, real * 2.5)), zoom);
  const k = baseK * L.z, kRef = L.kRef * L.z, guessK = baseGuess === null ? null : baseGuess * L.z;
  const svg = useRef<SVGSVGElement>(null);
  const drag = useRef<number | null>(null);
  const stack = q.layout === 'stack', ext = stack ? ta.w : ta.h;
  const pos = (e: PointerEvent) => { const b = svg.current!.getBoundingClientRect(); return stack ? ((e.clientX - b.left) / b.width) * MW : -((e.clientY - b.top) / b.height) * MH; };
  // the edge follows the finger 1:1; once the camera is zooming out, the same gesture multiplies the size instead
  const move = (d: number) => setK((v) => (midaLayout(q, box(ra), box(ta), v).fit < 1 ? v * Math.exp(d / 110) : v + d / (ext * zoom)));
  // finger past the edge of the scene (no room left to drag): it keeps growing by itself while held there
  const grow = useRef(0);
  const edge = (p: number) => {
    const out = stack ? p > MW - 4 : p > -8;
    if (out && !grow.current) grow.current = window.setInterval(() => setK((v) => v * 1.025), 40);
    if (!out && grow.current) { clearInterval(grow.current); grow.current = 0; }
  };
  const drop = () => { drag.current = null; clearInterval(grow.current); grow.current = 0; };
  useEffect(() => { if (locked) drop(); return drop; }, [locked]);
  const at = (a: Art, kk: number, o: { x: number; y: number }) => `translate(${stack ? o.x : o.x - (a.w * kk) / 2} ${o.y - a.h * kk})`;
  const lim = (v: number, hi: number) => Math.min(hi - 18, Math.max(18, v)); // zoomed in, the handle stays on screen
  const hx = stack ? L.tgt.x + ta.w * k : L.tgt.x + ta.w * k * ((ta.hx ?? 0.5) - 0.5), hy = stack ? L.tgt.y - (ta.h * k) / 2 : L.tgt.y - ta.h * k - (ta.m[1] === ta.m[3] ? 28 : 0);
  return (
    <svg ref={svg} viewBox={`0 0 ${MW} ${MH}`} class={'mida-stage' + (locked ? '' : ' live')} role="img" aria-label={`${q.ref.name} i ${q.target.name}`}
      onPointerDown={(e) => { if (locked) return; (e.currentTarget as any).setPointerCapture?.(e.pointerId); drag.current = pos(e); }}
      onPointerMove={(e) => { if (locked || drag.current === null) return; const p = pos(e); move(p - drag.current); drag.current = p; edge(p); }}
      onPointerUp={drop} onPointerCancel={drop}>
      <defs><pattern id="mida-grid" width="20" height="20" patternUnits="userSpaceOnUse"><path d="M20 0H0V20" fill="none" stroke="#ffffff0d" /></pattern></defs>
      <rect width={MW} height={MH} fill="url(#mida-grid)" />
      <line x1={8} x2={MW - 8} y1={L.tgt.y + 1} y2={L.tgt.y + 1} class="mida-ground" />
      {stack && <line x1={8} x2={MW - 8} y1={L.ref.y + 1} y2={L.ref.y + 1} class="mida-ground" />}
      <g transform={at(ra, kRef, L.ref)}><g transform={`scale(${kRef})`}>{ra.draw(q.ref.who, faceOf(q.ref.who))}</g><Dim a={ra} k={kRef} cls="ref" /></g>
      <g transform={at(ta, k, L.tgt)}><g transform={`scale(${k})`}>{ta.draw(q.target.who, faceOf(q.target.who))}</g><Dim a={ta} k={k} cls={guessK === null ? 'tgt' : 'ok'} /></g>
      {guessK !== null && baseGuess! < real * 2.6 && (stack
        ? <><line x1={L.tgt.x + ta.w * guessK} x2={L.tgt.x + ta.w * guessK} y1={MH / 2 + 12} y2={L.tgt.y} class="mida-guess" /><text x={L.tgt.x + ta.w * guessK} y={MH / 2 + 8} class="mida-gl" text-anchor={ta.w * guessK > MW - 60 ? 'end' : 'middle'}>tu</text></>
        : <rect x={L.tgt.x - (ta.w * guessK) / 2} y={L.tgt.y - ta.h * guessK} width={ta.w * guessK} height={ta.h * guessK} rx={4} class="mida-guess" />)}
      {!locked && <g transform={`translate(${lim(hx, MW)} ${lim(hy, MH)})`} class="mida-handle"><circle r={13} /><path d={stack ? 'M-6 0H6M-6 0l4-4M-6 0l4 4M6 0l-4-4M6 0l-4 4' : 'M0-6V6M0-6l-4 4M0-6l4 4M0 6l-4-4M0 6l4-4'} /></g>}
    </svg>
  );
}

const Tag = ({ t, cls, size }: { t: MidaThing; cls: string; size?: boolean }) => (
  <div class={'mida-tag ' + cls}>{faceOf(t.who) && <img src={faceOf(t.who)!} alt="" />}<div><b>{t.name}</b><span class="small muted">{t.dim}{size && !t.said ? <>: <b class="mida-cm">{fmtSize(t.cm)}</b></> : size ? '' : cls === 'ref' ? ' · a escala' : ' · ajusta-ho tu'}</span></div></div>
);

/** onLock: the real day, sends the answer as soon as it's locked; `saved` = the server has it (with its score: 0 if it arrived too late), `busy` = sending. */
export function Round({ q, onDone, last, train, onLock, saved, busy, refSize, onLive }: { /** live duel: the size on screen while it changes, and once locked */ onLive?: (cm: number, locked: boolean) => void; q: MidaQ; train: boolean; /** chain mode: the reference's size is known from the start */ refSize?: boolean; onDone: (score: number, guess: number) => void; last: boolean; onLock?: (cm: number) => void; saved?: { score: number; expected: string } | null; busy?: boolean }) {
  const ra = ART[q.ref.art], ta = ART[q.target.art], L = midaLayout(q, box(ra), box(ta));
  const clamp = (v: number) => Math.max(2 / Math.max(ta.w, ta.h), v); // no upper limit
  const [k, setK] = useState(() => L.kStart);
  const [zoom, setZoom] = useState(1);
  const [guess, setGuess] = useState<number | null>(null); // k when locked
  const lock = () => { if (guess === null) { setGuess(k); setZoom(1); onLive?.((k / L.kReal) * q.target.cm, true); onLock?.((k / L.kReal) * q.target.cm); } };
  useEffect(() => { if (guess === null) onLive?.((k / L.kReal) * q.target.cm, false); }, [k]);
  // reveal: the drawing slides from your size to the real one
  useEffect(() => {
    if (guess === null) return;
    const t0 = performance.now(); let id = 0;
    const f = (t: number) => { const u = Math.min(1, Math.max(0, (t - t0 - 250) / 800)), e = 1 - (1 - u) ** 3; setK(guess + (L.kReal - guess) * e); if (u < 1) id = requestAnimationFrame(f); };
    id = requestAnimationFrame(f);
    return () => cancelAnimationFrame(id);
  }, [guess]);
  const cm = guess === null ? 0 : (guess / L.kReal) * q.target.cm;
  const own = guess === null ? null : scoreMida(q, cm), late = !!own && !!saved && saved.score === 0 && own.score > 0;
  const r = own && (late ? { ...own, score: 0 } : own);
  return (
    <div class="stack">
      <div class="mida-tags"><Tag t={q.ref} cls="ref" size={!!r || refSize} /><Tag t={q.target} cls="tgt" size={!!r} /></div>
      {!r && !train && <TimeLimit onEnd={lock} />}
      <div class="mida-wrap">
      <Stage q={q} zoom={zoom} k={k} setK={(f) => setK((v) => clamp(f(v)))} locked={!!r} guessK={guess} />
      {!r && <div class="mida-zoom">
        {([['Allunya', 1 / 1.6, 'M7 10h6'], ['Apropa', 1.6, 'M7 10h6M10 7v6']] as const).map(([label, f, d]) => (
          <button type="button" aria-label={label} disabled={f < 1 ? zoom < 0.2 : zoom > 60} onClick={() => setZoom((z) => { const n = z * f; return Math.abs(n - 1) < 0.01 ? 1 : n; })}>
            <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="10" cy="10" r="7" /><path d={`M15.5 15.5L21 21${d}`} /></svg>
          </button>))}
      </div>}
      </div>
      {!r ? (
        <button class="btn primary block" onClick={lock}>🔒 Bloquejar</button>
      ) : (
        <div class={'card stack tv-result ' + (r.score >= 80 ? 'good' : r.score >= 40 ? 'meh' : 'bad')}>
          <div class="row small-gap">
            <span class="tv-score">{r.score}<small>/100</small></span>
            <div class="grow small"><b>{late ? 'Ha arribat tard ⏰' : r.pct === 0 ? 'Clavat! 🎯' : r.pct >= 200 ? `L'has fet ${Math.round(cm / q.target.cm)} vegades més gran` : r.pct > 0 ? `T'has passat un ${r.pct} %` : `T'has quedat un ${-r.pct} % curt`}</b><div>Tu: {fmtSize(cm)} · real: {fmtSize(q.target.cm)}</div><div class="muted">{q.fact}</div></div>
          </div>
          {onLock && !saved ? <button class="btn block" disabled={busy} onClick={() => onLock(cm)}>{busy ? 'Desant…' : '📡 Tornar a enviar'}</button>
            : <button class="btn primary block" disabled={busy} onClick={() => onDone(r.score, cm)}>{last ? (onLive ? 'Continuar' : train ? 'Acabar' : onLock ? 'Veure resultats' : 'Veure el total') : 'Següent ›'}</button>}
        </div>
      )}
    </div>
  );
}

/** Background music on / off. It must be primed inside a button's click (iPhone, see sound.ts). */
export function MusicButton() {
  const [muted, setMuted] = useState(musicMuted());
  const au = useAudioState();
  const on = !muted && au === 'running';
  // muted → turn on; wanted but not running (iPhone) → this tap unlocks it; playing → mute
  const tap = () => { if (muted) { setMusicMuted(false); setMuted(false); } else if (on) { setMusicMuted(true); setMuted(true); } else musicPrime(); };
  return <button class="iconbtn mida-music" aria-label={on ? 'Silencia la música' : 'Activa la música'} onClick={tap}>{on ? '🔊' : '🔇'}</button>;
}

const RULES = <>
  <p style={{ margin: 0 }}>Veuràs dos objectes. El <b class="mida-ref">blau</b> ja està a escala. Arrossega per fer el <b class="mida-tgt">groc</b> més gran o més petit fins que la proporció sigui la real, i bloqueja.</p>
  <p class="small muted" style={{ margin: 0 }}>{MIDA_QS.length} comparacions, 20 segons cadascuna i 100 punts si la claves. Compta només el que marca la fletxa. L'entrenament són {MIDA_TRAIN.length} exemples sense temps que no puntuen.</p>
</>;

/** Real day: rules and training before the first comparison. */
export function MidaIntro({ onPlay, busy, children }: { onPlay: () => void; busy: boolean; children?: ComponentChildren }) {
  const [t, setT] = useState<number | null>(null); // training example, null = rules
  useEffect(() => { musicPreload('mida'); return () => musicStop(); }, []);
  useEffect(() => { musicPlay(t === null ? null : 'mida'); }, [t === null]);
  if (t !== null) return (
    <div class="stack">
      <div class="row small-gap"><b class="grow">🏋️ Entrenament {t + 1} de {MIDA_TRAIN.length}</b><MusicButton /><button class="btn small" onClick={() => setT(null)}>✕ Sortir</button></div>
      <Round key={t} q={MIDA_TRAIN[t]} train last={t === MIDA_TRAIN.length - 1} onDone={() => { setT(t + 1 < MIDA_TRAIN.length ? t + 1 : null); window.scrollTo(0, 0); }} />
    </div>
  );
  return (
    <div class="card stack center-text tv-intro">
      <span class="big">📏</span><h2>La mida importa</h2>
      {RULES}
      <p class="small muted" style={{ margin: 0 }}>Un cop comences, van seguides. Si surts a mitja comparació, la perds.</p>
      <button class="btn block" onClick={() => { musicPrime(); setT(0); window.scrollTo(0, 0); }}>🏋️ Entrenar</button>
      <button class="btn primary block" disabled={busy} onClick={() => { musicPrime(); onPlay(); }}>{busy ? '…' : '📏 Jugar la partida'}</button>
      {children}
    </div>
  );
}
/** Music while the real comparisons last. */
export function useMidaMusic(on: boolean) {
  useEffect(() => { if (!on) return; musicPlay('mida'); return () => musicStop(); }, [on]);
}

export function MidaPage({ test }: { test: boolean }) {
  const [mode, setMode] = useState<'intro' | 'train' | 'play'>(test ? 'train' : 'intro');
  const [i, setI] = useState(0);
  const [res, setRes] = useState<{ score: number; guess: number }[]>([]);
  const train = mode === 'train', qs = train ? MIDA_TRAIN : MIDA_QS, n = qs.length;
  const playing = mode !== 'intro' && i < n;
  const total = res.reduce((a, r) => a + r.score, 0);
  const me = memberById(getState().meId);
  useEffect(() => { musicPreload('mida'); return () => musicStop(); }, []);
  useEffect(() => { musicPlay(mode === 'intro' ? null : 'mida'); }, [mode]);
  const start = (m: 'train' | 'play') => { musicPrime(); setRes([]); setI(0); setMode(m); window.scrollTo(0, 0); };
  const buttons = (
    <>
      <button class="btn block" onClick={() => start('train')}>🏋️ {train ? 'Repetir l\'entrenament' : 'Entrenar'}</button>
      <button class="btn primary block" onClick={() => start('play')}>📏 Jugar la partida</button>
    </>
  );
  return (
    <div class="page">
      <Header title={train ? '📏 La mida · entrenament' : '📏 La mida importa'} back="formatgets/super" />
      {playing && (
        <div class="row small-gap">
          <div class="tv-dots grow">{qs.map((_, j) => <span class={j < res.length ? (res[j].score >= 70 ? 'on' : res[j].score >= 40 ? 'meh' : 'ko') : j === i ? 'cur' : ''} />)}</div>
          <MusicButton />
        </div>
      )}
      {mode === 'intro' && (
        <div class="card stack center-text tv-intro">
          <span class="small muted">🌑 Superdiumenge · evolució de Fraccions</span>
          <span class="big">📏</span><h2>La mida importa</h2>
          {RULES}
          {buttons}
        </div>
      )}
      {playing && <Round key={mode + i} q={qs[i]} train={train} last={i === n - 1} onDone={(score, guess) => { setRes([...res, { score, guess }]); setI(i + 1); window.scrollTo(0, 0); }} />}
      {train && !playing && (
        <div class="card stack center-text tv-intro">
          <span class="big">💪</span><h2>Entrenament fet</h2>
          <p style={{ margin: 0 }}>{total >= MIDA_TRAIN.length * 70 ? 'Vas fi. Ja pots jugar.' : 'Potser que repeteixis els exemples…'}</p>
          {buttons}
        </div>
      )}
      {mode === 'play' && !playing && (
        <>
          <div class="card stack center-text tv-intro">
            {me && <span style={{ alignSelf: 'center' }}><Avatar m={me} size={72} /></span>}
            <span class="tv-score">{total}<small>/{MIDA_MAX}</small></span>
            <b>{total >= 850 ? 'Tens un peu de rei als ulls 👑' : total >= 650 ? 'Bon ull!' : total >= 400 ? 'Passable' : 'Demana hora a l\'oculista 🤓'}</b>
            <button class="btn primary block" onClick={() => start('play')}>Tornar-hi</button>
          </div>
          <div class="card stack tight">
            {MIDA_QS.map((q, j) => (
              <div class="row small-gap small"><span class="grow">{q.target.name}<span class="muted"> · tu {fmtSize(res[j].guess)}, real {fmtSize(q.target.cm)}</span></span><b class={res[j].score >= 70 ? 'mida-good' : ''}>{res[j].score}</b></div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
