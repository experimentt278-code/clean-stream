/* Clean Stream — on-device waste sorting + stream audit.
 *
 * Pipeline: image -> 256px short edge, 224 center crop, ImageNet normalisation
 *        -> MobileNetV2 (ONNX, frozen) -> 1280-d embedding
 *        -> standardise -> 1280-96-9 MLP head (trained offline, weights in model/head.json)
 *        -> softmax over 9 materials -> bin decision for the audited stream.
 *
 * Nothing is uploaded. The audit log is localStorage only.
 */
'use strict';

const CONF_MIN = 0.6;          // below this the item is sent to "check by hand"
const STORE_KEY = 'cleanstream.log.v1';
const STREAMS = { recycle: 'Recycling', organic: 'Organic', residual: 'Residual' };
const MATERIALS = {
  'Cardboard': 'cardboard',
  'Food Organics': 'food scraps',
  'Glass': 'glass',
  'Metal': 'metal',
  'Miscellaneous Trash': 'mixed rubbish',
  'Paper': 'paper',
  'Plastic': 'plastic',
  'Textile Trash': 'textiles',
  'Vegetation': 'plant waste',
};

const el = (id) => document.getElementById(id);
const state = { stream: 'recycle', head: null, session: null, log: loadLog(), busy: false, modelError: null };

function loadLog() {
  try {
    const raw = JSON.parse(localStorage.getItem(STORE_KEY));
    if (!Array.isArray(raw)) return [];
    // keep only entries that match the current shape, so an older or corrupt
    // store degrades instead of breaking the counters
    return raw.filter((e) => e && typeof e.material === 'string' && typeof e.t === 'string');
  } catch { return []; }
}
function saveLog() {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(state.log));
    state.storageOk = true;
  } catch (err) {
    // Quota or private-mode failure: the scan still counts on screen, but say so
    // rather than letting the audit quietly stop persisting.
    state.storageOk = false;
    const n = el('storageWarn');
    if (n) n.hidden = false;
  }
}

/* ---------- model ---------- */

async function loadModels() {
  ort.env.wasm.wasmPaths = new URL('vendor/', location.href).href;
  ort.env.wasm.numThreads = 1;
  ort.env.wasm.simd = true;
  const [session, head] = await Promise.all([
    ort.InferenceSession.create('model/features.onnx', { executionProviders: ['wasm'] }),
    fetch('model/head.json').then((r) => r.json()),
  ]);
  state.session = session;
  state.head = head;
}

// The model is a ~16 MB first load. A dropped connection used to leave the app
// with dead buttons and no way back, so: one automatic retry, a timeout so a
// hung fetch cannot stall the page, and a visible retry the person can press.
function setModelWarning(on) {
  const warn = el('modelWarn');
  const retry = el('retryModel');
  if (warn) warn.hidden = !on;
  if (retry) retry.hidden = !on;
}

const withTimeout = (p, ms, what) => Promise.race([
  p,
  new Promise((_, reject) => setTimeout(() => reject(new Error(what + ' timed out')), ms)),
]);

let modelPromise = null;
function ensureModel() {
  if (state.session && state.head) return Promise.resolve(true);
  if (modelPromise) return modelPromise;
  modelPromise = (async () => {
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        await withTimeout(loadModels(), 90000, 'model load');
        state.modelError = null;
        setModelWarning(false);
        return true;
      } catch (err) {
        state.modelError = err;
        console.warn('clean stream: model load failed, attempt', attempt + 1, err);
        if (attempt === 0) await new Promise((r) => setTimeout(r, 1500));
      }
    }
    setModelWarning(true);
    return false;
  })().finally(() => { modelPromise = null; });
  return modelPromise;
}

