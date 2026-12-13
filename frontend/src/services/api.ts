import { supabase } from '../lib/supabase';

/**
 * Base API & Edge Function Client for EduSolve
 * Uses the active Supabase Auth session JWT and parses standardized ErrorEnvelope responses.
 */

const API_BASE_URL = import.meta.env.VITE_API_URL || '/api';
const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL;
const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY;

export interface ErrorEnvelope {
  error: {
    code: string;
    message: string;
    request_id?: string | null;
  };
}

interface RequestOptions extends RequestInit {
  params?: Record<string, string>;
}

class ApiError extends Error {
  status: number;
  code: string;
  requestId?: string | null;
  data: unknown;

  constructor(
    status: number,
    message: string,
    data?: unknown,
    code = 'API_ERROR',
    requestId?: string | null,
  ) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.requestId = requestId ?? null;
    this.data = data;
  }
}

async function getAccessToken(): Promise<string | null> {
  const { data } = await supabase.auth.getSession();
  return data.session?.access_token ?? null;
}

function parseErrorPayload(
  status: number,
  statusText: string,
  payload: unknown,
): { message: string; code: string; requestId?: string | null } {
  if (payload && typeof payload === 'object') {
    const record = payload as Record<string, unknown>;
    if (record.error && typeof record.error === 'object') {
      const env = record.error as Record<string, unknown>;
      return {
        message: typeof env.message === 'string' ? env.message : statusText || 'Request failed',
        code: typeof env.code === 'string' ? env.code : `HTTP_${status}`,
        requestId: typeof env.request_id === 'string' ? env.request_id : null,
      };
    }
    if (typeof record.message === 'string') {
      return {
        message: record.message,
        code: typeof record.code === 'string' ? record.code : `HTTP_${status}`,
      };
    }
  }
  return {
    message: statusText || 'API request failed',
    code: `HTTP_${status}`,
  };
}

async function request<T>(endpoint: string, options: RequestOptions = {}): Promise<T> {
  const { params, headers = {}, ...customConfig } = options;

  let url = `${API_BASE_URL}${endpoint}`;
  if (params) {
    const searchParams = new URLSearchParams(params);
    url += `?${searchParams.toString()}`;
  }

  const token = await getAccessToken();

  const defaultHeaders: Record<string, string> = {
    'Content-Type': 'application/json',
  };

  if (token) {
    defaultHeaders['Authorization'] = `Bearer ${token}`;
  }

  const config: RequestInit = {
    ...customConfig,
    headers: {
      ...defaultHeaders,
      ...(headers as Record<string, string>),
    },
  };

  try {
    const response = await fetch(url, config);

    if (!response.ok) {
      let errorData: unknown = null;
      try {
        errorData = await response.json();
      } catch {
        errorData = { message: response.statusText };
      }
      const parsed = parseErrorPayload(response.status, response.statusText, errorData);
      throw new ApiError(response.status, parsed.message, errorData, parsed.code, parsed.requestId);
    }

    if (response.status === 204) {
      return {} as T;
    }

    return (await response.json()) as T;
  } catch (error) {
    if (error instanceof ApiError) {
      throw error;
    }
    throw new ApiError(500, (error as Error).message || 'Network error occurred', null, 'NETWORK_ERROR');
  }
}

export async function invokeEdgeFunction<TResponse, TBody = Record<string, unknown>>(
  functionName: string,
  body?: TBody,
  options: {
    method?: 'POST' | 'GET' | 'PUT' | 'DELETE';
    headers?: Record<string, string>;
    timeoutMs?: number;
  } = {},
): Promise<TResponse> {
  if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
    throw new ApiError(500, 'Supabase environment variables are missing.', null, 'CONFIG_ERROR');
  }

  const token = await getAccessToken();
  if (!token) {
    throw new ApiError(401, 'You must be signed in to perform this action.', null, 'UNAUTHORIZED');
  }

  const url = `${SUPABASE_URL}/functions/v1/${functionName}`;
  const method = options.method ?? 'POST';
  const controller = new AbortController();
  const timeoutId = options.timeoutMs
    ? setTimeout(() => controller.abort(), options.timeoutMs)
    : null;

  try {
    const response = await fetch(url, {
      method,
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        apikey: SUPABASE_ANON_KEY,
        Authorization: `Bearer ${token}`,
        ...(options.headers ?? {}),
      },
      body: body !== undefined && method !== 'GET' ? JSON.stringify(body) : undefined,
    });

    let payload: unknown = null;
    const text = await response.text();
    if (text) {
      try {
        payload = JSON.parse(text);
      } catch {
        payload = { message: text };
      }
    }

    if (!response.ok) {
      const parsed = parseErrorPayload(response.status, response.statusText, payload);
      throw new ApiError(response.status, parsed.message, payload, parsed.code, parsed.requestId);
    }

    return payload as TResponse;
  } catch (error) {
    if (error instanceof ApiError) {
      throw error;
    }
    if ((error as Error)?.name === 'AbortError') {
      throw new ApiError(
        504,
        'The request timed out while waiting for the service. Please try again.',
        null,
        'REQUEST_TIMEOUT',
      );
    }
    throw new ApiError(500, (error as Error).message || 'Network error occurred', null, 'NETWORK_ERROR');
  } finally {
    if (timeoutId) clearTimeout(timeoutId);
  }
}

export const api = {
  get: <T>(endpoint: string, options?: RequestOptions) =>
    request<T>(endpoint, { ...options, method: 'GET' }),

  post: <T>(endpoint: string, body?: unknown, options?: RequestOptions) =>
    request<T>(endpoint, {
      ...options,
      method: 'POST',
      body: body !== undefined ? JSON.stringify(body) : undefined,
    }),

  put: <T>(endpoint: string, body?: unknown, options?: RequestOptions) =>
    request<T>(endpoint, {
      ...options,
      method: 'PUT',
      body: body !== undefined ? JSON.stringify(body) : undefined,
    }),

  delete: <T>(endpoint: string, options?: RequestOptions) =>
    request<T>(endpoint, { ...options, method: 'DELETE' }),
};

export { ApiError };
