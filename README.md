# Clean Stream

A phone-first web app for auditing a recycling stream. Point it at a waste item, and it tells you
what the material is, whether that item belongs in the stream you are auditing, and how confident it
is. Every scan is logged into a running contamination rate, so the person running a bin room can see
which materials are wrecking their batch.

Everything runs in the browser. No backend, no account, no upload: the photo never leaves the device.

## Why this exists

Recycling does not fail at the sorting machine, it fails before it: a stream with too much of the
wrong material in it cannot be sold or processed, so a whole bale goes to landfill. The people who
can fix that are the ones standing at the bin: a building manager, a school caretaker, a small
drop-off point. They have no instrument. Clean Stream is that instrument: it makes the material
decision visible at the point of disposal, and it turns those decisions into a number
(contaminants per 100 scanned items) that can be tracked week over week.

## What it does

- Pick the stream being audited: **recycling**, **organic** or **residual**.
- Scan an item (camera or photo). The app returns the material, a bin verdict, and a confidence.
- Three verdicts: **Accepted**, **Contaminant**, or **Check by hand** when the model is under 0.6
  confidence. It does not guess quietly.
- Every scan is stored locally and summarised: scanned, accepted, contaminants, contamination rate,
  and a breakdown of which materials are contaminating the stream.
- **Export CSV** for a week's audit.

The interface is built for a gloved hand in a bin room: large targets, one decision per screen, a
verdict you can read at arm's length, and no colour that only works on a good screen. It is a single
static page with no framework and no network calls, so it opens from a file:// path on a phone with
the radio off.

## How it works

```
photo
  -> resize short edge 256, centre crop 224, ImageNet normalisation
  -> MobileNetV2 (ONNX, frozen backbone)          app/model/features.onnx   14 MB
  -> 1280-d embedding
  -> standardise, then a 1280-96-9 MLP head       app/model/head.json      1.0 MB
  -> softmax over 9 materials
  -> bin mapping (recyclable / organic / residual) -> verdict for the audited stream
```

Inference is onnxruntime-web with the wasm backend, single thread, ~80 ms per image on one CPU core
in our test box. Model and runtime are vendored under `app/vendor/`, and a service worker
(`app/sw.js`) caches the page, the runtime and the weights on first load, so after one visit the app
opens and scans with the network off. `tools/offline.js` proves it: it loads the page, cuts the
network, reloads, and runs a scan.

## Measured accuracy

Training data: [RealWaste](https://archive.ics.uci.edu/dataset/908/realwaste), 4,752 real waste
photos taken at a working landfill, 9 material classes. Split by photo, 70% train / 15% validation /
15% test. Horizontal flips of the training photos are used as augmentation; the test set is
untouched originals.

Held-out test set, 717 photos:

| Metric | Result |
| --- | --- |
| Material top-1 accuracy | 84.2% |
| Material macro F1 | 0.843 |
| Bin decision accuracy (recyclable / organic / residual) | 95.0% |
| Mean confidence | 0.90 |
| Expected calibration error (10 bins) | 0.06 |

Accuracy at a confidence threshold, which is what the "check by hand" rule is built on:

| Confidence >= | Share of items kept | Material accuracy | Bin accuracy |
| --- | --- | --- | --- |
| 0.50 | 96.5% | 85.8% | 95.5% |
| 0.60 | 91.8% | 88.3% | 96.7% |
| 0.70 | 86.5% | 90.2% | 97.4% |
| 0.80 | 79.4% | 93.0% | 97.5% |

The 0.6 cutoff is the app's default: it keeps about 92% of items at 88% material and 97% bin
accuracy, and sends the uncertain remainder to a human.

## Reproduce it

```bash
# 1. data: RealWaste (UCI 908) unzipped to data/realwaste/realwaste-main/RealWaste
# 2. backbone: MobileNetV2 ONNX, graph-surgery to expose the pooled 1280-d features
python3 src/extract.py      # features + flipped features for all 4,752 photos (~45 s on 1 CPU core)
python3 src/train.py        # trains the MLP head, prints the test report, writes work/head.json
python3 src/metrics.py      # bin accuracy, confidence curve, calibration -> work/metrics.json

# 3. app
cd app && python3 -m http.server 8000    # open http://localhost:8000
```

`app/#selftest` runs the 18 bundled sample photos through the browser pipeline and compares them to
the Python predictions in `app/selftest_expected.json`. 17 of 18 match exactly; the one difference is
a low-confidence cardboard photo (0.54 vs 0.46) flipped by the canvas resize, and both versions sit
under the 0.6 cutoff, so the app says "check by hand" either way. That is the check that the
JavaScript port did not drift from the trained model.

## Checks

Three harnesses in `tools/`, all run against the real app in a headless browser:

- `node tools/e2e.js` — end-to-end: boot, every stream, the accepted / contaminant / check-by-hand
  verdicts, the audit counters, the contamination rate, CSV export contents, persistence across a
  reload, reset, the selftest, and a clean console. 18 checks, all passing at the time of writing.
- `node tools/offline.js` — loads the page, waits for the service worker, cuts the network, reloads,
  and scans an item. The app boots and returns "Accepted / Plastic" with the network off.
- `app/#selftest` — runs the 18 bundled photos through the browser pipeline and compares them with
  the Python predictions, so a preprocessing drift shows up as a failing prediction rather than a
  quiet accuracy loss.

## Limitations, honestly

- RealWaste is real photography, but from one landfill and mostly one object per photo. A cluttered
  bag of mixed waste is harder than anything in the test set.
- The backbone is frozen. Fine-tuning end to end would likely add a few points; this head is what we
  measured, so this is what we report.
- 9 classes is coarse. It does not separate PET from HDPE, and it does not detect food residue on a
  container, which is a common real contaminant. That is the first thing to add.
- Contamination is judged by material class against the audited stream. It is not a dirt detector.
- No data leaves the device, which also means no cross-device dashboard: the log lives in one browser.

## What's next

1. Polymer-level classes (PET, HDPE, PP) and a residue/cleanliness check, which is where real
   contamination lives.
2. A QR/label per bin so a building can run several streams and see one dashboard.
3. Fine-tune the backbone on photos from the actual site, a few hundred labelled items is enough.
4. A weekly report a building can hand to its waste contractor.

## Built with AI, and what that means

This project was built with an AI agent doing the implementation: dataset handling, the training and
evaluation scripts, the web app, and the writeup were produced by the agent under human direction,
with the human setting the goal, the constraints and the review bar. The accuracy numbers above are
measured by code in this repo, not asserted. Where the agent wrote the model, the human reviewed the
result and the numbers.

## Attribution and licence

- Dataset: RealWaste, UCI Machine Learning Repository (dataset 908). See the dataset page for its
  licence and cite it if you reuse the weights.
- Backbone: MobileNetV2 (ImageNet weights), exported to ONNX by the `onnx-community` project on
  Hugging Face.
- Runtime: onnxruntime-web (MIT).
- Code in this repo: MIT.
