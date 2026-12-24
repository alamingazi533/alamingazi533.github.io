import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';

const host = 'http://127.0.0.1:4175';
const server = spawn('python3', ['-m', 'http.server', '4175', '--bind', '127.0.0.1'], { stdio: 'ignore' });
let browser;
const failures = [];
const checked = [];

async function waitForServer() {
  for (let i = 0; i < 40; i++) {
    try { if ((await fetch(host)).ok) return; } catch {}
    await delay(250);
  }
  throw new Error('Desktop regression preview server did not start.');
}

function recordPageDiagnostics(page, label) {
  page.on('pageerror', error => failures.push(label + ': uncaught JavaScript: ' + error.message));
  page.on('console', message => {
    if (message.type() === 'error' && !/net::ERR_(FAILED|ABORTED)/i.test(message.text())) {
      failures.push(label + ': console error: ' + message.text());
    }
  });
  page.on('requestfailed', request => {
    if (request.url().startsWith(host)) failures.push(label + ': local network request failed: ' + request.url() + ' (' + request.failure()?.errorText + ')');
  });
  page.on('response', response => {
    if (response.url().startsWith(host) && response.status() >= 400) {
      failures.push(label + ': local HTTP ' + response.status() + ': ' + response.url());
    }
  });
}

async function openPage(context, path, label) {
  const page = await context.newPage();
  recordPageDiagnostics(page, label);
  const response = await page.goto(host + path, { waitUntil: 'domcontentloaded', timeout: 20000 });
  if (!response?.ok()) throw new Error(label + ': failed to load ' + path + ' (HTTP ' + response?.status() + ').');
  return page;
}

async function checkDesktopLayout(page, label) {
  const result = await page.evaluate(() => ({
    viewport: document.documentElement.clientWidth,
    document: document.documentElement.scrollWidth,
    title: document.title,
    h1: !!document.querySelector('h1')?.textContent.trim(),
    header: !!document.querySelector('header, .site-nav'),
    footer: !!document.querySelector('footer'),
    fontFamily: getComputedStyle(document.body).fontFamily,
    imageCount: [...document.images].filter(image => image.getAttribute('src') || image.getAttribute('data-src')).length,
    imagesMissingAlt: [...document.images].filter(image => (image.getAttribute('src') || image.getAttribute('data-src')) && !image.hasAttribute('alt')).length,
    mainLandmarks: document.querySelectorAll('main, [role="main"]').length
  }));
  if (result.document > result.viewport + 2) throw new Error(label + ': horizontal overflow ' + result.document + 'px / ' + result.viewport + 'px.');
  if (!result.h1 || !result.header || !result.footer) throw new Error(label + ': heading, header, or footer missing.');
  if (result.imagesMissingAlt) throw new Error(label + ': ' + result.imagesMissingAlt + ' image(s) missing alt text.');
  if (!/Hind Siliguri|Noto Serif Bengali/i.test(result.fontFamily)) throw new Error(label + ': expected Bengali font family is not declared.');
  if (!result.mainLandmarks) console.log('WARN ' + label + ': no main landmark (existing generated category/post template issue; not modified by this test PR).');
  checked.push({ label, ...result });
}

