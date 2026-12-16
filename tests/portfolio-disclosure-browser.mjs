// Run after building the portfolio, with the same browser environment as the Studio browser checks.
import assert from 'node:assert/strict';
import {startPreview} from '../scripts/preview_portfolio.mjs';

const {chromium} = await import(process.env.PORTFOLIO_BROWSER_MODULE);
const {server} = await startPreview(8894);
let browser;
try {
  browser = await chromium.launch({executablePath: process.env.PORTFOLIO_CHROME});
  const page = await browser.newPage();
  for (const width of [390, 761, 1440]) {
    await page.setViewportSize({width, height: 900});
    await page.goto('http://127.0.0.1:8894/');
    const shelf = page.locator('#social-impact-buildfest');
    const open = shelf.getByRole('button', {name: 'Full project details for Social Impact BuildFest', expanded: false});
    const close = shelf.getByRole('button', {name: 'Hide project details for Social Impact BuildFest', expanded: true});
    // A long summary at the first desktop width must still leave a clickable link.
    await open.click({trial:true});
    await open.press('Space');
    assert(await close.evaluate(control =>
      control.ariaControlsElements[0] === document.querySelector('#social-impact-buildfest .inline-details')));
    await shelf.locator('[data-collapse-project]:visible').first().press('Enter');
    assert(await open.evaluate(control => control.getRootNode().activeElement === control));
    await page.waitForFunction(() => !document.querySelector('#social-impact-buildfest').classList.contains('is-closing'));
    await open.press('Enter');
    assert(await close.isVisible());
    await shelf.locator('details[data-chapter-id] > summary').first().press('Enter');
    assert.equal(await shelf.locator('details[open]').count(),1);
    await page.reload();
    assert.equal(await page.locator('.project-shelf.expanded, .inline-details.is-open, .project-shelf details[open]').count(),0);
    await open.press('Enter');
    assert.equal(await shelf.locator('details[open]').count(),0);
  }
  console.log('Passed mobile and desktop project disclosure checks.');

  // Toggle only one project in the local editor. Leave the saved source untouched.
  await page.goto('http://127.0.0.1:8894/studio');
  await page.locator('[data-tab=highlights]').click();
  const toggle = page.getByRole('switch', {name:/What makes it cool/});
  const slug = await page.locator('.project.selected').getAttribute('data-slug');
  const highlights = () => page.locator('#highlights textarea').evaluateAll(fields=>fields.map(f=>f.value));
  const before = await highlights();
  const preview = page.frameLocator('#preview').locator('#'+slug+' portfolio-card');
  const more = preview.getByRole('button', {name:/What makes it cool/});
  for (const device of ['desktop','mobile']) {
    await page.locator('[data-device='+device+']').click();
    await toggle.check();
    await more.waitFor({state:'visible'});
    await toggle.uncheck();
    await preview.locator('.details:only-child:visible').waitFor();
    assert.equal(await preview.locator('.insights-toggle,.mobile-insights-toggle,.insights-panel,.mobile-highlight').count(),0);
    const offset = await preview.locator('.details:visible').evaluate(link=>{
      const subtitle = link.getRootNode().querySelector('.summary-panel > .deck');
      return link.getBoundingClientRect().right - subtitle.getBoundingClientRect().right;
    });
    assert(Math.abs(offset)<1,device+' details link should align with the right edge of the subtitle');
    await page.locator('#undo').click();
    await more.waitFor({state:'visible'});
    assert(await toggle.isChecked());
    await page.locator('#redo').click();
    await preview.locator('.details:only-child:visible').waitFor();
    assert.deepEqual(await highlights(),before);
  }
  console.log('Passed Studio highlights, undo, redo and subtitle alignment checks.');
} finally {
  await browser?.close();
  server.close();
}
