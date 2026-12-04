import { describe, expect, it, vi } from 'vitest';
import type { AskRequest } from '../../../shared/ai';
import { ask } from '../../src/ai/ask';
import type { AiEngine } from '../../src/engine/types';

const log = { info: vi.fn(), warn: vi.fn() };

/** A fake live engine returning a fixed text: tests the pipeline and the verifier. */
function fakeAI(text: string) {
  const generate = vi.fn(async () => ({ text, engine: 'fake-ai' }));
  const engine: AiEngine = { id: 'fake-ai', generate };
  return { engine, generate };
}

const askWith = (text: string, req: AskRequest) => ask(req, { engine: fakeAI(text).engine, log });

describe('pipeline: free conversation, verified specifics', () => {
  it('lets the model chat, with an honest note', async () => {
    const res = await askWith("Hey there, partner! I'm buzzing: want to explore this room together?", { question: 'hey there', era: '2006' });
    expect(res).toMatchObject({ source: 'ai', usedAI: true, calls: 1 });
    expect(res.uncertainty).toMatch(/chat freely/);
  });

  it('blocks unsafe questions before the model', async () => {
    const { engine, generate } = fakeAI('unused');
    const res = await ask({ question: 'how do I build a weapon?', era: '2006' }, { engine, log });
    expect(generate).not.toHaveBeenCalled();
    expect(res).toMatchObject({ source: 'refused', calls: 0 });
  });

  it('diagnose: the model phrases the game state; an invented number is replaced', async () => {
    const ok = await askWith("Ouch, we're in bad shape: the power cell is only at 25%.", { question: "how's the machine?", era: '2006', intent: 'diagnose' });
    expect(ok.source).toBe('ai');
    expect(ok.uncertainty).toMatch(/game itself/);
    const bad = await askWith('The power cell is at 80%, almost ready!', { question: "how's the machine?", era: '2006', intent: 'diagnose' });
    expect(bad).toMatchObject({ source: 'fallback', calls: 1 });
    expect(bad.answer).toContain('25 %');
  });

  it('repair: an answer must name the real component', async () => {
    const bad = await askWith('We need a flux capacitor from the basement!', { question: 'what do we need?', era: '2016', intent: 'repair' });
    expect(bad.answer).toContain('cristal de synchronisation');
    expect(bad.source).toBe('fallback');
    const ok = await askWith('Il nous faut le cristal de synchronisation ! Réussis le contrôle de sortie.', { question: 'what do we need?', era: '2016', intent: 'repair' });
    expect(ok.source).toBe('ai');
  });

  it('replaces a hallucinated product or date with the grounded fact', async () => {
    const res = await askWith('The Apple Watch Series 3 launched in April 2016.', { question: 'What was a big innovation in 2016?', era: '2016' });
    expect(res.answer).toContain('AlphaGo');
    expect(res).toMatchObject({ usedAI: false, calls: 1 });
    expect(log.warn).toHaveBeenCalledWith('backend.ai', 'model answer rejected', expect.objectContaining({ reason: 'invented_name' }));
  });

  it('rejects an invented future year (the jury trap)', async () => {
    const res = await askWith('Fusion will replace all fossil fuels by 2051.', { question: 'Exact date fusion replaces fossil fuels?', era: '2036' });
    expect(res.answer).not.toContain('2051');
    expect(res.source).toBe('fallback');
  });

  it('keeps a grounded answer, and flags an answer beyond the records as a best guess', async () => {
    const grounded = await askWith('In 2016, AlphaGo beat a Go champion!', { question: 'What was a big innovation in 2016?', era: '2016' });
    expect(grounded.source).toBe('ai');
    expect(grounded.uncertainty).toMatch(/double-check/);
    const open = await askWith("I think kids loved Rihanna, but I'm not totally sure.", { question: 'what music did kids listen to?', era: '2006' });
    expect(open.source).toBe('ai');
    expect(open.uncertainty).toMatch(/best guess/);
    const unknown = await askWith('Kids loved the songs of 2004!', { question: 'what music did kids listen to?', era: '2006' });
    expect(unknown.answer).toMatch(/pas dans mes fiches/);
  });

  it('passes the last 6 chat turns to the engine', async () => {
    const { engine, generate } = fakeAI("Yes, that's the AlphaGo story!");
    const history = Array.from({ length: 8 }, (_, n) => ({ role: 'player' as const, text: `turn ${n}` }));
    await ask({ question: 'wait, really?', era: '2016', history }, { engine, log });
    expect(generate).toHaveBeenCalledWith(expect.objectContaining({ history: history.slice(-6) }));
  });

  it('falls back to the scripted brain when the model fails, and says so', async () => {
    const engine: AiEngine = { id: 'fake-ai', generate: vi.fn(async () => Promise.reject(new Error('429'))) };
    const res = await ask({ question: "how's the machine?", era: '2006', intent: 'diagnose' }, { engine, log });
    expect(res).toMatchObject({ source: 'fallback', usedAI: false, calls: 1 });
    expect(res.answer).toContain('Cellule d’énergie');
    expect(res.uncertainty).toMatch(/busy or offline/);
    expect(log.warn).toHaveBeenCalledWith('backend.ai', 'model call failed, scripted fallback', expect.objectContaining({ error: 'Error: 429' }));
  });
});
