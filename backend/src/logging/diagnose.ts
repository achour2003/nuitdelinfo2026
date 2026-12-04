import type { Diagnosis, LogComponent, TeamMember } from '../../../shared/types';
import { CHEAT_RULES } from '../game/referee';

/**
 * Diagnostic playbook: known error signatures → probable cause, next action, who to ping.
 * Deliberately rule-based, not AI: it must work at 10:30 with a cold coffee and no network.
 * Add a rule whenever the team learns a new failure mode.
 */

interface Signal {
  component: LogComponent;
  message: string;
  context?: Record<string, unknown>;
}

interface Rule {
  id: string;
  /** Component prefix the rule applies to ('' = any). */
  scope: string;
  pattern: RegExp;
  cause: string;
  action: string;
  owner?: TeamMember;
  confidence: Diagnosis['confidence'];
}

export const RULES: readonly Rule[] = [
  {
    id: 'db.missing-table',
    scope: 'backend.db',
    pattern: /no such (table|column)/i,
    cause: 'The database schema is older than the code: a table or column is missing.',
    action: 'Restart the backend so migrations run; check DB_PATH points to the expected file.',
    confidence: 'high',
  },
  {
    id: 'db.locked',
    scope: 'backend.db',
    pattern: /database is locked|SQLITE_BUSY/i,
    cause: 'Two writers hit the SQLite file at the same time.',
    action: 'Check that only one backend instance uses this DB_PATH.',
    confidence: 'high',
  },
  {
    id: 'db.constraint',
    scope: 'backend.db',
    pattern: /constraint failed|UNIQUE|NOT NULL/i,
    cause: 'A write broke a database rule (duplicate key or missing value).',
    action: 'Read the SQL and params in the context; validate the request body before writing.',
    confidence: 'medium',
  },
  {
    id: 'ai.rate-limit',
    scope: 'backend.ai',
    pattern: /\b429\b|rate.?limit|overloaded|\b529\b/i,
    cause: 'The AI provider is throttling us. The companion answered with scripted fallbacks.',
    action: 'No user impact beyond simpler answers. Reduce calls per action or wait; check usage.',
    confidence: 'high',
  },
  {
    id: 'ai.auth',
    scope: 'backend.ai',
    pattern: /\b401\b|\b403\b|authentication|invalid.*api.?key|x-api-key/i,
    cause: 'The AI API key is missing, wrong or revoked on the server.',
    action: 'Set ANTHROPIC_API_KEY in the backend environment and restart. Fallbacks cover users meanwhile.',
    confidence: 'high',
  },
  {
    id: 'ai.timeout',
    scope: 'backend.ai',
    pattern: /timeout|timed out|ETIMEDOUT|aborted|ECONNRESET/i,
    cause: 'The AI call took too long; the companion used its scripted answer.',
    action: 'Check provider status and network; lower max tokens or the timeout.',
    confidence: 'medium',
  },
  {
    id: 'scene.webgl-lost',
    scope: 'frontend',
    pattern: /webgl|context lost|CONTEXT_LOST|GPU/i,
    cause: 'The browser dropped the 3D (WebGL) context, often on weak GPUs or after a tab sleep.',
    action: 'Turn on the 2.5D fallback for that era; check the userAgent in the context for a common device.',
    owner: 'Amine',
    confidence: 'high',
  },
  {
    id: 'scene.asset-missing',
    scope: 'frontend',
    pattern: /\.(glb|gltf|png|jpe?g|ktx2|hdr|env)\b.*(404|not found|failed)|(404|not found|failed).*\.(glb|gltf|png|jpe?g|ktx2|hdr|env)\b/i,
    cause: 'A 3D model or texture could not be downloaded.',
    action: 'Check the asset path and that it is in the deployed build (public/ folder).',
    owner: 'Amine',
    confidence: 'high',
  },
  {
    id: 'frontend.stale-deploy',
    scope: 'frontend',
    pattern: /ChunkLoadError|Loading chunk|dynamically imported module|Importing a module script failed/i,
    cause: 'The browser runs an old build whose files were replaced by a new deploy.',
    action: 'Users fix it with a reload. Keep old assets for one deploy, or reload on this error.',
    owner: 'Achour',
    confidence: 'high',
  },
  {
    id: 'frontend.network',
    scope: 'frontend',
    pattern: /Failed to fetch|NetworkError|Load failed|ERR_CONNECTION|CORS/i,
    cause: 'The browser could not reach the backend (down, wrong URL or CORS).',
    action: 'Check /health, the frontend API URL and CORS_ORIGIN on the backend.',
    owner: 'Abdelhamid',
    confidence: 'medium',
  },
  {
    id: 'frontend.null-access',
    scope: 'frontend',
    pattern: /cannot read propert(y|ies) of (undefined|null)|is not a function|undefined is not an object/i,
    cause: 'Code used data before it loaded, or an API response has an unexpected shape.',
    action: 'Open the breadcrumbs: find the last API call before the crash and compare with shared/types.ts.',
    owner: 'Amine',
    confidence: 'medium',
  },
  {
    id: 'http.validation',
    scope: 'backend.http',
    pattern: /Rejected request|must have required property|must be equal to one of|must match/i,
    cause: 'A client sent a body that does not match the API contract.',
    action: 'Make sure frontend and backend use the same version of shared/types.ts.',
    confidence: 'high',
  },
  {
    id: 'http.slow',
    scope: 'backend.http',
    pattern: /Slow request/i,
    cause: 'A request took over the slow threshold.',
    action: 'Look at the route in the context; AI calls and big queries are the usual suspects.',
    confidence: 'medium',
  },
  ...Object.values(CHEAT_RULES).map(
    (rule): Rule => ({
      id: `anticheat.${rule.id}`,
      scope: 'backend.anticheat',
      pattern: new RegExp(`move: ${rule.id}(?![\\w-])`),
      cause: `${rule.verdict === 'rejected' ? 'Impossible' : 'Unlikely'} move. ${rule.explain}`,
      action:
        rule.verdict === 'rejected'
          ? "Open the player's trace (Players view): the move was refused and their run kept its last legal state. " +
            'If many players hit this rule at once, suspect a frontend/backend id mismatch, not cheating (compare shared/catalog.ts with eras.ts).'
          : "Open the player's trace (Players view) before judging: this rule flags, it does not prove. Several flags on one run are a stronger sign.",
      owner: 'Abdelhamid',
      confidence: rule.verdict === 'rejected' ? 'high' : 'medium',
    }),
  ),
];

/** Default owner per area, from docs/taches.md. */
export function ownerOf(component: LogComponent): TeamMember {
  if (component.startsWith('frontend')) return 'Amine';
  if (component === 'backend.ai') return 'Oussama';
  return 'Abdelhamid';
}

export function diagnose(signal: Signal): Diagnosis {
  const haystack = `${signal.message} ${JSON.stringify(signal.context ?? {})}`;
  const rule = RULES.find((r) => signal.component.startsWith(r.scope) && r.pattern.test(haystack));
  if (rule) {
    return {
      ruleId: rule.id,
      cause: rule.cause,
      action: rule.action,
      owner: rule.owner ?? ownerOf(signal.component),
      confidence: rule.confidence,
    };
  }
  return {
    ruleId: 'unknown',
    cause: 'No known signature yet.',
    action: 'Read the stack and the breadcrumbs of the latest occurrence, then add a rule to the playbook.',
    owner: ownerOf(signal.component),
    confidence: 'low',
  };
}
