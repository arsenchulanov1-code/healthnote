import {test, expect} from '@playwright/test';
import {readFileSync} from 'node:fs';
import {fakeServer, localMode, watch, signUp, saveCard, axeViolations, PASS} from './helpers.js';

const CARD = ['1', 'ru', 'Ерлан Тест', '1990-04-02', 'A(II) Rh+', 'Положите на бок', '', 'Эпилепсия', 'Жена, +7 701 000 00 00', '', ''];
const HEAVY = /three|supabase\.min|bracelet\./;
const confirmBtn = (page, name) => page.locator('#confirmDlg').getByRole('button', {name});

test('главная: модель загружается, ошибок и запросов к чужим сайтам нет, Supabase не нужен', async ({page}) => {
  await fakeServer(page); const w = watch(page);
  await page.goto('/');
  await expect(page.locator('#landing h1')).toBeVisible();
  await expect(page.locator('#heroCanvas')).toHaveClass(/live/, {timeout: 30_000});
  expect(w.errors).toEqual([]);
  expect(w.requests.filter(u => !/^(https?:\/\/localhost|data:|blob:)/.test(u))).toEqual([]);
  expect(w.requests.filter(u => /supabase/.test(u))).toEqual([]);
});

test('экстренная карточка не загружает 3D и библиотеку Supabase', async ({page}) => {
  await fakeServer(page, {abc: CARD}); const w = watch(page);
  await page.goto('/#c-abc');
  await expect(page.locator('#cvName')).toHaveText('Ерлан Тест');
  await expect(page.locator('#cvCall')).toHaveAttribute('href', 'tel:+77010000000');
  await page.waitForTimeout(800);
  expect(w.requests.filter(u => HEAVY.test(u))).toEqual([]);
  expect(w.errors).toEqual([]);
});

test('регистрация требует согласия, согласие сохраняется вместе с аккаунтом', async ({page}) => {
  const server = await fakeServer(page);
  await page.goto('/#account');
  await page.fill('#regName', 'Айгерим Тест'); await page.fill('#regEmail', 'test@example.com'); await page.fill('#regPass', PASS);
  await page.click('#regForm button[type=submit]');
  await expect(page.locator('#regConsentErr')).not.toBeEmpty();
  await expect(page.locator('#workspace')).toBeHidden();
  await page.check('#regConsent');
  await expect(page.locator('#regConsentErr')).toBeEmpty();
  await page.click('#regForm button[type=submit]');
  await expect(page.locator('#workspace')).toBeVisible();
  expect(server.consent.privacy_version).toMatch(/^\d{4}-\d\d-\d\d$/);
  expect(Date.parse(server.consent.consent_at)).toBeGreaterThan(0);
});

test('сохранение: скрытое поле не попадает в открытую карточку', async ({page}) => {
  const server = await fakeServer(page);
  await signUp(page);
  await page.uncheck('#qrFields input[value=birth]');
  await saveCard(page, {mCond: 'Эпилепсия', mBirth: '1990-05-05'});
  await expect(page.locator('#openCard')).toHaveAttribute('href', '#c-abc123def456');
  expect(server.card.birth).toBe('1990-05-05');
  expect(server.cards.abc123def456).toContain('Эпилепсия');
  expect(server.cards.abc123def456).not.toContain('1990-05-05');
});

test('смена QR-кода: отмена ничего не меняет, новый код открывает карточку, старый нет', async ({page}) => {
  const server = await fakeServer(page);
  await signUp(page); await saveCard(page, {mCond: 'Эпилепсия'});
  await page.click('#regenBtn');
  await expect(page.locator('#confirmDlg')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('#confirmDlg')).toBeHidden();
  expect(server.id).toBe('abc123def456');
  await page.click('#regenBtn'); await confirmBtn(page, 'Сменить код').click();
  await expect(page.locator('#openCard')).toHaveAttribute('href', '#c-new456new456');
  await page.goto('/#c-new456new456');
  await expect(page.locator('#cvCond')).toHaveText('Эпилепсия');
  await page.goto('/#c-abc123def456');
  await expect(page.locator('#cvErrP')).toContainText('Такой карточки нет');
});

