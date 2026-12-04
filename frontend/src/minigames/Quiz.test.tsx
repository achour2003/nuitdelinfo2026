import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ERAS, examFor } from '../game/eras';
import { Quiz } from './Quiz';

describe('Quiz', () => {
  it('requires correct answers and reports wins and mistakes', () => {
    const quiz = examFor(ERAS[0], []);
    const onWin = vi.fn();
    const onWrong = vi.fn();
    render(<Quiz questions={quiz} onWin={onWin} onWrong={onWrong} />);

    quiz.forEach((q, i) => {
      const wrong = (q.answer + 1) % q.choices.length;
      fireEvent.click(screen.getByLabelText(q.choices[wrong], { exact: false }));
      fireEvent.click(screen.getByRole('button', { name: 'Valider' }));
      expect(onWrong).toHaveBeenCalledTimes(i + 1);
      fireEvent.click(screen.getByLabelText(q.choices[q.answer], { exact: false }));
      fireEvent.click(screen.getByRole('button', { name: 'Valider' }));
      expect(screen.getByText(/Correct/)).toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: /Question suivante|Valider la sortie/ }));
    });
    expect(onWin).toHaveBeenCalledOnce();
  });

  it('reveals the repair clue on demand', () => {
    const quiz = examFor(ERAS[0], []);
    render(<Quiz questions={quiz} clues={['Indice secret']} onWin={() => undefined} onWrong={() => undefined} />);
    fireEvent.click(screen.getByRole('button', { name: /Consulter l'indice/ }));
    expect(screen.getByText(/Indice secret/)).toBeInTheDocument();
  });
});
