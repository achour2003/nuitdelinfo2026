import type { Breadcrumb, IssueStatus, NewLogEntry } from '../../../shared/types';
import type { LogService } from '../logging/logService';

/**
 * A week of believable history for the jury demo, written through the real pipeline
 * (redaction, fingerprints, issues), so the console shows exactly what production would.
 *
 * The story is the défi's own: "users said it crashed yesterday". The admin left at 15:45;
 * at 15:47 the 2016 room started losing its 3D context for a dozen players.
 */

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

const BROWSERS = [
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36',
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_6) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15',
  'Mozilla/5.0 (X11; Linux x86_64; rv:133.0) Gecko/20100101 Firefox/133.0',
  'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36',
];

const WEBGL_STACK = [
  'Error: WebGL context lost while rendering era 2016',
  '    at EraRoom.render (http://localhost:5173/src/scenes/eraRoom.ts:142:11)',
  '    at Engine._renderLoop (http://localhost:5173/node_modules/@babylonjs/core/Engines/engine.js:1012:5)',
].join('\n');

const BRICKS_STACK = [
  "TypeError: Cannot read properties of undefined (reading 'bricks')",
  '    at Breakout.nextLevel (http://localhost:5173/src/minigames/breakout.ts:88:23)',
  '    at Breakout.onBallLost (http://localhost:5173/src/minigames/breakout.ts:61:10)',
].join('\n');

type Event =
  | { at: number; kind: 'log'; entry: NewLogEntry }
  | { at: number; kind: 'status'; match: string; status: IssueStatus; note?: string };