test('удаление аккаунта: после подтверждения данных нет ни на сервере, ни на странице, ни в браузере', async ({page}) => {
  const server = await fakeServer(page);
  await signUp(page); await saveCard(page, {mCond: 'Эпилепсия'});
  await page.click('#deleteBtn'); await confirmBtn(page, 'Отмена').click();
  await expect(page.locator('#workspace')).toBeVisible();
  await page.click('#deleteBtn'); await confirmBtn(page, 'Удалить навсегда').click();
  await expect(page.locator('#authView')).toBeVisible();
  expect(server.exists).toBe(false); expect(server.cards).toEqual({});
  expect(await page.inputValue('#mCond')).toBe('');
  expect(await page.evaluate(() => localStorage.getItem('hn_auth'))).toBeNull();
  await page.reload();
  await expect(page.locator('#authView')).toBeVisible();
});

test('сервер недоступен: аккаунт не удаляется и человек видит почему', async ({page}) => {
  const server = await fakeServer(page);
  await signUp(page); server.online = false;
  await page.click('#deleteBtn'); await confirmBtn(page, 'Удалить навсегда').click();
  await expect(page.locator('#toast')).toContainText('Нет связи с сервером');
  await expect(page.locator('#workspace')).toBeVisible();
  expect(server.exists).toBe(true);
});

test('«Скачать мои данные» отдаёт файл с сохранённой картой', async ({page}) => {
  await fakeServer(page);
  await signUp(page); await saveCard(page, {mCond: 'Эпилепсия'});
  const [file] = await Promise.all([page.waitForEvent('download'), page.click('#exportBtn')]);
  expect(file.suggestedFilename()).toBe('healthnote-data.json');
  const data = JSON.parse(readFileSync(await file.path(), 'utf8'));
  expect(data.card.cond).toBe('Эпилепсия'); expect(data.email).toBe('test@example.com'); expect(data.consent_at).toBeTruthy();
});

test('выход и вход', async ({page}) => {
  await fakeServer(page);
  await signUp(page); await saveCard(page, {mCond: 'Эпилепсия'});
  await page.click('#logoutBtn');
  await expect(page.locator('#authView')).toBeVisible();
  expect(await page.inputValue('#mCond')).toBe('');
  await page.click('#tabLogin'); await page.fill('#logEmail', 'test@example.com'); await page.fill('#logPass', 'wrong');
  await page.click('#loginForm button[type=submit]');
  await expect(page.locator('#logPassErr')).not.toBeEmpty();
  await page.fill('#logPass', PASS); await page.click('#loginForm button[type=submit]');
  await expect(page.locator('#workspace')).toBeVisible();
  await expect(page.locator('#mCond')).toHaveValue('Эпилепсия');
});

test('без сервера: ссылка хранит всю карту, смены кода нет, аккаунт удаляется', async ({page}) => {
  await localMode(page);
  await signUp(page); await saveCard(page, {mCond: 'Диабет', mPhone: 'Мама, +7 701 123 45 67'});
  await expect(page.locator('#regenBtn')).toBeHidden();
  await expect(page.locator('#openCard')).toHaveAttribute('href', /^#card-[zu]/);
  const link = await page.getAttribute('#openCard', 'href');
  await page.click('#deleteBtn'); await confirmBtn(page, 'Удалить навсегда').click();
  await expect(page.locator('#authView')).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem('hn_users'))).toBe('{}');
  await page.goto('/' + link);
  await expect(page.locator('#cvName')).toHaveText('Айгерим Тест');
  await expect(page.locator('#cvCall')).toHaveAttribute('href', 'tel:+77011234567');
});

