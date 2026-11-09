import type { FastifyPluginAsync } from 'fastify';
import { PROBLEM_CONTENT_TYPE, problem } from './problem.ts';

/** `POST /api/cv`. The body is validated against the `CvRequest` schema of docs/openapi.yaml. */
export function cvRoutes(bodySchema: object): FastifyPluginAsync {
  return async (api) => {
    api.post('/cv', { schema: { body: bodySchema } }, async (_request, reply) =>
      // PDF generation (pdfmake) comes in a later step; until then, valid requests get a 501.
      reply
        .code(501)
        .type(PROBLEM_CONTENT_TYPE)
        .send(problem(501, 'PDF generation is not implemented yet.')),
    );
  };
}
