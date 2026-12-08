// Phone-sized judge path: a judge tapping the link on a phone must get a usable
// page, not a desktop layout squeezed. Loads the app at 390x844 with touch, scans
// a sample, and checks for horizontal overflow plus the things a phone user needs
// (stream chips reachable, verdict legible, no clipped controls).
// usage: node tools/mobile.js   (needs a server on 8799 serving the repo)
const puppeteer = require('puppeteer-core');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  const browser = await puppeteer.launch({
    executablePath: '/usr/bin/google-chrome', headless: 'new',
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu'],
  });
  const page = await browser.newPage();
  await page.emulate({
    viewport: { width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
    userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1',
  });
  const errors = [];
  const bad = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/onnxruntime/.test(m.text())) errors.push(m.text()); });
  page.on('response', (r) => { if (r.status() >= 400) bad.push(r.status() + ' ' + r.url()); });

  await page.goto('http://127.0.0.1:8799/app/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction('window.__app && window.__app.state && window.__app.state.session', { timeout: 90000 });

  const iconWidth = await page.evaluate(() => new Promise((res) => {
    const l = document.querySelector('link[rel=icon]');
    if (!l) return res(0);
    const i = new Image();
    i.onload = () => res(i.naturalWidth);
    i.onerror = () => res(-1);
    i.src = l.href;
  }));

  const layout = await page.evaluate(() => {
    const over = document.documentElement.scrollWidth - window.innerWidth;
    const wide = [...document.querySelectorAll('body *')]
      .filter((e) => e.getBoundingClientRect().right > window.innerWidth + 1)
      .map((e) => (e.id || e.className || e.tagName).toString().slice(0, 30));
    const tap = (sel) => {
      const r = document.querySelector(sel).getBoundingClientRect();
      return Math.round(Math.min(r.width, r.height));
    };
    return {
      overflowPx: over,
      wideElements: [...new Set(wide)].slice(0, 8),
      sampleBtnTapPx: tap('#sampleBtn'),
      scanBtnTapPx: tap('.actions label.btn'),
      chipTapPx: tap('.chip'),
      fontSize: getComputedStyle(document.body).fontSize,
    };
  });

  await page.click('#sampleBtn');
  await page.waitForFunction("document.getElementById('badge').textContent !== '\u2014'", { timeout: 60000 });
  await sleep(600);

  const result = await page.evaluate(() => {
    const v = document.getElementById('verdict').getBoundingClientRect();
    const over = document.documentElement.scrollWidth - window.innerWidth;
    return {
      badge: document.getElementById('badge').textContent,
      material: document.getElementById('material').textContent,
      conf: document.getElementById('conf').textContent,
      verdictInView: v.width > 0 && v.height > 0,
      overflowPx: over,
      pageHeight: Math.round(document.documentElement.scrollHeight),
    };
  });

  await page.screenshot({ path: '/downloads/cleanstream/review/mobile-390x844.png', fullPage: true });
  await page.screenshot({ path: '/downloads/cleanstream/review/mobile-390x844-fold.png' });
  console.log('favicon width:', iconWidth);
  console.log('layout:', JSON.stringify(layout));
  console.log('after scan:', JSON.stringify(result));
  console.log('errors:', JSON.stringify(errors.slice(0, 3)));
  console.log('http errors:', JSON.stringify([...new Set(bad)].slice(0, 5)));
  const ok = layout.overflowPx <= 0 && result.overflowPx <= 0 && result.verdictInView
    && layout.sampleBtnTapPx >= 40 && layout.scanBtnTapPx >= 40 && layout.chipTapPx >= 32
    && result.badge !== '\u2014' && errors.length === 0 && iconWidth > 0;
  console.log(ok ? 'MOBILE PASS' : 'MOBILE FAIL');
  await browser.close();
  process.exit(ok ? 0 : 1);
})().catch((e) => { console.error('FAIL', e.message); process.exit(1); });
