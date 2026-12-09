import { modules } from '../modules';
import { href } from '../core/router';
import { Header } from '../ui/components';

/** Retired games (ModuleDef.legacy): still playable, just off the home screen. */
export function Legacy() {
  return (
    <div class="page">
      <Header title="Jocs antics" back="" />
      <p class="muted small" style={{ margin: 0 }}>Jocs retirats de l'inici. Encara s'hi pot jugar i hi ha tot l'historial.</p>
      <div class="modules legacy">
        {modules.filter((m) => m.legacy).map((mod) => (
          <a class="module-card" href={href(mod.id)}>
            <span class="emoji">{mod.Icon ? <mod.Icon /> : mod.emoji}</span>
            <div><h2>{mod.title}</h2><p>{mod.description}</p></div>
          </a>
        ))}
      </div>
    </div>
  );
}
