// Record the core loop of the app for the Devpost story: one contaminant, one
// accepted item, so a judge sees a scan happen instead of reading about it.
// Frames come from a screenshot loop with real timestamps (the screencast only
// emits on paint, which starved the holds), assembled by the concat demuxer.
// usage: node tools/record-scan.js
const puppeteer = require('puppeteer-core');
const fs = require('fs');
const path = require('path');

const OUT = '/downloads/cleanstream/work/scanframes';
const S = '/downloads/cleanstream/app/samples/';
const A = S + 'textile_trash_Textile Trash_185.jpg';   // contaminant in recycling
const B = S + 'plastic_Plastic_96.jpg';                // accepted in recycling
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  fs.rmSync(OUT, { recursive: true, force: true });
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await puppeteer.launch({
    executablePath: '/usr/bin/google-chrome', headless: 'new',
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu', '--hide-scrollbars'],
  });
  const page = await browser.newPage();
  await page.setViewport({ width: 500, height: 800, deviceScaleFactor: 2 });
  await page.goto('http://127.0.0.1:8801/app/index.html', { waitUntil: 'networkidle2' });

  const geo = await page.evaluate(() => ({
    iw: innerWidth, sw: document.documentElement.scrollWidth,
    chips: document.querySelector('.chips').getBoundingClientRect().right,
  }));
  console.log('geometry', JSON.stringify(geo));

  const input = await page.$('#file');
  const scan = (f) => input.uploadFile(f);
  const st = () => page.evaluate(() => ({
    hidden: document.getElementById('verdict').hidden,
    badge: document.getElementById('badge').textContent,
    material: document.getElementById('material').textContent,
    rate: document.getElementById('statRate').textContent,
    scanned: document.getElementById('statScanned').textContent,
  }));
  const waitVerdict = async (want) => {
    for (let i = 0; i < 250; i++) { const s = await st(); if (!s.hidden && s.scanned === want) return s; await sleep(60); }
    throw new Error('verdict timeout at ' + want);
  };

  // Warm-up (not recorded): this is where the 15 MB model loads.
  await scan(A); const w1 = await waitVerdict('1');
  await sleep(200); await scan(B); const w2 = await waitVerdict('2');
  console.log('warmup', JSON.stringify(w1), JSON.stringify(w2));
  await page.click('#resetBtn'); await sleep(400);
  await page.evaluate(() => {
    const c = document.querySelector('main .card');
    window.scrollTo(0, c.getBoundingClientRect().top + window.scrollY - 8);
  });
  await sleep(300);

  // A CSS-animation ticker keeps the compositor painting so the screencast
  // emits dense frames; a rAF ticker gets throttled in headless and starves it.
  await page.addStyleTag({ content: '@keyframes cstick{0%{opacity:.002}50%{opacity:.004}100%{opacity:.002}}#cstick{position:fixed;left:0;top:0;width:2px;height:2px;background:#000;z-index:999;pointer-events:none;animation:cstick .4s linear infinite}' });
  await page.evaluate(() => { const d = document.createElement('div'); d.id = 'cstick'; document.body.appendChild(d); });

  const cdp = await page.createCDPSession();
  const frames = [];
  cdp.on('Page.screencastFrame', async (f) => {
    const file = path.join(OUT, `s${String(frames.length).padStart(4, '0')}.jpg`);
    fs.writeFileSync(file, Buffer.from(f.data, 'base64'));
    frames.push({ t: f.metadata.timestamp, file: path.basename(file) });
    try { await cdp.send('Page.screencastFrameAck', { sessionId: f.sessionId }); } catch {}
  });
  await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 92, everyNthFrame: 1 });

  const t0 = Date.now();
  await sleep(700);
  await scan(A);
  const r1 = await waitVerdict('1');
  console.log('recorded 1', JSON.stringify(r1), 'at', Date.now() - t0, 'ms');
  await sleep(2700);
  await scan(B);
  const r2 = await waitVerdict('2');
  console.log('recorded 2', JSON.stringify(r2), 'at', Date.now() - t0, 'ms');
  await sleep(2200);
  await cdp.send('Page.stopScreencast');
  await sleep(200);
  await browser.close();

  if (frames.length < 25) throw new Error('only ' + frames.length + ' frames');
  const secs = frames[frames.length - 1].t - frames[0].t;
  const lines = [];
  for (let i = 0; i < frames.length; i++) {
    const dur = (i + 1 < frames.length ? frames[i + 1].t - frames[i].t : 0.4);
    lines.push(`file '${frames[i].file}'`, `duration ${Math.max(dur, 0.033).toFixed(3)}`);
  }
  lines.push(`file '${frames[frames.length - 1].file}'`);
  fs.writeFileSync('/downloads/cleanstream/work/scan_concat.txt', lines.join('\n'));
  console.log('frames', frames.length, 'seconds', secs.toFixed(2), 'fps', (frames.length / secs).toFixed(1));
})().catch((e) => { console.error('FAIL', e.message); process.exit(1); });
