import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { musicPreload, musicPrime, musicStop } from './paperMusic';
import { SoundTest } from './SoundTest';
import { MidaIntro, MidaPage, MusicButton, Round as MidaRound, useMidaMusic } from './MidaPage';
import { CadenaCard, CadenaPage, useCadena } from './CadenaPage';
import { fmtSize, MIDA_QS } from './mida';
import type { MPlay, MQ } from './milio';
import { GeoLab } from './GeoLab';
import { SigneGame, SigneList, SignePad, SignePage, type Result as SigneRes } from './SignePage';
import { ApostaPage } from './ApostaPage';
import { VoicePage, type Official } from './VoicePage';
import { REAL as NOMS_LEVELS } from './rondes';
import { Extra, extraLeft, MilioGame, MilioPage, MilioResults, MilioRules } from './MilioPage';
import type { ModuleDef } from '../../core/registry';
import { api, getState, memberById, toast, useStore } from '../../core/store';
import { humanError } from '../../core/api';
import { go, href } from '../../core/router';
import type { TvAnswer, TvDay, TvItem, TvPlay, TvReveal, TvState, TvStatRow } from '../../core/types';
import { Avatar, Empty, Header, Sheet, fmtDate } from '../../ui/components';
import {
  CAT_INFO, CHEESE, GAMES, GAME_INFO, KIND_INFO, SENS_ROUNDS, exactLabel, fmtMs, genSensorial, rankBoard, scoreSensorial, seasons, winners, SURE_RAUXA, OV_NOUN, ovTheme, dayRounds,
  SUPER_MAX, FLAG_ROUNDS, FLAG_OPTIONS, PAPER_THROWS, PAPER_TRIES, isPaperData, isUntimed, isSenyGame, kindInfo, superDef, knowCats, nomsScore, NOMS_SEEDS, SIGNE_PENALTY, SIGNE_LOST,
  type BoardRow, type KnowItem, type NomsA, type SensParams, type TvGame, type TvKind,
} from './logic';
import { Game, Paperera } from './games';
import { Quiz } from './Quiz';
import { Stats } from './StatsPage';
import { Flag, FlagImg } from './Flag';
import { warmup as FLAG_WARMUP } from './bank/banderes.json';
import { awards, buildStats, roundOrder, trainLimit } from './stats';

// Seny i Rauxa (id `formatgets`): a daily trivial. Seny (coneixement) and Rauxa (sentits) days alternate; the day's winner gets a wedge of
// that category's cheese. First to complete both cheeses (6 + 6) wins the season.

// ── shared caches (home badge + pages) ──
let stCache: { meId: string | null; st: TvState } | null = null;
let histCache: { meId: string | null; days: TvDay[] } | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((f) => f());
async function loadState() {
  const meId = getState().meId;
  if (!meId) return;
  try { stCache = { meId, st: await api.tvState() }; } catch (e) { toast(humanError(e), 'err'); }
  emit();
}
async function loadHistory() {
  const meId = getState().meId;
  if (!meId) return;
  try { histCache = { meId, days: await api.tvHistory(2000) }; } catch (e) { toast(humanError(e), 'err'); histCache = { meId, days: [] }; }
  emit();
}
function useCache() {
  const [, f] = useState(0);
  const { meId } = useStore();
  useEffect(() => {
    const l = () => f((x) => x + 1);
    listeners.add(l);
    return () => { listeners.delete(l); };
  }, []);
  return {
    st: stCache && stCache.meId === meId ? stCache.st : null,
    days: histCache && histCache.meId === meId ? histCache.days : null,
  };
}
function useTvState(): TvState | null {
  const { meId } = useStore();
  const { st } = useCache();
  useEffect(() => { loadState(); }, [meId]);
  return st;
}
function useHistory(): TvDay[] | null {
  const { meId } = useStore();
  const { days } = useCache();
  useEffect(() => { loadHistory(); }, [meId]);
  return days;
}

const isQ = (data: unknown) => !!data && typeof data === 'object' && 'input' in (data as object);
const gameOf = (data: unknown): TvGame | undefined => (data as any)?.game;
const kindOf = (items: TvReveal[]): TvKind =>
  items.some((i) => isSenyGame(i.data)) ? 'super' : items.some((i) => isQ(i.data)) && items.some((i) => !isQ(i.data)) ? 'super' : isQ(items[0]?.data) ? 'coneixement' : 'sensorial';

/** Board (per member totals) from the raw plays. Unanswered questions count their full time limit. */
function boardFromPlays(items: TvReveal[], plays: TvPlay[]): BoardRow[] {
  const by = new Map<string, TvPlay[]>();
  for (const p of plays) by.set(p.member_id, [...(by.get(p.member_id) ?? []), p]);
  return [...by.entries()].map(([member_id, ps]) => ({
    member_id,
    score: ps.reduce((a, p) => a + (p.score ?? 0), 0),
    p2: ps.reduce((a, p) => a + (isQ(items.find((i) => i.idx === p.idx)?.data) || isSenyGame(items.find((i) => i.idx === p.idx)?.data) ? 0 : p.score ?? 0), 0),
    ms: items.reduce((a, it) => {
      const p = ps.find((x) => x.idx === it.idx);
      return a + (isUntimed(it.data) ? 0 : p?.ms ?? ((it.data as any).limit_s ?? 0) * 1000);
    }, 0),
    t2: items.reduce((a, it) => a + (isPaperData(it.data) ? ps.find((x) => x.idx === it.idx)?.ms ?? PAPER_THROWS * PAPER_TRIES : 0), 0),
    answered: ps.filter((p) => p.answered).length,
  }));
}

const fmtScore = (kind: TvKind, r: BoardRow, rounds: number, day?: string) => {
  const [a, b] = superDef(day).icons;
  return kind === 'coneixement' ? `${r.score}/${rounds} · ${fmtMs(r.ms)}` : kind === 'super' ? (r.sp != null ? `${r.sp} pts (${r.posA}r ${a} + ${r.posB}r ${b})` : `${r.score}/${SUPER_MAX}`) : `${Math.round(r.score)}/${rounds * 100}`;
};

// ───────────────────────── Cheese ─────────────────────────
export function Cheese({ n, kind, size = 64 }: { n: number; kind: TvKind; size?: number }) {
  const c = size / 2, r = c - 2;
  const wedge = (i: number) => {
    const a0 = ((-90 + i * 60) * Math.PI) / 180, a1 = ((-30 + i * 60) * Math.PI) / 180;
    return `M ${c} ${c} L ${c + r * Math.cos(a0)} ${c + r * Math.sin(a0)} A ${r} ${r} 0 0 1 ${c + r * Math.cos(a1)} ${c + r * Math.sin(a1)} Z`;
  };
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} class="tv-cheese" role="img" aria-label={`${KIND_INFO[kind].name}: ${n} de ${CHEESE}`}>
      {Array.from({ length: CHEESE }, (_, i) => <path d={wedge(i)} fill={i < n ? KIND_INFO[kind].color : 'var(--card2)'} stroke="var(--bg)" stroke-width={size > 40 ? 2 : 1} />)}
    </svg>
  );
}

function Pos({ i }: { i: number }) {
  return <span class="tv-pos">{['🥇', '🥈', '🥉'][i] ?? i + 1}</span>;
}

