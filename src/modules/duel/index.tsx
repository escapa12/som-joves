// «Duel a mort» (2026-12-27): KarbonEnergy vs Pere3, live. Rules and stages in duel.ts. Nothing is stored on the server: each player's
// device publishes its state on a live channel (`api.live`), keeps it in localStorage, and every device keeps the last one it saw and passes it on.
import { useEffect, useRef, useState } from 'preact/hooks';
import type { ModuleDef } from '../../core/registry';
import { api, getState, isAdmin, memberById, toast, useStore } from '../../core/store';
import { humanError } from '../../core/api';
import { href } from '../../core/router';
import type { Member, TvPlay } from '../../core/types';
import { Avatar, Header, useConfirm } from '../../ui/components';
import { act as step, limitMs, leftMs, newGame, N_Q, playOf, SAFE, view, type MState } from '../formatgets/milio';
import { MilioGame, MilioResults, MilioRules } from '../formatgets/MilioPage';
import { ART } from '../formatgets/MidaArt';
import { box, MusicButton, Round, Stage, useMidaMusic } from '../formatgets/MidaPage';
import { midaLayout } from '../formatgets/midaLayout';
import { fmtSize, scoreMida, type MidaQ } from '../formatgets/mida';
import { musicPreload, musicPrime } from '../formatgets/paperMusic';
import { DUEL_SLOTS, winners } from '../formatgets/logic';
import { done, duel, DUEL_DAY, DUEL_MIDA, DUEL_QS, DUEL_SHOW_UNTIL, DUEL_SUDDEN, midaPts, midaTotal, milioLevel, milioOver, newer, newP, type P } from './duel';

const today = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Madrid' });
const find = (re: RegExp, real: RegExp): Member | undefined => { const ms = getState().data.members.filter((m) => m.active); return ms.find((m) => re.test(m.nickname)) ?? ms.find((m) => real.test(m.real_name ?? '')); };
const fighters = (): [Member | undefined, Member | undefined] => [find(/karbon/i, /^oriol/i), find(/^pere/i, /^pere/i)];

// ───────────── live state ─────────────
const KEY = 'somjoves-duel-' + DUEL_DAY;
type Saved = { g: number; ps: Record<string, P> };
const load = (k: string): Saved => { try { const s = JSON.parse(localStorage.getItem(k) ?? 'null'); if (s?.ps) return s; } catch { /* */ } return { g: 1, ps: {} }; };
interface Msg { t: 'p' | 'hello' | 'g'; p?: P; g?: number; now?: number; /** sent by the player, not passed on */ own?: boolean }

