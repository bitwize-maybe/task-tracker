import { useEffect, useState } from 'react';
import { api, errorMessage } from './api';

export function useResource<T>(path: string | null, revision = 0) {
  const [result, setResult] = useState<{ path: string; data?: T; error?: string; revision: number }>();

  useEffect(() => {
    if (!path) return;
    const controller = new AbortController();
    api<T>(path, { signal: controller.signal }).then(
      data => {
        if (!controller.signal.aborted) setResult({ path, data, revision });
      },
      (failure: unknown) => {
        if (!controller.signal.aborted) setResult({ path, error: errorMessage(failure), revision });
      },
    );
    return () => controller.abort();
  }, [path, revision]);

  const current = result?.path === path ? result : undefined;
  return { data: current?.data, error: current?.error, loading: path !== null && current?.revision !== revision };
}
