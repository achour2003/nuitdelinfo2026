import type { LogEntry, NewLogEntry } from '../../../shared/types';
import type { Database } from '../db/database';
import { LogStore } from './logStore';

export interface RecordedEvent {
  entry: LogEntry;
}

type Listener = (event: RecordedEvent) => void;

/**
 * The ingest pipeline. Every entry, from the backend or the browser, is stored with
 * the server's time, then handed to live listeners (stdout for Loki, metrics).
 */
export class LogService {
  readonly logs: LogStore;
  private readonly listeners = new Set<Listener>();

  constructor(
    db: Database,
    readonly now: () => Date = () => new Date(),
  ) {
    this.logs = new LogStore(db);
  }

  /** `at` lets the demo seed write history; normal callers leave it out. */
  record(input: NewLogEntry, at: Date = this.now()): RecordedEvent {
    const event = { entry: this.logs.insert({ ...input, timestamp: at.toISOString() }) };
    for (const listener of this.listeners) {
      try {
        listener(event);
      } catch {
        // A broken listener must never break logging.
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
