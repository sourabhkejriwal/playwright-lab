/**
 * Tasklane's fixed vocabulary, shared by the server, the API docs and the islands (no server imports here).
 */
export const STATUSES = ['todo', 'in_progress', 'review', 'done'] as const;
export type Status = (typeof STATUSES)[number];

export const STATUS_LABELS: Record<Status, string> = {
  todo: 'To do',
  in_progress: 'In progress',
  review: 'Review',
  done: 'Done',
};

export const PRIORITIES = ['low', 'medium', 'high', 'urgent'] as const;
export type Priority = (typeof PRIORITIES)[number];

export const PRIORITY_LABELS: Record<Priority, string> = {
  low: 'Low',
  medium: 'Medium',
  high: 'High',
  urgent: 'Urgent',
};

/** The labels every board starts with. Tasks may also carry custom labels. */
export const DEFAULT_LABELS = ['bug', 'feature', 'chore', 'docs'] as const;

/** The made-up team a task can be assigned to. Shared catalogue data, not per user. */
export const MEMBERS = [
  { id: 'ava', name: 'Ava Lindqvist' },
  { id: 'kenji', name: 'Kenji Mori' },
  { id: 'noor', name: 'Noor Haddad' },
  { id: 'priya', name: 'Priya Raman' },
  { id: 'tomas', name: 'Tomas Reyes' },
] as const;
export type MemberId = (typeof MEMBERS)[number]['id'];

export const memberName = (id: string | null): string | null =>
  MEMBERS.find((m) => m.id === id)?.name ?? null;

export const PROJECT = { name: 'Website relaunch', key: 'WEB' } as const;

/** A task as the API returns it. */
export interface Task {
  id: string;
  key: string;
  number: number;
  title: string;
  description: string;
  status: Status;
  position: number;
  priority: Priority;
  labels: string[];
  assignee: string | null;
  dueDate: string | null;
  commentCount: number;
  version: number;
  createdAt: string;
  updatedAt: string;
}

export interface Comment {
  id: string;
  taskId: string;
  author: string;
  body: string;
  createdAt: string;
}

export interface Activity {
  id: string;
  actor: string;
  message: string;
  taskId: string | null;
  createdAt: string;
}

export interface LabelSummary {
  name: string;
  count: number;
}
