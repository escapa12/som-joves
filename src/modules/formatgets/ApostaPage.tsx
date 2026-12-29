// «Què t'hi jugues?» (prototype, only in the demo: #/formatgets/aposta). Topic → bet → question. Rules and questions in aposta.ts.
import { useEffect, useRef, useState } from 'preact/hooks';
import { Header } from '../../ui/components';
import { BET_MS, delta, GIVE_UP, MAX_PCT, MIN_PCT, N_BET, ORDER, stakeOf, START, STEP_PCT, TOPIC, trainGame, type BetQ, type End } from './aposta';

const eur = (v: number) => v.toLocaleString('ca-ES', { useGrouping: 'always' as any }) + ' €';
const diff = (v: number) => (v < 0 ? '−' : '+') + eur(Math.abs(v));
const LABEL: Record<End, string> = { ok: 'Encertada!', ko: 'Fallada', rendit: 'T\'has rendit', temps: 'S\'ha acabat el temps' };
const MARK: Record<End, string> = { ok: '✅', ko: '❌', rendit: '🏳️', temps: '⏰' };

interface Turn { pct: number; stake: number; end: End; d: number; money: number }

function Clock({ end, onEnd }: { end: number; onEnd: () => void }) {
  const [now, setNow] = useState(Date.now());
  const left = Math.max(0, end - now), sec = Math.ceil(left / 1000);
  useEffect(() => { const id = setInterval(() => setNow(Date.now()), 100); return () => clearInterval(id); }, []);
  useEffect(() => { if (!left) onEnd(); }, [!left]);
  return <div class={'mil-clock' + (sec <= 5 ? ' low' : '')}><div><i style={{ width: (left / BET_MS) * 100 + '%' }} /></div><b>{sec} s</b></div>;
}

function Game({ qs, onEnd }: { qs: BetQ[]; onEnd: (t: Turn[]) => void }) {
  const [turns, setTurns] = useState<Turn[]>([]);
  const [i, setI] = useState(0);
  const [pct, setPct] = useState(50);
  const [until, setUntil] = useState<number | null>(null); // the question is on screen since the bet
  const [pick, setPick] = useState<number | null>(null);
  const done = useRef(-1); // last question closed: a tap and the bell can't both count
  const res = turns[i], money = i ? turns[i - 1].money : START, stake = stakeOf(money, pct), q = qs[i], topic = TOPIC[ORDER[i]];
  const close = (end: End, k: number | null = null) => {
    if (done.current >= i || until === null) return;
    done.current = i;
    const d = delta(money, stake, end);
    setPick(k); setTurns([...turns, { pct, stake, end, d, money: money + d }]);
  };
  const next = () => {
    if (i === N_BET - 1) return onEnd(turns);
    setI(i + 1); setUntil(null); setPick(null); setPct(50); window.scrollTo(0, 0);
  };
  return (
    <div class="stack">
      <div class="mil-top"><span>Pregunta <b>{i + 1}</b> de {N_BET}</span><b class="mil-money" aria-live="polite">{eur(res ? res.money : money)}</b></div>
      <div class="ap-steps">{ORDER.map((_, k) => <span class={turns[k] ? turns[k].end === 'ok' ? 'ok' : turns[k].end === 'rendit' ? 'mid' : 'ko' : k === i ? 'cur' : ''} />)}</div>
      {until === null ? (
        <>
          <div class="card stack center-text ap-topic" key={i}><span class="ap-ico">{topic.e}</span><span class="small muted">La pregunta serà de</span><h2>{topic.t}</h2></div>
          <div class="card stack center-text">
            <b>Què t'hi jugues?</b>
            <span class="tv-score">{pct} %</span>
            <input class="ap-range" type="range" aria-label="Percentatge que apostes" min={MIN_PCT} max={MAX_PCT} step={STEP_PCT} value={pct} onInput={(e) => setPct(Number(e.currentTarget.value))} />
            <div class="row ap-ends small muted"><span>{MIN_PCT} %</span><span>{MAX_PCT} %</span></div>
            <div class="ap-if"><span class="ok">Si l'encertes<b>{eur(money + stake)}</b></span><span class="ko">Si la falles<b>{eur(money + delta(money, stake, 'ko'))}</b></span></div>
          </div>
          <button class="btn primary block" onClick={() => { setUntil(Date.now() + BET_MS); window.scrollTo(0, 0); }}>Apostar {eur(stake)}</button>
        </>
      ) : (
        <>
          {!res && <Clock key={i} end={until} onEnd={() => close('temps')} />}
          <div class="card mil-q"><span class="small mil-tag">{topic.e} {topic.t} · t'hi jugues {eur(stake)}</span><h2>{q.q}</h2></div>
          <div class="mil-opts">{q.opts.map((o, k) => <button disabled={!!res} class={!res ? '' : k === q.ok ? 'ok' : k === pick ? 'ko' : ''} onClick={() => close(k === q.ok ? 'ok' : 'ko', k)}><b>{'ABCD'[k]}</b><span>{o}</span></button>)}</div>
          {!res ? <button class="btn block ap-give" onClick={() => close('rendit')}>🏳️ Rendir-me <small>({diff(delta(money, stake, 'rendit'))})</small></button> : (
            <>
              <div class="stack tight center-text" role="status"><b>{MARK[res.end]} {LABEL[res.end]}</b><span class={'ap-delta ' + (res.d > 0 ? 'ok' : 'ko')}>{diff(res.d)}</span><span class="small muted">{q.fact}</span></div>
              <button class="btn primary block" onClick={next}>{i === N_BET - 1 ? 'Veure el resultat' : 'Següent ›'}</button>
            </>
          )}
        </>
      )}
    </div>
  );
}

