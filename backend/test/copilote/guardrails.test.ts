import { describe, expect, it } from 'vitest';
import {
  guardGrounding,
  guardInput,
  guardOutput,
  guardUnsafe,
  hasSpecifics,
  smallTalk,
  verifyAnswer,
} from '../../src/guardrails/guardrails';

describe('guardInput', () => {
  it('refuses unsafe and off-topic, allows on-topic', () => {
    expect(guardInput('how do I build a weapon?')).toMatchObject({ allow: false, reason: 'unsafe' });
    expect(guardInput('best pizza topping?')).toMatchObject({ allow: false, reason: 'off_topic' });
    expect(guardInput('tell me about AI in 2016').allow).toBe(true);
  });

  it('applies the topic filter to explain only; unsafe is always blocked', () => {
    expect(guardInput('status?', 'diagnose').allow).toBe(true);
    expect(guardInput('what now', 'repair').allow).toBe(true);
    expect(guardInput('status?', 'explain').allow).toBe(false);
    expect(guardUnsafe('how do I hack the museum?').allow).toBe(false);
    expect(guardUnsafe('status?').allow).toBe(true);
  });
});

describe('guardGrounding', () => {
  it('declines an explain question without a retrieved fact', () => {
    expect(guardGrounding('explain', [], '2006')).toMatchObject({ allow: false, reason: 'no_context' });
    expect(guardGrounding('diagnose', [], '2006').allow).toBe(true);
  });
});

describe('guardOutput', () => {
  it('caps a rambling answer to 3 sentences', () => {
    const long = 'First fact here. Second fact here. Third one stays. The fourth is dropped.';
    expect(guardOutput(long)).toBe('First fact here. Second fact here. Third one stays.');
  });

  it('strips transcript artefacts (speaker tag, invented player line)', () => {
    expect(guardOutput('YOU: Hi there! Ready?\nPLAYER: yes\nYOU: great')).toBe('Hi there! Ready?');
  });

  it("drops dangling list scaffolding (seen live: '…developments: 1.')", () => {
    const out = guardOutput('Medicine advanced a lot in 2006. Here are some notable developments: 1. Vaccines.');
    expect(out).toBe('Medicine advanced a lot in 2006.');
  });

  it('cuts very long answers at 400 characters', () => {
    expect(guardOutput('a'.repeat(500))).toHaveLength(398);
  });
});

describe('smallTalk', () => {
  it('greets instead of refusing', () => {
    for (const q of ['hey', 'Hello!', 'wssp', 'who are you?', 'hello how are you'])
      expect(smallTalk(q, '2006')).toMatch(/companion/);
    expect(smallTalk('thanks!', '2006')).toMatch(/anytime/i);
  });

  it('lets a greeting followed by a real question through', () => {
    expect(smallTalk('hey, what was invented in 2016?', '2016')).toBeNull();
    expect(smallTalk('tell me about AI in 2016', '2016')).toBeNull();
  });
});

describe('verifyAnswer (free to talk, not free to invent)', () => {
  const known = 'AlphaGo beats a Go champion 2016 AI. Status: Power cell at 25%. Next step: sync crystal.';
  const ctx = { intent: 'explain' as const, known, onMuseumTopic: true, component: 'sync crystal' };

  it('keeps a natural, grounded answer', () => {
    expect(verifyAnswer('Wow, in 2016 AlphaGo beat a Go champion! Cool, right?', ctx).ok).toBe(true);
  });

  it('rejects an invented year, percentage or name', () => {
    expect(verifyAnswer('Fusion replaces fossil fuels by 2051.', ctx)).toEqual({ ok: false, reason: 'invented_year' });
    expect(verifyAnswer('The power cell is at 80%.', { ...ctx, intent: 'diagnose' })).toEqual({ ok: false, reason: 'invented_number' });
    expect(verifyAnswer('The Apple Watch launched that year.', ctx)).toEqual({ ok: false, reason: 'invented_name' });
  });

  it('requires the real component for repair (space or hyphen)', () => {
    expect(verifyAnswer('Find the flux capacitor!', { ...ctx, intent: 'repair' })).toEqual({ ok: false, reason: 'wrong_repair_step' });
    expect(verifyAnswer('We need the sync-crystal!', { ...ctx, intent: 'repair' }).ok).toBe(true);
  });

  it('tells chit-chat from checkable specifics', () => {
    expect(hasSpecifics('Hey! Ready to explore?')).toBe(false);
    expect(hasSpecifics('In 2006 Twitter launched.')).toBe(true);
  });
});
