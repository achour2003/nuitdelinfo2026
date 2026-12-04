import { existsSync } from 'node:fs';
import { buildApp } from './app';
import { loadConfig } from './config';

if (existsSync('.env')) process.loadEnvFile('.env');

const config = loadConfig();
const { app } = await buildApp({ config });

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, async () => {
    await app.close();
    process.exit(0);
  });
}

await app.listen({ port: config.port, host: config.host });
