import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ERAS } from '../game/eras';
import { Quiz } from './Quiz';

describe('Quiz', () => {
  it('requires correct answers and reports wins and mistakes', () => {
    const quiz = ERAS[0].quiz;
    const onWin = vi.fn();
    const onWrong = vi.fn();
    render(<Quiz questions={quiz} onWin={onWin} onWrong={onWrong} />);

    quiz.forEach((q, i) => {
      const wrong = (q.answer + 1) % q.choices.length;
      fireEvent.click(screen.getByLabelText(q.choices[wrong]));
      fireEvent.click(screen.getByRole('button', { name: 'Valider' }));
      expect(onWrong).toHaveBeenCalledTimes(i + 1);
      fireEvent.click(screen.getByLabelText(q.choices[q.answer]));
      fireEvent.click(screen.getByRole('button', { name: 'Valider' }));
      expect(screen.getByText(/Correct/)).toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: /Question suivante|Récupérer le composant/ }));
    });
    expect(onWin).toHaveBeenCalledOnce();
  });
});
