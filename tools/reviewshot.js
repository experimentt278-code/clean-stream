// Design review captures: full-page at phone and desktop widths, plus the
// scanning state, written to /downloads/cleanstream/review/.
const puppeteer = require('puppeteer-core');
const path = require('path');
const fs = require('fs');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const APP = 'http://127.0.0.1:8797/app/index.html';
const OUT = '/downloads/cleanstream/review';
fs.mkdirSync(OUT, { recursive: true });

async function open(browser, w, h, scale) {
  const page = await browser.newPage();
  await page.setViewport({ width: w, height: h, deviceScaleFactor: scale });
  await page.goto(APP, { waitUntil: 'domcontentloaded' });
  await page.evaluate(() => localStorage.clear());
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForFunction('window.__app && window.__app.ready === true', { timeout: 90000 });
  return page;
}

async function scan(page, file) {
  const input = await page.$('#file');
  await input.uploadFile(path.join('/downloads/cleanstream/app/samples', file));
  await page.waitForFunction("!document.getElementById('verdict').hidden && !document.getElementById('busy').offsetParent", { timeout: 60000 });
  await sleep(900);
}

(async () => {
  const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new',
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu'] });

  // phone
  let page = await open(browser, 430, 932, 2);
  await page.screenshot({ path: path.join(OUT, 'p1-empty.png'), fullPage: true });
  await scan(page, 'plastic_Plastic_649.jpg');
  await page.screenshot({ path: path.join(OUT, 'p2-verdict.png'), fullPage: true });
  await page.click('.chip[data-stream="organic"]');
  await scan(page, 'glass_Glass_199.jpg');
  await page.screenshot({ path: path.join(OUT, 'p3-contaminant.png'), fullPage: true });
  for (const f of ['food_organics_Food Organics_215.jpg', 'paper_Paper_386.jpg', 'metal_Metal_754.jpg', 'plastic_Plastic_96.jpg']) {
    await scan(page, f);
  }
  await page.screenshot({ path: path.join(OUT, 'p4-audit.png'), fullPage: true });

  // the scanning state, caught mid-run
  await page.click('#sampleBtn');
  await sleep(260);
  await page.screenshot({ path: path.join(OUT, 'p5-scanning.png') });
  await page.waitForFunction("!document.getElementById('verdict').hidden && !document.getElementById('busy').offsetParent", { timeout: 60000 });
  await page.close();

  // desktop
  page = await open(browser, 1280, 900, 1);
  await scan(page, 'plastic_Plastic_649.jpg');
  await page.screenshot({ path: path.join(OUT, 'd1-verdict.png'), fullPage: true });
  await page.close();

  await browser.close();
  console.log('review shots written to ' + OUT);
})().catch((e) => { console.error('FAIL', e.message); process.exit(1); });
