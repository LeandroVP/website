import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dereference } from '@apidevtools/json-schema-ref-parser';
import { parse } from 'yaml';

/** docs/openapi.yaml, relative to both src/ and dist/ (they are siblings inside backend/). */
const DEFAULT_OPENAPI_PATH = fileURLToPath(new URL('../../docs/openapi.yaml', import.meta.url));

interface OpenApiDocument {
  components?: { schemas?: Record<string, object> };
}

/**
 * Loads a component schema from the OpenAPI contract with every `$ref` resolved, so it can be used
 * directly as a Fastify/Ajv schema. The contract is the single source of truth for validation.
 */
export async function loadSchema(
  name: string,
  path: string = process.env['OPENAPI_PATH'] ?? DEFAULT_OPENAPI_PATH,
): Promise<object> {
  const document = parse(await readFile(path, 'utf8')) as OpenApiDocument;
  const resolved = (await dereference(document)) as OpenApiDocument;
  const schema = resolved.components?.schemas?.[name];
  if (!schema) {
    throw new Error(`Schema "${name}" not found in ${path}`);
  }
  return schema;
}