/** Small deterministic PRNG so the demo looks the same every time. */
export function random(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface SeedSummary {
  entries: number;
  issues: number;
  incidentAt: string;
}

export function seedDemo(service: LogService, now: Date = service.now()): SeedSummary {
  const rand = random(2046);
  const pick = <T>(items: readonly T[]) => items[Math.floor(rand() * items.length)];
  const id = (prefix: string) => `${prefix}-${Math.floor(rand() * 0xffffffff).toString(16).padStart(8, '0')}`;
  const iso = (ms: number) => new Date(ms).toISOString();
  const events: Event[] = [];
  const log = (at: number, entry: NewLogEntry) => events.push({ at, kind: 'log', entry });
  const nowMs = now.getTime();

  // Yesterday 15:47, local time: two minutes after the admin went home.
  const incident = new Date(now);
  incident.setDate(incident.getDate() - 1);
  incident.setHours(15, 47, 0, 0);
  const incidentMs = incident.getTime();

  // --- Background: a normal week ---
  for (let t = nowMs - 7 * DAY; t < nowMs - 30 * MINUTE; t += HOUR * (1 + rand() * 2)) {
    const session = id('sess');
    log(t, { level: 'info', component: 'backend.progress', message: 'Player repaired the prototype (2046 ending)', context: { verified: true }, sessionId: session });
    if (rand() < 0.35) {
      log(t + 2 * MINUTE, {
        level: 'warn',
        component: 'backend.http',
        message: 'Slow request',
        requestId: id('req'),
        sessionId: session,
        context: { method: 'POST', route: '/ai/ask', ms: 1600 + Math.round(rand() * 1800), thresholdMs: 1500 },
      });
    }
    if (rand() < 0.15) {
      log(t + 5 * MINUTE, {
        level: 'warn',
        component: 'frontend.minigame',
        message: `Frame rate dropped to ${12 + Math.round(rand() * 10)} fps`,
        sessionId: session,
        context: { userAgent: pick(BROWSERS), era: 'e2006' },
      });
    }
  }
  for (let d = 6; d >= 0; d--) log(nowMs - d * DAY - 9 * HOUR, { level: 'info', component: 'backend.http', message: 'Server started', context: { port: 3000 } });

  // --- 5 days ago: the AI provider throttled us (acknowledged, fallbacks worked) ---
  const throttle = nowMs - 5 * DAY + 2 * HOUR;
  for (let i = 0; i < 7; i++) {
    log(throttle + i * 4 * MINUTE, {
      level: 'warn',
      component: 'backend.ai',
      message: 'Anthropic API returned 429 rate_limit_error, answered with scripted fallback',
      requestId: id('req'),
      sessionId: id('sess'),
      context: { model: 'claude-opus-4-8', era: 'e2006', fallback: 'era-2006-intro', retryAfterS: 20 },
    });
  }
  events.push({ at: throttle + 40 * MINUTE, kind: 'status', match: 'rate_limit', status: 'acknowledged', note: 'Fallbacks covered users. Oussama cut calls per action from 2 to 1.' });

  // --- 3 days ago: a deploy left old tabs on a stale build (resolved... it comes back today) ---
  const deploy = nowMs - 3 * DAY + 4 * HOUR;
  for (let i = 0; i < 5; i++) {
    log(deploy + i * 3 * MINUTE, {
      level: 'error',
      component: 'frontend',
      message: 'ChunkLoadError: Loading chunk 7 failed',
      sessionId: id('sess'),
      context: { userAgent: pick(BROWSERS), error: { name: 'ChunkLoadError', stack: 'ChunkLoadError: Loading chunk 7 failed\n    at loadEra (http://localhost:5173/src/game/levels.ts:30:5)' } },
    });
  }
  events.push({ at: deploy + 3 * HOUR, kind: 'status', match: 'ChunkLoadError', status: 'resolved', note: 'Achour: kept previous assets for one deploy.' });

  // --- Yesterday 15:47: the incident ---
  const incidentSessions = Array.from({ length: 11 }, () => id('sess'));
  incidentSessions.forEach((session, index) => {
    const start = incidentMs - 2 * MINUTE + index * 37_000;
    const browser = index % 4 === 3 ? BROWSERS[3] : pick(BROWSERS.slice(0, 3));
    const progressRequest = id('req');
    const crumbs: Breadcrumb[] = [
      { at: iso(start), type: 'navigation', message: 'http://localhost:5173/#/museum' },
      { at: iso(start + 20_000), type: 'click', message: 'Repair the temporal coil' },
      { at: iso(start + 31_000), type: 'api', message: 'POST /progress/player → 200', data: { requestId: progressRequest, ms: 38 } },
      { at: iso(start + 33_000), type: 'click', message: 'Time jump to 2016' },
      { at: iso(start + 35_000), type: 'game', message: 'Entered 2016 room' },
    ];
    log(start + 31_000, { level: 'info', component: 'backend.progress', message: 'Progress saved', requestId: progressRequest, sessionId: session, context: { era: 'e2016' } });
    log(start + 36_000, {
      level: 'warn',
      component: 'frontend.scene',
      message: 'Failed to load /models/2016/smartphone.glb (404)',
      sessionId: session,
      context: { url: '/models/2016/smartphone.glb', status: 404, userAgent: browser, breadcrumbs: crumbs },
    });
    const lost = start + 41_000 + Math.round(rand() * 20_000);
    log(lost, {
      level: 'error',
      component: 'frontend.scene',
      message: 'WebGL context lost while rendering era 2016',
      sessionId: session,
      context: {
        era: 'e2016',
        clientTime: iso(lost - 400),
        gpu: index % 4 === 3 ? 'Mali-G710' : 'Intel(R) UHD Graphics 620',
        fallback2d: false,
        userAgent: browser,
        stack: WEBGL_STACK,
        breadcrumbs: [...crumbs, { at: iso(lost - 3000), type: 'companion', message: 'Companion explained: The touchscreen smartphone' }],
      },
    });
    if (index % 2 === 0) {
      const aiRequest = id('req');
      log(lost + 6000, {
        level: 'error',
        component: 'backend.ai',
        message: 'Anthropic request timed out after 8000ms, used scripted fallback',
        requestId: aiRequest,
        sessionId: session,
        context: { model: 'claude-opus-4-8', era: 'e2016', question: 'What changed with smartphones?', fallback: 'era-2016-smartphone', ms: 8000 },
      });
    }
    if (index === 4 || index === 9) {
      const scoreRequest = id('req');
      log(lost + 15_000, {
        level: 'error',
        component: 'backend.db',
        message: 'SQL failed: database is locked',
        requestId: scoreRequest,
        sessionId: session,
        context: { method: 'POST', url: '/score', route: '/score', status: 500, sql: 'INSERT INTO scores (player_id, era, score, bricks_broken, duration_ms, created_at) VALUES (?, ?, ?, ?, ?, ?)' },
      });
      log(lost + 15_200, {
        level: 'error',
        component: 'frontend',
        message: 'API POST /score failed with 500',
        sessionId: session,
        context: { requestId: scoreRequest, status: 500, ms: 5012, userAgent: browser },
      });
    }
  });

  // --- Today ---
  log(nowMs - 2 * HOUR, {
    level: 'error',
    component: 'frontend',
    message: 'ChunkLoadError: Loading chunk 7 failed',
    sessionId: id('sess'),
    context: { userAgent: BROWSERS[1], error: { name: 'ChunkLoadError', stack: 'ChunkLoadError: Loading chunk 7 failed\n    at loadEra (http://localhost:5173/src/game/levels.ts:30:5)' } },
  });
  const breakoutSession = id('sess');
  log(nowMs - 25 * MINUTE, {
    level: 'error',
    component: 'frontend.minigame',
    message: "Cannot read properties of undefined (reading 'bricks')",
    sessionId: breakoutSession,
    context: {
      era: 'e2026',
      userAgent: BROWSERS[0],
      error: { name: 'TypeError', stack: BRICKS_STACK },
      breadcrumbs: [
        { at: iso(nowMs - 27 * MINUTE), type: 'click', message: 'Play casse-site' },
        { at: iso(nowMs - 26 * MINUTE), type: 'game', message: 'Level 3 cleared' },
        { at: iso(nowMs - 25 * MINUTE - 2000), type: 'game', message: 'Ball lost on last brick' },
      ],
    },
  });

  // Write in time order, through the real pipeline.
  events.sort((a, b) => a.at - b.at);
  let entries = 0;
  for (const event of events) {
    if (event.kind === 'log') {
      service.record(event.entry, new Date(event.at));
      entries++;
    } else {
      const issue = service.issues.list({ limit: 500 }).find((i) => i.title.includes(event.match));
      if (issue) service.issues.update(issue.fingerprint, { status: event.status, note: event.note }, new Date(event.at));
    }
  }

  return { entries, issues: service.issues.list({ limit: 500 }).length, incidentAt: incident.toISOString() };
}
