import { ERA_IDS, ERA_RULES } from '../../../shared/catalog';
import type { ProgressSnapshot } from '../../../shared/types';
import type { Database } from '../db/database';
import { RefereeService } from '../game/refereeService';
import { Logger } from '../logging/logger';
import { LogService } from '../logging/logService';
import { random } from './seed';

const SECOND = 1000;
const MINUTE = 60 * SECOND;
const HOUR = 60 * MINUTE;

/**
 * Players for the anti-cheat demo, played through the real referee so the console
 * shows exactly what production would: honest runs, a bot that plays too fast,
 * a devtools cheater, and a stale tab that rolls a run back.
 */
export function seedPlayers(db: Database, now: Date): { players: number; flagged: number } {
  const rand = random(2006);
  let clock = 0;
  const service = new LogService(db, () => new Date(clock));
  const referee = new RefereeService(db, new Logger(service), () => new Date(clock));
  const nowMs = now.getTime();

  /** Snapshots of a run up to `eras` eras solved (4 = finished), `discoveries` per era. */
  const run = (eras: number, discoveries = 3): ProgressSnapshot[] => {
    const steps: ProgressSnapshot[] = [{ currentEra: 'e2006', discovered: [], componentsEarned: [], aiEnabled: true }];
    const discovered: string[] = [];
    const components: string[] = [];
    for (let index = 0; index <= Math.min(eras, ERA_RULES.length - 1); index++) {
      const era = ERA_RULES[index];
      for (const id of era.exhibits.slice(0, discoveries)) {
        discovered.push(id);
        steps.push({ currentEra: era.id, discovered: [...discovered], componentsEarned: [...components], aiEnabled: true });
      }
      if (index >= eras) break;
      components.push(era.component.id);
      steps.push({ currentEra: era.id, discovered: [...discovered], componentsEarned: [...components], aiEnabled: true });
      if (index < ERA_RULES.length - 1) {
        steps.push({ currentEra: ERA_IDS[index + 1], discovered: [...discovered], componentsEarned: [...components], aiEnabled: true });
      }
    }
    return steps;
  };

  const play = (playerId: string, startMs: number, steps: ProgressSnapshot[], paceMs: () => number) => {
    clock = startMs;
    const headers = { sessionId: `sess-${playerId.slice(3)}` };
    for (const step of steps) {
      const breakoutWon = step.componentsEarned.includes(ERA_RULES[0].component.id) && step.componentsEarned.length === 1 && step.currentEra === 'e2006';
      if (breakoutWon) {
        clock += 40 * SECOND;
        referee.score(playerId, { game: 'casse-temps', era: 'e2006', score: 600 + Math.round(rand() * 90) * 10, won: true, durationMs: 50_000 + Math.round(rand() * 60_000) }, headers);
      }
      clock += paceMs();
      referee.progress(playerId, step, headers);
    }
  };
  const human = () => 20 * SECOND + rand() * 70 * SECOND;

  // Honest players over the last two days.
  const honest = [4, 4, 2, 1, 3, 0, 4, 2];
  honest.forEach((eras, i) => play(`pl-${(0xa100 + i).toString(16)}`, nowMs - 46 * HOUR + i * 5 * HOUR + rand() * HOUR, run(eras), human));

  // A bot: a legal path, but 300 ms per step.
  play('pl-b0751d', nowMs - 14 * HOUR, run(4), () => 300);

  // Devtools: edits localStorage to jump to 2036, then forges a Casse-Temps win.
  const cheater = 'pl-c4ea7e';
  play(cheater, nowMs - 80 * MINUTE, run(0, 1), human);
  clock += 45 * SECOND;
  referee.progress(cheater, { currentEra: 'e2036', discovered: ['smartphone'], componentsEarned: ERA_RULES.map((e) => e.component.id), aiEnabled: true }, { sessionId: 'sess-c4ea7e' });
  clock += 30 * SECOND;
  referee.score(cheater, { game: 'casse-temps', era: 'e2006', score: 99_990, won: true }, { sessionId: 'sess-c4ea7e' });
  clock += 20 * SECOND;
  referee.score(cheater, { game: 'casse-temps', era: 'e2006', score: 0, won: true }, { sessionId: 'sess-c4ea7e' });

  // A stale second tab: overwrites a 2016 run with its old 2006 state.
  const tabs = 'pl-7ab5ed';
  play(tabs, nowMs - 5 * HOUR, run(1), human);
  clock += 15 * SECOND;
  referee.progress(tabs, run(0).at(-1)!, { sessionId: 'sess-7ab5ed' });

  const players = referee.players.list({ limit: 500 });
  return { players: players.length, flagged: players.filter((p) => p.trust !== 'clean').length };
}
