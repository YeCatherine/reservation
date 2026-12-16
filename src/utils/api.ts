import axios, { AxiosError, type AxiosResponse } from 'axios';
import { toast } from 'react-toastify';

/**
 * HTTP client for the booking API. Every response must be JSON: without a
 * backend, a static host answers /api/* with the app's index.html (200,
 * text/html), which used to crash the app ("p.map is not a function").
 * Failures become ApiError with a message that can be shown to people.
 */

export type ApiErrorKind = 'network' | 'unexpected-response' | 'http';

export class ApiError extends Error {
  constructor(
    readonly kind: ApiErrorKind,
    message: string,
    readonly status?: number
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

export const API_MESSAGES = {
  network:
    "Can't reach the booking server. Check your connection and try again.",
  'unexpected-response':
    'The booking server sent an unexpected response. Please try again later.',
  http: 'The booking server could not complete the request.',
} as const;

const isJson = (response: AxiosResponse) =>
  /^application\/(.+\+)?json\b/i.test(
    String(response.headers?.['content-type'] ?? '')
  );

/** Response check, exported for tests: throws ApiError unless JSON. */
export function assertJsonResponse(response: AxiosResponse): AxiosResponse {
  // 204 No Content has no body to validate.
  if (response.status !== 204 && !isJson(response)) {
    throw new ApiError(
      'unexpected-response',
      API_MESSAGES['unexpected-response'],
      response.status
    );
  }
  return response;
}

/** Turns any failure from axios into an ApiError. */
export function toApiError(error: unknown): ApiError {
  if (error instanceof ApiError) return error;
  if (error instanceof AxiosError) {
    const response = error.response;
    // XHR reports a refused/dropped connection as status 0 on some engines.
    if (!response || response.status === 0) {
      return new ApiError('network', API_MESSAGES.network);
    }
    if (!isJson(response)) {
      return new ApiError(
        'unexpected-response',
        API_MESSAGES['unexpected-response'],
        response.status
      );
    }
    const serverMessage = (response.data as { message?: unknown })?.message;
    return new ApiError(
      'http',
      typeof serverMessage === 'string' ? serverMessage : API_MESSAGES.http,
      response.status
    );
  }
  return new ApiError('network', API_MESSAGES.network);
}

export const api = axios.create();
api.interceptors.response.use(assertJsonResponse, (error) =>
  Promise.reject(toApiError(error))
);

/** Validates that `value` is an array (the API's list responses). */
export function expectArray<T>(value: unknown, what: string): T[] {
  if (!Array.isArray(value)) {
    throw new ApiError(
      'unexpected-response',
      `${API_MESSAGES['unexpected-response']} (${what})`
    );
  }
  return value as T[];
}

/** Validates a plain object response. */
export function expectObject<T extends object>(
  value: unknown,
  what: string
): T {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new ApiError(
      'unexpected-response',
      `${API_MESSAGES['unexpected-response']} (${what})`
    );
  }
  return value as T;
}

/**
 * Shows an API failure once per kind as a persistent error toast (the app's
 * default 500 ms auto-close is too short to read) and logs it.
 */
export function reportApiError(error: unknown): ApiError {
  const apiError = toApiError(error);
  console.error(apiError);
  toast.error(apiError.message, {
    toastId: `api-${apiError.kind}`,
    autoClose: false,
  });
  return apiError;
}

/** Validates an array or a keyed object of values (both are JSON collections). */
export function expectCollection<T>(
  value: unknown,
  what: string
): T[] | Record<string, T> {
  if (typeof value !== 'object' || value === null) {
    throw new ApiError(
      'unexpected-response',
      `${API_MESSAGES['unexpected-response']} (${what})`
    );
  }
  return value as T[] | Record<string, T>;
}
