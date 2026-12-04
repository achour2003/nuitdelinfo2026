import { describe, expect, it, vi } from 'vitest';
import { makeAnthropicEngine, type MessagesClient } from '../../src/engine/anthropic';
import { aiEnabled, selectEngine } from '../../src/engine';
import type { GenerateInput } from '../../src/engine/types';

const input: GenerateInput = { question: 'what about AI?', era: '2016', intent: 'explain', docs: [] };

/** A fake SDK client returning one message. */
function fakeClient(reply: { stop_reason: string; content: { type: string; text?: string }[] }) {
  const create = vi.fn(async () => reply);
  return { client: { messages: { create } } as unknown as MessagesClient, create };
}

describe('anthropic engine', () => {
  it('sends the companion prompt as system and the question as the user turn', async () => {
    const { client, create } = fakeClient({ stop_reason: 'end_turn', content: [{ type: 'text', text: ' AlphaGo, partner! ' }] });
    const res = await makeAnthropicEngine(client).generate(input);

    expect(res).toEqual({ text: 'AlphaGo, partner!', engine: 'anthropic:claude-opus-4-8' });
    const [params, options] = create.mock.calls[0] as unknown as [Record<string, unknown>, { timeout: number }];
    expect(params.model).toBe('claude-opus-4-8');
    expect(params.system).toContain('ÉTAT DE LA MISSION');
    expect(params.messages).toEqual([{ role: 'user', content: 'what about AI?' }]);
    expect(options.timeout).toBeGreaterThan(0);
  });

  it('throws on a refusal or an empty reply, so the pipeline falls back', async () => {
    const refused = fakeClient({ stop_reason: 'refusal', content: [] }).client;
    await expect(makeAnthropicEngine(refused, 'm').generate(input)).rejects.toThrow('refusal');
    const empty = fakeClient({ stop_reason: 'end_turn', content: [{ type: 'thinking' }] }).client;
    await expect(makeAnthropicEngine(empty, 'm').generate(input)).rejects.toThrow('empty');
  });
});

describe('selectEngine (every live engine off by default)', () => {
  it('uses the scripted engine without any key', () => {
    expect(selectEngine({}).id).toBe('scripted');
  });

  it('AI_ENABLED=false cuts the AI even with a key', () => {
    expect(aiEnabled({ AI_ENABLED: 'false' })).toBe(false);
    expect(aiEnabled({ AI_ENABLED: ' OFF ' })).toBe(false);
    expect(aiEnabled({})).toBe(true);
    expect(selectEngine({ AI_ENABLED: 'false', ANTHROPIC_API_KEY: 'fake-key' }).id).toBe('scripted');
  });

  it('picks Anthropic, then Foundry, then Ollama', () => {
    expect(selectEngine({ ANTHROPIC_API_KEY: 'fake-key', FOUNDRY_URL: 'u', FOUNDRY_KEY: 'k' }).id).toBe('anthropic:claude-opus-4-8');
    expect(selectEngine({ ANTHROPIC_API_KEY: 'fake-key', ANTHROPIC_MODEL: 'claude-haiku-5-5' }).id).toBe('anthropic:claude-haiku-5-5');
    expect(selectEngine({ FOUNDRY_URL: 'u', FOUNDRY_KEY: 'k', OLLAMA_URL: 'o' }).id).toBe('foundry:Phi-4-mini-instruct');
    expect(selectEngine({ OLLAMA_URL: 'http://o' }).id).toBe('ollama:qwen2.5:1.5b');
  });
});
