import type { LogStats, StatsBucket } from '../../../shared/types';
import type { LogService } from './logService';

const HOUR_MS = 60 * 60 * 1000;

/** Short windows get fine buckets, long windows get hourly ones. */
export function bucketMinutesFor(hours: number): number {
  if (hours <= 6) return 5;
  if (hours <= 48) return 15;
  return 60;
}

/**
 * A bucket is a spike when its error count is at least `minErrors`
 * and well above the window's normal level (mean + 2 standard deviations).
 */
export function findSpikes(buckets: readonly StatsBucket[], minErrors = 3): string[] {
  if (buckets.length === 0) return [];
  const counts = buckets.map((b) => b.error);
  const mean = counts.reduce((sum, n) => sum + n, 0) / counts.length;
  const variance = counts.reduce((sum, n) => sum + (n - mean) ** 2, 0) / counts.length;
  const threshold = Math.max(minErrors, mean + 2 * Math.sqrt(variance));
  return buckets.filter((b) => b.error >= threshold).map((b) => b.start);
}

export function computeStats(service: LogService, hours: number, now: Date = service.now()): LogStats {
  const bucketMinutes = bucketMinutesFor(hours);
  const bucketMs = bucketMinutes * 60 * 1000;
  // Align on bucket boundaries so the timeline does not shift on every refresh.
  const to = new Date(Math.ceil(now.getTime() / bucketMs) * bucketMs);
  const from = new Date(to.getTime() - hours * HOUR_MS);
  const buckets = service.logs.buckets(from, to, bucketMinutes);
  return {
    from: from.toISOString(),
    to: to.toISOString(),
    bucketMinutes,
    buckets,
    spikes: findSpikes(buckets),
    components: service.logs.health(now),
    openIssues: service.issues.countOpen(),
  };
}
