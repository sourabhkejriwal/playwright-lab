import type { AppMeta } from '~/lib/registry';

export const app: AppMeta = {
  id: 'account',
  name: 'Account & Security',
  tagline: 'Sign-up, login, two-factor codes, password reset and API tokens.',
  description:
    'The arena’s own accounts, with real security features: opt-in two-factor authentication with an authenticator ' +
    'app or email codes, recovery codes, password reset links and personal API tokens. Mail to @inbox.test ' +
    'addresses lands in a public test inbox your tests can read.',
  path: '/account',
  order: 0,
  topics: ['forms', 'authentication', 'storageState', 'totp', 'email', 'api testing'],
};