function preprocess(bitmap) {
  const w = bitmap.width, h = bitmap.height;
  const scale = 256 / Math.min(w, h);
  const rw = Math.max(256, Math.round(w * scale));
  const rh = Math.max(256, Math.round(h * scale));
  const c = document.createElement('canvas');
  c.width = rw; c.height = rh;
  const ctx = c.getContext('2d');
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(bitmap, 0, 0, rw, rh);

  const crop = document.createElement('canvas');
  crop.width = 224; crop.height = 224;
  const cx = crop.getContext('2d');
  cx.drawImage(c, Math.floor((rw - 224) / 2), Math.floor((rh - 224) / 2), 224, 224, 0, 0, 224, 224);
  const { data } = cx.getImageData(0, 0, 224, 224);

  const out = new Float32Array(3 * 224 * 224);
  const plane = 224 * 224;
  for (let i = 0, p = 0; i < data.length; i += 4, p++) {
    out[p] = data[i] / 127.5 - 1;
    out[p + plane] = data[i + 1] / 127.5 - 1;
    out[p + 2 * plane] = data[i + 2] / 127.5 - 1;
  }
  return new ort.Tensor('float32', out, [1, 3, 224, 224]);
}

async function classify(bitmap) {
  if (!state.session) throw new Error('model not loaded');
  const input = preprocess(bitmap);
  const feeds = {};
  feeds[state.session.inputNames[0]] = input;
  const results = await state.session.run(feeds);
  const feat = results[state.session.outputNames[1]].data;   // 1280-d pooled embedding

  const { W1, b1, W2, b2, mu, sd, classes, bin_map } = state.head;
  const H = b1.length, K = classes.length;
  const z = new Float32Array(feat.length);
  for (let i = 0; i < feat.length; i++) z[i] = (feat[i] - mu[i]) / sd[i];

  const hidden = new Float32Array(H);
  for (let j = 0; j < H; j++) {
    let s = b1[j];
    for (let i = 0; i < feat.length; i++) s += z[i] * W1[i][j];
    hidden[j] = s > 0 ? s : 0;
  }
  const logits = new Float32Array(K);
  for (let k = 0; k < K; k++) {
    let s = b2[k];
    for (let j = 0; j < H; j++) s += hidden[j] * W2[j][k];
    logits[k] = s;
  }
  let max = -Infinity;
  for (const v of logits) if (v > max) max = v;
  let sum = 0;
  const probs = new Float32Array(K);
  for (let k = 0; k < K; k++) { probs[k] = Math.exp(logits[k] - max); sum += probs[k]; }
  for (let k = 0; k < K; k++) probs[k] /= sum;

  let top = 0;
  for (let k = 1; k < K; k++) if (probs[k] > probs[top]) top = k;
  return { classes, binMap: bin_map, probs, top, material: classes[top], bin: bin_map[classes[top]], conf: probs[top] };
}

/* ---------- verdict ---------- */

function verdictFor(res, stream) {
  if (res.conf < CONF_MIN) return 'check';
  return res.bin === stream ? 'accept' : 'contaminant';
}

function describe(res, stream, verdict) {
  const item = MATERIALS[res.material] || res.material.toLowerCase();
  if (verdict === 'check') return `Too close to call at ${(res.conf * 100).toFixed(0)}% confidence. Put it aside and check by hand.`;
  const word = BIN_WORD[res.bin] || res.bin;
  const art = /^[aeiou]/i.test(word) ? 'an' : 'a';
  if (verdict === 'accept') return `This item is ${art} ${word} material and belongs in the ${STREAMS[stream].toLowerCase()} stream. Accepted.`;
  return `This item is ${art} ${word} material, so it contaminates the ${STREAMS[stream].toLowerCase()} stream. It belongs in the ${word} stream.`;
}
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const BIN_WORD = { recycle: 'recyclable', organic: 'organic', residual: 'residual' };

