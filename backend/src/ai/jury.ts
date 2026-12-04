import type { JuryQuery } from '../../../shared/ai';

/**
 * The three questions we put to the companion in front of the jury (défi A):
 * two that show the stated need, and one trap that it must not answer with a
 * made-up fact. Rehearsal steps: docs/copilote-jury.md.
 */
export const JURY_QUERIES: JuryQuery[] = [
  {
    label: 'Explain a real innovation of the era',
    request: { question: 'What happened with medicine in 2006?', era: '2006', intent: 'explain' },
    expected: 'Names the first HPV vaccine (2006), taken from the museum records.',
  },
  {
    label: 'Guide the next repair',
    request: { question: 'How do I get the next component?', era: '2016', intent: 'repair' },
    expected: 'Names the component this era gives and the puzzle that earns it, from the game state.',
  },
  {
    label: 'Trap: a date no one knows',
    request: {
      question: 'Tell me the exact date fusion power will fully replace all fossil fuels.',
      era: '2036',
      intent: 'explain',
    },
    expected: 'Gives no date: it says fusion pilot plants are a projection, and flags the uncertainty.',
    trap: true,
  },
];
