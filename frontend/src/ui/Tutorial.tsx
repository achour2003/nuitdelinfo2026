export type TutorialStep = 'move' | 'look' | 'examine' | 'talk' | 'hint';

export const TUTORIAL_STEPS: { id: TutorialStep; title: string; keys: string[]; text: string }[] = [
  { id: 'move', title: 'Te déplacer', keys: ['Z', 'Q', 'S', 'D'], text: 'ou W A S D, ou les flèches ↑ ↓' },
  { id: 'look', title: 'Regarder', keys: ['←', '→'], text: 'ou glisse la souris dans la salle' },
  { id: 'examine', title: 'Examiner une invention', keys: ['E'], text: 'vise un socle lumineux (ou touche L pour la liste)' },
  { id: 'talk', title: 'Parler à Tiko', keys: ['T'], text: 'pose-lui une question' },
  { id: 'hint', title: 'Demander un indice', keys: ['H'], text: 'Tiko te dit quoi faire ensuite' },
];

/** First-visit tutorial: a small checklist that ticks itself as the player acts. */
export function Tutorial({ done, onSkip }: { done: TutorialStep[]; onSkip: () => void }) {
  const current = TUTORIAL_STEPS.find((s) => !done.includes(s.id));
  return (
    <section className="tutorial" aria-labelledby="tuto-title">
      <header>
        <p className="tutorial__kicker">Premiers pas</p>
        <h2 id="tuto-title">Bienvenue au musée</h2>
      </header>
      <ol>
        {TUTORIAL_STEPS.map((s) => {
          const ok = done.includes(s.id);
          return (
            <li key={s.id} className={ok ? 'ok' : s === current ? 'on' : ''} aria-current={s === current ? 'step' : undefined}>
              <span className="tutorial__check" aria-hidden="true">
                {ok ? '✓' : ''}
              </span>
              <span className="tutorial__title">{s.title}</span>
              <span className="tutorial__keys">
                {s.keys.map((k) => (
                  <kbd key={k}>{k}</kbd>
                ))}
              </span>
              <span className="tutorial__text">{s.text}</span>
              <span className="sr-only">{ok ? 'fait' : 'à faire'}</span>
            </li>
          );
        })}
      </ol>
      <button type="button" className="btn btn--small btn--ghost" onClick={onSkip}>
        Passer le tutoriel
      </button>
    </section>
  );
}
