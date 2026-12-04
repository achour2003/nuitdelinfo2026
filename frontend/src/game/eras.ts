import type { Era, EraId, Innovation, QuizQuestion } from './types';
import content from './eras.json';

/**
 * Museum content lives in eras.json (data, not code).
 * 2006–2026 = real innovations (dates checked).
 * 2026–2046 = told from 2046: how each invention was built, starting from a real research milestone (`speculative`).
 * Every invention gives a repair clue for the prototype and one exit-exam question.
 */
export const ERAS: Era[] = content as Era[];

export const ERA_COUNT = ERAS.length;

/** Exhibits the player must examine before the exit exam (and the arcade) unlock. */
export const REQUIRED_DISCOVERIES = 3;
/** Number of questions in a room's exit exam. */
export const EXAM_SIZE = 3;

export function getEra(index: number): Era {
  return ERAS[Math.max(0, Math.min(ERAS.length - 1, index))];
}

export function getEraById(id: EraId): Era | undefined {
  return ERAS.find((e) => e.id === id);
}

export const ALL_EXHIBITS: Innovation[] = ERAS.flatMap((e) => e.exhibits);

export function findExhibit(id: string): Innovation | undefined {
  return ALL_EXHIBITS.find((x) => x.id === id);
}

/** Exit exam: questions about the inventions the player actually examined (padded with the rest). */
export function examFor(era: Era, discovered: string[]): QuizQuestion[] {
  const seen = era.exhibits.filter((x) => discovered.includes(x.id));
  const rest = era.exhibits.filter((x) => !discovered.includes(x.id));
  return [...seen, ...rest].slice(0, EXAM_SIZE).map((x) => x.question);
}

/** Repair clues collected so far (the « Carnet de réparation »). */
export function cluesFor(discovered: string[]): { exhibit: Innovation; era: Era }[] {
  return ERAS.flatMap((era) => era.exhibits.filter((x) => discovered.includes(x.id)).map((exhibit) => ({ exhibit, era })));
}
