import { expect, type FrameLocator, type Locator } from '@playwright/test';
import { AppRoutes, Messages } from '../../enums/app/app';
import { SitePage } from './site.page';

export interface DocumentRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

export class PlaygroundPage extends SitePage {
  // ==================== Locators ====================

  get editor(): Locator {
    return this.page.getByRole('textbox', { name: 'locator', exact: true });
  }

  get editorContent(): Locator {
    return this.page.locator('.cm-content');
  }

  get editorError(): Locator {
    return this.page.locator('.cm-locator-error');
  }

  get result(): Locator {
    return this.page.getByRole('status').first();
  }

  get sample(): FrameLocator {
    return this.page.frameLocator('iframe[title="Sample page for trying locators"]');
  }

  get sampleHtml(): Locator {
    return this.sample.locator('html');
  }

  get highlights(): Locator {
    return this.sample.locator('.pl-box');
  }

  get strictError(): Locator {
    return this.page.getByRole('region', { name: 'strict mode error' });
  }

  get matches(): Locator {
    return this.page.getByRole('list', { name: 'Matched elements' });
  }

  get alert(): Locator {
    return this.page.getByRole('alert');
  }

  get useSuggestion(): Locator {
    return this.page.getByRole('button', { name: 'use this locator' });
  }

  get challengePassed(): Locator {
    return this.page.getByText(Messages.CHALLENGE_PASSED);
  }

  get nextChallenge(): Locator {
    return this.page.getByRole('button', { name: 'next challenge' });
  }

  // Plain CSS, so that what a test expects doesn't depend on the locator engine under test.
  sampleElements(css: string): Locator {
    return this.sample.locator(css);
  }

  highlightsIn(state: 'match' | 'strict' | 'target'): Locator {
    return this.sample.locator(`.pl-box[data-state="${state}"]`);
  }

  firstHighlightIn(state: 'match' | 'strict' | 'target'): Locator {
    return this.highlightsIn(state).first();
  }

  challenge(title: string, options: { exact?: boolean } = {}): Locator {
    return this.page.getByRole('button', { name: title, ...options });
  }

  challengeList(name: RegExp): Locator {
    return this.page.getByRole('region', { name });
  }

  // ==================== Actions ====================

  /**
   * Opens the playground and waits for CodeMirror to replace the fallback textarea.
   *
   * @returns Resolves when the editor is ready.
   */
  async goto(): Promise<void> {
    await this.visit(AppRoutes.PLAYGROUND);
    await expect(this.editorContent).toBeVisible();
    await expect(this.result).not.toHaveText(/loading/);
  }

  /**
   * Opens the playground and types into the editor at the moment it replaces the fallback textarea: right after
   * React reveals it, before that render's effects have run. This holds open the gap a fast visitor or test can hit.
   *
   * @param code - The locator expression to enter.
   * @returns Resolves when the editor is ready.
   */
  async typeAsEditorAppears(code: string): Promise<void> {
    await this.page.addInitScript((text) => {
      const observer = new MutationObserver((records) => {
        for (const { target } of records) {
          const content = (target as HTMLElement).hidden
            ? null
            : (target as Element).querySelector('.cm-content');
          if (!(content instanceof HTMLElement)) continue;
          observer.disconnect();
          content.focus();
          document.getSelection()?.selectAllChildren(content);
          document.execCommand('insertText', false, text);
          return;
        }
      });
      observer.observe(document, { subtree: true, attributes: true, attributeFilter: ['hidden'] });
    }, code);
    await this.goto();
  }

  /**
   * Measures elements in the sample page's document, so the iframe's scroll position doesn't matter.
   *
   * @param elements - The elements to measure.
   * @returns One rectangle per element, in document order.
   */
  documentRects(elements: Locator): Promise<DocumentRect[]> {
    return elements.evaluateAll((nodes) =>
      nodes.map((node) => {
        const rect = node.getBoundingClientRect();
        const view = node.ownerDocument.defaultView;
        return {
          left: rect.left + (view?.scrollX ?? 0),
          top: rect.top + (view?.scrollY ?? 0),
          width: rect.width,
          height: rect.height,
        };
      }),
    );
  }

  /**
   * Tells whether an element is fully inside the part of the sample page the iframe shows.
   *
   * @param element - The element to check.
   * @returns True when the whole element is in view.
   */
  isInSampleView(element: Locator): Promise<boolean> {
    return element.evaluate((node) => {
      const rect = node.getBoundingClientRect();
      return rect.top >= 0 && rect.bottom <= (node.ownerDocument.defaultView?.innerHeight ?? 0);
    });
  }

  /**
   * Reads the color a highlight is drawn in and the sample page's value for its design token.
   *
   * @param highlight - The highlight box.
   * @param token - The CSS custom property the highlight should use.
   * @returns The drawn color and the token's value.
   */
  highlightColor(highlight: Locator, token: string): Promise<{ drawn: string; token: string }> {
    return highlight.evaluate((node, name) => {
      const read = (element: Element, property: string): string =>
        getComputedStyle(element).getPropertyValue(property).trim();
      return { drawn: read(node, '--pl-color'), token: read(node.ownerDocument.documentElement, name) };
    }, token);
  }

  /**
   * Keeps the browser's selectionchange events from CodeMirror until `release` runs, as a busy browser can
   * deliver them late.
   *
   * @returns A function that delivers the held event.
   */
  async holdSelectionChanges(): Promise<{ release: () => Promise<void> }> {
    await this.page.evaluate(() => {
      const hold = (event: Event): void => event.stopImmediatePropagation();
      document.addEventListener('selectionchange', hold, { capture: true });
      (window as Window & { releaseSelection?: () => void }).releaseSelection = () => {
        document.removeEventListener('selectionchange', hold, { capture: true });
        document.dispatchEvent(new Event('selectionchange'));
      };
    });
    return {
      release: () =>
        this.page.evaluate(() => (window as Window & { releaseSelection?: () => void }).releaseSelection?.()),
    };
  }

  /**
   * Selects the editor's text while keeping the browser's selectionchange event from CodeMirror until
   * `release` runs. This holds open the moment between a visitor selecting text and the editor hearing about it.
   *
   * @returns A function that delivers the held event.
   */
  async selectBeforeEditorNotices(): Promise<{ release: () => Promise<void> }> {
    const held = await this.holdSelectionChanges();
    await this.editorContent.evaluate((content) => {
      (content as HTMLElement).focus();
      document.getSelection()?.selectAllChildren(content);
    });
    return held;
  }

  /**
   * Replaces the editor's text, selecting it with the keyboard as a visitor would.
   *
   * Not fill() or selectText(): both select with a DOM range that CodeMirror only learns about from a later
   * selectionchange event. Focusing the editor schedules an update that writes CodeMirror's own selection back
   * to the page, so on a busy machine that update can land first and collapse the range to a caret at the
   * start, and the new text lands in front of the old. On Android the same unread range leaves EditContext
   * typing beside the old text. Select-all runs CodeMirror's own command, so its state holds the selection
   * from the start and every later update keeps it.
   *
   * @param code - The locator expression to enter.
   * @returns Resolves when the text has been inserted.
   */
  async enterLocator(code: string): Promise<void> {
    await this.editor.focus();
    await this.page.keyboard.press('ControlOrMeta+A');
    await this.page.keyboard.insertText(code);
  }
}
