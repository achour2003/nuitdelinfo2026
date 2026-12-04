// Chronoscope: incident console for the Museum of Time (défi D).
// Plain ES modules, no build step. Each view registers itself with the shell.
import './js/ribbon.js';
import './js/log.js';
import './js/incidents.js';
import './js/players.js';
import { start } from './js/shell.js';

start();
