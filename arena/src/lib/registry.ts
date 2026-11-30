/**
 * Practice apps and challenges register themselves by file convention, so features never edit a shared list:
 *   src/apps/<id>/meta.ts        → `export const app: AppMeta`
 *   src/apps/<id>/challenges.ts  → `export const challenges: Challenge[]`
 * Reference solutions live at tests/challenges/<app>/<name>.spec.ts and are named in `Challenge.solution`.
 */
export type Difficulty = 'easy' | 'medium' | 'hard';

export interface AppMeta {
  /** Folder name under src/apps and URL segment: /apps/<id>. */
  id: string;
  name: string;
  /** One line under the name. */
  tagline: string;
  /** Two or three sentences for the apps page. */
  description: string;
  /** Where the app starts, e.g. /apps/bank. */
  path: string;
  /** Position on the apps page (lower first). */
  order: number;
  /** Topics the app exercises, shown as tags. */
  topics: string[];
}

export interface Challenge {
  /** Globally unique, kebab-case, prefixed with the app id: `bank-transfer-confirm`. */
  slug: string;
  app: string;
  title: string;
  difficulty: Difficulty;
  xp: number;
  /** Playwright skills practised, e.g. ['dialogs', 'auto-waiting']. Short, lowercase. */
  skills: string[];
  /** One sentence for the catalogue card. */
  summary: string;
  /** The page a test starts from. */
  start: string;
  /** What to automate, in order. Plain text; `backticks` render as code. */
  steps: string[];
  /** What the finished test must assert. */
  acceptance: string[];
  hints?: string[];
  /** Path of the reference spec, relative to arena/: tests/challenges/<app>/<name>.spec.ts */
  solution: string;
}

const appModules = import.meta.glob<{ app: AppMeta }>('../apps/*/meta.ts', { eager: true });
const challengeModules = import.meta.glob<{ challenges: Challenge[] }>('../apps/*/challenges.ts', {
  eager: true,
});

export const apps: AppMeta[] = Object.values(appModules)
  .map((m) => m.app)
  .sort((a, b) => a.order - b.order || a.name.localeCompare(b.name));

const difficultyRank: Record<Difficulty, number> = { easy: 0, medium: 1, hard: 2 };

export const challenges: Challenge[] = Object.values(challengeModules)
  .flatMap((m) => m.challenges)
  .sort(
    (a, b) =>
      (apps.find((x) => x.id === a.app)?.order ?? 99) - (apps.find((x) => x.id === b.app)?.order ?? 99) ||
      difficultyRank[a.difficulty] - difficultyRank[b.difficulty] ||
      a.title.localeCompare(b.title),
  );

export const getApp = (id: string): AppMeta | undefined => apps.find((a) => a.id === id);
export const getChallenge = (slug: string): Challenge | undefined => challenges.find((c) => c.slug === slug);

const solutions = import.meta.glob<string>('/tests/challenges/**/*.spec.ts', {
  query: '?raw',
  import: 'default',
});

/** The reference spec's source, or null if the file is missing. */
export async function getSolutionSource(challenge: Challenge): Promise<string | null> {
  const load = solutions[`/${challenge.solution}`];
  return load ? load() : null;
}

/**
 * API reference, also discovered by convention: `src/apps/<id>/api-docs.ts` exports `apiDocs: ApiDocGroup`.
 * The /docs/api page renders every group.
 */
export interface ApiEndpointDoc {
  method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  /** e.g. /api/board/tasks/{id} */
  path: string;
  summary: string;
  /** Query or path parameters: name → description. */
  params?: Record<string, string>;
  /** Example JSON request body. */
  body?: unknown;
  /** Example JSON response body (success). */
  response?: unknown;
  /** Status codes this endpoint can return, with what each means here. */
  statuses?: Record<number, string>;
  /** Defaults to true: needs a session cookie or `Authorization: Bearer <token>`. */
  auth?: boolean;
}

export interface ApiDocGroup {
  /** App id this group belongs to (or 'auth' for account endpoints). */
  id: string;
  title: string;
  description: string;
  order: number;
  endpoints: ApiEndpointDoc[];
}

const apiDocModules = import.meta.glob<{ apiDocs: ApiDocGroup }>('../apps/*/api-docs.ts', { eager: true });

export const apiDocs: ApiDocGroup[] = Object.values(apiDocModules)
  .map((m) => m.apiDocs)
  .sort((a, b) => a.order - b.order);
