import { fireEvent, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { renderWithProviders } from '../test-utils';
import { CopilotPage } from './CopilotPage';
import { HomePage } from './HomePage';

describe('HomePage', () => {
  beforeEach(() => localStorage.clear());

  it('presents the story, the entry point and the copilot with its trap query', () => {
    renderWithProviders(<HomePage />);
    expect(screen.getByRole('heading', { level: 1, name: /Tempora/ })).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: /Essayer/ })[0]).toHaveAttribute('href', '#/museum');
    expect(screen.getByText(/il faut d'abord comprendre comment on y est arrivé/)).toBeInTheDocument();
    expect(screen.getByText('piège')).toBeInTheDocument();
  });

  it('switches AI off (degraded mode) from the home page', () => {
    renderWithProviders(<HomePage />);
    fireEvent.click(screen.getByRole('button', { name: "Couper l'IA" }));
    expect(screen.getByText('désactivée — mode dégradé')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: "Réactiver l'IA" })).toBeInTheDocument();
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
