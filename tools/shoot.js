const puppeteer = require('puppeteer-core');
const path = require('path');
const APP = '/downloads/cleanstream/app';
const SHOTS = '/downloads/cleanstream/shots';

(async () => {
  const browser = await puppeteer.launch({
    executablePath: '/usr/bin/google-chrome',
    headless: 'new',
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu', '--force-device-scale-factor=2'],
  });
  const page = await browser.newPage();
  await page.setViewport({ width: 430, height: 900, deviceScaleFactor: 2 });
  page.on('console', (m) => console.log('[console]', m.type(), m.text().slice(0, 300)));
  page.on('pageerror', (e) => console.log('[pageerror]', e.message));
  page.on('requestfailed', (r) => console.log('[reqfail]', r.url(), r.failure()?.errorText));

  await page.goto('http://127.0.0.1:8774/', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction('window.__app && window.__app.ready === true', { timeout: 120000 });
  console.log('app ready');

  // selftest skipped in this run
  // noop
  // noop2

  // fresh session for the visual pass
  await page.evaluate(() => { localStorage.clear(); window.__app.state.log = []; });
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForFunction('window.__app && window.__app.ready === true', { timeout: 120000 });

  await page.screenshot({ path: path.join(SHOTS, '01-start.png'), fullPage: true });

  async function scan(file) {
    const input = await page.$('#file');
    await input.uploadFile(path.join(APP, 'samples', file));
    await page.waitForFunction("document.getElementById('badge').textContent !== '—' && !document.getElementById('busy').offsetParent", { timeout: 60000 });
    await new Promise(r => setTimeout(r, 400));
  }
  await scan('plastic_Plastic_649.jpg');
  await page.screenshot({ path: path.join(SHOTS, '02-verdict-accepted.png'), fullPage: true });

  // switch to organic stream, rescan a recyclable -> contaminant
  await page.click('.chip[data-stream="organic"]');
  await scan('glass_Glass_199.jpg');
  await page.screenshot({ path: path.join(SHOTS, '03-verdict-contaminant.png'), fullPage: true });

  // build a small audit: several items, mixed
  for (const f of ['food_organics_Food Organics_215.jpg', 'paper_Paper_386.jpg', 'metal_Metal_754.jpg', 'cardboard_Cardboard_110.jpg', 'plastic_Plastic_96.jpg']) {
    await scan(f);
  }
  await page.screenshot({ path: path.join(SHOTS, '04-audit.png'), fullPage: true });

  const summary = await page.evaluate(() => ({
    scanned: document.getElementById('statScanned').textContent,
    accepted: document.getElementById('statAccepted').textContent,
    contam: document.getElementById('statContam').textContent,
    rate: document.getElementById('statRate').textContent,
    log: window.__app.state.log,
  }));
  console.log('SUMMARY', JSON.stringify(summary));
  await browser.close();
})().catch(e => { console.error('FAIL', e); process.exit(1); });