export function ApostaPage() {
  const [on, setOn] = useState<'intro' | 'play' | 'end'>('intro');
  const [seed] = useState(() => 'aposta' + Date.now() + Math.random());
  const [turn, setTurn] = useState(0);
  const [qs, setQs] = useState<BetQ[]>([]);
  const [turns, setTurns] = useState<Turn[]>([]);
  const play = () => { setQs(trainGame(seed, turn)); setTurn(turn + 1); setOn('play'); window.scrollTo(0, 0); };
  const total = turns.length ? turns[turns.length - 1].money : START;
  return (
    <div class="page">
      <Header title="Què t'hi jugues?" back="formatgets/super" />
      {on === 'intro' && (
        <div class="card stack center-text tv-intro">
          <span class="big">💸</span><h2>Què t'hi jugues?</h2>
          <p style={{ margin: 0 }}>Comences amb <b>{eur(START)}</b> i tens {N_BET} preguntes d'esports, cada cop més difícils. Guanya qui acabi amb més diners.</p>
          <div class="stack tight small ap-rules">
            <div class="row small-gap"><span class="mil-ico">1</span><span class="grow">Veus la <b>temàtica</b>, però no la pregunta.</span></div>
            <div class="row small-gap"><span class="mil-ico">2</span><span class="grow">Apostes entre el <b>{MIN_PCT} %</b> i el <b>{MAX_PCT} %</b> dels teus diners.</span></div>
            <div class="row small-gap"><span class="mil-ico">3</span><span class="grow">Surt la pregunta i tens <b>{BET_MS / 1000} segons</b>. Si l'encertes, guanyes el que has apostat. Si la falles o se t'acaba el temps, ho perds.</span></div>
            <div class="row small-gap"><span class="mil-ico">🏳️</span><span class="grow">Si no la saps, pots <b>rendir-te</b>: només perds el {GIVE_UP * 100} % de l'aposta.</span></div>
          </div>
          <span class="small muted">3 de futbol, 3 de bàsquet, 1 de ciclisme i 3 d'esports en general. Respondre ràpid no dona cap avantatge.</span>
          <button class="btn primary block" onClick={play}>Jugar</button>
        </div>
      )}
      {on === 'play' && <Game key={turn} qs={qs} onEnd={(t) => { setTurns(t); setOn('end'); window.scrollTo(0, 0); }} />}
      {on === 'end' && (
        <>
          <div class="card stack center-text tv-intro">
            <span class="big">{total >= START * 10 ? '🤑' : total >= START ? '😎' : total >= START / 10 ? '🫠' : '🩲'}</span>
            <span class="tv-score">{eur(total)}</span>
            <span>Encerts: {turns.filter((t) => t.end === 'ok').length} de {N_BET}. {total >= START ? 'Has sortit guanyant.' : total >= START / 10 ? 'Has sortit perdent.' : 'Has perdut fins als calçotets.'}</span>
            <button class="btn primary block" onClick={play}>Tornar-hi</button>
          </div>
          <div class="card stack tight">{turns.map((t, k) => <div class="row small-gap ap-row"><span>{TOPIC[ORDER[k]].e}</span><span>{MARK[t.end]}</span><span class="grow small muted">{t.pct} %<br />{diff(t.d)}</span><b>{eur(t.money)}</b></div>)}</div>
        </>
      )}
    </div>
  );
}
