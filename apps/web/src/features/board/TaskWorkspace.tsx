import { useRef, useState } from 'react';
import type { DragEvent } from 'react';
import { projectPath } from '../../shared/api';
import { moveTask } from './api';
import type { BoardProps, Column, Task, UserRef } from './api';
import CreateTask from './CreateTask';
import { PersonField } from './fields';
import TaskCard from './TaskCard';
import TaskDrawer from './TaskDrawer';
import { emptyFilters, listPath, useAction, useFilters, useResource } from './useBoard';
import './board.css';

type Drop = { columnId: string; cardId?: string; edge?: 'before' | 'after' };

export default function TaskWorkspace({ session, project, archived, mine }: BoardProps & { archived: boolean }) {
  const can = (permission: string) => project.permissions.includes(permission);
  const readable = can('task.read');
  const movable = !archived && can('task.move');
  const creatable = !archived && can('task.create');
  const { filters: queryFilters, update } = useFilters();
  const filters = mine ? { ...queryFilters, assigneeId: session.user.id } : queryFilters;
  const title = archived ? 'Archive' : mine ? 'My tasks' : 'Board';
  const filtered = Boolean(filters.q.trim() || filters.assigneeId || filters.reviewerId);
  const resettable = Boolean(queryFilters.q || queryFilters.reviewerId || (!mine && queryFilters.assigneeId));
  const [revision, setRevision] = useState(0);
  const refresh = () => setRevision((value) => value + 1);
  const action = useAction(refresh);
  const columnResult = useResource<Column[]>(readable ? projectPath(project.id, '/columns') : null);
  const userResult = useResource<UserRef[]>(readable ? projectPath(project.id, '/users') : null);
  const taskResult = useResource<Task[]>(readable ? projectPath(project.id, listPath(archived, filters)) : null, revision);
  const columns = [...(columnResult.data ?? [])].sort((a, b) => a.position - b.position);
  const users = userResult.data ?? [];
  const tasks = taskResult.data ?? [];
  const unavailable = taskResult.loading || action.busy;
  const [selected, setSelected] = useState<string>();
  const [creating, setCreating] = useState<string>();
  const dragTask = useRef<Task | null>(null);
  const [dragging, setDragging] = useState<string>();
  const [target, setTarget] = useState<Drop>();

  function endDrag() {
    dragTask.current = null;
    setDragging(undefined);
    setTarget(undefined);
  }

  function startDrag(event: DragEvent, task: Task) {
    if (!movable || unavailable) { event.preventDefault(); return; }
    event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer.setData('application/x-task-tracker-card', 'move');
    dragTask.current = task;
    setDragging(task.id);
  }

  function getDrop(event: DragEvent<HTMLElement>, columnId: string): Drop | undefined {
    const source = dragTask.current;
    if (!source || !movable || unavailable || (filtered && source.columnId === columnId)) return;
    const card = event.target instanceof Element ? event.target.closest<HTMLElement>('[data-task-id]') : null;
    const cardId = card?.dataset.taskId;
    if (card && cardId && !filtered) {
      const rect = card.getBoundingClientRect();
      return { columnId, cardId, edge: event.clientY < rect.top + rect.height / 2 ? 'before' : 'after' };
    }
    return { columnId };
  }

  function dragOver(event: DragEvent<HTMLElement>, columnId: string) {
    const next = getDrop(event, columnId);
    if (!next) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = 'move';
    if (next.columnId !== target?.columnId || next.cardId !== target?.cardId || next.edge !== target?.edge) setTarget(next);
  }

  function drop(event: DragEvent<HTMLElement>, columnId: string, cards: Task[]) {
    const next = getDrop(event, columnId);
    const source = dragTask.current;
    if (!next || !source) return;
    event.preventDefault();
    endDrag();
    if (next.cardId === source.id) return;
    const remaining = cards.filter((task) => task.id !== source.id);
    const anchor = remaining.findIndex((task) => task.id === next.cardId);
    const index = filtered ? undefined : anchor < 0 ? remaining.length : anchor + (next.edge === 'after' ? 1 : 0);
    if (source.columnId === columnId && index === cards.findIndex((task) => task.id === source.id)) return;
    void action.run(() => moveTask(project.id, source.id, columnId, index));
  }

  if (!readable) return <section className="tt-surface tt-workspace"><h1>{title}</h1><p>You do not have permission to view tasks.</p></section>;

  return (
    <section className="tt-surface tt-workspace">
      <header className="tt-page-header">
        <p className="tt-kicker">Team workspace / {archived ? 'Records' : 'Workflow'}</p>
        <h1>{title}</h1>
        <p>{archived ? 'Browse past work and restore tasks to their original column.' : mine ? 'Track tasks assigned to you.' : 'Track work from backlog to done.'}</p>
      </header>
      <div className="tt-toolbar" aria-label="Task filters">
        <label className="tt-field tt-search">
          <span>Search tasks</span>
          <input type="search" value={filters.q} placeholder="Number, title or description" onChange={(event) => update({ q: event.target.value })} />
        </label>
        {!mine && <PersonField label="Assignee" users={users} value={filters.assigneeId} empty="All assignees" onChange={(assigneeId) => update({ assigneeId })} current={filters.assigneeId === session.user.id ? session.user : null} />}
        <PersonField label="Reviewer" users={users} value={filters.reviewerId} empty="All reviewers" onChange={(reviewerId) => update({ reviewerId })} />
        {!mine && <button type="button" aria-pressed={filters.assigneeId === session.user.id} onClick={() => update({ assigneeId: filters.assigneeId === session.user.id ? '' : session.user.id })}>My tasks</button>}
        <button type="button" disabled={!resettable} onClick={() => update(emptyFilters)}>Reset filters</button>
      </div>
      {userResult.error && <p className="tt-error" role="alert">Could not load the user directory: {userResult.error}</p>}
      {columnResult.error && <p className="tt-error" role="alert">Could not load columns: {columnResult.error}</p>}
      {taskResult.error && <p className="tt-error" role="alert">{taskResult.error} <button type="button" onClick={refresh}>Retry</button></p>}
      {action.error && <p className="tt-error" role="alert">{action.error}</p>}
      {(taskResult.loading || columnResult.loading || action.busy) && <p className="tt-muted tt-status" role="status">{action.busy ? 'Saving changes...' : 'Loading tasks...'}</p>}
      {filtered && movable && <p className="tt-muted tt-status">{mine ? 'Open the full Board to change the order within a column.' : 'Clear filters to change the order within a column.'}</p>}
      {taskResult.data?.length === 0 && !taskResult.loading && (archived || filtered) && <p className="tt-empty">{filtered ? 'No tasks match these filters.' : 'No archived tasks yet.'}</p>}
      {archived ? (
        <ul className="tt-archive-list">
          {tasks.map((task) => <li key={task.id}><TaskCard task={task} archived column={columns.find((column) => column.id === task.columnId)} columns={columns} onOpen={() => setSelected(task.id)} /></li>)}
        </ul>
      ) : (
        <div className="tt-columns" role="region" aria-label="Kanban columns" tabIndex={0}>
          {columns.map((column, columnIndex) => {
            const cards = tasks.filter((task) => task.columnId === column.id).sort((a, b) => a.position - b.position || a.number - b.number);
            return (
              <section className="tt-column" aria-label={column.name} key={column.id} data-drop-active={target?.columnId === column.id || undefined}
                onDragOver={(event) => dragOver(event, column.id)} onDrop={(event) => drop(event, column.id, cards)}
                onDragLeave={(event) => {
                  if (target?.columnId === column.id && (!(event.relatedTarget instanceof Node) || !event.currentTarget.contains(event.relatedTarget))) setTarget(undefined);
                }}>
                <header className="tt-column-header">
                  <span className="tt-column-index" aria-hidden="true">{String(columnIndex + 1).padStart(2, '0')}</span>
                  <h2>{column.name}</h2>
                  <span className="tt-count" aria-label={`${cards.length} tasks`}>{cards.length}</span>
                </header>
                <ul className="tt-card-list">
                  {cards.map((task, index) => <li key={task.id} data-task-id={task.id}>
                    <TaskCard task={task} archived={false} column={column} columns={columns} onOpen={() => setSelected(task.id)} dragging={dragging === task.id} dropEdge={target?.cardId === task.id && dragging !== task.id ? target.edge : undefined}
                      movement={movable ? {
                        disabled: unavailable,
                        index,
                        count: cards.length,
                        reorder: !filtered,
                        move: (columnId, position) => { void action.run(() => moveTask(project.id, task.id, columnId, position)); },
                        start: (event) => startDrag(event, task),
                        end: endDrag,
                      } : undefined} />
                  </li>)}
                </ul>
                {!cards.length && taskResult.data && !taskResult.loading && <p className="tt-empty">{filtered ? 'No matching tasks' : 'No tasks yet'}</p>}
                {creatable && (creating === column.id ? (
                  <CreateTask key={column.id} project={project} column={column} users={users} action={action} onClose={() => setCreating(undefined)} />
                ) : <button type="button" className="tt-add" disabled={action.busy} onClick={() => { action.clearError(); setCreating(column.id); }}>+ Add task<span className="tt-visually-hidden"> to {column.name}</span></button>)}
              </section>
            );
          })}
        </div>
      )}
      {selected && <TaskDrawer key={selected} id={selected} session={session} project={project} archived={archived} columns={columns} users={users} onClose={() => setSelected(undefined)} onChange={refresh} />}
    </section>
  );
}
