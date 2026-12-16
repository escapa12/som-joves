// One timed "coneixement" question. The server keeps its own clock; this one only drives the bar and auto-sends at 0.
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { CAT_INFO, norm, type KnowItem } from './logic';
import { CAPITAL_NAMES, COUNTRY_NAMES } from './places';
import { Flag, FlagImg } from './Flag';

const LETTERS = ['A', 'B', 'C', 'D'];

export function Quiz({ item, elapsedMs, onSubmit, result, busy }: {
  item: KnowItem;
  elapsedMs: number;
  onSubmit: (answer: unknown) => void;
  result: { answer: unknown; correct: boolean | null; expected: string } | null;
  busy: boolean;
}) {
  const limit = item.limit_s * 1000;
  const t0 = useRef(performance.now() - elapsedMs);
  const [left, setLeft] = useState(Math.max(0, limit - elapsedMs));
  const [text, setText] = useState('');
  const sent = useRef(false);
  const send = (a: unknown) => { if (sent.current) return; sent.current = true; onSubmit(a); };
  useEffect(() => {
    if (result) return;
    const iv = setInterval(() => {
      const l = Math.max(0, limit - (performance.now() - t0.current));
      setLeft(l);
      if (l <= 0) { clearInterval(iv); send(item.input === 'choice' ? null : text.trim() || null); }
    }, 100);
    return () => clearInterval(iv);
  }, [result, text]);

  const names = item.input === 'country' ? COUNTRY_NAMES : item.input === 'capital' ? CAPITAL_NAMES : [];
  const sugg = useMemo(() => {
    const q = norm(text);
    if (q.length < 2) return [];
    const starts = names.filter((n) => norm(n).startsWith(q));
    const has = names.filter((n) => !starts.includes(n) && norm(n).includes(q));
    return [...starts, ...has].slice(0, 6);
  }, [text, item.input]);

  const pct = (left / limit) * 100;
  const info = CAT_INFO[item.cat];
  return (
    <div class="stack">
      <div class="row small-gap"><span class="tag">{info.emoji} {info.name}</span><span class="grow" /><b class={'tv-secs' + (left < 5000 && !result ? ' hurry' : '')}>{result ? '' : Math.ceil(left / 1000) + ' s'}</b></div>
      {!result && <div class="tv-timer"><span style={{ width: pct + '%' }} class={left < 5000 ? 'hurry' : ''} /></div>}
      <h2 class="tv-q">{item.q}</h2>
      {'flag' in item && item.flag && <Flag iso={item.flag} />}
      {'img' in item && item.img && <FlagImg id={item.img} />}

      {item.input === 'choice' && (
        <div class="stack tight">
          {item.options.map((o, i) => {
            const chosen = result && Number(result.answer) === i && result.answer !== null;
            const right = result && o === result.expected;
            return (
              <button type="button" class={'option eq-opt' + (right ? ' right' : chosen ? ' wrong' : '')} disabled={!!result || busy} onClick={() => send(i)}>
                <b class="eq-letter">{LETTERS[i]}</b> {o}
              </button>
            );
          })}
        </div>
      )}

      {item.input !== 'choice' && (
        <form class="stack tight" onSubmit={(e) => { e.preventDefault(); if (text.trim()) send(text.trim()); }}>
          <input value={result ? String(result.answer ?? '') : text} disabled={!!result} autoFocus autoComplete="off" autoCapitalize="off" spellcheck={false}
            inputMode={item.input === 'number' ? 'numeric' : 'text'} placeholder={item.input === 'number' ? 'Resultat' : item.input === 'capital' ? 'Escriu la capital…' : 'Escriu el país…'}
            onInput={(e) => setText(e.currentTarget.value)} />
          {!result && sugg.length > 0 && (
            <div class="tv-sugg">{sugg.map((n) => <button type="button" onClick={() => send(n)}>{n}</button>)}</div>
          )}
          {!result && <button class="btn primary block" disabled={busy || !text.trim()}>{busy ? '…' : 'Enviar'}</button>}
        </form>
      )}
      {!result && item.cat !== 'banderes' && <button type="button" class="btn ghost block" disabled={busy} onClick={() => send(null)}>🤷 No ho sé</button>}
    </div>
  );
}
