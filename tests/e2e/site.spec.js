import {test, expect} from '@playwright/test';
import {offline, localMode, watch, signUp, axeViolations} from './helpers.js';

test.use({bypassCSP: true});   // only so axe-core can be injected; tests/static.test.mjs checks the CSP itself

test('home page opens without errors and without requests to other sites', async ({page}) => {
  await offline(page);
  const w = watch(page);
  await page.goto('/');
  await expect(page.locator('.hero-title')).toBeVisible();
  await page.waitForFunction(() => window.THREE && window.gsap && window.qrcode);
  await page.waitForTimeout(500);
  expect(w.errors).toEqual([]);
  expect(w.outside.filter(u => !/supabase\.co/.test(u))).toEqual([]);
});

test('registration needs the consent to data processing', async ({page}) => {
  await offline(page); await localMode(page);
  await page.goto('/#account');
  await page.fill('#regName', 'Тест');
  await page.fill('#regEmail', 'test@example.com');
  await page.fill('#regPass', 'kara-tau-2026');
  await page.click('#regForm button[type=submit]');
  await expect(page.locator('#regConsentErr')).not.toBeEmpty();
  await expect(page.locator('#workspace')).toBeHidden();
  await page.check('#regConsent');
  await expect(page.locator('#regConsentErr')).toBeEmpty();
  await page.click('#regForm button[type=submit]');
  await expect(page.locator('#workspace')).toBeVisible();
});

test('a saved card opens from its QR link with call buttons and first aid', async ({page}) => {
  await offline(page); await localMode(page);
  await signUp(page);
  await page.fill('#mCond', 'Эпилепсия');
  await page.fill('#mPhone', 'Мама, +7 701 123 45 67');
  await page.click('#medForm button[type=submit]');
  const link = await page.locator('#openCard').getAttribute('href');
  expect(link).toMatch(/^#card-/);
  await page.goto('/' + link);
  await expect(page.locator('#cvName')).toHaveText('Айгерим Тест');
  await expect(page.locator('#cvCall')).toHaveAttribute('href', 'tel:+77011234567');
  await expect(page.locator('#ecard .sos-link').first()).toHaveAttribute('href', 'tel:103');
  await expect(page.locator('#cvSteps li').first()).toBeVisible();
  await page.waitForTimeout(1500);   // the card's entrance animation is over
  expect(await axeViolations(page)).toEqual([]);
});

test('text in a card is shown as text, never run as HTML', async ({page}) => {
  await offline(page); await localMode(page);
  const evil = '<img src=x onerror="window.__xss=1">';
  await signUp(page, evil);
  await page.fill('#mName', evil);
  await page.fill('#mCond', '<script>window.__xss=2</script>');
  await page.click('#medForm button[type=submit]');
  const link = await page.locator('#openCard').getAttribute('href');
  await page.goto('/' + link);
  await expect(page.locator('#cvName')).toHaveText(evil);
  await expect(page.locator('#cvName img')).toHaveCount(0);
  expect(await page.evaluate(() => window.__xss)).toBeUndefined();
});

test('an emergency card link downloads none of the heavy libraries', async ({page}) => {
  await offline(page); await localMode(page);
  const loaded = [];
  page.on('request', r => { if (/\/vendor\//.test(r.url())) loaded.push(r.url()); });
  await page.goto('/#card-abc');
  await expect(page.locator('#cardView')).toBeVisible();
  await page.waitForTimeout(800);
  expect(loaded).toEqual([]);
});

test.describe('server cards', () => {
  const CARD = ['1', 'ru', 'Ерлан Тест', '1990-04-02', 'A(II) Rh+', 'Положите на бок', '', 'Эпилепсия', 'Жена, +7 701 000 00 00', '', ''];

  test('a card from the server is kept on the phone and opens without internet', async ({page}) => {
    let online = true;
    await page.route(/supabase\.co\/rest\/v1\/rpc\/get_card/, r => online
      ? r.fulfill({contentType: 'application/json', body: JSON.stringify(CARD)})
      : r.abort('internetdisconnected'));
    await page.goto('/#c-abc123def456');
    await expect(page.locator('#cvName')).toHaveText('Ерлан Тест');
    await expect(page.locator('#cvOffline')).toBeHidden();
    online = false;
    await page.reload();
    await expect(page.locator('#cvName')).toHaveText('Ерлан Тест');
    await expect(page.locator('#cvOffline')).toBeVisible();
  });

  test('without internet and without a saved copy: a clear error, a retry button and the ambulance number', async ({page}) => {
    await offline(page);
    await page.goto('/#c-unknown00000');
    await expect(page.locator('#cvError')).toBeVisible({timeout: 25_000});
    await expect(page.locator('#cvRetry')).toBeVisible();
    await expect(page.locator('#cvError .sos-link')).toHaveAttribute('href', 'tel:103');
  });

  test('a card the owner deleted says so', async ({page}) => {
    await page.route(/supabase\.co\/rest\/v1\/rpc\/get_card/, r => r.fulfill({contentType: 'application/json', body: 'null'}));
    await page.goto('/#c-deleted00000');
    await expect(page.locator('#cvErrP')).toContainText(/удалил/);
    await expect(page.locator('#cvRetry')).toBeHidden();
  });
});

test.describe('ambulance number abroad', () => {
  test.use({timezoneId: 'America/New_York', locale: 'en-US'});
  test('follows the country of the phone, and can be changed by hand', async ({page}) => {
    await offline(page); await localMode(page);
    await page.goto('/#card-abc');
    await expect(page.locator('#cvError .sos-num')).toHaveText('911');
    await page.selectOption('#cvCountry', 'KZ');
    await expect(page.locator('#cvError .sos-num')).toHaveText('103');
  });
});

test('the account can be deleted after a named confirmation', async ({page}) => {
  await offline(page); await localMode(page);
  await signUp(page);
  await page.click('#accData summary');
  await page.click('#deleteBtn');
  const dialog = page.locator('#confirmDlg');
  await expect(dialog).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('#workspace')).toBeVisible();
  await page.click('#deleteBtn');
  await dialog.getByRole('button', {name: /удалить навсегда/i}).click();
  await expect(page.locator('#workspace')).toBeHidden();
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('hn_users')))).toEqual({});
});

test('my data downloads as a JSON file', async ({page}) => {
  await offline(page); await localMode(page);
  await signUp(page);
  await page.click('#accData summary');
  const [download] = await Promise.all([page.waitForEvent('download'), page.click('#exportBtn')]);
  expect(download.suggestedFilename()).toBe('healthnote-data.json');
});

for (const path of ['/', '/#account', '/#aid', '/#how', '/privacy.html']) {
  test(`accessibility: ${path}`, async ({page}) => {
    await offline(page);
    await page.emulateMedia({reducedMotion: 'reduce'});
    await page.goto(path);
    await page.waitForTimeout(1200);
    expect(await axeViolations(page)).toEqual([]);
  });
}

test('the service worker saves the site for offline use', async ({page, context}) => {
  await offline(page);
  await page.goto('/');
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.waitForFunction(async () => (await caches.keys()).length > 0);
  await context.setOffline(true);
  await page.reload();
  await expect(page.locator('.hero-title')).toBeVisible();
});
