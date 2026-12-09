import React, { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { api, errorMessage } from '../../shared/api';
import type { RoleSummary } from '../../shared/api';
import Icon from '../../shared/Icon';

export type AdminUser = { id: string; name: string; email: string; active: boolean; role: RoleSummary };
export type AdminRole = RoleSummary & { description: string | null; permissions: string[]; userCount: number };

export function useAdminData<T>(load: (signal: AbortSignal) => Promise<T>) {
  const [data, setData] = useState<T>();
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);
  const [loading, setLoading] = useState(true);

  function reload() {
    setError('');
    setLoading(true);
    setRevision(current => current + 1);
  }

  useEffect(() => {
    const controller = new AbortController();
    void load(controller.signal).then(result => {
      if (!controller.signal.aborted) setData(result);
    }).catch(failure => {
      if (!controller.signal.aborted) setError(errorMessage(failure));
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });
    return () => controller.abort();
  }, [load, revision]);

  return { data, error, loading, reload };
}

export function getRoles(signal: AbortSignal) {
  return api<AdminRole[]>('/admin/roles', { signal });
}

export function AdminHeader({ title, description, action, onAction, disabled }: {
  title: string; description: string; action: string; onAction: () => void; disabled?: boolean;
}) {
  return <div className="dw-page-heading">
    <div><span className="dw-eyebrow">ADMINISTRATION</span><h1>{title}</h1><p>{description}</p></div>
    <button type="button" className="dw-button dw-primary" onClick={onAction} disabled={disabled}><Icon name="plus" />{action}</button>
  </div>;
}

export function AdminFeedback({ error, notice, loading, reload }: { error: string; notice?: string; loading: boolean; reload: () => void }) {
  return <>
    {error && <div role="alert" className="dw-alert dw-feedback">{error}<button type="button" className="dw-link-button" onClick={reload}>Retry</button></div>}
    {notice && <div role="status" className="dw-notice">{notice}</div>}
    {loading && <p className="dw-muted" role="status">Loading...</p>}
  </>;
}

export function AdminEditor({ title, caption, onClose, pending, children }: {
  title: string; caption?: string; onClose: () => void; pending: boolean; children: ReactNode;
}) {
  return <section className="dw-editor dw-panel" aria-labelledby="admin-editor-title">
    <div className="dw-editor-heading"><div><h2 id="admin-editor-title">{title}</h2>{caption && <p>{caption}</p>}</div><button type="button" className="dw-icon-button" aria-label="Close editor" disabled={pending} onClick={onClose}><Icon name="close" /></button></div>
    {children}
  </section>;
}
