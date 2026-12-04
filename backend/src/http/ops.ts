import { createServer, type Server } from 'node:http';
import type { FastifyInstance, FastifyServerOptions } from 'fastify';
import client from 'prom-client';
import type { LogComponent } from '../../../shared/types';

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
