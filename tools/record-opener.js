// Opener recorder (b01): the problem beat, captured through the DevTools
// screencast so the staged reveals stay smooth. Screenshots every ~300 ms make a
// 0.8 s fade into three frames; the screencast captures at paint rate instead.
// usage: node tools/record-opener.js
const puppeteer = require('puppeteer-core');
const fs = require('fs');
const path = require('path');

const OUT = '/downloads/cleanstream/video/opener';
const beats = JSON.parse(fs.readFileSync('/downloads/cleanstream/video/beats.json', 'utf8'));
const beat = beats.find((b) => b.id === 'b01');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  fs.rmSync(OUT, { recursive: true, force: true });
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await puppeteer.launch({
    executablePath: '/usr/bin/google-chrome', headless: 'new',
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu', '--force-device-scale-factor=1'],
  });
  const page = await browser.newPage();
  await page.setViewport({ width: 1920, height: 1080, deviceScaleFactor: 1 });
  await page.goto('http://127.0.0.1:8795/tools/record-stage.html', { waitUntil: 'networkidle0' });

  // Paint the first state, then let the page drive its own reveals on wall clock.
  await page.evaluate((cap) => {
    document.getElementById('pcap').textContent = cap;
    document.getElementById('problem').classList.add('on');
    // The screencast only emits a frame when the page paints. Nothing moves
    // between reveals, so a 1 px ticker keeps the compositor producing frames
    // and the fades come out at capture rate instead of 5 fps.
    const dot = document.createElement('div');
    dot.style.cssText = 'position:fixed;left:0;top:0;width:1px;height:1px;z-index:99;pointer-events:none;opacity:.004;';
    document.body.appendChild(dot);
    let i = 0;
    (function tick() { dot.style.background = (i++ % 2) ? '#000' : '#fff'; requestAnimationFrame(tick); })();
  }, beat.text);
  await sleep(400);

  const cdp = await page.createCDPSession();
  const frames = [];
  cdp.on('Page.screencastFrame', async (f) => {
    const file = path.join(OUT, `s${String(frames.length).padStart(4, '0')}.jpg`);
    fs.writeFileSync(file, Buffer.from(f.data, 'base64'));
    frames.push({ t: f.metadata.timestamp, file: path.basename(file) });
    try { await cdp.send('Page.screencastFrameAck', { sessionId: f.sessionId }); } catch {}
  });
  await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 95, everyNthFrame: 1 });

  const start = Date.now();
  // reveals: chain at 2.2 s, caption at 5.5 s (inside the 14.57 s beat)
  await sleep(2200); await page.evaluate(() => document.getElementById('problem').classList.add('r2'));
  await sleep(3300); await page.evaluate(() => document.getElementById('problem').classList.add('r3'));
  await sleep(Math.max(0, beat.secs * 1000 - (Date.now() - start)) - 250);
  await cdp.send('Page.stopScreencast');
  await sleep(200);
  await browser.close();

  if (frames.length < 10) throw new Error(`screencast produced only ${frames.length} frames`);
  const t0 = frames[0].t;
  const lines = [];
  const tail = Math.max(0.4, beat.secs - (frames[frames.length - 1].t - t0));
  for (let i = 0; i < frames.length; i++) {
    const dur = ((i + 1 < frames.length ? frames[i + 1].t : frames[i].t + tail) - frames[i].t);
    lines.push(`file '${frames[i].file}'`, `duration ${Math.max(dur, 0.033).toFixed(3)}`);
  }
  lines.push(`file '${frames[frames.length - 1].file}'`);
  fs.writeFileSync('/downloads/cleanstream/video/opener_concat.txt', lines.join('\n'));
  console.log('frames', frames.length, 'seconds', (frames[frames.length - 1].t - t0).toFixed(2),
    'fps', (frames.length / (frames[frames.length - 1].t - t0)).toFixed(1));
})().catch((e) => { console.error('FAIL', e.message); process.exit(1); });
