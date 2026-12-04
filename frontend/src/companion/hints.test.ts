import { describe, expect, it } from 'vitest';
import { ERAS, REQUIRED_DISCOVERIES } from '../game/eras';
import { initialProgress } from '../game/progress';
import type { Progress } from '../game/types';
import { hintFor } from './CompanionContext';
import { react } from './reactions';

const explore = (over: Partial<Progress> = {}): Progress => ({ ...initialProgress, phase: 'explore', ...over });

describe('Tiko hints (concrete help, défi B)', () => {
  it('sends the player to the arcade in the breakout era, then to the exit exam', () => {
    const era = ERAS.find((e) => e.puzzle === 'breakout')!;
    const idx = ERAS.indexOf(era);
    const p = explore({ eraIndex: idx, discovered: era.exhibits.slice(0, REQUIRED_DISCOVERIES).map((x) => x.id) });
    expect(hintFor(p, era)).toMatch(/borne d'arcade/);
    expect(hintFor({ ...p, componentsEarned: [era.component.id] }, era)).toMatch(/station de réparation/);
  });

  it('sends the player to the repair station in quiz eras', () => {
    const era = ERAS.find((e) => e.puzzle === 'quiz')!;
    const idx = ERAS.indexOf(era);
    const p = explore({ eraIndex: idx, discovered: era.exhibits.slice(0, REQUIRED_DISCOVERIES).map((x) => x.id) });
    expect(hintFor(p, era)).toMatch(/station de réparation/);
  });

  it('counts what is left to discover', () => {
    expect(hintFor(explore(), ERAS[0])).toContain(`${REQUIRED_DISCOVERIES} invention`);
  });

  it('covers intro, puzzle, jump and end states', () => {
    expect(hintFor(initialProgress, ERAS[0])).toMatch(/Échap/);
    expect(hintFor(explore({ phase: 'arcade' }), ERAS[0])).toMatch(/fragments/);
    expect(hintFor(explore({ phase: 'exam' }), ERAS[0])).toMatch(/indice/);
    expect(hintFor(explore({ phase: 'jumping' }), ERAS[0])).toMatch(/voyage/);
    expect(hintFor(explore({ phase: 'finished' }), ERAS[0])).toMatch(/rejouer/);
  });

  it('has an arcade reaction', () => {
    expect(react('arcadeHint').text).toMatch(/arcade/);
  });
});
