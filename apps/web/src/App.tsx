import React, { useEffect, useRef, useState } from 'react';
import type { MouseEvent } from 'react';
import Board from './features/board/Board';
import Archive from './features/board/Archive';
import Login from './features/auth/Login';
import { ProjectMembers } from './features/admin/Members';
import { AdminRoles } from './features/admin/Roles';
import Projects from './features/projects/Projects';
import { api, ApiError, authErrorEvent, errorMessage, projectPath } from './shared/api';
import type { AuthFailure, ProjectAccess, Session } from './shared/api';
import Icon from './shared/Icon';
import type { IconName } from './shared/Icon';
import { useResource } from './shared/useResource';

const views = {
  board: { label: 'Board', href: '/board', icon: 'board' },
  mine: { label: 'My tasks', href: '/my-tasks', icon: 'mine' },
  archive: { label: 'Archive', href: '/archive', icon: 'archive' },
  members: { label: 'Members', href: '/members', icon: 'users' },
  roles: { label: 'Roles', href: '/roles', icon: 'shield' },
  projects: { label: 'Projects', href: '/projects', icon: 'logo' },
  profile: { label: 'Profile', href: '/profile', icon: 'mine' },
} satisfies Record<string, { label: string; href: string; icon: IconName }>;

type View = keyof typeof views;
type ProjectView = Exclude<View, 'profile' | 'projects'>;
type Route = { view: ProjectView; projectId: string } | { view: 'projects' | 'profile' | 'signup' | 'not-found'; projectId?: never };
const projectViews: ProjectView[] = ['board', 'mine', 'archive', 'members', 'roles'];

function readRoute(): Route {
  const path = window.location.pathname.replace(/\/$/, '');
  if (!path || ['/projects', '/board', '/my-tasks', '/archive'].includes(path)) return { view: 'projects' };
  if (path === '/signup') return { view: 'signup' };
  if (path === '/profile') return { view: 'profile' };
  const project = /^\/projects\/([^/]+)(\/[^/]+)?$/.exec(path);
  if (project) {
    const view = project[2] ? projectViews.find(item => views[item].href === project[2]) : 'board';
    if (view) {
      try {
        return { view, projectId: decodeURIComponent(project[1]) };
      } catch {
        return { view: 'not-found' };
      }
    }
  }
  return { view: 'not-found' };
}

function initials(name: string) {
  return name.trim().split(/\s+/).slice(0, 2).map(part => part[0] ?? '').join('').toUpperCase();
}