function useDuel(me: string | null, ids: string[]) {
  const key = KEY + (api.demo ? '-' + me : '');
  const [, draw] = useState(0);
  const s = useRef<Saved>(null as any); s.current ??= load(key);
  const seen = useRef<Record<string, { at: number; /** their clock − mine */ skew: number }>>({});
  const [up, setUp] = useState(false);
  const [watch, setWatch] = useState<string[]>([]);
  const ch = useRef<ReturnType<typeof api.live> | null>(null);
  const timer = useRef(0), last = useRef(0);
  const mine = !!me && ids.includes(me);
  const save = () => { try { localStorage.setItem(key, JSON.stringify(s.current)); } catch { /* */ } };
  const tell = () => { clearTimeout(timer.current); timer.current = 0; last.current = Date.now(); const p = me ? s.current.ps[me] : undefined; if (p) ch.current?.send({ t: 'p', p, now: Date.now(), own: true } satisfies Msg); };
  // at most one message every 300 ms, always ending with the last state
  const soon = () => { if (!timer.current) timer.current = window.setTimeout(tell, Math.max(0, 300 - (Date.now() - last.current))); };
  const setG = (g: number) => { if (g <= s.current.g) return; s.current = { g, ps: mine ? { [me!]: newP(me!, g) } : {} }; save(); draw((x) => x + 1); };

  useEffect(() => {
    if (!me) return;
    const onMsg = (m: Msg) => {
      if (m.t === 'g' && m.g) { setG(m.g); return; }
      if (m.t === 'hello') {
        if (mine) tell();
        // whoever has seen the players' states passes them on if they don't answer themselves
        const t0 = Date.now();
        setTimeout(() => {
          if (s.current.g > 1) ch.current?.send({ t: 'g', g: s.current.g } satisfies Msg);
          for (const id of ids) if (id !== me && s.current.ps[id] && (seen.current[id]?.at ?? 0) < t0) ch.current?.send({ t: 'p', p: s.current.ps[id] } satisfies Msg);
        }, 500 + Math.random() * 1200);
        return;
      }
      const p = m.p;
      if (m.t !== 'p' || !p || !ids.includes(p.id)) return;
      if (p.g > s.current.g) setG(p.g);
      if (p.g < s.current.g) return;
      if (m.own && p.id !== me) seen.current[p.id] = { at: Date.now(), skew: (m.now ?? Date.now()) - Date.now() };
      if (newer(s.current.ps[p.id], p)) { s.current.ps = { ...s.current.ps, [p.id]: p }; save(); draw((x) => x + 1); }
    };
    ch.current = api.live('duel-' + DUEL_DAY, me, { msg: onMsg, up: (ok) => { setUp(ok); if (ok) { ch.current?.send({ t: 'hello' } satisfies Msg); if (mine) tell(); } }, watch: setWatch });
    const beat = setInterval(() => { if (mine) tell(); draw((x) => x + 1); }, 4000);
    const back = () => { if (document.visibilityState === 'visible') { ch.current?.send({ t: 'hello' } satisfies Msg); if (mine) tell(); } };
    document.addEventListener('visibilitychange', back);
    return () => { clearInterval(beat); clearTimeout(timer.current); document.removeEventListener('visibilitychange', back); ch.current?.close(); ch.current = null; };
  }, [me, ids.join()]);

  const get = () => (me && s.current.ps[me]) || newP(me ?? '', s.current.g);
  return {
    ps: s.current.ps, up, watch, get,
    /** change my own state and publish it */
    set: (f: Partial<P>) => { const p = get(); s.current.ps = { ...s.current.ps, [p.id]: { ...p, ...f, n: p.n + 1 } }; save(); soon(); draw((x) => x + 1); },
    reset: () => { const g = s.current.g + 1; setG(g); ch.current?.send({ t: 'g', g } satisfies Msg); if (mine) tell(); },
    online: (id: string) => id === me || Date.now() - (seen.current[id]?.at ?? 0) < 11000,
    skew: (id: string) => seen.current[id]?.skew ?? 0,
  };
}
type Live = ReturnType<typeof useDuel>;

// ───────────── what the audience sees ─────────────
const TIT = (s: number) => (s === 1 ? '🤑 Qui vol ser milionari?' : s === 2 ? '📏 Qui la té més gran?' : '💀 Mort sobtada');
const full = (p: P): MState => ({ ...p.m!, qs: DUEL_QS });

