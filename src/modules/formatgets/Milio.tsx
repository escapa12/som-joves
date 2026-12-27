// «Qui vol ser milionari?»: Superdiumenge test, special version of Cultura general.
// MilioGame draws the game from what an engine tells it: the server on the real day (tv_milio), the device in the demo page (#/formatgets/milio).
import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { api, getState, memberById, toast } from '../../core/store';
import { humanError } from '../../core/api';
import type { TvPlay } from '../../core/types';
import { Avatar, Header, Sheet, useConfirm } from '../../ui/components';
import { MusicButton } from './Mida';
import { gather } from './milioFacts';
import { musicPlay, musicPreload, musicPrime, musicStop } from './paperMusic';
import {
  act as step, buildMilio, extra as stepExtra, extraFrom, fallTo, LADDER, limitMs, newGame, N_Q, prize, PUBLIC_JOKES, SAFE, samples, SAMPLES, view,
  type MAct, type MExtra, type MPlay, type MQ, type MState, type MView,
} from './milio';

const KEY = () => 'sj.milio2.' + (getState().meId ?? '');
function loadMilio(): MState | null { try { return JSON.parse(localStorage.getItem(KEY()) ?? 'null'); } catch { return null; } }
function store(s: MState | null) { try { s ? localStorage.setItem(KEY(), JSON.stringify(s)) : localStorage.removeItem(KEY()); } catch { /* private mode */ } }

const money = (v: number, casual?: boolean) => v.toLocaleString('ca-ES', { useGrouping: 'always' as any }) + (casual ? ' €' : ' 🧀');
const AB = 'ABCD';

function Ladder({ at, done, casual }: { at: number; done: number; casual?: boolean }) {
  return (
    <ol class="mil-ladder">
      {LADDER.map((v, k) => <li class={(k < done ? 'done ' : '') + (k === at ? 'cur ' : '') + (SAFE.includes(k + 1) || k === N_Q - 1 ? 'safe' : '')}><span>{k + 1}</span><b>{money(v, casual)}</b>{SAFE.includes(k + 1) && <i>segur</i>}</li>).reverse()}
    </ol>
  );
}

type V = MView & { /** when it arrived */ got: number };
function Clock({ v, onEnd }: { v: V; onEnd: () => void }) {
  const [now, setNow] = useState(Date.now());
  const left = v.left === null ? Infinity : v.got + v.left - now, total = limitMs(v.i);
  useEffect(() => { const id = setInterval(() => setNow(Date.now()), 100); return () => clearInterval(id); }, []);
  const lateBy = left <= 0 ? 1 + Math.floor(-left / 1500) : 0; // insists until the server closes it
  useEffect(() => { if (lateBy) onEnd(); }, [lateBy]);
  if (left === Infinity) return <div class="mil-call">📞 L'expert és al telèfon: sense límit de temps. Pots sortir de l'app, buscar-ho i tornar.</div>;
  const sec = Math.max(0, Math.ceil(left / 1000));
  return <div class={'mil-clock' + (sec <= 5 ? ' low' : '')}><div><i style={{ width: Math.max(0, Math.min(100, (left / total) * 100)) + '%' }} /></div><b>{sec} s</b></div>;
}