export default function App() {
  const [session, setSession] = useState<Session | null>();
  const [route, setRoute] = useState(readRoute);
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
    const onPop = () => setRoute(readRoute());
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  function navigate(href: string, replace = false) {
    if (replace) window.history.replaceState(null, '', href);
    else if (window.location.pathname + window.location.search !== href) window.history.pushState(null, '', href);
    setRoute(readRoute());
  }

  const userId = session?.user.id;
  useEffect(() => {
    if (userId && route.view === 'signup') navigate(views.projects.href, true);
  }, [route.view, userId]);

  useEffect(() => {
    if (!userId || loggingOut) return;
    let invalidated = false;
    const onFocus = () => {
      if (!invalidated) void refreshSession();
    };
    const onAuthError = (event: Event) => {
      if (!invalidated && (event as CustomEvent<AuthFailure>).detail.status === 401) {
        invalidated = true;
        clearSession();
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
  if (!session) return <Login key={route.view === 'signup' ? 'signup' : 'login'} signup={route.view === 'signup'} onLogin={acceptSession} />;

  return <Workspace key={session.user.id} session={session} route={route} navigate={navigate} onLogout={logout} loggingOut={loggingOut} logoutError={logoutError} />;
}

function Workspace({ session, route, navigate, onLogout, loggingOut, logoutError }: {
  session: Session; route: Route; navigate: (href: string) => void; onLogout: () => void; loggingOut: boolean; logoutError: string;
}) {
  const [collapsed, setCollapsed] = useState(() => window.matchMedia('(max-width: 720px)').matches);
  const [revision, setRevision] = useState(0);
  const view = route.view === 'signup' ? 'projects' : route.view;
  const activePath = route.projectId ? projectPath(route.projectId) : null;
  const projects = useResource<ProjectAccess[]>('/projects', revision);
  const access = useResource<ProjectAccess>(activePath, revision);
  const project = access.data;
  const owner = project?.role.systemKey === 'owner';
  const taskRead = project?.permissions.includes('task.read');
  const settings = view === 'members' || view === 'roles';
  const permitted = settings ? owner : taskRead;
  const reload = () => setRevision(value => value + 1);

  useEffect(() => {
    const refresh = () => setRevision(value => value + 1);
    const onForbidden = (event: Event) => {
      const { status, path } = (event as CustomEvent<AuthFailure>).detail;
      if (status === 403 && activePath && path.startsWith(`${activePath}/`)) refresh();
    };
    window.addEventListener('focus', refresh);
    window.addEventListener(authErrorEvent, onForbidden);
    return () => {
      window.removeEventListener('focus', refresh);
      window.removeEventListener(authErrorEvent, onForbidden);
    };
  }, [activePath]);

  function follow(event: MouseEvent<HTMLAnchorElement>, href: string) {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.defaultPrevented) return;
    event.preventDefault();
    navigate(href);
    if (window.matchMedia('(max-width: 720px)').matches) setCollapsed(true);
  }

  function navLink(target: View) {
    const item = views[target];
    const href = activePath && target !== 'profile' && target !== 'projects' ? `${activePath}${item.href}` : item.href;
    return <a className="dw-nav-link" href={href} title={collapsed ? item.label : undefined} aria-current={view === target ? 'page' : undefined} aria-label={item.label} onClick={event => {
      if (view === target && event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) {
        event.preventDefault();
        if (window.matchMedia('(max-width: 720px)').matches) setCollapsed(true);
        return;
      }
      follow(event, href);
    }}><Icon name={item.icon} /><span className="dw-nav-label">{item.label}</span></a>;
  }

  return (
    <div className={`dw-shell${collapsed ? ' dw-shell-collapsed' : ''}`}>
      <a className="dw-skip" href="#workspace-content">Skip to content</a>
      <aside className="dw-sidebar" aria-label="Workspace sidebar">
        <div className="dw-brand dw-sidebar-brand"><span className="dw-brand-mark"><Icon name="logo" /></span><span className="dw-nav-label">Dreams</span></div>
        <nav className="dw-nav" aria-label="Workspace">
          <div className="dw-nav-group"><span className="dw-nav-heading">Workspace</span>{navLink('projects')}</div>
          {taskRead && <div className="dw-nav-group"><span className="dw-nav-heading">Project</span>{navLink('board')}{navLink('mine')}{navLink('archive')}</div>}
          {owner && <div className="dw-nav-group"><span className="dw-nav-heading">Project settings</span>{navLink('members')}{navLink('roles')}</div>}
          <div className="dw-nav-group dw-account-nav"><span className="dw-nav-heading">Account</span>{navLink('profile')}</div>
        </nav>
        <div className="dw-sidebar-user" title={session.user.name}><span className="dw-avatar">{initials(session.user.name)}</span><div className="dw-nav-label"><strong>{session.user.name}</strong><small>{project?.role.name ?? session.user.email}</small></div></div>
      </aside>
      <div className="dw-workspace">
        <header className="dw-topbar dw-controls">
          <button type="button" className="dw-icon-button" aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'} aria-expanded={!collapsed} onClick={() => setCollapsed(!collapsed)}><Icon name="menu" /></button>
          <div className="dw-breadcrumb"><span title={project?.name}>{project?.name ?? (view === 'profile' ? 'Account' : 'Workspace')}</span><b aria-hidden="true">/</b><strong>{view === 'not-found' ? 'Not found' : views[view].label}</strong></div>
          <button type="button" className="dw-button dw-signout" disabled={loggingOut} onClick={onLogout}><Icon name="exit" /><span>{loggingOut ? 'Signing out...' : 'Sign out'}</span></button>
        </header>
        {logoutError && <div className="dw-shell-alert dw-alert" role="alert">{logoutError}</div>}
        <main className="dw-main" id="workspace-content" tabIndex={-1}>
          {view === 'projects' && <Projects projects={projects.data} loading={projects.loading} error={projects.error} reload={reload} onOpen={follow} onCreate={id => {
            reload();
            if (id) navigate(projectPath(id, '/board'));
          }} />}
          {view === 'profile' && <div className="dw-page"><span className="dw-eyebrow">ACCOUNT</span><h1>Profile</h1><p>Your account in the Dreams workspace.</p><dl className="dw-profile dw-panel"><div><dt>Name</dt><dd>{session.user.name}</dd></div><div><dt>Email</dt><dd>{session.user.email}</dd></div></dl></div>}
          {view === 'not-found' && <div className="dw-page"><span className="dw-eyebrow">WORKSPACE</span><h1>Page not found</h1><p>Open Projects in the sidebar to return to your workspace.</p></div>}
          {activePath && !project && <div className="dw-page dw-controls"><span className="dw-eyebrow">PROJECT</span><h1>{access.error ? 'Project unavailable' : 'Opening project'}</h1>{access.error ? <div className="dw-alert dw-feedback" role="alert">{access.error}<button type="button" className="dw-link-button" onClick={reload}>Retry</button></div> : <p role="status">Loading project...</p>}</div>}
          {project && !permitted && <div className="dw-page"><span className="dw-eyebrow">PROJECT</span><h1>Access unavailable</h1><p>{settings ? 'Only the project owner can open this page.' : 'Your project role does not allow you to view tasks.'}</p></div>}
          {project && taskRead && (view === 'board' || view === 'mine') && <Board key={`${activePath}/${view}`} session={session} project={project} mine={view === 'mine'} />}
          {project && taskRead && view === 'archive' && <Archive key={project.id} session={session} project={project} />}
          {project && owner && view === 'members' && <ProjectMembers key={project.id} projectId={project.id} />}
          {project && owner && view === 'roles' && <AdminRoles key={project.id} projectId={project.id} onChange={reload} />}
        </main>
      </div>
    </div>
  );
}
