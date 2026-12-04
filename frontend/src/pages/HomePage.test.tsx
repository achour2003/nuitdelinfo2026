import { screen } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { renderWithProviders } from '../test-utils';
import { CopilotPage } from './CopilotPage';
import { HomePage } from './HomePage';

describe('HomePage', () => {
  beforeEach(() => localStorage.clear());

  it('presents the game, the rooms and Tiko without technical details', () => {
    renderWithProviders(<HomePage />);
    expect(screen.getByRole('heading', { level: 1, name: /Tempora/ })).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: /Essayer|Jouer/ })[0]).toHaveAttribute('href', '#/museum');
    expect(screen.getByRole('heading', { name: 'Les salles du musée' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Tiko, ton assistant IA' })).toBeInTheDocument();
    expect(screen.queryByText(/Transparence IA/)).toBeNull();
    expect(screen.queryByText('piège')).toBeNull();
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