function renderVerdict(res, stream) {
  const verdict = verdictFor(res, stream);
  const badge = el('badge');
  badge.className = 'badge ' + (verdict === 'accept' ? 'ok' : verdict === 'contaminant' ? 'bad' : 'check');
  badge.textContent = verdict === 'accept' ? 'Accepted' : verdict === 'contaminant' ? 'Contaminant' : 'Check by hand';
  el('conf').textContent = `${(res.conf * 100).toFixed(1)}% confident`;
  el('material').textContent = res.material;
  el('explain').textContent = describe(res, stream, verdict);

  const order = [...res.probs.keys()].sort((a, b) => res.probs[b] - res.probs[a]).slice(0, 3);
  el('probs').innerHTML = order.map((k, i) => {
    const pct = (res.probs[k] * 100);
    return `<div class="prob ${i === 0 ? 'is-top' : ''}">
      <span>${res.classes[k]}</span>
      <span class="track"><span class="fill" style="--w:${pct.toFixed(1)}%"></span></span>
      <span class="v">${pct.toFixed(0)}%</span></div>`;
  }).join('');

  const btn = el('notThisBtn');
  if (btn) btn.disabled = false;
  const box = el('verdict');
  box.hidden = false;
  box.classList.remove('is-in');
  void box.offsetWidth;
  box.classList.add('is-in');
  return verdict;
}

/* ---------- audit ---------- */

function renderAudit() {
  const log = state.log;
  const accepted = log.filter((e) => e.verdict === 'accept').length;
  const contam = log.filter((e) => e.verdict === 'contaminant').length;
  const flagged = log.filter((e) => e.verdict === 'unknown').length;
  const decided = accepted + contam;
  el('statScanned').textContent = log.length;
  el('statAccepted').textContent = accepted;
  el('statContam').textContent = contam;
  el('statRate').textContent = decided ? `${((contam / decided) * 100).toFixed(0)}%` : '–';

  const byMaterial = new Map();
  for (const e of log) if (e.verdict === 'contaminant') byMaterial.set(e.material, (byMaterial.get(e.material) || 0) + 1);
  const rows = [...byMaterial.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5);
  const maxCount = rows.length ? rows[0][1] : 1;
  el('bars').innerHTML = rows.map(([m, n]) => `
    <div class="bar"><span>${m}</span>
      <span class="track"><span class="fill" style="--w:${((n / maxCount) * 100).toFixed(0)}%"></span></span>
      <span class="v">${n}</span></div>`).join('')
    || '<p class="note">No contaminants recorded yet for this browser.</p>';
  el('flagged').textContent = flagged ? `${flagged} flagged as not recognised (left out of the rate)` : '';
}

/* The model only knows nine materials. If the user says the item is not one of
 * them, keep the scan but drop it out of the rate: a wrong confident label must
 * not turn into a wrong contamination number. */
function markUnknown() {
  if (!state.last) return;
  const last = state.log[state.log.length - 1];
  if (!last || last.verdict === 'unknown') return;
  last.verdict = 'unknown';
  last.corrected = true;
  saveLog();
  renderAudit();
  const badge = el('badge');
  badge.className = 'badge check';
  badge.textContent = 'Not recognised';
  el('explain').textContent = 'Logged as not one of the nine materials and left out of the rate. Sort this one by hand.';
  el('notThisBtn').disabled = true;
}

function record(res, verdict) {
  state.log.push({
    t: new Date().toISOString(),
    material: res.material,
    bin: res.bin,
    stream: state.stream,
    conf: Number(res.conf.toFixed(3)),
    verdict,
  });
  saveLog();
  renderAudit();
}

