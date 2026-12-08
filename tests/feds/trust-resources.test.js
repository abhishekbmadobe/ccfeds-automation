import { expect, test } from '@playwright/test';
import { features } from '../../features/feds/trust-resources.spec.js';
import TrustResourcesPage from '../../selectors/feds/trust-resources.page.js';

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

test.describe('Adobe Trust Center Resources access control', () => {
  test(`${features[0].name} | signed-out access notice and Sign in link, ${features[0].tags}`, async ({ page, baseURL }) => {
    const resources = new TrustResourcesPage(page);
    const pageUrl = /^https?:\/\//.test(features[0].path)
      ? features[0].path
      : `${baseURL}${features[0].path}`;

    console.info(`[FEDSInfo] Checking page: ${pageUrl}`);

    await test.step('Open the Adobe Trust Center resources page', async () => {
      await gotoWithRetry(page, pageUrl);
      await expect(page).toHaveURL(pageUrl);
    });

    await test.step('Verify the access notice', async () => {
      await resources.validateSignedOutNotice();
    });
  });

  test(`${features[0].name} | active NDA account retains library access after reload, ${features[0].tags}`, async ({ page, baseURL }) => {
    const resources = new TrustResourcesPage(page);
    const pageUrl = /^https?:\/\//.test(features[0].path)
      ? features[0].path
      : `${baseURL}${features[0].path}`;

    console.info(`[FEDSInfo] Checking signed-in page: ${pageUrl}`);

    await gotoWithRetry(page, pageUrl);
    await expect(page).toHaveURL(pageUrl);

    await test.step('Verify signed-out access notice before authentication', async () => {
      await resources.validateSignedOutNotice();
    });

    await test.step('Sign in with the existing NDA-enabled Adobe ID', async () => {
      expect(process.env.IMS_EMAIL, 'IMS_EMAIL must be configured for this test').toBeTruthy();
      expect(process.env.IMS_PASS, 'IMS_PASS must be configured for this test').toBeTruthy();

      await resources.clickSignIn();

      const emailForm = page.locator('form#EmailForm');
      const emailField = emailForm.locator('#EmailPage-EmailField');
      const emailContinue = emailForm.locator('button[data-id="EmailPage-ContinueButton"]');
      await expect(emailForm).toBeVisible();
      const email = process.env.IMS_EMAIL.trim();
      await emailField.fill(email);
      await expect(emailField).toHaveValue(email);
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
        { timeout: 30_000, message: 'IMS did not finish the email step within 30 seconds' },
      ).toBe(true);

      if (await emailValidationError.isVisible()) {
        throw new Error('IMS kept the sign-in flow on the email step and marked the address invalid');
      }

      await expect(passwordField).toBeVisible();
      await passwordField.fill(process.env.IMS_PASS);
      await expect(passwordContinue).toHaveText('Continue');
      await passwordContinue.click();
    });

    await expect(page).toHaveURL(/\/trust\/resources\.html/, { timeout: 30_000 });

    await test.step('Reload Trust Resources in the authenticated browser context', async () => {
      await gotoWithRetry(page, pageUrl);
      await expect(page).toHaveURL(pageUrl);
    });

    await test.step('Verify the library is available without the signed-out notice', async () => {
      await resources.validateGrantedResourceLibrary();
      await expect(resources.accessHeading).toBeHidden();
    });

    await test.step('Open a locked resource and verify the download-ready state', async () => {
      await resources.openManagedServiceResource();
      await resources.validateManagedServiceResourceReady();
    });
  });

  test(`${features[0].name} | no-NDA account stops at the signing handoff, ${features[0].tags}`, async ({ page, baseURL }) => {
    const resources = new TrustResourcesPage(page);
    const pageUrl = /^https?:\/\//.test(features[0].path)
      ? features[0].path
      : `${baseURL}${features[0].path}`;

    await gotoWithRetry(page, pageUrl);
    await expect(page).toHaveURL(pageUrl);

    await test.step('Sign in with the IMS account that requires an NDA', async () => {
      expect(process.env.IMS_EMAIL1, 'IMS_EMAIL1 must be configured for this test').toBeTruthy();
      expect(process.env.IMS_PASS, 'IMS_PASS must be configured for this test').toBeTruthy();

      await resources.clickSignIn();

      const emailField = page.getByRole('textbox', {
        name: 'Email address or mobile phone number',
      });
      const emailContinue = page.getByRole('button', { name: 'Continue', exact: true });
      await expect(emailField).toBeVisible();
      const email = process.env.IMS_EMAIL1.trim();
      await emailField.fill(email);
      await expect(emailField).toHaveValue(email);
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
        { timeout: 30_000, message: 'IMS did not finish the email step within 30 seconds' },
      ).toBe(true);

      if (await emailValidationError.isVisible()) {
        throw new Error('IMS rejected IMS_EMAIL1 as an invalid email address or phone number');
      }

      await passwordField.fill(process.env.IMS_PASS);
      await passwordContinue.click();
    });

    // The NDA notice has no decline-specific contact action; declining remains manual coverage.
    await test.step('Verify signed-in state and the NDA signing handoff', async () => {
      await expect(page.getByRole('heading', { name: "You're signed in." }))
        .toBeVisible({ timeout: 30_000 });
      await expect(page.getByText(
        'To access the resource library, you must first sign an Adobe non-disclosure agreement (NDA).',
        { exact: true },
      )).toBeVisible();
      await expect(page.getByRole('link', { name: 'Sign now', exact: true })).toBeVisible();
      await expect(page.getByTestId('consonant-TopFilter-link').first()).toHaveCount(0);
    });
  });

  test(`${features[0].name} | public-domain email is restricted to business accounts, ${features[0].tags}`, async ({ page, baseURL }) => {
    test.skip(true, 'Stage public-domain account currently stops at Adobe identity verification');
    const resources = new TrustResourcesPage(page);
    const pageUrl = /^https?:\/\//.test(features[0].path)
      ? features[0].path
      : `${baseURL}${features[0].path}`;

    await gotoWithRetry(page, pageUrl);
    await expect(page).toHaveURL(pageUrl);

    await test.step('Sign in with the public-email Adobe ID', async () => {
      expect(process.env.IMS_EMAIL2, 'IMS_EMAIL2 must be configured for this test').toBeTruthy();
      expect(process.env.IMS_PASS, 'IMS_PASS must be configured for this test').toBeTruthy();

      await resources.clickSignIn();

      const emailField = page.getByRole('textbox', {
        name: 'Email address or mobile phone number',
      });
      await expect(emailField).toBeVisible();
      const email = process.env.IMS_EMAIL2.trim();
      await emailField.fill(email);
      await page.getByRole('button', { name: 'Continue', exact: true }).click();

      const passwordField = page.getByRole('textbox', { name: 'Password' });
      await expect(passwordField).toBeVisible({ timeout: 30_000 });
      await passwordField.fill(process.env.IMS_PASS);
      await page.getByRole('button', { name: 'Continue', exact: true }).click();
    });

    await test.step('Verify access requires a business account', async () => {
      await resources.validatePublicDomainRestriction();
    });
  });

  test(`${features[0].name} | invalid email is rejected on the sign-in email step, ${features[0].tags}`, async ({ page, baseURL }) => {
    const resources = new TrustResourcesPage(page);
    const pageUrl = /^https?:\/\//.test(features[0].path)
      ? features[0].path
      : `${baseURL}${features[0].path}`;

    await gotoWithRetry(page, pageUrl);
    await expect(page).toHaveURL(pageUrl);

    await test.step('Reject malformed email without advancing to another flow', async () => {
      await resources.clickSignIn();

      const emailField = page.getByRole('textbox', {
        name: 'Email address or mobile phone number',
      });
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
});
