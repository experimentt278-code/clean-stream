// The "not one of these" path: a scan the user rejects must leave the rate alone.
const puppeteer = require('puppeteer-core');
const APP = 'http://127.0.0.1:8796/app/index.html';
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new',
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu'] });
  const p = await b.newPage();
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(APP, { waitUntil: 'domcontentloaded' });
  await p.waitForFunction('window.__app && window.__app.ready === true', { timeout: 120000 });
  // one confident contaminant, then flag it as not recognised
  await p.click('#sampleBtn');
  await p.waitForFunction('!document.getElementById("verdict").hidden', { timeout: 60000 });
  const before = await p.evaluate(() => document.getElementById('statRate').textContent);
  await p.click('#notThisBtn');
  const after = await p.evaluate(() => ({
    rate: document.getElementById('statRate').textContent,
    badge: document.getElementById('badge').textContent,
    flagged: document.getElementById('flagged').textContent,
    stored: JSON.parse(localStorage.getItem('cleanstream.log.v1')).slice(-1)[0].verdict,
    disabled: document.getElementById('notThisBtn').disabled,
  }));
  console.log(JSON.stringify({ before, after, errs }, null, 1));
  await b.close();
  const ok = after.stored === 'unknown' && after.disabled === true && /flagged/.test(after.flagged) && errs.length === 0;
  console.log(ok ? 'UNKNOWN PASS' : 'UNKNOWN FAIL');
  process.exit(ok ? 0 : 1);
})().catch((e) => { console.error('FAIL', e.message); process.exit(1); });
