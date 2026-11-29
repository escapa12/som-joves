import { useEffect, useState } from 'preact/hooks';
import type { ModuleDef } from '../../core/registry';
import { api, getState, isAdmin, memberById, toast, useStore } from '../../core/store';
import { humanError } from '../../core/api';
import { go, href } from '../../core/router';
import { TIERS, type Placements, type TdDay, type TdQueued, type TdResult, type TdState, type Tier } from '../../core/types';
import { Avatar, Empty, Header, fmtDate, useConfirm } from '../../ui/components';
import { Comments } from '../../ui/Comments';
import { Board, DragFace, TIER_COLORS, emptyPlacements } from '../tiers';
import { whenLabel } from '../enquesta/logic';
import { avgTier, pctLabel, personStats } from './logic';

// Tier del dia: one category per day, everyone places every other member in S–E.
// Once you've voted you see, per person, what % put them in each tier; tapping a row shows who voted what.

// ── today's state (shared cache: home badge + page) ──
let cache: { meId: string | null; st: TdState } | null = null;
const listeners = new Set<() => void>();
async function loadState() {
  const meId = getState().meId;
  if (!meId) return;
  try { cache = { meId, st: await api.tdState() }; } catch (e) { toast(humanError(e), 'err'); }
  listeners.forEach((f) => f());
}
function useTdState(): TdState | null {
  const [, f] = useState(0);
  const { meId } = useStore();
  useEffect(() => {
    const l = () => f((x) => x + 1);
    listeners.add(l);
    loadState();
    return () => { listeners.delete(l); };
  }, [meId]);
  return !cache || cache.meId !== meId ? null : cache.st;
}

function Author({ id }: { id: string | null }) {
  const m = memberById(id);
  if (!m) return <span class="muted small">🎲 Categoria de la casa</span>;
  return <span class="row small-gap muted small"><Avatar m={m} size={22} /> Categoria de <b>{m.nickname}</b></span>;
}

// ───────────────────────── Vote ─────────────────────────
function Vote({ onDone }: { onDone: () => void }) {
  const { data, meId } = useStore();
  const others = data.members.filter((m) => m.active && m.id !== meId);
  const [pl, setPl] = useState<Placements>(emptyPlacements);
  const [sel, setSel] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const placed = new Set(TIERS.flatMap((t) => pl[t]));
  const bench = others.filter((m) => !placed.has(m.id));
  const place = (id: string, target: Tier | 'bench' | null) => {
    if (!target) return;
    const n = emptyPlacements();
    for (const t of TIERS) n[t] = pl[t].filter((x) => x !== id);
    if (target !== 'bench') n[target].push(id);
    setPl(n); setSel(null);
  };
  const face = (id: string) => <DragFace key={id} id={id} selected={sel === id} onTap={() => setSel(sel === id ? null : id)} onDrop={(t) => place(id, t)} />;
  const send = async () => {
    setBusy(true);
    try { await api.tdVote(pl); toast('Tier enviat! Mira què han dit els altres 👀'); onDone(); } catch (e) { toast(humanError(e), 'err'); }
    setBusy(false);
  };
  return (
    <div class="stack">
      <p class="muted small" style={{ margin: 0 }}>Arrossega cada cara al seu tier, o toca una cara i després el tier. Cal col·locar tothom (menys tu). Els vots són públics: tocant la barra d'algú es veu qui l'ha posat on.</p>
      <Board placements={pl} selected={sel} onTier={(t) => sel && place(sel, t)} renderFace={face} />
      <div class={'bench' + (sel && placed.has(sel) ? ' droppable' : '')} data-bench="1" onClick={() => sel && place(sel, 'bench')}>
        <div class="bench-title">🪑 Banqueta ({bench.length})</div>
        <div class="tier-faces">{bench.map((m) => face(m.id))}</div>
      </div>
      <button class="btn primary big block" disabled={busy || bench.length > 0} onClick={send}>
        {busy ? '…' : bench.length > 0 ? `Falten ${bench.length} per col·locar` : 'Enviar el meu tier 🚀'}
      </button>
    </div>
  );
}

