import type { LogEntry, NewLogEntry } from '../../../shared/types';
import type { Database } from '../db/database';
import { fingerprintOf } from './fingerprint';
import { IssueStore, type UpsertResult } from './issueStore';
import { LogStore } from './logStore';
import { redactText, redactValue } from './redact';

export interface RecordedEvent {
  entry: LogEntry;
  issue?: UpsertResult;
}

type Listener = (event: RecordedEvent) => void;

/**
 * The ingest pipeline. Every entry, from the backend or the browser, goes:
 * redact secrets → fingerprint (warn/error) → store → group into an issue → notify live viewers.
 */
export class LogService {
  readonly logs: LogStore;
  readonly issues: IssueStore;
  private readonly listeners = new Set<Listener>();

  constructor(
    private readonly db: Database,
    readonly now: () => Date = () => new Date(),
  ) {
    this.logs = new LogStore(db);
    this.issues = new IssueStore(db, this.logs);
  }

  /** `at` lets the demo seed write history; normal callers leave it out. */
  record(input: NewLogEntry, at: Date = this.now()): RecordedEvent {
    const context = input.context ? (redactValue(input.context) as Record<string, unknown>) : undefined;
    const message = redactText(input.message);
    const fingerprint =
      input.level === 'info' ? undefined : fingerprintOf({ component: input.component, message, context });
    const timestamp = at.toISOString();

    const event = this.db.transaction((): RecordedEvent => {
      const entry = this.logs.insert({ ...input, message, context, timestamp, fingerprint });
      const issue = fingerprint
        ? this.issues.record({ fingerprint, component: input.component, level: input.level, message, timestamp })
        : undefined;
      return issue ? { entry, issue } : { entry };
    });

    for (const listener of this.listeners) {
      try {
        listener(event);
      } catch {
        // A broken live viewer must never break logging.
      }
    }
    return event;
  }

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  get subscriberCount(): number {
    return this.listeners.size;
  }
}
