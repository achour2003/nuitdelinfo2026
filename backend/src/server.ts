import { existsSync } from 'node:fs';
import { buildApp } from './app';
import { loadConfig } from './config';
import { serveMetrics } from './http/ops';

if (existsSync('.env')) process.loadEnvFile('.env');

const config = loadConfig();
const { app, metrics } = await buildApp({ config, httpLog: true });
const metricsServer = config.metricsPort ? await serveMetrics(metrics, config.metricsPort, config.host) : undefined;

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, async () => {
    metricsServer?.close();
    await app.close();
    process.exit(0);
  });
}

if (config.production && !config.adminToken) {
  app.log.warn({ component: 'http' }, 'ADMIN_TOKEN is not set: the admin API is disabled');
}

await app.listen({ port: config.port, host: config.host });
app.log.info({ component: 'http', port: config.port, metricsPort: config.metricsPort ?? config.port }, 'Server started');
