import { createServer, type Server } from 'node:http';
import type { FastifyInstance, FastifyServerOptions } from 'fastify';
import client from 'prom-client';
import type { LogComponent } from '../../../shared/types';
import type { LogService } from '../logging/logService';
import { redactText } from '../logging/redact';

/**
 * What the infrastructure expects from the backend (docs/devops.md §5):
 * Prometheus metrics on /metrics, and one JSON line per event on stdout for Loki.
 */

/** pino options: text levels and ISO times, so Promtail can label lines by level. */
export function stdoutLogger(level = 'info'): FastifyServerOptions['logger'] {
  return {
    level,
    formatters: { level: (label: string) => ({ level: label }) },
    timestamp: () => `,"time":"${new Date().toISOString()}"`,
    // Fastify's request lines print the url: never with the admin token from ?token=.
    serializers: {
      req: (request: { method?: string; url?: string; host?: string; ip?: string }) => ({
        method: request.method,
        url: redactText(request.url ?? ''),
        host: request.host,
        remoteAddress: request.ip,
      }),
    },
  };
}

/** Our component names, as the Grafana dashboards group them: backend.ai → ai, frontend.scene → frontend:scene. */
export function stdoutComponent(component: LogComponent): string {
  if (component.startsWith('backend.')) return component.slice('backend.'.length);
  return component.replace(/^frontend\./, 'frontend:');
}

/** Routes that would only add noise or unbounded labels to the latency histogram. */
const NOT_MEASURED = new Set(['/metrics', '/logs/stream']);

export function registerMetrics(app: FastifyInstance): client.Registry {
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

  app.addHook('onResponse', async (request, reply) => {
    // Unmatched URLs share one label, so a scanner cannot blow up the series count.
    const route = request.routeOptions.url ?? 'unmatched';
    if (NOT_MEASURED.has(route)) return;
    duration.observe({ method: request.method, route, status_code: String(reply.statusCode) }, reply.elapsedTime / 1000);
  });

  // Compose's Prometheus scrapes backend:3000 directly. A request that came through a reverse proxy
  // (it carries X-Forwarded-For) is from the internet: metrics are not for it.
  app.get('/metrics', async (request, reply) => {
    if (request.headers['x-forwarded-for']) return reply.status(404).send({ error: 'Not found' });
    return reply.type(registry.contentType).send(await registry.metrics());
  });

  return registry;
}

/**
 * k3s scrapes a separate port (METRICS_PORT, 9464, from the pod annotation): a tiny server
 * that only answers GET /metrics, so the ingress, which only reaches port 3000, never exposes it.
 */
export function serveMetrics(registry: client.Registry, port: number, host: string): Promise<Server> {
  const server = createServer((request, response) => {
    if (request.method !== 'GET' || request.url?.split('?')[0] !== '/metrics') {
      response.writeHead(404).end();
      return;
    }
    registry.metrics().then(
      (body) => response.writeHead(200, { 'content-type': registry.contentType }).end(body),
      () => response.writeHead(500).end(),
    );
  });
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, host, () => resolve(server));
  });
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

/** museum_log_entries_total{level,component}: what the Café dashboard graphs and alerts on. */
export function countLogEntries(registry: client.Registry, service: LogService): void {
  const entries = new client.Counter({
    name: 'museum_log_entries_total',
    help: 'Log entries stored by the backend, by level and component',
    labelNames: ['level', 'component'] as const,
    registers: [registry],
  });
  service.subscribe(({ entry }) => entries.inc({ level: entry.level, component: stdoutComponent(entry.component) }));
}

/** museum_anticheat_findings_total{rule,verdict}: moves the referee refused or flagged. */
export function countRefereeFindings(registry: client.Registry, service: LogService): void {
  const findings = new client.Counter({
    name: 'museum_anticheat_findings_total',
    help: 'Moves the anti-cheat referee refused or flagged, by rule',
    labelNames: ['rule', 'verdict'] as const,
    registers: [registry],
  });
  service.subscribe(({ entry }) => {
    const rule = entry.context?.rule;
    const verdict = entry.context?.verdict;
    if (entry.component === 'backend.anticheat' && typeof rule === 'string' && typeof verdict === 'string') {
      findings.inc({ rule, verdict });
    }
  });
}
