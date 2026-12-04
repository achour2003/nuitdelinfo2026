import type { FastifyInstance } from 'fastify';
import { AI_COMPONENT, stdoutLogger, type AiLogger } from './ai/log';
import { selectEngine } from './engine';
import type { AiEngine } from './engine/types';
import { createAiStats, type AiStatsTracker } from './mlops/stats';
import { registerAiRoutes } from './routes/ai';

export interface CopiloteOptions {
  /** Defaults to the engine the environment selects (scripted without a key). */
  engine?: AiEngine;
  /** Defaults to JSON lines on stdout. */
  log?: AiLogger;
  /** Defaults to a fresh in-memory count. */
  stats?: AiStatsTracker;
}

/**
 * The companion's brain (défi A) as one Fastify plugin, registered once by the
 * app. The engine is chosen at startup and logged, so ops can see which one runs.
 */
export async function copilote(app: FastifyInstance, opts: CopiloteOptions): Promise<void> {
  const engine = opts.engine ?? selectEngine();
  const log = opts.log ?? stdoutLogger;
  const stats = opts.stats ?? createAiStats();
  log.info(AI_COMPONENT, 'companion engine ready', { engine: engine.id });
  registerAiRoutes(app, { engine, log, stats });
}
