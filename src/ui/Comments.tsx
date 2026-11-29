import { useEffect, useState } from 'preact/hooks';
import { humanError } from '../core/api';
import { isAdmin, memberById, toast, useStore } from '../core/store';
import { Avatar, useConfirm } from './components';

export interface CommentRow { id: string; member_id: string; body: string; created_at: string }

const fmtWhen = (iso: string) => new Date(iso).toLocaleString('ca-ES', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

/**
 * Comment thread. When !canSee only the count is shown (+ lockedHint), so nobody gets spoiled before playing.
 * Re-mount (key) to point it at another thread.
 */
export function Comments({ canSee, load, count, add, del, lockedHint }: {
  canSee: boolean;
  load: () => Promise<CommentRow[]>;
  count: () => Promise<number>;
  add: (body: string) => Promise<unknown>;
  del: (id: string) => Promise<void>;
  lockedHint: string;
}) {
  const { meId } = useStore();
  const [list, setList] = useState<CommentRow[] | null>(null);
  const [n, setN] = useState<number | null>(null);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirm, dialog] = useConfirm();
  const reload = () => {
    if (canSee) load().then(setList).catch(() => setList([]));
    else count().then(setN).catch(() => setN(0));
  };
  useEffect(reload, [canSee]);
  const send = async (e: Event) => {
    e.preventDefault();
    if (!text.trim()) return;
    setBusy(true);
    try { await add(text); setText(''); reload(); } catch (err) { toast(humanError(err), 'err'); }
    setBusy(false);
  };
  const remove = async (c: CommentRow) => {
    if (!(await confirm('Esborrar aquest comentari?', 'Esborrar'))) return;
    try { await del(c.id); reload(); } catch (err) { toast(humanError(err), 'err'); }
  };
  if (!canSee) return (
    <section class="card row small-gap tc-locked">
      <span class="emoji">💬</span>
      <span class="small muted grow">{n === null ? '…' : n === 0 ? 'Encara no hi ha comentaris.' : `${n} comentari${n === 1 ? '' : 's'}.`} {lockedHint}</span>
    </section>
  );
  return (
    <section class="stack tc">
      <h3 class="section-title">💬 Comentaris{list ? ` (${list.length})` : ''}</h3>
      {!list ? <p class="muted small">Carregant…</p> : list.length === 0 ? <p class="muted small">Ningú ha dit res encara. Obre la boca 👇</p> : (
        <div class="card stack tight">
          {list.map((c) => {
            const m = memberById(c.member_id);
            return (
              <div class="row tc-item">
                <Avatar m={m} size={32} />
                <div class="grow stack tight" style={{ gap: '.1rem' }}>
                  <span class="small"><b>{m?.nickname ?? '?'}</b> <span class="muted">· {fmtWhen(c.created_at)}</span></span>
                  <span class="tc-body">{c.body}</span>
                </div>
                {(c.member_id === meId || isAdmin()) && <button class="iconbtn ghost tc-del" aria-label="Esborrar comentari" onClick={() => remove(c)}>×</button>}
              </div>
            );
          })}
        </div>
      )}
      <form class="row small-gap tc-form" onSubmit={send}>
        <textarea rows={2} maxLength={500} value={text} onInput={(e) => setText(e.currentTarget.value)} placeholder="Escriu un comentari…" class="grow" />
        <button class="btn primary" disabled={busy || !text.trim()}>{busy ? '…' : 'Enviar'}</button>
      </form>
      {dialog}
    </section>
  );
}
