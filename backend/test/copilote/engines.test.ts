import { afterEach, describe, expect, it, vi } from 'vitest';
import { makeFoundryEngine } from '../../src/engine/foundry';
import { makeOllamaEngine } from '../../src/engine/ollama';
import type { GenerateInput } from '../../src/engine/types';

const input: GenerateInput = {
  question: 'what about AI?',
  era: '2016',
  intent: 'explain',
  docs: [{ era: '2016', field: 'AI', title: 'AlphaGo', text: 'AlphaGo beats a Go champion', projected: false, score: 1 }],
};

/** Stubs fetch with one JSON reply and returns the mock, to inspect the call. */
function stubFetch(body: unknown, ok = true, status = 200) {
  const fetchMock = vi.fn(async (_url: string, _init: RequestInit) => ({ ok, status, json: async () => body }));
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

afterEach(() => vi.unstubAllGlobals());

describe('foundry engine (Phi-4-mini)', () => {
  it('sends the prompt in the user turn with the server-side key', async () => {
    const fetchMock = stubFetch({ choices: [{ message: { content: ' AlphaGo was huge. ' } }] });
    const res = await makeFoundryEngine('https://foundry.example/chat', 'fake-key', 'Phi-4-mini-instruct').generate(input);

    expect(res).toEqual({ text: 'AlphaGo was huge.', engine: 'foundry:Phi-4-mini-instruct' });
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://foundry.example/chat');
    expect((init.headers as Record<string, string>)['api-key']).toBe('fake-key');
    const sent = JSON.parse(init.body as string);
    expect(sent.messages).toHaveLength(1);
    expect(sent.messages[0].content).toMatch(/AlphaGo[\s\S]*PLAYER: what about AI\?\nYOU:$/);
  });

  it('throws on an HTTP error or an empty reply, so the pipeline falls back', async () => {
    stubFetch({}, false, 429);
    await expect(makeFoundryEngine('u', 'k', 'm').generate(input)).rejects.toThrow('429');
    stubFetch({ choices: [] });
    await expect(makeFoundryEngine('u', 'k', 'm').generate(input)).rejects.toThrow('empty');
  });
});

describe('ollama engine (self-hosted)', () => {
  it('posts the prompt as the system turn to /api/chat', async () => {
    const fetchMock = stubFetch({ message: { content: '  AlphaGo was a milestone.  ' } });
    const res = await makeOllamaEngine('http://ollama.local:11434/', 'qwen2.5:1.5b').generate(input);

    expect(res).toEqual({ text: 'AlphaGo was a milestone.', engine: 'ollama:qwen2.5:1.5b' });
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('http://ollama.local:11434/api/chat');
    const sent = JSON.parse(init.body as string);
    expect(sent.messages.map((m: { role: string }) => m.role)).toEqual(['system', 'user']);
  });

  it('throws on an HTTP error or an empty reply', async () => {
    stubFetch({}, false, 503);
    await expect(makeOllamaEngine('http://h', 'm').generate(input)).rejects.toThrow('503');
    stubFetch({ message: { content: '' } });
    await expect(makeOllamaEngine('http://h', 'm').generate(input)).rejects.toThrow('empty');
  });
});
