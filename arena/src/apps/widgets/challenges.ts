import type { Challenge } from '~/lib/registry';

const spec = (name: string) => `tests/challenges/widgets/${name}.spec.ts`;

export const challenges: Challenge[] = [
  {
    slug: 'widgets-native-dialogs',
    app: 'widgets',
    title: 'Answer alert, confirm and prompt',
    difficulty: 'easy',
    xp: 25,
    skills: ['dialogs', 'events'],
    summary:
      'Handle the three native browser dialogs: read their messages and accept them, typing into the prompt.',
    start: '/apps/widgets/dialogs',
    steps: [
      'In Project settings, click `Show maintenance notice` and accept the alert.',
      'Click `Delete draft` and accept the confirm dialog.',
      'Click `Rename project` and answer the prompt with `Artemis`.',
    ],
    acceptance: [
      'The alert says `Scheduled maintenance: Saturday 02:00–04:00 UTC.` and the status then reads `Maintenance notice acknowledged.`',
      'The confirm dialog is of type `confirm`, and the status reads `Draft "Q3 roadmap" deleted.`',
      'The prompt offered `Apollo` as its default value, and the status reads `Project renamed to "Artemis".`',
    ],
    hints: [
      "Register `page.once('dialog', …)` before the click that opens the dialog; a dialog blocks the page until it is answered.",
      'Assert on what you captured after the click, not inside the handler.',
    ],
    solution: spec('native-dialogs'),
  },
  {
    slug: 'widgets-dismiss-dialogs',
    app: 'widgets',
    title: 'Dismiss versus accept',
    difficulty: 'easy',
    xp: 30,
    skills: ['dialogs', 'beforeunload'],
    summary:
      'Cancel a confirm and a prompt, see what Playwright does when nobody handles a dialog, and stay on a page with unsaved changes.',
    start: '/apps/widgets/dialogs',
    steps: [
      'Click `Delete draft` and dismiss the confirm dialog.',
      'Click `Delete draft` again without registering any dialog handler.',
      'Click `Rename project` and dismiss the prompt.',
      'In Edit profile, change the Display name to `Sam R.`, then click `Leave to the Widget Lab index` and dismiss the beforeunload dialog.',
    ],
    acceptance: [
      'After each cancelled confirm the status reads `Kept the draft "Q3 roadmap".`',
      'After the cancelled prompt the status reads `Rename cancelled.`',
      'The beforeunload dialog appears, the page stays on /apps/widgets/dialogs and still shows `Unsaved changes`.',
    ],
    hints: [
      'With no `dialog` listener, Playwright dismisses dialogs for you: confirm returns false and prompt returns null.',
      'A beforeunload dialog only appears once the user has interacted with the page, which typing into a field does.',
    ],
    solution: spec('dismiss-dialogs'),
  },
  {
    slug: 'widgets-new-tab',
    app: 'widgets',
    title: 'Read a value from a new tab',
    difficulty: 'medium',
    xp: 50,
    skills: ['tabs', 'events', 'auto-waiting'],
    summary:
      'Follow a target=_blank link and a tab that opens on its own after a delay, and read values from both.',
    start: '/apps/widgets/tabs',
    steps: [
      'Click `Open shipping label`; it opens a new tab.',
      'Read the tracking number in the new tab, then close it.',
      'Click `Generate invoice`. About 1.5 seconds later a second tab opens with the invoice.',
    ],
    acceptance: [
      'The label tab shows the tracking number `TRK-1042-1598`.',
      'While the invoice is generating, the Billing status reads `Generating invoice INV-2026-0042…`.',
      'The invoice tab has the heading `Invoice INV-2026-0042` and shows `Total due: €1,284.50`.',
    ],
    hints: [
      "Start `context.waitForEvent('page')` before the click, then await it after.",
      'The delayed tab needs no special handling: the event promise simply resolves later.',
    ],
    solution: spec('new-tab'),
  },
  {
    slug: 'widgets-popup-message',
    app: 'widgets',
    title: 'A popup that answers back',
    difficulty: 'medium',
    xp: 55,
    skills: ['popups', 'postMessage'],
    summary:
      'Pick an address in a window.open popup that sends it to the opener with postMessage and closes itself.',
    start: '/apps/widgets/tabs',
    steps: [
      'In Checkout, click `Choose delivery address`; a popup window opens.',
      'In the popup, click `Use Office address`.',
    ],
    acceptance: [
      'The popup closes by itself.',
      'The Checkout status reads `Delivering to Office: 22 Canal Street, Leeds LS1 4AB`.',
    ],
    hints: [
      "`page.waitForEvent('popup')` gives you the popup's Page.",
      "To wait for it to close, start `popup.waitForEvent('close')` before the click that closes it.",
    ],
    solution: spec('popup-message'),
  },
  {
    slug: 'widgets-nested-frames',
    app: 'widgets',
    title: 'Forms and codes inside iframes',
    difficulty: 'medium',
    xp: 50,
    skills: ['iframes', 'frameLocator'],
    summary:
      'Fill a form inside an iframe, read a code two frames deep, and check a frame the parent page rewrites.',
    start: '/apps/widgets/frames',
    steps: [
      'In the `Newsletter signup` frame, enter `qa@example.test`, choose `Monthly roundup` and click `Subscribe`.',
      'Inside the `Partner portal` frame, open the `Rewards voucher` frame and read the voucher code.',
      'Set the Headline to `Release 2.0 is live` and click `Update preview`.',
    ],
    acceptance: [
      "The frame's status reads `Subscribed qa@example.test to the monthly roundup.`",
      'The voucher code is `FRAME-7Q2X`.',
      "The `Email preview` frame's heading becomes `Release 2.0 is live` and it shows `Revision 1`.",
    ],
    hints: [
      "Enter a frame with `page.frameLocator(…)` or `page.getByTitle('Newsletter signup').contentFrame()`; chain the same call to go one level deeper.",
      'Wait for the preview frame to show its original headline before clicking: it may still be loading.',
    ],
    solution: spec('nested-frames'),
  },
  {
    slug: 'widgets-shadow-dom',
    app: 'widgets',
    title: 'A form inside shadow DOM',
    difficulty: 'medium',
    xp: 50,
    skills: ['shadow dom', 'locators'],
    summary:
      'Fill a form that lives in an open shadow root, click a button two shadow roots deep, and prove a closed root is out of reach.',
    start: '/apps/widgets/shadow-dom',
    steps: [
      'In Billing, enter Cardholder name `Sam Rivera`, choose the `Enterprise` plan, enter Billing email `billing@example.test` and click `Save billing details`.',
      'In the Team directory, click `Message Priya Shah`.',
      'Try to find the `Reveal recovery codes` button inside the closed shadow root.',
    ],
    acceptance: [
      'The billing status reads `Saved billing details for Sam Rivera on the Enterprise plan. Receipts go to billing@example.test.`',
      'The team directory shows `Started a conversation with Priya Shah.`',
      'No `Reveal recovery codes` button can be located (count 0), even though it is on screen.',
    ],
    hints: ['Role, label and text locators pierce open shadow roots automatically. XPath does not.'],
    solution: spec('shadow-dom'),
  },
  {
    slug: 'widgets-sortable-list',
    app: 'widgets',
    title: 'Reorder by drag and drop',
    difficulty: 'medium',
    xp: 55,
    skills: ['drag and drop', 'dragTo'],
    summary:
      'Reorder a release checklist with HTML5 drag and drop, save it, and move a file between folders.',
    start: '/apps/widgets/drag-and-drop',
    steps: [
      'Drag `Run tests` onto `Write changelog` (it takes that place, at the top).',
      'Click `Move Bump version up`, then click `Save order`.',
      'In the File manager, drag `invoice-0042.pdf` from Inbox to Archive.',
    ],
    acceptance: [
      'The status reads `Saved order: Run tests, Bump version, Write changelog, Tag release, Deploy to production.`',
      'The folders are headed `Inbox (2)` and `Archive (2)`, and the Archive list contains `invoice-0042.pdf`.',
    ],
    hints: ['`source.dragTo(target)` fires real dragstart, dragover and drop events in Chromium.'],
    solution: spec('sortable-list'),
  },
  {
    slug: 'widgets-upload-files',
    app: 'widgets',
    title: 'Upload files and check their hashes',
    difficulty: 'medium',
    xp: 60,
    skills: ['uploads', 'setInputFiles', 'api'],
    summary:
      'Upload one file, then two at once, then drop one on the drop zone, and check the server saw exactly your bytes.',
    start: '/apps/widgets/uploads',
    steps: [
      'Upload a 3-line `contacts.csv` built in memory through the `Contacts file` input.',
      'Upload `notes.txt` and `todo.txt` together through the `Attachments` input.',
      'Drop `dropped.csv` on the Drop zone by dispatching a `drop` event that carries a `DataTransfer`.',
    ],
    acceptance: [
      'The Uploaded files table shows each file with its size in bytes, its line count and the SHA-256 you compute in the test with `node:crypto`.',
      '`GET /api/widgets/uploads` returns `total: 4` and the same hashes.',
    ],
    hints: [
      '`setInputFiles({ name, mimeType, buffer })` needs no file on disk.',
      "Build the DataTransfer inside the page with `page.evaluateHandle`, then `locator.dispatchEvent('drop', { dataTransfer })`.",
    ],
    solution: spec('upload-files'),
  },
  {
    slug: 'widgets-upload-rejected',
    app: 'widgets',
    title: 'Rejected uploads',
    difficulty: 'easy',
    xp: 30,
    skills: ['uploads', 'filechooser', 'validation'],
    summary:
      'Pick files through the file chooser and check that wrong types and oversized files are refused.',
    start: '/apps/widgets/uploads',
    steps: [
      'Click `Browse files` and, in the file chooser, pick `scan.pdf`, `huge.csv` (just over 1 MB) and `ok.txt`.',
    ],
    acceptance: [
      'An alert lists `scan.pdf: only .csv and .txt files are allowed.` and `huge.csv: files must be 1 MB or smaller.`',
      'Only `ok.txt` appears in the Uploaded files table.',
      'The API refuses a .pdf too: `POST /api/widgets/uploads` answers 422 with code `unsupported_type`.',
    ],
    hints: ["`page.waitForEvent('filechooser')` before the click, then `fileChooser.setFiles([...])`."],
    solution: spec('upload-rejected'),
  },
  {
    slug: 'widgets-downloads',
    app: 'widgets',
    title: 'Check downloaded files',
    difficulty: 'medium',
    xp: 55,
    skills: ['downloads', 'events'],
    summary:
      "Download a CSV, a JSON export, a file named with today's date and a report that takes two seconds to prepare.",
    start: '/apps/widgets/downloads',
    steps: [
      "Click `Export contacts (CSV)`, `Export settings (JSON)` and `Download today's notes`, catching each download.",
      'Click `Download annual report` and wait for it while the page says it is preparing.',
    ],
    acceptance: [
      '`contacts.csv` starts with the header `name,email,company,city` and lists `Ada Lovelace`.',
      "`settings-export.json` parses as JSON and its `account` is your account's email.",
      "The notes file is named `meeting-notes-YYYY-MM-DD.txt` with today's UTC date.",
      'While preparing, the status reads `Preparing the annual report…`; then `annual-report.csv` arrives with 5 lines.',
    ],
    hints: [
      '`const download = await downloadPromise; await download.path()` gives you a local copy to read.',
    ],
    solution: spec('downloads'),
  },
  {
    slug: 'widgets-waiting',
    app: 'widgets',
    title: 'Wait without sleeping',
    difficulty: 'easy',
    xp: 30,
    skills: ['auto-waiting', 'web-first assertions'],
    summary:
      'Late content, a countdown button, a spinner, ids that change on every load and a list that re-renders: no waitForTimeout allowed.',
    start: '/apps/widgets/waiting',
    steps: [
      'Click `Generate summary`; the result appears about 2 seconds later.',
      'Wait for `Accept terms` to become enabled (3 s countdown) and click it.',
      'Wait for the inventory spinner to go away.',
      "Apply the coupon `SAVE10` (the input's id changes on every load).",
      'Mark two notifications as read, one after the other.',
    ],
    acceptance: [
      'The summary shows `18 tasks done, 3 overdue, 5 in review.`',
      'The terms status reads `Terms accepted.`',
      'The `Loading inventory` progress bar is hidden and the table shows `USB-C hub` as `Out of stock`.',
      'The coupon status reads `Coupon SAVE10 applied: 10% off your order.`',
      'The notifications status reads `1 unread`.',
    ],
    hints: [
      'Every assertion and action waits on its own; the default expect timeout (7 s here) covers all of these delays.',
      'Locate the coupon by its label. An ElementHandle to a notification button goes stale after the list re-renders; a locator does not.',
    ],
    solution: spec('waiting'),
  },
  {
    slug: 'widgets-flaky-retry',
    app: 'widgets',
    title: 'Retry a flaky endpoint',
    difficulty: 'medium',
    xp: 55,
    skills: ['retries', 'toPass', 'api'],
    summary:
      'An endpoint that fails twice with 503 before it works: retry through the UI and through the API.',
    start: '/apps/widgets/network',
    steps: [
      'Open the page: the first load of the exchange rates fails. Click `Retry` until the rates appear.',
      'Through the API, call `GET /api/widgets/flaky?key=api-check` until it answers 200.',
    ],
    acceptance: [
      'An alert says the rates could not be loaded, before they finally are.',
      'The status reads `Rates loaded after 3 attempts.` and the table shows USD at `1.0842`.',
      "The API's first call answers 503 with code `service_unavailable`; the call that succeeds reports `attempt: 3`.",
    ],
    hints: [
      'Wrap "click Retry, then expect the table" in `expect(async () => { … }).toPass()`, with a short timeout on the inner expect.',
      'The counter is per user and key: a fresh account, a new key or `POST /api/widgets/reset` starts it over.',
    ],
    solution: spec('flaky-retry'),
  },
  {
    slug: 'widgets-export-job',
    app: 'widgets',
    title: 'Poll an export job until it is done',
    difficulty: 'hard',
    xp: 100,
    skills: ['polling', 'expect.poll', 'api', 'downloads'],
    summary:
      'Start a background export, poll its status through queued and running to done, and download the result.',
    start: '/apps/widgets/network',
    steps: [
      'Create a job with `POST /api/widgets/jobs` and body `{ "dataset": "orders" }`.',
      'Try to download it straight away from `/api/widgets/jobs/{id}/download`.',
      'Poll `GET /api/widgets/jobs/{id}` until its status is `done`, then download it.',
      'In the UI, click `Export orders`, wait for the export, then click `Download orders-export.csv`.',
    ],
    acceptance: [
      'The new job is `queued`; the early download answers 409 with code `job_not_ready`.',
      'While polling you saw the status `running` with a progress between 1 and 99.',
      'The finished export is a CSV with the header `order_id,customer,total_cents,status` and 12 orders.',
      'In the UI the status reads `Export ready.` and the download is named `orders-export.csv`.',
    ],
    hints: [
      "`expect.poll(fn, { intervals: [250, 500, 1000], timeout: 10_000 }).toBe('done')` calls `fn` until the value matches.",
      'Record every status you see inside the polled function to assert on the journey afterwards.',
    ],
    solution: spec('export-job'),
  },
  {
    slug: 'widgets-custom-controls',
    app: 'widgets',
    title: 'Date picker, slider, switch and select',
    difficulty: 'medium',
    xp: 60,
    skills: ['custom controls', 'clock', 'aria'],
    summary:
      'Drive a calendar date picker with past dates disabled, a range slider, a toggle switch and an ARIA listbox.',
    start: '/apps/widgets/forms',
    steps: [
      'Fix the browser clock to 10 March 2026, 10:00, before opening the page.',
      'Click `Choose date`, check that 9 March is disabled, go to the next month and pick 15 April 2026.',
      'Set Monthly budget to 320, turn on Email notifications and choose the `Express (1–2 days)` shipping speed.',
      'Click `Save preferences`.',
    ],
    acceptance: [
      'The calendar opens on `March 2026`, `9 March 2026` and `Previous month` are disabled, and the Delivery date input then holds `2026-04-15`.',
      'The slider output reads `€320 per month` and the switch is checked.',
      'The status reads `Saved: delivery on 2026-04-15, budget €320 per month, email notifications on, shipping Express (1–2 days).`',
    ],
    hints: [
      "`page.clock.setFixedTime(new Date('2026-03-10T10:00:00'))` fixes `Date` but lets timers run.",
      '`fill()` works on range inputs. A `role="switch"` element can be checked with `toBeChecked()`.',
    ],
    solution: spec('custom-controls'),
  },
  {
    slug: 'widgets-keyboard-shortcuts',
    app: 'widgets',
    title: 'Keyboard shortcuts and a command palette',
    difficulty: 'medium',
    xp: 50,
    skills: ['keyboard', 'dialogs', 'combobox'],
    summary:
      'Open a help dialog with ?, a command palette with Ctrl+K, and run commands by typing and with the arrow keys.',
    start: '/apps/widgets/forms',
    steps: [
      'Press `?` to open the help dialog, then `Escape` to close it.',
      'Press `Ctrl+K` (⌘K on a Mac), type `exp` and press `Enter`.',
      'Open the palette again, press `ArrowDown` twice and `Enter`.',
    ],
    acceptance: [
      'The `Keyboard shortcuts` dialog opens and closes again.',
      'The `Search commands` box is focused when the palette opens, and filtering leaves only `Export orders`.',
      'The status reads `Ran command: Export orders`, then `Ran command: Invite teammate`.',
    ],
    hints: ["`page.keyboard.press('ControlOrMeta+K')` works on every platform."],
    solution: spec('keyboard-shortcuts'),
  },
  {
    slug: 'widgets-clipboard',
    app: 'widgets',
    title: 'Copy to the clipboard',
    difficulty: 'medium',
    xp: 50,
    skills: ['clipboard', 'permissions'],
    summary: 'Click a copy button, then read the clipboard back to prove what was copied. Chromium only.',
    start: '/apps/widgets/forms',
    steps: ['Grant clipboard permissions to the browser context.', 'In Invite friends, click `Copy link`.'],
    acceptance: [
      'The status reads `Copied!`.',
      'The clipboard holds `https://arena.example.test/r/WIDGET-42`.',
    ],
    hints: [
      "`test.use({ permissions: ['clipboard-read', 'clipboard-write'] })`, then `page.evaluate(() => navigator.clipboard.readText())`.",
      'Firefox and WebKit do not let Playwright grant these permissions, so skip them.',
    ],
    solution: spec('clipboard'),
  },
];
