import type { ApiErrorResponse, ApiSuccessResponse, PaginationMeta } from '@fitledger/shared';

const API_BASE = import.meta.env.VITE_API_URL || '/api/v1';

export class ApiClientError extends Error {
  public readonly status: number;
  public readonly code: string;
  public readonly details?: Record<string, string[]>;

  constructor(
    status: number,
    code: string,
    message: string,
    details?: Record<string, string[]>,
  ) {
    super(message);
    this.name = 'ApiClientError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

let inMemoryCsrfToken: string | null = null;
let refreshPromise: Promise<boolean> | null = null;

export function setCsrfToken(token: string | null) {
  inMemoryCsrfToken = token;
}

function getCsrfToken(): string | null {
  if (inMemoryCsrfToken) return inMemoryCsrfToken;
  if (typeof document === 'undefined') return null;
  const match = document.cookie
    .split('; ')
    .find((row) => row.startsWith('fitledger_csrf='));
  return match ? decodeURIComponent(match.split('=')[1] ?? '') : null;
}

async function tryRefreshSession(): Promise<boolean> {
  if (refreshPromise) return refreshPromise;
  refreshPromise = (async () => {
    try {
      const res = await fetch(`${API_BASE}/auth/refresh`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
      });
      if (!res.ok) return false;
      const body = (await res.json()) as ApiSuccessResponse<{ csrfToken?: string }>;
      if (body.data?.csrfToken) {
        setCsrfToken(body.data.csrfToken);
      }
      return true;
    } catch {
      return false;
    } finally {
      refreshPromise = null;
    }
  })();
  return refreshPromise;
}

export interface ApiResult<T> {
  data: T;
  meta?: PaginationMeta;
  message?: string;
}

interface RequestOptions extends Omit<RequestInit, 'body'> {
  body?: unknown;
  skipRefresh?: boolean;
}

export async function apiRequest<T>(
  path: string,
  options: RequestOptions = {},
): Promise<ApiResult<T>> {
  const { body, headers, method = 'GET', skipRefresh = false, ...rest } = options;
  const upperMethod = method.toUpperCase();
  const isMutation = !['GET', 'HEAD', 'OPTIONS'].includes(upperMethod);

  const reqHeaders = new Headers(headers);
  const isFormData = typeof FormData !== 'undefined' && body instanceof FormData;
  if (!isFormData && body !== undefined && !reqHeaders.has('Content-Type')) {
    reqHeaders.set('Content-Type', 'application/json');
  }
  if (isMutation) {
    const csrf = getCsrfToken();
    if (csrf) {
      reqHeaders.set('X-CSRF-Token', csrf);
    }
  }

  const response = await fetch(`${API_BASE}${path}`, {
    ...rest,
    method: upperMethod,
    credentials: 'include',
    headers: reqHeaders,
    body: isFormData ? body : body !== undefined ? JSON.stringify(body) : undefined,
  });

  if (
    response.status === 401 &&
    !skipRefresh &&
    !path.startsWith('/auth/login') &&
    !path.startsWith('/auth/register') &&
    !path.startsWith('/auth/refresh')
  ) {
    const refreshed = await tryRefreshSession();
    if (refreshed) {
      return apiRequest<T>(path, { ...options, skipRefresh: true });
    }
  }

  const contentType = response.headers.get('content-type') || '';
  if (!contentType.includes('application/json')) {
    if (!response.ok) {
      throw new ApiClientError(response.status, 'HTTP_ERROR', `Request failed (${response.status})`);
    }
    return { data: undefined as T };
  }

  const json = (await response.json()) as ApiSuccessResponse<T> | ApiErrorResponse;
  if (!response.ok || !json.success) {
    const errBody = !json.success ? json.error : undefined;
    throw new ApiClientError(
      response.status,
      errBody?.code || 'REQUEST_FAILED',
      errBody?.message || 'An unexpected error occurred',
      errBody?.details,
    );
  }

  return {
    data: json.data,
    meta: json.meta,
    message: json.message,
  };
}

export async function apiDownloadFile(path: string, fallbackFilename: string): Promise<void> {
  const response = await fetch(`${API_BASE}${path}`, {
    method: 'GET',
    credentials: 'include',
  });
  if (response.status === 401) {
    const refreshed = await tryRefreshSession();
    if (refreshed) {
      return apiDownloadFile(path, fallbackFilename);
    }
  }
  if (!response.ok) {
    throw new ApiClientError(response.status, 'DOWNLOAD_FAILED', 'Failed to download file');
  }
  const blob = await response.blob();
  const disposition = response.headers.get('content-disposition') || '';
  const match = /filename="?([^"]+)"?/i.exec(disposition);
  const filename = match?.[1] || fallbackFilename;

  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}
