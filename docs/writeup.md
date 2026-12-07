# Clean Stream — written description (Devpost copy)

## The paragraph the Theme track asks for

**Waste problem.** The bottleneck in recycling is not collection, it is contamination: a recycling
stream with too much of the wrong material in it cannot be sold or processed, so a whole bale goes to
landfill, and the people who could prevent that (a building manager, a school caretaker, a small
drop-off point) have no instrument to tell them what is actually landing in their bin. Clean Stream
puts the material decision at the point of disposal: it names the material, says whether that item
belongs in the stream being audited, and logs every scan into a contamination rate. **How we would
measure whether it worked:** the primary metric is contaminants per 100 scanned items in a given bin
over a week, before and after the tool is in use, with the same bin and the same population of
users; secondary metrics are the share of scans the model is confident about (target above 90%) and
the change in the top contaminating material after targeted signage, which the app names directly
from its own log. If the rate does not fall over two weeks of real use, the tool has not worked, and
that is the number we would report either way.

## Inspiration

Recycling fails before the sorting line. Bales get rejected for contamination, and the fix is
behavioural at the bin, not mechanical at the plant. Big operators have optical sorters and audit
teams; a housing block or a school has nothing. We wanted to give the smallest operator the same
kind of instrument, on the phone they already have, with no account, no hardware and no data leaving
the device.

## What it does

Clean Stream is a browser app. You choose the stream you are auditing (recycling, organic or
residual), then scan an item with the camera or a photo. The app returns the material (one of nine
classes), a verdict for that stream (Accepted, Contaminant, or Check by hand when it is under 60%
confident), and the top three probabilities so the decision is inspectable rather than a black box.
Every scan is kept in a local audit log that shows scanned, accepted, contaminants, the contamination
rate, and which materials are causing it, with a one-click CSV export.

## How we built it

The classifier is a frozen MobileNetV2 backbone (ONNX) with a small MLP head trained on top of its
1280-dimensional embeddings. The backbone runs in the browser through onnxruntime-web with the wasm
backend, so inference is local and the photo never leaves the device.

Training data is RealWaste: 4,752 real waste photos taken at a landfill, nine material classes. We
split by photo (70/15/15), used horizontal flips of the training photos as augmentation, extracted
embeddings once (about 45 seconds for the whole dataset on a single CPU core), and trained the head
with a softmax loss and weight decay. The head is 1 MB of JSON, which is why the whole app
ships without a server.

The interesting part was not the accuracy, it was making the app refuse to guess. We measured the
confidence curve on the held-out set and set the "check by hand" threshold at 0.6, which keeps about
92% of items at 88% material accuracy and 97% bin accuracy. Below that the app says so.

## Challenges

- Domain honesty: it is easy to report 95% and hide that the model is guessing on dark, cluttered
  photos. We report material and bin accuracy separately, with the confidence curve, because the bin
  decision is what the user acts on.
- Porting to the browser: the same preprocessing has to run in canvas and in Python, or the model
  drifts. We ship a selftest (`app/#selftest`) that runs 18 photos through the browser pipeline and
  compares them with the Python predictions; 17 match exactly, and the one difference is a
  low-confidence item that both versions send to "check by hand".
- No backend at all: the audit log is localStorage, the model is a static file, and a service worker
  caches the page, runtime and weights, so after one visit the app opens and scans with the network
  switched off. We test that with the network actually off, not by assuming it.

## Accomplishments

- A real, measured model, not a mock: 84.2% material top-1, 95.0% bin accuracy, ECE 0.06 on 717
  held-out photos.
- An honest uncertainty rule that sends 8% of items to a human instead of mislabelling them.
- A complete loop: scan, verdict, log, rate, breakdown, export. No placeholder screens.
- Runs on a phone browser with no install and no account.

## What we learned

The bin decision is much more robust than the material decision (95% vs 84%), which changed how we
designed the UI: lead with the bin, keep the material as the explanation. And calibration mattered
more than raw accuracy: a confident wrong answer costs trust, an "I am not sure" costs nothing.

## What's next

1. Polymer-level classes (PET, HDPE, PP) and a residue check, which is where real contamination
   actually lives.
2. Several bins per site with a QR label, so one building sees one dashboard.
3. Fine-tune the backbone on photos from the site itself; a few hundred labelled items is enough.
4. A weekly report a building can hand to its waste contractor, with the contamination rate and the
   top offender named.

## Built with

onnxruntime-web, ONNX, MobileNetV2, Python, NumPy, Pillow, JavaScript, HTML, CSS, RealWaste dataset.

## Honest note on how it was built

An AI agent wrote the implementation (data pipeline, training and evaluation scripts, the app, this
writeup) under human direction: the human set the goal, the constraints (free, no accounts, no
personal data, nothing public before review) and the review bar. All accuracy numbers in this
submission are produced by code in the repo.
