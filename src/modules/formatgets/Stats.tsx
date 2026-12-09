// "NBA-style" stats page for Seny i Rauxa: sortable table per kind + the awards (faces of the best at each thing).
import { useEffect, useMemo, useState } from 'preact/hooks';
import { api, memberById, toast, useStore } from '../../core/store';
import { humanError } from '../../core/api';
import { href } from '../../core/router';
import type { TvDay, TvStatRow } from '../../core/types';
import { Avatar, Header, Segmented } from '../../ui/components';
import { CAT_INFO, GAME_INFO, KIND_INFO, SENS_ROUNDS, type TvKind } from './logic';
import { awards, buildStats, catValue, RAUXA_COLS, SENY_COLS, type MemberStats } from './stats';

interface Col { key: string; label: string; title: string; get: (m: MemberStats) => number | null; fmt: (v: number) => string; low?: boolean }
const f1 = (v: number) => (Math.round(v * 10) / 10).toString().replace('.', ',');
const pct = (v: number) => Math.round(v) + '%';

function columns(kind: TvKind): Col[] {
  if (kind === 'coneixement') return [
    { key: 'days', label: 'D', title: 'Dies jugats', get: (m) => m.seny.days, fmt: String },
    { key: 'wins', label: '🧀', title: 'Dies guanyats', get: (m) => m.seny.wins, fmt: String },
    { key: 'pod', label: 'Podi', title: 'Dies entre els 3 primers', get: (m) => m.seny.podiums, fmt: String },
    { key: 'avg', label: 'Mitj.', title: 'Mitjana diària (encerts de 4)', get: (m) => m.seny.dailyAvg, fmt: (v) => f1(v) + '/4' },
    { key: 'pct', label: '%', title: "% d'encerts total", get: (m) => m.seny.hitPct, fmt: pct },
    ...SENY_COLS.map((c): Col => ({ key: c, label: CAT_INFO[c].emoji, title: `% d'encerts de ${CAT_INFO[c].name.toLowerCase()}`, get: (m) => catValue(m, 'coneixement', c), fmt: pct })),
    { key: 'ms', label: '⚡', title: 'Temps mitjà per encert', get: (m) => m.seny.avgMsHit, fmt: (v) => f1(v / 1000) + 's', low: true },
  ];
  return [
    { key: 'days', label: 'D', title: 'Dies jugats', get: (m) => m.rauxa.days, fmt: String },
    { key: 'wins', label: '🧀', title: 'Dies guanyats', get: (m) => m.rauxa.wins, fmt: String },
    { key: 'pod', label: 'Podi', title: 'Dies entre els 3 primers', get: (m) => m.rauxa.podiums, fmt: String },
    { key: 'avg', label: 'Mitj.', title: `Mitjana diària (sobre ${SENS_ROUNDS * 100})`, get: (m) => m.rauxa.dailyAvg, fmt: (v) => String(Math.round(v)) },
    { key: 'best', label: 'Màx', title: 'Millor dia', get: (m) => m.rauxa.bestDay, fmt: (v) => String(Math.round(v)) },
    ...RAUXA_COLS.map((g): Col => ({ key: g, label: GAME_INFO[g].emoji, title: `${GAME_INFO[g].name}: nota mitjana /100`, get: (m) => catValue(m, 'sensorial', g), fmt: (v) => String(Math.round(v)) })),
    { key: 'esq', label: '⏱️', title: "Rècord d'Esquiva (segons)", get: (m) => m.rauxa.cats.esquiva?.best ?? null, fmt: (v) => f1(v) + 's' },
  ];
}

