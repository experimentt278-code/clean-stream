// Records a silent demo video of the running app: screenshots on a timeline -> ffmpeg concat.
// The app is untouched; the caption bar and cards are injected by this harness only.
const puppeteer = require('puppeteer-core');
const fs = require('fs');
const path = require('path');
const APP = '/downloads/cleanstream/app';
const PART = process.argv[2] || 'A';
const OUT = '/downloads/cleanstream/video/frames' + PART;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  fs.rmSync(OUT, { recursive: true, force: true });
  fs.mkdirSync(OUT, { recursive: true });

  const browser = await puppeteer.launch({
    executablePath: '/usr/bin/google-chrome',
    headless: 'new',
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu'],
  });
  const page = await browser.newPage();
  await page.setViewport({ width: 430, height: 900, deviceScaleFactor: 2 });
  await page.goto('http://127.0.0.1:8783/', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction('window.__app && window.__app.ready === true', { timeout: 90000 });
  await page.evaluate(() => { localStorage.clear(); window.__app.state.log = []; });
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForFunction('window.__app && window.__app.ready === true', { timeout: 90000 });

  const caption = (text) => page.evaluate((t) => {
    let bar = document.getElementById('__cap');
    if (!bar) {
      bar = document.createElement('div');
      bar.id = '__cap';
      bar.style.cssText = 'position:fixed;left:0;right:0;bottom:0;z-index:99999;background:rgba(18,24,28,.92);color:#fff;font:600 17px/1.35 -apple-system,system-ui,sans-serif;padding:16px 18px 18px;box-sizing:border-box;letter-spacing:-.01em';
      document.body.appendChild(bar);
    }
    bar.textContent = t;
  }, text);

  const card = (title, body, sub) => page.evaluate((t, b, s) => {
    let c = document.getElementById('__card');
    if (!c) {
      c = document.createElement('div');
      c.id = '__card';
      c.style.cssText = 'position:fixed;inset:0;z-index:99998;background:#f6f8f7;display:flex;flex-direction:column;justify-content:center;padding:44px 30px;box-sizing:border-box;font-family:-apple-system,system-ui,sans-serif;color:#12181c';
      document.body.appendChild(c);
    }
    c.innerHTML = '<div style="font:700 13px/1 -apple-system,system-ui,sans-serif;letter-spacing:.12em;color:#1f8a5f;margin-bottom:18px">CLEAN STREAM</div>'
      + '<div style="font:650 30px/1.2 -apple-system,system-ui,sans-serif;letter-spacing:-.02em;margin-bottom:14px">' + t + '</div>'
      + '<div style="font:400 17px/1.5 -apple-system,system-ui,sans-serif;color:#5c6b73;white-space:pre-line">' + b + '</div>'
      + (s ? '<div style="font:600 13px/1.4 -apple-system,system-ui,sans-serif;color:#5c6b73;margin-top:26px">' + s + '</div>' : '');
  }, title, body, sub);
  const dropCard = () => page.evaluate(() => { const c = document.getElementById('__card'); if (c) c.remove(); });

  // capture loop
  const t0 = Date.now();
  const frames = [];
  let capturing = true;
  const loop = (async () => {
    while (capturing) {
      const t = Date.now() - t0;
      const file = path.join(OUT, `f${String(frames.length).padStart(4, '0')}.png`);
      await page.screenshot({ path: file });
      frames.push({ t, file: path.basename(file) });
      await sleep(120);
    }
  })();

  if (PART === 'A') {
  // ---- part A: problem, app, scans, audit ----
  await card('Recycling fails before the sorting line.',
    'A stream with too much of the wrong material in it cannot be sold or processed, so a whole bale goes to landfill.\n\nThe people who could fix it have no instrument.', 'Clean Stream  ·  Arbiter Hacks V1  ·  Theme track: Rethinking Waste');
  await sleep(9500);

  await card('Pick the stream. Scan the item.',
    'It names the material, says whether that item belongs in the stream you are auditing, and how confident it is.\n\nNo account. No upload. The photo never leaves the phone.');
  await sleep(8500);
  await dropCard();
  await caption('Auditing the recycling stream.');
  await sleep(2500);

  async function scan(file) {
    const input = await page.$('#file');
    await input.uploadFile(path.join(APP, 'samples', file));
    await page.waitForFunction("document.getElementById('badge').textContent !== '\u2014' && !document.getElementById('busy').offsetParent", { timeout: 60000 });
  }

  await caption('Plastic, scanned against the recycling stream: accepted.');
  await scan('plastic_Plastic_649.jpg');
  await sleep(7000);

  await page.click('.chip[data-stream="organic"]');
  await caption('Same app, now auditing the organic stream. This is glass.');
  await sleep(1500);
  await scan('glass_Glass_199.jpg');
  await sleep(7000);

  await caption('When it is not sure, it says so instead of guessing.');
  await scan('cardboard_Cardboard_110.jpg');
  await sleep(6500);

  await caption('Every scan becomes a number a building can track.');
  await page.evaluate(() => window.scrollTo({ top: document.body.scrollHeight, behavior: 'smooth' }));
  await sleep(1500);
  for (const f of ['food_organics_Food Organics_215.jpg', 'paper_Paper_386.jpg', 'metal_Metal_754.jpg', 'plastic_Plastic_96.jpg']) {
    await scan(f);
    await sleep(2200);
  }
  await page.evaluate(() => window.scrollTo({ top: document.body.scrollHeight }));
  await caption('Contaminants per hundred items, and which material is causing it. Export CSV for the week.');
  await sleep(12000);
  }

  if (PART === 'B') {
  // ---- part B: how it works, numbers, limits, next ----
  await card('How it works, in three steps.',
    '1.  The photo is resized and cropped to 224 x 224, normalised, in the browser.\n\n2.  A frozen MobileNetV2 turns it into a 1280-dimension fingerprint. No server, no upload.');
  await sleep(7000);

  await card('How it works, in three steps.',
    '3.  A small head trained here maps that fingerprint to 9 materials, then to a bin decision: recyclable, organic or residual.\n\nThe whole model is 15 MB of static files.');
  await sleep(7000);

  await card('84% material accuracy. 95% correct bin decision.',
    'Trained on 4,752 real waste photos from the RealWaste dataset, measured on 717 held-out photos.\n\nAnything under 60% confidence goes to a human instead of being guessed.',
    'onnxruntime-web  ·  ONNX  ·  no backend  ·  ~80 ms per scan');
  await sleep(9000);

  await card('The browser port is checked, not assumed.',
    'The same 18 photos run through the browser pipeline and through the Python training code. 17 predictions match exactly.\n\nThe one difference is a low-confidence photo that both versions send to a human anyway.');
  await sleep(9000);

  await card('What it does not do, yet.',
    'It does not separate PET from HDPE. It does not see food residue on a container, which is the most common real contaminant.\n\nOne object per photo is easier than a cluttered bag, and that is the next thing to test.');
  await sleep(8500);

  await card('What is next.',
    'Polymer-level classes and a residue check. Several bins per site with one dashboard. Fine-tuning on photos from the site itself, a few hundred labelled items.\n\nAnd a weekly report a building can hand to its waste contractor.');
  await sleep(8500);

  await card('The metric we hold ourselves to.',
    'Contaminants per 100 scanned items, in the same bin, over two weeks of real use.\n\nIf the rate does not fall, the tool has not worked, and that is what we would report.');
  await sleep(21000);
  }

  capturing = false;
  await loop;
  await browser.close();

  const lines = [];
  for (let i = 0; i < frames.length; i++) {
    const dur = ((i + 1 < frames.length ? frames[i + 1].t : frames[i].t + 300) - frames[i].t) / 1000;
    lines.push(`file '${frames[i].file}'`, `duration ${Math.max(dur, 0.05).toFixed(3)}`);
  }
  lines.push(`file '${frames[frames.length - 1].file}'`);
  fs.writeFileSync('/downloads/cleanstream/video/concat' + PART + '.txt', lines.join('\n'));
  console.log('part', PART, 'frames', frames.length, 'seconds', ((frames[frames.length - 1].t) / 1000).toFixed(1));
})().catch((e) => { console.error('FAIL', e.message); process.exit(1); });
