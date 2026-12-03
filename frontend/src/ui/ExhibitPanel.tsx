import { useCompanion } from '../companion/CompanionContext';
import type { Field, Innovation } from '../game/types';
import { Modal } from './Modal';

const FIELD_ICON: Record<Field, string> = {
  Communication: '📡',
  Médecine: '🧬',
  IA: '🧠',
  Transport: '🚀',
  Environnement: '🌍',
  Énergie: '⚡',
  Science: '🔬',
};

export function ExhibitPanel({ exhibit, accent, onClose }: { exhibit: Innovation; accent?: string; onClose: () => void }) {
  const c = useCompanion();
  return (
    <Modal title={exhibit.title} kicker={`${exhibit.year} · ${exhibit.field}`} accent={accent} onClose={onClose}>
      <div className="exhibit">
        <div className="exhibit__icon" aria-hidden="true">
          {FIELD_ICON[exhibit.field]}
        </div>
        <div>
          {exhibit.speculative && <span className="tag tag--spec">Futur imaginé</span>}
          <p className="exhibit__summary">{exhibit.summary}</p>
        </div>
      </div>
      <div className="exhibit__impact">
        <h3>Impact</h3>
        <p>{exhibit.impact}</p>
      </div>
      <div className="exhibit__actions">
        <button type="button" className="btn btn--primary" onClick={() => void c.ask(`Explique-moi : ${exhibit.title}`, exhibit.id)}>
          Demander à Tiko
        </button>
        <button type="button" className="btn" onClick={onClose}>
          Retour au musée
        </button>
      </div>
    </Modal>
  );
}
