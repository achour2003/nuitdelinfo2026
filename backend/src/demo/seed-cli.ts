/**
 * npm run demo:seed  →  wipes logs, issues, players, moves and scores in DB_PATH,
 * then writes the demo week and the anti-cheat demo players.
 */
import { existsSync } from 'node:fs';
import { loadConfig } from '../config';
import { Database } from '../db/database';
import { LogService } from '../logging/logService';
import { seedPlayers } from './players';
import { seedDemo } from './seed';

if (existsSync('.env')) process.loadEnvFile('.env');

const config = loadConfig();
const db = await Database.open(config.dbPath);
db.transaction(() => {
  db.run('DELETE FROM logs');
  db.run('DELETE FROM issues');
  db.run('DELETE FROM players');
  db.run('DELETE FROM moves');
  db.run('DELETE FROM scores');
});
const summary = seedDemo(new LogService(db));
const players = seedPlayers(db, new Date());
db.close();

console.log(
  `Seeded ${summary.entries} log entries, ${summary.issues} incidents and ${players.players} players ` +
    `(${players.flagged} flagged by the referee) into ${config.dbPath}.\n` +
    `The incident is at ${new Date(summary.incidentAt).toLocaleString()}. Start the server and open /admin/.`,
);
