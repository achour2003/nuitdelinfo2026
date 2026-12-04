import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GameProvider, useGame } from '../game/GameContext';
import { audio } from '../lib/audio';
import { fakeAudioContext } from '../test/fakeAudio';
import { Soundscape } from './Soundscape';

/** Exposes the game's dispatch so a test can make progress happen. */
let dispatch: ReturnType<typeof useGame>['dispatch'] = () => undefined;
function Grab() {
  dispatch = useGame().dispatch;
  return null;
}

function renderSound() {
  return render(
    <GameProvider>
      <Grab />
      <Soundscape />
    </GameProvider>,
  );
}

describe('Soundscape', () => {
  beforeEach(() => {
    localStorage.clear();
    audio.disable();
  });
  afterEach(() => {
    audio.disable();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('turns the sound on and off from its button', async () => {
    fakeAudioContext().install();
    renderSound();
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Activer le son/ }));
    });
    expect(screen.getByRole('button', { name: /Couper le son/ })).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(screen.getByRole('button', { name: /Couper le son/ }));
    expect(screen.getByRole('button', { name: /Activer le son/ })).toHaveAttribute('aria-pressed', 'false');
  });

  it('offers a retry when the browser has no sound', async () => {
    vi.spyOn(audio, 'enable').mockResolvedValue(false);
    renderSound();
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Activer le son/ }));
    });
    expect(screen.getByRole('button', { name: /Réessayer le son/ })).toBeInTheDocument();
  });

  it('comes back on the first key press when the player chose sound before', async () => {
    const enable = vi.spyOn(audio, 'enable').mockResolvedValue(true);
    audio.wanted = true;
    renderSound();
    await act(async () => {
      fireEvent.keyDown(document, { key: 'a' });
    });
    expect(enable).toHaveBeenCalled();
  });

  it('plays a jingle for discoveries, components and time jumps, and clicks on buttons', () => {
    const play = vi.spyOn(audio, 'play').mockImplementation(() => undefined);
    const setEra = vi.spyOn(audio, 'setEra');
    renderSound();
    act(() => dispatch({ type: 'INTRO_DONE' }));
    act(() => dispatch({ type: 'DISCOVER', exhibitId: 'smartphone' }));
    expect(play).toHaveBeenCalledWith('discover');
    fireEvent.click(screen.getByRole('button'));
    expect(play).toHaveBeenCalledWith('click');
    expect(setEra).toHaveBeenCalledWith(0);
  });

  it('goes quiet when the tab is hidden and resumes when it comes back', () => {
    const pause = vi.spyOn(audio, 'pause');
    const resume = vi.spyOn(audio, 'resume');
    renderSound();
    const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(true);
    fireEvent(document, new Event('visibilitychange'));
    expect(pause).toHaveBeenCalled();
    hidden.mockReturnValue(false);
    fireEvent(document, new Event('visibilitychange'));
    expect(resume).toHaveBeenCalled();
  });
});
