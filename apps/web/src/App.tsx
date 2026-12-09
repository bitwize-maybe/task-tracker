import React, { useEffect, useRef, useState } from 'react';
import type { MouseEvent } from 'react';
import Board from './features/board/Board';
import Archive from './features/board/Archive';
import Login from './features/auth/Login';
import { AdminUsers } from './features/admin/Users';
import { AdminRoles } from './features/admin/Roles';
import { api, ApiError, authErrorEvent, errorMessage } from './shared/api';
import type { Session } from './shared/api';
import Icon from './shared/Icon';
import type { IconName } from './shared/Icon';

const views = {
  board: { label: 'Board', href: '/board', icon: 'board' },
  mine: { label: 'My tasks', href: '/my-tasks', icon: 'mine' },
  archive: { label: 'Archive', href: '/archive', icon: 'archive' },
  users: { label: 'Users', href: '/admin/users', icon: 'users' },
  roles: { label: 'Roles', href: '/admin/roles', icon: 'shield' },
  profile: { label: 'Profile', href: '/profile', icon: 'mine' },
} satisfies Record<string, { label: string; href: string; icon: IconName }>;

type View = keyof typeof views;

function readView(): View | null {
  const path = window.location.pathname.replace(/\/$/, '');
  if (!path) return 'board';
  return (Object.keys(views) as View[]).find(view => views[view].href === path) ?? null;
}

function initials(name: string) {
  return name.trim().split(/\s+/).slice(0, 2).map(part => part[0] ?? '').join('').toUpperCase();
}

