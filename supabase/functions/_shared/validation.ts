/**
 * Request validation utilities for EduSolve Supabase Edge Functions.
 *
 * Uses Zod (via esm.sh) for declarative, runtime schema validation.
 * Compatible with Deno and Supabase Edge Function runtimes.
 */

import { z, ZodError, ZodSchema } from 'https://esm.sh/zod@3.22.4';
import { AppError } from './errors.ts';

// Re-export z and Zod types for consuming functions
export { z, ZodError };
export type { ZodSchema };

/**
 * Safely parses and validates an incoming JSON request body against a Zod schema.
 * Throws AppError(400, 'BAD_REQUEST') with structured validation details if invalid.
 */
export async function validateRequestBody<T>(req: Request, schema: ZodSchema<T>): Promise<T> {
  let bodyJson: unknown;

  try {
    const rawText = await req.text();
    if (!rawText || rawText.trim().length === 0) {
      throw new AppError(400, 'BAD_REQUEST', 'Request body cannot be empty.');
    }
    bodyJson = JSON.parse(rawText);
  } catch (err) {
    if (err instanceof AppError) {
      throw err;
    }
    throw new AppError(400, 'BAD_REQUEST', 'Invalid JSON syntax in request body.');
  }

  const result = schema.safeParse(bodyJson);

  if (!result.success) {
    const formattedErrors = result.error.errors.map((e) => ({
      path: e.path.join('.'),
      message: e.message,
    }));

    const errorSummary = formattedErrors
      .map((e) => (e.path ? `${e.path}: ${e.message}` : e.message))
      .join('; ');

    throw new AppError(
      400,
      'BAD_REQUEST',
      `Validation error: ${errorSummary}`,
    );
  }

  return result.data;
}

/**
 * Common schema primitives matching the EduSolve OpenAPI/PostgreSQL specifications.
 */
export const CommonSchemas = {
  // UUID v4 format
  uuid: z.string().uuid({ message: 'Must be a valid UUID v4' }),

  // Non-empty string
  nonEmptyString: (max = 255) =>
    z.string().trim().min(1, { message: 'Cannot be empty' }).max(max),

  // Optional string with max length
  optionalString: (max = 1000) =>
    z.string().trim().max(max).optional().nullable(),

  // Pagination limit
  paginationLimit: z.number().int().min(1).max(100).default(20),

  // Pagination offset
  paginationOffset: z.number().int().min(0).default(0),

  // ISO Date string (YYYY-MM-DD)
  dateString: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, {
    message: 'Must be a valid date in YYYY-MM-DD format',
  }),
};