export function Stats() {
  const { data, meId } = useStore();
  const [kind, setKind] = useState<TvKind>('coneixement');
  const [rows, setRows] = useState<TvStatRow[] | null>(null);
  const [days, setDays] = useState<TvDay[] | null>(null);
  const [sort, setSort] = useState<{ key: string; desc: boolean }>({ key: 'avg', desc: true });
  useEffect(() => {
    api.tvStats().then(setRows).catch((e) => { toast(humanError(e), 'err'); setRows([]); });
    api.tvHistory(2000).then(setDays).catch(() => setDays([]));
  }, []);
  const ids = data.members.filter((m) => m.active).map((m) => m.id);
  const stats = useMemo(() => (rows && days ? buildStats(ids, rows, days) : null), [rows, days, ids.join()]);
  const cols = columns(kind);
  const played = (m: MemberStats) => (kind === 'coneixement' ? m.seny.days : m.rauxa.days) > 0;
  const col = cols.find((c) => c.key === sort.key) ?? cols[3];
  const list = (stats ?? []).filter(played).sort((a, b) => {
    const x = col.get(a), y = col.get(b);
    if (x === null) return 1; if (y === null) return -1;
    return sort.desc !== !!col.low ? y - x : x - y;
  });
  const leader = (c: Col) => {
    const vs = list.map(c.get).filter((v): v is number => v !== null);
    return vs.length ? (c.low ? Math.min(...vs) : Math.max(...vs)) : null;
  };
  const aw = stats ? awards(stats.filter(played)).filter((a) => a.kind === kind) : [];
  const info = KIND_INFO[kind];

  return (
    <div class="page">
      <Header title="📊 Estadístiques" back="formatgets" />
      <Segmented value={kind} onChange={(k) => { setKind(k); setSort({ key: 'avg', desc: true }); }}
        options={[['coneixement', `${KIND_INFO.coneixement.emoji} Seny`], ['sensorial', `${KIND_INFO.sensorial.emoji} Rauxa`]]} />

      {!stats ? <p class="muted">Carregant…</p> : list.length === 0 ? <p class="muted small">Encara no hi ha cap dia de {info.name} tancat.</p> : (
        <>
          <section class="stack tight">
            <h3 class="section-title">Taula ({list.length} jugadors · toca una columna per ordenar)</h3>
            <div class="tv-st-wrap" key={kind}>
              <table class="tv-st">
                <thead>
                  <tr>
                    <th class="sticky">Jugador</th>
                    {cols.map((c) => (
                      <th title={c.title} class={sort.key === c.key ? 'on' : ''} onClick={() => setSort({ key: c.key, desc: sort.key === c.key ? !sort.desc : true })}>
                        {c.label}{sort.key === c.key ? (sort.desc !== !!c.low ? '↓' : '↑') : ''}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {list.map((m) => (
                    <tr class={m.member_id === meId ? 'me' : ''}>
                      <td class="sticky"><a class="row small-gap" href={href('formatgets/p/' + m.member_id)}><Avatar m={memberById(m.member_id)} size={24} /><span class="tv-st-name">{memberById(m.member_id)?.nickname ?? '?'}</span></a></td>
                      {cols.map((c) => {
                        const v = c.get(m), best = leader(c);
                        return <td class={v !== null && v === best && list.length > 1 ? 'lead' : ''}>{v === null ? '—' : c.fmt(v)}</td>;
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p class="muted small" style={{ margin: 0 }}>{cols.map((c) => `${c.label} ${c.title.toLowerCase()}`).join(' · ')}. En groc, el millor de cada columna. Només dies tancats.</p>
          </section>

          <section class="stack">
            <h3 class="section-title">🏆 Els cracs de {info.name}</h3>
            <div class="tv-aw">
              {aw.map((a) => {
                const m = memberById(a.winner);
                return (
                  <a class="card tv-aw-card" href={a.winner ? href('formatgets/p/' + a.winner) : undefined}>
                    <span class="tv-aw-emoji">{a.emoji}</span>
                    {m ? <Avatar m={m} size={64} ring /> : <div class="avatar" style={{ width: '64px', height: '64px' }} />}
                    <b class="tv-aw-title">{a.title}</b>
                    <span class="small">{m?.nickname ?? 'Ningú encara'}</span>
                    <span class="small muted">{a.what}</span>
                    <span class="small tv-aw-val">{a.value}</span>
                  </a>
                );
              })}
            </div>
            <p class="muted small" style={{ margin: 0 }}>Per optar a un premi cal haver jugat almenys 3 rondes d'aquella categoria.</p>
          </section>
        </>
      )}
    </div>
  );
}