function WatchMilio({ p, skew }: { p: P; skew: number }) {
  const [, tick] = useState(0);
  useEffect(() => { const id = setInterval(() => tick((x) => x + 1), 250); return () => clearInterval(id); }, []);
  if (!p.m) return <p class="muted small center-text">Preparant-se…</p>;
  const s = full(p), v = view(s, Date.now() + skew), over = milioOver(p), left = leftMs(s, Date.now() + skew);
  return (
    <div class="stack tight">
      <div class="mil-steps">{DUEL_QS.map((_, k) => <span class={(k < v.i || (k === v.i && v.status === 'ok') ? 'on' : k === v.i && !over ? 'cur' : '') + (SAFE.includes(k + 1) ? ' safe' : '')} />)}</div>
      {over ? <b class="center-text">{v.status === 'won' ? '🤑 Les 15!' : v.status === 'left' ? '🫡 Plantat' : v.timeout ? '⏰ Sense temps' : '💸 Ha fallat'}: nivell {v.level}</b>
        : <span class="small muted">Pregunta {v.i + 1} de {N_Q} · {s.used.expert === s.i ? '📞 amb l\'expert' : v.status === 'q' ? Math.ceil(left / 1000) + ' s' : '✅'}</span>}
      {!over && v.status === 'q' && left !== Infinity && <div class="duel-bar"><i style={{ width: Math.min(100, (left / limitMs(v.i)) * 100) + '%' }} /></div>}
      <b class="duel-q">{v.q.q}</b>
      <div class="duel-opts">{v.q.opts.map((o, k) => {
        const mineK = v.status === 'q' ? p.sel : v.pick;
        return <span class={v.ok !== undefined && k === v.ok ? 'ok' : v.ok !== undefined && k === mineK ? 'ko' : v.hidden.includes(k) ? 'gone' : k === mineK ? 'sel' : ''}><b>{'ABCD'[k]}</b> {o.t}</span>;
      })}</div>
    </div>
  );
}

function WatchMida({ q, k, cm, label }: { q: MidaQ; /** size on screen */ k: number | null; /** locked size */ cm?: number; label: string }) {
  const L = midaLayout(q, box(ART[q.ref.art]), box(ART[q.target.art])), at = (v: number) => (v / q.target.cm) * L.kReal;
  const r = cm === undefined ? null : scoreMida(q, cm);
  return (
    <div class="stack tight">
      <span class="small muted">{label}</span>
      <Stage q={q} zoom={1} k={r ? L.kReal : k ? at(k) : L.kStart} setK={() => {}} locked guessK={r ? at(cm!) : null} />
      <span class="small"><b class="mida-ref">{q.ref.name}</b> i <b class="mida-tgt">{q.target.name}</b></span>
      {r ? <span class="small"><b class={r.score >= 70 ? 'mida-good' : ''}>{r.score} punts</b> · ha dit {fmtSize(cm!)}, fa {fmtSize(q.target.cm)}</span> : <span class="small muted">Ajustant…</span>}
    </div>
  );
}

function Pane({ p, m, stage, live }: { p?: P; m?: Member; stage: number; live: Live }) {
  const qs = stage === 2 ? DUEL_MIDA : [DUEL_SUDDEN[stage - 3]], got = !p ? [] : stage === 2 ? p.mi : p.sd.slice(stage - 3, stage - 2);
  // k is null from the lock until the next comparison starts: meanwhile, show the one just locked
  const i = p?.k == null && got.length ? got.length - 1 : got.length;
  return (
    <div class="card stack tight duel-pane">
      <div class="row small-gap"><Avatar m={m} size={28} /><b class="grow small duel-name">{m?.nickname}</b>{stage === 2 && <b class="tv-pts">{midaTotal(p)}</b>}</div>
      {!p ? <p class="muted small">Encara no hi és.</p> : stage === 1 ? <WatchMilio p={p} skew={live.skew(p.id)} />
        : <WatchMida key={i} q={qs[i]} k={p.k} cm={got[i]} label={stage === 2 ? `Comparació ${i + 1} de ${qs.length}` : 'Tot o res'} />}
    </div>
  );
}

