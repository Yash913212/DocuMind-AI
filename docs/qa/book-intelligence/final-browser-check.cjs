// Run with PLAYWRIGHT_PATH pointing to an installed playwright package.
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const base = process.env.PREVIEW_URL || 'http://127.0.0.1:3100';
(async () => {
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const checks = [], errors = [];
  const newPage = async (options = {}) => {
    const page = await browser.newPage(options);
    page.on('pageerror', e => errors.push(e.message));
    return page;
  };
  const reduced = await newPage({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
  await reduced.goto(base);
  await reduced.locator('#hero-title').waitFor();
  await reduced.locator('.book-static-cover').waitFor();
  assert.equal(await reduced.locator('.book-stage canvas').count(), 0);
  assert.equal(await reduced.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
  checks.push('Reduced motion uses static artwork; no mobile overflow');
  const mobile = await newPage({ viewport: { width: 390, height: 844 }, isMobile: true });
  await mobile.goto(base);
  await mobile.waitForFunction(() => parseFloat(document.querySelector('.cinema-hud')?.style.getPropertyValue('--progress') || '0') > .19);
  await mobile.getByRole('button', { name: 'Pause introduction', exact: true }).click();
  const progress = await mobile.locator('.cinema-hud').evaluate(e => e.style.getPropertyValue('--progress'));
  await mobile.waitForTimeout(400);
  assert.equal(await mobile.locator('.cinema-hud').evaluate(e => e.style.getPropertyValue('--progress')), progress);
  await mobile.getByRole('button', { name: 'Skip intro', exact: true }).click();
  await mobile.locator('.cinema-hud').waitFor({ state: 'detached' });
  await mobile.getByRole('button', { name: 'Replay experience' }).click();
  await mobile.keyboard.press('Escape');
  await mobile.locator('.cinema-hud').waitFor({ state: 'detached' });
  checks.push('Mobile WebGL, pause, skip, replay and Escape');
  const fallback = await newPage();
  await fallback.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function(kind, ...args) { return kind === 'webgl2' ? null : original.call(this, kind, ...args); };
  });
  await fallback.goto(base);
  await fallback.locator('.book-static-cover').waitFor();
  assert.equal(await fallback.locator('.book-stage canvas').count(), 0);
  checks.push('Unavailable WebGL uses static artwork');
  const missing = await newPage();
  await missing.route('**/assets/book/engineering-page.webp', route => route.abort());
  await missing.goto(base);
  await missing.locator('.book-static-cover').waitFor();
  await missing.locator('.cinema-hud').waitFor({ state: 'detached' });
  checks.push('Missing page image exits introduction safely');
  const workspace = await newPage({ viewport: { width: 1512, height: 982 }, reducedMotion: 'reduce' });
  let questionCalls = 0, submitted = null;
  await workspace.route('http://localhost:8000/**', async route => {
    const request = route.request(), pathname = new URL(request.url()).pathname;
    const json = body => route.fulfill({ contentType: 'application/json', body: JSON.stringify(body) });
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': '*', 'Access-Control-Allow-Headers': '*' } });
    if (pathname === '/mode') return json({ mode: 'normal', policy: { external_search_allowed: true, cloud_inference_allowed: true, local_vector_store: false } });
    if (pathname === '/documents') return json([{ name: 'qa-fixture.md', pages: 1, chunks: 1 }]);
    if (pathname === '/health') return json({ status: 'ok', rag_initialized: true, ollama_available: false });
    if (pathname === '/quiz') return json([{ front: 'What does this fixture demonstrate?', back: 'Question handoff.', source: 'Test fixture' }]);
    if (pathname === '/chat') {
      questionCalls++; submitted = request.postDataJSON();
      return route.fulfill({ contentType: 'text/event-stream', body: [{ type: 'sources', sources: [] }, { type: 'content', token: 'Fixture answer.' }, { type: 'end', suggestions: [] }].map(e => `data: ${JSON.stringify(e)}\n\n`).join('') });
    }
    return json([]);
  });
  await workspace.goto(base + '/workspace#study');
  await workspace.getByRole('button', { name: 'Generate Deck from Document' }).click();
  await workspace.getByRole('button', { name: 'Ask this question with document evidence' }).click();
  await workspace.getByText('Answer received', { exact: true }).waitFor();
  assert.equal(questionCalls, 1);
  assert.equal(submitted.document, 'qa-fixture.md');
  assert.deepEqual(submitted.history, []);
  checks.push('Generated question submits exactly once with its document and fresh history (fixture response)');
  await browser.close();
  const result = { checks, errors, fixtureOnlyForQuestionHandoff: true };
  fs.writeFileSync(path.join(__dirname, 'final-browser-check.json'), JSON.stringify(result, null, 2));
  console.log(JSON.stringify(result));
  assert.deepEqual(errors, []);
})().catch(error => { console.error(error); process.exit(1); });
