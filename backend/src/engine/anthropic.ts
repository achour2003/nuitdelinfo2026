import Anthropic from '@anthropic-ai/sdk';
import { buildCompanionPrompt } from '../ai/prompt';
import type { AiEngine, GenerateInput, GenerateResult } from './types';

/** The model named in docs/architecture.md; override with ANTHROPIC_MODEL. */
export const DEFAULT_ANTHROPIC_MODEL = 'claude-opus-4-8';

/** A few sentences at most; a slow call falls back to the script instead of making the player wait. */
const MAX_TOKENS = 300;
const TIMEOUT_MS = 15_000;

/** The client calls the engine needs (lets tests pass a fake). */
export type MessagesClient = Pick<Anthropic, 'messages'>;

/** One client per process; the key is read on the server and never leaves it. */
export function anthropicClient(apiKey: string): MessagesClient {
  return new Anthropic({ apiKey, maxRetries: 1 });
}

/**
 * Claude through the Anthropic SDK: the companion prompt as the system prompt,
 * the player's question as the user turn. Throws on a refusal or an empty reply,
 * like on any API error, so the pipeline serves the scripted answer.
 */
export function makeAnthropicEngine(client: MessagesClient, model = DEFAULT_ANTHROPIC_MODEL): AiEngine {
  const id = `anthropic:${model}`;
  return {
    id,
    async generate(input: GenerateInput): Promise<GenerateResult> {
      const message = await client.messages.create(
        {
          model,
          max_tokens: MAX_TOKENS,
          system: buildCompanionPrompt(input),
          messages: [{ role: 'user', content: input.question }],
        },
        { timeout: TIMEOUT_MS },
      );
      if (message.stop_reason === 'refusal') throw new Error('anthropic refusal');
      const text = message.content
        .map((block) => (block.type === 'text' ? block.text : ''))
        .join('')
        .trim();
      if (!text) throw new Error('empty anthropic response');
      return { text, engine: id };
    },
  };
}
