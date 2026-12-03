import { useCompanion } from '../companion/CompanionContext';
import type { Innovation } from '../game/types';
import { Modal } from './Modal';

export function ExhibitPanel({ exhibit, onClose }: { exhibit: Innovation; onClose: () => void }) {
  const c = useCompanion();
  return (
    <Modal title={exhibit.title} onClose={onClose}>
      <p className="exhibit__meta">
        <span className="tag">{exhibit.year}</span>
        <span className="tag">{exhibit.field}</span>
        {exhibit.speculative && <span className="tag tag--spec">Futur imaginé</span>}
      </p>
      <p>{exhibit.summary}</p>
      <h3>Impact</h3>
      <p>{exhibit.impact}</p>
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
