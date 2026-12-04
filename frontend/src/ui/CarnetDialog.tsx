import { ERAS } from '../game/eras';
import type { Progress } from '../game/types';
import { Modal } from './Modal';

/** « Carnet de réparation »: every clue collected from the inventions, room by room. */
export function CarnetDialog({ progress, onClose }: { progress: Progress; onClose: () => void }) {
  const total = ERAS.reduce((n, e) => n + e.exhibits.length, 0);
  const found = progress.discovered.length;
  return (
    <Modal title="Carnet de réparation" kicker={`${found}/${total} indices`} onClose={onClose} wide>
      <div className="carnet">
        {ERAS.slice(0, progress.eraIndex + 1).map((era) => {
          const got = progress.componentsEarned.includes(era.component.id);
          return (
            <section key={era.id} className="carnet__room">
              <header>
                <h3>{era.name}</h3>
                <span className={`carnet__comp ${got ? 'carnet__comp--ok' : ''}`}>
                  ⚙ {era.component.name} {got ? '· installé' : '· manquant'}
                </span>
              </header>
              <ul>
                {era.exhibits.map((x) =>
                  progress.discovered.includes(x.id) ? (
                    <li key={x.id}>
                      <strong>{x.title}</strong>
                      <p>{x.clue}</p>
                    </li>
                  ) : (
                    <li key={x.id} className="carnet__locked">
                      <strong>Invention non examinée</strong>
                      <p>Examine-la dans la salle pour débloquer cet indice.</p>
                    </li>
                  ),
                )}
              </ul>
            </section>
          );
        })}
      </div>
    </Modal>
  );
}
