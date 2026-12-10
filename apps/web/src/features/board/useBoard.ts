import { useEffect, useRef, useState } from 'react';
import { errorMessage } from '../../shared/api';

export { useResource } from '../../shared/useResource';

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
