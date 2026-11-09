import type { FastifyPluginAsync } from 'fastify';
import { checkImage, type ImageContentType, MAX_IMAGE_BYTES } from './image.ts';
import { PROBLEM_CONTENT_TYPE, problem } from './problem.ts';
import type { RateLimitConfig } from './rate-limit.ts';

interface CvBody {
  basics: { photo?: { contentType: ImageContentType; data: string } };
}

const IMAGE_MESSAGES = {
  'invalid-base64': 'must be valid standard base64 without the "data:" prefix',
  'content-mismatch': 'does not match the declared content type',
} as const;

/** `POST /api/cv`. The body is validated against the `CvRequest` schema of docs/openapi.yaml. */
export function cvRoutes(bodySchema: object, limit: RateLimitConfig | false): FastifyPluginAsync {
  return async (api) => {
    api.post<{ Body: CvBody }>(
      '/cv',
      {
        schema: { body: bodySchema },
        // Rejected in onRequest, i.e. before the (up to 3 MB) body is read.
        ...(limit ? { config: { rateLimit: { max: limit.max, timeWindow: limit.timeWindowMs } } } : {}),
        // Runs after schema validation: checks that the image bytes are what the JSON claims.
        preHandler: async (request, reply) => {
          const photo = request.body.basics.photo;
          if (!photo) return;

          const check = checkImage(photo.contentType, photo.data);
          if (check.ok) return;

          if (check.reason === 'too-large') {
            const limit = `${MAX_IMAGE_BYTES / (1024 * 1024)} MB`;
            return reply
              .code(413)
              .type(PROBLEM_CONTENT_TYPE)
              .send(problem(413, `The image exceeds the ${limit} limit.`));
          }
          return reply
            .code(400)
            .type(PROBLEM_CONTENT_TYPE)
            .send(
              problem(400, 'The image is not valid.', [
                { path: 'basics.photo.data', message: IMAGE_MESSAGES[check.reason] },
              ]),
            );
        },
      },
      async (_request, reply) =>
        // PDF generation (pdfmake) comes in a later step; until then, valid requests get a 501.
        reply
          .code(501)
          .type(PROBLEM_CONTENT_TYPE)
          .send(problem(501, 'PDF generation is not implemented yet.')),
    );
  };
}
