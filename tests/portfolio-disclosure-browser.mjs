// Run after building the portfolio, with the same browser environment as the Studio browser checks.
import assert from 'node:assert/strict';
import {startPreview} from '../scripts/preview_portfolio.mjs';

const {chromium} = await import(process.env.PORTFOLIO_BROWSER_MODULE);
const {server} = await startPreview(8894);
let browser;
try {
  browser = await chromium.launch({executablePath: process.env.PORTFOLIO_CHROME});
  const page = await browser.newPage();
  for (const width of [390, 1440]) {
    await page.setViewportSize({width, height: 900});
    await page.goto('http://127.0.0.1:8894/');
    const shelf = page.locator('#social-impact-buildfest');
    const open = shelf.getByRole('button', {name: 'Full project details for Social Impact BuildFest', expanded: false});
    const close = shelf.getByRole('button', {name: 'Hide project details for Social Impact BuildFest', expanded: true});
    await open.press('Space');
    assert(await close.evaluate(control =>
      control.ariaControlsElements[0] === document.querySelector('#social-impact-buildfest .inline-details')));
    await shelf.locator('[data-collapse-project]:visible').first().press('Enter');
    assert(await open.evaluate(control => control.getRootNode().activeElement === control));
    await page.waitForFunction(() => !document.querySelector('#social-impact-buildfest').classList.contains('is-closing'));
    await open.press('Enter');
    assert(await close.isVisible());
  }
  console.log('Passed mobile and desktop project disclosure checks.');
} finally {
  await browser?.close();
  server.close();
}
