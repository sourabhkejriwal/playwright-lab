/**
 * Transactional email templates: a plain-text version (what tests usually read) and a small, clean HTML one.
 * Email clients ignore stylesheets and CSS variables, so the HTML uses inline styles from the palette below.
 */
export interface EmailContent {
  subject: string;
  text: string;
  html: string;
}

const BRAND = 'Playwright Arena';

// Inline styles for email clients only; the site itself takes its colours from tokens.css.
const palette = {
  text: '#1f2328',
  muted: '#59636e',
  line: '#d1d9e0',
  accent: '#1a7f37',
  onAccent: '#ffffff',
};

const escapeHtml = (value: string): string =>
  value.replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!,
  );

function layout(title: string, body: string): string {
  return `<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${escapeHtml(title)}</title></head>
<body style="margin:0;padding:24px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif;color:${palette.text};line-height:1.5">
  <div style="max-width:520px;margin:0 auto">
    <p style="margin:0 0 16px;font-family:ui-monospace,Menlo,monospace;font-size:14px;color:${palette.muted}">$ ${BRAND.toLowerCase()}</p>
    <h1 style="margin:0 0 16px;font-size:20px">${escapeHtml(title)}</h1>
    ${body}
    <hr style="border:none;border-top:1px solid ${palette.line};margin:24px 0">
    <p style="margin:0;font-size:12px;color:${palette.muted}">You are receiving this because someone used this address on ${BRAND}, a practice site for test automation. If it wasn't you, you can ignore this email.</p>
  </div>
</body>
</html>`;
}

const paragraph = (text: string): string => `<p style="margin:0 0 16px">${text}</p>`;
const button = (href: string, label: string): string =>
  `<p style="margin:0 0 16px"><a href="${escapeHtml(href)}" style="display:inline-block;padding:10px 18px;border-radius:6px;background:${palette.accent};color:${palette.onAccent};text-decoration:none;font-weight:600">${escapeHtml(label)}</a></p>`;
const codeBlock = (code: string): string =>
  `<p style="margin:0 0 16px;font-family:ui-monospace,Menlo,monospace;font-size:28px;letter-spacing:6px;font-weight:700">${escapeHtml(code)}</p>`;
const linkFallback = (href: string): string =>
  `<p style="margin:0 0 16px;font-size:13px;color:${palette.muted}">Or paste this link into your browser:<br><a href="${escapeHtml(href)}">${escapeHtml(href)}</a></p>`;

export function verifyEmailTemplate(name: string, link: string): EmailContent {
  const subject = 'Verify your email address';
  return {
    subject,
    text: `Hi ${name},\n\nConfirm your email address for ${BRAND} by opening this link:\n\n${link}\n\nThe link works once and expires in 24 hours.\n`,
    html: layout(
      subject,
      paragraph(`Hi ${escapeHtml(name)},`) +
        paragraph(`Confirm your email address for ${BRAND}.`) +
        button(link, 'Verify email') +
        linkFallback(link) +
        paragraph('The link works once and expires in 24 hours.'),
    ),
  };
}

export function resetPasswordTemplate(name: string, link: string): EmailContent {
  const subject = 'Reset your password';
  return {
    subject,
    text: `Hi ${name},\n\nSomeone asked to reset the password of your ${BRAND} account. Choose a new password here:\n\n${link}\n\nThe link works once and expires in 30 minutes. If you didn't ask for this, ignore this email: your password stays the same.\n`,
    html: layout(
      subject,
      paragraph(`Hi ${escapeHtml(name)},`) +
        paragraph(`Someone asked to reset the password of your ${BRAND} account.`) +
        button(link, 'Choose a new password') +
        linkFallback(link) +
        paragraph(
          "The link works once and expires in 30 minutes. If you didn't ask for this, ignore this email.",
        ),
    ),
  };
}

/** The code that confirms turning on email two-factor. */
export function enableEmailCodesTemplate(code: string): EmailContent {
  const subject = `Your ${BRAND} security code`;
  return {
    subject,
    text: `Your code to turn on email sign-in codes is ${code}\n\nIt expires in 10 minutes and works once.\n`,
    html: layout(
      'Turn on email sign-in codes',
      paragraph('Enter this code to turn on email sign-in codes:') +
        codeBlock(code) +
        paragraph('It expires in 10 minutes and works once.'),
    ),
  };
}

/** The second step of signing in with email two-factor. */
export function loginCodeTemplate(code: string): EmailContent {
  const subject = `Your ${BRAND} sign-in code`;
  return {
    subject,
    text: `Your sign-in code is ${code}\n\nIt expires in 10 minutes and works once. If you didn't try to sign in, change your password.\n`,
    html: layout(
      'Your sign-in code',
      paragraph('Enter this code to finish signing in:') +
        codeBlock(code) +
        paragraph(
          "It expires in 10 minutes and works once. If you didn't try to sign in, change your password.",
        ),
    ),
  };
}
