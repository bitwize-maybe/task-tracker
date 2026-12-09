import { useEffect, useRef, useState } from 'react';
import { api, errorMessage } from './api';

export function useResource<T>(path: string | null, revision = 0) {
  const [result, setResult] = useState<{ path: string; data?: T; error?: string; revision: number }>();

  useEffect(() => {
    if (!path) return;
    const controller = new AbortController();
    api<T>(path, { signal: controller.signal }).then(
      (data) => {
        if (!controller.signal.aborted) setResult({ path, data, revision });
      },
      (error: unknown) => {
        if (!controller.signal.aborted) setResult({ path, error: errorMessage(error), revision });
      },
    );
    return () => controller.abort();
  }, [path, revision]);

  const current = result?.path === path ? result : undefined;
  return { data: current?.data, error: current?.error, loading: path !== null && current?.revision !== revision };
}

export function useAction(onSuccess: () => void) {
  const active = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function run(action: () => Promise<unknown>) {
    if (active.current) return false;
    active.current = true;
    setBusy(true);
    setError('');
    try {
      await action();
      onSuccess();
      return true;
    } catch (failure) {
      setError(errorMessage(failure));
      return false;
    } finally {
      active.current = false;
      setBusy(false);
    }
  }

  return { busy, error, run, clearError: () => setError('') };
}

export type Action = ReturnType<typeof useAction>;

export type Filters = { q: string; assigneeId: string; reviewerId: string };
const filterKeys = ['q', 'assigneeId', 'reviewerId'] as const;
export const emptyFilters: Filters = { q: '', assigneeId: '', reviewerId: '' };

function readFilters(): Filters {
  const params = new URLSearchParams(window.location.search);
  return { q: params.get('q') ?? '', assigneeId: params.get('assigneeId') ?? '', reviewerId: params.get('reviewerId') ?? '' };
}

export function useFilters() {
  const [filters, setFilters] = useState(readFilters);

  useEffect(() => {
    const sync = () => setFilters(readFilters());
    window.addEventListener('popstate', sync);
    return () => window.removeEventListener('popstate', sync);
  }, []);

  function update(patch: Partial<Filters>) {
    const next = { ...readFilters(), ...patch };
    const url = new URL(window.location.href);
    for (const key of filterKeys) {
      if (next[key]) url.searchParams.set(key, next[key]);
      else url.searchParams.delete(key);
    }
    window.history.replaceState(window.history.state, '', url.href);
    setFilters(next);
  }

  return { filters, update };
}

export function listPath(archived: boolean, filters: Filters) {
  const params = new URLSearchParams({ archive: archived ? 'archived' : 'active' });
  if (filters.q.trim()) params.set('q', filters.q.trim());
  if (filters.assigneeId) params.set('assigneeId', filters.assigneeId);
  if (filters.reviewerId) params.set('reviewerId', filters.reviewerId);
  return `/tasks?${params}`;
}
