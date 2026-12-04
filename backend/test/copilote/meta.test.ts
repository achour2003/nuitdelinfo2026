import { describe, expect, it } from 'vitest';
import { buildApp } from '../../src/app';
import { Database } from '../../src/db/database';
import { JURY_QUERIES } from '../../src/ai/jury';
import { copiloteMeta, KNOWN_LIMITS } from '../../src/ai/meta';
import { scriptedEngine } from '../../src/engine/scripted';
import { createAiStats } from '../../src/mlops/stats';

describe('copiloteMeta', () => {
  it('says nothing leaves the server when the scripted brain answers', () => {
    const meta = copiloteMeta('scripted', createAiStats());
    expect(meta).toMatchObject({ engine: 'scripted', aiEnabled: false, callsPerAction: 0, knownLimits: KNOWN_LIMITS });
    expect(meta.dataSent).toMatch(/Nothing leaves our server/);
  });

  it('names where the data goes for each live engine', () => {
    const sent = (id: string) => copiloteMeta(id, createAiStats()).dataSent;
    expect(sent('anthropic:claude')).toMatch(/Anthropic/);
    expect(sent('foundry:Phi-4-mini-instruct')).toMatch(/Microsoft Foundry/);
    expect(sent('ollama:qwen')).toMatch(/self-hosted/);
    expect(sent('mystery:model')).toMatch(/Nothing leaves our server/);
  });

  it('reports the measured AI calls per action', () => {
    const stats = createAiStats();
    stats.recordAnswer({ id: 'a', source: 'ai', calls: 1 });
    stats.recordAnswer({ id: 'b', source: 'refused', calls: 0 });
    expect(copiloteMeta('anthropic:claude', stats)).toMatchObject({ aiEnabled: true, callsPerAction: 0.5 });
  });
});

describe('GET /ai/meta', () => {
  it('serves the page data with the jury queries', async () => {
    const log = { info: () => {}, warn: () => {} };
    const { app } = await buildApp({ db: await Database.open(':memory:'), config: { corsOrigins: [] }, copilote: { engine: scriptedEngine, log } });
    const res = await app.inject({ method: 'GET', url: '/ai/meta' });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({ engine: 'scripted', aiEnabled: false, juryQueries: JURY_QUERIES });
    await app.close();
  });
});
