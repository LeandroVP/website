import type { FastifyError, FastifyInstance } from 'fastify';
import { STATUS_CODES } from 'node:http';
import { MAX_BODY_BYTES } from './limits.ts';

export const PROBLEM_CONTENT_TYPE = 'application/problem+json';
const MAX_REPORTED_ERRORS = 20;

/** Error body in RFC 9457 format (`Problem` in docs/openapi.yaml). */
export interface Problem {
  type: string;
  title: string;
  status: number;
  detail?: string;
  errors?: { path: string; message: string }[];
}

export function problem(status: number, detail?: string, errors?: Problem['errors']): Problem {
  return {
    type: 'about:blank',
    title: STATUS_CODES[status] ?? 'Error',
    status,
    ...(detail ? { detail } : {}),
    ...(errors?.length ? { errors } : {}),
  };
}

interface AjvError {
  instancePath: string;
  message?: string;
  keyword: string;
  params: { missingProperty?: string; additionalProperty?: string };
}

/** `/work/0/name` -> `work.0.name`, adding the missing/extra property when there is one. */
function toPath(error: AjvError): string {
  const segments = error.instancePath.split('/').filter(Boolean);
  const extra = error.params.missingProperty ?? error.params.additionalProperty;
  if (extra) segments.push(extra);
  return segments.join('.');
}

function describe(error: AjvError): string {
  if (error.keyword === 'additionalProperties') return 'is not allowed';
  return error.message ?? 'is invalid';
}

/** Fixed, safe messages. They never include request content. */
function detailFor(error: FastifyError): string | undefined {
  switch (error.code) {
    case 'FST_ERR_CTP_BODY_TOO_LARGE':
      return `The request body exceeds the ${MAX_BODY_BYTES / (1024 * 1024)} MB limit.`;
    case 'FST_ERR_CTP_INVALID_MEDIA_TYPE':
      return 'The Content-Type must be application/json.';
    case 'FST_ERR_CTP_EMPTY_JSON_BODY':
      return 'The request body is empty.';
    default:
      if (error.statusCode === 429) return 'Too many requests. Try again later.';
      return error.statusCode === 400 ? 'The request body is not valid JSON.' : undefined;
  }
}

/**
 * Turns every error into `application/problem+json`. Privacy: request contents (CV data) must not end
 * up in responses or logs, so error messages from parsers are never forwarded or logged as-is.
 */
export function registerProblemHandlers(app: FastifyInstance): void {
  app.setErrorHandler((error: FastifyError, request, reply) => {
    if (error.validation) {
      request.log.warn({ code: 'VALIDATION', count: error.validation.length }, 'invalid request');
      const validation = error.validation as unknown as AjvError[];

      // An over-long image string is a size problem (413), not a malformed field.
      if (validation.some((e) => e.keyword === 'maxLength' && e.instancePath === '/basics/photo/data')) {
        return reply.code(413).type(PROBLEM_CONTENT_TYPE).send(problem(413, 'The image exceeds the 2 MB limit.'));
      }

      const errors = validation
        .slice(0, MAX_REPORTED_ERRORS)
        .map((e) => ({ path: toPath(e), message: describe(e) }));
      return reply
        .code(400)
        .type(PROBLEM_CONTENT_TYPE)
        .send(problem(400, 'The request does not match the schema.', errors));
    }

    const status = error.statusCode ?? 500;
    if (status >= 500) {
      request.log.error({ err: { code: error.code, name: error.name } }, 'unexpected error');
      return reply.code(500).type(PROBLEM_CONTENT_TYPE).send(problem(500));
    }

    request.log.warn({ code: error.code, status }, 'request rejected');
    return reply.code(status).type(PROBLEM_CONTENT_TYPE).send(problem(status, detailFor(error)));
  });

  app.setNotFoundHandler((_request, reply) =>
    reply.code(404).type(PROBLEM_CONTENT_TYPE).send(problem(404)),
  );
}
