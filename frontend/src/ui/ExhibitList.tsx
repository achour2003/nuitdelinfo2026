import type { Era } from '../game/types';
import { Modal } from './Modal';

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
                <span className={`dot ${found ? 'dot--found' : ''}`} aria-hidden="true" />
                <span>
                  <strong>{x.title}</strong> — {x.year}, {x.field}
                </span>
                <span className="sr-only">{found ? ' (déjà découvert)' : ' (nouveau)'}</span>
              </button>
            </li>
          );
        })}
      </ul>
      <button type="button" className="btn btn--primary" onClick={onMachine}>
        {machineLabel}
      </button>
    </Modal>
  );
}
