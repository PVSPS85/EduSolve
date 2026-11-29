/**
 * Supabase Client Factories for EduSolve Edge Functions.
 *
 * Implements two distinct client models:
 * 1. User-scoped client: Passes caller JWT to PostgREST/Storage, fully enforcing RLS.
 * 2. Service-role client: Uses service-role secret for internal, trusted tasks only.
 *
 * Credentials are read dynamically from runtime environment variables.
 */

import {
  createClient,
  SupabaseClient,
} from 'https://esm.sh/@supabase/supabase-js@2.39.8';
import { AppError } from './errors.ts';

export function getSupabaseEnv(): { supabaseUrl: string; anonKey: string; serviceRoleKey: string } {
  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY');
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');

  if (!supabaseUrl) {
    throw new AppError(
      500,
      'INTERNAL_SERVER_ERROR',
      'Missing SUPABASE_URL environment configuration.',
    );
  }

  if (!anonKey) {
    throw new AppError(
      500,
      'INTERNAL_SERVER_ERROR',
      'Missing SUPABASE_ANON_KEY environment configuration.',
    );
  }

  return {
    supabaseUrl,
    anonKey,
    serviceRoleKey: serviceRoleKey ?? '',
  };
}

/**
 * Creates an authenticated Supabase client scoped to the calling user.
 * Forwards the caller's JWT Authorization header so PostgREST enforces Row-Level Security (RLS).
 */
export function createUserClient(req: Request): SupabaseClient {
  const { supabaseUrl, anonKey } = getSupabaseEnv();
  const authHeader = req.headers.get('Authorization') ?? req.headers.get('authorization');

  if (!authHeader) {
    throw new AppError(
      401,
      'UNAUTHORIZED',
      'Missing Authorization header on user-scoped client initialization.',
    );
  }

  return createClient(supabaseUrl, anonKey, {
    global: {
      headers: {
        Authorization: authHeader,
      },
    },
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
}

/**
 * Creates a privileged service-role Supabase client.
 *
 * CAUTION: Bypasses Row-Level Security (RLS).
 * Only use for strictly authorized operations such as:
 * - Internal webhook persistence (e.g. Resend, GitHub)
 * - Fetching scrubbed profile context to pass to the private AI service
 * - Asynchronous background administrative tasks
 *
 * Handlers using this client MUST explicitly perform caller identity & access checks.
 */
export function createServiceRoleClient(): SupabaseClient {
  const { supabaseUrl, serviceRoleKey } = getSupabaseEnv();

  if (!serviceRoleKey) {
    throw new AppError(
      500,
      'INTERNAL_SERVER_ERROR',
      'Missing SUPABASE_SERVICE_ROLE_KEY environment configuration.',
    );
  }

  return createClient(supabaseUrl, serviceRoleKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
}
