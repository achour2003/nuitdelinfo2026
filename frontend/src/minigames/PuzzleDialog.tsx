import type { Era } from '../game/types';
import { Modal } from '../ui/Modal';
import { Quiz } from './Quiz';

/** Repair-station puzzle (quiz eras). The breakout era uses the arcade cabinet instead. */
export function PuzzleDialog({ era, onSolved, onClose, onFail }: { era: Era; onSolved: () => void; onClose: () => void; onFail: () => void }) {
  return (
    <Modal title={era.component.name} kicker={`Station de réparation · ${era.years}`} onClose={onClose}>
      <p className="puzzle__intro">{era.component.description} Réponds juste pour l'installer dans le prototype.</p>
      <Quiz questions={era.quiz} onWin={onSolved} onWrong={onFail} />
    </Modal>
  );
}
