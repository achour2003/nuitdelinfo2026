import type { Breadcrumb, IssueDetail, LogEntry } from '../../../shared/types';

/**
 * Turns an issue into a ready-to-paste ticket for the dev team (Markdown).
 * The défi asks the admin to be able to "hand the problem over to the developers":
 * this is the hand-over, with everything they need and nothing they have to dig for.
 */
export function issueReport(issue: IssueDetail, consoleUrl?: string): string {
  const latest = issue.occurrences[0];
  const lines = [
    `## [${issue.component}] ${issue.title}`,
    '',
    `| | |`,
    `|---|---|`,
    `| Status | ${issue.status}${issue.regressed ? ' (regression: it came back after being resolved)' : ''} |`,
    `| Level | ${issue.level} |`,
    `| Occurrences | ${issue.count} in ${issue.sessions} session(s) |`,
    `| First seen | ${issue.firstSeen} |`,
    `| Last seen | ${issue.lastSeen} |`,
    `| Fingerprint | \`${issue.fingerprint}\` |`,
    `| Owner | ${issue.diagnosis.owner} |`,
    '',
    '### Probable cause',
    `${issue.diagnosis.cause} _(rule \`${issue.diagnosis.ruleId}\`, confidence ${issue.diagnosis.confidence})_`,
    '',
    '### Next action',
    issue.diagnosis.action,
  ];

  if (issue.note) lines.push('', '### Admin note', issue.note);
  if (latest) lines.push('', ...latestSection(latest));
  if (consoleUrl) lines.push('', `[Open in Chronoscope](${consoleUrl}#issue=${issue.fingerprint})`);
  return `${lines.join('\n')}\n`;
}

function latestSection(entry: LogEntry): string[] {
  const { breadcrumbs, stack, error, ...rest } = (entry.context ?? {}) as Record<string, unknown> & {
    breadcrumbs?: Breadcrumb[];
    stack?: string;
    error?: { stack?: string };
  };
  const trace = stack ?? error?.stack;
  const lines = ['### Latest occurrence', `- Time: ${entry.timestamp}`, `- Message: ${entry.message}`];
  if (entry.requestId) lines.push(`- Request id: \`${entry.requestId}\``);
  if (entry.sessionId) lines.push(`- Session id: \`${entry.sessionId}\``);
  if (breadcrumbs?.length) {
    lines.push('', '### What the user did just before (times in UTC)');
    for (const crumb of breadcrumbs.slice(-10)) lines.push(`1. \`${crumb.at.slice(11, 19)}\` ${crumb.type}: ${crumb.message}`);
  }
  if (trace) lines.push('', '### Stack', '```', trace, '```');
  const extra = { ...rest, ...(error && !stack ? { error: { ...error, stack: undefined } } : {}) };
  if (Object.keys(extra).length) lines.push('', '### Context', '```json', JSON.stringify(extra, null, 2), '```');
  return lines;
}
