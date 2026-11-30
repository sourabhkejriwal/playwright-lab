import type { AppMeta } from '~/lib/registry';

export const app: AppMeta = {
  id: 'board',
  name: 'Tasklane',
  tagline: 'A kanban board for a small product team',
  description:
    'Drag cards between columns, create tasks in a modal with a tag input and an assignee combobox, rename inline, ' +
    'undo a delete, filter through the URL and wait for a slow activity feed. Every change goes through a REST API.',
  path: '/apps/board',
  order: 30,
  topics: ['drag and drop', 'dialogs', 'keyboard', 'combobox', 'toasts', 'url state', 'waiting'],
};