// ───────────────────────── Results ─────────────────────────
function Results({ day }: { day: string }) {
  const [rows, setRows] = useState<TdResult[] | null>(null);
  const [mine, setMine] = useState<Record<string, string>>({});
  const [votes, setVotes] = useState<{ voter_id: string; target_id: string; tier: string }[]>([]);
  const [open, setOpen] = useState<string | null>(null);
  useEffect(() => {
    api.tdResults(day).then(setRows).catch(() => setRows([]));
    api.tdVotes(day).then(setVotes).catch(() => {});
    api.tdMyVote(day).then((v) => setMine(Object.fromEntries(v.map((x) => [x.target_id, x.tier])))).catch(() => {});
  }, [day]);
  if (!rows) return <p class="muted">Carregant…</p>;
  const stats = personStats(rows);
  if (!stats.length) return <Empty emoji="🦗" text="Ningú va votar aquest dia." />;
  return (
    <div class="card stack tight">
      {stats.map((s, i) => {
        const m = memberById(s.id);
        const top = avgTier(s.avg);
        const isOpen = open === s.id;
        const who = TIERS.map((t) => [t, votes.filter((v) => v.target_id === s.id && v.tier === t).map((v) => v.voter_id)] as const).filter(([, ids]) => ids.length);
        return (
          <div class="row td-row tap" onClick={() => setOpen(isOpen ? null : s.id)}>
            <span class="pos">{i + 1}</span>
            <span class="td-face"><Avatar m={m} size={40} /><b class="td-badge" style={{ background: TIER_COLORS[top] }}>{top}</b></span>
            <div class="grow stack tight" style={{ gap: '.2rem' }}>
              <span class="row small-gap"><b>{m?.nickname ?? '?'}</b>{mine[s.id] && <span class="muted small">· tu: {mine[s.id]}</span>}</span>
              <div class="td-bar">
                {TIERS.filter((t) => s.counts[t]).map((t) => (
                  <div style={{ width: `${s.pct[t]}%`, background: TIER_COLORS[t] }} title={`${s.pct[t]}% ${t}`}>{s.pct[t] >= 12 ? t : ''}</div>
                ))}
              </div>
              <span class="small muted">{pctLabel(s)} · {s.total} vot{s.total === 1 ? '' : 's'} <span class="chev">{isOpen ? '▾' : '▸'}</span></span>
              {isOpen && (
                <div class="td-who stack tight">
                  {who.length === 0 ? <span class="muted small">Sense vots.</span> : who.map(([t, ids]) => (
                    <div class="row small-gap">
                      <b class="td-badge static" style={{ background: TIER_COLORS[t] }}>{t}</b>
                      <div class="row small-gap wrap">{ids.map((id) => { const v = memberById(id); return <span class="row small-gap small"><Avatar m={v} size={22} />{v?.nickname ?? '?'}</span>; })}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function DayComments({ day, canSee }: { day: string; canSee: boolean }) {
  return (
    <Comments key={day + canSee} canSee={canSee} lockedHint="Vota primer per veure'ls i comentar 🙈"
      load={() => api.tdComments(day)} count={() => api.tdCommentCount(day)}
      add={(b) => api.tdCommentAdd(day, b)} del={(id) => api.tdCommentDelete(id)} />
  );
}

// ───────────────────────── Today ─────────────────────────
function Today() {
  const st = useTdState();
  const [queue, setQueue] = useState<TdQueued[] | null>(null);
  const [hist, setHist] = useState<TdDay[] | null>(null);
  const [confirm, dialog] = useConfirm();
  const loadQueue = () => api.tdQueue().then(setQueue).catch(() => setQueue([]));
  useEffect(() => { loadQueue(); api.tdHistory(30).then(setHist).catch(() => setHist([])); }, []);
  const del = async (q: TdQueued) => {
    if (!(await confirm(`Treure "${q.category}" de la cua?`, 'Treure'))) return;
    try { await api.tdDelete(q.id); toast('Categoria treta de la cua'); } catch (e) { toast(humanError(e), 'err'); }
    loadQueue(); loadState();
  };
  return (
    <div class="page">
      <Header title="Tier del dia" back="" />
      {!st ? <p class="muted">Carregant…</p> : (
        <>
          <section class="card stack tight">
            <div class="row small-gap"><span class="grow"><Author id={st.author_id} /></span><span class="muted small">{fmtDate(st.day)}</span></div>
            <h2 class="eq-q">{st.category}</h2>
            <span class="muted small">{st.voters} {st.voters === 1 ? 'persona ha' : 'persones han'} votat avui</span>
          </section>
          {st.voted ? <Results day={st.day} key={st.day} /> : <Vote onDone={loadState} />}
          <DayComments day={st.day} canSee={st.voted} />
        </>
      )}

      <section class="stack">
        <h3 class="section-title">Categories pendents</h3>
        <a class="card row" href={href('tierdia/nova')}>
          <span class="emoji">➕</span>
          <div class="grow">
            <strong>Proposa una categoria</strong>
            <div class="small muted">{st ? (st.pending === 0 ? 'La cua és buida: la teva sortiria demà!' : `Hi ha ${st.pending} a la cua. Surten per ordre, una cada dia.`) : '…'}</div>
          </div>
          <span class="chev">›</span>
        </a>
        {queue && queue.length > 0 && (
          <div class="card stack tight">
            {queue.map((q) => (
              <div class="row small-gap">
                {isAdmin() && <Avatar m={memberById(q.author_id)} size={28} />}
                <div class="grow stack tight" style={{ gap: '0' }}>
                  <span class="small"><b>{q.category}</b></span>
                  <span class="muted small">Sortirà {whenLabel(q.queue_pos)}</span>
                </div>
                <button class="iconbtn ghost" aria-label="Treure de la cua" onClick={() => del(q)}>×</button>
              </div>
            ))}
          </div>
        )}
      </section>

      <section class="stack">
        <h3 class="section-title">Dies anteriors</h3>
        {!hist ? <p class="muted">Carregant…</p> : hist.length === 0 ? <p class="muted small">Encara no n'hi ha. Demà aquí veuràs el d'avui.</p> : hist.map((d) => (
          <a class="card stack tight" href={href('tierdia/d/' + d.day)}>
            <div class="row small-gap"><span class="grow"><Author id={d.author_id} /></span><span class="muted small">{fmtDate(d.day)}</span></div>
            <strong>{d.category}</strong>
            <span class="small muted">{d.voters} vot{d.voters === 1 ? '' : 's'}{d.voted ? '' : ' · no hi vas votar'}</span>
          </a>
        ))}
      </section>
      {dialog}
    </div>
  );
}

function Day({ day }: { day: string }) {
  const [d, setD] = useState<TdDay | null | undefined>(undefined);
  useEffect(() => { api.tdHistory(200).then((h) => setD(h.find((x) => x.day === day) ?? null)).catch(() => setD(null)); }, [day]);
  return (
    <div class="page">
      <Header title={fmtDate(day)} back="tierdia" />
      {d === undefined ? <p class="muted">Carregant…</p> : d === null ? <Empty emoji="🤷" text="Aquest dia no hi va haver tier." /> : (
        <>
          <section class="card stack tight"><Author id={d.author_id} /><h2 class="eq-q">{d.category}</h2></section>
          <Results day={day} />
          <DayComments day={day} canSee />
        </>
      )}
    </div>
  );
}

function New() {
  const [c, setC] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (e: Event) => {
    e.preventDefault();
    if (c.trim().length < 3) return;
    setBusy(true);
    try { await api.tdAdd(c); toast('Categoria afegida a la cua 🙌'); await loadState(); go('tierdia'); } catch (err) { toast(humanError(err), 'err'); }
    setBusy(false);
  };
  return (
    <div class="page">
      <Header title="Nova categoria" back="tierdia" />
      <form class="card stack" onSubmit={submit}>
        <label>Categoria</label>
        <input value={c} maxLength={120} onInput={(e) => setC(e.currentTarget.value)} placeholder="Ex: El que acabarà vivint a Andorra" autoFocus />
        <button class="btn primary block" disabled={busy || c.trim().length < 3}>{busy ? '…' : 'Afegir a la cua'}</button>
        <p class="muted small" style={{ margin: 0 }}>Surten per ordre d'arribada, una cada dia, i passen per davant de les de la casa. Tothom veurà que l'has proposat tu.</p>
      </form>
    </div>
  );
}

function Page({ path }: { path: string[] }) {
  const [p, id] = path;
  if (p === 'nova') return <New />;
  if (p === 'd' && id) return <Day day={id} key={id} />;
  return <Today />;
}

export const tierdia: ModuleDef = {
  id: 'tierdia',
  title: 'Tier del dia',
  emoji: '📊',
  description: 'Una categoria cada dia. Tothom fa el seu tier i es veu el resultat.',
  Page,
  useBadge: () => {
    const st = useTdState();
    return st && !st.voted ? 'Per votar' : null;
  },
};
