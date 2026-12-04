import { examFor } from '../game/eras';
import type { Era } from '../game/types';
import { Modal } from '../ui/Modal';
import { Quiz } from './Quiz';

/** Exit exam at the repair station: questions about the inventions of the room. */
export function ExamDialog({
  era,
  discovered,
  onPassed,
  onClose,
  onFail,
}: {
  era: Era;
  discovered: string[];
  onPassed: () => void;
  onClose: () => void;
  onFail: () => void;
}) {
  const questions = examFor(era, discovered);
  const clues = questions.map((q) => era.exhibits.find((x) => x.question.id === q.id && discovered.includes(x.id))?.clue);
  const reward = era.puzzle === 'breakout' ? `La ${era.component.name} est prête : réussis pour l'installer et quitter la salle.` : `Réussis pour obtenir : ${era.component.name}.`;
  return (
    <Modal title="Contrôle de sortie" kicker={`Station de réparation · ${era.name}`} onClose={onClose}>
      <p className="puzzle__intro">
        Avant de quitter la salle, le prototype vérifie que tu as compris ses inventions. {reward}
      </p>
      <Quiz questions={questions} clues={clues} onWin={onPassed} onWrong={onFail} />
    </Modal>
  );
}
