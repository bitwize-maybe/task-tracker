export type RoleSummary = {
  id: string;
  name: string;
  systemKey: 'owner' | 'member' | null;
};

export type UserRef = { id: string; name: string };

export type Session = {
  user: UserRef & { email: string };
};

export type ProjectAccess = {
  id: string;
  name: string;
  role: RoleSummary;
  permissions: string[];
};

export function projectPath(projectId: string, path = '') {
  return `/projects/${encodeURIComponent(projectId)}${path}`;
}

export const authErrorEvent = 'dreams:auth-error';
export type AuthFailure = { status: 401 | 403; path: string };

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
    window.dispatchEvent(new CustomEvent<AuthFailure>(authErrorEvent, { detail: { status: response.status, path } }));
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
