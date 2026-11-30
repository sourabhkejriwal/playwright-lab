/** Escapes text for HTML, then renders `backticks` as <code>. For trusted, authored strings only. */
export function inlineCode(text: string): string {
  const escaped = text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
  return escaped.replace(/`([^`]+)`/g, '<code>$1</code>');
}

/** The URL of the static study notes site that lives in the same repository. */
export const NOTES_URL = 'https://sourabhkejriwal.github.io/playwright-lab/';
export const REPO_URL = 'https://github.com/sourabhkejriwal/playwright-lab';
