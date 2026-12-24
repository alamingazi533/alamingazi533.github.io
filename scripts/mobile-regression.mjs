import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';

const origin = 'http://127.0.0.1:4173';
const profiles = [320, 360, 375, 390, 412, 430];
const routes = [
  { name: 'homepage', path: '/index.html', heading: 'body' },
  { name: 'category', path: '/c/recovery.html', heading: 'h1' },
  { name: 'post', path: '/p/015e8dc1.html', heading: 'article h1' },
  { name: 'search', path: '/search.html', heading: 'h1' }
];
const server = spawn('python3', ['-m', 'http.server', '4173', '--bind', '127.0.0.1'], { stdio: 'ignore' });
const requiredLocalAssets = ['logo-watermark.png', 'profile.webp'];
let browser;
const failures = [];
async function waitForServer() {
  for (let i = 0; i < 40; i++) {
    try { if ((await fetch(origin)).ok) return; } catch {}
    await delay(250);
  }
  throw new Error('Local preview server did not start.');
}
try {
  await waitForServer();
  for (const asset of requiredLocalAssets) {
    const assetResponse = await fetch(`${origin}/${asset}`);
    const contentType = assetResponse.headers.get('content-type') || '';
    if (!assetResponse.ok || !contentType.startsWith('image/')) {
      failures.push(`local test server asset path failed: /${asset} (HTTP ${assetResponse.status}, content-type ${contentType || 'missing'})`);
    } else {
      console.log(`LOCAL ASSET PASS: /${asset} -> HTTP ${assetResponse.status} (${contentType})`);
    }
  }
  browser = await chromium.launch({ headless: true });
  for (const width of profiles) {
    const context = await browser.newContext({
      viewport: { width, height: 844 },
      screen: { width, height: 844 },
      isMobile: true,
      hasTouch: true,
      deviceScaleFactor: 2
    });
    for (const route of routes) {
      const page = await context.newPage();
      const pageErrors = [];
      const failedLocalRequests = [];
      const badLocalResponses = [];
      page.on('pageerror', error => pageErrors.push(error.message));
      page.on('requestfailed', request => {
        if (request.url().startsWith(origin)) failedLocalRequests.push(request.url() + ' :: ' + (request.failure()?.errorText || 'failed'));
      });
      page.on('response', response => {
        if (response.url().startsWith(origin) && response.status() >= 400) {
          badLocalResponses.push(response.status() + ' ' + response.url());
        }
      });
      // External providers are intentionally not exercised: no ad, analytics, chat,
      // notification, or backend service is changed or contacted by this local UI test.
      await page.route('**/*', routeRequest => {
        const url = routeRequest.request().url();
        if (url.startsWith(origin)) return routeRequest.continue();
        return routeRequest.abort();
      });
      const response = await page.goto(origin + route.path, { waitUntil: 'domcontentloaded', timeout: 25000 });
      if (!response?.ok()) failures.push(`${width}px ${route.name}: HTTP ${response?.status()}`);
      await page.locator(route.heading).first().waitFor({ state: 'visible', timeout: 12000 }).catch(() => {
        failures.push(`${width}px ${route.name}: expected visible content selector "${route.heading}" missing`);
      });
      const layout = await page.evaluate(async () => {
        const doc = document.documentElement;
        const body = document.body;
        const viewport = doc.clientWidth;
        // Only document-level scroll width is a true page horizontal overflow.
        // Child elements may extend inside clipped or intentionally scrollable cards.
        const overflowing = [...document.querySelectorAll('body *')].filter(el => {
          const r = el.getBoundingClientRect();
          if (!(r.width > 0 && r.right > viewport + 2)) return false;
          for (let parent = el.parentElement; parent && parent !== body; parent = parent.parentElement) {
            const overflowX = getComputedStyle(parent).overflowX;
            if (['hidden', 'clip', 'auto', 'scroll'].includes(overflowX)) return false;
          }
          return true;
        }).slice(0, 8).map(el => ({ tag: el.tagName, id: el.id, className: String(el.className).slice(0, 80), right: Math.round(el.getBoundingClientRect().right) }));
        const images = [...document.images].filter(img => img.currentSrc || img.getAttribute('src'));
        // Force lazy local images to load before checking decode state; otherwise
        // complete=false is a not-yet-requested image, not evidence of a broken file.
        const brokenLocalImages = (await Promise.all(images.map(async img => {
          img.loading = 'eager';
          const url = img.currentSrc || img.src;
          if (!url.startsWith(location.origin)) return null;
          try {
            await img.decode();
            return null;
          } catch {
            return url;
          }
        }))).filter(Boolean);
        return {
          viewport, documentWidth: doc.scrollWidth, bodyWidth: body.scrollWidth,
          overflowing, brokenLocalImages,
          viewportMeta: document.querySelector('meta[name="viewport"]')?.content || null,
          navLinks: [...document.querySelectorAll('header a, nav a, .site-nav a')].length
        };
      });
      if (!layout.viewportMeta?.includes('width=device-width')) failures.push(`${width}px ${route.name}: missing responsive viewport metadata`);
      if (layout.documentWidth > width + 2 || layout.bodyWidth > width + 2 || layout.overflowing.length) {
        failures.push(`${width}px ${route.name}: horizontal overflow ${JSON.stringify(layout)}`);
      }
      if (layout.brokenLocalImages.length) failures.push(`${width}px ${route.name}: broken local images ${layout.brokenLocalImages.join(', ')}`);
      if (route.name === 'homepage' && layout.navLinks < 3) failures.push(`${width}px homepage: expected header/navigation links, found ${layout.navLinks}`);
      if (route.name === 'search') {
        const input = page.locator('#q');
        if (!(await input.isVisible().catch(() => false))) failures.push(`${width}px search: search input is not visible`);
        else {
          await input.fill('Facebook');
          if (await input.inputValue() !== 'Facebook') failures.push(`${width}px search: input does not accept text`);
        }
      }
      if (route.name === 'homepage') {
        const themeButton = page.locator('#themeToggleBtn');
        if (await themeButton.count()) {
          await themeButton.click().catch(error => failures.push(`${width}px homepage: theme control click failed: ${error.message}`));
        }
        const langButton = page.locator('#langToggleBtn');
        if (await langButton.count()) {
          await langButton.click().catch(error => failures.push(`${width}px homepage: language control click failed: ${error.message}`));
        }
      }
      await page.waitForTimeout(250);
      if (pageErrors.length) failures.push(`${width}px ${route.name}: JavaScript page errors: ${pageErrors.join(' | ')}`);
      if (failedLocalRequests.length) failures.push(`${width}px ${route.name}: failed same-origin requests: ${failedLocalRequests.join(' | ')}`);
      if (badLocalResponses.length) failures.push(`${width}px ${route.name}: same-origin HTTP errors: ${badLocalResponses.join(' | ')}`);
      console.log(`MOBILE ${width}px ${route.name}: ${failures.some(x => x.startsWith(width + 'px ')) ? 'REVIEW' : 'PASS'}; width=${layout.documentWidth}px; navLinks=${layout.navLinks}`);
      await page.close();
    }
    await context.close();
  }
} finally {
  if (browser) await browser.close();
  server.kill('SIGTERM');
}
if (failures.length) {
  console.error('Mobile regression failures (' + failures.length + '):');
  for (const failure of failures) console.error('- ' + failure);
  process.exitCode = 1;
} else {
  console.log('PASS: mobile-only regression completed at 6 viewport widths across homepage, category, post, and search pages.');
}
