import { useState } from 'preact/hooks';
import { flagSrc } from './logic';

/** ISO 3166 code → flag emoji (regional indicator letters). */
export const flagEmoji = (iso: string) => String.fromCodePoint(...[...iso.toUpperCase()].map((c) => 0x1f1a5 + c.charCodeAt(0)));

/**
 * Flag image from flagcdn; if it can't load (offline, or a page that blocks outside images such as the demo
 * artifact), falls back to the emoji flag, which phones render fine.
 */
export function Flag({ iso, small = false }: { iso: string; small?: boolean }) {
  const [failed, setFailed] = useState(false);
  if (failed) return <span class={'tv-flag-emoji' + (small ? ' small' : '')} role="img" aria-label="Bandera">{flagEmoji(iso)}</span>;
  return (
    <img class={'tv-flag' + (small ? ' small' : '')} src={`https://flagcdn.com/${small ? 'w160' : 'w320'}/${iso}.png`} alt="Bandera"
      draggable={false} onError={() => setFailed(true)} />
  );
}

/** Superdiumenge flag (real or fake): an image served by the app itself (public/flags/). */
export function FlagImg({ id, small = false }: { id: string; small?: boolean }) {
  return <img class={'tv-flag tv-flag-svg' + (small ? ' small' : '')} src={flagSrc(id)} alt="Bandera" draggable={false} />;
}
