import { SECRET_ID } from '../game/museumSecrets';
import type { Era } from '../game/types';
import { Modal } from './Modal';
import { Specimen } from './Specimen';

/** Keyboard / screen-reader path to every exhibit: the 3D walk is optional. */
export function ExhibitList({
  era,
  discovered,
  onOpen,
  onMachine,
  machineLabel,
  onClose,
}: {
  era: Era;
  discovered: string[];
  onOpen: (id: string) => void;
  onMachine: () => void;
  machineLabel: string;
  onClose: () => void;
}) {
  return (
    <Modal title="Exposés de la salle" kicker={era.years} onClose={onClose}>
      <ul className="exhibit-list">
        {era.exhibits.map((x) => {
          const found = discovered.includes(x.id);
          return (
            <li key={x.id}>
              <button type="button" onClick={() => onOpen(x.id)}>
                <Specimen exhibit={x} />
                <span>
                  <strong>{x.title}</strong><small>{x.year} · {x.field}</small>
                </span>
                <span className="exhibit-list__state">{found ? '✓ Découvert' : 'Nouveau'}</span>
              </button>
            </li>
          );
        })}
      </ul>
      <button className="btn btn--link exhibit-list__archive" type="button" onClick={() => onOpen(SECRET_ID)}>Boîte d’archives</button>
      <button type="button" className="btn btn--primary" onClick={onMachine}>
        {machineLabel}
      </button>
    </Modal>
  );
}
