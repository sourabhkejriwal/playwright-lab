import type { AppMeta } from '~/lib/registry';

export const app: AppMeta = {
  id: 'widgets',
  name: 'Widget Lab',
  tagline: 'One tricky browser behaviour per page',
  description:
    'Small, realistic scenarios that isolate the parts of the browser tests trip over: native dialogs, new tabs and popups, nested iframes, shadow DOM, drag and drop, uploads, downloads, flaky networks and custom form controls.',
  path: '/apps/widgets',
  order: 50,
  topics: [
    'dialogs',
    'popups',
    'iframes',
    'shadow dom',
    'drag and drop',
    'uploads',
    'downloads',
    'auto-waiting',
    'retries',
    'polling',
    'keyboard',
    'clipboard',
  ],
};
