import { useState } from 'react';
import type { QuizQuestion } from '../game/types';

/** Accessible multiple-choice quiz: every question must be answered correctly (retries allowed). */
export function Quiz({
  questions,
  onWin,
  onWrong,
}: {
  questions: QuizQuestion[];
  onWin: () => void;
  onWrong: () => void;
}) {
  const [index, setIndex] = useState(0);
  const [choice, setChoice] = useState<number | null>(null);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const q = questions[index];

  const submit = () => {
    if (choice === null) return;
    if (choice === q.answer) {
      setFeedback({ ok: true, text: `Correct ! ${q.explanation}` });
    } else {
      setFeedback({ ok: false, text: 'Pas tout à fait… Relis les exposés ou demande un indice à Tiko, puis réessaie.' });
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
  };

  return (
    <div className="quiz">
      <p className="quiz__progress">
        Question {index + 1} / {questions.length}
      </p>
      <fieldset>
        <legend className="quiz__prompt">{q.prompt}</legend>
        {q.choices.map((c, i) => (
          <label key={c} className={`quiz__choice ${choice === i ? 'quiz__choice--selected' : ''}`}>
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
            {c}
          </label>
        ))}
      </fieldset>
      <div aria-live="polite" className={`quiz__feedback ${feedback ? (feedback.ok ? 'ok' : 'ko') : ''}`}>
        {feedback?.text}
      </div>
      {feedback?.ok ? (
        <button type="button" className="btn btn--primary" onClick={next}>
          {index + 1 >= questions.length ? 'Récupérer le composant' : 'Question suivante'}
        </button>
      ) : (
        <button type="button" className="btn btn--primary" onClick={submit} disabled={choice === null}>
          Valider
        </button>
      )}
    </div>
  );
}
