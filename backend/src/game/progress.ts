import { ERA_IDS, type EraId, type Progress, type ProgressUpdate } from '../../../shared/types';
import { COMPONENTS, componentForEra } from './data';

/** Pure game rules: no I/O here, so they are easy to test. */

export function newProgress(playerId: string, now: Date): Progress {
  return {
    playerId,
    currentEra: '2006',
    componentsEarned: [],
    aiEnabled: true,
    finished: false,
    updatedAt: now.toISOString(),
  };
}

export function nextEra(era: EraId): EraId | undefined {
  return ERA_IDS[ERA_IDS.indexOf(era) + 1];
}

export function isFinished(componentsEarned: readonly string[]): boolean {
  return COMPONENTS.every((c) => componentsEarned.includes(c.id));
}

export class InvalidProgressError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'InvalidProgressError';
  }
}

export function applyUpdate(progress: Progress, update: ProgressUpdate, now: Date): Progress {
  const components = update.componentsEarned ?? progress.componentsEarned;
  const unknown = components.filter((id) => !COMPONENTS.some((c) => c.id === id));
  if (unknown.length) {
    throw new InvalidProgressError(`Unknown component(s): ${unknown.join(', ')}`);
  }
  const componentsEarned = [...new Set(components)];
  return {
    ...progress,
    currentEra: update.currentEra ?? progress.currentEra,
    aiEnabled: update.aiEnabled ?? progress.aiEnabled,
    componentsEarned,
    finished: isFinished(componentsEarned),
    updatedAt: now.toISOString(),
  };
}

/**
 * Gives the player the era's component (once) and moves them to the next era.
 * Returns the component id when it was newly earned.
 */
export function earnComponent(
  progress: Progress,
  era: EraId,
  now: Date,
): { progress: Progress; earned?: string } {
  const component = componentForEra(era);
  if (progress.componentsEarned.includes(component.id)) return { progress };

  const componentsEarned = [...progress.componentsEarned, component.id];
  const advanced = progress.currentEra === era ? (nextEra(era) ?? era) : progress.currentEra;
  return {
    earned: component.id,
    progress: {
      ...progress,
      componentsEarned,
      currentEra: advanced,
      finished: isFinished(componentsEarned),
      updatedAt: now.toISOString(),
    },
  };
}