/** The audience votes on a completely different question. If you wait, someone in the crowd gives you the real answer. */
function Audience({ v }: { v: V }) {
  const j = PUBLIC_JOKES[v.joke % PUBLIC_JOKES.length], ok = v.hint;
  const [step, setStep] = useState(0);
  useEffect(() => { const t = [setTimeout(() => setStep(1), 900), setTimeout(() => setStep(2), 4800)]; return () => t.forEach(clearTimeout); }, []);
  const crowd = getState().data.members.filter((m) => m.active && m.id !== getState().meId), spy = crowd[(v.joke * 7 + v.i) % crowd.length];
  return (
    <div class="stack mil-aud">
      <div class="mil-crowd">{crowd.map((m) => <span class={step === 2 && m === spy ? 'spy' : ''}><Avatar m={m} size={34} /></span>)}</div>
      <p class="center-text" style={{ margin: 0 }}>{step ? <>El públic ha votat a la pregunta: <b>«{j.q}»</b></> : 'El públic està votant…'}</p>
      {j.o.map(([t, p], k) => <div class="mil-bar"><span>{AB[k]}. {t}</span><div><i style={{ width: (step ? p : 0) + '%' }} /></div><b>{step ? p + ' %' : ''}</b></div>)}
      {step === 2 && ok !== undefined && <div class="mil-psst"><Avatar m={spy} size={44} /><div><b>Pssst!</b> Ens hem equivocat de pregunta. La teva és la <b>{AB[ok]}: {v.q.opts[ok].t}</b>. Jo no t'he dit res.</div></div>}
    </div>
  );
}

type Rate = 'facil' | 'be' | 'dificil';
const RATES: [Rate, string][] = [['facil', '👶 Fàcil'], ['be', '👌 Bé'], ['dificil', '🤯 Difícil']];
/** Demo only: go through all the sample questions and rate them, to tune the level of the real ones. */
function LevelCheck({ onExit }: { onExit: () => void }) {
  const [list] = useState(() => samples('nivell'));
  const [out, setOut] = useState<{ pick: number; rate: Rate }[]>([]);
  const [pick, setPick] = useState<number | null>(null);
  const [copied, setCopied] = useState(false);
  const i = out.length, cur = list[i];
  const groups = [...new Set(list.map((x) => x.at))].map((at) => {
    const rows = list.map((x, k) => ({ ...x, r: out[k] })).filter((x) => x.at === at && x.r);
    return { at, n: rows.length, hits: rows.filter((x) => x.r.pick === x.q.ok).length, rate: RATES.map(([k]) => rows.filter((x) => x.r.rate === k).length) };
  });
  const text = 'Nivell del milionari\n' + list.map((x, k) => `${x.at} · ${x.q.q} → ${out[k]?.pick === x.q.ok ? 'encertada' : 'fallada'}, ${RATES.find(([r]) => r === out[k]?.rate)?.[1] ?? '—'}`).join('\n');
  const copy = async () => { try { await navigator.clipboard.writeText(text); setCopied(true); } catch { setCopied(false); } };
  return (
    <div class="page">
      <Header title="🔎 Comprovar el nivell" back="formatgets" />
      {cur ? (
        <>
          <div class="row small-gap"><b class="grow">{cur.at}</b><span class="muted small">{i + 1} de {list.length}</span></div>
          <div class="card mil-q"><h2>{cur.q.q}</h2></div>
          <div class="mil-opts">{cur.q.opts.map((o, k) => <button disabled={pick !== null} class={pick === null ? '' : k === cur.q.ok ? 'ok' : k === pick ? 'ko' : ''} onClick={() => setPick(k)}><b>{AB[k]}</b><span>{o.t}</span></button>)}</div>
          {pick !== null && (
            <div class="card stack center-text">
              <span class="small muted">{cur.q.fact}</span>
              <b>Per a «{cur.at.toLowerCase()}», com la trobes?</b>
              <div class="mil-lines">{RATES.map(([r, t]) => <button onClick={() => { setOut([...out, { pick, rate: r }]); setPick(null); window.scrollTo(0, 0); }}>{t}</button>)}</div>
            </div>
          )}
        </>
      ) : (
        <div class="card stack">
          <h2 style={{ margin: 0 }}>Has encertat {out.filter((o, k) => o.pick === list[k].q.ok).length} de {list.length}</h2>
          <table class="mil-sum"><thead><tr><th>Nivell</th><th>Encerts</th><th>👶</th><th>👌</th><th>🤯</th></tr></thead>
            <tbody>{groups.map((x) => <tr><td>{x.at}</td><td>{x.hits}/{x.n}</td>{x.rate.map((v) => <td>{v || '·'}</td>)}</tr>)}</tbody></table>
          <button class="btn primary block" onClick={copy}>{copied ? 'Copiat ✓' : 'Copiar el resum'}</button>
        </div>
      )}
      <button class="btn ghost block" onClick={onExit}>{cur ? 'Deixar-ho' : 'Tornar'}</button>
    </div>
  );
}

/** The questions left after walking away or missing: no clock, no points. */
/** How many questions a finished game leaves to try for fun. */
export const extraLeft = (a?: MPlay | null) => (a && (a.status === 'lost' || a.status === 'left') ? Math.max(0, N_Q - extraFrom(a.status, a.right) - (a.extra?.length ?? 0)) : 0);

/** The questions left after losing or walking away: no points. */
export function Extra({ step: ask, onExit, casual }: { casual?: boolean; step: (pick: number | null) => Promise<MExtra>; onExit: () => void }) {
  const [x, setX] = useState<MExtra | null>(null);
  const [n, setN] = useState({ hits: 0, of: 0 });
  const [busy, setBusy] = useState(false);
  const run = async (pick: number | null) => {
    if (busy) return;
    setBusy(true);
    try { const r = await ask(pick); setX(r); if (pick !== null) setN((c) => ({ hits: c.hits + (r.pick === r.ok ? 1 : 0), of: c.of + 1 })); else window.scrollTo(0, 0); } catch (e) { toast(humanError(e), 'err'); }
    setBusy(false);
  };
  useEffect(() => { run(null); }, []);
  if (!x) return <p class="muted center-text">{busy ? 'Carregant…' : <button class="btn" onClick={() => run(null)}>Tornar-ho a provar</button>}</p>;
  if (x.done || !x.q) return (
    <div class="card stack center-text tv-intro">
      <span class="big">🤓</span><h2>No en queden més</h2>
      {n.of > 0 && <p style={{ margin: 0 }}>N'hauries encertat <b>{n.hits} de {n.of}</b>. Però no compta.</p>}
      <button class="btn primary block" onClick={onExit}>Tornar</button>
    </div>
  );
  const seen = x.ok !== undefined;
  return (
    <div class="stack">
      <div class="mil-call">🤓 Per curiositat: això ja no compta. Sense temps ni comodins.</div>
      <div class="mil-top"><span>Pregunta <b>{x.i + 1}</b> de {N_Q}</span><b class="mil-money">{money(LADDER[x.i], casual)}</b></div>
      <div class="card mil-q">{x.q.app && <span class="small mil-tag">📱 De l'app</span>}<h2>{x.q.q}</h2></div>
      <div class="mil-opts">{x.q.opts.map((o, k) => <button disabled={seen || busy} class={!seen ? '' : k === x.ok ? 'ok' : k === x.pick ? 'ko' : ''} onClick={() => run(k)}><b>{AB[k]}</b>{o.m && <Avatar m={memberById(o.m)} size={34} />}<span>{o.t}</span></button>)}</div>
      {seen && <p class="center-text small" style={{ margin: 0 }}><b>{x.pick === x.ok ? 'L\'hauries encertada.' : 'L\'hauries fallada.'}</b> <span class="muted">{x.fact}</span></p>}
      {seen && <button class="btn primary block" disabled={busy} onClick={() => run(null)}>{x.i + 1 < N_Q ? 'Següent ›' : 'Acabar'}</button>}
      <button class="btn ghost block" onClick={onExit}>Deixar-ho</button>
    </div>
  );
}

const ICO = { fifty: '½', public: '👥', expert: '📞' } as const;
const LL = [['fifty', '50 %'], ['public', 'Públic'], ['expert', 'Expert']] as const;
export function MilioRules({ noPublic }: { /** the duel */ noPublic?: boolean }) {
  return (
    <>
      <p style={{ margin: 0 }}>15 preguntes, cada cop més difícils. Si et plantes, et quedes el nivell on ets. Si falles o se t'acaba el temps, caus fins a l'última pregunta segura: la <b>5</b>, la <b>10</b> o <b>zero</b>.</p>
      <p style={{ margin: 0 }}>⏱️ <b>El temps no puntua.</b> Respondre ràpid no dona cap avantatge: només compta el nivell on arribes. Només vigila que no se t'acabi: tens 30 segons per pregunta.</p>
      <div class="stack tight" style={{ textAlign: 'left' }}>
        <b>Comodins (un cop cadascun)</b>
        <div class="row small-gap small"><span class="mil-ico">½</span><span class="grow"><b>50 %</b>: treu dues respostes dolentes.</span></div>
        {!noPublic && <div class="row small-gap small"><span class="mil-ico">👥</span><span class="grow"><b>El públic</b>: vota la pregunta. Més o menys.</span></div>}
        <div class="row small-gap small"><span class="mil-ico">📞</span><span class="grow"><b>Trucar a l'expert</b>: aquella pregunta no té límit de temps. Surt de l'app, busca-ho i torna quan vulguis.</span></div>
      </div>
    </>
  );
}

/** The whole game. `act` / `extra`: the engine. `end`: what comes next once it's over. */
export function MilioGame({ act, extra, end, onSel, noPublic, casual }: { /** the milionari for everyone: no cheese and no midnight */ casual?: boolean; /** without the audience, who whispers the right answer (the duel) */ noPublic?: boolean; act: (a: MAct, arg?: number | null) => Promise<MView>; /** without it, no «provar les que quedaven» */ extra?: (pick: number | null) => Promise<MExtra>; end: ComponentChildren; /** the option being considered (live duel) */ onSel?: (k: number | null) => void }) {
  const [v, setV] = useState<V | null>(null);
  const [sel, setSel] = useState<number | null>(null);
  const [hold, setHold] = useState(false); // drum roll between «definitiva» and the result
  const [sheet, setSheet] = useState<'public' | 'expert' | 'ladder' | null>(null);
  const [more, setMore] = useState(false);
  const [busy, setBusy] = useState(false);
  const [fail, setFail] = useState(false); // no answer from the server: offer to reconnect
  const [ask, dialog] = useConfirm();
  const timer = useRef(0), inFlight = useRef(false);
  const run = async (a: MAct, arg: number | null = null): Promise<V | null> => {
    if (inFlight.current) return null;
    inFlight.current = true; setBusy(true);
    let r: V | null = null;
    try { r = { ...(await act(a, arg)), got: Date.now() }; setV(r); setFail(false); } catch (e) { toast(humanError(e), 'err'); setFail(true); }
    inFlight.current = false; setBusy(false);
    return r;
  };
  useEffect(() => {
    run('get');
    const back = () => { if (document.visibilityState === 'visible') run('get'); }; // the clock kept running outside
    document.addEventListener('visibilitychange', back);
    return () => { document.removeEventListener('visibilitychange', back); clearTimeout(timer.current); };
  }, []);
  useEffect(() => { onSel?.(sel); }, [sel]);
  useEffect(() => { if (!hold && v && v.status !== 'q' && v.status !== 'ok') window.scrollTo(0, 0); }, [hold, v?.status]);
  // tension music until the game is over (primed in the click on «Comença» / «Continuar la partida»: iPhone)
  const tense = !!v && !more && (hold || v.status === 'q' || v.status === 'ok');
  useEffect(() => { musicPreload('milio'); return () => musicStop(); }, []);
  useEffect(() => { musicPlay(tense ? 'milio' : null); }, [tense]);
  const reconnect = <button class="btn block" disabled={busy} onClick={() => run('get')}>{busy ? '…' : '📡 Tornar a connectar'}</button>;
  if (!v) return fail ? reconnect : <p class="muted center-text">Preparant les preguntes…</p>;
  if (more && extra) return <Extra casual={casual} step={extra} onExit={() => { setMore(false); window.scrollTo(0, 0); }} />;

  const lock = async () => {
    if (sel === null || busy) return;
    const t0 = Date.now(); setHold(true);
    const r = await run('answer', sel);
    if (!r) return setHold(false);
    timer.current = window.setTimeout(() => setHold(false), Math.max(0, 1600 - (Date.now() - t0)));
  };
  const use = async (l: 'fifty' | 'public' | 'expert') => {
    if (v.used[l] === undefined) {
      const r = await run(l);
      if (!r || r.status !== 'q') return;
      if (sel !== null && r.hidden.includes(sel)) setSel(null);
    } else if (v.used[l] !== v.i) return;
    if (l !== 'fifty') setSheet(l);
  };
  const leave = async () => { if (await ask(`Et plantes amb ${money(prize(v.level), casual)} (nivell ${v.level})?`, 'Em planto')) run('walk'); };
  const go = async () => { if (await run('next')) { setSel(null); window.scrollTo(0, 0); } };

  const { q } = v, live = v.status === 'q' && !hold, shown = v.status !== 'q' && !hold, over = v.status === 'lost' || v.status === 'left' || v.status === 'won';
  const lv = v.level, left = v.status === 'left', from = extraFrom(v.status, v.i);
  return (
    <>
      {over && shown && (
        <div class={'card stack center-text tv-intro mil-end ' + v.status}>
          <span class="big">{v.status === 'won' ? '🤑' : left ? '🫡' : '💸'}</span>
          <h2>{v.status === 'won' ? (casual ? 'Milionari!' : 'Milionari de formatgets!') : left ? 'T\'has plantat' : v.timeout ? 'S\'ha acabat el temps' : 'Has fallat'}</h2>
          <span class="tv-score">{lv}<small>/{N_Q}</small></span>
          <b>{lv ? `T'emportes ${money(prize(lv), casual)}` : 'Te\'n vas amb les mans buides'}</b>
          {v.status === 'lost' && <span class="small muted">Havies encertat {v.i}. {fallTo(v.i) ? `Caus a la pregunta segura, la ${fallTo(v.i)}.` : 'No havies arribat a la primera pregunta segura.'}</span>}
          {end}
          {extra && v.status !== 'won' && from < N_Q && <button class="btn block" onClick={() => setMore(true)}>🤓 Provar les que quedaven (no compta)</button>}
        </div>
      )}
      {!(over && shown) && (
        <>
          <div class="row small-gap"><button class="mil-top grow" onClick={() => setSheet('ladder')}><span>Pregunta <b>{v.i + 1}</b> de {N_Q}</span><b class="mil-money">{money(LADDER[v.i], casual)}</b></button><MusicButton /></div>
          <div class="mil-steps">{LADDER.map((_, k) => <span class={(k < v.i || (k === v.i && shown) ? 'on' : k === v.i ? 'cur' : '') + (SAFE.includes(k + 1) ? ' safe' : '')} />)}</div>
        </>
      )}
      {live && <Clock key={v.i} v={v} onEnd={() => { if (!fail) { setSheet(null); run('answer', null); } }} />}
      {fail && reconnect}
      {!(left && shown) && (
        <>
          <div class="card mil-q">{q.app && <span class="small mil-tag">📱 De l'app</span>}<h2>{q.q}</h2></div>
          <div class="mil-opts">
            {q.opts.map((o, k) => {
              const gone = v.hidden.includes(k), mine = (shown ? v.pick : sel) === k;
              const cls = shown && k === v.ok ? 'ok' : shown && mine ? 'ko' : mine ? 'sel' : '';
              return <button disabled={!live || gone} class={cls + (gone ? ' gone' : '') + (hold && mine ? ' hold' : '')} onClick={() => setSel(k)}><b>{AB[k]}</b>{o.m && <Avatar m={memberById(o.m)} size={34} />}<span>{o.t}</span></button>;
            })}
          </div>
        </>
      )}
      {live && (
        <>
          <button class="btn primary block big" disabled={sel === null || busy} onClick={lock}>{sel === null ? 'Tria una resposta' : `${AB[sel]}, resposta definitiva`}</button>
          <div class="mil-lines" style={noPublic ? { gridTemplateColumns: '1fr 1fr' } : undefined}>{LL.filter(([l]) => !noPublic || l !== 'public').map(([l, t]) => { const u = v.used[l], again = u === v.i && l !== 'fifty'; return <button class={u !== undefined ? (again ? 'again' : 'used') : ''} disabled={busy || (u !== undefined && !again)} onClick={() => use(l)}><span class="mil-ico">{ICO[l]}</span>{t}</button>; })}</div>
          {v.i > 0 && <button class="btn ghost block" disabled={busy} onClick={leave}>Plantar-me amb {money(prize(v.i), casual)}</button>}
        </>
      )}
      {hold && <p class="center-text muted">Resposta definitiva…</p>}
      {shown && !left && v.ok !== undefined && <p class="center-text small" style={{ margin: 0 }}><b>{AB[v.ok]}: {q.opts[v.ok].t}.</b> <span class="muted">{v.fact}</span></p>}
      {shown && v.status === 'ok' && (
        <div class="card stack center-text">
          <b>Correcte! Ja tens {money(prize(lv), casual)}{SAFE.includes(lv) ? ', i són segurs' : ''}</b>
          <span class="small muted">Si falles la següent, {fallTo(lv) ? `caus a ${money(prize(fallTo(lv)), casual)}` : 'ho perds tot'}.</span>
          <button class="btn primary block" disabled={busy} onClick={go}>Pregunta {v.i + 2}, per {money(LADDER[v.i + 1], casual)} ›</button>
          <button class="btn ghost block" disabled={busy} onClick={leave}>Plantar-me</button>
        </div>
      )}
      {over && shown && <div class="card"><Ladder casual={casual} at={-1} done={lv} /></div>}
      <Sheet open={sheet === 'ladder'} onClose={() => setSheet(null)} title="Premis"><Ladder casual={casual} at={v.i} done={live ? v.i : lv} /></Sheet>
      <Sheet open={sheet === 'public' && live} onClose={() => setSheet(null)} title="👥 El públic">{sheet === 'public' && live && <Audience v={v} />}</Sheet>
      <Sheet open={sheet === 'expert' && live} onClose={() => setSheet(null)} title="📞 Trucada a l'expert">
        <div class="stack center-text">
          <span class="big" style={{ fontSize: '3rem' }}>📞</span>
          <p style={{ margin: 0 }}><b>«Ara no puc parlar. Busca-ho tu i em dius què.»</b></p>
          <p style={{ margin: 0 }}>Aquesta pregunta ja <b>no té límit de temps</b>. Surt de l'app, busca-ho on vulguis i torna quan ho tinguis, encara que sigui d'aquí a una estona. La partida et quedarà guardada aquí{casual ? '.' : ', però acaba-la avui: a mitjanit et quedes el nivell que tinguis.'}</p>
          <button class="btn primary block" onClick={() => setSheet(null)}>Entesos</button>
        </div>
      </Sheet>
      {dialog}
    </>
  );
}

/** Results of a day: what everyone did, question by question, and where the lifelines went. */
export function MilioResults({ plays, qs }: { plays: TvPlay[]; qs: MQ[] | null }) {
  const [open, setOpen] = useState<number | null>(null);
  const rows = plays.filter((p) => p.answer && (p.answer as MPlay).picks).map((p) => ({ id: p.member_id, score: p.score ?? 0, a: p.answer as MPlay }))
    .sort((x, y) => y.score - x.score || y.a.right - x.a.right);
  const line = (a: MPlay, i: number) => LL.filter(([l]) => a.used?.[l] === i).map(([l]) => ICO[l]).join('');
  const cell = (a: MPlay, i: number) => {
    if (i < a.right) return 'ok';
    if (i === a.right && a.status === 'lost') return 'ko';
    const k = i - extraFrom(a.status, a.right), e = a.extra?.[k];
    return k >= 0 && e !== undefined && qs ? (e === qs[i].ok ? 'xok' : 'xko') : '';
  };
  const what = (a: MPlay) => a.status === 'won' ? 'les 15! 🤑' : a.status === 'left' ? `plantat amb ${a.right}` : a.status === 'lost' ? `${a.timeout ? 'sense temps' : 'fallada'} a la ${a.right + 1}` : `a mitges, ${a.right}`;
  const q = open !== null && qs ? qs[open] : null;
  return (
    <div class="card stack mil-res">
      <b class="small">🤑 Qui vol ser milionari?</b>
      {rows.map(({ id, score, a }) => (
        <div class="mil-row">
          <div class="row small-gap"><Avatar m={memberById(id)} size={26} /><span class="grow small"><b>{memberById(id)?.nickname}</b> <span class="muted">· {what(a)}</span></span><b class="tv-pts">{score}</b></div>
          <div class="mil-cells">{LADDER.map((_, i) => <button aria-label={`Pregunta ${i + 1}`} class={cell(a, i) + (SAFE.includes(i + 1) ? ' safe' : '') + (open === i ? ' open' : '')} onClick={() => setOpen(open === i ? null : i)}><span>{i + 1}</span><i>{line(a, i)}</i></button>)}</div>
        </div>
      ))}
      <span class="small muted">Verd: encertada · vermell: fallada · vora de punts: provada després, no compta · ½ 50 % · 👥 públic · 📞 expert{qs ? '. Toca un número per veure la pregunta.' : ''}</span>
      <Sheet open={!!q} onClose={() => setOpen(null)} title={`Pregunta ${(open ?? 0) + 1}`}>
        {q && open !== null && (
          <div class="stack">
            <b>{q.q}</b>
            {q.opts.map((o, k) => {
              const real = rows.filter(({ a }) => a.picks[open] === k), after = rows.filter(({ a }) => a.extra?.[open - extraFrom(a.status, a.right)] === k);
              return (
                <div class={'mil-who' + (k === q.ok ? ' ok' : '')}>
                  <span class="small"><b>{AB[k]}</b> {o.t}{k === q.ok && ' ✅'}</span>
                  <div class="row wrap small-gap">{real.map(({ id, a }) => <span class="mil-face"><Avatar m={memberById(id)} size={28} />{line(a, open) && <i>{line(a, open)}</i>}</span>)}
                    {after.map(({ id }) => <span class="mil-face after" title="Després, sense comptar"><Avatar m={memberById(id)} size={28} /></span>)}</div>
                </div>
              );
            })}
            <span class="small muted">{q.fact}</span>
            {rows.some(({ a }) => !!line(a, open) && a.picks[open] === undefined) && <span class="small muted">Comodí i cap resposta: {rows.filter(({ a }) => !!line(a, open) && a.picks[open] === undefined).map(({ id, a }) => `${memberById(id)?.nickname} ${line(a, open)}`).join(', ')}</span>}
            <div class="row small-gap"><button class="btn grow" disabled={open === 0} onClick={() => setOpen(open - 1)}>‹ Anterior</button><button class="btn grow" disabled={open === N_Q - 1} onClick={() => setOpen(open + 1)}>Següent ›</button></div>
          </div>
        )}
      </Sheet>
    </div>
  );
}

/** Demo page: a game kept on this device, with sample questions, as many times as you want. */
export function MilioPage() {
  const [on, setOn] = useState(() => !!loadMilio());
  const [n, setN] = useState(0);
  const [check, setCheck] = useState(false);
  const [busy, setBusy] = useState(false);
  const start = async () => {
    setBusy(true);
    const qs = buildMilio(await gather(api, getState().data), 'milio-' + Date.now(), SAMPLES);
    store(newGame(qs, Date.now(), Math.floor(Math.random() * PUBLIC_JOKES.length)));
    setBusy(false); setN(n + 1); setOn(true); window.scrollTo(0, 0);
  };
  if (check) return <LevelCheck onExit={() => setCheck(false)} />;
  return (
    <div class="page">
      <Header title="Qui vol ser milionari?" back="formatgets" />
      {on ? (
        <MilioGame key={n} act={async (a, arg = null) => { const s = step(loadMilio()!, a, arg, Date.now()); store(s); return view(s, Date.now()); }}
          extra={async (p) => { const r = stepExtra(loadMilio()!, p); store(r.s); return r.x; }}
          end={<button class="btn primary block" onClick={() => { store(null); setOn(false); }}>Tornar-hi (només demo)</button>} />
      ) : (
        <>
          <div class="card stack center-text tv-intro">
            <span class="big">🤑</span><h2>Qui vol ser milionari?</h2>
            <MilioRules />
            <button class="btn primary block" disabled={busy} onClick={() => { musicPrime(); start(); }}>{busy ? 'Preparant…' : 'Comença'}</button>
          </div>
          <div class="card stack">
            <b>🔎 Comprovar el nivell</b>
            <span class="small muted">Totes les preguntes de mostra de cultura general, sense temps i sense eliminar-te.</span>
            <button class="btn block" onClick={() => setCheck(true)}>Comprovar el nivell</button>
          </div>
          <p class="small muted center-text">Sense spoilers: aquí tot són preguntes de mostra. Les de l'app fan servir dades inventades; el dia de veritat surten de les dades reals.</p>
        </>
      )}
    </div>
  );
}
