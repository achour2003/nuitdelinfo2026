import { afterEach, describe, expect, it, vi } from 'vitest';
import { LIMITS, buildAskRequest, engineLabel, fetchAiStats, fetchCopiloteMeta, toApiEra } from './ai';

describe('companion API client (shared/ai.ts contract)', () => {
  it('names eras by year', () => {
    expect(toApiEra('e2006')).toBe('2006');
    expect(toApiEra('e2036')).toBe('2036');
  });

  it('builds a request that passes the backend schema', () => {
    const history = Array.from({ length: 9 }, (_, i) => ({ role: i % 2 ? 'companion' : 'player', text: `t${i}` }) as const);
    const req = buildAskRequest({ question: `  ${'q'.repeat(600)}  `, era: 'e2016', intent: 'hint', context: 'c'.repeat(700), history: [...history, { role: 'player', text: '   ' }] });
    expect(req.era).toBe('2016');
    expect(req.intent).toBe('hint');
    expect(req.question.length).toBe(LIMITS.question);
    expect(req.context?.length).toBe(LIMITS.context);
    expect(req.history).toHaveLength(LIMITS.history);
    expect(req.history?.[0].text).toBe('t3');
  });

  it('omits empty optional fields (additionalProperties: false)', () => {
    expect(buildAskRequest({ question: 'Salut', era: 'e2026' })).toEqual({ question: 'Salut', era: '2026' });
  });
});

describe('transparency endpoints', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('names the engine the server runs', () => {
    expect(engineLabel('foundry:Phi-4-mini-instruct')).toBe('Phi-4-mini-instruct (Microsoft Foundry, Azure)');
    expect(engineLabel('anthropic:claude-opus-4-8')).toContain('Claude (Anthropic)');
    expect(engineLabel('ollama:qwen2.5:1.5b')).toBe('qwen2.5:1.5b (Ollama, hébergé par nous)');
    expect(engineLabel('scripted')).toContain('mode dégradé');
  });

  it('reads /ai/meta and /ai/stats through the /api prefix', async () => {
    const fetchMock = vi.fn(async (url: string) => new Response(JSON.stringify({ url }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    expect(await fetchCopiloteMeta()).toEqual({ url: '/api/ai/meta' });
    expect(await fetchAiStats()).toEqual({ url: '/api/ai/stats' });
  });

  it('fails on an HTTP error so the page can say the server is down', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('nope', { status: 503 })));
    await expect(fetchAiStats()).rejects.toThrow('GET /ai/stats -> HTTP 503');
  });
});