// ───────────── what the players play ─────────────
function Countdown({ stage, onGo }: { stage: number; onGo: () => void }) {
  const [n, setN] = useState(3);
  useEffect(() => { const t = setTimeout(() => (n > 1 ? setN(n - 1) : onGo()), 900); return () => clearTimeout(t); }, [n]);
  return <div class="card stack center-text tv-intro"><b>{TIT(stage)}</b><span class="tv-score" key={n}>{n}</span></div>;
}
function PlayMilio({ live, onEnd }: { live: Live; onEnd: () => void }) {
  const put = (s: MState) => { const { qs: _, ...m } = s; live.set({ m }); };
  return <MilioGame noPublic onSel={(k) => { if (live.get().sel !== k) live.set({ sel: k }); }}
    act={async (a, arg = null) => { const s = full(live.get()), n = step(s, a, arg, Date.now()); if (n !== s) put(n); return view(n, Date.now()); }}
    end={<button class="btn primary block" onClick={() => { onEnd(); window.scrollTo(0, 0); }}>Continuar ›</button>} />;
}
function PlayMida({ live, stage, onEnd }: { live: Live; stage: number; onEnd: () => void }) {
  const qs = stage === 2 ? DUEL_MIDA : [DUEL_SUDDEN[stage - 3]], j = stage - 3;
  const [i, setI] = useState(() => (stage === 2 ? live.get().mi.length : 0));
  useMidaMusic(true);
  if (!qs[i]) return null;
  return (
    <>
      <div class="row small-gap"><b class="grow">{stage === 2 ? `Comparació ${i + 1} de ${qs.length}` : '💀 Qui s\'hi acosti més, guanya'}</b><MusicButton /></div>
      <Round key={qs[i].id} q={qs[i]} train={false} last={i === qs.length - 1}
        onLive={(cm, locked) => {
          if (!locked) return live.set({ k: cm });
          const p = live.get();
          live.set(stage === 2 ? { k: null, mi: [...p.mi.slice(0, i), cm] } : { k: null, sd: [...p.sd.slice(0, j), cm] });
        }}
        onDone={() => { window.scrollTo(0, 0); if (i + 1 < qs.length) setI(i + 1); else onEnd(); }} />
    </>
  );
}

/** The winner's wedge: stored like a wildcard of a Superdiumenge they didn't win (see DUEL_SLOTS in logic.ts). */
function Prize() {
  const { meId } = useStore();
  const [st, setSt] = useState<'load' | 'pick' | 'done' | 'none'>('load');
  const [slot, setSlot] = useState('');
  const check = async () => {
    try {
      const days = (await api.tvHistory(60)).filter((d) => DUEL_SLOTS.includes(d.day)), free = days.filter((d) => !winners(d.kind, d.board, d.day).includes(meId!));
      if (free.some((d) => d.wild?.[meId!])) setSt('done'); else if (free[0]) { setSlot(free[0].day); setSt('pick'); } else setSt('none');
    } catch (e) { toast(humanError(e), 'err'); setSt('none'); }
  };
  useEffect(() => { check(); }, []);
  const pick = async (k: 'coneixement' | 'sensorial') => { try { await api.tvWildPick(slot, k); setSt('done'); toast('Formatget posat 🧀'); } catch (e) { toast(humanError(e), 'err'); } };
  if (st === 'load') return <p class="muted small">Buscant el formatget…</p>;
  if (st === 'done') return <b>🧀 Formatget posat. El veuràs al teu formatge a partir de mitjanit.</b>;
  if (st === 'none') return <b>🧀 Demana el formatget a l'Escarpa.</b>;
  return <><b>On vols el formatget?</b><div class="row small-gap"><button class="btn primary grow" onClick={() => pick('coneixement')}>🧠 Seny</button><button class="btn primary grow" onClick={() => pick('sensorial')}>🔥 Rauxa</button></div></>;
}

