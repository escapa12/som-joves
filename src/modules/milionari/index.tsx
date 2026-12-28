// «Qui vol ser milionari?» for everyone, just for fun: no cheese, any time, one scored attempt per game, the same questions for all.
// Nothing is stored on the server: results stay on each device and travel on a live channel (`api.live`). Every device keeps all the
// results it has seen and passes them on, also from the home screen (useBadge), so they reach whoever opens the app at the same time as somebody who has them.
import { useEffect, useState } from 'preact/hooks';
import type { ModuleDef } from '../../core/registry';
import { api, memberById, useStore } from '../../core/store';
import { href } from '../../core/router';
import type { TvPlay } from '../../core/types';
import { Avatar, Header } from '../../ui/components';
import { act as step, extra as stepExtra, level, N_Q, newGame, playOf, view, type MState } from '../formatgets/milio';
import { Extra, extraLeft, MilioGame, MilioResults, MilioRules } from '../formatgets/MilioPage';
import { musicPreload, musicPrime } from '../formatgets/paperMusic';
import { GAMES, merge, rk, table, total, type R, type Results } from './data';

const read = <T,>(k: string, d: T): T => { try { return JSON.parse(localStorage.getItem(k) ?? 'null') ?? d; } catch { return d; } };
const write = (k: string, v: unknown) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } };
const RES = 'somjoves-milionari', gameKey = (me: string, g: number) => `${RES}-${me}-${g}`;
const over = (s: MState | null) => !!s && ['lost', 'left', 'won'].includes(s.status);

// ───────────── results, shared between devices ─────────────
let results: Results = merge({}, Object.values(read<Results>(RES, {}))) ?? {};
const subs = new Set<() => void>();
function add(rs: R[]): boolean {
  const m = merge(results, rs);
  if (!m) return false;
  results = m; write(RES, m); subs.forEach((f) => f());
  return true;
}
let line: ReturnType<typeof api.live> | null = null, reply = 0;
const send = (rs: R[]) => { if (rs.length) line?.send({ t: 'r', rs }); };
type Msg = { t: 'hello'; /** the results I have */ k: string[] } | { t: 'r'; rs: R[] };
/** Keeps the results up to date while the component is on screen. */
function useResults(): Results {
  const { meId } = useStore();
  const [, draw] = useState(0);
  useEffect(() => { const f = () => draw((x) => x + 1); subs.add(f); return () => { subs.delete(f); }; }, []);
  useEffect(() => {
    if (!meId) return;
    const hello = () => my.send({ t: 'hello', k: Object.keys(results) } satisfies Msg);
    const my = api.live('milionari', meId, {
      msg: (m: Msg) => {
        if (m.t === 'r' && Array.isArray(m.rs)) { add(m.rs); return; }
        if (m.t !== 'hello' || !Array.isArray(m.k)) return;
        const has = new Set(m.k), mine = Object.keys(results);
        // they are missing some: mine at once, the others' after a while (somebody else may be sending them too)
        send(Object.values(results).filter((r) => r.id === meId && !has.has(rk(r))));
        const rest = mine.filter((k) => !has.has(k) && results[k].id !== meId);
        if (rest.length) { clearTimeout(reply); reply = window.setTimeout(() => send(rest.map((k) => results[k])), 300 + Math.random() * 1500); }
        // I am missing some: ask back
        if (m.k.some((k) => !results[k])) setTimeout(hello, 200 + Math.random() * 800);
      },
      up: (ok) => { if (ok) hello(); }, watch: () => {},
    });
    line = my;
    return () => { if (line === my) line = null; my.close(); };
  }, [meId]);
  return results;
}

// ───────────── game ─────────────
function loadGame(me: string, g: number): MState | null { const s = read<Omit<MState, 'qs'> | null>(gameKey(me, g), null); return s && { ...s, qs: GAMES[g] }; }
function saveGame(me: string, g: number, s: MState) {
  const { qs: _, ...rest } = s; write(gameKey(me, g), rest);
  if (!over(s)) return;
  // `at` = when the game ended: the same one for good, also after the «no compta» questions
  const old = results[g + ':' + me], r: R = { id: me, g, level: level(s), play: playOf(s), at: old?.at ?? Date.now() };
  if (add([r])) send([r]);
}

const share = (g: number, r: R) => 'https://wa.me/?text=' + encodeURIComponent(`🤑 Qui vol ser milionari? · Partida ${g + 1}\nHe arribat al nivell ${r.level} de ${N_Q}${r.play.status === 'won' ? ', les 15!' : r.play.status === 'left' ? ' (plantat)' : ''}. A veure si em guanyeu.\n${location.origin}${location.pathname}#/milionari/${g + 1}`);

function Ranking({ rows, meId, mark }: { rows: { id: string; text: string }[]; meId: string; mark: string }) {
  return (
    <div class="card stack tight">
      {rows.map((r, i) => (
        <div class={'row small-gap' + (r.id === meId ? ' tv-me' : '')}><span class="tv-pos">{['🥇', '🥈', '🥉'][i] ?? i + 1}</span><Avatar m={memberById(r.id)} size={30} /><span class="grow">{memberById(r.id)?.nickname ?? '?'}</span><b class="tv-pts">{r.text}</b></div>
      ))}
      <span class="small muted">{mark}</span>
    </div>
  );
}

