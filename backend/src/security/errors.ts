const production = process.env.NODE_ENV === 'production';

/**
 * Preserve useful diagnostics locally while preventing database/provider
 * details from being returned by production APIs.
 */
export function publicErrorMessage(
  error: unknown,
  fallback: string,
) {
  if (production) return fallback;
  return error instanceof Error ? error.message : fallback;
}