// ───────────── page ─────────────
function Arena({ me, ms }: { me: string; ms: [Member, Member] }) {
  const ids = ms.map((m) => m.id), live = useDuel(me, ids);
  const [a, b] = ids.map((id) => live.ps[id]), d = duel(a, b), my = ids.indexOf(me), p = my >= 0 ? live.ps[me] : undefined, rival = ms[1 - my];
  const [ask, dialog] = useConfirm();
  // stage I have on screen: it stays until I press «Continuar», even if the stage is already over for both
  const [on, setOn] = useState(0);
  const [skip, setSkip] = useState(0); // stage whose result I've already left
  useEffect(() => { musicPreload('milio'); musicPreload('mida'); }, []);
  const g = Math.max(a?.g ?? 0, b?.g ?? 0), g0 = useRef(g);
  useEffect(() => { if (g !== g0.current) { if (g0.current) { setOn(0); setSkip(0); } g0.current = g; } }, [g]);
  const isMine = my >= 0 && d.on && !done(p, d.stage) && skip !== d.stage;
  // coming back to the app in the middle of the milionari: its clock kept running, no countdown
  useEffect(() => { if (isMine && !on && d.stage === 1 && p?.m) setOn(1); }, [isMine, on]);
  const start = () => { if (d.stage === 1 && !live.get().m) { const { qs: _, ...m } = newGame(DUEL_QS, Date.now(), Math.floor(Math.random() * 3)); live.set({ m }); } setOn(d.stage); window.scrollTo(0, 0); };
  const leave = () => { setSkip(on); setOn(0); };

  const board = (
    <div class="card duel-top">
      {ms.map((m, i) => (
        <div class={'stack tight center-text' + (d.over && d.win === i ? ' win' : '')}>
          <span class="duel-face"><Avatar m={m} size={76} ring />{d.over && d.win === i && <i>👑</i>}</span>
          <b class="duel-name">{m.nickname}</b>
          <span class="small muted">{live.online(m.id) ? '🟢 connectat' : '⚪ fora'}</span>
          <span class="small">🤑 {live.ps[m.id]?.m ? milioLevel(live.ps[m.id]) : '–'} · 📏 {live.ps[m.id]?.mi.length ? midaTotal(live.ps[m.id]) : '–'}</span>
        </div>
      ))}
      <div class="duel-mid"><b>{d.pts[0]}–{d.pts[1]}</b><span class="small muted">{d.over ? 'Final' : TIT(d.stage).split(' ')[0]}</span></div>
    </div>
  );
  const off = !live.up && <div class="mil-call duel-off">📡 Sense connexió en directe. Tornant-ho a provar…</div>;

  if (on && p) return <>{off}{on === 1 ? <PlayMilio key={p.g} live={live} onEnd={leave} /> : <PlayMida key={p.g + '.' + on} live={live} stage={on} onEnd={leave} />}</>;
  if (isMine && !(d.stage === 1 && p?.m)) return <>{off}<Countdown key={d.stage} stage={d.stage} onGo={start} /></>;

  const ready = (id: string) => (live.ps[id]?.r ?? 0) >= d.stage;
  const plays = [a, b].filter((x) => x?.m).map((x) => ({ member_id: x!.id, score: milioLevel(x), answer: playOf(full(x!)) })) as unknown as TvPlay[];
  return (
    <>
      {off}{board}
      {d.over && (
        <div class="card stack center-text tv-intro">
          <span class="big">{d.win === null ? '🤝' : '🏆'}</span>
          <h2>{d.win === null ? 'Empat impossible' : `${ms[d.win].nickname} guanya el duel!`}</h2>
          {d.stage > 2 && <span class="small muted">A la mort sobtada.</span>}
          {my >= 0 && (d.win === my || d.win === null) ? <Prize /> : d.win !== null && <span>🧀 El formatget és seu.</span>}
        </div>
      )}
      {!d.over && !d.on && (
        <div class="card stack center-text tv-intro">
          <h2>{TIT(d.stage)}</h2>
          {d.stage === 1 && <><p style={{ margin: 0 }}>Dues proves, les mateixes preguntes per a tots dos. Un punt per prova. Si empateu, <b>mort sobtada</b>. El guanyador s'endú un <b>formatget</b> 🧀.</p>{my >= 0 && <MilioRules noPublic />}</>}
          {d.stage === 2 && <p style={{ margin: 0 }}>{DUEL_MIDA.length} comparacions de 20 segons. El <b class="mida-ref">blau</b> està a escala: arrossega el <b class="mida-tgt">groc</b> fins a la mida real i bloqueja. Guanya qui sumi més.</p>}
          {d.stage > 2 && <p style={{ margin: 0 }}>Empat! Una sola comparació. Qui s'hi acosti més, guanya el duel.</p>}
          <div class="row duel-ready">{ms.map((m) => <span class={'small' + (ready(m.id) ? ' yes' : '')}>{ready(m.id) ? '✅' : '⏳'} {m.nickname}</span>)}</div>
          {my >= 0 && (ready(me) ? <b>Esperant {rival.nickname}…</b> : <button class="btn primary block big" onClick={() => { musicPrime(); live.set({ r: d.stage }); }}>⚔️ Estic a punt</button>)}
          {my < 0 && <span class="small muted">Començarà quan tots dos diguin que estan a punt. No cal que facis res.</span>}
        </div>
      )}
      {d.on && <div class="stack tight"><b class="center-text"><span class="duel-live">EN DIRECTE</span> {TIT(d.stage)}</b><div class="duel-panes">{ms.map((m) => <Pane p={live.ps[m.id]} m={m} stage={d.stage} live={live} />)}</div></div>}
      {(d.stage > 1 || d.over) && plays.length > 0 && <MilioResults plays={plays} qs={DUEL_QS} />}
      {(d.stage > 2 || d.over) && a && b && (
        <div class="card stack tight">
          <b class="small">📏 Qui la té més gran?</b>
          <div class="duel-row small muted"><span /><span>{ms[0].nickname}</span><span>{ms[1].nickname}</span></div>
          {DUEL_MIDA.map((q, i) => { const x = midaPts(a, i), y = midaPts(b, i); return <div class="duel-row small"><span>{q.target.name} <i class="muted">{fmtSize(q.target.cm)}</i></span><b class={x > y ? 'mida-good' : ''}>{x}</b><b class={y > x ? 'mida-good' : ''}>{y}</b></div>; })}
          {DUEL_SUDDEN.map((q, j) => a.sd[j] !== undefined && b.sd[j] !== undefined && <div class="duel-row small"><span>💀 {q.target.name} <i class="muted">{fmtSize(q.target.cm)}</i></span><b>{fmtSize(a.sd[j])}</b><b>{fmtSize(b.sd[j])}</b></div>)}
        </div>
      )}
      {live.watch.length > 0 && <div class="row wrap small-gap"><span class="small muted">👀 Ho miren:</span>{live.watch.filter((id) => !ids.includes(id)).map((id) => <Avatar m={memberById(id)} size={26} />)}</div>}
      {isAdmin() && <button class="btn ghost block" onClick={async () => { if (await ask('Tornar a començar el duel des de zero? Es perd tot el que han fet.', 'Reiniciar')) live.reset(); }}>↺ Reiniciar el duel (admin)</button>}
      {dialog}
    </>
  );
}

function Page() {
  const { meId } = useStore();
  const [x, y] = fighters();
  // demo: ?as=Pere3 makes this tab be that member
  const as = api.demo ? new URLSearchParams(location.search).get('as') : null;
  const me = (as && getState().data.members.find((m) => m.nickname === as)?.id) || meId;
  return (
    <div class="page">
      <Header title="⚔️ Duel a mort" back="antics" />
      {x && y && me ? <Arena me={me} ms={[x, y]} /> : <p class="muted">Carregant…</p>}
    </div>
  );
}

/** Banner for the home screen while a duel is on. Not used now: put <DuelCard /> back in Home.tsx (and set DUEL_SHOW_UNTIL) for the next one. */
export function DuelCard() {
  const { meId } = useStore();
  const [x, y] = fighters();
  if (!x || !y || today() > DUEL_SHOW_UNTIL) return null;
  return (
    <a class="card row small-gap duel-card" href={href('duel')}>
      <Avatar m={x} size={46} /><div class="grow center-text"><b>⚔️ Duel a mort</b><div class="small">{x.nickname} contra {y.nickname}</div><div class="small muted">{meId === x.id || meId === y.id ? 'Et toca jugar ›' : 'Mira\'l en directe ›'}</div></div><Avatar m={y} size={46} />
    </a>
  );
}

export const duelo: ModuleDef = { id: 'duel', title: 'Duel a mort', emoji: '⚔️', description: 'Dos jugadors, un formatget.', Page, legacy: true };
