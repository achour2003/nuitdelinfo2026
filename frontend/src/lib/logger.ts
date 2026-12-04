/**
 * Frontend logger (défi D — "Un café, deux sucres").
 * Every entry is printed to the console AND shipped to the backend `POST /logs`,
 * so an admin can find it later in `/admin/logs`. If the backend is down, entries
 * are buffered and re-sent with the next successful call.
 */
import { SESSION_HEADER, sessionId } from './session';

export type LogLevel = 'error' | 'warn' | 'info';

export interface LogEntry {
  timestamp: string;
  level: LogLevel;
  component: string;
  message: string;
  context?: Record<string, unknown>;
}

const MAX_PENDING = 50;
const pending: LogEntry[] = [];
let transport: (entry: LogEntry) => Promise<void> = defaultTransport;

function apiBase(): string {
  return import.meta.env?.VITE_API_BASE ?? '/api';
}

async function defaultTransport(entry: LogEntry): Promise<void> {
  const res = await fetch(`${apiBase()}/logs`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', [SESSION_HEADER]: sessionId() },
    body: JSON.stringify(entry),
    keepalive: true,
  });
  if (!res.ok) throw new Error(`POST /logs -> ${res.status}`);
}

/** Test hook: replace how entries are sent. */
export function setLogTransport(fn: (entry: LogEntry) => Promise<void>): void {
  transport = fn;
}

export function pendingLogs(): readonly LogEntry[] {
  return pending;
}

export function clearPendingLogs(): void {
  pending.length = 0;
}

async function ship(entry: LogEntry): Promise<void> {
  try {
    await transport(entry);
    // Backend reachable again: flush what we buffered while it was down.
    while (pending.length > 0) {
      const next = pending.shift() as LogEntry;
      await transport(next);
    }
  } catch {
    if (pending.length >= MAX_PENDING) pending.shift();
    pending.push(entry);
  }
}

export function log(
  level: LogLevel,
  component: string,
  message: string,
  context?: Record<string, unknown>,
): LogEntry {
  const entry: LogEntry = { timestamp: new Date().toISOString(), level, component, message, context };
  const print = level === 'error' ? console.error : level === 'warn' ? console.warn : console.info;
  print(`[${entry.component}] ${message}`, context ?? '');
  void ship(entry);
  return entry;
}

export const logger = {
  error: (component: string, message: string, context?: Record<string, unknown>) =>
    log('error', component, message, context),
  warn: (component: string, message: string, context?: Record<string, unknown>) =>
    log('warn', component, message, context),
  info: (component: string, message: string, context?: Record<string, unknown>) =>
    log('info', component, message, context),
};

export function errorContext(err: unknown): Record<string, unknown> {
  if (err instanceof Error) return { name: err.name, error: err.message, stack: err.stack?.split('\n').slice(0, 5).join('\n') };
  return { error: String(err) };
}

let installed = false;
/** Capture uncaught runtime errors and unhandled promise rejections. */
export function installGlobalErrorHandlers(): void {
  if (installed || typeof window === 'undefined') return;
  installed = true;
  window.addEventListener('error', (event) => {
    logger.error('frontend.runtime', event.message || 'Uncaught error', {
      source: event.filename,
      line: event.lineno,
      column: event.colno,
      url: window.location.href,
    });
  });
  window.addEventListener('unhandledrejection', (event) => {
    logger.error('frontend.promise', 'Unhandled promise rejection', {
      ...errorContext(event.reason),
      url: window.location.href,
    });
  });
}
