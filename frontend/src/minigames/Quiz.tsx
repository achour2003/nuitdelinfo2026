import { useState } from 'react';
import type { QuizQuestion } from '../game/types';

/**
 * Accessible multiple-choice quiz: every question must be answered correctly (retries allowed).
 * Optional `clues[i]` lets the player reveal the repair clue tied to question i.
 */
export function Quiz({
  questions,
  clues,
  onWin,
  onWrong,
}: {
  questions: QuizQuestion[];
  clues?: (string | undefined)[];
  onWin: () => void;
  onWrong: () => void;
}) {
  const [index, setIndex] = useState(0);
  const [choice, setChoice] = useState<number | null>(null);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [showClue, setShowClue] = useState(false);
  const q = questions[index];
  const clue = clues?.[index];

  const submit = () => {
    if (choice === null) return;
    if (choice === q.answer) {
      setFeedback({ ok: true, text: `Correct ! ${q.explanation}` });
    } else {
      setFeedback({ ok: false, text: 'Pas tout à fait… Consulte ton indice ou demande à Tiko, puis réessaie.' });
      onWrong();
    }
  };

  const next = () => {
    if (index + 1 >= questions.length) {
      onWin();
      return;
    }
    setIndex(index + 1);
    setChoice(null);
    setFeedback(null);
    setShowClue(false);
  };

  return (
    <div className="quiz">
      <div className="quiz__steps" aria-hidden="true">
        {questions.map((qq, i) => (
          <span key={qq.id} className={i < index ? 'done' : i === index ? 'on' : ''} />
        ))}
      </div>
      <p className="quiz__progress">
        Question {index + 1} / {questions.length}
      </p>
      <fieldset>
        <legend className="quiz__prompt">{q.prompt}</legend>
        {q.choices.map((c, i) => (
          <label key={c} className={`quiz__choice ${choice === i ? `quiz__choice--selected ${feedback ? (feedback.ok ? 'quiz__choice--correct' : 'quiz__choice--retry') : ''}` : ''}`}>
            <input
              type="radio"
              name={`quiz-${q.id}`}
              checked={choice === i}
              onChange={() => {
                setChoice(i);
                if (feedback && !feedback.ok) setFeedback(null);
              }}
              disabled={feedback?.ok}
            />
            <span className="quiz__letter" aria-hidden="true">
              {String.fromCharCode(65 + i)}
            </span>
            <span>{c}</span>
            <span className="quiz__indicator" aria-hidden="true">{choice === i && feedback?.ok ? "✓" : ""}</span>
          </label>
        ))}
      </fieldset>
      {clue && (
        <div className="quiz__clue">
          {showClue ? (
            <p tabIndex={-1} ref={(el) => el?.focus()}>
              <strong>Indice du carnet :</strong> {clue}
            </p>
          ) : (
            <button type="button" className="btn btn--small btn--ghost" onClick={() => setShowClue(true)}>
              Consulter l'indice du carnet
            </button>
          )}
        </div>
      )}
      <div aria-live="polite" className={`quiz__feedback ${feedback ? (feedback.ok ? 'ok' : 'ko') : ''}`}>
        {feedback?.text}
      </div>
      {feedback?.ok ? (
        <button type="button" className="btn btn--primary" onClick={next}>
          {index + 1 >= questions.length ? 'Valider la sortie' : 'Question suivante'}
        </button>
      ) : (
        <button type="button" className="btn btn--primary" onClick={submit} disabled={choice === null}>
          Valider
        </button>
      )}
    </div>
  );
}
