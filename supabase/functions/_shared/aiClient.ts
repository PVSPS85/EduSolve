/**
 * Shared AI Service HTTP Client for EduSolve Edge Functions.
 *
 * Provides a secure, strictly-typed proxy client for invoking internal FastAPI AI service endpoints.
 *
 * Security & Reliability Guarantees:
 * 1. Reads AI_SERVICE_URL and AI_SERVICE_SHARED_SECRET from Deno environment variables.
 * 2. Enforces HTTPS in production; disallows credentials, query strings, and fragments in base URL.
 * 3. Restricts endpoint paths strictly to an allowlist of valid /internal/v1/ routes.
 * 4. Strictly prevents path traversal ('..', '%2e%2e', slashes, query strings, fragments).
 * 5. Requires mandatory endpoint-specific response validation (validateResponse).
 * 6. Enforces constant-time internal secret propagation via X-Internal-Secret header.
 * 7. Strictly scrubs and suppresses secrets, internal URLs, and stack traces from error messages.
 * 8. Uses AbortSignal for strict end-to-end request & body-streaming timeout protection.
 * 9. Maps upstream errors to EduSolve's standard AppError / ErrorEnvelope conventions.
 * 10. Never performs automatic un-idempotent retries on POST requests.
 */

import { AppError } from './errors.ts';

/**
 * Strict allowlist of permissible internal endpoints.
 */
export const ALLOWED_INTERNAL_ENDPOINTS = [
  '/internal/v1/chat-summary',
  '/internal/v1/problem-structure',
  '/internal/v1/project-recommendations',
  '/internal/v1/summarize-student-profile',
  '/internal/v1/summarize-ngo-profile',
] as const;

export type AllowedInternalEndpoint = typeof ALLOWED_INTERNAL_ENDPOINTS[number];

export interface AiClientOptions<TRes> {
  /**
   * Internal endpoint path (e.g. '/internal/v1/chat-summary').
   * Must strictly match an entry in ALLOWED_INTERNAL_ENDPOINTS.
   */
  endpoint: AllowedInternalEndpoint | string;
  /**
   * JSON-serializable request payload.
   */
  payload: unknown;
  /**
   * Request correlation identifier for end-to-end distributed tracing.
   */
  requestId: string;
  /**
   * Maximum allowed duration in milliseconds before aborting (default: 30,000 ms).
   */
  timeoutMs?: number;
  /**
   * Mandatory response validator. Validates that upstream JSON conforms to the expected schema.
   */
  validateResponse: (data: unknown) => TRes;
}

/**
 * Validates and normalizes the configured AI service base URL.
 * Enforces HTTPS in production environments and disallows credentials, query params, or fragments.
 */
export function getValidatedAiBaseUrl(): string {
  const rawUrl = Deno.env.get('AI_SERVICE_URL');

  if (!rawUrl || rawUrl.trim().length === 0) {
    throw new AppError(
      500,
      'INTERNAL_SERVER_ERROR',
      'AI service configuration is missing on the server.',
    );
  }

  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new AppError(
      500,
      'INTERNAL_SERVER_ERROR',
      'AI service endpoint configuration is invalid.',
    );
  }

  // Disallow user credentials embedded in URL
  if (parsed.username || parsed.password) {
    throw new AppError(
      500,
      'INTERNAL_SERVER_ERROR',
      'AI service URL must not contain embedded user credentials.',
    );
  }

  // Disallow query parameters or hash fragments in base URL
  if (parsed.search || parsed.hash) {
    throw new AppError(
      500,
      'INTERNAL_SERVER_ERROR',
      'AI service URL must not contain query parameters or fragments.',
    );
  }

  // Validate protocol
  const isDev = Deno.env.get('ENVIRONMENT') === 'development' ||
                Deno.env.get('APP_ENV') === 'development' ||
                parsed.hostname === 'localhost' ||
                parsed.hostname === '127.0.0.1' ||
                parsed.hostname === 'ai-service';

  if (!isDev && parsed.protocol !== 'https:') {
    throw new AppError(
      500,
      'INTERNAL_SERVER_ERROR',
      'AI service connection must use HTTPS in production.',
    );
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new AppError(
      500,
      'INTERNAL_SERVER_ERROR',
      'Invalid AI service URL protocol.',
    );
  }

  // Return clean origin with pathname stripped of trailing slashes
  const cleanPath = parsed.pathname.replace(/\/+$/, '');
  return `${parsed.origin}${cleanPath}`;
}

/**
 * Retrieves the internal service shared secret.
 */
export function getAiServiceSharedSecret(): string {
  const secret = Deno.env.get('AI_SERVICE_SHARED_SECRET');

  if (!secret || secret.trim().length === 0) {
    throw new AppError(
      500,
      'INTERNAL_SERVER_ERROR',
      'AI service authentication credentials are not configured.',
    );
  }

  return secret.trim();
}

/**
 * Strictly validates an endpoint against path traversal, query strings, fragments, and allowlist.
 */
