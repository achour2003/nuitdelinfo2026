import type { FastifyInstance } from 'fastify';
import {
  ISSUE_STATUSES,
  LOG_COMPONENTS,
  type IssueStatus,
  type IssueUpdate,
  type LogComponent,
} from '../../../shared/types';
import { adminGuard, type AdminAccess } from '../http/correlation';
import type { Logger } from '../logging/logger';
import type { LogService } from '../logging/logService';
import { issueReport } from '../logging/report';

const fingerprintParams = {
  type: 'object',
  properties: { fingerprint: { type: 'string', pattern: '^[0-9a-f]{12}$' } },
} as const;

export interface IssueRoutesOptions extends AdminAccess {
  service: LogService;
  logger: Logger;
}

/** Triage of grouped errors: list, inspect, acknowledge/resolve, export a ticket. */
export async function issueRoutes(app: FastifyInstance, options: IssueRoutesOptions) {
  const { service, logger } = options;
  app.addHook('preHandler', adminGuard(options));

  app.get<{ Querystring: { status?: IssueStatus; component?: LogComponent; hours?: number; limit?: number } }>(
    '/issues',
    {
      schema: {
        querystring: {
          type: 'object',
          properties: {
            status: { type: 'string', enum: [...ISSUE_STATUSES] },
            component: { type: 'string', enum: [...LOG_COMPONENTS] },
            hours: { type: 'integer', minimum: 1, maximum: 24 * 90 },
            limit: { type: 'integer', minimum: 1, maximum: 500 },
            token: { type: 'string' },
          },
        },
      },
    },
    async (request) => {
      const { hours, ...filter } = request.query;
      const since = hours ? new Date(service.now().getTime() - hours * 3_600_000).toISOString() : undefined;
      return service.issues.list({ ...filter, since });
    },
  );

  app.get<{ Params: { fingerprint: string } }>(
    '/issues/:fingerprint',
    { schema: { params: fingerprintParams } },
    async (request, reply) =>
      service.issues.detail(request.params.fingerprint, service.now()) ??
      reply.status(404).send({ error: 'Unknown issue' }),
  );

  app.patch<{ Params: { fingerprint: string }; Body: IssueUpdate }>(
    '/issues/:fingerprint',
    {
      schema: {
        params: fingerprintParams,
        body: {
          type: 'object',
          additionalProperties: false,
          minProperties: 1,
          properties: {
            status: { type: 'string', enum: [...ISSUE_STATUSES] },
            note: { type: 'string', maxLength: 2000 },
          },
        },
      },
    },
    async (request, reply) => {
      const { fingerprint } = request.params;
      const updated = service.issues.update(fingerprint, request.body, service.now());
      if (!updated) return reply.status(404).send({ error: 'Unknown issue' });
      if (request.body.status) {
        // Audit trail: who closed what, and when, is itself useful at 10:30.
        logger.info('backend.http', `Issue ${fingerprint} marked ${request.body.status}`, {
          fingerprint,
          title: updated.title,
        });
      }
      return updated;
    },
  );

  app.get<{ Params: { fingerprint: string }; Querystring: { consoleUrl?: string } }>(
    '/issues/:fingerprint/report',
    {
      schema: {
        params: fingerprintParams,
        querystring: { type: 'object', properties: { consoleUrl: { type: 'string', maxLength: 300 }, token: { type: 'string' } } },
      },
    },
    async (request, reply) => {
      const detail = service.issues.detail(request.params.fingerprint, service.now());
      if (!detail) return reply.status(404).send({ error: 'Unknown issue' });
      // Behind the proxy only the browser knows the public address (/api prefix included): it may tell us.
      const consoleUrl = consoleLink(request.query.consoleUrl) ?? `${request.protocol}://${request.host}/admin/`;
      return reply.type('text/markdown; charset=utf-8').send(issueReport(detail, consoleUrl));
    },
  );
}

/** A console address the browser sent, kept only if it really is an http(s) link to a Chronoscope page. */
export function consoleLink(raw: string | undefined): string | undefined {
  if (!raw) return undefined;
  try {
    const url = new URL(raw);
    const isConsole = /\/admin\/(logs)?$/.test(url.pathname);
    return (url.protocol === 'https:' || url.protocol === 'http:') && isConsole ? `${url.origin}${url.pathname}` : undefined;
  } catch {
    return undefined;
  }
}
