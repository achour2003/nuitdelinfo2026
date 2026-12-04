import { createContext, useContext, useEffect, useMemo, useReducer, type Dispatch, type ReactNode } from 'react';
import { saveProgressRemote } from '../lib/api';
import { readJson, writeJson } from '../lib/storage';
import { getEra } from './eras';
import { PROGRESS_STORAGE_SLOT, progressReducer, sanitizeProgress, type ProgressAction } from './progress';
import type { Era, Progress } from './types';

interface GameValue {
  progress: Progress;
  era: Era;
  dispatch: Dispatch<ProgressAction>;
}

const GameContext = createContext<GameValue | null>(null);

export function GameProvider({ children }: { children: ReactNode }) {
  const [progress, dispatch] = useReducer(progressReducer, undefined, () =>
    sanitizeProgress(readJson<unknown>(PROGRESS_STORAGE_SLOT, null)),
  );

  useEffect(() => {
    writeJson(PROGRESS_STORAGE_SLOT, progress);
    const timer = setTimeout(() => {
      void saveProgressRemote({
        currentEra: getEra(progress.eraIndex).id,
        componentsEarned: progress.componentsEarned,
        aiEnabled: progress.aiEnabled,
        discovered: progress.discovered,
      });
    }, 1500);
    return () => clearTimeout(timer);
  }, [progress]);

  const value = useMemo(() => ({ progress, era: getEra(progress.eraIndex), dispatch }), [progress]);
  return <GameContext.Provider value={value}>{children}</GameContext.Provider>;
}

export function useGame(): GameValue {
  const ctx = useContext(GameContext);
  if (!ctx) throw new Error('useGame must be used inside <GameProvider>');
  return ctx;
}
