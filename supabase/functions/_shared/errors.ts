/**
 * Standardized Error Handling conforming to the EduSolve ErrorEnvelope specification
 * defined in Tech/openapi.yaml.
 *
 * Schema:
 * {
 *   "error": {
 *     "code": "STRING",
 *     "message": "STRING",
 *     "request_id": "STRING | null"
 *   }
 * }
 */

import { getCorsHeaders } from './cors.ts';

export type ErrorCode =
  | 'BAD_REQUEST'
  | 'UNAUTHORIZED'
  | 'FORBIDDEN'
  | 'NOT_FOUND'
  | 'CONFLICT'
  | 'INVALID_STATE'
  | 'PAYLOAD_TOO_LARGE'
  | 'RATE_LIMITED'
  | 'INTERNAL_SERVER_ERROR'
  | 'UPSTREAM_ERROR'
  | 'SERVICE_UNAVAILABLE';

export interface ErrorDetail {
  code: ErrorCode | string;
  message: string;
  request_id?: string | null;
}

export interface ErrorEnvelope {
  error: ErrorDetail;
}

/**
 * Application error class carrying standard HTTP status and machine-readable error code.
 */
export class AppError extends Error {
  public readonly statusCode: number;
  public readonly code: ErrorCode | string;
  public readonly requestId?: string | null;

  constructor(
    statusCode: number,
    code: ErrorCode | string,
    message: string,
    requestId?: string | null,
  ) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.code = code;
    this.requestId = requestId ?? null;
  }
}

/**
 * Formats a standardized JSON Response conforming to ErrorEnvelope.
 * Automatically attaches CORS headers and correlation request ID.
 * Never leaks stack traces, internal SQL statements, or provider secrets.
 */
export function createErrorResponse(
  req: Request,
  error: AppError | Error | unknown,
  fallbackRequestId?: string,
): Response {
  const reqId =
    req.headers.get('x-request-id') ??
    fallbackRequestId ??
    crypto.randomUUID();

  let statusCode = 500;
  let code: ErrorCode | string = 'INTERNAL_SERVER_ERROR';
  let message = 'An unexpected internal server error occurred.';

  if (error instanceof AppError) {
    statusCode = error.statusCode;
    code = error.code;
    message = error.message;
  } else if (error instanceof Error) {
    // Sanitize general errors: never expose sensitive message strings for 500s in production
    const isDev = Deno.env.get('ENVIRONMENT') === 'development';
    if (isDev) {
      message = error.message;
    } else {
      message = 'An internal system error occurred. Please contact support with the request ID.';
    }
  }

  const payload: ErrorEnvelope = {
    error: {
      code,
      message,
      request_id: reqId,
    },
  };

  const corsHeaders = getCorsHeaders(req);

  return new Response(JSON.stringify(payload), {
    status: statusCode,
    headers: {
      ...corsHeaders,
      'Content-Type': 'application/json',
      'X-Request-ID': reqId,
    },
  });
}

/**
 * Helper to build a standard success Response with consistent headers.
 */
export function createSuccessResponse<T>(
  req: Request,
  data: T,
  statusCode = 200,
): Response {
  const reqId = req.headers.get('x-request-id') ?? crypto.randomUUID();
  const corsHeaders = getCorsHeaders(req);

  return new Response(JSON.stringify(data), {
    status: statusCode,
    headers: {
      ...corsHeaders,
      'Content-Type': 'application/json',
      'X-Request-ID': reqId,
    },
  });
}
