import { useState } from 'preact/hooks';
import { humanError } from '../core/api';
import { enablePush, usePushStatus } from '../core/push';
import { toast } from '../core/store';

/** Home banner asking to turn notifications on. Hidden once they're on (or if this browser can't do push). */
export function PushCard() {
  const [st, reload] = usePushStatus();
  const [busy, setBusy] = useState(false);
  if (st === 'loading' || st === 'on' || st === 'unsupported') return null;
  const enable = async () => {
    setBusy(true);
    try { await enablePush(); toast('Notificacions activades 🔔'); } catch (e) { toast(humanError(e), 'err'); }
    setBusy(false); reload();
  };
  return (
    <div class="card stack tight eq-push">
      <strong>🔔 Vols que t'avisem?</strong>
      <span class="small muted">Cada dia a les 9:00 amb l'enquesta nova, i a les 20:00 si encara no has respost.</span>
      {st === 'off' && <button class="btn primary" disabled={busy} onClick={enable}>{busy ? '…' : 'Activar notificacions'}</button>}
      {st === 'ios-install' && <span class="small">A l'iPhone primer has d'afegir l'app a la pantalla d'inici: a Safari, botó <b>Compartir</b> → <b>Afegir a la pantalla d'inici</b>. Obre-la des d'allà i activa-les aquí.</span>}
      {st === 'denied' && <span class="small">Les tens bloquejades. Activa-les a la configuració del navegador (o de l'app) per a aquesta web.</span>}
    </div>
  );
}
