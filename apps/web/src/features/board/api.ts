export type UserRef = { id: string; name: string };

export type Session = {
  user: UserRef & { email: string };
  role: { id: string; name: string; systemKey: string | null };
  permissions: string[];
};

export type BoardProps = { session: Session };

export type Column = { id: string; name: string; position: number };

export type Task = {
  id: string;
  number: number;
  title: string;
  description: string | null;
  columnId: string;
  position: number;
  reporter: UserRef;
  assignee: UserRef | null;
  reviewer: UserRef | null;
  dueDate: string | null;
  createdAt: string;
  updatedAt: string;
  archivedAt: string | null;
  commentCount: number;
};

export type Comment = {
  id: string;
  taskId: string;
  author: UserRef;
  body: string;
  createdAt: string;
  editedAt: string | null;
};

export async function api<T = void>(
  path: string,
  { method = 'GET', body, signal }: { method?: string; body?: object; signal?: AbortSignal } = {},
): Promise<T> {
  const response = await fetch('/api' + path, {
    credentials: 'same-origin',
    method,
    ...(signal && { signal }),
    ...(body && { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
  });

  if (!response.ok) {
    const { status } = response;
    if (status === 401 || status === 403) {
      window.dispatchEvent(new CustomEvent('dreams:auth-error', { detail: status }));
    }
    const result = await response.json().catch(() => null) as { error?: { message?: string } } | null;
    throw new Error(result?.error?.message || `Request failed (${response.status}).`);
  }

  const text = await response.text();
  return (text ? JSON.parse(text) : undefined) as T;
}

export function taskPath(id: string) {
  return `/tasks/${encodeURIComponent(id)}`;
}

export function moveTask(id: string, columnId: string, index?: number) {
  return api(`${taskPath(id)}/move`, { method: 'PATCH', body: { columnId, index } });
}

export function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : 'Something went wrong.';
}
