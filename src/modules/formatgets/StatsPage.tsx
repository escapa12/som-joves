// "NBA-style" stats page for Seny i Rauxa: sortable table per kind + the awards (faces of the best at each thing).
import { useEffect, useMemo, useState } from 'preact/hooks';
import { api, memberById, toast, useStore } from '../../core/store';
import { humanError } from '../../core/api';
import { href } from '../../core/router';
import type { TvDay, TvRoundRow, TvStatRow } from '../../core/types';
import { Avatar, Header, Segmented } from '../../ui/components';
import { CAT_INFO, GAME_INFO, KIND_INFO, SENS_ROUNDS, type TvGame, type TvKind } from './logic';
import { awards, buildProva, buildStats, catValue, RAUXA_COLS, SENY_COLS, type MemberStats, type ProvaStat } from './stats';

interface Col<R = MemberStats> { key: string; label: string; title: string; get: (m: R) => number | null; fmt: (v: number) => string; low?: boolean }
const f1 = (v: number) => (Math.round(v * 10) / 10).toString().replace('.', ',');
const pct = (v: number) => Math.round(v) + '%';

function columns(kind: TvKind): Col[] {
  if (kind === 'coneixement') return [
    { key: 'days', label: 'D', title: 'Dies jugats', get: (m) => m.seny.days, fmt: String },
    { key: 'wins', label: '🧀', title: 'Dies guanyats', get: (m) => m.seny.wins, fmt: String },
    { key: 'pod', label: 'Podi', title: 'Dies entre els 3 primers', get: (m) => m.seny.podiums, fmt: String },
    { key: 'avg', label: 'Mitj.', title: 'Mitjana diària d\'encerts', get: (m) => m.seny.dailyAvg, fmt: (v) => f1(v) },
    { key: 'pct', label: '%', title: "% d'encerts total", get: (m) => m.seny.hitPct, fmt: pct },
    ...SENY_COLS.map((c): Col => ({ key: c, label: CAT_INFO[c].emoji, title: `% d'encerts de ${CAT_INFO[c].name.toLowerCase()}${c === 'mates' || c === 'geo' ? ' (prova retirada)' : ''}`, get: (m) => catValue(m, 'coneixement', c), fmt: pct })),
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

/** Unit of each Rauxa game's error (esquiva: seconds survived, higher is better). */
const ERR: Partial<Record<TvGame, { label: string; title: string; fmt: (v: number) => string }>> = {
  ovelles: { label: 'Error', title: 'Error mitjà (polles de diferència)', fmt: (v) => '±' + f1(v) },
  tempo: { label: 'Error', title: 'Error mitjà entre tocs (ms)', fmt: (v) => '±' + Math.round(v) + 'ms' },
  angle: { label: 'Error', title: 'Error mitjà (graus)', fmt: (v) => '±' + f1(v) + '°' },
  split: { label: 'Error', title: 'Error mitjà (punts de %)', fmt: (v) => '±' + f1(v) + '%' },
  track: { label: 'Error', title: "Error mitjà (d'un camp de 800)", fmt: (v) => '±' + Math.round(v) },
  esquiva: { label: 'Temps', title: 'Temps mitjà aguantat', fmt: (v) => f1(v) + 's' },
  paperera: { label: 'Fallades', title: 'Tirs fallats', fmt: (v) => f1(v) },
};

function provaColumns(kind: TvKind, cat: string): Col<ProvaStat>[] {
  if (kind === 'coneixement') return [
    { key: 'n', label: 'Preg.', title: 'Preguntes respostes', get: (r) => r.n, fmt: String },
    { key: 'correct', label: '✅', title: 'Encerts', get: (r) => r.correct, fmt: String },
    { key: 'avg', label: '%', title: "Percentatge d'encert", get: (r) => r.avg, fmt: pct },
    { key: 'avgMs', label: '⏱️', title: 'Temps mitjà per encert', get: (r) => r.avgMs, fmt: (v) => f1(v / 1000) + 's', low: true },
    { key: 'bestMs', label: '⚡', title: 'Encert més ràpid', get: (r) => r.bestMs, fmt: (v) => f1(v / 1000) + 's', low: true },
    { key: 'streak', label: '🔥', title: "Ratxa més llarga d'encerts seguits", get: (r) => r.streak, fmt: String },
    { key: 'blank', label: '🤷', title: 'No ho sé o sense temps', get: (r) => r.blank, fmt: String, low: true },
  ];
  const e = ERR[cat as TvGame]!, esq = cat === 'esquiva';
  return [
    { key: 'n', label: 'R', title: 'Rondes jugades', get: (r) => r.n, fmt: String },
    { key: 'avg', label: 'Mitj.', title: 'Nota mitjana /100', get: (r) => r.avg, fmt: (v) => String(Math.round(v)) },
    { key: 'best', label: 'Màx', title: 'Millor nota /100', get: (r) => r.best, fmt: (v) => String(Math.round(v)) },
    { key: 'nailed', label: '🎯', title: 'Rondes de 90 o més', get: (r) => r.nailed, fmt: String },
    { key: 'err', label: e.label, title: e.title, get: (r) => r.err, fmt: e.fmt, low: !esq },
    { key: 'bestErr', label: esq ? 'Rècord' : 'Millor', title: esq ? 'Rècord (segons aguantats)' : 'Error més petit en una ronda', get: (r) => r.bestErr, fmt: e.fmt, low: !esq },
    { key: 'sd', label: 'σ', title: 'Regularitat: desviació de la nota (com més baixa, més regular)', get: (r) => r.sd, fmt: (v) => String(Math.round(v)), low: true },
  ];
}

/** Sortable table (sticky player column, leader of each column highlighted). */
function SortTable<R extends { member_id: string }>({ rows, cols, def, meId }: { rows: R[]; cols: Col<R>[]; def: string; meId: string | null }) {
  const [sort, setSort] = useState<{ key: string; desc: boolean }>({ key: def, desc: true });
  const col = cols.find((c) => c.key === sort.key) ?? cols.find((c) => c.key === def)!;
  const list = [...rows].sort((a, b) => {
    const x = col.get(a), y = col.get(b);
    if (x === null) return 1; if (y === null) return -1;
    return (sort.desc !== !!col.low ? y - x : x - y) || ((b as any).n ?? 0) - ((a as any).n ?? 0) || a.member_id.localeCompare(b.member_id);
  });
  const leader = (c: Col<R>) => {
    const vs = list.map(c.get).filter((v): v is number => v !== null);
    return vs.length ? (c.low ? Math.min(...vs) : Math.max(...vs)) : null;
  };
  return (
    <>
      <div class="tv-st-wrap">
        <table class="tv-st">
          <thead>
            <tr>
              <th class="sticky">Jugador</th>
              {cols.map((c) => (
                <th title={c.title} class={col.key === c.key ? 'on' : ''} onClick={() => setSort({ key: c.key, desc: sort.key === c.key ? !sort.desc : true })}>
                  {c.label}{col.key === c.key ? (sort.desc !== !!c.low ? '↓' : '↑') : ''}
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
      <p class="muted small" style={{ margin: 0 }}>{cols.map((c) => { const t = c.title.charAt(0).toLowerCase() + c.title.slice(1); return t.startsWith(c.label.toLowerCase()) ? c.title : `${c.label} ${t}`; }).join(' · ')}. En groc, el millor de cada columna. Només dies tancats.</p>
    </>
  );
}

export function Stats() {
  const { data, meId } = useStore();
  const [kind, setKind] = useState<TvKind>('coneixement');
  const [rows, setRows] = useState<TvStatRow[] | null>(null);
  const [days, setDays] = useState<TvDay[] | null>(null);
  const [rounds, setRounds] = useState<TvRoundRow[] | null>(null);
  const [cat, setCat] = useState<string>(SENY_COLS[0]);
  useEffect(() => {
    api.tvStats().then(setRows).catch((e) => { toast(humanError(e), 'err'); setRows([]); });
    api.tvRounds().then(setRounds).catch(() => setRounds([]));
    api.tvHistory(2000).then(setDays).catch(() => setDays([]));
  }, []);
  const ids = data.members.filter((m) => m.active).map((m) => m.id);
  const stats = useMemo(() => (rows && days ? buildStats(ids, rows, days) : null), [rows, days, ids.join()]);
  const cols = columns(kind);
  const played = (m: MemberStats) => (kind === 'coneixement' ? m.seny.days : m.rauxa.days) > 0;
  const list = (stats ?? []).filter(played);
  const prova = useMemo(() => (rounds ? buildProva(rounds, kind, cat).filter((r) => ids.includes(r.member_id)) : null), [rounds, kind, cat, ids.join()]);
  const cats: [string, string][] = kind === 'coneixement' ? SENY_COLS.map((c) => [c, `${CAT_INFO[c].emoji} ${CAT_INFO[c].name}${c === 'mates' ? ' (retirada)' : ''}`]) : RAUXA_COLS.map((g) => [g, `${GAME_INFO[g].emoji} ${GAME_INFO[g].name}`]);
  const aw = stats ? awards(stats.filter(played)).filter((a) => a.kind === kind) : [];
  const info = KIND_INFO[kind];

  return (
    <div class="page">
      <Header title="📊 Estadístiques" back="formatgets" />
      <Segmented value={kind} onChange={(k) => { setKind(k); setCat(k === 'coneixement' ? SENY_COLS[0] : RAUXA_COLS[0]); }}
        options={[['coneixement', `${KIND_INFO.coneixement.emoji} Seny`], ['sensorial', `${KIND_INFO.sensorial.emoji} Rauxa`]]} />

      {!stats ? <p class="muted">Carregant…</p> : list.length === 0 ? <p class="muted small">Encara no hi ha cap dia de {info.name} tancat.</p> : (
        <>
          <section class="stack tight">
            <h3 class="section-title">General ({list.length} jugadors · toca una columna per ordenar)</h3>
            <SortTable key={kind} rows={list} cols={cols} def="avg" meId={meId} />
          </section>

          <section class="stack tight">
            <h3 class="section-title">🔍 Per prova</h3>
            <div class="chips">
              {cats.map(([c, l]) => <button class={'chip' + (c === cat ? ' on' : '')} onClick={() => setCat(c)}>{l}</button>)}
            </div>
            {!prova ? <p class="muted">Carregant…</p> : prova.length === 0 ? <p class="muted small">Encara ningú no ho ha jugat en un dia tancat.</p>
              : <SortTable key={kind + cat} rows={prova} cols={provaColumns(kind, cat)} def="avg" meId={meId} />}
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
