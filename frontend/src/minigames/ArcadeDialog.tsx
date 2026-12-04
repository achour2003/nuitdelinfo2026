import { useRef, useState } from 'react';
import { examFor } from '../game/eras';
import type { Era } from '../game/types';
import { postScore } from '../lib/api';
import { useFocusTrap } from '../ui/useFocusTrap';
import { Breakout, type BreakoutHud } from './Breakout';
import { Quiz } from './Quiz';

/** The arcade cabinet, full screen: marquee, CRT bezel, side panel. */
export function ArcadeDialog({
  era,
  discovered,
  onSolved,
  onClose,
  onFail,
}: {
  era: Era;
  discovered: string[];
  onSolved: () => void;
  onClose: () => void;
  onFail: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [mode, setMode] = useState<'arcade' | 'quiz'>('arcade');
  const [hud, setHud] = useState<BreakoutHud>({ score: 0, lives: 3, collected: 0, needed: 3, rewinds: 2 });
  const [won, setWon] = useState(false);
  useFocusTrap(ref, onClose);

  return (
    <div className="arcade-backdrop">
      <div ref={ref} className="arcade" role="dialog" aria-modal="true" aria-labelledby="arcade-title" tabIndex={-1}>
        <header className="arcade__marquee">
          <h2 id="arcade-title">CASSE-TEMPS</h2>
          <p>Borne d'arcade · {era.years}</p>
        </header>
        <div className="arcade__body">
          <div className="arcade__screen">
            {mode === 'arcade' ? (
              <Breakout
                onHud={setHud}
                onWin={(score) => {
                  setWon(true);
                  void postScore({ game: 'casse-temps', score, won: true, era: era.id });
                  setTimeout(onSolved, 1600);
                }}
                onLose={(score) => {
                  void postScore({ game: 'casse-temps', score, won: false, era: era.id });
                  onFail();
                }}
              />
            ) : (
              <div className="arcade__quiz">
                <Quiz questions={examFor(era, discovered)} onWin={onSolved} onWrong={onFail} />
              </div>
            )}
          </div>
          <aside className="arcade__side" aria-label="Tableau de bord">
            <div className="arcade__stat">
              <span>SCORE</span>
              <strong>{hud.score.toString().padStart(5, '0')}</strong>
            </div>
            <div className="arcade__stat">
              <span>VIES</span>
              <strong aria-label={`${hud.lives} vies`}>{'♥'.repeat(Math.max(0, hud.lives)) || '—'}</strong>
            </div>
            <div className="arcade__stat">
              <span>FRAGMENTS</span>
              <div className="arcade__frags" aria-label={`${hud.collected} fragments sur ${hud.needed}`}>
                {Array.from({ length: hud.needed }, (_, i) => (
                  <i key={i} className={i < hud.collected ? 'on' : ''} aria-hidden="true">
                    ⚙
                  </i>
                ))}
              </div>
            </div>
            <div className="arcade__stat">
              <span>RETOURS ⟲</span>
              <strong>{hud.rewinds}</strong>
            </div>
            <div className="arcade__goal">
              <p>
                <strong>Objectif :</strong> récupérer la <em>{era.component.name}</em>.
              </p>
              <p>Les briques sont des technologies obsolètes. Les briques dorées cachent les fragments : attrape-les avec ta raquette-prototype.</p>
            </div>
            <ul className="arcade__keys">
              <li>
                <kbd>←</kbd>
                <kbd>→</kbd> bouger
              </li>
              <li>
                <kbd>Espace</kbd> lancer
              </li>
              <li>
                <kbd>R</kbd> remonter le temps
              </li>
              <li>
                <kbd>P</kbd> pause · <kbd>Échap</kbd> quitter
              </li>
            </ul>
            {won && <p className="arcade__won" role="status">Composant récupéré !</p>}
            {mode === 'arcade' && (
              <button type="button" className="btn btn--ghost" onClick={() => setMode('quiz')}>
                Alternative accessible : quiz
              </button>
            )}
            <button type="button" className="btn" onClick={onClose}>
              Quitter la borne
            </button>
          </aside>
        </div>
      </div>
    </div>
  );
}
