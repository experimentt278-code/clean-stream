// Verify the model-load failure path. The ONNX file is moved out of the way so
// the first load really 404s, then put back so the retry can recover.
// usage: node tools/modelfail.js   (needs a server on 8798 serving the repo)
const puppeteer = require('puppeteer-core');
const fs = require('fs');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const MODEL = '/downloads/cleanstream/app/model/features.onnx';
const HIDDEN = '/tmp/features.onnx.hidden';

(async () => {
  fs.renameSync(MODEL, HIDDEN);
  const browser = await puppeteer.launch({
    executablePath: '/usr/bin/google-chrome', headless: 'new',
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu'],
  });
  try {
    const page = await browser.newPage();
    await page.setViewport({ width: 900, height: 1200 });
    await page.goto('http://127.0.0.1:8798/app/index.html', { waitUntil: 'domcontentloaded' });
    await sleep(8000);

    const failed = await page.evaluate(() => ({
      warnVisible: !document.getElementById('modelWarn').hidden,
      retryVisible: !document.getElementById('retryModel').hidden,
      appReady: !!(window.__app && window.__app.ready),
      session: !!(window.__app && window.__app.state && window.__app.state.session),
    }));
    console.log('after failed load:', JSON.stringify(failed));

    await page.click('#sampleBtn');
    await sleep(3000);
    const afterClick = await page.evaluate(() => ({
      warnVisible: !document.getElementById('modelWarn').hidden,
      busy: !document.getElementById('busy').hidden,
      badge: document.getElementById('badge').textContent,
    }));
    console.log('after sample click while broken:', JSON.stringify(afterClick));

    fs.renameSync(HIDDEN, MODEL);
    await page.click('#retryModel');
    await sleep(15000);
    const recovered = await page.evaluate(() => ({
      warnVisible: !document.getElementById('modelWarn').hidden,
      session: !!(window.__app && window.__app.state && window.__app.state.session),
    }));
    console.log('after retry:', JSON.stringify(recovered));

    await page.click('#sampleBtn');
    await sleep(6000);
    const scan = await page.evaluate(() => ({
      badge: document.getElementById('badge').textContent,
      verdictShown: !document.getElementById('verdict').hidden,
    }));
    console.log('scan after retry:', JSON.stringify(scan));

    const ok = failed.warnVisible && failed.retryVisible && failed.appReady && !failed.session
      && afterClick.warnVisible && !afterClick.busy && afterClick.badge === '—'
      && recovered.session && !recovered.warnVisible
      && scan.verdictShown && scan.badge !== '—';
    console.log(ok ? 'MODEL FAIL PATH PASS' : 'MODEL FAIL PATH FAIL');
    await browser.close();
    process.exit(ok ? 0 : 1);
  } finally {
    if (fs.existsSync(HIDDEN)) fs.renameSync(HIDDEN, MODEL);
    await browser.close().catch(() => {});
  }
})().catch((e) => {
  if (fs.existsSync(HIDDEN)) fs.renameSync(HIDDEN, MODEL);
  console.error('FAIL', e.message);
  process.exit(1);
});