test('текст из карточки показывается как текст и не выполняется', async ({page}) => {
  const evil = '<img src=x onerror="window.__xss=1">';
  await fakeServer(page, {evil: ['1', 'ru', evil, '', evil, evil, evil, evil, evil, '', evil]});
  await page.goto('/#c-evil');
  await expect(page.locator('#cvName')).toHaveText(evil);
  await expect(page.locator('#ecard img')).toHaveCount(0);
  expect(await page.evaluate(() => window.__xss)).toBeUndefined();
});

test.describe('карточка без связи', () => {
  test('открытая раньше карточка показывается из копии с датой, связь вернулась: данные обновляются', async ({page}) => {
    const server = await fakeServer(page, {abc: [...CARD]});
    await page.goto('/#c-abc');
    await expect(page.locator('#cvName')).toHaveText('Ерлан Тест');
    await expect(page.locator('#cvOffline')).toBeHidden();
    server.online = false; await page.reload();
    await expect(page.locator('#cvName')).toHaveText('Ерлан Тест');
    await expect(page.locator('#cvOffline')).toBeVisible();
    server.online = true; server.cards.abc[7] = 'Диабет';
    await page.evaluate(() => dispatchEvent(new Event('online')));
    await expect(page.locator('#cvCond')).toHaveText('Диабет');
    await expect(page.locator('#cvOffline')).toBeHidden();
  });

  test('владелец удалил карточку: копия стирается', async ({page}) => {
    const server = await fakeServer(page, {abc: CARD});
    await page.goto('/#c-abc'); await expect(page.locator('#cvName')).toHaveText('Ерлан Тест');
    delete server.cards.abc; await page.reload();
    await expect(page.locator('#cvErrP')).toContainText('удалил');
    await expect(page.locator('#cvRetry')).toBeHidden();
    expect(await page.evaluate(() => localStorage.getItem('hn_cards_seen'))).toBeNull();
  });

  test('копия старше 30 дней не показывается и стирается, хранится не больше пяти', async ({page}) => {
    const server = await fakeServer(page, Object.fromEntries('123456'.split('').map(n => ['id' + n, CARD])));
    for (const n of '123456') { await page.goto('/#c-id' + n); await expect(page.locator('#ecard')).toBeVisible(); await page.waitForFunction(id => JSON.parse(localStorage.getItem('hn_cards_seen'))[0].id === id, 'id' + n); }
    expect(await page.evaluate(() => JSON.parse(localStorage.getItem('hn_cards_seen')).map(x => x.id))).toEqual(['id6', 'id5', 'id4', 'id3', 'id2']);
    await page.evaluate(() => { const a = JSON.parse(localStorage.getItem('hn_cards_seen')); a.forEach(x => { x.at -= 31 * 864e5; }); localStorage.setItem('hn_cards_seen', JSON.stringify(a)); });
    server.online = false; await page.reload();
    await expect(page.locator('#cvRetry')).toBeVisible();
    expect(await page.evaluate(() => localStorage.getItem('hn_cards_seen'))).toBeNull();
  });

  test('копии нет: понятная ошибка, номер скорой и повтор', async ({page}) => {
    const server = await fakeServer(page, {abc: CARD}); server.online = false;
    await page.goto('/#c-abc');
    await expect(page.locator('#cvErrP')).toContainText('Нет интернета');
    await expect(page.locator('#cvError .sos')).toHaveAttribute('href', 'tel:103');
    server.online = true; await page.click('#cvRetry');
    await expect(page.locator('#cvName')).toHaveText('Ерлан Тест');
  });
});

