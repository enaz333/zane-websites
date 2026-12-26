// Run on an isolated Playwright browser with synthetic routes. Never contacts production.
import assert from 'node:assert/strict';
import { calendarPage } from '../sites/personal/src/yearboard/build.mjs';
const { chromium } = await import(process.env.PORTFOLIO_BROWSER_MODULE);
const browser = await chromium.launch({ headless: true, executablePath: process.env.PORTFOLIO_CHROME });
try {
  for (const view of ['guest', 'owner']) {
    const html = await calendarPage(view);
    const page = await browser.newPage({ timezoneId: 'Asia/Tokyo' });
    const errors = [];
    page.on('pageerror', (e) => {
      errors.push(e.message);
      console.error(e.message);
    });
    page.setDefaultTimeout(5500);
    const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Chicago' }).format(new Date());
    const event = {
      id: 'abc',
      etag: 'etag',
      title: '<b>Example</b>',
      notes: 'Synthetic',
      category: 'work',
      status: 'open',
      allDay: true,
      start: today,
      end: today,
      startTime: null,
      endTime: null,
    };
    let submitted;
    await page.route('**/*', async (route) => {
      const req = route.request(),
        url = new URL(req.url());
      if (url.hostname !== 'calendar.test') throw Error('Unexpected host');
      if (req.resourceType() === 'document')
        return route.fulfill({
          contentType: 'text/html',
          body: html,
          headers: {
            'Content-Security-Policy':
              "default-src 'none'; connect-src 'self'; style-src 'unsafe-inline'; script-src 'nonce-YEARBOARD_NONCE'; form-action 'none'",
          },
        });
      if (req.method() === 'POST') {
        submitted = req.postDataJSON();
        return route.fulfill({ json: { pending: true } });
      }
      if (url.pathname === '/calendar/availability')
        return route.fulfill({
          json: { busy: [{ start: today + 'T13:00:00Z', end: today + 'T14:30:00Z' }] },
        });
      if (url.pathname === '/studio/yearboard/events')
        return route.fulfill({ json: { events: [event], requests: [] } });
      return route.abort();
    });
    for (const width of [1440, 820, 390, 320]) {
      await page.setViewportSize({ width, height: width === 320 ? 610 : 860 });
      await page.goto('https://calendar.test/' + (view === 'owner' ? 'studio/yearboard' : 'calendar'));
      await page.locator('#newEventBtn:enabled').waitFor();
      await page.waitForFunction(() => document.querySelector('#boardScroll').scrollTop > 0);
      const check = async (target) =>
        assert.ok(
          await page.locator(target).evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
          target + ' overflow ' + view + ' ' + width,
        );
      await check('.topbar');
      await check('#boardScroll');
      await check('body');
      assert.equal(await page.locator('#zoom').inputValue(), '66');
      assert.equal(await page.locator('.today').getAttribute('data-date'), today);
      const rect = async (sel) => page.locator(sel).boundingBox();
      const hd = await rect('#weekdays'),
        day = await rect('.today');
      assert.ok(Math.abs(day.y - hd.y - hd.height) < 2, JSON.stringify([hd, day]));
      if (process.env.YEARBOARD_PREVIEW)
        await page.screenshot({ path: '/private/tmp/yearboard-' + view + '-' + width + '.png' });
      await page.locator('[data-zoom="0"]').click();
      assert.equal(await page.locator('.month-begin').count(), 12);
      await page.locator('[data-zoom="100"]').click();
      const cell = await rect('.today');
      assert.ok(Math.abs(cell.width - cell.height) < 2);
      await page.locator('#todayBtn').click();
      await page.locator('.today').click();
      await check('#dialog');
      if (view === 'owner') {
        assert.equal(await page.locator('#dayList strong').textContent(), event.title);
        await page.locator('.list-edit').click();
        await check('#dialog');
        await page.locator('#eventTitle').fill('Edited');
        await page.locator('#saveEvent').click();
        await page.locator('#dialogBackdrop').waitFor({ state: 'hidden' });
        assert.equal(submitted.etag, event.etag);
        await page.locator('#blockedFilter').click();
        await page.locator('.today').click();
        assert.equal(await page.locator('[data-status="blocked"]').getAttribute('aria-pressed'), 'true');
        await page.locator('#multiDay').click();
        await page.locator('#timeToggle').click();
        await check('#dialog');
        await page.locator('#eventTitle').fill('New event');
        await page.locator('#saveEvent').click();
        await page.locator('#dialogBackdrop').waitFor({ state: 'hidden' });
        assert.equal(submitted.event.allDay, false);
        assert.ok(submitted.key);
      } else {
        assert.match(await page.locator('#dayList').textContent(), /Busy/);
        await page.locator('#name').fill('Guest');
        await page.locator('#email').fill('visitor@example.org');
        await page.locator('#title').fill('Call');
        await page.locator('#submit').click();
        await page.locator('#confirmation').waitFor();
        assert.equal(submitted.zone, 'Asia/Tokyo');
        await page.locator('#done').click();
      }
      await page.locator('#yearSelect').selectOption('2028');
      assert.equal(await page.locator('[data-date="2028-02-29"]').count(), 1);
      assert.deepEqual(errors, []);
      console.log('PASS', view, width);
    }
    await page.close();
  }
} finally {
  await browser.close();
}
