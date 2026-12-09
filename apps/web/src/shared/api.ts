export type RoleSummary = {
  id: string;
  name: string;
  systemKey: 'administrator' | 'member' | null;
};

export type Session = {
  user: { id: string; name: string; email: string };
  role: RoleSummary;
  permissions: string[];
};

export const authErrorEvent = 'dreams:auth-error';

export class ApiError extends Error {
  constructor(message: string, public readonly status: number, public readonly code?: string) {
    super(message);
    this.name = 'ApiError';
  }
}

export async function api<T>(path: string, options: {
  method?: string;
  body?: unknown;
  signal?: AbortSignal;
} = {}): Promise<T> {
  const response = await fetch(`/api${path}`, {
    method: options.method ?? 'GET',
    credentials: 'same-origin',
    cache: 'no-store',
    signal: options.signal,
    ...(options.body === undefined ? {} : {
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(options.body),
    }),
  });

  if (!options.signal?.aborted && !path.startsWith('/auth/') && (response.status === 401 || response.status === 403)) {
    window.dispatchEvent(new CustomEvent<number>(authErrorEvent, { detail: response.status }));
  }

  const content = response.headers.get('content-type')?.includes('application/json')
    ? await response.json()
    : undefined;

  if (!response.ok) {
    throw new ApiError(content?.error?.message ?? 'The request could not be completed.', response.status, content?.error?.code);
  }

  return content as T;
}

export function errorMessage(error: unknown): string {
  return error instanceof ApiError ? error.message : 'Could not reach the server. Try again.';
}
