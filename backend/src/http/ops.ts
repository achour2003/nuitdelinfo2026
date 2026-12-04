import type { FastifyInstance, FastifyServerOptions } from 'fastify';
import client from 'prom-client';
import type { LogComponent } from '../../../shared/types';
import type { LogService } from '../logging/logService';

/**
 * What the infrastructure expects from the backend (docs/devops.md §5):
 * Prometheus metrics on /metrics, and one JSON line per event on stdout for Loki.
 */

/** pino options: text levels and ISO times, so Promtail can label lines by level. */
export function stdoutLogger(level = process.env.LOG_LEVEL ?? 'info'): FastifyServerOptions['logger'] {
  return {
    level,
    formatters: { level: (label: string) => ({ level: label }) },
    timestamp: () => `,"time":"${new Date().toISOString()}"`,
  };
}

/** Our component names, as the Grafana dashboards group them: backend.ai → ai, frontend.scene → frontend:scene. */
export function stdoutComponent(component: LogComponent): string {
  if (component.startsWith('backend.')) return component.slice('backend.'.length);
  return component.replace(/^frontend\./, 'frontend:');
}

/** Every entry the store accepts (frontend errors included) is also written to stdout. */
export function mirrorToStdout(app: FastifyInstance, service: LogService): void {
  service.subscribe(({ entry }) => {
    app.log[entry.level](
      {
        component: stdoutComponent(entry.component),
        ...(entry.requestId ? { reqId: entry.requestId } : {}),
        ...(entry.sessionId ? { sessionId: entry.sessionId } : {}),
        ...(entry.fingerprint ? { fingerprint: entry.fingerprint } : {}),
        ...(entry.context ? { context: entry.context } : {}),
      },
      entry.message,
    );
  });
}

/** Routes that would only add noise or unbounded labels to the latency histogram. */
const NOT_MEASURED = new Set(['/metrics', '/logs/stream']);

export function registerMetrics(app: FastifyInstance, service: LogService): client.Registry {
  const registry = new client.Registry();
  client.collectDefaultMetrics({ register: registry });

  // Name and labels are what infra/observability's dashboards and alerts query.
  const duration = new client.Histogram({
    name: 'http_request_duration_seconds',
    help: 'HTTP request duration in seconds',
    labelNames: ['method', 'route', 'status_code'] as const,
    buckets: [0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10],
    registers: [registry],
  });
  const entries = new client.Counter({
    name: 'museum_log_entries_total',
    help: 'Log entries stored by the backend, by level and component',
    labelNames: ['level', 'component'] as const,
    registers: [registry],
  });
  const findings = new client.Counter({
    name: 'museum_anticheat_findings_total',
    help: 'Moves the anti-cheat referee refused or flagged, by rule',
    labelNames: ['rule', 'verdict'] as const,
    registers: [registry],
  });

  service.subscribe(({ entry }) => {
    entries.inc({ level: entry.level, component: stdoutComponent(entry.component) });
    const rule = entry.context?.rule;
    const verdict = entry.context?.verdict;
    if (entry.component === 'backend.anticheat' && typeof rule === 'string' && typeof verdict === 'string') {
      findings.inc({ rule, verdict });
    }
  });

  app.addHook('onResponse', async (request, reply) => {
    // Unmatched URLs share one label, so a scanner cannot blow up the series count.
    const route = request.routeOptions.url ?? 'unmatched';
    if (NOT_MEASURED.has(route)) return;
    duration.observe({ method: request.method, route, status_code: String(reply.statusCode) }, reply.elapsedTime / 1000);
  });

  // Prometheus scrapes backend:3000 directly. A request that came through a reverse proxy
  // (it carries X-Forwarded-For) is from the internet: metrics are not for it.
  app.get('/metrics', async (request, reply) => {
    if (request.headers['x-forwarded-for']) return reply.status(404).send({ error: 'Not found' });
    return reply.type(registry.contentType).send(await registry.metrics());
  });

  return registry;
}
