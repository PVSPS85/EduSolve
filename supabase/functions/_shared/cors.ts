/**
 * Centralized CORS configuration and preflight handling for EduSolve Supabase Edge Functions.
 *
 * Prevents wildcard origin usage in production while supporting allowed frontend clients.
 */

// Permitted origins for EduSolve web clients
const DEFAULT_ALLOWED_ORIGINS = [
  'http://localhost:5173',
  'http://127.0.0.1:5173',
  'https://edusolve.org',
  'https://www.edusolve.org',
  'https://app.edusolve.org',
];

/**
 * Resolves the appropriate Access-Control-Allow-Origin header based on incoming request
 * and configured environment variables.
 */
export function getAllowedOrigin(req: Request): string {
  const origin = req.headers.get('Origin') ?? req.headers.get('origin');
  const configuredOriginsEnv = Deno.env.get('ALLOWED_ORIGINS');

  const allowedOrigins = configuredOriginsEnv
    ? configuredOriginsEnv.split(',').map((o) => o.trim()).filter(Boolean)
    : DEFAULT_ALLOWED_ORIGINS;

  if (origin && allowedOrigins.includes(origin)) {
    return origin;
  }

  // Fallback to the first configured origin or null origin representation
  return allowedOrigins[0] ?? 'null';
}

/**
 * Returns standard CORS headers for an incoming request.
 */
export function getCorsHeaders(req: Request): Record<string, string> {
  return {
    'Access-Control-Allow-Origin': getAllowedOrigin(req),
    'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
    'Access-Control-Allow-Headers':
      'Authorization, X-Client-Info, Apikey, Content-Type, Accept, X-Internal-Secret, X-Request-ID',
    'Access-Control-Max-Age': '86400',
    'Vary': 'Origin',
  };
}

/**
 * Handles CORS preflight OPTIONS requests.
 * Returns a 204 No Content Response if the request method is OPTIONS.
 * Returns null if the request is not an OPTIONS request.
 */
export function handleCorsPreflight(req: Request): Response | null {
  if (req.method === 'OPTIONS') {
    return new Response(null, {
      status: 204,
      headers: getCorsHeaders(req),
    });
  }
  return null;
}
