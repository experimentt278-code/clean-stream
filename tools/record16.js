// 16:9 demo recorder: 1920x1080 stage, app in a phone frame, one beat per narration block.
// On-screen text is the narration, word for word. usage: node tools/record16.js <from> <to>
const puppeteer = require('puppeteer-core');
const fs = require('fs');
const path = require('path');
const beats = JSON.parse(fs.readFileSync('/downloads/cleanstream/video/beats.json', 'utf8'));
const from = process.argv[2] || beats[0].id;
const to = process.argv[3] || beats[beats.length - 1].id;
const OUT = `/downloads/cleanstream/video/frames16_${from}_${to}`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const KICKER = {
  b01: 'The problem', b02: 'What it is', b03: 'Scan 1', b04: 'Scan 1', b05: 'Scan 2',
  b06: 'Scan 3', b07: 'The audit', b08: 'How it works', b09: 'How it works',
  b10: 'Measured, not claimed', b11: 'Checked, not assumed', b12: 'What it does not do',
  b13: 'The metric',
};
const ACTIONS = {
  b01: { kind: 'problem' },
  b02: { kind: 'slide', foot: 'Runs entirely in the browser' },
  b03: { kind: 'app' },
  b04: { kind: 'app', scan: 'plastic_Plastic_649.jpg' },
  b05: { kind: 'app', stream: 'organic', scan: 'glass_Glass_199.jpg' },
  b06: { kind: 'app', scan: 'cardboard_Cardboard_110.jpg' },
  b07: { kind: 'app', scroll: true, scans: ['food_organics_Food Organics_215.jpg', 'paper_Paper_386.jpg', 'metal_Metal_754.jpg', 'plastic_Plastic_96.jpg'] },
  b08: { kind: 'slide', foot: 'onnxruntime-web  ·  ONNX  ·  no backend' },
  b09: { kind: 'slide', foot: '15 MB of static files' },
  b10: { kind: 'slide', foot: '~80 ms per scan on one CPU core' },
  b11: { kind: 'slide', foot: 'app/#selftest' },
  b12: { kind: 'slide', foot: 'Stated, not hidden' },
  b13: { kind: 'slide', foot: 'Clean Stream  ·  Theme track: Rethinking Waste' },
};

(async () => {
  fs.rmSync(OUT, { recursive: true, force: true });
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new',
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu'] });
  const page = await browser.newPage();
  await page.setViewport({ width: 1920, height: 1080, deviceScaleFactor: 1 });
  await page.goto('http://127.0.0.1:8795/tools/record-stage.html', { waitUntil: 'domcontentloaded' });

  const getApp = async () => {
    for (let i = 0; i < 80; i++) {
      const f = page.frames().find((fr) => fr.url().includes('/app/index.html'));
      if (f) { try { if (await f.evaluate(() => !!(window.__app && window.__app.ready))) return f; } catch {} }
      await sleep(500);
    }
    throw new Error('app frame never became ready');
  };
  let app = await getApp();
  await app.evaluate(() => { localStorage.clear(); window.__app.state.log = []; });
  await app.evaluate(() => location.reload());
  await sleep(4000);
  app = await getApp();

  const showSlide = (kicker, body, foot) => page.evaluate((k, b, f) => {
    document.getElementById('problem').classList.remove('on', 'r2', 'r3');
    document.getElementById('slide').classList.add('on');
    document.getElementById('skicker').textContent = k || '';
    document.getElementById('sbody').textContent = b || '';
    document.getElementById('sfoot').textContent = f || '';
  }, kicker, body, foot);
  const showApp = (kicker, body, foot) => page.evaluate((k, b, f) => {
    document.getElementById('problem').classList.remove('on', 'r2', 'r3');
    document.getElementById('slide').classList.remove('on');
    document.getElementById('kicker').textContent = k || '';
    document.getElementById('head').textContent = '';
    document.getElementById('body').textContent = b || '';
    document.getElementById('foot').textContent = f || '';
  }, kicker, body, foot);

  const showProblem = (caption) => page.evaluate((cap) => {
    const p = document.getElementById('problem');
    document.getElementById('slide').classList.remove('on');
    document.getElementById('pcap').textContent = cap || '';
    p.classList.remove('r2', 'r3');
    p.classList.add('on');
  }, caption);
  const reveal = (cls) => page.evaluate((c) => document.getElementById('problem').classList.add(c), cls);

  const t0 = Date.now();
  const frames = [];
  let capturing = true;
  const loop = (async () => {
    while (capturing) {
      const t = Date.now() - t0;
      const file = path.join(OUT, `f${String(frames.length).padStart(4, '0')}.png`);
      await page.screenshot({ path: file });
      frames.push({ t, file: path.basename(file) });
      await sleep(150);
    }
  })();

  const scan = async (file) => {
    const input = await app.$('#file');
    await input.uploadFile(path.join('/downloads/cleanstream/app/samples', file));
    await app.waitForFunction("document.getElementById('badge').textContent !== '\u2014' && !document.getElementById('busy').offsetParent", { timeout: 60000 });
  };

  const start = beats.findIndex((b) => b.id === from);
  const end = beats.findIndex((b) => b.id === to);
  for (const beat of beats.slice(start, end + 1)) {
    const act = ACTIONS[beat.id];
    const tBeat = Date.now();
    if (act.kind === 'problem') {
      // one idea at a time: the number, then the consequence chain, then the
      // narration caption. All inside the beat, not extra seconds.
      await showProblem(beat.text);
      await sleep(2200); await reveal('r2');
      await sleep(3300); await reveal('r3');
    } else if (act.kind === 'slide') await showSlide(KICKER[beat.id], beat.text, act.foot);
    else {
      await showApp(KICKER[beat.id], beat.text, act.foot || '');
      if (act.stream) {
        // click through the page's own handler: a transformed iframe makes
        // coordinate-based clicks miss, and a missed click silently records the
        // wrong stream
        await app.evaluate((s) => document.querySelector(`.chip[data-stream="${s}"]`).click(), act.stream);
        await sleep(300);
        const active = await app.evaluate(() => document.querySelector('.chip.is-active').dataset.stream);
        if (active !== act.stream) throw new Error('stream switch did not take: ' + active);
        console.log('stream switched to', active);
      }
      if (act.scan) await scan(act.scan);
      if (act.scans) {
        if (act.scroll) { await app.evaluate(() => window.scrollTo({ top: document.body.scrollHeight, behavior: 'smooth' })); await sleep(800); }
        for (const f of act.scans) { await scan(f); await sleep(200); }
        await app.evaluate(() => window.scrollTo({ top: document.body.scrollHeight }));
      }
    }
    const elapsed = (Date.now() - tBeat) / 1000;
    await sleep(Math.max(0, beat.secs - elapsed) * 1000);
    console.log('beat', beat.id, 'held', ((Date.now() - tBeat) / 1000).toFixed(1), '/', beat.secs);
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
  fs.writeFileSync(`/downloads/cleanstream/video/concat16_${from}_${to}.txt`, lines.join('\n'));
  console.log('frames', frames.length, 'seconds', (frames[frames.length - 1].t / 1000).toFixed(1));
})().catch((e) => { console.error('FAIL', e.message); process.exit(1); });
