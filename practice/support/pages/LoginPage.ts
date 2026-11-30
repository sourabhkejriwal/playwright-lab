import type { Locator, Page } from '@playwright/test';
import type { Credentials } from '../demo-accounts';

/**
 * A page object: it knows how to find things on /login and how to do things there,
 * while the assertions stay in the tests.
 */
export class LoginPage {
  readonly email: Locator;
  readonly password: Locator;
  readonly submit: Locator;
  readonly error: Locator;
  readonly twoFactorHeading: Locator;
  readonly code: Locator;
  readonly verify: Locator;

  constructor(private readonly page: Page) {
    this.email = page.getByLabel('Email');
    this.password = page.getByLabel('Password');
    this.submit = page.getByRole('button', { name: 'Log in' });
    this.error = page.getByRole('alert');
    this.twoFactorHeading = page.getByRole('heading', { name: 'Two-factor authentication' });
    this.code = page.getByLabel('Authentication code');
    this.verify = page.getByRole('button', { name: 'Verify' });
  }

  /** Opens the login page. */
  async goto(): Promise<void> {
    await this.page.goto('/login');
  }

  /** Fills in email and password and submits. */
  async logIn({ email, password }: Credentials): Promise<void> {
    await this.email.fill(email);
    await this.password.fill(password);
    await this.submit.click();
  }

  /** Enters a two-factor code and verifies it. */
  async enterCode(code: string): Promise<void> {
    await this.code.fill(code);
    await this.verify.click();
  }
}
