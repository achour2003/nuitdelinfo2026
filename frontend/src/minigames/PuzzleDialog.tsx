import { useState } from 'react';
import type { Era } from '../game/types';
import { postScore } from '../lib/api';
import { Modal } from '../ui/Modal';
import { Breakout } from './Breakout';
import { Quiz } from './Quiz';

export function PuzzleDialog({
  era,
  onSolved,
  onClose,
  onFail,
}: {
  era: Era;
  onSolved: () => void;
  onClose: () => void;
  onFail: () => void;
}) {
  // Breakout era offers a quiz alternative so the puzzle is never motor-skill-gated.
  const [mode, setMode] = useState<'breakout' | 'quiz'>(era.puzzle);

  return (
    <Modal title={`Épreuve du prototype — ${era.component.name}`} onClose={onClose} wide={mode === 'breakout'}>
      <p className="puzzle__intro">{era.component.description}</p>
      {mode === 'breakout' ? (
        <>
          <Breakout
            onWin={(score) => {
              void postScore({ game: 'casse-temps', score, won: true, era: era.id });
              setTimeout(onSolved, 1200);
            }}
            onLose={(score) => {
              void postScore({ game: 'casse-temps', score, won: false, era: era.id });
              onFail();
            }}
          />
          <button type="button" className="btn btn--link" onClick={() => setMode('quiz')}>
            Je préfère répondre à un quiz (alternative accessible)
          </button>
        </>
      ) : (
        <Quiz questions={era.quiz} onWin={onSolved} onWrong={onFail} />
      )}
    </Modal>
  );
}
