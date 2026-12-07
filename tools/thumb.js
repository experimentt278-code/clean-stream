const puppeteer = require('puppeteer-core');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new',
    args: ['--no-sandbox','--disable-dev-shm-usage','--disable-gpu'] });
  for (const [w, h, out] of [[1200, 800, 'thumbnail-3x2.png'], [1280, 720, 'youtube-thumbnail-16x9.png']]) {
    const p = await b.newPage();
    await p.setViewport({ width: w, height: h, deviceScaleFactor: 1 });
    await p.goto('http://127.0.0.1:8798/assets/thumb.html', { waitUntil: 'load' });
    await p.evaluate(([W, H]) => {
      document.documentElement.style.setProperty('--w', W + 'px');
      document.documentElement.style.setProperty('--h', H + 'px');
    }, [w, h]);
    await sleep(400);
    await p.screenshot({ path: '/downloads/cleanstream/assets/' + out });
    await p.close();
    console.log('wrote', out, w + 'x' + h);
  }
  await b.close();
})().catch(e => { console.error('FAIL', e.message); process.exit(1); });
