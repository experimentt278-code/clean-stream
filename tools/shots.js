// Captures clean viewport screenshots for the Devpost gallery and thumbnail.
const puppeteer = require('puppeteer-core');
const path = require('path');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const APP = 'http://127.0.0.1:8797/app/index.html';
const OUT = '/downloads/cleanstream/assets';
(async () => {
  const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new',
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu'] });
  const page = await browser.newPage();
  await page.setViewport({ width: 430, height: 900, deviceScaleFactor: 2 });
  await page.goto(APP, { waitUntil: 'domcontentloaded' });
  await page.evaluate(() => localStorage.clear());
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForFunction('window.__app && window.__app.ready === true', { timeout: 90000 });
  const scan = async (file) => {
    const input = await page.$('#file');
    await input.uploadFile(path.join('/downloads/cleanstream/app/samples', file));
    await page.waitForFunction("!document.getElementById('verdict').hidden && !document.getElementById('busy').offsetParent", { timeout: 60000 });
    await sleep(400);
  };
  await scan('plastic_Plastic_649.jpg');
  await page.screenshot({ path: path.join(OUT, 'gallery-1-verdict.png') });

  await page.click('.chip[data-stream="organic"]');
  await scan('glass_Glass_199.jpg');
  await page.screenshot({ path: path.join(OUT, 'gallery-2-contaminant.png') });

  for (const f of ['food_organics_Food Organics_215.jpg', 'paper_Paper_386.jpg', 'metal_Metal_754.jpg', 'plastic_Plastic_96.jpg']) {
    await scan(f); await sleep(150);
  }
  await page.evaluate(() => window.scrollTo({ top: document.body.scrollHeight }));
  await sleep(600);
  await page.screenshot({ path: path.join(OUT, 'gallery-3-audit.png') });
  await browser.close();
  console.log('captured 3 gallery shots');
})().catch((e) => { console.error('FAIL', e.message); process.exit(1); });
