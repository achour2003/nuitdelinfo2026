import { render } from '@testing-library/react';
import type { ReactElement } from 'react';
import { CompanionProvider } from './companion/CompanionContext';
import { GameProvider } from './game/GameContext';

export function renderWithProviders(ui: ReactElement) {
  return render(
    <GameProvider>
      <CompanionProvider>{ui}</CompanionProvider>
    </GameProvider>,
  );
}
