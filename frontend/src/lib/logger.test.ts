import { afterEach, describe, expect, it, vi } from 'vitest';
import { clearPendingLogs, errorContext, log, logger, pendingLogs, setLogTransport, type LogEntry } from './logger';

const flush = () => new Promise((r) => setTimeout(r, 0));

describe('frontend logger (défi D)', () => {
  afterEach(() => {
    clearPendingLogs();
    vi.restoreAllMocks();
  });

  it('ships structured entries to the backend', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const sent: LogEntry[] = [];
    setLogTransport(async (e) => {
      sent.push(e);
    });
    const entry = log('error', 'frontend.test', 'Boom', { id: 1 });
    await flush();
    expect(sent[0]).toEqual(entry);
    expect(entry).toMatchObject({ level: 'error', component: 'frontend.test', message: 'Boom', context: { id: 1 } });
    expect(new Date(entry.timestamp).toString()).not.toBe('Invalid Date');
  });

  it('buffers entries while the backend is down and flushes them later', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    vi.spyOn(console, 'info').mockImplementation(() => undefined);
    setLogTransport(async () => {
      throw new Error('offline');
    });
    logger.warn('frontend.test', 'first');
    await flush();
    expect(pendingLogs()).toHaveLength(1);
    const sent: string[] = [];
    setLogTransport(async (e) => {
      sent.push(e.message);
    });
    logger.info('frontend.test', 'second');
    await flush();
    await flush();
    expect(sent).toEqual(['second', 'first']);
    expect(pendingLogs()).toHaveLength(0);
  });

  it('extracts useful context from errors', () => {
    expect(errorContext(new TypeError('bad'))).toMatchObject({ name: 'TypeError', error: 'bad' });
    expect(errorContext('plain')).toEqual({ error: 'plain' });
  });
});
