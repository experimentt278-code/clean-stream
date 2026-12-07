// Out-of-distribution check: run non-waste photos through the shipped model and
// report what it says and how confident it is. Anything above the 0.6 gate is a
// false accept, because none of these objects belongs to the nine trained classes.
const puppeteer = require('puppeteer-core');
const fs = require('fs');

const APP = 'http://127.0.0.1:8796/app/index.html';
const DIR = '/downloads/cleanstream/_ood';

(async () => {
  const files = fs.readdirSync(DIR).filter((f) => /\.(jpg|jpeg|png)$/i.test(f)).sort();
  const browser = await puppeteer.launch({
    executablePath: '/usr/bin/google-chrome', headless: 'new',
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu'],
  });
  const page = await browser.newPage();
  await page.goto(APP, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction('window.__app && window.__app.ready === true', { timeout: 120000 });

  const rows = [];
  for (const f of files) {
    const r = await page.evaluate(async (name) => {
      const blob = await fetch('/_ood/' + name).then((r) => r.blob());
      const bm = await createImageBitmap(blob);
      const res = await window.__app.classify(bm);
      return { material: res.material, conf: Number(res.conf.toFixed(3)) };
    }, f);
    rows.push({ file: f, ...r });
  }
  await browser.close();

  const accepted = rows.filter((r) => r.conf >= 0.6);
  console.log(JSON.stringify({
    n: rows.length,
    above_gate: accepted.length,
    false_accept_rate: Number((accepted.length / rows.length).toFixed(3)),
    rows,
  }, null, 1));
})().catch((e) => { console.error('FAIL', e.message); process.exit(1); });
