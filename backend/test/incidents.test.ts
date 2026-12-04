import { beforeEach, describe, expect, it } from 'vitest';
import { Database } from '../src/db/database';
import { CHEAT_RULES } from '../src/game/referee';
import { diagnose, ownerOf, RULES } from '../src/logging/diagnose';
import { LogService } from '../src/logging/logService';

let now: Date;
let service: LogService;
const at = (iso: string) => new Date(iso);

beforeEach(async () => {
  now = at('2026-12-04T10:30:00Z');
  service = new LogService(await Database.open(':memory:'), () => now);
});

describe('incidents: identical errors grouped by fingerprint', () => {
  it('fingerprints warnings and errors, not info entries', () => {
    const { entry, issue } = service.record({ level: 'error', component: 'backend.db', message: 'boom' });
    expect(entry.fingerprint).toMatch(/^[0-9a-f]{12}$/);
    expect(issue).toEqual({ isNew: true, regressed: false });

    const info = service.record({ level: 'info', component: 'backend.http', message: 'started' });
    expect(info.entry.fingerprint).toBeUndefined();
    expect(info.issue).toBeUndefined();
  });

  it('redacts secrets before storing', () => {
    const { entry } = service.record({
      level: 'error',
      component: 'backend.ai',
      message: 'auth failed for sk-ant-api03-SECRETSECRET',
      context: { headers: { 'x-api-key': 'sk-ant-xyz' }, user: 'a@b.fr' },
    });
    expect(entry.message).not.toContain('SECRET');
    expect(JSON.stringify(entry.context)).not.toMatch(/sk-ant|a@b\.fr/);
  });

  it('groups repeats into one issue and counts sessions', () => {
    for (const [i, session] of ['sess-aaaaaa', 'sess-bbbbbb', 'sess-aaaaaa'].entries()) {
      now = at(`2026-12-04T10:3${i}:00Z`);
      service.record({ level: 'error', component: 'frontend.scene', message: `WebGL context lost after ${i * 7} frames`, sessionId: session });
    }
    const [issue] = service.issues.list();
    expect(issue).toMatchObject({
      count: 3,
      sessions: 2,
      status: 'open',
      firstSeen: '2026-12-04T10:30:00.000Z',
      lastSeen: '2026-12-04T10:32:00.000Z',
      diagnosis: { ruleId: 'scene.webgl-lost', owner: 'Amine' },
    });
  });

  it('flags a regression when a resolved issue happens again', () => {
    const first = service.record({ level: 'warn', component: 'backend.ai', message: '429 rate limited' });
    const fp = first.entry.fingerprint!;
    expect(first.issue).toEqual({ isNew: true, regressed: false });

    service.issues.update(fp, { status: 'resolved', note: 'raised quota' }, now);
    expect(service.issues.get(fp)).toMatchObject({ status: 'resolved', note: 'raised quota' });
    expect(service.issues.countOpen()).toBe(0);

    const again = service.record({ level: 'error', component: 'backend.ai', message: '429 rate limited' });
    expect(again.issue).toEqual({ isNew: false, regressed: true });
    expect(service.issues.get(fp)).toMatchObject({ status: 'open', regressed: true, level: 'error', count: 2 });

    service.issues.update(fp, { note: '' }, now);
    expect(service.issues.get(fp)?.note).toBeUndefined();
    expect(service.issues.update('000000000000', { status: 'open' }, now)).toBeUndefined();
  });
});

describe('diagnose', () => {
  it('matches known signatures with the right owner', () => {
    expect(diagnose({ component: 'backend.db', message: 'SQL failed: no such table: x' })).toMatchObject({
      ruleId: 'db.missing-table',
      owner: 'Abdelhamid',
      confidence: 'high',
    });
    expect(diagnose({ component: 'backend.ai', message: 'Anthropic 429' }).owner).toBe('Oussama');
    expect(diagnose({ component: 'frontend', message: 'ChunkLoadError: Loading chunk 4 failed' }).owner).toBe('Achour');
    expect(diagnose({ component: 'frontend.scene', message: 'load failed', context: { url: '/m/phone.glb', status: 404 } }).ruleId).toBe(
      'scene.asset-missing',
    );
  });

  it('only applies rules within their scope', () => {
    expect(diagnose({ component: 'frontend', message: 'request timed out' }).ruleId).toBe('unknown');
  });

  it('falls back to the area owner', () => {
    expect(diagnose({ component: 'backend.score', message: 'weird' })).toMatchObject({ ruleId: 'unknown', owner: 'Abdelhamid', confidence: 'low' });
    expect(ownerOf('frontend.minigame')).toBe('Amine');
    expect(ownerOf('backend.ai')).toBe('Oussama');
  });

  it('has unique rule ids', () => {
    expect(new Set(RULES.map((r) => r.id)).size).toBe(RULES.length);
  });
});


describe('referee playbook', () => {
  it('diagnoses every rule from its log message', () => {
    for (const rule of Object.values(CHEAT_RULES)) {
      const diagnosis = diagnose({ component: 'backend.anticheat', message: `Suspicious move: ${rule.id}`, context: { rule: rule.id } });
      expect(diagnosis.ruleId).toBe(`anticheat.${rule.id}`);
      expect(diagnosis.owner).toBe('Abdelhamid');
    }
  });
});
