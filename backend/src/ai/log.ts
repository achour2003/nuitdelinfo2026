import type { LogComponent } from '../../../shared/types';

type Context = Record<string, unknown>;

/** Every companion log line carries this component (see LOG_COMPONENTS in shared/types.ts). */
export const AI_COMPONENT: LogComponent = 'backend.ai';

/**
 * The logging the companion needs. It has the same `info`/`warn` signature as the
 * backend Logger (défi D), so that logger can be passed in as is once it is merged.
 */
export interface AiLogger {
  info(component: LogComponent, message: string, context?: Context): unknown;
  warn(component: LogComponent, message: string, context?: Context): unknown;
}

function line(level: 'info' | 'warn', component: LogComponent, msg: string, context?: Context): string {
  return JSON.stringify({ time: new Date().toISOString(), level, component, msg, ...(context ? { context } : {}) });
}

/** One JSON line per event on stdout, with a text level (docs/devops.md §5): Loki reads it. */
export const stdoutLogger: AiLogger = {
  info: (component, message, context) => console.log(line('info', component, message, context)),
  warn: (component, message, context) => console.warn(line('warn', component, message, context)),
};
