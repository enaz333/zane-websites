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
    let ownerPath, submitted;
    const feed = ['Lunch with Mom', 'Flight to Austin', 'Pick up groceries', 'Project review'].map(
      (title, i) => ({
        ...event,
        id: 'row' + i,
        title,
        created: new Date(Date.now() - i * 86400000).toISOString(),
        category: ['social', 'travel', 'tasks', 'work'][i],
        origin: ['Unknown source', 'Gmail', 'Muse', 'Yearboard'][i],
        readOnly: i === 1,
      }),
    );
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
        if (url.pathname.endsWith('/quick'))
          feed.find((e) => e.id === submitted.id)[submitted.field] = submitted.value;
        return route.fulfill({ json: { pending: true } });
      }
      if (url.pathname === '/calendar/availability')
        return route.fulfill({
          json: { busy: [{ start: today + 'T13:00:00Z', end: today + 'T14:30:00Z' }] },
        });
      if (url.pathname === ownerPath + '/events')
        return route.fulfill({
          json: {
            events: [
              event,
              {
                ...event,
                id: 'timed',
                title: 'Team lunch',
                allDay: false,
                startTime: '12:00',
                endTime: '14:00',
                readOnly: true,
              },
            ],
            recent: feed,
            requests: [],
          },
        });
      return route.abort();
    });
    for (const width of [1440, 820, 390, 320]) {
      ownerPath = width === 820 ? '/studio/yearboard' : '/calendar/owner';
      feed[0].category = 'social';
      feed[0].status = 'open';
      await page.setViewportSize({ width, height: width === 320 ? 610 : 860 });
      await page.goto('https://calendar.test' + (view === 'owner' ? ownerPath : '/calendar'));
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
      const divider = await rect('.week-divider');
      assert.ok(
        divider.y >= hd.y + hd.height && divider.y + divider.height < day.y && day.y - hd.y - hd.height < 22,
      );
      if (process.env.YEARBOARD_PREVIEW)
        await page.screenshot({ path: '/private/tmp/yearboard-' + view + '-' + width + '.png' });
      await page.locator('[data-zoom="100"]').click();
      const zoomed = await rect('.today');
      assert.ok(Math.abs(zoomed.y - hd.y - hd.height) < 24);
      if (process.env.YEARBOARD_PREVIEW && width === 390)
        await page.screenshot({ path: '/private/tmp/detail-' + view + '.png' });
      await page.locator('[data-zoom="0"]').click();
      assert.equal(await page.locator('.month-begin').count(), 12);
      await page.locator('[data-zoom="100"]').click();
      const cell = await rect('.today');
      if (width <= 700) {
        const viewport = await rect('#boardScroll');
        assert.ok(Math.abs(2 * cell.height - (viewport.height - hd.height)) < 20);
        assert.equal(await page.locator('.rail-header').isVisible(), false);
        await check('#boardScroll');
      } else assert.ok(Math.abs(cell.width - cell.height) < 2);
      if (process.env.YEARBOARD_PREVIEW)
        await page.screenshot({ path: '/private/tmp/zoom-' + view + '-' + width + '.png' });
      await page.locator('#todayBtn').click();
      await page.locator('.today').click();
      await check('#dialog');
      if (view === 'owner') {
        assert.deepEqual(await page.locator('.event-hours').allTextContents(), ['All day', '12pm–2pm']);
        assert.equal(await page.locator('#dayList strong').first().textContent(), event.title);
        await page.locator('.list-edit').click();
        await check('#dialog');
        await page.locator('#eventTitle').fill('Edited');
        await page.locator('#saveEvent').click();
        await page.locator('#dialogBackdrop').waitFor({ state: 'hidden' });
        assert.equal(submitted.etag, event.etag);
        await page.locator('#blockedFilter').click();
        await page.locator('.today').click();
        assert.equal(await page.locator('[data-status="open"]').getAttribute('aria-pressed'), 'true');
        await page.locator('#eventTitle').fill('Wedding');
        assert.equal(await page.locator('[data-status="blocked"]').getAttribute('aria-pressed'), 'true');
        assert.equal(await page.locator('[data-category="social"]').getAttribute('aria-pressed'), 'true');
        await page.locator('[data-status="open"]').click();
        await page.locator('#eventTitle').fill('Bachelor party');
        assert.equal(await page.locator('[data-status="open"]').getAttribute('aria-pressed'), 'true');
        await page.locator('#eventTitle').fill('Pay rent');
        assert.equal(await page.locator('[data-category="tasks"]').getAttribute('aria-pressed'), 'true');
        await page.locator('[data-category="travel"]').click();
        await page.locator('#multiDay').click();
        await page.locator('#timeToggle').click();
        await check('#dialog');
        await page.locator('#eventTitle').fill('New event');
        await page.locator('#saveEvent').click();
        await page.locator('#dialogBackdrop').waitFor({ state: 'hidden' });
        assert.equal(submitted.event.allDay, false);
        assert.ok(submitted.key);
        assert.equal(submitted.event.category, 'travel');
        assert.equal(submitted.event.status, 'open');
        if (width <= 700) await page.locator('#sidebarToggle').click();
        await check('#sidebar');
        const cards = page.locator('.incoming-card');
        assert.equal(await cards.count(), 3);
        assert.ok(await cards.nth(1).locator('select').isDisabled());
        if (process.env.YEARBOARD_PREVIEW)
          await page.locator('#sidebar').screenshot({ path: '/private/tmp/incoming-' + width + '.png' });
        await page.locator('#incomingMore').click();
        assert.equal(await cards.count(), 4);
        await cards.first().locator('select').selectOption('tasks');
        await page.waitForFunction(
          () =>
            document.querySelector('#incomingRows')?.getAttribute('aria-busy') === null &&
            document.querySelector('.incoming-card select')?.value === 'tasks',
        );
        assert.equal(submitted.field, 'category');
        await cards.first().getByText('Open', { exact: true }).click();
        await cards.first().getByText('Blocked', { exact: true }).waitFor();
        assert.equal(submitted.field, 'status');
        assert.equal(await cards.first().locator('select').inputValue(), 'tasks');
        await page.locator('#incomingToggle').click();
        await page.locator('#sortSettings').click();
        await page.getByText('+ Add rule', { exact: true }).click();
        await page.getByLabel('Title contains').fill('Buy flowers');
        await check('#dialog');
        await page.getByText('Save rules', { exact: true }).click();
        await page.locator('#dialogBackdrop').waitFor({ state: 'hidden' });
        assert.deepEqual(submitted.rules, [{ phrase: 'Buy flowers', category: 'tasks' }]);
      } else {
        assert.equal(await page.locator('#incoming').count(), 0);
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
