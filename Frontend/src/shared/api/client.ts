import axios, { AxiosError, InternalAxiosRequestConfig } from 'axios';

const BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

function getCookie(name: string): string | null {
  const match = document.cookie.match(new RegExp(`(?:^|; )${name}=([^;]*)`));
  return match ? decodeURIComponent(match[1]) : null;
}

export const apiClient = axios.create({
  baseURL: BASE_URL,
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json'
  },
  timeout: 60000
});

export function setCsrfToken(csrfToken?: string | null): void {
  try {
    if (csrfToken) sessionStorage.setItem('csrf_token', csrfToken);
    else sessionStorage.removeItem('csrf_token');
  } catch {
    // Ignore storage errors in restricted browsing modes
  }
}

function getStoredCsrfToken(): string | null {
  try {
    return sessionStorage.getItem('csrf_token');
  } catch {
    return null;
  }
}

apiClient.interceptors.request.use((config: InternalAxiosRequestConfig) => {
  // Fallback Bearer token if present (during migration/tests) + CSRF header for cookie auth
  const token = localStorage.getItem('token');
  if (token && !config.headers.Authorization) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  const csrf = getCookie('csrf_token') || getStoredCsrfToken();
  if (csrf && config.method && !['get', 'head', 'options'].includes(config.method.toLowerCase())) {
    config.headers['X-CSRF-Token'] = csrf;
  }
  if (config.data instanceof FormData) {
    config.headers.delete?.('Content-Type');
    delete config.headers['Content-Type'];
  }
  return config;
});

let refreshPromise: Promise<void> | null = null;

apiClient.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    const original = error.config as (InternalAxiosRequestConfig & { _retry?: boolean }) | undefined;
    if (
      error.response?.status === 401 &&
      original &&
      !original._retry &&
      !original.url?.includes('/auth/login') &&
      !original.url?.includes('/auth/refresh')
    ) {
      original._retry = true;
      try {
        if (!refreshPromise) {
          refreshPromise = apiClient
            .post<{ token?: string; csrfToken?: string }>('/auth/refresh')
            .then((res) => {
              if (res.data?.token) localStorage.setItem('token', res.data.token);
              if (res.data?.csrfToken) setCsrfToken(res.data.csrfToken);
            });
        }
        await refreshPromise;
        refreshPromise = null;
        return apiClient(original);
      } catch {
        refreshPromise = null;
        localStorage.removeItem('token');
        localStorage.removeItem('user');
        setCsrfToken(null);
      }
    }
    return Promise.reject(error);
  }
);

export async function apiGet<T>(url: string, params?: Record<string, unknown>): Promise<T> {
  const res = await apiClient.get<T>(url, { params });
  return res.data;
}

export async function apiPost<T, B = unknown>(url: string, body?: B): Promise<T> {
  const res = await apiClient.post<T>(url, body);
  return res.data;
}

export async function apiPut<T, B = unknown>(url: string, body?: B): Promise<T> {
  const res = await apiClient.put<T>(url, body);
  return res.data;
}

export async function apiDelete<T>(url: string): Promise<T> {
  const res = await apiClient.delete<T>(url);
  return res.data;
}

export function getApiErrorMessage(err: unknown, fallback = 'Something went wrong'): string {
  if (axios.isAxiosError(err)) {
    const data = err.response?.data as { message?: string } | undefined;
    if (data?.message) return data.message;
    if (err.code === 'ECONNABORTED' || err.code === 'ETIMEDOUT') {
      return 'Request timed out while the server wakes up. Please try again in a moment.';
    }
    if (err.response?.status === 429) {
      return 'Server is temporarily rate-limited or waking up. Please wait a minute and try again.';
    }
    if (!err.response) {
      return 'Unable to reach the server. It may be waking up or temporarily unavailable — please try again in a minute.';
    }
    return err.message || fallback;
  }
  if (err instanceof Error) return err.message;
  return fallback;
}
