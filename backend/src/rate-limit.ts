export interface RateLimitConfig {
  /** Maximum requests per client IP in each window. */
  max: number;
  /** Window length in milliseconds. */
  timeWindowMs: number;
}

const DEFAULT_MAX = 10;
const DEFAULT_WINDOW_SECONDS = 60;

function positiveInt(name: string, raw: string | undefined, fallback: number): number {
  if (raw === undefined || raw === '') return fallback;
  const value = Number(raw);
  if (!Number.isInteger(value) || value < 1) {
    throw new Error(`${name} must be a positive integer, got "${raw}"`);
  }
  return value;
}

/**
 * Rate limit for the public CV endpoint, configurable through the environment:
 * `RATE_LIMIT_MAX` (default 10) requests per `RATE_LIMIT_WINDOW_SECONDS` (default 60) per client IP.
 */
export function rateLimitFromEnv(env: NodeJS.ProcessEnv = process.env): RateLimitConfig {
  return {
    max: positiveInt('RATE_LIMIT_MAX', env['RATE_LIMIT_MAX'], DEFAULT_MAX),
    timeWindowMs:
      positiveInt('RATE_LIMIT_WINDOW_SECONDS', env['RATE_LIMIT_WINDOW_SECONDS'], DEFAULT_WINDOW_SECONDS) * 1000,
  };
}
