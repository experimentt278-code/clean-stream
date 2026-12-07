// Proves the offline claim: load once, go offline, reload, and run a scan.
const puppeteer = require('puppeteer-core');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const APP = 'http://127.0.0.1:8797/app/index.html';
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new',
    args: ['--no-sandbox','--disable-dev-shm-usage','--disable-gpu'] });
  const p = await b.newPage();
  await p.setViewport({ width: 430, height: 932 });
  await p.goto(APP, { waitUntil: 'domcontentloaded' });
  await p.waitForFunction('window.__app && window.__app.ready === true', { timeout: 90000 });
  const controlled = await p.evaluate(async () => {
    const reg = await navigator.serviceWorker.ready;
    for (let i = 0; i < 60; i++) {
      if (navigator.serviceWorker.controller) return true;
      await new Promise((r) => setTimeout(r, 250));
    }
    return !!reg.active;
  });
  console.log('service worker active:', controlled);
  await sleep(1500);

  await p.setOfflineMode(true);
  console.log('network offline');
  await p.reload({ waitUntil: 'domcontentloaded' });
  const ready = await p.waitForFunction('window.__app && window.__app.ready === true', { timeout: 90000 })
    .then(() => true).catch(() => false);
  console.log('app booted offline:', ready);
  if (!ready) { await b.close(); process.exit(1); }

  const input = await p.$('#file');
  await input.uploadFile('/downloads/cleanstream/app/samples/plastic_Plastic_649.jpg');
  await p.waitForFunction("!document.getElementById('verdict').hidden && !document.getElementById('busy').offsetParent", { timeout: 60000 });
  const out = await p.evaluate(() => ({
    badge: document.getElementById('badge').textContent,
    material: document.getElementById('material').textContent,
    conf: document.getElementById('conf').textContent,
  }));
  console.log('scan while offline:', JSON.stringify(out));
  await p.screenshot({ path: '/downloads/cleanstream/review/offline-scan.png' });
  await b.close();
  const ok = out.badge === 'Accepted' && out.material === 'Plastic';
  console.log(ok ? 'OFFLINE PASS' : 'OFFLINE FAIL');
  process.exit(ok ? 0 : 1);
})().catch((e) => { console.error('FAIL', e.message); process.exit(1); });