test.describe('номер скорой', () => {
  for (const [timezoneId, locale, num] of [['Asia/Almaty', 'en-US', '103'], ['Europe/Berlin', 'ru-RU', '112'], ['America/New_York', 'ru-RU', '911'], ['America/Sao_Paulo', 'en-US', '112'], ['Asia/Bangkok', 'en-US', '112']]) {
    test.describe(timezoneId, () => {
      test.use({timezoneId, locale});
      test(`показывает ${num}`, async ({page}) => {
        await page.goto('/#card-demoepi');
        await expect(page.locator('#ecard .ecard-103').first()).toHaveAttribute('href', 'tel:' + num);
        await expect(page.locator('#ecard .ecard-103 b').first()).toHaveText(num);
        await expect(page.locator('#cvAllergy')).toContainText(num + '.');
        await page.selectOption('#cvCountry', 'KZ');
        await expect(page.locator('#ecard .ecard-103 b').first()).toHaveText('103');
        await expect(page.locator('#cvAllergy')).toContainText('103.');
      });
    });
  }
  test.describe('по-казахски', () => {
    test.use({timezoneId: 'Europe/London'});
    test('окончание согласуется с числом', async ({page}) => {
      await page.goto('/#card-demoepi'); await page.click('.lang [data-lang=kk]');
      await expect(page.locator('#cvAllergy')).toContainText('999‑ға');
    });
  });
});

test.describe('работа без интернета', () => {
  test.use({serviceWorkers: 'allow'});
  const cached = page => page.evaluate(async () => (await (await caches.open('hn-site')).keys()).map(r => new URL(r.url).pathname));

  test('сайт открывается целиком, вместе с моделью', async ({page, context}) => {
    await page.goto('/');
    await expect.poll(() => cached(page), {timeout: 20_000}).toContain('/vendor/three.min.js');
    await context.setOffline(true); await page.reload();
    await expect(page.locator('#landing h1')).toBeVisible();
    await expect(page.locator('#heroCanvas')).toHaveClass(/live/, {timeout: 30_000});
    await page.goto('/privacy.html'); await expect(page.locator('h1').first()).toBeVisible();
  });

  test('на карточке сохраняется только то, что нужно карточке', async ({page, context}) => {
    await page.goto('/#card-demoepi');
    await expect.poll(() => cached(page), {timeout: 20_000}).toContain('/assets/js/app.js');
    await page.waitForTimeout(800);
    expect((await cached(page)).filter(u => HEAVY.test(u))).toEqual([]);
    await context.setOffline(true); await page.reload();
    await expect(page.locator('#cvName')).toHaveText('Анна Смирнова');
  });
});

test.describe('вид', () => {
  test('страница не шире экрана ни на одном языке', async ({page}) => {
    await fakeServer(page); await signUp(page);
    for (const hash of ['#top', '#account', '#card-demoepi', 'privacy.html']) {
      await page.goto('/' + hash);
      for (const width of [320, 390, 768, 1024, 1440]) {
        await page.setViewportSize({width, height: 800});
        for (const l of ['kk', 'ru', 'en']) {
          await page.click(`.lang [data-lang=${l}]`);
          expect(await page.evaluate(() => document.documentElement.scrollWidth), `${hash} ${width} ${l}`).toBeLessThanOrEqual(width);
        }
      }
    }
  });

  test('политика открывается на выбранном языке', async ({page}) => {
    await page.goto('/privacy.html'); await page.click('.lang [data-lang=en]'); await page.reload();
    await expect(page.getByRole('heading', {level: 1})).toHaveText('Privacy policy');
  });
});

test.describe('доступность', () => {
  test.use({bypassCSP: true, contextOptions: {reducedMotion: 'reduce'}});   // CSP снят только здесь, чтобы подключить axe
  for (const path of ['/', '/#account', '/#card-demoepi', '/privacy.html']) test(path, async ({page}) => {
    await fakeServer(page); await page.goto(path); await page.waitForTimeout(500);
    expect(await axeViolations(page)).toEqual([]);
  });
  test('кабинет и окно подтверждения', async ({page}) => {
    await fakeServer(page); await signUp(page);
    expect(await axeViolations(page)).toEqual([]);
    await page.click('#deleteBtn'); expect(await axeViolations(page)).toEqual([]);
  });
});
