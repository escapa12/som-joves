// Entry of the TEST version (…/som-joves/test/, branch `test`, `vite build --mode test`): the demo backend behind a password, so every
// phone can try games that aren't official yet. Nothing it does reaches the real database; it only READS the members' faces, and only
// if this browser is already signed in to the official app (same origin). The official app (main.tsx) never loads this file.
import { render } from 'preact';
import { useState } from 'preact/hooks';
import { createClient } from '@supabase/supabase-js';
import './ui/styles.css';

// Same origin as the official app: keep every local value of the test version apart (except the Supabase session, read only)
const P = 'proves:', own = (s: Storage, k: string) => s === window.localStorage && !k.startsWith('sb-');
const { getItem, setItem, removeItem } = Storage.prototype;
Storage.prototype.getItem = function (k) { return getItem.call(this, own(this, k) ? P + k : k); };
Storage.prototype.setItem = function (k, v) { return setItem.call(this, own(this, k) ? P + k : k, v); };
Storage.prototype.removeItem = function (k) { return removeItem.call(this, own(this, k) ? P + k : k); };

// Keeps the curious out, no more: the code of the app is public. To change it: PBKDF2-SHA256, salt below, 300000 rounds.
const LOCK = 'edab87c82f9240e4948e8688996e8841140e2b65860aada0eccbcbc56a44b2ab', SALT = 'som-joves-proves', KEY = 'pas';
async function hash(pw: string) {
  const e = new TextEncoder(), k = await crypto.subtle.importKey('raw', e.encode(pw.trim().toLowerCase()), 'PBKDF2', false, ['deriveBits']);
  return [...new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: e.encode(SALT), iterations: 300000 }, k, 256))].map((x) => x.toString(16).padStart(2, '0')).join('');
}
const saved = () => { try { return localStorage.getItem(KEY) === LOCK; } catch { return false; } };

function Gate({ onOpen }: { onOpen: () => void }) {
  const [pw, setPw] = useState(''), [msg, setMsg] = useState(''), [busy, setBusy] = useState(false);
  const go = async (e: Event) => {
    e.preventDefault(); setBusy(true); setMsg('');
    if ((await hash(pw)) === LOCK) { try { localStorage.setItem(KEY, LOCK); } catch { /* private mode */ } onOpen(); return; }
    setBusy(false); setMsg('No és aquesta.');
  };
  return (
    <div class="page"><form class="card stack center-text" style={{ marginTop: '18vh' }} onSubmit={go}>
      <span style={{ fontSize: '3rem' }}>🧪</span><h2>Versió de proves</h2>
      <p class="small muted" style={{ margin: 0 }}>Aquí provem jocs que encara no són a l'app. Res del que facis compta.</p>
      <input type="password" autocomplete="off" autocapitalize="none" aria-label="Contrasenya" placeholder="Contrasenya" value={pw} onInput={(e) => setPw(e.currentTarget.value)} />
      <button class="btn primary block" disabled={busy || !pw}>{busy ? '…' : 'Entrar'}</button>
      {msg && <span class="small" role="alert" style={{ color: 'var(--red)' }}>{msg}</span>}
      <a class="small muted" href="../">Anar a l'app oficial</a>
    </form></div>
  );
}

async function faces() {
  const url = import.meta.env.VITE_TEST_SB_URL as string | undefined, key = import.meta.env.VITE_TEST_SB_KEY as string | undefined;
  if (!url || !key) return;
  const sb = createClient(url, key, { auth: { persistSession: true, autoRefreshToken: false } });
  if (!(await sb.auth.getSession()).data.session) return; // never signs in from here
  const { data } = await sb.from('members').select('nickname, avatar_data');
  const by = new Map((data ?? []).map((m: any) => [String(m.nickname).trim().toLowerCase(), m.avatar_data]));
  const out: Record<string, string> = {};
  for (const n of ['Escarpa', 'Markina', 'Pere3', 'KarbonEnergy', 'Fletxa Bava', 'DjNovita', 'Granate', 'Aniol', 'MonkiBusiness', 'WillyBux', 'Hanamichi', 'Roc']) { const a = by.get(n.toLowerCase()) ?? (n === 'Roc' ? by.get('roco') : null); if (a) out[n] = a; }
  (window as any).__DEMO_AVATARS = out;
}
async function start() {
  const root = document.getElementById('app')!;
  render(<div class="splash">🧪</div>, root);
  await Promise.race([faces().catch(() => {}), new Promise((r) => setTimeout(r, 5000))]); // no faces: initials
  render(null, root);
  const tag = document.createElement('div'); tag.className = 'proves-tag'; tag.textContent = '🧪 PROVES'; document.body.append(tag);
  await import('./main');
}
if (saved()) start(); else render(<Gate onOpen={start} />, document.getElementById('app')!);