function OneGame({ g, me }: { g: number; me: string }) {
  const rs = useResults(), mine = rs[g + ':' + me];
  const [on, setOn] = useState(() => { const s = loadGame(me, g); return !!s && !over(s); });
  const [more, setMore] = useState(false);
  const s0 = loadGame(me, g);
  useEffect(() => { musicPreload('milio'); }, []);
  // finished on this device but not in the list (storage half cleared): put it back
  useEffect(() => { if (s0 && over(s0) && !results[g + ':' + me]) saveGame(me, g, s0); }, []);
  const askExtra = async (p: number | null) => { const r = stepExtra(loadGame(me, g)!, p); saveGame(me, g, r.s); return r.x; };
  const start = () => { musicPrime(); if (!loadGame(me, g)) saveGame(me, g, newGame(GAMES[g], Date.now(), 0)); setOn(true); window.scrollTo(0, 0); };
  if (more) return <Extra casual step={askExtra} onExit={() => { setMore(false); window.scrollTo(0, 0); }} />;
  if (on) return <MilioGame key={g} noPublic casual extra={askExtra}
    act={async (a, arg = null) => { const s = loadGame(me, g)!, n = step(s, a, arg, Date.now()); if (n !== s) saveGame(me, g, n); return view(n, Date.now()); }}
    end={<button class="btn primary block" onClick={() => { setOn(false); window.scrollTo(0, 0); }}>Veure la classificació ›</button>} />;
  const rows = table(rs, g), left = s0 ? extraLeft(playOf(s0)) : 0;
  if (!mine) return (
    <>
      <div class="card stack center-text tv-intro">
        <span class="big">🤑</span><h2>Partida {g + 1}</h2>
        <MilioRules noPublic />
        <p class="small muted" style={{ margin: 0 }}>Només tens un intent i el rellotge no s'atura si surts. Sense formatgets: és per l'honor.</p>
        <button class="btn primary block" onClick={start}>Comença</button>
      </div>
      {rows.length > 0 && <Ranking meId={me} rows={rows.map((r) => ({ id: r.id, text: r.level + '/' + N_Q }))} mark="Les respostes les veuràs quan hagis jugat." />}
    </>
  );
  return (
    <>
      <div class="card stack center-text tv-intro">
        <span class="tv-score">{mine.level}<small>/{N_Q}</small></span>
        <a class="btn primary block" href={share(g, mine)} target="_blank" rel="noopener">📲 Passar-ho pel WhatsApp</a>
        {left > 0 && <button class="btn block" onClick={() => { setMore(true); window.scrollTo(0, 0); }}>🤓 Provar les que quedaven (no compta)</button>}
      </div>
      <MilioResults plays={rows.map((r) => ({ member_id: r.id, score: r.level, answer: r.play })) as unknown as TvPlay[]} qs={GAMES[g]} />
    </>
  );
}

function List({ me }: { me: string }) {
  const rs = useResults(), all = total(rs);
  return (
    <>
      <p class="muted small" style={{ margin: 0 }}>De tot: cultura general, esports, cine, música, sèries, mates, ciència, geografia i història. Les mateixes preguntes per a tothom, quan vulguis i <b>sense formatgets</b>.</p>
      {GAMES.map((_, g) => {
        const mine = rs[g + ':' + me], s = loadGame(me, g), n = table(rs, g).length;
        return (
          <a class="card row small-gap cad-card" href={href('milionari/' + (g + 1))}>
            <span class="emoji">{mine ? '✅' : '🤑'}</span>
            <div class="grow"><b>Partida {g + 1}</b><div class="small muted">{mine ? `Nivell ${mine.level} de ${N_Q}` : s ? 'A mitges: el temps corre!' : 'Per jugar'}{n > 0 && ` · ${n === 1 ? '1 ha jugat' : n + ' han jugat'}`}</div></div><span class="muted">›</span>
          </a>
        );
      })}
      {all.length > 0 && <><h3 class="section-title">Classificació total</h3><Ranking meId={me} rows={all.map((x) => ({ id: x.id, text: String(x.sum) }))} mark="Suma dels nivells de totes les partides. Es posa al dia quan coincidiu amb l'app oberta." /></>}
    </>
  );
}

function Page({ path }: { path: string[] }) {
  const { meId } = useStore();
  const g = path[0] ? Number(path[0]) - 1 : -1, ok = !!GAMES[g];
  return (
    <div class="page">
      <Header title={ok ? `🤑 Partida ${g + 1}` : '🤑 Milionari'} back={ok ? 'milionari' : 'antics'} />
      {meId && (ok ? <OneGame key={g + meId} g={g} me={meId} /> : <List me={meId} />)}
    </div>
  );
}

export const milionari: ModuleDef = {
  id: 'milionari', title: 'Qui vol ser milionari?', emoji: '🤑', description: '15 preguntes de tot, sense formatgets. Només per l\'honor.', Page, legacy: true,
  useBadge: () => {
    const { meId } = useStore(), rs = useResults(), n = GAMES.filter((_, g) => !rs[g + ':' + meId]).length;
    return n ? `${n} per jugar` : null;
  },
};
