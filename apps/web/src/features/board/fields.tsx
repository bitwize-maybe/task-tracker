import { useState } from 'react';
import type { UserRef } from './api';

export function PersonField({ label, value, users, onChange, current, empty = 'None' }: {
  label: string;
  value: string;
  users: UserRef[];
  onChange: (value: string) => void;
  current?: UserRef | null;
  empty?: string;
}) {
  return (
    <label className="tt-field">
      <span>{label}</span>
      <select value={value} onChange={(event) => onChange(event.target.value)}>
        <option value="">{empty}</option>
        {value && !users.some((user) => user.id === value) && <option value={value}>{current?.name ?? 'Selected user'}</option>}
        {users.map((user) => <option key={user.id} value={user.id}>{user.name}</option>)}
      </select>
    </label>
  );
}

export function TaskFields({ values, onChange }: {
  values: { title: string; description: string; dueDate: string };
  onChange: (values: { title: string; description: string; dueDate: string }) => void;
}) {
  return (
    <>
      <label className="tt-field">
        <span>Title</span>
        <input required value={values.title} onChange={(event) => onChange({ ...values, title: event.target.value })} />
      </label>
      <label className="tt-field">
        <span>Description</span>
        <textarea value={values.description} rows={4} onChange={(event) => onChange({ ...values, description: event.target.value })} />
      </label>
      <label className="tt-field">
        <span>Due date</span>
        <input type="date" value={values.dueDate} onChange={(event) => onChange({ ...values, dueDate: event.target.value })} />
      </label>
    </>
  );
}

export function AssignmentField({ label, current, users, busy, onSave }: {
  label: string;
  current: UserRef | null;
  users: UserRef[];
  busy: boolean;
  onSave: (id: string | null) => Promise<boolean>;
}) {
  const [value, setValue] = useState(current?.id ?? '');
  return (
    <form className="tt-inline-form" onSubmit={(event) => { event.preventDefault(); void onSave(value || null); }}>
      <fieldset disabled={busy}>
        <PersonField label={label} value={value} users={users} onChange={setValue} current={current} />
        <button type="submit" disabled={value === (current?.id ?? '')}>Save {label.toLowerCase()}</button>
      </fieldset>
    </form>
  );
}

export function calendarDate(value: string) {
  return new Date(`${value.slice(0, 10)}T00:00:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

export function timestamp(value: string) {
  return new Date(value).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
}

export function isOverdue(value: string) {
  const due = new Date(`${value.slice(0, 10)}T00:00:00`);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return due < today;
}