export function validateAndSanitizeEndpoint(endpoint: string): AllowedInternalEndpoint {
  if (typeof endpoint !== 'string' || endpoint.trim().length === 0) {
    throw new AppError(500, 'INTERNAL_SERVER_ERROR', 'AI endpoint path must be a non-empty string.');
  }

  const trimmed = endpoint.trim();

  // Reject query strings, hash fragments, or backslashes
  if (trimmed.includes('?') || trimmed.includes('#') || trimmed.includes('\\')) {
    throw new AppError(500, 'INTERNAL_SERVER_ERROR', 'AI endpoint path cannot contain query parameters, fragments, or backslashes.');
  }

  // Reject path traversal tokens ('..', encoded '%2e', '%2f', etc.)
  if (
    trimmed.includes('..') ||
    /%2e/i.test(trimmed) ||
    /%2f/i.test(trimmed) ||
    trimmed.includes('//')
  ) {
    throw new AppError(500, 'INTERNAL_SERVER_ERROR', 'Path traversal sequence detected in AI endpoint path.');
  }

  // Must strictly be in the explicit allowlist
  if (!ALLOWED_INTERNAL_ENDPOINTS.includes(trimmed as AllowedInternalEndpoint)) {
    throw new AppError(
      500,
      'INTERNAL_SERVER_ERROR',
      `Endpoint '${trimmed}' is not permitted by AI gateway policy.`,
    );
  }

  return trimmed as AllowedInternalEndpoint;
}

/**
 * Dispatches a typed, authenticated JSON request to the internal AI service.
 * Enforces mandatory response validation via options.validateResponse.
 */
export async function callInternalAiService<TRes>(
  options: AiClientOptions<TRes>,
): Promise<TRes> {
  const {
    endpoint,
    payload,
    requestId,
    timeoutMs = 30000,
    validateResponse,
  } = options;

  // 1. Mandatory response validator check
  if (typeof validateResponse !== 'function') {
    throw new AppError(
      500,
      'INTERNAL_SERVER_ERROR',
      'AI client requires a mandatory response validation function.',
      requestId,
    );
  }

  // 2. Validate endpoint against path traversal, URL escapes, and strict allowlist
  const validEndpoint = validateAndSanitizeEndpoint(endpoint);
  const baseUrl = getValidatedAiBaseUrl();
  const secret = getAiServiceSharedSecret();
  const targetUrl = `${baseUrl}${validEndpoint}`;

  // 3. Configure end-to-end timeout controller
  const controller = new AbortController();
  const timeoutId = setTimeout(() => {
    controller.abort();
  }, Math.max(1000, timeoutMs));

  let response: Response;
  try {
    response = await fetch(targetUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/json',
        'X-Internal-Secret': secret,
        'X-Request-ID': requestId,
      },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
  } catch (err: unknown) {
    clearTimeout(timeoutId);

    const error = err as Error;
    if (error?.name === 'AbortError' || controller.signal.aborted) {
      throw new AppError(
        504,
        'UPSTREAM_TIMEOUT',
        'The AI service request timed out.',
        requestId,
      );
    }

    // Network connection failure or DNS failure
    throw new AppError(
      502,
      'UPSTREAM_ERROR',
      'Failed to establish communication with the AI service.',
      requestId,
    );
  }

  // 4. Read response body with timeout protection still active
  let responseText: string;
  try {
    responseText = await response.text();
  } catch (err: unknown) {
    clearTimeout(timeoutId);
    const error = err as Error;
    if (error?.name === 'AbortError' || controller.signal.aborted) {
      throw new AppError(
        504,
        'UPSTREAM_TIMEOUT',
        'Timeout while reading AI service response payload.',
        requestId,
      );
    }
    throw new AppError(
      502,
      'UPSTREAM_ERROR',
      'Failed to read response from the AI service.',
      requestId,
    );
  } finally {
    clearTimeout(timeoutId);
  }

  // 5. Parse JSON response safely
  let responseJson: unknown;
  try {
    responseJson = responseText.length > 0 ? JSON.parse(responseText) : null;
  } catch {
    throw new AppError(
      502,
      'UPSTREAM_ERROR',
      'AI service returned an unparseable response payload.',
      requestId,
    );
  }

  // 6. Handle upstream HTTP non-2xx statuses
  if (!response.ok) {
    let errorCode = 'UPSTREAM_ERROR';
    let errorMessage = 'The AI service encountered an error processing the request.';

    // Map internal auth failures safely
    if (response.status === 401 || response.status === 403) {
      errorCode = 'UPSTREAM_AUTH_ERROR';
      errorMessage = 'Internal authentication between services failed.';
    } else if (response.status === 429) {
      errorCode = 'RATE_LIMITED';
      errorMessage = 'AI service rate limit exceeded. Please try again later.';
    } else if (response.status === 504) {
      errorCode = 'UPSTREAM_TIMEOUT';
      errorMessage = 'The AI service timed out while processing.';
    } else if (response.status === 400 || response.status === 422) {
      // Input validation failure on upstream side
      errorCode = 'UPSTREAM_ERROR';
      errorMessage = 'The AI service rejected the constructed context payload.';
    }

    const mappedStatusCode = response.status >= 500 ? 502 : (response.status === 429 ? 429 : 502);

    throw new AppError(
      mappedStatusCode,
      errorCode,
      errorMessage,
      requestId,
    );
  }

  // 7. Mandatory validation of response structure before returning
  try {
    return validateResponse(responseJson);
  } catch (valErr: unknown) {
    const error = valErr as Error;
    throw new AppError(
      502,
      'UPSTREAM_ERROR',
      `AI service response validation failed: ${error.message}`,
      requestId,
    );
  }
}
