// #/formatgets/geo (demo / test version only): geography questions on demand, with the real Quiz, to try the name suggestions.
import { useState } from 'preact/hooks';
import { Header } from '../../ui/components';
import { checkKnow, genGeo, rng, type KnowItem, type KnowSecret } from './logic';
import { Quiz } from './Quiz';

type Kind = 0 | 1 | 2;
const KINDS: [Kind, string][] = [[0, '🏛️ Capitals'], [1, '🏳️ Banderes'], [2, '🌍 Països']];
export function GeoLab() {
  const [kind, setKind] = useState<Kind>(0);
  const [slow, setSlow] = useState(false);
  const [n, setN] = useState(0);
  const [cur, setCur] = useState<{ item: KnowItem; secret: KnowSecret } | null>(null);
  const [res, setRes] = useState<{ answer: unknown; correct: boolean; expected: string } | null>(null);
  const ask = async (k: Kind, iso?: string) => {
    const { PLACES } = await import('./bank'), l = PLACES.filter((p) => (iso ? p.iso === iso : k === 1 || p.capital !== p.country));
    const q = genGeo(rng((Math.random() * 2 ** 31) | 0), l[Math.floor(Math.random() * l.length)], k);
    setKind(k); setCur({ ...q, item: { ...q.item, limit_s: slow ? 600 : q.item.limit_s } as KnowItem }); setRes(null); setN(n + 1);
  };
  return (
    <div class="page">
      <Header title="🌍 Geografia · test" back="formatgets/super" />
      {!cur ? (
        <div class="card stack">
          <b>Prova els suggeriments</b>
          <span class="small muted">Són les mateixes preguntes i el mateix quadre de resposta que a l'app. A partir de 2 lletres han de sortir noms a sota.</span>
          <button class="btn primary block" onClick={() => ask(0, 'SD')}>La del Sudan (Khartum)</button>
          <div class="lab-pair" style={{ gridTemplateColumns: 'repeat(3, 1fr)' }}>{KINDS.map(([k, t]) => <button class="btn small" onClick={() => ask(k)}>{t}</button>)}</div>
          <label class="row small-gap small"><input type="checkbox" checked={slow} onChange={(e) => setSlow(e.currentTarget.checked)} style={{ width: 'auto' }} /> Sense pressa (10 minuts en lloc de 10 segons)</label>
        </div>
      ) : (
        <>
          <Quiz key={n} item={cur.item} elapsedMs={0} busy={false} result={res} onSubmit={(a) => setRes({ answer: a, ...checkKnow(cur.item, cur.secret, a) })} />
          {res && (
            <div class={'card stack tv-result ' + (res.correct ? 'good' : 'bad')}>
              <b>{res.correct ? '✅ Correcte!' : res.answer === null ? '⏰ Sense resposta' : '❌ Malament'}</b>
              {!res.correct && <span class="small">Era: <b>{res.expected}</b></span>}
              <button class="btn primary block" onClick={() => ask(kind)}>Una altra igual ›</button>
              <button class="btn block" onClick={() => setCur(null)}>Canviar de tipus</button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
