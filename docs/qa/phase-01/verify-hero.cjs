// Run against the local frontend. Uses an existing Playwright installation;
// PLAYWRIGHT_MODULE and CHROMIUM_EXECUTABLE may override local tool locations.
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || '/Users/tejash/.npm/_npx/e41f203b7505f1fb/node_modules/playwright');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const base = process.env.HERO_TEST_URL || 'http://127.0.0.1:3000';
const result = { checks: [], pageErrors: [], screenshots: [] };
const check = (name, condition) => { assert.ok(condition, name); result.checks.push(name); };

(async () => {
  const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROMIUM_EXECUTABLE || '/Users/tejash/Library/Caches/ms-playwright/chromium_headless_shell-1254/chrome-headless-shell-mac-arm64/chrome-headless-shell' });
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
    page.on('pageerror', e => result.pageErrors.push(e.message));
    await page.goto(base, { waitUntil: 'networkidle' });
    await page.getByRole('heading', { name: 'Engineering intelligence. Beyond the page.' }).waitFor();
    await page.waitForTimeout(1400); // Allow the actual entrance timeline to finish.
    const shot = async name => { await page.screenshot({ path: path.join(__dirname, name) }); result.screenshots.push(name); };
    const fits = () => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
    check('Desktop has no horizontal overflow', await fits());
    check('Primary CTA preserves the library destination', await page.locator('.hero-action a').getAttribute('href') === '/workspace#library');
    check('Hero artwork renders', await page.locator('.hero-visual').isVisible());
    check('Desktop WebGL renders successfully', await page.locator('.core-fallback').evaluate(e => e.classList.contains('has-webgl')));
    await shot('desktop.png');
    await page.evaluate(() => window.scrollTo(0, 350));
    await page.waitForTimeout(1000);
    check('Scroll progress responds', await page.locator('.hero-progress-fill').evaluate(e => new DOMMatrix(getComputedStyle(e).transform).a > .1));
    await shot('desktop-scroll.png');
    await page.getByRole('button', { name: 'Pause motion' }).click();
    check('Pause control changes accessible state', await page.getByRole('button', { name: 'Enable motion' }).getAttribute('aria-pressed') === 'true');
    check('Pause unmounts hero WebGL', await page.locator('.hero-visual canvas').count() === 0);
    await page.waitForFunction(() => getComputedStyle(document.querySelector('.core-fallback')).opacity === '1');
    check('Pause restores static fallback', await page.locator('.core-fallback').evaluate(e => getComputedStyle(e).opacity === '1'));
    await page.getByRole('button', { name: 'Enable motion' }).click();
    await page.waitForTimeout(1400);
    check('Resuming mounts a single canvas', await page.locator('.hero-visual canvas').count() === 1);
    // Context loss must restore the same static composition without a blank stage.
    await page.locator('.hero-visual canvas').evaluate(c => c.dispatchEvent(new Event('webglcontextlost')));
    await page.waitForTimeout(400);
    check('Context loss restores fallback', await page.locator('.core-fallback').evaluate(e => !e.classList.contains('has-webgl')));
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.reload({ waitUntil: 'networkidle' });
    check('Reduced motion avoids WebGL', await page.locator('.hero-visual canvas').count() === 0);
    check('Reduced motion avoids Lenis', await page.locator('html').evaluate(e => !e.classList.contains('lenis')));
    check('Reduced motion leaves title visible', await page.locator('.hero-line > span').first().evaluate(e => getComputedStyle(e).transform === 'none'));
    await shot('desktop-reduced.png');
    await page.keyboard.press('Tab');
    check('Keyboard skip link is first', await page.evaluate(() => document.activeElement.classList.contains('skip-link')));
    await page.keyboard.press('Enter');
    check('Skip link reaches main', page.url().endsWith('#main-content'));
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    for (const width of [320, 390, 768, 1024]) {
      await page.setViewportSize({ width, height: 844 });
      await page.goto(base, { waitUntil: 'networkidle' });
      await page.waitForTimeout(1400);
      check(`${width}px has no horizontal overflow`, await fits());
      check(`${width}px headline fits copy column`, await page.locator('.hero-heading').evaluate(e => e.scrollWidth <= e.clientWidth + 1));
      if (width <= 800) check(`${width}px avoids WebGL`, await page.locator('.hero-visual canvas').count() === 0);
      await shot(`viewport-${width}.png`);
      if (width === 390) {
        await page.getByRole('button', { name: 'Open navigation' }).click();
        check('Mobile menu opens with focused link', await page.evaluate(() => !!document.activeElement.closest('#mobile-menu')));
        await page.keyboard.press('Escape');
        check('Escape restores menu-button focus', await page.getByRole('button', { name: 'Open navigation' }).evaluate(e => e === document.activeElement));
        await page.locator('.hero-visual').scrollIntoViewIfNeeded();
        await shot('mobile-artwork.png');
        await page.getByRole('link', { name: 'SCROLL TO DISCOVER' }).click();
        await page.waitForTimeout(1600);
        const overviewTop = await page.locator('#overview').evaluate(e => e.getBoundingClientRect().top);
        console.log({ overviewTop, url: page.url() });
        await shot('mobile-overview-handoff.png');
        check('Discover link hands off to overview', Math.abs(overviewTop - 96) < 12);
      }
    }
    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.goto(base, { waitUntil: 'networkidle' });
    await page.locator('.hero-action a').click();
    await page.waitForURL('**/workspace/documents');
    check('Hero enters existing workspace library', page.url().endsWith('/workspace#library'));
    check('Workspace navigation remains present', await page.getByRole('link', { name: 'Knowledge map', exact: true }).isVisible());
    check('No uncaught JavaScript errors', result.pageErrors.length === 0);
  } finally {
    fs.writeFileSync(path.join(__dirname, 'results.json'), JSON.stringify(result, null, 2));
    await browser.close();
  }
  console.log(JSON.stringify(result, null, 2));
})().catch(e => { console.error(e); process.exitCode = 1; });
