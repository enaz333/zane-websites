// Build first. Use loopback and a test clipboard, without sending mail or analytics.
import assert from 'node:assert/strict';
import {startPreview} from '../scripts/preview_portfolio.mjs';

const {chromium} = await import(process.env.PORTFOLIO_BROWSER_MODULE);
const {server} = await startPreview(8954);
const browser = await chromium.launch({executablePath:process.env.PORTFOLIO_CHROME});
const origin = 'http://127.0.0.1:8954';
const errors = [];
async function landed(page, slug) {
  await page.waitForFunction(slug => {
    const card = document.getElementById(slug);
    const top = card?.getBoundingClientRect().top;
    const header = document.querySelector('.name-banner').offsetHeight;
    const atBottom = scrollY + innerHeight >= document.documentElement.scrollHeight - 1;
    return location.hash === '#' + slug && top >= header && (top <= header + 10 || atBottom);
  }, slug);
}
try {
  for (const width of [1440, 540, 390, 320]) {
    const touch = width < 760;
    const context = await browser.newContext({hasTouch:touch, viewport:{width,height:844}, reducedMotion:'reduce'});
    context.setDefaultTimeout(7500);
    context.on('page', p => p.on('pageerror', e => errors.push(e.message)));
    await context.addInitScript(() => {
      Object.defineProperty(navigator, 'clipboard', {value:{writeText:async url => {window.copied = url;}}});
    });
    const page = await context.newPage();
    await page.goto(origin + '/?ref=skip');
    const picker = page.locator('.project-picker'), toggle = picker.locator('summary');
    const contact = page.locator('.name-contact'), rows = picker.locator('li');
    assert.equal(await toggle.textContent(), 'Projects');
    async function checkLabelColor() {
      assert.equal(await contact.evaluate(el => getComputedStyle(el).color), 'rgb(0, 0, 0)');
      assert.equal(await toggle.evaluate(el => getComputedStyle(el).color), 'rgb(0, 0, 0)');
      assert.equal(await toggle.evaluate(el => getComputedStyle(el, '::after').borderRightColor), 'rgb(0, 0, 0)');
    }
    await checkLabelColor();
    const initial = await toggle.boundingBox(), left = await contact.boundingBox();
    assert(left.x + left.width < initial.x && initial.y === left.y);
    await contact.click();
    assert(await page.locator('.portfolio-contact[open]').isVisible());
    await page.keyboard.press('Escape');
    await toggle.click();
    const slugs = await page.locator('.project-shelf').evaluateAll(items => items.map(s => s.id));
    assert.deepEqual(await rows.locator('a').evaluateAll(as => as.map(a => a.hash.slice(1))), slugs);
    const row = rows.nth(1), copy = row.locator('button');
    const opacity = () => copy.evaluate(b => getComputedStyle(b).opacity);
    if (!touch) {
      assert.equal(await opacity(), '0');
      await row.locator('a').hover();
    }
    assert.equal(await opacity(), '1');
    if (touch) await copy.tap(); else await copy.click();
    await row.locator('.copied').waitFor();
    assert.equal(await page.evaluate(() => scrollY), 0);
    assert.equal(page.url(), origin + '/?ref=skip');
    const copied = await page.evaluate(() => window.copied);
    assert.equal(copied, origin + '/#' + slugs[1]);
    assert(await picker.evaluate(d => d.open));
    await page.keyboard.press('Escape');
    assert(await toggle.evaluate(el => document.activeElement === el));
    await page.keyboard.press('Enter');
    await page.keyboard.press('Tab');
    await page.keyboard.press('Enter');
    await landed(page, slugs[0]);
    assert(!await picker.evaluate(d => d.open));
    await checkLabelColor();
    assert.deepEqual(await toggle.boundingBox(), initial);
    assert.deepEqual(await contact.boundingBox(), left);
    const name = await page.locator('.name-home').boundingBox();
    assert(name.x + name.width < left.x);
    for (const slug of slugs.slice(1)) {
      await toggle.click();
      await picker.locator('a[href="#' + slug + '"]').click();
      await landed(page, slug);
    }
    const fresh = await context.newPage();
    await fresh.goto(copied);
    await landed(fresh, slugs[1]);
    // Two standalone visits reveal exploration progress beside or below the menu.
    await fresh.goto(origin + '/' + slugs[0] + '/');
    await fresh.goto(origin + '/' + slugs[1] + '/');
    const status = await fresh.locator('.name-status').boundingBox();
    const action = await fresh.locator('.name-contact').boundingBox();
    assert(status.y >= action.y + action.height || status.x + status.width < action.x);
    await fresh.locator('.project-picker summary').click();
    await fresh.evaluate(() => {
      navigator.clipboard.writeText = async () => {throw new Error('Clipboard denied');};
    });
    const dialog = fresh.waitForEvent('dialog');
    const fallback = fresh.locator('.project-copy').first().click();
    const prompt = await dialog;
    assert.equal(prompt.defaultValue(), origin + '/#' + slugs[0]);
    await prompt.dismiss();
    await fallback;
    assert.equal(fresh.url(), origin + '/' + slugs[1] + '/');
    await fresh.locator('.project-picker a[href="/#' + slugs[0] + '"]').click();
    await landed(fresh, slugs[0]);
    await fresh.locator('.name-home').click();
    await fresh.waitForFunction(() => !location.hash && scrollY === 0);
    await context.close();
    console.log('Passed opening, copy, keyboard, all projects and direct navigation at', width);
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
  server.closeAllConnections();
  await new Promise(resolve => server.close(resolve));
}
