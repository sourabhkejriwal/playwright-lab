/**
 * Custom elements for the Shadow DOM page. Page styles don't reach into a shadow root, so each one carries
 * its own small stylesheet; CSS custom properties (the app's colour tokens) do inherit through the boundary.
 */
const baseCss = `
  :host { display: block; font: inherit; color: var(--app-text); }
  * { box-sizing: border-box; }
  h3 { margin: 0 0 .5rem; font-size: 1rem; }
  form { display: grid; gap: .6rem; }
  label { display: grid; gap: .25rem; font-size: .875rem; }
  input, select { font: inherit; border: 1px solid var(--app-line-strong); border-radius: .5rem; padding: .45rem .7rem;
    background: var(--app-surface); color: var(--app-text); width: 100%; }
  button { font: inherit; font-weight: 600; border: 0; border-radius: .5rem; padding: .5rem 1rem; cursor: pointer;
    background: var(--app-accent); color: var(--app-on-accent); justify-self: start; }
  :focus-visible { outline: 2px solid var(--app-accent); outline-offset: 2px; }
  [role="status"] { margin: .5rem 0 0; min-height: 1.5rem; font-size: .875rem; background: var(--app-raised);
    border-radius: .25rem; padding: .3rem .6rem; }
  .muted { color: var(--app-muted); font-size: .875rem; margin: 0; }
  .box { border: 1px dashed var(--app-line-strong); border-radius: .5rem; padding: .75rem; }
`;

function sheet(css: string): HTMLStyleElement {
  const style = document.createElement('style');
  style.textContent = baseCss + css;
  return style;
}

/** A billing form inside an open shadow root. */
class BillingForm extends HTMLElement {
  connectedCallback() {
    if (this.shadowRoot) return;
    const root = this.attachShadow({ mode: 'open' });
    root.append(sheet(''));
    const wrap = document.createElement('div');
    wrap.innerHTML = `
      <h3>Billing details</h3>
      <form novalidate>
        <label>Cardholder name <input name="holder" autocomplete="cc-name"></label>
        <label>Plan
          <select name="plan"><option>Starter</option><option selected>Team</option><option>Enterprise</option></select>
        </label>
        <label>Billing email <input name="email" type="email"></label>
        <button type="submit">Save billing details</button>
      </form>
      <p role="status"></p>`;
    root.append(wrap);
    const form = wrap.querySelector('form')!;
    const status = wrap.querySelector<HTMLElement>('[role="status"]')!;
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      const data = new FormData(form);
      const holder = String(data.get('holder') ?? '').trim();
      const email = String(data.get('email') ?? '').trim();
      if (!holder || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
        status.textContent = 'Enter the cardholder name and a valid billing email.';
        return;
      }
      status.textContent = `Saved billing details for ${holder} on the ${data.get('plan')} plan. Receipts go to ${email}.`;
    });
  }
}

/** The inner element: a member badge with its own open shadow root. */
class MemberBadge extends HTMLElement {
  connectedCallback() {
    if (this.shadowRoot) return;
    const name = this.getAttribute('name') ?? 'Unknown';
    const role = this.getAttribute('role-label') ?? 'Member';
    const since = this.getAttribute('since') ?? '';
    const root = this.attachShadow({ mode: 'open' });
    root.append(sheet('.badge { display: flex; flex-wrap: wrap; gap: .5rem; align-items: center; }'));
    const wrap = document.createElement('div');
    wrap.className = 'box';
    wrap.innerHTML = `
      <div class="badge"><strong></strong><span class="muted"></span></div>
      <p class="muted since"></p>
      <button type="button"></button>
      <p role="status"></p>`;
    wrap.querySelector('strong')!.textContent = name;
    wrap.querySelector('.badge .muted')!.textContent = role;
    wrap.querySelector('.since')!.textContent = since ? `Member since ${since}` : '';
    const button = wrap.querySelector('button')!;
    button.textContent = `Message ${name}`;
    button.addEventListener('click', () => {
      wrap.querySelector('[role="status"]')!.textContent = `Started a conversation with ${name}.`;
    });
    root.append(wrap);
  }
}

/** The outer element: a team card whose shadow root contains member badges (shadow inside shadow). */
class TeamCard extends HTMLElement {
  connectedCallback() {
    if (this.shadowRoot) return;
    const root = this.attachShadow({ mode: 'open' });
    root.append(sheet('.members { display: grid; gap: .5rem; }'));
    const wrap = document.createElement('div');
    wrap.innerHTML = `
      <h3></h3>
      <p class="muted">2 members</p>
      <div class="members">
        <wl-member-badge name="Priya Shah" role-label="Owner" since="2021"></wl-member-badge>
        <wl-member-badge name="Tom Becker" role-label="Developer" since="2024"></wl-member-badge>
      </div>`;
    wrap.querySelector('h3')!.textContent = `Team ${this.getAttribute('team') ?? ''}`.trim();
    root.append(wrap);
  }
}

/** A closed shadow root: element.shadowRoot is null, and Playwright's locators can't see inside. */
class RecoveryCodes extends HTMLElement {
  connectedCallback() {
    if (this.dataset.ready) return;
    this.dataset.ready = '1';
    const root = this.attachShadow({ mode: 'closed' });
    root.append(sheet(''));
    const wrap = document.createElement('div');
    wrap.className = 'box';
    wrap.innerHTML = `
      <h3>Recovery codes</h3>
      <button type="button">Reveal recovery codes</button>
      <p role="status"></p>`;
    wrap.querySelector('button')!.addEventListener('click', () => {
      wrap.querySelector('[role="status"]')!.textContent = 'RC-4821 · RC-9930 · RC-1177';
    });
    root.append(wrap);
  }
}

export function defineWidgetElements(): void {
  const defs: [string, CustomElementConstructor][] = [
    ['wl-billing-form', BillingForm],
    ['wl-member-badge', MemberBadge],
    ['wl-team-card', TeamCard],
    ['wl-recovery-codes', RecoveryCodes],
  ];
  for (const [name, ctor] of defs) if (!customElements.get(name)) customElements.define(name, ctor);
}
