// End-to-end pass over the real app: every stream, verdicts, audit counters, CSV, reset, persistence.
const puppeteer = require('puppeteer-core');
const fs = require('fs');
const path = require('path');
const APP = 'http://127.0.0.1:8796/app/index.html';
const SAMPLES = '/downloads/cleanstream/app/samples';
const DL = '/tmp/dl-cleanstream';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
const check = (name, ok, detail) => { results.push({ name, ok, detail }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`); };

(async () => {
  fs.rmSync(DL, { recursive: true, force: true });
  fs.mkdirSync(DL, { recursive: true });
  const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new',
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu'] });
  const page = await browser.newPage();
  await page.setViewport({ width: 430, height: 900, deviceScaleFactor: 2 });
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/404|cpuid|Unknown CPU vendor/.test(m.text())) errors.push('console: ' + m.text()); });

  const cdp = await page.createCDPSession();
  await cdp.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: DL });

  await page.goto(APP, { waitUntil: 'domcontentloaded' });
  await page.evaluate(() => localStorage.clear());
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForFunction('window.__app && window.__app.ready === true', { timeout: 90000 });
  check('app boots and model loads', true);

  const readState = () => page.evaluate(() => ({
    badge: document.getElementById('badge').textContent,
    material: document.getElementById('material').textContent,
    explain: document.getElementById('explain').textContent,
    scanned: document.getElementById('statScanned').textContent,
    accepted: document.getElementById('statAccepted').textContent,
    contam: document.getElementById('statContam').textContent,
    rate: document.getElementById('statRate').textContent,
    stream: window.__app.state.stream,
    logLen: window.__app.state.log.length,
    stored: (localStorage.getItem('cleanstream.log.v1') || '').length,
  }));

  const scan = async (file) => {
    const input = await page.$('#file');
    await input.uploadFile(path.join(SAMPLES, file));
    await page.waitForFunction("!document.getElementById('verdict').hidden && !document.getElementById('busy').offsetParent", { timeout: 60000 });
    await sleep(250);
    return readState();
  };

  // 1. recycling stream, plastic -> accepted
  let s = await scan('plastic_Plastic_649.jpg');
  check('recycling: plastic is accepted', s.badge === 'Accepted' && s.material === 'Plastic', `${s.badge} / ${s.material}`);
  check('audit counts the scan', s.scanned === '1' && s.accepted === '1' && s.contam === '0', `${s.scanned}/${s.accepted}/${s.contam}`);
  check('log written to localStorage', s.stored > 10, `${s.stored} bytes`);

  // 2. organic stream, glass -> contaminant
  await page.click('.chip[data-stream="organic"]');
  s = await scan('glass_Glass_199.jpg');
  check('organic: glass is a contaminant', s.badge === 'Contaminant' && s.material === 'Glass', `${s.badge} / ${s.material}`);
  check('stream switch took effect', s.stream === 'organic', s.stream);
  check('contamination rate shown', s.rate === '50%', s.rate);

  // 3. residual stream, food organics -> contaminant
  await page.click('.chip[data-stream="residual"]');
  s = await scan('food_organics_Food Organics_215.jpg');
  check('residual: food scraps are a contaminant', s.badge === 'Contaminant' && s.material === 'Food Organics', `${s.badge} / ${s.material}`);
  check('three scans recorded', s.scanned === '3' && s.contam === '2', `${s.scanned} scanned, ${s.contam} contaminants`);

  // 4. low confidence -> check by hand
  await page.click('.chip[data-stream="recycle"]');
  s = await scan('cardboard_Cardboard_110.jpg');
  check('low confidence goes to a human', s.badge === 'Check by hand', `${s.badge} at ${s.material}`);
  check('uncertain items stay out of the rate', s.rate === '67%', s.rate);

  // 5. CSV export
  await page.click('#exportBtn');
  await sleep(1500);
  const files = fs.readdirSync(DL).filter((f) => f.endsWith('.csv'));
  const csv = files.length ? fs.readFileSync(path.join(DL, files[0]), 'utf8') : '';
  const rows = csv.trim().split('\n');
  check('CSV export downloads', files.length === 1, files[0] || 'no file');
  check('CSV has a header and one row per scan', rows[0] === 'time,material,bin,stream,confidence,verdict' && rows.length === 5, `${rows.length - 1} rows`);

  // 6. persistence across reload
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForFunction('window.__app && window.__app.ready === true', { timeout: 90000 });
  s = await readState();
  check('audit survives a reload', s.scanned === '4' && s.logLen === 4, `${s.scanned} scanned after reload`);

  // 7. reset
  await page.click('#resetBtn');
  await sleep(400);
  s = await readState();
  check('reset clears the audit', s.scanned === '0' && s.accepted === '0' && s.contam === '0' && s.rate === '–', `${s.scanned}/${s.accepted}/${s.contam}/${s.rate}`);
  check('reset clears storage', s.stored === '[]' || s.stored === '0' || s.logLen === 0, `${s.stored} bytes`);

  // 8. selftest
  const st = await page.evaluate(() => window.__app.selftest());
  const matched = st.results.filter((r) => r.match).length;
  check('selftest still matches Python', matched === 17 && st.results.length === 18, `${matched}/${st.results.length}`);

  check('no page or console errors', errors.length === 0, errors.slice(0, 3).join(' | '));

  await browser.close();
  const failed = results.filter((r) => !r.ok).length;
  console.log(`\n${results.length - failed}/${results.length} checks passed`);
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error('FAIL', e.message); process.exit(2); });
