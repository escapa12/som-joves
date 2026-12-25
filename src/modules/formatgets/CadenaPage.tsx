// «La mida importa: la cadena» (#/formatgets/cadena): see cadena.ts. Open to whoever has finished the SuperNadal.
import { useEffect, useState } from 'preact/hooks';
import { Header } from '../../ui/components';
import { api, useStore } from '../../core/store';
import { href } from '../../core/router';
import type { TvState } from '../../core/types';
import { CHAIN_N, NADAL, chain, chainQs, playedNadal, type ChainThing } from './cadena';
import { superDef } from './logic';
import { MusicButton, Round, faceOf } from './MidaPage';
import { fmtSize, type MidaQ } from './mida';
import { ART } from './MidaArt';
import { musicPlay, musicPreload, musicPrime, musicStop } from './paperMusic';

const get = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
const set = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* private mode */ } };
const flat = (art: string) => { const a = ART[art]; return a.m[1] === a.m[3] && a.w > a.h * 1.5; };

/** Has this player finished the SuperNadal? null = still checking. Asked again for each member; remembered on the device once it's true. */
export function useCadena(st: TvState | null): boolean | null {
  const { meId } = useStore();
  const [r, setR] = useState<{ who: string; ok: boolean } | null>(null);
  const known = api.demo || (!!meId && !!get('somjoves-cadena-' + meId));
  useEffect(() => {
    if (known || !st || !meId) return;
    let live = true;
    const yes = (ok: boolean) => { if (!live) return; if (ok) set('somjoves-cadena-' + meId, '1'); setR({ who: meId, ok }); };
    if (st.day <= NADAL) yes(playedNadal(st, null, meId, superDef(NADAL).rounds));
    else api.tvResults(NADAL).then((ps) => yes(playedNadal(st, ps, meId, superDef(NADAL).rounds))).catch(() => {});
    return () => { live = false; };
  }, [st?.day, st?.finished, meId, known]);
  return known ? true : r && r.who === meId ? r.ok : null;
}

export function CadenaCard() {
  return (
    <a class="card row small-gap cad-card" href={href('formatgets/cadena')}>
      <span class="emoji">🔗</span>
      <div class="grow"><b>La mida importa: la cadena</b><div class="small muted">{CHAIN_N} mides a l'atzar, sense temps i sense classificació. Cada partida és diferent.</div></div><span class="muted">›</span>
    </a>
  );
}

function Thumb({ t }: { t: ChainThing }) {
  const a = ART[t.art];
  return <svg class="cad-thumb" viewBox={`-4 -4 ${a.w + 8} ${a.h + 8}`} aria-hidden="true">{a.draw(t.who, faceOf(t.who))}</svg>;
}

export function CadenaPage({ st }: { st: TvState | null }) {
  const open = useCadena(st), { meId } = useStore();
  const [game, setGame] = useState<{ things: ChainThing[]; qs: MidaQ[]; n: number } | null>(null);
  const [res, setRes] = useState<{ score: number; guess: number }[]>([]);
  const [best, setBest] = useState(() => Number(get('somjoves-cadena-record-' + meId) ?? 0));
  const [record, setRecord] = useState(false);
  const i = res.length, playing = !!game && i < CHAIN_N, total = res.reduce((a, r) => a + r.score, 0);
  useEffect(() => { musicPreload('mida'); return () => musicStop(); }, []);
  useEffect(() => { musicPlay(playing ? 'mida' : null); }, [playing]);
  const start = () => {
    musicPrime();
    const things = chain(Math.random, (get('somjoves-cadena-ultima') ?? '').split(','));
    set('somjoves-cadena-ultima', things.map((t) => t.id).join());
    setGame({ things, qs: chainQs(things, flat), n: (game?.n ?? 0) + 1 }); setRes([]); setRecord(false); window.scrollTo(0, 0);
  };
  const done = (score: number, guess: number) => {
    const all = [...res, { score, guess }], sum = all.reduce((a, r) => a + r.score, 0);
    setRes(all); window.scrollTo(0, 0);
    if (all.length === CHAIN_N && sum > best) { setBest(sum); setRecord(true); set('somjoves-cadena-record-' + meId, String(sum)); }
  };
  return (
    <div class="page">
      <Header title="🔗 La cadena" back="formatgets" />
      {!open ? (
        <div class="card stack center-text tv-intro">
          <span class="big">{open === null ? '⏳' : '🔒'}</span>
          {open === null ? <p class="muted">Carregant…</p> : <><h2>Encara no</h2><p style={{ margin: 0 }}>{st && st.day <= NADAL ? 'La cadena s\'obre quan acabes el SuperNadal.' : 'La cadena és només per a qui va acabar el SuperNadal.'}</p>
            {st?.day === NADAL && <a class="btn primary block" href={href('formatgets/jugar')}>🎄 Jugar el SuperNadal</a>}</>}
        </div>
      ) : !game ? (
        <div class="card stack center-text tv-intro">
          <span class="big">🔗</span><h2>La mida importa: la cadena</h2>
          <p style={{ margin: 0 }}>{CHAIN_N} comparacions encadenades: l'objecte <b class="mida-tgt">groc</b> que acabes d'ajustar passa a ser el <b class="mida-ref">blau</b> de la següent.</p>
          <p style={{ margin: 0 }}>Sense rellotge, sense classificació i amb la nota més generosa. Els objectes surten a l'atzar: cada partida és diferent.</p>
          {best > 0 && <span class="small muted">El teu rècord: <b>{best}</b> de {CHAIN_N * 100}</span>}
          <button class="btn primary block" onClick={start}>🔗 Som-hi!</button>
        </div>
      ) : playing ? (
        <>
          <div class="row small-gap">
            <div class="tv-dots grow">{game.qs.map((_, j) => <span class={j < i ? (res[j].score >= 70 ? 'on' : res[j].score >= 40 ? 'meh' : 'ko') : j === i ? 'cur' : ''} />)}</div>
            <MusicButton />
          </div>
          <Round key={game.n + '-' + i} q={game.qs[i]} train refSize last={i === CHAIN_N - 1} onDone={done} />
        </>
      ) : (
        <>
          <div class="card stack center-text tv-intro">
            <span class="tv-score">{total}<small>/{CHAIN_N * 100}</small></span>
            <b>{total >= 900 ? 'Ull de falcó 🦅' : total >= 750 ? 'Molt bon ull! 👏' : total >= 550 ? 'Prou bé! 👍' : 'La pròxima surt millor 💛'}</b>
            <span class="small muted">{record ? '🎉 Nou rècord personal!' : `El teu rècord: ${best}`}</span>
            <button class="btn primary block" onClick={start}>🔗 Una altra</button>
          </div>
          <div class="card stack tight">
            {game.things.map((t, j) => (
              <div class="row small-gap small cad-row"><Thumb t={t} /><span class="grow"><b>{t.name}</b><br /><span class="muted">{j ? `tu ${fmtSize(res[j - 1].guess)} · real ${fmtSize(t.cm)}` : `${fmtSize(t.cm)}, el primer`}</span></span>{j > 0 && <b class={res[j - 1].score >= 70 ? 'mida-good' : ''}>{res[j - 1].score}</b>}</div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
