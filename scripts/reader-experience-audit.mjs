import { chromium } from 'playwright';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';

const host = 'http://127.0.0.1:4174';
const server = spawn('python3', ['-m', 'http.server', '4174', '--bind', '127.0.0.1'], { stdio: 'ignore' });
let browser;

async function waitForServer() {
  for (let i = 0; i < 50; i++) {
    try { if ((await fetch(host)).ok) return; } catch {}
    await delay(200);
  }
  throw new Error('Local preview server did not start.');
}

try {
  await waitForServer();
  const xml = await readFile('sitemap.xml', 'utf8');
  const paths = [...xml.matchAll(/<loc>https:\/\/alamingazi533\.github\.io([^<]*)<\/loc>/g)]
    .map(match => match[1] || '/')
    .filter(path => path.startsWith('/') && !path.includes('://'));
  const uniquePaths = [...new Set(paths)];
  if (!uniquePaths.length) throw new Error('No sitemap URLs were found.');

  browser = await chromium.launch({ headless: true });
  const profiles = [
    { name: 'mobile', viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, dpr: 2 },
    { name: 'desktop', viewport: { width: 1365, height: 900 }, isMobile: false, hasTouch: false, dpr: 1 }
  ];
  const report = {
    sitemapUrls: uniquePaths.length,
    profiles: {},
    failures: [],
    reader: { generatedPosts: 0, articlePages: 0, tocPages: 0, tocAnchorsChecked: 0, sharebarPages: 0, imagesWithAlt: 0, imagesWithoutAlt: 0 }
  };

  for (const profile of profiles) {
    const context = await browser.newContext({
      viewport: profile.viewport,
      isMobile: profile.isMobile,
      hasTouch: profile.hasTouch,
      deviceScaleFactor: profile.dpr
    });
    let passed = 0;
    let overflow = 0;
    let missingH1 = 0;
    let tocPages = 0;
    for (const path of uniquePaths) {
      const page = await context.newPage();
      await page.route('**/*', route => {
        const url = new URL(route.request().url());
        return url.hostname === '127.0.0.1' ? route.continue() : route.abort();
      });
      try {
        const response = await page.goto(host + path, { waitUntil: 'domcontentloaded', timeout: 18000 });
        if (!response || response.status() >= 400) {
          report.failures.push({ profile: profile.name, path, type: 'http', status: response?.status() ?? 0 });
          await page.close();
          continue;
        }
        const result = await page.evaluate(() => {
          const article = document.querySelector('article');
          const h1 = document.querySelector('article h1, main h1, h1');
          const toc = document.querySelector('.toc');
          const tocLinks = toc ? [...toc.querySelectorAll('a[href^="#"]')].map(a => a.getAttribute('href')) : [];
          const imgs = [...document.images].filter(img => img.getAttribute('src') || img.getAttribute('data-src'));
          return {
            viewport: document.documentElement.clientWidth,
            pageWidth: document.documentElement.scrollWidth,
            title: document.title,
            hasArticle: !!article,
            hasH1: !!h1 && !!h1.textContent.trim(),
            articleTextLength: article?.innerText?.trim().length || 0,
            hasToc: !!toc,
            tocLinks,
            brokenToc: tocLinks.filter(href => !document.getElementById(decodeURIComponent(href.slice(1)))),
            hasSharebar: !!document.querySelector('.sharebar'),
            imageCount: imgs.length,
            imagesWithoutAlt: imgs.filter(img => !img.hasAttribute('alt')).length
          };
        });
        passed++;
        if (result.pageWidth > result.viewport + 2) {
          overflow++;
          report.failures.push({ profile: profile.name, path, type: 'horizontal-overflow', viewport: result.viewport, page: result.pageWidth });
        }
        if (path.startsWith('/p/') && !result.hasH1) {
          missingH1++;
          report.failures.push({ profile: profile.name, path, type: 'missing-post-heading' });
        }
        if (path.startsWith('/p/')) {
          report.reader.generatedPosts++;
          if (result.hasArticle) report.reader.articlePages++;
          if (result.hasToc) {
            report.reader.tocPages++;
            tocPages++;
            report.reader.tocAnchorsChecked += result.tocLinks.length;
            for (const href of result.brokenToc) report.failures.push({ profile: profile.name, path, type: 'broken-toc-anchor', href });
          }
          if (result.hasSharebar) report.reader.sharebarPages++;
          report.reader.imagesWithoutAlt += result.imagesWithoutAlt;
          report.reader.imagesWithAlt += result.imageCount - result.imagesWithoutAlt;
        }
      } catch (error) {
        report.failures.push({ profile: profile.name, path, type: 'navigation-error', error: String(error).slice(0, 220) });
      } finally {
        await page.close();
      }
    }
    report.profiles[profile.name] = { checked: passed, horizontalOverflow: overflow, postsMissingH1: missingH1, tocPages };
    await context.close();
    console.log('PASS ' + profile.name + ': loaded ' + passed + '/' + uniquePaths.length + ' sitemap URLs; horizontal overflow=' + overflow + '; missing post H1=' + missingH1 + '.');
  }

  await mkdir('artifacts', { recursive: true });
  await writeFile('artifacts/reader-experience-audit.json', JSON.stringify(report, null, 2), 'utf8');
  console.log('Reader experience summary: ' + JSON.stringify(report.reader));
  console.log('Failures recorded: ' + report.failures.length);
  console.log('Full report: artifacts/reader-experience-audit.json');
  if (report.failures.some(item => item.type === 'http' || item.type === 'horizontal-overflow' || item.type === 'missing-post-heading' || item.type === 'broken-toc-anchor')) {
    throw new Error('Reader experience audit found blocking URL/layout/TOC issues; see artifacts/reader-experience-audit.json.');
  }
} finally {
  if (browser) await browser.close();
  server.kill('SIGTERM');
}