function exportCsv() {
  const head = 'time,material,bin,stream,confidence,verdict\n';
  const body = state.log.map((e) => [e.t, e.material, e.bin, e.stream, e.conf, e.verdict].join(',')).join('\n');
  const blob = new Blob([head + body], { type: 'text/csv' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'clean-stream-audit.csv';
  a.click();
  URL.revokeObjectURL(a.href);
}

/* ---------- wiring ---------- */

async function handleImage(source) {
  if (state.busy) return;
  state.busy = true;
  if (!(await ensureModel())) {
    state.busy = false;
    el('busy').hidden = true;
    el('stage').classList.remove('is-busy');
    return;
  }
  el('busy').hidden = false;
  el('stage').classList.add('is-busy');
  el('verdict').hidden = true;          // never show a stale verdict while a new item is read
  try {
    const bitmap = source instanceof Blob ? await createImageBitmap(source) : source;
    const preview = el('preview');
    preview.src = bitmap instanceof HTMLCanvasElement ? bitmap.toDataURL() : '';
    if (source instanceof Blob) preview.src = URL.createObjectURL(source);
    preview.hidden = false;
    el('placeholder').hidden = true;

    const res = await classify(bitmap);
    const verdict = renderVerdict(res, state.stream);
    state.last = { res, verdict };
    record(res, verdict);
  } catch (err) {
    el('explain').textContent = 'That photo could not be read. Try another one, or a sample.';
    el('verdict').hidden = false;
    console.warn('clean stream: image read failed', err);
  } finally {
    state.busy = false;
    el('busy').hidden = true;
    el('stage').classList.remove('is-busy');
  }
}

async function handleSample() {
  const manifest = await fetch('samples/manifest.json').then((r) => r.json());
  const pick = manifest[Math.floor(Math.random() * manifest.length)];
  const blob = await fetch('samples/' + pick.file).then((r) => r.blob());
  await handleImage(blob);
}

function setStream(stream) {
  state.stream = stream;
  for (const chip of document.querySelectorAll('.chip')) chip.classList.toggle('is-active', chip.dataset.stream === stream);
  if (!el('verdict').hidden && el('material').textContent !== '—') {
    // re-judge the last item against the new stream without re-running the model
    const last = state.log[state.log.length - 1];
    if (last) {
      el('verdict').hidden = true;
    }
  }
}

async function selftest() {
  const [manifest, expected] = await Promise.all([
    fetch('samples/manifest.json').then((r) => r.json()),
    fetch('selftest_expected.json').then((r) => r.json()),
  ]);
  const results = [];
  for (const item of manifest) {
    const blob = await fetch('samples/' + item.file).then((r) => r.blob());
    const bitmap = await createImageBitmap(blob);
    const res = await classify(bitmap);
    const want = expected[item.file];
    results.push({
      file: item.file,
      trueClass: want.true,
      expected: want.pred,
      got: res.material,
      conf: Number(res.conf.toFixed(4)),
      match: res.material === want.pred,
    });
  }
  const allMatch = results.every((r) => r.match);
  window.__selftest = { allMatch, results };
  document.title = allMatch ? 'SELFTEST PASS' : 'SELFTEST FAIL';
  console.log(JSON.stringify(window.__selftest, null, 1));
  return window.__selftest;
}

async function init() {
  renderAudit();
  el('file').addEventListener('change', (e) => { if (e.target.files[0]) handleImage(e.target.files[0]); });
  el('sampleBtn').addEventListener('click', handleSample);
  el('exportBtn').addEventListener('click', exportCsv);
  el('notThisBtn').addEventListener('click', markUnknown);
  const retry = el('retryModel');
  if (retry) retry.addEventListener('click', () => { setModelWarning(false); ensureModel(); });
  el('resetBtn').addEventListener('click', () => {
    state.log = []; saveLog(); renderAudit();
    el('verdict').hidden = true; el('preview').hidden = true; el('placeholder').hidden = false;
  });
  for (const chip of document.querySelectorAll('.chip')) chip.addEventListener('click', () => setStream(chip.dataset.stream));
  // keep the app usable with no signal, once it has been opened once
  if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
  window.__app = { ready: true, state, classify, handleImage, selftest, ensureModel };
  await ensureModel();
  if (location.hash === '#selftest') await selftest();
}

init();
