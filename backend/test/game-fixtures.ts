import { ERA_IDS, ERA_RULES, type EraId } from '../../shared/catalog';
import type { ProgressSnapshot } from '../../shared/types';

export const T0 = new Date('2026-12-04T10:00:00Z');
export const at = (seconds: number) => new Date(T0.getTime() + seconds * 1000);
export const component = (index: number) => ERA_RULES[index].component.id;
export const exhibits = (index: number, count = 3) => ERA_RULES[index].exhibits.slice(0, count);

export const snap = (era: EraId, discovered: string[] = [], componentsEarned: string[] = [], aiEnabled = true): ProgressSnapshot => ({
  currentEra: era,
  discovered,
  componentsEarned,
  aiEnabled,
});

/** The snapshots a real player sends through a whole game, in order. */
export function honestGame(): ProgressSnapshot[] {
  const steps: ProgressSnapshot[] = [snap('e2006')];
  const discovered: string[] = [];
  const components: string[] = [];
  ERA_RULES.forEach((era, index) => {
    for (const id of exhibits(index)) {
      discovered.push(id);
      steps.push(snap(era.id, [...discovered], [...components]));
    }
    components.push(era.component.id);
    steps.push(snap(era.id, [...discovered], [...components]));
    if (index < ERA_RULES.length - 1) steps.push(snap(ERA_IDS[index + 1], [...discovered], [...components]));
  });
  return steps;
}
