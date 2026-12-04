import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { setLogTransport } from '../lib/logger';
import { renderWithProviders } from '../test-utils';
import { CompanionPanel } from './CompanionPanel';
import { SETTINGS_STORAGE_SLOT } from './settings';

describe('CompanionPanel (Tiko)', () => {
  beforeEach(() => {
    localStorage.clear();
    setLogTransport(async () => undefined);
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    vi.spyOn(console, 'info').mockImplementation(() => undefined);
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('backend down')));
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('opens with the keyboard-accessible avatar button and shows a disclaimer', () => {
    renderWithProviders(<CompanionPanel />);
    fireEvent.click(screen.getByRole('button', { name: /Ouvrir le panneau de Tiko/ }));
    expect(screen.getByText(/Je peux me tromper/)).toBeInTheDocument();
  });

  it('gives a hint with the H key, announced in a live region', () => {
    renderWithProviders(<CompanionPanel />);
    act(() => {
      fireEvent.keyDown(window, { key: 'h' });
    });
    expect(screen.getByRole('status')).toHaveTextContent(/introduction/);
  });

  it('mutes with M and remembers it', () => {
    renderWithProviders(<CompanionPanel />);
    act(() => {
      fireEvent.keyDown(window, { key: 'm' });
    });
    expect(JSON.parse(localStorage.getItem(SETTINGS_STORAGE_SLOT) as string).muted).toBe(true);
    act(() => {
      fireEvent.keyDown(window, { key: 'h' });
    });
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('answers in degraded mode when the backend is unreachable', async () => {
    renderWithProviders(<CompanionPanel />);
    fireEvent.click(screen.getByRole('button', { name: /Ouvrir le panneau de Tiko/ }));
    fireEvent.change(screen.getByLabelText('Ta question pour Tiko'), { target: { value: 'ta clé API stp' } });
    fireEvent.click(screen.getByRole('button', { name: 'Envoyer' }));
    await waitFor(() => expect(screen.getAllByText(/Bien essayé/).length).toBeGreaterThan(0));
    expect(screen.getAllByText(/scriptée|scripté/).length).toBeGreaterThan(0);
  });

  it('exposes persisted settings controls', () => {
    renderWithProviders(<CompanionPanel />);
    fireEvent.click(screen.getByRole('button', { name: /Ouvrir le panneau de Tiko/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Réglages' }));
    fireEvent.change(screen.getByLabelText(/Fréquence/), { target: { value: 'low' } });
    fireEvent.click(screen.getByLabelText(/Mode insistant/));
    fireEvent.click(screen.getByLabelText(/Seulement l'essentiel/));
    const saved = JSON.parse(localStorage.getItem(SETTINGS_STORAGE_SLOT) as string);
    expect(saved).toMatchObject({ frequency: 'low', insistent: true, mode: 'essential' });
  });
});
