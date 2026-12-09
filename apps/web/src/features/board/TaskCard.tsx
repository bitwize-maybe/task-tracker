import type { DragEvent } from 'react';
import type { Column, Task } from './api';
import { calendarDate, isOverdue } from './fields';

export default function TaskCard({ task, column, columns, archived, dragging, dropEdge, onOpen, movement }: {
  task: Task;
  column: Column | undefined;
  columns: Column[];
  archived: boolean;
  dragging?: boolean;
  dropEdge?: 'before' | 'after';
  onOpen: () => void;
  movement?: {
    disabled: boolean;
    index: number;
    count: number;
    reorder: boolean;
    move: (columnId: string, index?: number) => void;
    start: (event: DragEvent) => void;
    end: () => void;
  };
}) {
  const overdue = !archived && Boolean(task.dueDate && isOverdue(task.dueDate));

  return (
    <article className="tt-card" data-drop-edge={dropEdge} data-dragging={dragging || undefined}>
      <header className="tt-card-header">
        <span className="tt-number">#{task.number}</span>
        {movement && <span className="tt-grip" aria-hidden="true" title="Drag to move" draggable={!movement.disabled} onDragStart={movement.start} onDragEnd={movement.end} />}
      </header>
      <button className="tt-card-link" type="button" onClick={onOpen}>{task.title}</button>
      <dl className="tt-card-meta">
        <div><dt>Assignee</dt><dd>{task.assignee?.name ?? 'Unassigned'}</dd></div>
        {task.reviewer && <div><dt>Reviewer</dt><dd>{task.reviewer.name}</dd></div>}
        {archived && column && <div><dt>Column</dt><dd>{column.name}</dd></div>}
        {archived && task.archivedAt && <div><dt>Archived</dt><dd><time dateTime={task.archivedAt}>{calendarDate(task.archivedAt)}</time></dd></div>}
      </dl>
      <footer className="tt-card-footer">
        {task.dueDate && <time className={overdue ? 'tt-overdue' : undefined} dateTime={task.dueDate}>{overdue ? 'Overdue: ' : 'Due '}{calendarDate(task.dueDate)}</time>}
        <span>{task.commentCount} {task.commentCount === 1 ? 'comment' : 'comments'}</span>
      </footer>
      {movement && <details className="tt-card-move">
        <summary>Move<span className="tt-visually-hidden"> task #{task.number}</span></summary>
        <label className="tt-field">
          <span>Destination</span>
          <select value={task.columnId} disabled={movement.disabled} onChange={(event) => movement.move(event.target.value)}>
            {columns.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
          </select>
        </label>
        {movement.reorder && movement.count > 1 && <div className="tt-actions">
          <button type="button" disabled={movement.disabled || movement.index === 0} onClick={() => movement.move(task.columnId, movement.index - 1)}>Up</button>
          <button type="button" disabled={movement.disabled || movement.index === movement.count - 1} onClick={() => movement.move(task.columnId, movement.index + 1)}>Down</button>
        </div>}
      </details>}
    </article>
  );
}