try {
  await waitForServer();
  browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({
    viewport: { width: 1440, height: 1000 },
    isMobile: false,
    hasTouch: false,
    deviceScaleFactor: 1
  });

  // Prevent accidental third-party service calls while retaining read-only image/font checks.
  await context.route('**/*', route => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.hostname === '127.0.0.1') return route.continue();
    if (request.resourceType() === 'script') return route.abort();
    if (request.method() !== 'GET') return route.abort();
    if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com' || url.hostname === 'lh3.googleusercontent.com') {
      return route.continue();
    }
    return route.abort();
  });

  // Homepage: desktop header, primary navigation, theme/language controls and footer.
  const home = await openPage(context, '/index.html', 'homepage');
  await checkDesktopLayout(home, 'homepage');
  await home.locator('#themeToggleBtn').waitFor({ state: 'visible', timeout: 10000 });
  await home.locator('#langToggleBtn').waitFor({ state: 'visible', timeout: 10000 });
  await home.locator('#themeToggleBtn').click();
  if (await home.locator('html').getAttribute('data-theme') !== 'dark') throw new Error('Homepage desktop theme button did not activate dark mode.');
  await home.locator('#langToggleBtn').click();
  if (await home.locator('html').getAttribute('lang') !== 'en') throw new Error('Homepage desktop language button did not switch to English.');
  await home.locator('#langToggleBtn').click();
  if (await home.locator('html').getAttribute('lang') !== 'bn') throw new Error('Homepage desktop language button did not restore Bangla.');
  if (!(await home.locator('.site-nav a').count())) throw new Error('Homepage desktop navigation links are missing.');
  console.log('PASS desktop homepage: layout, header/navigation, theme and language controls.');

  // Category: top navigation, category navigation, post list, footer and route to a real post.
  const category = await openPage(context, '/c/recovery.html', 'category');
  await checkDesktopLayout(category, 'category');
  if (!(await category.locator('nav.top a').count())) throw new Error('Category top navigation links are missing.');
  if (!(await category.locator('.cnav a').count())) throw new Error('Category navigation links are missing.');
  const firstPost = category.locator('.pl a').first();
  await firstPost.waitFor({ state: 'visible', timeout: 10000 });
  const firstPostHref = await firstPost.getAttribute('href');
  if (!firstPostHref || !/\/p\/[a-f0-9]+\.html$/i.test(new URL(firstPostHref, host).pathname)) {
    throw new Error('Category first post link has an unexpected destination: ' + firstPostHref);
  }
  const categoryThemeBefore = await category.locator('html').getAttribute('data-theme');
  await category.locator('#sgTheme').click();
  const categoryThemeAfter = await category.locator('html').getAttribute('data-theme');
  const categoryThemeExpected = categoryThemeBefore === 'dark' ? null : 'dark';
  if (categoryThemeAfter !== categoryThemeExpected) throw new Error('Category desktop theme button did not toggle the current theme.');
  console.log('PASS desktop category: category navigation, post list, theme control and footer.');

  // Post: breadcrumb, article, images, reading controls and footer. No form submission or write request.
  const post = await openPage(context, '/p/015e8dc1.html', 'post');
  await checkDesktopLayout(post, 'post');
  await post.locator('article h1').waitFor({ state: 'visible', timeout: 10000 });
  if (!(await post.locator('.crumb a').count())) throw new Error('Post breadcrumbs are missing.');
  for (const id of ['#sgSave', '#sgFsM', '#sgFsP']) {
    if (!(await post.locator(id).isVisible())) throw new Error('Post reading control is missing: ' + id);
  }
  // The reading-size CSS is applied to article (not body): article { font-size: calc(16px * var(--fs,1)) }.
  // Measure the rendered reading content after a real click; body font-size is intentionally unchanged.
  const article = post.locator('article');
  const readFontSize = () => article.evaluate(el => Number.parseFloat(getComputedStyle(el).fontSize));
  const bodyFontBefore = await post.locator('body').evaluate(el => getComputedStyle(el).fontSize);
  const fontBefore = await readFontSize();
  await post.locator('#sgFsP').click();
  await post.waitForFunction(before => {
    const el = document.querySelector('article');
    return !!el && Number.parseFloat(getComputedStyle(el).fontSize) > before;
  }, fontBefore, { timeout: 3000 });
  const fontAfter = await readFontSize();
  if (!(fontAfter > fontBefore)) {
    throw new Error('Post A+ click did not increase computed article font-size: ' + fontBefore + 'px -> ' + fontAfter + 'px.');
  }
  const bodyFontAfter = await post.locator('body').evaluate(el => getComputedStyle(el).fontSize);
  if (bodyFontAfter !== bodyFontBefore) {
    throw new Error('Unexpected body font-size change; reading control should target article only: ' + bodyFontBefore + ' -> ' + bodyFontAfter + '.');
  }
  await post.locator('#sgFsM').click();
  await post.waitForFunction(before => {
    const el = document.querySelector('article');
    return !!el && Math.abs(Number.parseFloat(getComputedStyle(el).fontSize) - before) < 0.01;
  }, fontBefore, { timeout: 3000 });
  const fontRestored = await readFontSize();
  if (Math.abs(fontRestored - fontBefore) >= 0.01) {
    throw new Error('Post A− click did not restore computed article font-size: expected ' + fontBefore + 'px, got ' + fontRestored + 'px.');
  }
  const saveButton = post.locator('#sgSave');
  const saveBefore = await saveButton.textContent();
  await saveButton.click();
  await post.waitForFunction(() => document.querySelector('#sgSave')?.textContent.includes('সেভ করা আছে'));
  const saveAfter = await saveButton.textContent();
  if (saveAfter === saveBefore) throw new Error('Post save control click did not update its visible saved state.');
  await saveButton.click();
  await post.waitForFunction(() => document.querySelector('#sgSave')?.textContent.includes('পরে পড়ব'));
  console.log('PASS desktop post: A+ increased computed article font-size (' + fontBefore + 'px -> ' + fontAfter + 'px), A− restored it, save toggled on/off, article, breadcrumbs and footer.');

  // Search: query results and navigation to a post, using only local static files.
  const search = await openPage(context, '/search.html', 'search');
  await search.locator('#q').waitFor({ state: 'visible', timeout: 10000 });
  await search.locator('#res').waitFor({ state: 'attached', timeout: 10000 });
  await search.waitForFunction(() => document.querySelector('#cnt')?.textContent.includes('পোস্ট থেকে খোঁজা হবে'), null, { timeout: 15000 });
  await search.locator('#q').fill('Facebook');
  const result = search.locator('#res a').first();
  await result.waitFor({ state: 'visible', timeout: 15000 });
  const resultHref = await result.getAttribute('href');
  if (!resultHref || !/^(p\/[a-f0-9]+\.html|index\.html\?post=)/i.test(resultHref)) {
    throw new Error('Desktop search returned an unexpected destination: ' + resultHref);
  }
  const searchTarget = await openPage(context, '/' + resultHref.replace(/^\//, ''), 'search-result');
  await searchTarget.locator('article h1, #postTitle').first().waitFor({ state: 'visible', timeout: 10000 });
  console.log('PASS desktop search: query, result rendering and result navigation.');

  await context.close();
  if (failures.length) throw new Error('Desktop browser diagnostics found ' + failures.length + ' failure(s):\n' + failures.join('\n'));
  console.log('Desktop regression summary: ' + JSON.stringify(checked));
  console.log('PASS desktop-only regression suite: homepage, category, post, navigation, search, images, fonts, controls, layout, console and local network.');
} finally {
  if (browser) await browser.close();
  server.kill('SIGTERM');
}
