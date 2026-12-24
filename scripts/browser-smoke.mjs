import { chromium } from 'playwright';
import { readdir } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';

const host = 'http://127.0.0.1:4173';
const server = spawn('python3', ['-m', 'http.server', '4173', '--bind', '127.0.0.1'], { stdio: 'ignore' });
let browser;

async function waitForServer() {
  for (let i = 0; i < 40; i++) {
    try {
      const response = await fetch(host);
      if (response.ok) return;
    } catch {}
    await delay(250);
  }
  throw new Error('Local preview server did not start.');
}

try {
  await waitForServer();
  browser = await chromium.launch({ headless: true });
  const profiles = [
    { name: 'mobile', viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
    { name: 'desktop', viewport: { width: 1365, height: 900 }, isMobile: false, hasTouch: false }
  ];

  for (const profile of profiles) {
    const context = await browser.newContext({
      viewport: profile.viewport,
      isMobile: profile.isMobile,
      hasTouch: profile.hasTouch,
      deviceScaleFactor: profile.isMobile ? 2 : 1
    });
    const page = await context.newPage();
    const pageErrors = [];

    // Keep the smoke test deterministic and prevent requests to live services.
    // The location library is mocked so form initialization can be tested without a CDN/backend.
    const externalRequests = [];
    page.on('request', request => {
      const url = request.url();
      if (!url.startsWith(host)) externalRequests.push(url);
    });
    await page.route('**/*', route => {
      const url = new URL(route.request().url());
      if (url.hostname === '127.0.0.1') return route.continue();
      if (url.hostname === 'cdn.jsdelivr.net' && url.pathname.includes('@countrystatecity/countries-browser')) {
        return route.fulfill({
          status: 200,
          contentType: 'application/javascript',
          headers: { 'access-control-allow-origin': '*' },
          body: `export async function getCountries(){ return [{iso2:'BD',name:'Bangladesh',emoji:'🇧🇩'}]; }
export async function getStatesOfCountry(){ return []; }
export async function getCitiesOfCountry(){ return []; }
export async function getCitiesOfState(){ return []; }`
        });
      }
      return route.abort();
    });
    page.on('pageerror', error => pageErrors.push(error.message));

    const response = await page.goto(host + '/index.html', { waitUntil: 'domcontentloaded', timeout: 20000 });
    if (!response?.ok()) throw new Error(profile.name + ': homepage did not load (HTTP ' + response?.status() + ').');

    await page.locator('#themeToggleBtn').waitFor({ state: 'visible', timeout: 10000 });
    await page.locator('#langToggleBtn').waitFor({ state: 'visible', timeout: 10000 });
    await page.locator('#postsSection').waitFor({ state: 'attached', timeout: 10000 });
    await page.locator('#postsContainer').waitFor({ state: 'attached', timeout: 10000 });

    const viewportMeta = await page.locator('meta[name="viewport"]').getAttribute('content');
    if (!viewportMeta || !viewportMeta.includes('width=device-width')) {
      throw new Error(profile.name + ': responsive viewport meta is missing.');
    }

    await page.locator('#themeToggleBtn').click();
    const theme = await page.locator('html').getAttribute('data-theme');
    if (theme !== 'dark') throw new Error(profile.name + ': dark-mode toggle did not activate.');

    await page.locator('#langToggleBtn').click();
    if (await page.locator('html').getAttribute('lang') !== 'en') {
      throw new Error(profile.name + ': English language toggle did not activate.');
    }
    await page.locator('#langToggleBtn').click();
    if (await page.locator('html').getAttribute('lang') !== 'bn') {
      throw new Error(profile.name + ': Bangla language toggle did not restore.');
    }

    // Noncritical homepage work must stay idle until its section or form is requested.
    await page.waitForTimeout(350);
    if (externalRequests.some(url => url.includes('action=getPosts'))) {
      throw new Error(profile.name + ': blog posts loaded before the posts section was approached.');
    }
    const countryImportsBeforeForm = externalRequests.filter(url => url.includes('@countrystatecity/countries-browser'));
    if (countryImportsBeforeForm.length) {
      throw new Error(profile.name + ': country/location library loaded before the application form was opened.');
    }

    // Scrolling the blog section into view should start its deferred post request.
    await page.locator('#postsContainer').scrollIntoViewIfNeeded();
    if (!externalRequests.some(url => url.includes('action=getPosts'))) {
      await page.waitForRequest(request => request.url().includes('action=getPosts'), { timeout: 10000 });
    }

    // Review validation and star selection are checked without sending a review to production.
    await page.locator('#reviewSubmitBtn').click();
    const reviewValidation = await page.locator('#reviewMsg').textContent();
    if (!reviewValidation.includes('রেটিং দিন')) {
      throw new Error(profile.name + ': review rating validation did not run.');
    }
    await page.locator('#starPicker span[data-val="5"]').click();
    if (!(await page.locator('#starPicker span[data-val="5"]').textContent()).includes('★')) {
      throw new Error(profile.name + ': review star picker did not update.');
    }

    // Opening the form should initialize country options and keep local validation active.
    await page.locator('#showFormBtn').click();
    await page.waitForFunction(() => {
      const country = document.getElementById('country');
      return country && !country.disabled && Array.from(country.options).some(option => option.value === 'BD');
    }, null, { timeout: 10000 });
    if (!externalRequests.some(url => url.includes('@countrystatecity/countries-browser'))) {
      throw new Error(profile.name + ': country/location library was not loaded when the form opened.');
    }
    const formValidation = await page.locator('#regForm').evaluate(form => {
      form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
      return document.getElementById('status')?.textContent || '';
    });
    if (!formValidation.includes('চেক বক্সে ক্লিক করুন')) {
      throw new Error(profile.name + ': application form local validation did not run.');
    }

    await page.waitForTimeout(500);
    const dimensions = await page.evaluate(() => ({
      viewport: document.documentElement.clientWidth,
      page: document.documentElement.scrollWidth
    }));
    if (dimensions.page > dimensions.viewport + 2) {
      throw new Error(profile.name + ': horizontal overflow (' + dimensions.page + 'px page / ' + dimensions.viewport + 'px viewport).');
    }
    if (pageErrors.length) {
      throw new Error(profile.name + ': uncaught page errors: ' + pageErrors.join(' | '));
    }

    // Verify the dedicated search page exposes a persistent accessible name.
    const searchResponse = await page.goto(host + '/search.html', { waitUntil: 'domcontentloaded', timeout: 20000 });
    if (!searchResponse?.ok()) throw new Error(profile.name + ': search page did not load.');
    const searchInput = page.locator('#q');
    await searchInput.waitFor({ state: 'visible', timeout: 10000 });
    if (await searchInput.getAttribute('aria-label') !== 'সাইটে খুঁজুন') {
      throw new Error(profile.name + ': search field accessible name is missing or changed.');
    }
    await page.locator('#res').waitFor({ state: 'attached', timeout: 10000 });
    await page.waitForFunction(
      () => document.querySelector('#cnt')?.textContent.includes('পোস্ট থেকে খোঁজা হবে'),
      null,
      { timeout: 15000 }
    );
    await searchInput.fill('Facebook');
    const firstResult = page.locator('#res a').first();
    await firstResult.waitFor({ state: 'visible', timeout: 15000 });
    const resultHref = await firstResult.getAttribute('href');
    if (!resultHref || !/^(p\/[a-f0-9]+\.html|index\.html\?post=)/i.test(resultHref)) {
      throw new Error(profile.name + ': search result has an unexpected destination: ' + resultHref);
    }
    const resultResponse = await page.goto(new URL(resultHref, host + '/search.html').toString(), {
      waitUntil: 'domcontentloaded',
      timeout: 20000
    });
    if (!resultResponse?.ok()) throw new Error(profile.name + ': first search result destination did not load.');
    await page.locator('article h1, #postTitle').first().waitFor({ state: 'visible', timeout: 10000 });
    if (pageErrors.length) throw new Error(profile.name + ': search page errors: ' + pageErrors.join(' | '));
    console.log('PASS ' + profile.name + ': search loads snapshot data, returns Facebook results, and opens the first result.');

    console.log('PASS ' + profile.name + ': homepage, responsive viewport, theme toggle, language toggle, no horizontal overflow, no uncaught page errors.');

    // Also render several real generated post pages at the same viewport.
    const postFiles = (await readdir('p')).filter(name => /^[a-f0-9]+\.html$/i.test(name)).sort().slice(0, 3);
    if (!postFiles.length) throw new Error('No generated post pages found for browser smoke test.');
    for (const postFile of postFiles) {
      const postPage = await context.newPage();
      const postErrors = [];
      postPage.on('pageerror', error => postErrors.push(error.message));
      const postResponse = await postPage.goto(host + '/p/' + postFile, { waitUntil: 'domcontentloaded', timeout: 20000 });
      if (!postResponse?.ok()) throw new Error(profile.name + ': generated post did not load: ' + postFile);
      await postPage.locator('article h1').waitFor({ state: 'visible', timeout: 10000 });
      const postDimensions = await postPage.evaluate(() => ({
        viewport: document.documentElement.clientWidth,
        page: document.documentElement.scrollWidth
      }));
      if (postDimensions.page > postDimensions.viewport + 2) {
        throw new Error(profile.name + ': horizontal overflow on ' + postFile + ' (' + postDimensions.page + 'px / ' + postDimensions.viewport + 'px).');
      }
      if (postErrors.length) throw new Error(profile.name + ': post page errors on ' + postFile + ': ' + postErrors.join(' | '));
      await postPage.close();
    }
    console.log('PASS ' + profile.name + ': ' + postFiles.length + ' generated post pages rendered without horizontal overflow or uncaught errors.');
    await context.close();
  }
} finally {
  if (browser) await browser.close();
  server.kill('SIGTERM');
}
