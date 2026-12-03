/**
 * npm run demo:seed  →  wipes logs and issues in DB_PATH, then writes the demo week.
 * Game progress and scores are left alone.
 */
import { existsSync } from 'node:fs';
import { loadConfig } from '../config';
import { Database } from '../db/database';
import { LogService } from '../logging/logService';
import { seedDemo } from './seed';

if (existsSync('.env')) process.loadEnvFile('.env');

const config = loadConfig();
const db = await Database.open(config.dbPath);
db.transaction(() => {
  db.run('DELETE FROM logs');
  db.run('DELETE FROM issues');
});
const summary = seedDemo(new LogService(db));
db.close();

console.log(
  `Seeded ${summary.entries} log entries and ${summary.issues} issues into ${config.dbPath}.\n` +
    `The incident is at ${new Date(summary.incidentAt).toLocaleString()}. Start the server and open /admin/.`,
);
