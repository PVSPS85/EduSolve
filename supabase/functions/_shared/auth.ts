/**
 * Authentication and identity extraction utilities for EduSolve Edge Functions.
 *
 * Verifies Supabase Auth JWTs and extracts authenticated caller identity (auth.uid()).
 * Never trusts caller identity from request bodies or URL parameters.
 */

import { User } from 'https://esm.sh/@supabase/supabase-js@2.39.8';
import { AppError } from './errors.ts';
import { createUserClient } from './supabaseClient.ts';

export interface AuthenticatedUser {
  id: string;
  email?: string;
  role?: string;
  user_metadata: Record<string, unknown>;
  raw_user: User;
}

/**
 * Extracts and validates the current authenticated user from the request's Supabase JWT.
 *
 * Validates the token against the Supabase Auth service (GoTrue) using the user client.
 * Throws AppError(401, 'UNAUTHORIZED') if the header is missing, malformed, or the session is invalid/expired.
 */
export async function requireAuth(req: Request): Promise<AuthenticatedUser> {
  const authHeader = req.headers.get('Authorization') ?? req.headers.get('authorization');

  if (!authHeader) {
    throw new AppError(
      401,
      'UNAUTHORIZED',
      'Missing Authorization header. Bearer token required.',
    );
  }

  const parts = authHeader.trim().split(' ');
  if (parts.length !== 2 || parts[0].toLowerCase() !== 'bearer') {
    throw new AppError(
      401,
      'UNAUTHORIZED',
      'Invalid Authorization header format. Expected Bearer token.',
    );
  }

  const token = parts[1];
  if (!token || token.trim().length === 0) {
    throw new AppError(
      401,
      'UNAUTHORIZED',
      'Empty Bearer token provided.',
    );
  }

  const userClient = createUserClient(req);

  // Authenticate token with Supabase Auth
  const { data: { user }, error } = await userClient.auth.getUser();

  if (error || !user) {
    throw new AppError(
      401,
      'UNAUTHORIZED',
      error?.message || 'Authentication token is invalid or has expired.',
    );
  }

  return {
    id: user.id,
    email: user.email,
    role: user.role,
    user_metadata: user.user_metadata ?? {},
    raw_user: user,
  };
}

/**
 * Validates the internal service-to-service shared secret.
 * Used exclusively for internal handshakes between Edge Functions and the private AI service.
 */
export function requireInternalSecret(req: Request): boolean {
  const expectedSecret = Deno.env.get('AI_SERVICE_SHARED_SECRET');

  if (!expectedSecret || expectedSecret.trim().length === 0) {
    throw new AppError(
      500,
      'INTERNAL_SERVER_ERROR',
      'AI_SERVICE_SHARED_SECRET is not configured.',
    );
  }

  const headerSecret = req.headers.get('X-Internal-Secret') ?? req.headers.get('x-internal-secret');

  if (!headerSecret || headerSecret.trim() !== expectedSecret.trim()) {
    throw new AppError(
      401,
      'UNAUTHORIZED',
      'Invalid or missing internal service secret.',
    );
  }

  return true;
}
