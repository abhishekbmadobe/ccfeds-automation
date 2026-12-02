import { expect, test } from '@playwright/test';
import { features } from '../../features/feds/trust-resources.spec.js';
import TrustResourcesPage from '../../selectors/feds/trust-resources.page.js';

test.describe('Adobe Trust Center Resources access notice', () => {
  test(`${features[0].name} | signed-out access notice, ${features[0].tags}`, async ({ page, baseURL }) => {
    const resources = new TrustResourcesPage(page);
    const pageUrl = /^https?:\/\//.test(features[0].path)
      ? features[0].path
      : `${baseURL}${features[0].path}`;

    console.info(`[FEDSInfo] Checking page: ${pageUrl}`);

    await test.step('Open the Adobe Trust Center resources page', async () => {
      await page.goto(pageUrl);
      await page.waitForLoadState('domcontentloaded');
      await expect(page).toHaveURL(pageUrl);
    });

    await test.step('Verify the access notice', async () => {
      await resources.validateSignedOutNotice();
    });
  });

  test(`${features[0].name} | Scenario 5: signed-out NDA user signs in and gets access, ${features[0].tags}`, async ({ page, baseURL }) => {
    const resources = new TrustResourcesPage(page);
    const pageUrl = /^https?:\/\//.test(features[0].path)
      ? features[0].path
      : `${baseURL}${features[0].path}`;

    console.info(`[FEDSInfo] Checking signed-in page: ${pageUrl}`);

    await page.goto(pageUrl);
    await page.waitForLoadState('domcontentloaded');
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

    await test.step('Verify Trust Center overview, notice, filters, and resource cards', async () => {
      await resources.validateGrantedResourceLibrary();
    });

    await test.step('Open a locked resource and verify the download-ready state', async () => {
      await resources.openManagedServiceResource();
      await resources.validateManagedServiceResourceReady();
    });
  });
});
