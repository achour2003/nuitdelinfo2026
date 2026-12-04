import type { FastifyInstance } from 'fastify';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { buildApp } from '../../src/app';
import { Database } from '../../src/db/database';
import { scriptedEngine } from '../../src/engine/scripted';
import { stdoutLogger } from '../../src/ai/log';

const config = { corsOrigins: ['http://localhost:5173'] };
const log = { info: vi.fn(), warn: vi.fn() };

describe('POST /ai/ask on the backend app (degraded mode)', () => {
  let app: FastifyInstance;
  beforeAll(async () => {
    ({ app } = await buildApp({ db: await Database.open(':memory:'), config, copilote: { engine: scriptedEngine, log } }));
  });
  afterAll(() => app.close());

  const post = (payload: unknown) => app.inject({ method: 'POST', url: '/ai/ask', payload: payload as object });

  it('answers with the scripted brain: no AI call', async () => {
    const res = await post({ question: 'What happened in 2006?', era: '2006' });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({ source: 'fallback', usedAI: false, calls: 0 });
    expect(res.json().uncertainty).toContain('offline');
    expect(res.json().id).toEqual(expect.any(String));
  });

  it('greets, refuses off-topic questions and diagnoses the machine', async () => {
    expect((await post({ question: 'hello', era: '2016' })).json().answer).toMatch(/companion robot/);
    expect((await post({ question: 'best pizza topping?', era: '2006' })).json().source).toBe('refused');
    expect((await post({ question: 'teleportation in 2006?', era: '2006' })).json().source).toBe('refused');
    const history = [{ role: 'player', text: 'hi' }, { role: 'companion', text: 'hello!' }];
    const diagnose = await post({ question: 'and the machine?', era: '2006', intent: 'diagnose', history });
    expect(diagnose.json().answer).toContain('Power cell');
    expect(log.info).toHaveBeenCalledWith('backend.ai', 'question refused', expect.objectContaining({ reason: 'off_topic' }));
  });

  it('rejects a malformed body with 400', async () => {
    const bad = [
      { question: 'hi', era: '1999' },
      { era: '2006' },
      { question: '   ', era: '2006' },
      { question: 'x'.repeat(501), era: '2006' },
      { question: 'hi', era: '2006', intent: 'dance' },
      { question: 'hi', era: '2006', history: [{ role: 'admin', text: 'x' }] },
    ];
    for (const payload of bad) expect((await post(payload)).statusCode).toBe(400);
  });
});

describe('AI_ENABLED=false', () => {
  const saved = { ...process.env };
  afterEach(() => {
    process.env = { ...saved };
  });

  it('cuts the AI even with a key: the app serves scripted answers and logs the engine', async () => {
    process.env.AI_ENABLED = 'false';
    process.env.ANTHROPIC_API_KEY = 'fake-key';
    const { app } = await buildApp({ db: await Database.open(':memory:'), config, copilote: { log } });
    const res = await app.inject({ method: 'POST', url: '/ai/ask', payload: { question: 'status?', era: '2036', intent: 'diagnose' } });
    expect(res.json()).toMatchObject({ source: 'fallback', calls: 0 });
    expect(log.info).toHaveBeenCalledWith('backend.ai', 'companion engine ready', { engine: 'scripted' });
    await app.close();
  });
});

describe('stdoutLogger', () => {
  it('writes one JSON line with a text level and the component', () => {
    const out = vi.spyOn(console, 'log').mockImplementation(() => {});
    const err = vi.spyOn(console, 'warn').mockImplementation(() => {});
    stdoutLogger.info('backend.ai', 'hello', { era: '2006' });
    stdoutLogger.warn('backend.ai', 'careful');
    expect(JSON.parse(out.mock.calls[0][0] as string)).toMatchObject({ level: 'info', component: 'backend.ai', msg: 'hello', context: { era: '2006' } });
    expect(JSON.parse(err.mock.calls[0][0] as string)).toEqual({ time: expect.any(String), level: 'warn', component: 'backend.ai', msg: 'careful' });
    vi.restoreAllMocks();
  });
});
