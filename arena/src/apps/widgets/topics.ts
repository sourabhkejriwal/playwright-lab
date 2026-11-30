/** The Widget Lab's pages, in the order the index and the navigation show them. */
export interface WidgetTopic {
  slug: string;
  /** Page heading and card title. */
  title: string;
  /** Short navigation label. */
  label: string;
  /** One sentence for the index card. */
  blurb: string;
  /** Playwright APIs the page is built to exercise. */
  apis: string[];
}

export const topics: WidgetTopic[] = [
  {
    slug: 'dialogs',
    title: 'Dialogs',
    label: 'Dialogs',
    blurb: 'Native alert, confirm and prompt, a custom modal that traps focus, and an unsaved-changes guard.',
    apis: ["page.on('dialog')", 'dialog.accept()', 'beforeunload'],
  },
  {
    slug: 'tabs',
    title: 'Tabs and popups',
    label: 'Tabs',
    blurb:
      'A link that opens a new tab, a popup that sends a value back, and a tab that opens after a delay.',
    apis: ["context.waitForEvent('page')", "page.waitForEvent('popup')"],
  },
  {
    slug: 'frames',
    title: 'Frames',
    label: 'Frames',
    blurb: 'A form inside an iframe, a code two frames deep, and a preview frame the parent page rewrites.',
    apis: ['frameLocator()', 'locator.contentFrame()'],
  },
  {
    slug: 'shadow-dom',
    title: 'Shadow DOM',
    label: 'Shadow DOM',
    blurb:
      'Custom elements with open shadow roots, one nested inside another, and a closed one you cannot reach.',
    apis: ['getByRole() pierces open shadow roots'],
  },
  {
    slug: 'drag-and-drop',
    title: 'Drag and drop',
    label: 'Drag & drop',
    blurb: 'Reorder a release checklist and move files between two folders with HTML5 drag events.',
    apis: ['locator.dragTo()', 'mouse.down() / up()'],
  },
  {
    slug: 'uploads',
    title: 'Uploads',
    label: 'Uploads',
    blurb: 'Single and multiple file inputs, a drop zone, and validation of file types and sizes.',
    apis: ['setInputFiles()', 'DataTransfer', "page.waitForEvent('filechooser')"],
  },
  {
    slug: 'downloads',
    title: 'Downloads',
    label: 'Downloads',
    blurb: 'CSV, JSON and dated text exports, and a report that takes a moment to prepare.',
    apis: ["page.waitForEvent('download')", 'download.suggestedFilename()'],
  },
  {
    slug: 'waiting',
    title: 'Waiting',
    label: 'Waiting',
    blurb:
      'Late elements, a countdown button, a list that re-renders, ids that change on every load and a spinner.',
    apis: ['auto-waiting', 'toBeEnabled()', 'toBeHidden()'],
  },
  {
    slug: 'network',
    title: 'Flaky network',
    label: 'Network',
    blurb: 'An endpoint that fails twice before it works, and an export job you poll until it is done.',
    apis: ['expect().toPass()', 'expect.poll()', 'page.route()'],
  },
  {
    slug: 'forms',
    title: 'Forms zoo',
    label: 'Forms',
    blurb:
      'Date picker, slider, switch, custom select, hover menus, tooltips, clipboard and keyboard shortcuts.',
    apis: ['keyboard.press()', 'hover()', 'clock.setFixedTime()', 'clipboard'],
  },
  {
    slug: 'visual',
    title: 'Visual snapshot',
    label: 'Visual',
    blurb: 'A pricing table that never changes, built for screenshot comparison, with one value to mask.',
    apis: ['toHaveScreenshot()', 'mask'],
  },
  {
    slug: 'accessibility',
    title: 'Accessibility check',
    label: 'A11y',
    blurb: 'A newsletter form with one deliberate accessibility bug, next to the fixed version.',
    apis: ['toHaveAccessibleName()', 'toMatchAriaSnapshot()'],
  },
];

export const widgetsNav = [
  { href: '/apps/widgets', label: 'All widgets' },
  ...topics.map((t) => ({ href: `/apps/widgets/${t.slug}`, label: t.label })),
];

export const getTopic = (slug: string): WidgetTopic => {
  const topic = topics.find((t) => t.slug === slug);
  if (!topic) throw new Error(`Unknown widget topic: ${slug}`);
  return topic;
};