export default function App() {
  const [session, setSession] = useState<Session | null>();
  const [view, setView] = useState(readView);
  const [collapsed, setCollapsed] = useState(() => window.matchMedia('(max-width: 720px)').matches);
  const [sessionError, setSessionError] = useState('');
  const [logoutError, setLogoutError] = useState('');
  const [loggingOut, setLoggingOut] = useState(false);
  const [attempt, setAttempt] = useState(0);

  const refreshRequest = useRef<AbortController | null>(null);

  function cancelSessionRefresh() {
    refreshRequest.current?.abort();
    refreshRequest.current = null;
  }

  function clearSession() {
    cancelSessionRefresh();
    setSession(null);
    setSessionError('');
    setLogoutError('');
  }

  async function refreshSession(showError = false) {
    if (refreshRequest.current) return;
    const controller = new AbortController();
    refreshRequest.current = controller;
    try {
      const current = await api<Session>('/auth/me', { signal: controller.signal });
      if (!controller.signal.aborted) {
        setSession(current);
        setSessionError('');
      }
    } catch (failure) {
      if (controller.signal.aborted) return;
      if (failure instanceof ApiError && failure.status === 401) clearSession();
      else if (showError) setSessionError(errorMessage(failure));
    } finally {
      if (refreshRequest.current === controller) refreshRequest.current = null;
    }
  }

  useEffect(() => {
    void refreshSession(true);
    return cancelSessionRefresh;
  }, [attempt]);

  useEffect(() => {
    const onPop = () => setView(readView());
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const userId = session?.user.id;
  const [mineOwner, setMineOwner] = useState<string>();
  useEffect(() => {
    if (view !== 'mine' || !userId) {
      setMineOwner(undefined);
      return;
    }
    const url = new URL(window.location.href);
    url.searchParams.set('assigneeId', userId);
    window.history.replaceState(window.history.state, '', url.href);
    setMineOwner(userId);
  }, [view, userId]);

  useEffect(() => {
    if (!userId || loggingOut) return;
    let invalidated = false;
    const onFocus = () => {
      if (!invalidated) void refreshSession();
    };
    const onAuthError = (event: Event) => {
      if (invalidated) return;
      const status = (event as CustomEvent<number>).detail;
      if (status === 401) {
        invalidated = true;
        clearSession();
      } else if (status === 403) {
        void refreshSession();
      }
    };
    window.addEventListener('focus', onFocus);
    window.addEventListener(authErrorEvent, onAuthError);
    return () => {
      window.removeEventListener('focus', onFocus);
      window.removeEventListener(authErrorEvent, onAuthError);
    };
  }, [userId, loggingOut]);

  function acceptSession(current: Session) {
    cancelSessionRefresh();
    setSession(current);
    setLogoutError('');
  }

  async function logout() {
    if (loggingOut) return;
    setLoggingOut(true);
    cancelSessionRefresh();
    setLogoutError('');
    try {
      await api('/auth/logout', { method: 'POST' });
      clearSession();
    } catch (failure) {
      if (failure instanceof ApiError && failure.status === 401) clearSession();
      else setLogoutError(errorMessage(failure));
    } finally {
      setLoggingOut(false);
    }
  }

  if (session === undefined) {
    return <main className="dw-startup dw-controls">
      <span className="dw-brand-mark"><Icon name="logo" /></span>
      {sessionError ? <><div className="dw-alert" role="alert">{sessionError}</div><button className="dw-button" onClick={() => { setSessionError(''); setAttempt(attempt + 1); }}>Retry</button></> : <p role="status">Opening your workspace...</p>}
    </main>;
  }
  if (!session) return <Login onLogin={acceptSession} />;

  const administrator = session.role.systemKey === 'administrator';
  const taskRead = session.permissions.includes('task.read');
  const permitted = view === 'profile' || (taskRead && (view === 'board' || view === 'mine' || view === 'archive')) || (administrator && (view === 'users' || view === 'roles'));

  function hrefFor(target: View) {
    return target === 'mine' ? `${views.mine.href}?assigneeId=${encodeURIComponent(session!.user.id)}` : views[target].href;
  }

  function navLink(target: View, compact = false) {
    const item = views[target];
    const href = hrefFor(target);
    return <a className="dw-nav-link" href={href} title={compact || collapsed ? item.label : undefined} aria-current={view === target ? 'page' : undefined} aria-label={item.label} onClick={(event: MouseEvent<HTMLAnchorElement>) => {
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.defaultPrevented) return;
      event.preventDefault();
      if (view === target) return;
      window.history.pushState(null, '', href);
      setView(target);
      if (window.matchMedia('(max-width: 720px)').matches) setCollapsed(true);
    }}><Icon name={item.icon} /><span className="dw-nav-label">{item.label}</span></a>;
  }

  return (
    <div className={`dw-shell${collapsed ? ' dw-shell-collapsed' : ''}`}>
      <a className="dw-skip" href="#workspace-content">Skip to content</a>
      <aside className="dw-sidebar" aria-label="Workspace sidebar">
        <div className="dw-brand dw-sidebar-brand"><span className="dw-brand-mark"><Icon name="logo" /></span><span className="dw-nav-label">Dreams</span></div>
        <nav className="dw-nav" aria-label="Workspace">
          {taskRead && <div className="dw-nav-group"><span className="dw-nav-heading">Workspace</span>{navLink('board')}{navLink('mine')}{navLink('archive')}</div>}
          {administrator && <div className="dw-nav-group"><span className="dw-nav-heading">Administration</span>{navLink('users')}{navLink('roles')}</div>}
          <div className="dw-nav-group dw-account-nav"><span className="dw-nav-heading">Account</span>{navLink('profile')}</div>
        </nav>
        <div className="dw-sidebar-user" title={session.user.name}><span className="dw-avatar">{initials(session.user.name)}</span><div className="dw-nav-label"><strong>{session.user.name}</strong><small>{session.role.name}</small></div></div>
      </aside>
      <div className="dw-workspace">
        <header className="dw-topbar dw-controls">
          <button type="button" className="dw-icon-button" aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'} aria-expanded={!collapsed} onClick={() => setCollapsed(!collapsed)}><Icon name="menu" /></button>
          <div className="dw-breadcrumb"><span>{view === 'users' || view === 'roles' ? 'Administration' : 'Workspace'}</span><b aria-hidden="true">/</b><strong>{view ? views[view].label : 'Not found'}</strong></div>
          <button type="button" className="dw-button dw-signout" disabled={loggingOut} onClick={logout}><Icon name="exit" /><span>{loggingOut ? 'Signing out...' : 'Sign out'}</span></button>
        </header>
        {logoutError && <div className="dw-shell-alert dw-alert" role="alert">{logoutError}</div>}
        <main className="dw-main" id="workspace-content" tabIndex={-1}>
          {!view || !permitted ? <div className="dw-page"><span className="dw-eyebrow">WORKSPACE</span><h1>{view ? 'Access unavailable' : 'Page not found'}</h1><p>{view ? 'Your role does not have access to this page.' : 'Use the sidebar to return to your workspace.'}</p></div> : null}
          {permitted && (view === 'board' || (view === 'mine' && mineOwner === userId)) && <Board key={view} session={session} />}
          {permitted && view === 'archive' && <Archive session={session} />}
          {permitted && view === 'users' && <AdminUsers onChange={refreshSession} />}
          {permitted && view === 'roles' && <AdminRoles onChange={refreshSession} />}
          {view === 'profile' && <div className="dw-page"><span className="dw-eyebrow">ACCOUNT</span><h1>Profile</h1><p>Your account in the Dreams workspace.</p><dl className="dw-profile dw-panel"><div><dt>Name</dt><dd>{session.user.name}</dd></div><div><dt>Email</dt><dd>{session.user.email}</dd></div><div><dt>Role</dt><dd>{session.role.name}</dd></div></dl></div>}
        </main>
      </div>
    </div>
  );
}