/** Superdiumenge classification: hits per test, paper bin attempts and points (1 per place in each test, fewest wins). */
function SuperTable({ day, board, meId, win, rounds, link = false, note }: { day: string; board: BoardRow[]; meId: string | null; win: string[]; rounds: number; link?: boolean; note?: string }) {
  const mil = superDef(day).senyTest === 'milio', sig = superDef(day).senyTest === 'signe';
  return (
    <div class="tv-stable-wrap">
      <table class="tv-stable">
        <thead>{sig ? <tr><th /><th class="l">Nom</th><th title="Temps al signe perdut, amb els errors · posició">➗<br /><span>Signe</span></th><th title="Punts cantant els noms (de 300) · posició">🎤<br /><span>Noms</span></th><th title="Punts (1 per posició a cada prova; menys és millor)">Σ<br /><span>Punts</span></th></tr> : mil ? <tr><th /><th class="l">Nom</th><th title="Nivell al milionari (de 15) · posició">🤑<br /><span>Milionari</span></th><th title="Punts a La mida importa (de 1.200) · posició">📏<br /><span>Mida</span></th><th title="Punts (1 per posició a cada prova; menys és millor)">Σ<br /><span>Punts</span></th></tr> : <tr><th /><th class="l">Nom</th><th title="Banderes encertades (de 10) · posició">🏳️<br /><span>Banderes</span></th><th title="Cistelles (de 10) · posició">🗑️<br /><span>Cistelles</span></th><th title="Intents a la paperera">🔁<br /><span>Intents</span></th><th title="Punts (1 per posició a cada prova; menys és millor)">Σ<br /><span>Punts</span></th></tr>}</thead>
        <tbody>
          {board.map((r, i) => {
            const open = link ? () => go('formatgets/p/' + r.member_id) : undefined, paper = r.answered >= rounds;
            return (
              <tr class={(r.member_id === meId ? 'tv-me' : '') + (link ? ' tap' : '')} onClick={open}>
                <td><Pos i={i} /></td>
                <td class="l nm">{memberById(r.member_id)?.nickname ?? '?'}{win.includes(r.member_id) && ' 🧀'}</td>
                <td>{sig ? r.ms >= SIGNE_LOST ? '💀' : fmtMs(r.ms) : r.score - (r.p2 ?? 0)}<small class="muted"> · {r.posA}r</small></td>
                <td>{paper ? <>{r.p2 ?? 0}<small class="muted"> · {r.posB}r</small></> : <span class="muted">–</span>}</td>
                {!mil && !sig && <td>{paper ? r.t2 ?? '–' : <span class="muted">–</span>}</td>}
                <td><b>{r.sp}</b></td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {note && <span class="muted small">{note}</span>}
    </div>
  );
}

// ───────────────────────── Main page ─────────────────────────
function Main() {
  const st = useTvState();
  const days = useHistory();
  const { data, meId } = useStore();
  const season = useMemo(() => (days ? seasons(days) : null), [days]);
  const [today, setToday] = useState<BoardRow[] | null>(null);
  const cadena = useCadena(st);
  useEffect(() => {
    if (!st) return;
    api.tvBoard(st.day).then(setToday).catch(() => setToday([]));
  }, [st?.day, st?.finished, st?.players]);
  const [statRows, setStatRows] = useState<TvStatRow[] | null>(null);
  useEffect(() => { api.tvStats().then(setStatRows).catch(() => setStatRows([])); }, []);

  const members = data.members.filter((m) => m.active);
  const standings = season ? members.map((m) => ({ m, c: season.cheeses[m.id] ?? { coneixement: 0, sensorial: 0 }, w: season.wins[m.id] ?? 0 }))
    .sort((a, b) => (b.c.coneixement + b.c.sensorial) - (a.c.coneixement + a.c.sensorial) || b.w - a.w || a.m.sort_order - b.m.sort_order) : [];
  const mine = season?.cheeses[meId ?? ''] ?? { coneixement: 0, sensorial: 0 };
  const todayBoard = today && st ? rankBoard(st.kind, today, st.day) : null;
  const leaders = todayBoard && st ? winners(st.kind, todayBoard, st.day) : [];
  const notYet = todayBoard ? members.filter((m) => !todayBoard.some((r) => r.member_id === m.id)) : [];
  const cracks = useMemo(() => (statRows && days ? awards(buildStats(members.map((m) => m.id), statRows, days)) : null), [statRows, days, members.length]);

  return (
    <div class="page">
      <Header title="Seny i Rauxa" icon={import.meta.env.BASE_URL + 'art/logo-seny-rauxa.webp'} back="" right={<HelpButton />} />
      {days && st && <DailyPopup days={days} today={st.day} meId={meId} />}
      {st?.kind === 'super' && <SuperSpin day={st.day} />}
      {days && season && meId && <WildCard days={days} season={season} meId={meId} />}
      <TodayCard st={st} />
      {cadena && <CadenaCard />}
      {api.demo && <DemoTools />}

      <section class="card stack">
        <div class="row small-gap"><h3 class="grow">Els teus formatgets</h3>{season && <span class="muted small">Temporada {season.season}</span>}</div>
        <div class="row tv-mine">
          <div class="stack tight center-text"><Cheese n={mine.coneixement} kind="coneixement" size={92} /><span class="small">{KIND_INFO.coneixement.emoji} {mine.coneixement}/{CHEESE}</span></div>
          <div class="stack tight center-text"><Cheese n={mine.sensorial} kind="sensorial" size={92} /><span class="small">{KIND_INFO.sensorial.emoji} {mine.sensorial}/{CHEESE}</span></div>
        </div>
        <p class="muted small" style={{ margin: 0 }}>Guanya el repte del dia (o encerta-les totes a Seny, o fes {SURE_RAUXA} punts a Rauxa) per endur-te un tros del formatge d'aquella categoria. Qui completi els dos, guanya la temporada.</p>
      </section>

      {st && (
        <section class="stack">
          <h3 class="section-title">Avui</h3>
          {!st.finished ? (
            <a class="card stack tight center-text tv-locked" href={href('formatgets/jugar')}>
              <span class="emoji">🙈</span>
              <b>La classificació d'avui la veuràs quan hagis jugat</b>
              <span class="muted small">{st.players === 0 ? 'Encara no ha jugat ningú: estrena-la tu ›' : st.players + (st.players === 1 ? ' persona ja ha jugat' : ' persones ja han jugat') + ' · toca per jugar ›'}</span>
            </a>
          ) : !todayBoard ? <p class="muted">Carregant…</p> : (
            st.kind === 'super' ? (
            <a class="card stack tight" href={href('formatgets/d/' + st.day)}>
              <SuperTable day={st.day} board={todayBoard} meId={meId} win={leaders} rounds={st.rounds} />
              <span class="muted small">Provisional fins a mitjanit · toca per veure les respostes ›</span>
            </a>
            ) : <a class="card stack tight" href={href('formatgets/d/' + st.day)}>
              {todayBoard.map((r, i) => (
                <div class={'row small-gap' + (r.member_id === meId ? ' tv-me' : '')}>
                  <Pos i={i} /><Avatar m={memberById(r.member_id)} size={30} />
                  <span class="grow">{memberById(r.member_id)?.nickname ?? '?'}{leaders.includes(r.member_id) && ' 🧀'}</span>
                  <span class="small">{r.answered < st.rounds ? <span class="muted">({r.answered}/{st.rounds}) </span> : null}{fmtScore(st.kind, r, st.rounds)}</span>
                </div>
              ))}
              {notYet.map((m) => (
                <div class={'row small-gap tv-notyet' + (m.id === meId ? ' tv-me' : '')}>
                  <span class="tv-pos">–</span><Avatar m={m} size={30} dim />
                  <span class="grow">{m.nickname}</span><span class="small muted">encara no</span>
                </div>
              ))}
              <span class="muted small">Provisional fins a mitjanit · toca per veure les respostes ›</span>
            </a>
          )}
        </section>
      )}

      <section class="stack">
        <h3 class="section-title">Classificació de la temporada</h3>
        {!season ? <p class="muted">Carregant…</p> : (
          <div class="card stack tight">
            {standings.map(({ m, c, w }, i) => (
              <a class={'row small-gap' + (m.id === meId ? ' tv-me' : '')} href={href('formatgets/p/' + m.id)}>
                <span class="tv-pos">{i + 1}</span><Avatar m={m} size={32} />
                <span class="grow">{m.nickname}<span class="muted small"> · {w} {w === 1 ? 'victòria' : 'victòries'}</span></span>
                <Cheese n={c.coneixement} kind="coneixement" size={26} /><Cheese n={c.sensorial} kind="sensorial" size={26} />
              </a>
            ))}
          </div>
        )}
      </section>

      {season && season.champions.length > 0 && (
        <section class="stack">
          <h3 class="section-title">🏆 Campions</h3>
          <div class="card stack tight">
            {[...season.champions].reverse().map((c) => (
              <div class="row small-gap">
                <span class="small muted">T{c.season}</span>
                {c.members.map((id) => <Avatar m={memberById(id)} size={30} />)}
                <span class="grow">{c.members.map((id) => memberById(id)?.nickname ?? '?').join(' i ')}</span>
                <span class="muted small">{fmtDate(c.day)}</span>
              </div>
            ))}
          </div>
        </section>
      )}

      <section class="stack">
        <h3 class="section-title">Dies anteriors</h3>
        {!days ? <p class="muted">Carregant…</p> : days.length === 0 ? <p class="muted small">Demà aquí veuràs el resultat d'avui.</p> : days.slice(0, 4).map((d) => <DayRowCard d={d} w={season?.dayWinners[d.day] ?? []} />)}
        {days && days.length > 4 && <a class="btn ghost block" href={href('formatgets/dies')}>Toca per veure-ho tot ({days.length} dies) ›</a>}
      </section>

      <section class="stack">
        <h3 class="section-title">Estadístiques</h3>
        <a class="card stack tv-cracks" href={href('formatgets/stats')}>
          {!cracks ? <span class="muted small">Carregant…</span> : (['coneixement', 'sensorial'] as TvKind[]).map((k) => (
            <div class="tv-cracks-row">
              {cracks.filter((a) => a.kind === k).map((a) => (
                <span class="tv-crack" title={`${a.title}: ${memberById(a.winner)?.nickname ?? 'ningú'} (${a.value})`}>
                  {a.winner ? <Avatar m={memberById(a.winner)} size={34} /> : <span class="avatar" style={{ width: '34px', height: '34px' }} />}
                  <span class="tv-crack-badge">{a.emoji}</span>
                </span>
              ))}
            </div>
          ))}
          <span class="small muted">Els cracs de cada categoria · toca per veure les taules ›</span>
        </a>
      </section>

      <section class="stack">
        <h3 class="section-title">Entrena (no puntua)</h3>
        <div class="tv-train six">
          {GAMES.map((g) => <a class="card center-text" href={href('formatgets/entrena/' + g)} title={GAME_INFO[g].name}><span class="emoji">{GAME_INFO[g].emoji}</span><span>{GAME_INFO[g].name.replace(/^Contar (\w)/, (_, c: string) => c.toUpperCase())}</span></a>)}
        </div>
      </section>

    </div>
  );
}

/** (?) button on the Seny i Rauxa screens: the rules in a sheet. */
function HelpButton() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button class="iconbtn tv-help" aria-label="Com funciona" onClick={() => setOpen(true)}>?</button>
      <Sheet open={open} onClose={() => setOpen(false)} title="Com funciona">
        <ul class="small tv-rules">
          <li>Cada dia hi ha un repte, el mateix per a tothom. Els dies s'alternen: {KIND_INFO.coneixement.emoji} <b>Seny</b> (coneixement) i {KIND_INFO.sensorial.emoji} <b>Rauxa</b> (sentits i reflexos).</li>
          <li><b>Seny</b>: {knowCats(madridDay()).length} preguntes ({knowCats(madridDay()).map((c) => CAT_INFO[c].name.toLowerCase()).join(', ')}). Poc temps per respondre: res de buscar a internet. Guanya qui en encerti més; si hi ha empat, qui hagi trigat menys en total.</li>
          <li><b>Rauxa</b>: {SENS_ROUNDS} proves, una de cada ({GAMES.map((g) => GAME_INFO[g].name).join(', ')}). Cada prova té una nota sobre 100 segons com t'hi has acostat (el dia és sobre {SENS_ROUNDS * 100}). Guanya qui sumi més.</li>
          <li>El guanyador del dia s'endú un tros ({CHEESE} per formatge) de la categoria del dia. Si hi ha empat, tots s'emporten el tros. A mitjanit es tanca el dia.</li>
          <li><b>Formatget assegurat</b>: a Seny, si les encertes totes; a Rauxa, si fas {SURE_RAUXA} punts o més. Tothom qui ho aconsegueixi s'endú el tros, a més del guanyador del dia.</li>
          <li>{KIND_INFO.super.emoji} <b>Superdiumenge</b>: alguns diumenges (i per Nadal), el repte són dues proves especials, una de Seny i una de Rauxa. A cada prova sumes tants punts com el lloc on quedes (1r = 1 punt, 2n = 2…) i guanya qui en sumi <b>menys</b>. Qui guanyi s'endú un <b>formatget comodí</b> i tria si el vol a Seny o a Rauxa; si hi ha empat a punts al primer lloc, se l'enduen tots els empatats. La resta de la taula es desempata amb la nota de la prova.</li>
          <li>Qui completi els dos formatges guanya la temporada i tothom torna a començar.</li>
          <li>Màxim 10 segons per pregunta. Si no la saps, «No ho sé» (compta com a fallada amb el temps sencer).</li>
          <li>Si surts a mitja pregunta o prova (enrere, una altra pantalla, tancar l'app), la perds: 0 punts. Les respostes dels altres les veus quan acabes.</li>
        </ul>
      </Sheet>
    </>
  );
}

function TodayCard({ st }: { st: TvState | null }) {
  if (!st) return <div class="card"><p class="muted">Carregant…</p></div>;
  const info = kindInfo(st.kind, st.day), def = superDef(st.day), mil = def.senyTest === 'milio', sig = def.senyTest === 'signe', seny = st.mine.find((m) => m.idx === 0);
  const done = st.mine.filter((m) => m.answered).length;
  const score = st.mine.reduce((a, m) => a + (m.score ?? 0), 0);
  const ms = st.mine.reduce((a, m) => a + (m.ms ?? 0), 0);
  return (
    <a class={'card stack tv-today ' + st.kind + (st.finished ? ' done' : '')} href={href(st.finished ? 'formatgets/d/' + st.day : 'formatgets/jugar')}>
      <div class="row small-gap">
        <span class="emoji">{info.emoji}</span>
        <div class="grow">
          <span class="small muted">Repte d'avui · {info.name}</span>
          <h2>{st.kind === 'coneixement' ? `${st.rounds} preguntes contra rellotge` : st.kind === 'super' ? sig ? '➗ El signe perdut + 🎤 Els noms al ritme' : mil ? '🤑 Qui vol ser milionari? + 📏 La mida importa' : `${CAT_INFO.banderes.emoji} ${CAT_INFO.banderes.name} + ${GAME_INFO.paperera.emoji} ${GAME_INFO.paperera.name}` : `${st.rounds} proves: ${GAMES.map((g) => GAME_INFO[g].emoji).join(' ')}`}</h2>
        </div>
      </div>
      {st.finished ? (
        <span class="small"><b>Fet ✅</b> {st.kind === 'coneixement' ? `${score}/${st.rounds} encerts · ${fmtMs(ms)}` : st.kind === 'super' ? sig ? `${(seny?.ms ?? 0) >= SIGNE_LOST ? 'perdut 💀' : fmtMs(seny?.ms ?? 0)} ➗ · ${score - (seny?.score ?? 0)}/300 🎤` : mil ? `nivell ${st.mine.find((m) => m.idx === 0)?.score ?? 0} 🤑 · ${score - (st.mine.find((m) => m.idx === 0)?.score ?? 0)} punts 📏` : `${score}/${SUPER_MAX} encerts (la classificació es fa per llocs)` : `${Math.round(score)}/${st.rounds * 100} punts`} · veure resultats ›</span>
      ) : (
        <span class="btn primary block">{done > 0 || st.mine.length > 0 ? (st.kind === 'super' && mil && !done ? 'Continuar el milionari' : `Continuar (${done}/${st.rounds})`) : 'Jugar'}</span>
      )}
    </a>
  );
}

function DemoTools() {
  const set = async (kind: TvKind, skipFlags = false, as?: string) => {
    await (api as any).tvDemoForce(kind, skipFlags, as);
    await loadState();
    toast('Repte d\'avui canviat (només demo)');
  };
  return (
    <>
    <a class="card row small-gap" style={{ borderColor: 'var(--accent)' }} href={href('formatgets/super')}><span class="emoji">🌑</span><div class="grow"><b>Superdiumenge</b><div class="small muted">Totes les proves que tenim, en test, entrenament i oficial.</div></div><span>›</span></a>
    <details class="card small">
      <summary>🧪 Demo: canviar el repte d'avui</summary>
      <div class="row wrap small-gap" style={{ marginTop: '.6rem' }}>
        <button class="btn small" onClick={() => set('coneixement')}>{KIND_INFO.coneixement.emoji} {KIND_INFO.coneixement.name}</button>
        <button class="btn small" onClick={() => set('sensorial')}>{KIND_INFO.sensorial.emoji} {KIND_INFO.sensorial.name}</button>
        <button class="btn small" onClick={async () => { try { localStorage.removeItem(SPIN_KEY); } catch { /* */ } await set('super'); }}>{KIND_INFO.super.emoji} {KIND_INFO.super.name}</button>
        <button class="btn small" onClick={async () => { try { localStorage.setItem(SPIN_KEY, new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid' }).format(new Date())); } catch { /* */ } await set('super', true); go('formatgets/jugar'); }}>🗑️ Directe a La paperera</button>
      </div>
    </details>
    </>
  );
}

// ───────────────────────── Superdiumenge lab (demo / test version only): every special test, on its own or as a whole day ─────────────────────────
const spinSeen = (seen: boolean) => { try { seen ? localStorage.setItem(SPIN_KEY, new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid' }).format(new Date())) : localStorage.removeItem(SPIN_KEY); } catch { /* private mode */ } };
type LabMode = [string, () => void];
/** test = does the game work? · train = the same game with other data · official = exactly what comes out on the day (or why it isn't here). */
interface LabTest { e: string; name: string; cat: string; test?: LabMode; train?: LabMode; official: LabMode | string }
const LAB_MODES = [['test', '🧪 Test'], ['train', '🏋️ Entrenament'], ['official', '🏁 Oficial']] as const;
function SuperLab({ flags }: { flags: boolean }) {
  const [paper, setPaper] = useState(false);
  const [busy, setBusy] = useState(false);
  const seed = useMemo(() => (Math.random() * 2 ** 31) | 0, [paper]);
  useEffect(() => { musicPreload(); return () => musicStop(); }, []);
  /** Turns today into that Superdiumenge (made-up rivals) and goes there. whole = with the roulette and the main page, else straight to the test. */
  const day = async (as: string, whole: boolean, skipFlags = false) => {
    if (busy) return;
    setBusy(true); spinSeen(!whole);
    lsSet(POPUP_KEY, new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid' }).format(new Date())); lsSet(NEWS_KEY, NEWS_ID); // only the roulette, not yesterday's champion on top
    try { await (api as any).tvDemoForce('super', skipFlags, as); await loadState(); go(whole ? 'formatgets' : 'formatgets/jugar'); window.scrollTo(0, 0); } catch (e) { toast(humanError(e), 'err'); }
    setBusy(false);
  };
  const to = (p: string) => () => { go('formatgets/' + p); window.scrollTo(0, 0); };
  const TESTS: LabTest[] = [
    { e: '🏳️', name: 'Banderes', cat: '🧠 Seny', train: ['2 exemples', to('super/banderes')], official: ['10 banderes, 8 s', () => day('2026-12-20', false)] },
    { e: '🗑️', name: 'La paperera', cat: '🔥 Rauxa', train: ['Tirs il·limitats', () => { musicPrime(); setPaper(true); }], official: ['10 tirs, 2 intents', () => day('2026-12-20', false, true)] },
    { e: '🤑', name: 'Qui vol ser milionari?', cat: '🧠 Seny', test: ['Nivell, sense temps', to('milio/test')], train: ['Partida amb preguntes de mostra', to('milio')], official: 'Secret fins al 25' },
    { e: '📏', name: 'La mida importa', cat: '🔥 Rauxa', train: ['5 exemples sense temps', () => { musicPrime(); to('mida/test')(); }], official: ['Les 12 del dia 25', to('mida')] },
    { e: '➗', name: 'El signe perdut', cat: '🧠 Seny', test: ['6 operacions, dibuix o botons', to('signe/test')], train: ['20 a l\'atzar', to('signe/entrena')], official: ['Com el dia, 20 operacions', () => day('2027-01-03', false)] },
    { e: '💸', name: 'Què t\'hi jugues?', cat: '🧠 Seny', train: ['10 preguntes de mostra', to('aposta')], official: 'Preguntes secretes' },
    { e: '🎤', name: 'Els noms al ritme', cat: '🔥 Rauxa', test: ['Prova de veu, amb nota', to('veu')], official: ['Les 3 rondes del dia', to('noms')] },
  ];
  if (flags) return <div class="page"><Header title="🏳️ Banderes · entrenament" back="formatgets/super" /><div class="card tv-intro"><FlagsIntro /></div><a class="btn block" href={href('formatgets/super')}>Tornar a les proves</a></div>;
  return (
    <div class="page">
      <Header title="🌑 Superdiumenge" back="formatgets" />
      <p class="small muted" style={{ margin: 0 }}><b>Test</b>: per comprovar que el joc funciona. <b>Entrenament</b>: la mateixa prova amb altres dades. <b>Oficial</b>: el que sortirà el dia. Aquí no compta res.</p>
      {TESTS.map((t) => (
        <div class="card stack tight">
          <div class="row small-gap"><span class="emoji">{t.e}</span><b class="grow">{t.name}</b><span class="small muted">{t.cat}</span></div>
          <div class="lab-pair">
            {LAB_MODES.map(([k, label]) => { const m = t[k]; return !m ? null : typeof m === 'string' ? <button class="btn" disabled><b>{label}</b><small>🔒 {m}</small></button>
              : <button class={'btn' + (k === 'official' ? ' primary' : '')} aria-label={`${t.name}: ${label.slice(label.indexOf(' ') + 1).toLowerCase()}`} disabled={busy} onClick={m[1]}><b>{label}</b><small>{m[0]}</small></button>; })}
          </div>
        </div>
      ))}
      <CadenaCard />
      <div class="card stack tight">
        <b>📅 Dies sencers</b>
        <span class="small muted">Amb la ruleta, les dues proves i la classificació. Els rivals són inventats.</span>
        <button class="btn primary block" disabled={busy} onClick={() => day('2027-01-03', true)}>🌑 Superdiumenge del 3 de gener: signe + noms</button>
        <button class="btn block" disabled={busy} onClick={() => day('2026-12-25', true)}>🎄 SuperNadal: milionari + mida</button>
        <button class="btn block" disabled={busy} onClick={() => day('2026-12-20', true)}>🌑 Superdiumenge del 20: banderes + paperera</button>
      </div>
      <a class="card row small-gap" href={href('formatgets/geo')}><span class="emoji">🌍</span><div class="grow"><b>Geografia: suggeriments</b><div class="small muted">Capitals, països i banderes, tantes com vulguis.</div></div><span>›</span></a>
      <p class="small muted center-text" style={{ margin: 0 }}>Sense spoilers: al SuperNadal sencer, les preguntes generals del milionari són de mostra.</p>
      {paper && (
        <FullScreen>
          <div class="row tv-full-top"><b class="grow">🏋️ La paperera · entrenament</b><button class="btn" onClick={() => { setPaper(false); musicStop(); }}>✕ Tancar</button></div>
          <Paperera params={{ seed }} train onSubmit={() => {}} result={null} busy={false} resumed={false} />
        </FullScreen>
      )}
    </div>
  );
}

// ───────────────────────── Daily pop-up: yesterday's champion + what's new ─────────────────────────
// Shown once a day per device (the first time you open Seny i Rauxa). «Novetats» shows until seen once.
const POPUP_KEY = 'somjoves-tv-popup';
const NEWS_KEY = 'somjoves-tv-novetats';
const NEWS_ID = '2027-01-02';
const NEWS: [string, string][] = [
  ['🌑', 'Diumenge 3 de gener torna el Superdiumenge, amb dues proves noves. Una demana el micròfon: busca\'t un lloc on puguis cantar.'],
  ['📰', 'A partir de dilluns 4, a Seny, Actualitat substitueix Geografia: qui mana a cada país i què ha passat al món. Comença de zero a les estadístiques i els resultats de Geografia es queden guardats.'],
  ['📚', 'Cultura general i Cultura tenen preguntes noves, més difícils.'],
];
const lsGet = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
const lsSet = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* ignore */ } };

function DailyPopup({ days, today, meId }: { days: TvDay[]; today: string; meId: string | null }) {
  const last = useMemo(() => days.filter((d) => d.day < today && d.board.length).sort((a, b) => b.day.localeCompare(a.day))[0] ?? null, [days, today]);
  const champs = last ? winners(last.kind, last.board, last.day) : [];
  const news = lsGet(NEWS_KEY) !== NEWS_ID;
  // news not seen yet show even if today's pop-up was already closed (e.g. a deploy mid-day)
  const [open, setOpen] = useState(() => news || (lsGet(POPUP_KEY) !== today && champs.length > 0));
  if (!open) return null;
  const close = () => { lsSet(POPUP_KEY, today); lsSet(NEWS_KEY, NEWS_ID); setOpen(false); };
  const board = last ? rankBoard(last.kind, last.board, last.day) : [];
  const rounds = last ? dayRounds(last.kind, last.day) : SENS_ROUNDS;
  const yesterday = new Date(new Date(today + 'T12:00:00').getTime() - 864e5).toISOString().slice(0, 10);
  const when = last?.day === yesterday ? "d'ahir" : last ? `del ${fmtDate(last.day)}` : '';
  return (
    <Sheet open onClose={close} title={champs.length ? (champs.length > 1 ? `🏆 Els campions ${when}` : `🏆 El campió ${when}`) : '🆕 Novetats'}>
      <div class="stack">
        {champs.length > 0 && last && (
          <>
            <div class="tv-champs">
              {champs.map((id) => {
                const m = memberById(id), row = board.find((r) => r.member_id === id)!;
                return (
                  <div class="tv-champ">
                    <div class="tv-crowned"><span class="tv-crown" aria-hidden="true">👑</span><Avatar m={m} size={champs.length > 1 ? 84 : 112} /></div>
                    <b class="tv-champ-name">{m?.nickname ?? '?'}{id === meId ? ' (tu!)' : ''}</b>
                    <span class="small muted">{kindInfo(last.kind, last.day).emoji} {kindInfo(last.kind, last.day).name} · {fmtScore(last.kind, row, rounds, last.day)}</span>
                  </div>
                );
              })}
            </div>
            {champs.includes(meId ?? '') && (last.kind === 'super'
              ? <WildPick day={last.day} picked={last.wild?.[meId!] ?? null} />
              : <p class="center-text" style={{ margin: 0 }}>🎉 Ets el campió! T'has endut un tros de formatge.</p>)}
            <div class="stack tight tv-mini">
              {board.slice(0, 6).map((r, i) => (
                <div class={'row small-gap' + (r.member_id === meId ? ' me' : '')}>
                  <Pos i={i} /><Avatar m={memberById(r.member_id)} size={24} />
                  <span class="grow small">{memberById(r.member_id)?.nickname ?? '?'}</span>
                  <span class="small">{fmtScore(last.kind, r, rounds, last.day)}</span>
                </div>
              ))}
              {board.length > 6 && <a class="small muted center-text" href={href('formatgets/d/' + last.day)} onClick={close}>i {board.length - 6} més · veure el dia ›</a>}
            </div>
          </>
        )}
        {news && (
          <div class="card stack tight tv-news">
            <b>🆕 Novetats</b>
            {NEWS.map(([e, t]) => <div class="row small-gap" style={{ alignItems: 'flex-start' }}><span>{e}</span><span class="small">{t}</span></div>)}
          </div>
        )}
        <button class="btn primary block" onClick={close}>Som-hi!</button>
      </div>
    </Sheet>
  );
}

// ───────────────────────── Superdiumenge ─────────────────────────
const SPIN_KEY = 'somjoves-tv-spin';
/** Sunday roulette: both reels spin and "land" on the categories this Superdiumenge is a special version of (fixed). */
function SuperSpin({ day }: { day: string }) {
  const def = superDef(day), mil = def.senyTest === 'milio', sig = def.senyTest === 'signe';
  const [open, setOpen] = useState(() => lsGet(SPIN_KEY) !== day);
  const [go, setGo] = useState(false);
  const [landed, setLanded] = useState(0);
  useEffect(() => { if (open) { const t = setTimeout(() => setGo(true), 350); return () => clearTimeout(t); } }, [open]);
  if (!open) return null;
  const close = () => { lsSet(SPIN_KEY, day); setOpen(false); };
  const reel = (items: { e: string; n: string; id: string }[], target: string, secs: number) => {
    const reps = 9, strip = Array.from({ length: reps }, () => items).flat();
    const stop = (reps - 2) * items.length + items.findIndex((x) => x.id === target);
    return (
      <div class={'tv-reel' + (landed >= (secs > 4 ? 2 : 1) ? ' landed' : '')}>
        <div class="tv-reel-strip" onTransitionEnd={() => setLanded((n) => n + 1)}
          style={{ transform: `translateY(-${go ? stop * 4.2 : 0}rem)`, transition: go ? `transform ${secs}s cubic-bezier(.1,.75,.15,1)` : 'none' }}>
          {strip.map((x) => <div class="tv-reel-item"><span class="e">{x.e}</span><span class="n">{x.n}</span></div>)}
        </div>
      </div>
    );
  };
  const done = landed >= 2;
  return (
    <Sheet open onClose={close} title={`${def.emoji} ${def.name}!`}>
      <div class="stack">
        <p class="center-text small" style={{ margin: 0 }}>{mil ? 'Bon Nadal! La ruleta tria les proves…' : 'Avui no és un dia normal. La ruleta tria les proves…'}</p>
        <div class="tv-spin">
          <div class="tv-reel-box stack tight"><b class="small">{KIND_INFO.coneixement.emoji} Seny</b>{reel([...new Set([...knowCats(day), def.seny])].map((c) => ({ id: c, e: CAT_INFO[c].emoji, n: CAT_INFO[c].name })), def.seny, 3.6)}</div>
          <div class="tv-reel-box stack tight"><b class="small">{KIND_INFO.sensorial.emoji} Rauxa</b>{reel(GAMES.map((g) => ({ id: g, e: GAME_INFO[g].emoji, n: g === 'track' ? 'Bàsquet' : GAME_INFO[g].name })), def.rauxa, 4.6)}</div>
        </div>
        {done && (
          <div class="card stack tight tv-super-test">
            {sig ? <>
              <div class="small">🧪 <b>Ciències</b>, versió especial de mates: <b>➗ El signe perdut</b>. 20 operacions sense signe: dibuixa'l tan ràpid com puguis. Pots entrenar abans.</div>
              <div class="small">🥁 <b>Tempo</b>, versió especial: <b>🎤 Els noms al ritme</b>. Canta els noms dels col·legues seguint la música. Cal micròfon.</div>
            </> : mil ? <>
              <div class="small">📚 <b>Cultura general</b>, versió especial: <b>🤑 Qui vol ser milionari?</b> 15 preguntes, 3 comodins, i plantar-se a temps.</div>
              <div class="small">📏 <b>Fraccions</b>, versió especial: <b>📏 La mida importa</b>. {MIDA_QS.length} comparacions de mida. Pots entrenar abans.</div>
            </> : <>
            <div class="small">{CAT_INFO[def.seny].emoji} <b>{CAT_INFO[def.seny].name}</b>, versió especial: <b>{CAT_INFO.banderes.emoji} {CAT_INFO.banderes.name}</b>. {FLAG_ROUNDS} banderes: existeix o és inventada?</div>
            <div class="small">{GAME_INFO.track.emoji} <b>Bàsquet</b>, versió especial: <b>{GAME_INFO.paperera.emoji} {GAME_INFO.paperera.name}</b>. Encistella el paper amb el ventilador en contra. Pots entrenar tant com vulguis; de veritat, cada tir té 2 intents.</div>
            </>}
            <div class="small">🧀 <b>Premi: formatget comodí.</b> El guanyador tria si el vol a Seny o a Rauxa. Si hi ha empat a punts al primer lloc, n'hi ha per a tots.</div>
          </div>
        )}
        <button class="btn primary block" disabled={!done} onClick={close}>{done ? 'Som-hi!' : '…'}</button>
      </div>
    </Sheet>
  );
}

/** Superdiumenge winner: choose where the wildcard wedge goes (once). */
function WildPick({ day, picked }: { day: string; picked: 'coneixement' | 'sensorial' | null }) {
  const [p, setP] = useState(picked);
  const [busy, setBusy] = useState(false);
  if (p) return <p class="center-text small" style={{ margin: 0 }}>🧀 Formatget comodí posat a {KIND_INFO[p].emoji} <b>{KIND_INFO[p].name}</b>.</p>;
  const choose = async (k: 'coneixement' | 'sensorial') => {
    setBusy(true);
    try { await api.tvWildPick(day, k); setP(k); toast(`Comodí a ${KIND_INFO[k].name} 🧀`); loadHistory(); } catch (e) { toast(humanError(e), 'err'); }
    setBusy(false);
  };
  return (
    <div class="stack tight center-text">
      <b>🎉 Has guanyat el formatget comodí! On el vols?</b>
      <div class="row small-gap" style={{ justifyContent: 'center' }}>
        {(['coneixement', 'sensorial'] as const).map((k) => <button class="btn" disabled={busy} onClick={() => choose(k)}>{KIND_INFO[k].emoji} {KIND_INFO[k].name}</button>)}
      </div>
    </div>
  );
}
/** Main page: a wildcard wedge still waiting for its category. */
function WildCard({ days, season, meId }: { days: TvDay[]; season: ReturnType<typeof seasons>; meId: string }) {
  const pending = days.filter((d) => d.kind === 'super' && (season.dayWinners[d.day] ?? []).includes(meId) && !d.wild?.[meId]);
  if (!pending.length) return null;
  return (
    <>{pending.map((d) => (
      <div class="card stack tight tv-super-test">
        <span class="small muted">{kindInfo('super', d.day).emoji} {kindInfo('super', d.day).name} del {fmtDate(d.day)}</span>
        <WildPick day={d.day} picked={null} />
      </div>
    ))}</>
  );
}

/** Flags warm-up (2 examples, not scored) shown before the first flag (never asked for real). */
const WARMUP_WHY = ['És la de França, tal qual.', 'És la d\'Espanya girada com en un mirall: l\'escut hauria d\'estar a l\'esquerra.'];
const WARMUP = (FLAG_WARMUP as { id: string; real: boolean }[]).map((f, i) => ({ ...f, why: WARMUP_WHY[i] ?? '' }));
function FlagsIntro() {
  const [step, setStep] = useState(0);
  const [ans, setAns] = useState<number | null>(null);
  const ex = WARMUP[step];
  return (
    <div class="stack" style={{ textAlign: 'left' }}>
      <span class="big center-text">{CAT_INFO.banderes.emoji}</span>
      <h2 class="center-text">{CAT_INFO.banderes.name}</h2>
      <p style={{ margin: 0 }}>Sortiran {FLAG_ROUNDS} banderes. Algunes són de països de veritat i d'altres són inventades: girades, amb els colors en un altre ordre… Tens 8 segons per decidir si existeix. Després ve la paperera. A cada prova sumes tants punts com el lloc on quedes (1r = 1, 2n = 2…) i guanya qui en sumi menys.</p>
      {step < WARMUP.length ? (
        <div class="card stack tight tv-super-test">
          <span class="small muted">Escalfament {step + 1} de {WARMUP.length} (no compta)</span>
          <FlagImg id={ex.id} />
          <div class="row small-gap">
            {FLAG_OPTIONS.map((o, i) => {
              const right = (ex.real ? 0 : 1) === i;
              return <button type="button" class={'option grow' + (ans !== null ? (right ? ' right' : ans === i ? ' wrong' : '') : '')} disabled={ans !== null} onClick={() => setAns(i)}>{o}</button>;
            })}
          </div>
          {ans !== null && <>
            <span class="small">{(ex.real ? 0 : 1) === ans ? '✅ Correcte! ' : '❌ No! '}{ex.why}</span>
            <button type="button" class="btn small" onClick={() => { setStep(step + 1); setAns(null); }}>{step + 1 < WARMUP.length ? 'Següent exemple ›' : 'Entesos'}</button>
          </>}
        </div>
      ) : <p class="small muted center-text" style={{ margin: 0 }}>Ara va de veritat.</p>}
    </div>
  );
}
/** Paper bin: rules + unlimited practice before the one real attempt. */
/** Full-screen layer for the paper bin (real fullscreen where the browser allows it, e.g. Android; a fixed layer elsewhere). */
function FullScreen({ children }: { children: preact.ComponentChildren }) {
  useEffect(() => {
    const el = document.documentElement as any;
    try { const pr = el.requestFullscreen?.({ navigationUI: 'hide' }) ?? el.webkitRequestFullscreen?.(); pr?.catch?.(() => {}); } catch { /* not allowed: the fixed layer is enough */ }
    document.body.classList.add('tv-noscroll');
    return () => {
      document.body.classList.remove('tv-noscroll');
      const d = document as any;
      if (d.fullscreenElement) d.exitFullscreen?.().catch(() => {}); else if (d.webkitFullscreenElement) d.webkitExitFullscreen?.();
    };
  }, []);
  return <div class="tv-full"><div class="tv-full-in">{children}</div></div>;
}

function PaperIntro({ onPlay, busy }: { onPlay: () => void; busy: boolean }) {
  const [train, setTrain] = useState(false);
  const seed = useMemo(() => (Math.random() * 2 ** 31) | 0, []);
  useEffect(() => { musicPreload(); }, []);
  return (
    <div class="stack" style={{ textAlign: 'left' }}>
      <span class="big center-text">{GAME_INFO.paperera.emoji}</span>
      <h2 class="center-text">{GAME_INFO.paperera.name}</h2>
      <p style={{ margin: 0 }}>{GAME_INFO.paperera.how}</p>
      <div class="tv-warn">
        <b>⚠️ Entrena abans de jugar si no vols quedar en ridícul!</b>
        <span class="small">L'entrenament és il·limitat i no compta. La partida de veritat només es juga un cop: 10 tirs amb 2 intents cadascun, i si surts a mitges perds la prova.</span>
      </div>
      {/* musicPrime inside these taps: the game itself is all swipes, and an iPhone never lets a swipe start sound */}
      <button class="btn block" onClick={() => { musicPrime(); setTrain(true); }}>🏋️ Entrenar</button>
      <button class="btn primary block" disabled={busy} onClick={() => { musicPrime(); onPlay(); }}>{busy ? '…' : '🗑️ Jugar la partida'}</button>
      {train && (
        <FullScreen>
          <div class="row tv-full-top"><b class="grow">🏋️ Entrenament</b><button class="btn" onClick={() => setTrain(false)}>✕ Tancar</button></div>
          <Paperera params={{ seed }} train onSubmit={() => {}} result={null} busy={false} resumed={false} />
        </FullScreen>
      )}
    </div>
  );
}

// ───────────────────────── Play ─────────────────────────
function ResultCard({ kind, r, onNext, last, skipped, paper }: { kind: TvKind; r: TvAnswer; onNext: () => void; last: boolean; skipped?: boolean; paper?: boolean }) {
  if (paper) return (
    <div class={'card stack tv-result ' + (r.score >= 7 ? 'good' : r.score >= 4 ? 'meh' : 'bad')}>
      <div class="row small-gap">
        <span class="tv-score">{r.score}<small>/{PAPER_THROWS}</small></span>
        <div class="grow"><b>{r.score >= 9 ? 'Màquina! 🗑️' : r.score >= 7 ? 'Molt bé!' : r.score >= 4 ? 'No està malament' : 'Uf…'}</b><div class="small">{r.expected}</div></div>
      </div>
      <button class="btn primary block" onClick={onNext}>{last ? 'Veure resultats' : 'Següent ›'}</button>
    </div>
  );
  return (
    <div class={'card stack tv-result ' + (kind === 'coneixement' ? (r.correct ? 'good' : 'bad') : r.score >= 80 ? 'good' : r.score >= 40 ? 'meh' : 'bad')}>
      {kind === 'coneixement' ? (
        <div class="row small-gap">
          <span class="big">{r.correct ? '✅' : r.timeout ? '⏰' : skipped ? '🤷' : '❌'}</span>
          <div class="grow">
            <b>{r.correct ? 'Correcte!' : r.timeout ? 'Temps esgotat' : skipped ? 'No ho sabies' : 'Malament'}</b>
            <div class="small">{r.correct ? `En ${fmtMs(r.ms)}` : <>Era: <b>{r.expected}</b></>}</div>
          </div>
        </div>
      ) : (
        <div class="row small-gap">
          <span class="tv-score">{Math.round(r.score)}<small>/100</small></span>
          <div class="grow"><b>{r.score >= 95 ? 'Perfecte! 🎯' : r.score >= 80 ? 'Molt bé!' : r.score >= 50 ? 'No està malament' : r.score >= 20 ? 'Uf…' : 'Desastre 💀'}</b><div class="small">{r.expected}</div></div>
        </div>
      )}
      <button class="btn primary block" onClick={onNext}>{last ? 'Veure resultats' : 'Següent ›'}</button>
    </div>
  );
}

/** Progress dot of a played round: green right / red wrong (questions); green / amber / red by score (games). */
function dotClass(kind: TvKind, day: string, i: number, m: { answered: boolean; score: number | null } | undefined): string {
  if (!m?.answered) return '';
  const s = m.score ?? 0;
  if (kind === 'super' && superDef(day).senyTest === 'signe') { const p = i === 0 ? (s / 20) * 100 : s; return p >= 90 ? 'on' : p >= 60 ? 'meh' : 'ko'; }
  if (kind === 'super' && superDef(day).senyTest === 'milio') { const p = i === 0 ? (s / 15) * 100 : s; return p >= 66 ? 'on' : p >= 33 ? 'meh' : 'ko'; }
  if (kind === 'coneixement' || (kind === 'super' && i < FLAG_ROUNDS)) return s > 0 ? 'on' : 'ko';
  const pct = kind === 'super' ? (s / PAPER_THROWS) * 100 : s;
  return pct >= 70 ? 'on' : pct >= 40 ? 'meh' : 'ko';
}

function Play() {
  const st = useTvState();
  const [cur, setCur] = useState<TvItem | null>(null);
  const [res, setRes] = useState<{ answer: unknown; r: TvAnswer } | null>(null);
  const [busy, setBusy] = useState(false);
  // Leaving in the middle of a round (back, another screen, closing the app) loses it: we close it with no answer.
  // If this request never arrives (app killed), the server closes it as lost on the next tv_start anyway.
  const open = useRef<number | null>(null);
  // «Qui vol ser milionari?» is the exception: it keeps its own clock on the server and you can come back.
  open.current = cur && !res && !cur.lost && gameOf(cur.data) !== 'milio' ? cur.idx : null;
  const [moreMilio, setMoreMilio] = useState(false);
  const [train, setTrain] = useState(false); // practising «El signe perdut»
  const signeRes = useRef<SigneRes | null>(null);
  const noms = useRef(false); // once singing, stay there until the end (the day finishes before the last result is seen)
  useMidaMusic(gameOf(cur?.data) === 'mida');
  const mid = !!st && st.kind === 'super' && superDef(st.day).senyTest === 'milio' && st.mine.some((m) => m.idx === 0 && !m.answered);
  useEffect(() => { if (mid && !cur && !busy) start(); }, [mid]); // a millionaire game half-way: straight back to it
  useEffect(() => {
    const abandon = () => { if (open.current !== null) { const i = open.current; open.current = null; api.tvAnswer(i, null).catch(() => {}).then(() => loadState()); } };
    window.addEventListener('pagehide', abandon);
    return () => { window.removeEventListener('pagehide', abandon); abandon(); };
  }, []);
  const done = st?.mine.filter((m) => m.answered).length ?? 0;
  const idx = cur ? cur.idx : done;
  const start = async (at = idx) => {
    setBusy(true);
    try {
      const it = await api.tvStart(at);
      if (it.lost) { toast('Ronda perduda per sortir a mitges 💀', 'err'); await loadState(); }
      else { setCur(it); setRes(null); window.scrollTo(0, 0); }
    } catch (e) { toast(humanError(e), 'err'); await loadState(); }
    setBusy(false);
  };
  if (!st) return <div class="page"><Header title="Seny i Rauxa" back="formatgets" /><p class="muted">Carregant…</p></div>;
  const info = kindInfo(st.kind, st.day), mil = st.kind === 'super' && superDef(st.day).senyTest === 'milio', sig = st.kind === 'super' && superDef(st.day).senyTest === 'signe';
  if (train) return <SignePage mode="train" onExit={() => { setTrain(false); window.scrollTo(0, 0); }} />;
  if (sig && !cur && !st.finished && done >= 1) noms.current = true;
  if (noms.current) return <NomsPlay st={st} />;
  const started = st.mine.some((m) => m.idx === idx && !m.answered);
  const submit = async (answer: unknown) => {
    if (!cur || res || busy) return;
    setBusy(true);
    try { const r = await api.tvAnswer(cur.idx, answer); setRes({ answer, r }); } catch (e) { toast(humanError(e), 'err'); }
    await loadState();
    setBusy(false);
  };
  const next = () => {
    const last = cur!.idx + 1 >= st.rounds;
    const at = cur!.idx;
    setCur(null); setRes(null);
    if (mil && at > 0 && !last) return void start(at + 1); // the comparisons go one after the other
    if (last) { loadHistory(); go('formatgets/d/' + st.day); }
  };

  const nextGame = sig ? 'signe' : mil ? (idx === 0 ? 'milio' : 'mida') : st.kind === 'sensorial' ? GAMES[idx] : st.kind === 'super' && idx >= FLAG_ROUNDS ? 'paperera' : null; // Rauxa rounds always follow GAMES order
  const curQ = cur ? isQ(cur.data) : false;
  const midaQ = gameOf(cur?.data) === 'mida' ? MIDA_QS.find((q) => q.id === (cur!.data as any).params.id) : undefined;
  const noun = mil ? 'comparació' : st.kind === 'super' ? (idx >= FLAG_ROUNDS ? 'prova' : 'bandera') : st.kind === 'coneixement' ? 'pregunta' : 'prova';
  return (
    <div class="page">
      <Header title={`${info.emoji} ${info.name}`} back="formatgets" right={<HelpButton />} />
      <div class="tv-dots">{Array.from({ length: st.rounds }, (_, i) => <span class={i === idx && !(cur && res) ? 'cur' : dotClass(st.kind, st.day, i, st.mine.find((m) => m.idx === i))} />)}</div>

      {!cur && st.finished && (
        <Empty emoji="✅" text="Ja has jugat el repte d'avui.">
          <a class="btn primary" href={href('formatgets/d/' + st.day)}>Veure resultats</a>
        </Empty>
      )}

      {!cur && !st.finished && mil && (moreMilio ? (
        <MilioGame act={(a, arg) => api.tvMilio(a, arg)} extra={(p) => api.tvMilioExtra(p)} end={<button class="btn primary block" onClick={() => { setMoreMilio(false); window.scrollTo(0, 0); }}>Anar a La mida importa ›</button>} />
      ) : idx === 0 ? (
        <div class="card stack center-text tv-intro">
          <span class="small muted">{info.emoji} Prova 1 de 2</span><span class="big">🤑</span><h2>Qui vol ser milionari?</h2>
          <MilioRules />
          <button class="btn primary block" disabled={busy} onClick={() => { musicPrime(); start(); }}>{busy ? '…' : started ? 'Continuar la partida' : 'Comença'}</button>
          <p class="small muted" style={{ margin: 0 }}>Després ve La mida importa. A cada prova sumes tants punts com el lloc on quedes (mateix nivell, mateixos punts) i guanya qui en sumi menys.</p>
        </div>
      ) : idx === 1 && !started ? (
        <MidaIntro busy={busy} onPlay={() => start()}><button class="btn ghost block" onClick={() => setMoreMilio(true)}>🤑 Tornar al final del milionari</button></MidaIntro>
      ) : (
        <div class="card stack center-text tv-intro">
          <span class="big">📏</span><h2>Comparació {idx} de {MIDA_QS.length}</h2>
          {started && <p class="small tv-lost" style={{ margin: 0 }}>💀 Vas sortir a mitja comparació: compta com a perduda (0 punts).</p>}
          <button class="btn primary block" disabled={busy} onClick={() => { musicPrime(); start(); }}>{busy ? '…' : 'Continuar'}</button>
        </div>
      ))}
      {cur && gameOf(cur.data) === 'milio' && (
        <MilioGame act={(a, arg) => api.tvMilio(a, arg)} extra={(p) => api.tvMilioExtra(p)} end={<button class="btn primary block" onClick={async () => { await loadState(); next(); window.scrollTo(0, 0); }}>Següent prova: La mida importa ›</button>} />
      )}
      {cur && midaQ && (
        <>
          <div class="row small-gap"><b class="grow small">Comparació {cur.idx} de {MIDA_QS.length}</b><MusicButton /></div>
          <MidaRound key={cur.idx} q={midaQ} train={false} last={cur.idx + 1 >= st.rounds} busy={busy} saved={res ? res.r : null} onLock={submit} onDone={next} />
        </>
      )}

      {!cur && !st.finished && sig && (
        <div class="card stack center-text tv-intro">
          <span class="small muted">{info.emoji} Prova 1 de 2</span><span class="big">➗</span><h2>El signe perdut</h2>
          {started ? <p class="small tv-lost" style={{ margin: 0 }}>💀 Vas sortir a mitja partida: compta com a perduda.</p> : <>
            <p style={{ margin: 0 }}>20 operacions sense signe. <b>Dibuixa'l</b> amb el dit i passa a la següent. Guanya qui trigui menys, i cada error suma <b>{SIGNE_PENALTY / 1000} segons</b>.</p>
            <SignePad />
            <div class="tv-warn"><b>⚠️ La partida de veritat només es juga un cop</b><span class="small">L'entrenament és il·limitat i no compta. Si surts a mitges, la perds.</span></div>
            <button class="btn block" onClick={() => { setTrain(true); window.scrollTo(0, 0); }}>🏋️ Entrenar</button></>}
          <button class="btn primary block" disabled={busy} onClick={() => start()}>{busy ? '…' : started ? 'D\'acord, següent prova' : '➗ Jugar la partida'}</button>
          <p class="small muted" style={{ margin: 0 }}>Després venen Els noms al ritme. A cada prova sumes tants punts com el lloc on quedes i guanya qui en sumi menys.</p>
        </div>
      )}
      {cur && sig && !res && <SigneGame p={(cur.data as any).params} onEnd={(r) => { signeRes.current = r; submit({ ms: Math.round(r.ms), given: r.given }); }} />}
      {cur && sig && !res && signeRes.current && !busy && <button class="btn primary block" onClick={() => submit({ ms: Math.round(signeRes.current!.ms), given: signeRes.current!.given })}>Tornar a enviar el resultat</button>}
      {cur && sig && res && signeRes.current && (
        <>
          <div class="card stack center-text tv-intro">
            <span class="big">{res.r.score === 20 ? '🧠' : res.r.score > 16 ? '😎' : '🫠'}</span>
            <span class="tv-score">{fmtMs(res.r.ms)}</span>
            <span>{res.r.score === 20 ? 'Cap error' : `${fmtMs(signeRes.current.ms)} + ${((20 - res.r.score) * SIGNE_PENALTY) / 1000} s per ${20 - res.r.score} ${res.r.score === 19 ? 'error' : 'errors'}`}</span>
            <button class="btn primary block" onClick={() => { next(); window.scrollTo(0, 0); }}>Següent prova: Els noms al ritme ›</button>
          </div>
          <SigneList res={signeRes.current} />
        </>
      )}

      {!cur && !st.finished && !mil && !sig && (
        <div class="card stack center-text tv-intro">
          <span class="small muted">{st.kind === 'super' ? (idx < FLAG_ROUNDS ? `${KIND_INFO.super.emoji} Bandera ${idx + 1} de ${FLAG_ROUNDS}` : `${KIND_INFO.super.emoji} Prova final`) : `${st.kind === 'coneixement' ? 'Pregunta' : 'Prova'} ${idx + 1} de ${st.rounds}`}</span>
          {st.kind === 'super' && idx === 0 && !started ? <FlagsIntro /> : nextGame === 'paperera' && !started ? <PaperIntro onPlay={() => start()} busy={busy} /> : nextGame ? (
            <>
              <span class="big">{GAME_INFO[nextGame].emoji}</span>
              <h2>{GAME_INFO[nextGame].name}</h2>
              <p style={{ margin: 0 }}>{GAME_INFO[nextGame].how}</p>
              <p class="small muted" style={{ margin: 0 }}>{nextGame === 'paperera' ? `1 punt per cistella.` : `Nota sobre 100 (com més a prop, més nota). El total del dia és sobre ${st.rounds * 100}.`}</p>
            </>
          ) : (
            <>
              <span class="big">{st.kind === 'super' ? CAT_INFO.banderes.emoji : '⏱️'}</span>
              <p style={{ margin: 0 }}>{st.kind === 'super' ? 'Existeix o és inventada? 8 segons per bandera. A igualtat d\'encerts, queda per davant qui trigui menys.' : 'Quan toquis el botó sortirà la pregunta i començarà el compte enrere. Respon ràpid: si hi ha empat d\'encerts, guanya qui trigui menys.'}</p>
            </>
          )}
          {started && <p class="small tv-lost" style={{ margin: 0 }}>💀 Vas sortir a mitja {noun}: compta com a perduda (0 punts). Segueix amb la següent.</p>}
          {!(nextGame === 'paperera' && !started) && <button class="btn primary block" disabled={busy} onClick={() => start()}>{busy ? '…' : started ? 'D\'acord, següent' : 'Comença'}</button>}
        </div>
      )}

      {cur && !curQ && (cur.data as any).game === 'paperera' ? (
        <FullScreen>
          <div class="row tv-full-top"><b class="grow">{GAME_INFO.paperera.emoji} {GAME_INFO.paperera.name}</b>{res && <button class="btn" onClick={next}>✕</button>}</div>
          <Game key={cur.idx} game="paperera" params={(cur.data as any).params} resumed={cur.resumed} onSubmit={submit} busy={busy} result={res ? { answer: res.answer } : null} />
          {res && <ResultCard kind="sensorial" paper r={res.r} onNext={next} last={cur.idx + 1 >= st.rounds} skipped={res.answer === null} />}
        </FullScreen>
      ) : cur && !mil && !sig && (curQ ? (
        <Quiz key={cur.idx} item={cur.data as KnowItem} elapsedMs={cur.elapsed_ms} onSubmit={submit} busy={busy}
          result={res ? { answer: res.answer, correct: res.r.correct, expected: res.r.expected } : null} />
      ) : (
        <Game key={cur.idx} game={(cur.data as any).game} params={(cur.data as any).params} resumed={cur.resumed}
          onSubmit={submit} busy={busy} result={res ? { answer: res.answer } : null} />
      ))}
      {cur && res && !mil && !sig && (curQ || (cur.data as any).game !== 'paperera') && <ResultCard kind={curQ ? 'coneixement' : 'sensorial'} paper={(cur.data as any)?.game === 'paperera'} r={res.r} onNext={next} last={cur.idx + 1 >= st.rounds} skipped={res.answer === null} />}
    </div>
  );
}

/** «Els noms al ritme» inside the day's challenge: rounds 1–3, one after the other without leaving the page (the microphone stays open). */
function NomsPlay({ st }: { st: TvState }) {
  const next = () => st.mine.filter((m) => m.answered).length;
  const [idx, setIdx] = useState(next);
  const [lost, setLost] = useState(() => st.mine.some((m) => m.idx === idx && !m.answered));
  const [busy, setBusy] = useState(false);
  // open = the level under way; leaving loses it, or sends the mark the app had already given
  const open = useRef<{ idx: number; p: any; draft: NomsA | null } | null>(null);
  useEffect(() => {
    const abandon = () => { const o = open.current; if (o) { open.current = null; api.tvAnswer(o.idx, o.draft).catch(() => {}).then(() => loadState()); } };
    window.addEventListener('pagehide', abandon);
    return () => { window.removeEventListener('pagehide', abandon); abandon(); };
  }, []);
  const end = () => { loadHistory(); go('formatgets/d/' + st.day); window.scrollTo(0, 0); };
  const skip = async () => {
    setBusy(true);
    try { await api.tvStart(idx); await loadState(); if (idx + 1 >= st.rounds) return end(); setLost(false); setIdx(idx + 1); } catch (e) { toast(humanError(e), 'err'); await loadState(); }
    setBusy(false);
  };
  const off: Official = {
    from: idx - 1,
    start: async (level) => {
      const i = level + 1;
      if (open.current?.idx === i) return open.current.p;
      const it = await api.tvStart(i);
      if (it.lost) { toast('Nivell perdut per sortir a mitges 💀', 'err'); await loadState(); if (i + 1 >= st.rounds) end(); else setIdx(i + 1); return null; }
      open.current = { idx: i, p: (it.data as any).params, draft: null };
      return open.current.p;
    },
    draft: (a) => { if (open.current) open.current.draft = a; },
    submit: async (level, a) => { const r = await api.tvAnswer(level + 1, a); open.current = null; loadState(); return r.score; },
    end,
  };
  if (lost) return (
    <div class="page">
      <Header title={GAME_INFO.noms.name} back="formatgets" />
      <div class="card stack center-text tv-intro">
        <span class="big">🎤</span><h2>Nivell {idx} de 3</h2>
        <p class="small tv-lost" style={{ margin: 0 }}>💀 Vas sortir a mig nivell: compta com a perdut (0 punts).</p>
        <button class="btn primary block" disabled={busy} onClick={skip}>{busy ? '…' : idx + 1 >= st.rounds ? 'D\'acord, veure la classificació' : 'D\'acord, següent nivell'}</button>
      </div>
    </div>
  );
  return <VoicePage key={idx} off={off} />;
}
/** Trial of the official rounds (demo / test version): as many times as you like, nothing is saved. */
const TRIAL: Official = { from: 0, free: true, start: async (level) => ({ level, seed: NOMS_SEEDS[level] }), draft: () => {}, submit: async (level, a) => nomsScore(level, a), end: () => {} };

const Cadena = () => <CadenaPage st={useTvState()} />;

// ───────────────────────── Day ─────────────────────────
function Day({ day }: { day: string }) {
  const { meId } = useStore();
  const st = useTvState();
  const days = useHistory();
  const [items, setItems] = useState<TvReveal[] | null>(null);
  const [plays, setPlays] = useState<TvPlay[] | null>(null);
  const cadena = useCadena(st);
  const [more, setMore] = useState(false); // trying the millionaire questions left (today only, no points)
  useEffect(() => {
    api.tvItems(day).then(setItems).catch(() => setItems([]));
    api.tvResults(day).then(setPlays).catch(() => setPlays([]));
  }, [day, st?.finished]);
  const isToday = st?.day === day;
  const season = useMemo(() => (days ? seasons(days) : null), [days]);

  if (!items || !plays) return <div class="page"><Header title={fmtDate(day)} back="formatgets" /><p class="muted">Carregant…</p></div>;
  if (items.length === 0) return (
    <div class="page"><Header title={fmtDate(day)} back="formatgets" />
      {isToday ? <Empty emoji="🙈" text="Juga primer el repte d'avui per veure què han fet els altres."><a class="btn primary" href={href('formatgets/jugar')}>Jugar</a></Empty>
        : <Empty emoji="🤷" text="Aquest dia no hi va haver repte." />}
    </div>
  );
  const kind = kindOf(items);
  const board = rankBoard(kind, boardFromPlays(items, plays), day);
  const w = isToday ? winners(kind, board, day) : season?.dayWinners[day] ?? winners(kind, board, day);
  const ids = board.map((r) => r.member_id), mil = kind === 'super' && superDef(day).senyTest === 'milio', sig = kind === 'super' && superDef(day).senyTest === 'signe';
  let milQs: MQ[] | null = null;
  try { milQs = JSON.parse(items.find((i) => gameOf(i.data) === 'milio')?.expected ?? 'null'); } catch { /* no questions */ }
  const playOf = (m: string, i: number) => plays.find((p) => p.member_id === m && p.idx === i);
  const milLeft = mil && isToday && meId ? extraLeft(playOf(meId, 0)?.answer as MPlay | null) : 0;
  if (more) return (
    <div class="page">
      <Header title="Qui vol ser milionari?" back="formatgets" />
      <Extra step={(p) => api.tvMilioExtra(p)} onExit={() => { setMore(false); window.scrollTo(0, 0); api.tvResults(day).then(setPlays).catch(() => {}); }} />
    </div>
  );

  return (
    <div class="page">
      <Header title={fmtDate(day)} back="formatgets" />
      <div class="card row small-gap">
        <span class="emoji">{kindInfo(kind, day).emoji}</span>
        <div class="grow"><b>{kindInfo(kind, day).name}</b><div class="small muted">{isToday ? 'Avui · provisional fins a mitjanit' : 'Dia tancat'}</div></div>
        <Cheese n={1} kind={kind} size={34} />
      </div>

      {milLeft > 0 && <button class="btn primary block" onClick={() => { setMore(true); window.scrollTo(0, 0); }}>🤓 Provar {milLeft === 1 ? 'la que et queda' : `les ${milLeft} que et queden`} del milionari (no compta)</button>}
      {mil && cadena && <CadenaCard />}

      <section class="stack">
        <h3 class="section-title">Classificació</h3>
        {board.length === 0 ? <p class="muted small">Ningú va jugar 🦗</p> : kind === 'super' ? (
          <div class="card stack tight"><SuperTable day={day} board={board} meId={meId} win={w} rounds={items.length} link note={(sig ? 'Punts: 1 per posició a cada prova (signe: temps, amb 2 s per error; noms: punts dels tres nivells). Guanya qui en té menys; si empaten al primer lloc, tots s\'enduen el comodí. La resta es desempata amb els noms.' : mil ? 'Punts: 1 per posició a cada prova (mateix nivell al milionari, mateixos punts). Guanya qui en té menys; si empaten al primer lloc, tots s\'enduen el comodí. La resta es desempata amb La mida importa.' : 'Punts: 1 per posició a cada prova (banderes: encerts, després temps; paperera: cistelles, després menys intents). Guanya qui en té menys.') + (isToday ? ' 🧀 de moment.' : '')} /></div>
        ) : (
          <div class="card stack tight">
            {board.map((r, i) => (
              <a class={'row small-gap' + (r.member_id === meId ? ' tv-me' : '')} href={href('formatgets/p/' + r.member_id)}>
                <Pos i={i} /><Avatar m={memberById(r.member_id)} size={32} />
                <span class="grow">{memberById(r.member_id)?.nickname ?? '?'}{w.includes(r.member_id) && <> 🧀{isToday && <span class="muted small"> (de moment)</span>}</>}</span>
                <span class="small">{r.answered < items.length && <span class="muted">({r.answered}/{items.length}) </span>}{fmtScore(kind, r, items.length)}</span>
              </a>
            ))}
          </div>
        )}
      </section>

      <section class="stack">
        <h3 class="section-title">{kind === 'coneixement' ? 'Preguntes' : mil || sig ? 'Què ha fet cadascú' : kind === 'super' ? 'Banderes i paperera' : 'Proves'}</h3>
        {items.map((it) => {
          const d = it.data as any, q = isQ(d), k: TvKind = q ? 'coneixement' : 'sensorial';
          if (d.game === 'milio') return <MilioResults plays={plays.filter((p) => p.idx === it.idx)} qs={milQs} />;
          return (
            <div class="card stack tight">
              {q ? (
                <>
                  <span class="tag" style={{ alignSelf: 'flex-start' }}>{CAT_INFO[d.cat as keyof typeof CAT_INFO].emoji} {CAT_INFO[d.cat as keyof typeof CAT_INFO].name}</span>
                  <b>{d.q}</b>
                  {d.flag && <Flag iso={d.flag} small />}{d.img && <FlagImg id={d.img} small />}
                  <span class="small">Resposta: <b class="tv-ok">{it.expected}</b></span>
                </>
              ) : <b class="small">{GAME_INFO[d.game as TvGame].emoji} {GAME_INFO[d.game as TvGame].name}{roundLabel(d.game, d.params)}</b>}
              <div class="stack tight tv-answers">
                {(d.game === 'signe' ? [...ids].sort((a, b) => (playOf(a, it.idx)?.ms ?? 1e9) - (playOf(b, it.idx)?.ms ?? 1e9)) : roundOrder(ids, (m) => playOf(m, it.idx), k)).map((m) => {
                  const p = playOf(m, it.idx);
                  const ans = !p?.answered ? '—' : q
                    ? (d.input === 'choice' ? (p.answer === null ? '⏰' : d.options[Number(p.answer)] ?? '?') : String(p.answer ?? '⏰'))
                    : d.game === 'signe' ? (p.answer === null ? '💀' : fmtMs(p.ms ?? 0)) : d.game === 'paperera' ? `${p.score ?? 0}/${PAPER_THROWS}` : `${Math.round(p.score ?? 0)}/100`;
                  return (
                    <div class="row small-gap">
                      <Avatar m={memberById(m)} size={22} />
                      <span class="grow small">{q ? <>{p?.correct ? '✅' : '❌'} {ans}</> : <>{memberById(m)?.nickname}{p?.answered && exactLabel(d.game, d.params, p.answer) && <span class="muted"> · {exactLabel(d.game, d.params, p.answer)}</span>}</>}</span>
                      <span class="small muted">{q ? (p?.ms != null ? fmtMs(p.ms) : '') : <b class="tv-pts">{ans}</b>}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </section>
    </div>
  );
}

function roundLabel(game: TvGame, p: any): string {
  if (game === 'ovelles') return ` · ${p.n} ${OV_NOUN[ovTheme(p)].many}` + (p.others ? ` (també hi havia ${Object.entries(p.others).map(([t, v]) => `${v} ${OV_NOUN[t as keyof typeof OV_NOUN].many}`).join(' i ')})` : '');
  if (game === 'mida') { const q = MIDA_QS.find((x) => x.id === p.id); return q ? ` · ${q.target.name} vs ${q.ref.name}: ${fmtSize(p.cm)}` : ''; }
  if (game === 'noms') return ` · ${NOMS_LEVELS[p.level].emoji} ${NOMS_LEVELS[p.level].name}`;
  if (game === 'tempo') return ` · ${p.bpm} bpm`;
  if (game === 'paperera') return ' · 10 tirs amb vent, 2 intents per tir';
  if (game === 'angle') return ` · ${p.target}°`;
  if (game === 'split') return ` · ${p.label} des de ${p.from === 'left' ? 'l\'esquerra' : 'la dreta'}${p.label.endsWith('%') ? '' : ` (= ${(Math.round((p.from === 'left' ? p.target : 1 - p.target) * 1000) / 10).toString().replace('.', ',')}%)`}`;
  if (game === 'track') return ` · error on cau la pilota (camp de 800)${p.x0 + p.vx * p.T > 800 ? ' · rebota a la paret' : ''}`;
  if (game === 'esquiva') return ' · qui aguanta més';
  return '';
}

// ───────────────────────── All past days (paged) ─────────────────────────
const PAGE = 20;
function DayRowCard({ d, w }: { d: TvDay; w: string[] }) {
  return (
    <a class="card row small-gap" href={href('formatgets/d/' + d.day)}>
      <span class="emoji">{kindInfo(d.kind, d.day).emoji}</span>
      <div class="grow stack tight" style={{ gap: 0 }}>
        <strong class="small">{kindInfo(d.kind, d.day).name}</strong>
        <span class="muted small">{fmtDate(d.day)} · {d.board.length} {d.board.length === 1 ? 'jugador' : 'jugadors'}</span>
      </div>
      {w.length === 0 ? <span class="muted small">Ningú 🦗</span> : <span class="row small-gap">{w.map((id) => <Avatar m={memberById(id)} size={30} />)}<span>🧀</span></span>}
    </a>
  );
}

function AllDays({ page }: { page: number }) {
  const days = useHistory();
  const season = useMemo(() => (days ? seasons(days) : null), [days]);
  const pages = days ? Math.max(1, Math.ceil(days.length / PAGE)) : 1;
  const p = Math.min(page, pages);
  return (
    <div class="page">
      <Header title="Dies anteriors" back="formatgets" right={<HelpButton />} />
      {!days ? <p class="muted">Carregant…</p> : days.length === 0 ? <Empty emoji="🦗" text="Encara no hi ha cap dia tancat." /> : (
        <>
          <p class="muted small" style={{ margin: 0 }}>{days.length} dies · pàgina {p} de {pages}</p>
          {days.slice((p - 1) * PAGE, p * PAGE).map((d) => <DayRowCard d={d} w={season?.dayWinners[d.day] ?? []} />)}
          {pages > 1 && (
            <div class="row tv-pager">
              {p > 1 ? <a class="btn ghost" href={href('formatgets/dies/' + (p - 1))}>‹ Més nous</a> : <span />}
              <span class="small muted">{p} / {pages}</span>
              {p < pages ? <a class="btn ghost" href={href('formatgets/dies/' + (p + 1))}>Més antics ›</a> : <span />}
            </div>
          )}
        </>
      )}
    </div>
  );
}

// ───────────────────────── Person ─────────────────────────
function Person({ id }: { id: string }) {
  const days = useHistory();
  const m = memberById(id);
  const season = useMemo(() => (days ? seasons(days) : null), [days]);
  if (!m) return <div class="page"><Header title="Seny i Rauxa" back="formatgets" /><p class="muted">Aquest membre no existeix.</p></div>;
  const mine = (days ?? []).map((d) => {
    const b = rankBoard(d.kind, d.board, d.day);
    const i = b.findIndex((r) => r.member_id === id);
    return i < 0 ? null : { d, row: b[i], pos: i, of: b.length, won: season?.dayWinners[d.day]?.includes(id) ?? false };
  }).filter(Boolean) as { d: TvDay; row: BoardRow; pos: number; of: number; won: boolean }[];
  const c = season?.cheeses[id] ?? { coneixement: 0, sensorial: 0 };
  const know = mine.filter((x) => x.d.kind === 'coneixement');
  const sens = mine.filter((x) => x.d.kind === 'sensorial');
  const pct = know.length ? Math.round((100 * know.reduce((a, x) => a + x.row.score, 0)) / know.reduce((a, x) => a + dayRounds('coneixement', x.d.day), 0)) : null;
  const avg = sens.length ? Math.round(sens.reduce((a, x) => a + x.row.score, 0) / sens.length / SENS_ROUNDS) : null;
  const titles = season?.champions.filter((ch) => ch.members.includes(id)).length ?? 0;
  return (
    <div class="page">
      <Header title={m.nickname} back="formatgets" />
      <div class="card row gap">
        <Avatar m={m} size={72} />
        <div class="grow row tv-mine">
          <div class="stack tight center-text"><Cheese n={c.coneixement} kind="coneixement" size={60} /><span class="small">{c.coneixement}/{CHEESE}</span></div>
          <div class="stack tight center-text"><Cheese n={c.sensorial} kind="sensorial" size={60} /><span class="small">{c.sensorial}/{CHEESE}</span></div>
        </div>
      </div>
      <div class="card stats tv-stats">
        <div><b>{mine.length}</b><span>dies jugats</span></div>
        <div><b>{season?.wins[id] ?? 0}</b><span>dies guanyats</span></div>
        <div><b>{titles}</b><span>temporades 🏆</span></div>
        <div><b>{pct === null ? '—' : pct + '%'}</b><span>{KIND_INFO.coneixement.emoji} encerts</span></div>
        <div><b>{avg === null ? '—' : avg + '/100'}</b><span>{KIND_INFO.sensorial.emoji} nota/prova</span></div>
      </div>
      <h3 class="section-title">Historial</h3>
      {!days ? <p class="muted">Carregant…</p> : mine.length === 0 ? <Empty emoji="🧀" text="Encara no ha jugat cap dia tancat." /> : mine.slice(0, 60).map((x) => (
        <a class="card row small-gap" href={href('formatgets/d/' + x.d.day)}>
          <span class="emoji">{kindInfo(x.d.kind, x.d.day).emoji}</span>
          <div class="grow stack tight" style={{ gap: 0 }}>
            <span class="small"><b>{x.pos + 1}è de {x.of}</b>{x.won && ' 🧀'}</span>
            <span class="muted small">{fmtDate(x.d.day)}</span>
          </div>
          <span class="small">{fmtScore(x.d.kind, x.row, dayRounds(x.d.kind, x.d.day), x.d.day)}</span>
        </a>
      ))}
    </div>
  );
}

// ───────────────────────── Practice ─────────────────────────
// Attempts per day in total (this device), counted when an attempt starts = your position in the last Rauxa
// (`trainLimit`: 1st → 1, 2nd → 2…; didn't play → 3). Not announced: once used up the player gets mocked.
// Demo (npm run dev): unlimited.
const ord = (n: number) => n + (n === 1 ? 'r' : n === 2 ? 'n' : n === 3 ? 'r' : n === 4 ? 't' : 'è');
const TRAIN_KEY = 'somjoves-entrena';
const FREE_TRAIN: Record<string, TvGame[]> = { '2026-12-18': ['tempo'] };
const madridDay = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Madrid' });
function trainUsed(): number {
  try { const v = JSON.parse(localStorage.getItem(TRAIN_KEY) || 'null'); return v?.day === madridDay() ? Number(v.n) || 0 : 0; } catch { return 0; }
}
function trainCount() {
  try { localStorage.setItem(TRAIN_KEY, JSON.stringify({ day: madridDay(), n: trainUsed() + 1 })); } catch { /* ignore */ }
}

/** Champion of one Rauxa game (best average, min. 3 rounds); if nobody has played it, a random member (stable for the day). */
function useChampion(game: TvGame): string | null {
  const { data, meId } = useStore();
  const [id, setId] = useState<string | null>(null);
  useEffect(() => {
    const members = data.members.filter((m) => m.active);
    if (!members.length) return;
    Promise.all([api.tvStats(), api.tvHistory(2000)]).then(([rows, days]) => {
      const a = awards(buildStats(members.map((m) => m.id), rows, days)).find((x) => x.id === 'sensorial:' + game);
      if (a?.winner) return setId(a.winner);
      const pool = members.filter((m) => m.id !== meId).length ? members.filter((m) => m.id !== meId) : members;
      const seed = [...(madridDay() + game)].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
      setId(pool[seed % pool.length].id);
    }).catch(() => setId(members[0].id));
  }, [game, data.members.length]);
  return id;
}

function Tryhard({ game, lim }: { game: TvGame; lim: { max: number; pos: number | null } }) {
  const champ = memberById(useChampion(game));
  const why = lim.pos ? ` Com que vas quedar ${ord(lim.pos)} a l'últim Rauxa, tens ${lim.max} ${lim.max === 1 ? 'entrenament' : 'entrenaments'} al dia.` : '';
  return (
    <Empty emoji="🤓" text={`Ei, putu tryhard. Ja has entrenat prou per avui: no et tornaràs bo a última hora.${why} Ves a fer una birra amb el campió de la secció${champ ? ` (${champ.nickname})` : ''} i torna demà.`}>
      {champ && (
        <div class="stack tight center-text tv-champ">
          <Avatar m={champ} size={88} ring />
          <span class="small muted">{GAME_INFO[game].emoji} Campió de {GAME_INFO[game].name}</span>
        </div>
      )}
      <a class="btn primary" href={href('formatgets')}>D'acord, em rendeixo</a>
    </Empty>
  );
}

function Train({ game }: { game?: string }) {
  const g = GAMES.includes(game as TvGame) ? (game as TvGame) : null;
  const days = useHistory();
  const { meId } = useStore();
  // FREE_TRAIN: one-off days when a game can be practised without limit (and without spending attempts).
  const free = api.demo || (!!g && FREE_TRAIN[madridDay()]?.includes(g));
  const lim = free ? { max: Infinity, pos: null } : days ? trainLimit(days, meId, madridDay()) : null;
  const [n, setN] = useState(0);
  const [blocked, setBlocked] = useState(false);
  const params = useMemo<SensParams | null>(() => {
    if (!g || !lim || trainUsed() >= lim.max) return null;
    if (!free) trainCount();
    return genSensorial(g, Math.random);
  }, [g, n, lim?.max]);
  const [res, setRes] = useState<{ answer: unknown; score: number; expected: string } | null>(null);
  if (g && !lim) return <div class="page"><Header title={`${GAME_INFO[g].emoji} ${GAME_INFO[g].name}`} back="formatgets" /><p class="muted">Carregant…</p></div>;
  if (g && lim && (blocked || !params)) return (
    <div class="page">
      <Header title={`${GAME_INFO[g].emoji} ${GAME_INFO[g].name}`} back="formatgets" />
      <Tryhard game={g} lim={lim} />
    </div>
  );
  if (!g || !params) return (
    <div class="page">
      <Header title="Entrena" back="formatgets" />
      <div class="tv-train">{GAMES.map((x) => <a class="card center-text" href={href('formatgets/entrena/' + x)}><span class="emoji">{GAME_INFO[x].emoji}</span><span class="small">{GAME_INFO[x].name}</span></a>)}</div>
    </div>
  );
  return (
    <div class="page">
      <Header title={`${GAME_INFO[g].emoji} ${GAME_INFO[g].name}`} back="formatgets" />
      <p class="muted small" style={{ margin: 0 }}>{GAME_INFO[g].how} Nota sobre 100. <b>Entrenament: no compta.</b></p>
      <Game key={n} game={g} params={params} resumed={false} busy={false} result={res}
        onSubmit={(a) => { const r = scoreSensorial(g, params, a); setRes({ answer: a, score: r.score, expected: r.expected }); }} />
      {res && (
        <div class={'card stack tv-result ' + (res.score >= 80 ? 'good' : res.score >= 40 ? 'meh' : 'bad')}>
          <div class="row small-gap"><span class="tv-score">{res.score}<small>/100</small></span><div class="grow small">{res.expected}</div></div>
          <button class="btn primary block" onClick={() => { setRes(null); if (trainUsed() >= (lim?.max ?? 0)) setBlocked(true); else setN(n + 1); }}>Una altra</button>
        </div>
      )}
    </div>
  );
}

function Page({ path }: { path: string[] }) {
  const [p, id] = path;
  if (p === 'jugar') return <Play />;
  if (p === 'd' && id) return <Day day={id} key={id} />;
  if (p === 'p' && id) return <Person id={id} key={id} />;
  if (p === 'entrena') return <Train game={id} key={id ?? ''} />;
  if (p === 'stats') return <Stats />;
  if (p === 'super' && api.demo) return <SuperLab flags={id === 'banderes'} key={id ?? ''} />; // demo only, like the three below
  if (p === 'milio' && api.demo) return <MilioPage test={id === 'test'} key={id ?? ''} />;
  if (p === 'mida' && api.demo) return <MidaPage test={id === 'test'} key={id ?? ''} />;
  if (p === 'geo' && api.demo) return <GeoLab />;
  if (p === 'signe' && (api.demo || id === 'entrena')) return <SignePage mode={id === 'test' ? 'test' : id === 'entrena' ? 'train' : 'official'} key={id ?? ''} />;
  if (p === 'aposta' && api.demo) return <ApostaPage />;
  if (p === 'cadena') return <Cadena />;
  if (p === 'so') return <SoundTest />;
  if (p === 'noms' && api.demo) return <VoicePage off={TRIAL} key="noms" />; // trial of the official rounds
  if (p === 'veu') return <VoicePage key="veu" />; // training of «Els noms al ritme» with other words
  if (p === 'dies') return <AllDays page={Math.max(1, Number(id) || 1)} key={id ?? '1'} />;
  return <Main />;
}

export const formatgets: ModuleDef = {
  id: 'formatgets',
  title: 'Seny i Rauxa',
  emoji: '🧀',
  description: 'Un dia seny 🧠, l\'altre rauxa 🔥. Qui completarà els dos formatges?',
  Page,
  useBadge: () => {
    const st = useTvState();
    return st && !st.finished ? (st.mine.length ? 'A mitges' : 'Per jugar') : null;
  },
};
