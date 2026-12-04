import type { CopiloteMeta } from '../../../shared/ai';
import { scriptedEngine } from '../engine/scripted';
import type { AiStatsTracker } from '../mlops/stats';
import { JURY_QUERIES } from './jury';

const SENT = 'Your question, the era, the game context and the last chat turns go to our backend';
const NO_KEY = 'The API key stays on the server: none in the browser, no account, no personal data.';

/** Where the player's question goes, for each engine family (engine ids are `family:model`). */
const DATA_SENT: Record<string, string> = {
  anthropic: `${SENT}, which calls Anthropic's Claude API. ${NO_KEY}`,
  foundry: `${SENT}, which calls our Phi-4-mini model hosted on Microsoft Foundry (Azure). ${NO_KEY}`,
  ollama: `${SENT}, which calls our self-hosted open model. ${NO_KEY}`,
};
const OFFLINE =
  'Nothing leaves our server: the scripted brain answers from the museum records. No model, no API key, no personal data.';

export const KNOWN_LIMITS = [
  'Any year, number or name the model states that is not in the museum records is replaced by a verified answer.',
  'Machine status and repair steps come from the game itself: the AI only puts them in words.',
  'Outside the museum records it may answer, but says it is a best guess.',
  'The 2026 and 2036 eras are projections, not certainties.',
  'If the model is slow or down, the scripted brain answers; unsafe questions are always refused.',
];

/** The "How our copilot works" page (défi A): engine, data sent, cost per action, limits. */
export function copiloteMeta(engineId: string, stats: AiStatsTracker): CopiloteMeta {
  const aiEnabled = engineId !== scriptedEngine.id;
  return {
    engine: engineId,
    aiEnabled,
    dataSent: (aiEnabled && DATA_SENT[engineId.split(':')[0]]) || OFFLINE,
    callsPerAction: stats.snapshot().callsPerAction,
    knownLimits: KNOWN_LIMITS,
    juryQueries: JURY_QUERIES,
  };
}
