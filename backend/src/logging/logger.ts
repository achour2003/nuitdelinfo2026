import type { LogComponent, LogEntry, LogLevel } from '../../../shared/types';
import type { LogStore } from './logStore';

type Context = Record<string, unknown>;

/**
 * The one logger every backend module uses (défi D).
 * It never throws: if the store fails, the entry still reaches the console,
 * so a broken database cannot hide its own errors.
 */
export class Logger {
  constructor(
    private readonly store: LogStore,
    private readonly fallback: Pick<Console, 'error'> = console,
  ) {}

  error(component: LogComponent, message: string, context?: Context): LogEntry | undefined {
    return this.write('error', component, message, context);
  }

  warn(component: LogComponent, message: string, context?: Context): LogEntry | undefined {
    return this.write('warn', component, message, context);
  }

  info(component: LogComponent, message: string, context?: Context): LogEntry | undefined {
    return this.write('info', component, message, context);
  }

  private write(
    level: LogLevel,
    component: LogComponent,
    message: string,
    context?: Context,
  ): LogEntry | undefined {
    try {
      return this.store.insert({ level, component, message, context });
    } catch (storeError) {
      this.fallback.error('[logger] could not store log entry', {
        entry: { level, component, message, context },
        storeError: describeError(storeError),
      });
      return undefined;
    }
  }
}

/** Turns anything thrown into plain, JSON-safe diagnostic data. */
export function describeError(error: unknown): Context {
  if (error instanceof Error) {
    return {
      name: error.name,
      message: error.message,
      stack: error.stack?.split('\n').slice(0, 8).join('\n'),
    };
  }
  return { message: String(error) };
}
