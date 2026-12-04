import type { AiStats, AnswerSource, AskResponse, FeedbackRating } from '../../../shared/ai';

/** How many recent answers can still be rated: older ones are forgotten. */
export const RATED_WINDOW = 1000;

/**
 * The companion's running costs and ratings (défi A, MLOps): how many model calls
 * each player action spends, and what players think of the answers. In memory on
 * purpose: no player data is stored, and a restart simply starts a new count.
 */
export interface AiStatsTracker {
  /** Counts one player action and the model calls it spent. */
  recordAnswer(res: Pick<AskResponse, 'id' | 'source' | 'calls'>): void;
  /** Records a 👍/👎; a second vote replaces the first. False for an unknown or expired id. */
  recordFeedback(id: string, rating: FeedbackRating): boolean;
  snapshot(): AiStats;
}

export function createAiStats(window = RATED_WINDOW): AiStatsTracker {
  let actions = 0;
  let aiCalls = 0;
  const bySource: Record<AnswerSource, number> = { ai: 0, fallback: 0, refused: 0 };
  const feedback: Record<FeedbackRating, number> = { up: 0, down: 0 };
  // A Map keeps insertion order: its first key is the oldest answer.
  const votes = new Map<string, FeedbackRating | null>();

  return {
    recordAnswer({ id, source, calls }) {
      actions += 1;
      aiCalls += calls;
      bySource[source] += 1;
      votes.set(id, null);
      if (votes.size > window) votes.delete(votes.keys().next().value as string);
    },

    recordFeedback(id, rating) {
      if (!votes.has(id)) return false;
      const previous = votes.get(id);
      if (previous) feedback[previous] -= 1;
      feedback[rating] += 1;
      votes.set(id, rating);
      return true;
    },

    snapshot() {
      return {
        actions,
        aiCalls,
        callsPerAction: actions ? Math.round((aiCalls / actions) * 100) / 100 : 0,
        bySource: { ...bySource },
        feedback: { ...feedback },
      };
    },
  };
}
