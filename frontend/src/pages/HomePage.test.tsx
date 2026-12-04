import { fireEvent, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PROGRESS_STORAGE_SLOT } from '../game/progress';
import { renderWithProviders } from '../test-utils';
import { CopilotPage } from './CopilotPage';
import { HomePage } from './HomePage';

function saveProgress(p: object) {
  localStorage.setItem(
    PROGRESS_STORAGE_SLOT,
    JSON.stringify({ eraIndex: 0, discovered: [], componentsEarned: [], aiEnabled: true, phase: 'intro', liteMode: false, tutorialDone: false, ...p }),
  );
}

describe('HomePage', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('presents the game, the rooms and Tiko without technical details', () => {
    renderWithProviders(<HomePage />);
    expect(screen.getByRole('heading', { level: 1, name: /Tempora/ })).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: /Essayer|Jouer/ })[0]).toHaveAttribute('href', '#/museum');
    expect(screen.getByRole('heading', { name: 'Les salles du musée' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Tiko, ton assistant IA' })).toBeInTheDocument();
    expect(screen.queryByText(/Transparence IA/)).toBeNull();
    expect(screen.queryByText(/imagin/i)).toBeNull();
  });

  it('scrolls to a section from the navigation', () => {
    const scroll = vi.fn();
    Element.prototype.scrollIntoView = scroll;
    renderWithProviders(<HomePage />);
    fireEvent.click(screen.getByRole('link', { name: 'Comment jouer' }));
    expect(scroll).toHaveBeenCalledWith({ behavior: 'smooth' });
  });

  it('shows the repair progress on the timeline and lets a returning player resume or restart', () => {
    saveProgress({ eraIndex: 1, componentsEarned: ['chrono-coil'], discovered: ['smartphone'], phase: 'explore' });
    renderWithProviders(<HomePage />);
    expect(screen.getByRole('list', { name: /1 salle\(s\) réparée\(s\) sur 4/ })).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: /Reprendre · L.Éveil des Machines/ }).length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole('button', { name: 'Recommencer depuis 2046' }));
    expect(screen.getAllByRole('link', { name: /Jouer l’aventure/ }).length).toBeGreaterThan(0);
  });

  it('reveals sections as they scroll into view', () => {
    let notify: (entries: { isIntersecting: boolean; target: Element }[]) => void = () => undefined;
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        constructor(cb: typeof notify) {
          notify = cb;
        }
        observe() {}
        unobserve() {}
        disconnect() {}
      },
    );
    renderWithProviders(<HomePage />);
    const section = document.getElementById('salles')!;
    expect(section).not.toHaveClass('is-in');
    notify([{ isIntersecting: true, target: section }]);
    expect(section).toHaveClass('is-in');
  });
});

describe('CopilotPage', () => {
  it('documents model, data sent, calls per use and limits', () => {
    renderWithProviders(<CopilotPage />);
    for (const h of ['Modèle utilisé', 'Données envoyées', "Nombre d'appels à l'IA", 'Limites connues']) {
      expect(screen.getByRole('heading', { name: h })).toBeInTheDocument();
    }
  });
});
