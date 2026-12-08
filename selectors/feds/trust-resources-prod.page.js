import { expect } from '@playwright/test';

export default class TrustResourcesProdPage {
  constructor(page) {
    this.page = page;
    this.pageUrl = 'https://www.adobe.com/trust/resources.html';
    this.managedServiceResourceUrl = 'https://www.adobe.com/trust/resources/adobe-managed-services-soc2-hipaa-certification.html';
    this.managedServiceResourceTitle = 'Adobe Managed Services SOC2+HIPAA Certification';

    this.accessHeading = page.locator(
      '#access-to-this-content-requires-an-adobe-id-associated-with-a-signed-nda',
    );
    this.noticeBlock = this.accessHeading.locator('xpath=..');
    this.accessMessage = this.noticeBlock.locator('p').filter({
      hasText: 'To access the resource library',
    });
    this.signInCta = page.locator('#signin-cta:visible');
    this.signInLink = page.getByRole('link', { name: 'Sign in', exact: true }).first();
    this.trustCenterHeading = page.locator('#adobe-trust-center');
    this.libraryDescription = this.trustCenterHeading.locator('xpath=..').locator('p')
      .filter({ hasText: 'Browse our resource library' });
    this.confidentialityNotice = page.getByText(
      'Notice: Trust Center materials are confidential and subject to the applicable NDA or confidentiality agreement between you/your organization and Adobe.',
      { exact: false },
    );
    this.publicDomainContainer = page.locator('#trustcenter-publicdomain-container');
    this.publicDomainMessage = this.publicDomainContainer.getByText(/business account/i);
    const topFilterButtons = page.getByTestId('consonant-TopFilter-link');
    this.solutionFilter = topFilterButtons.filter({ hasText: 'Solution' });
    this.typeFilter = topFilterButtons.filter({ hasText: 'Type' });
    this.productFilter = topFilterButtons.filter({ hasText: 'Product' });
    this.resourceCards = page.getByRole('heading', { level: 2 });
    this.resourceCardLinks = page.getByRole('link', { name: /^Read now / });
    this.managedServiceResourceLink = page.getByRole('link', {
      name: `Read now ${this.managedServiceResourceTitle}`,
    });
    this.readyHeading = page.getByRole('heading', { name: 'Your resource is ready.' });
    this.downloadAction = page.getByRole('link', { name: 'Download', exact: true })
      .or(page.getByRole('button', { name: 'Download', exact: true }));
  }

  async open() {
    await this.page.goto(this.pageUrl, { waitUntil: 'domcontentloaded' });
    await expect(this.page).toHaveURL(this.pageUrl);
  }

  async validateSignedOutNotice() {
    await expect(this.accessHeading).toBeVisible({ timeout: 30_000 });
    await expect(this.accessHeading).toContainText(
      'Access to this content requires an Adobe ID associated with a signed NDA.',
    );
    await expect(this.accessMessage).toContainText('you must sign in with your company email');
    await expect(this.accessMessage).toContainText('valid, active non-disclosure agreement (NDA)');
    await expect(this.signInLink).toBeVisible({ timeout: 30_000 });
  }

  async clickSignIn() {
    await expect(this.signInCta).toBeVisible();
    await this.signInCta.click();
  }

  async validateGrantedResourceLibrary() {
    await expect(this.trustCenterHeading).toHaveText('Adobe Trust Center', { timeout: 30_000 });
    await expect(this.libraryDescription).toContainText(
      'Browse our resource library to get the latest information on the security and compliance posture for Adobe and our products and services.',
    );
    await expect(this.confidentialityNotice).toContainText(
      'confidential and subject to the applicable NDA or confidentiality agreement',
    );
    await expect(this.confidentialityNotice).toContainText(
      'Unauthorized use or disclosure is strictly prohibited.',
    );
    await expect(this.solutionFilter).toBeVisible({ timeout: 30_000 });
    await expect(this.typeFilter).toBeVisible({ timeout: 30_000 });
    await expect(this.productFilter).toBeVisible({ timeout: 30_000 });
    await expect(this.resourceCardLinks.first()).toBeVisible({ timeout: 30_000 });
    expect(await this.resourceCardLinks.count()).toBeGreaterThan(0);
  }

  async validatePublicDomainRestriction() {
    await expect(this.publicDomainContainer).toBeVisible({ timeout: 30_000 });
    await expect(this.publicDomainMessage).toContainText(/sign in with a business account/i);
    await expect(this.solutionFilter).toHaveCount(0);
    await expect(this.typeFilter).toHaveCount(0);
    await expect(this.productFilter).toHaveCount(0);
    await expect(this.resourceCardLinks).toHaveCount(0);
  }

  async openManagedServiceResource() {
    await expect(this.managedServiceResourceLink).toBeVisible();
    await this.managedServiceResourceLink.click();
  }

  async validateManagedServiceResourceReady() {
    await expect(this.page).toHaveURL(this.managedServiceResourceUrl);
    await expect(this.readyHeading).toBeVisible({ timeout: 30_000 });
    await expect(this.readyHeading).toHaveText('Your resource is ready.');
    await expect(this.downloadAction).toBeVisible({ timeout: 30_000 });
  }
}
