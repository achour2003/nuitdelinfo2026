import { fireEvent, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PROGRESS_STORAGE_SLOT } from '../game/progress';
import { renderWithProviders } from '../test-utils';
import { HomePage } from './HomePage';

describe('HomePage pitch, navigation and reveal', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('pitches Tiko simply and explains how to play', () => {
    renderWithProviders(<HomePage />);
    expect(screen.getByText('Il t’accompagne pendant toute la visite. Et il est malin.')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Trois gestes, quarante ans' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Prêt à remonter le temps ?' })).toBeInTheDocument();
  });

  it('scrolls smoothly to the rooms from the navigation', () => {
    const scroll = vi.fn();
    Element.prototype.scrollIntoView = scroll;
    renderWithProviders(<HomePage />);
    fireEvent.click(screen.getAllByRole('link', { name: /Les salles/ })[0]);
    expect(scroll).toHaveBeenCalledWith({ behavior: 'smooth' });
  });

  it('lets a returning player start again from 2046', () => {
    localStorage.setItem(
      PROGRESS_STORAGE_SLOT,
      JSON.stringify({ eraIndex: 1, discovered: ['smartphone'], componentsEarned: ['chrono-coil'], aiEnabled: true, phase: 'explore', liteMode: false, tutorialDone: true }),
    );
    renderWithProviders(<HomePage />);
    fireEvent.click(screen.getByRole('button', { name: 'Recommencer depuis 2046' }));
    expect(screen.queryByRole('button', { name: 'Recommencer depuis 2046' })).toBeNull();
  });

  it('fades the rooms in once they scroll into view', () => {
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
    const rooms = document.getElementById('salles')!;
    expect(rooms).not.toHaveClass('is-in');
    notify([{ isIntersecting: true, target: rooms }]);
    expect(rooms).toHaveClass('is-in');
  });
});
