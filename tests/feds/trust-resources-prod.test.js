import { expect, test } from '@playwright/test';
import TrustResourcesProdPage from '../../selectors/feds/trust-resources-prod.page.js';

async function gotoWithRetry(page, url) {
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    try {
      await page.goto(url, { waitUntil: 'domcontentloaded' });
      return;
    } catch (error) {
      const transientNavigationFailure = /net::ERR_(?:HTTP2_PROTOCOL_ERROR|ABORTED)/.test(error.message);
      if (!transientNavigationFailure || attempt === 3) throw error;
      await page.waitForTimeout(attempt * 500);
    }
  }
}

async function signIn(page, resources, email, emailVariable, { useEmailForm = false } = {}) {
  expect(email, `${emailVariable} must be configured in .env.local`).toBeTruthy();
  expect(process.env.IMS2_PASS, 'IMS2_PASS must be configured in .env.local').toBeTruthy();

  await resources.clickSignIn();
  const emailField = useEmailForm
    ? page.locator('form#EmailForm #EmailPage-EmailField')
    : page.getByRole('textbox', { name: 'Email address' });
  const emailContinue = useEmailForm
    ? page.locator('form#EmailForm button[data-id="EmailPage-ContinueButton"]')
    : page.getByRole('button', { name: 'Continue', exact: true });
  await expect(emailField).toBeVisible();
  await emailField.fill(email.trim());
  await expect(emailField).toHaveValue(email.trim());
  await expect(emailContinue).toBeEnabled({ timeout: 10_000 });
  await emailContinue.click();

  const passwordField = page.getByRole('textbox', { name: 'Password' });
  const passwordContinue = page.getByRole('button', { name: 'Continue', exact: true });
  const emailValidationError = page.getByText(
    'Please enter an email address or a phone number.',
    { exact: true },
  );
  await expect.poll(
    async () => (await passwordField.isVisible()) || (await emailValidationError.isVisible()),
    { timeout: 30_000, message: `IMS did not finish the email step for ${emailVariable}` },
  ).toBe(true);
  if (await emailValidationError.isVisible()) {
    throw new Error(`${emailVariable} was rejected by the IMS sign-in flow`);
  }

  await expect(passwordField).toBeVisible();
  await passwordField.fill(process.env.IMS2_PASS);
  await passwordContinue.click();
}

test.describe('Adobe Trust Center Resources Production @main', () => {
  test('@trust-resources-signed-out @main | signed-out access notice and Sign in link', async ({ page }) => {
    const resources = new TrustResourcesProdPage(page);
    await gotoWithRetry(page, resources.pageUrl);
    await expect(page).toHaveURL(resources.pageUrl);
    await resources.validateSignedOutNotice();
  });

  test('@trust-resources-nda-signed @main | active NDA account retains library access and opens a resource', async ({ page }) => {
    const resources = new TrustResourcesProdPage(page);
    await gotoWithRetry(page, resources.pageUrl);
    await expect(page).toHaveURL(resources.pageUrl);
    await resources.validateSignedOutNotice();

    await signIn(page, resources, process.env.IMS2_EMAIL, 'IMS2_EMAIL', { useEmailForm: true });
    await expect(page).toHaveURL(/\/trust\/resources\.html/, { timeout: 30_000 });
    await gotoWithRetry(page, resources.pageUrl);
    await expect(page).toHaveURL(resources.pageUrl);
    await resources.validateGrantedResourceLibrary();
    await expect(resources.accessHeading).toBeHidden();
    await resources.openManagedServiceResource();
    await resources.validateManagedServiceResourceReady();
  });

  test('@trust-resources-nda-handoff @main | account without an NDA reaches the signing handoff', async ({ page }) => {
    const resources = new TrustResourcesProdPage(page);
    await gotoWithRetry(page, resources.pageUrl);
    await expect(page).toHaveURL(resources.pageUrl);
    await signIn(page, resources, process.env.IMS2_EMAIL2, 'IMS2_EMAIL2');

    await expect(page.getByRole('heading', { name: "You're signed in." }))
      .toBeVisible({ timeout: 30_000 });
    await expect(page.getByText(
      'To access the resource library, you must first sign an Adobe non-disclosure agreement (NDA).',
      { exact: true },
    )).toBeVisible();
    await expect(page.getByRole('link', { name: 'Sign now', exact: true })).toBeVisible();
    await expect(page.getByTestId('consonant-TopFilter-link').first()).toHaveCount(0);
  });

  test('@trust-resources-public-email @main | public-domain account is restricted to business accounts', async ({ page }) => {
    test.skip(true, 'Production public-domain Adobe ID is not configured yet');
    const resources = new TrustResourcesProdPage(page);
    await gotoWithRetry(page, resources.pageUrl);
    await expect(page).toHaveURL(resources.pageUrl);

    // This must be a separate public-domain Adobe ID; IMS2_EMAIL2 is the NDA-pending business account.
    await signIn(page, resources, process.env.IMS2_PUBLIC_EMAIL, 'IMS2_PUBLIC_EMAIL');
    await resources.validatePublicDomainRestriction();
  });

  test('@trust-resources-invalid-email @main | malformed email is rejected', async ({ page }) => {
    const resources = new TrustResourcesProdPage(page);
    await gotoWithRetry(page, resources.pageUrl);
    await expect(page).toHaveURL(resources.pageUrl);
    await resources.clickSignIn();

    const emailField = page.getByRole('textbox', { name: 'Email address' });
    await expect(emailField).toBeVisible();
    await emailField.fill('not-an-email');
    await page.getByRole('button', { name: 'Continue', exact: true }).click();

    const passwordField = page.getByRole('textbox', { name: 'Password' });
    const accountCreationHeading = page.getByRole('heading', {
      name: /^create (?:an )?(?:adobe )?account$|^sign up$/i,
    });
    await expect(emailField).toBeVisible();
    await expect(emailField).toHaveValue('not-an-email');
    await expect(passwordField).toBeHidden();
    await expect(accountCreationHeading).toBeHidden();
  });
});
