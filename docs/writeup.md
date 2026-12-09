# Clean Stream — Devpost story

**Track: Theme Track — Rethinking Waste**

## Clean Stream in three lines

- Point a phone at a waste item. The app names the material and says whether that item belongs in the bin you are auditing.
- Every scan updates a contamination rate for that bin, so the person who owns the bin can see the number move and see which materials are causing it.
- The model runs in the browser. No account, no upload, no server, and it keeps working after the first load with no signal.

## Judge this in 60 seconds

1. Open [the app](https://experimentt278-code.github.io/clean-stream/app/index.html), on a phone or a laptop.
2. Tap **Try a sample** (or **Scan item** and choose a photo). You get the material, the verdict for the stream being audited, and the top three probabilities with their confidences.
3. Scan two or three more. The Stream audit underneath counts scanned, accepted and contaminants, shows the contamination rate and names the materials causing it, and **Export CSV** hands you the log.

No account and no upload: the model runs in the page, so there is no server and nothing to send it. If you would rather watch before clicking, the clip below is the same loop, recorded.

![Clean Stream scanning a towel while auditing the recycling stream: the verdict reads Contaminant at 99.9 percent confidence, then a plastic tray reads Accepted](https://experimentt278-code.github.io/clean-stream/media/scan.gif)

*Recorded from the app itself, using two of its built-in RealWaste sample photos: a towel scanned against the recycling stream comes back a contaminant, then a plastic tray comes back accepted. Two scans, about seven seconds, no sound.*

## The waste problem, and how we would measure success

**The problem.** Contamination is what breaks recycling, and it is decided at the bin, not at the plant. The US EPA puts it plainly: items that cannot be recycled "can contaminate the recycling stream", "can cause costly damage to the equipment", and "must be sorted out and then sent to landfills, which raises costs for the facility" ([EPA, Frequent Questions on Recycling](https://www.epa.gov/recycle/frequent-questions-recycling)). The Recycling Partnership's national study of US curbside programs measured a first-of-its-kind average inbound contamination rate of **17 percent by weight** ([2020 State of Curbside Recycling Report](https://recyclingpartnership.org/wp-content/uploads/dlm_uploads/2020/02/2020-State-of-Curbside-Recycling.pdf)). Large operators answer this with optical sorters and audit teams. A housing block, a school or a small drop-off point has nothing: no instrument, no feedback, no number.

Clean Stream puts the material decision at the point of disposal and turns it into a measurement. It names the material, says whether that item belongs in the stream being audited, and logs every scan into a contamination rate for that bin.

**How we would know it worked.** Primary metric: **contaminants per 100 scanned items in a given bin over a week**, before and after the tool is in use, with the same bin and the same population of users. Our hypothesis, and it is a hypothesis until a pilot tests it, is that the number falls by about a third over two weeks of real use; we have no field data yet and we are not going to pretend otherwise. Secondary metrics: the share of scans the model is confident about (we want above 90% in the field, and we measure 91.8% at our current threshold), and the change in the top contaminating material after targeted signage, which the app names directly from its own log. If the rate does not fall, the tool has not worked, and that is the number we would report.

## What it is worth, with the arithmetic shown

Our measured signal is a rate, not a dollar figure, and we would rather show the arithmetic than invent a saving. Two sourced anchors:

- Collecting recyclables costs about **$686 per ton**, and a contaminated load that has to be disposed of costs about **$80 per ton** to tip, so a contaminated load can cost as much as **$766 per ton** ([California Management Review, 2023, on New York City data](https://cmr.berkeley.edu/2023/05/america-s-broken-recycling-system/)).
- Contamination costs US material recovery facilities **at least $300 million a year** in extra labour, processing and machinery repairs (same source).

A worked example, with every input labelled as either measured or assumed:

| Input | Value | Where it comes from |
| --- | --- | --- |
| Recycling put out by a 120-unit building | ~0.6 tonnes a week | **Assumed**: about 1.5 lb of recyclables per unit per day. We have not measured a building's tonnage. |
| Inbound contamination | 17% by weight | Measured nationally by The Recycling Partnership (above) |
| Contamination caught by scanning at the bin | a third | **Our hypothesis**, untested until a pilot runs |
| Contaminated material that stops being tipped | ~34 kg a week, ~1.8 tonnes a year | Arithmetic on the three rows above |
| Disposal avoided on that material | ~$140 a year at $80 a tonne | Arithmetic |

That disposal figure is small, and we are not going to dress it up. The money in contamination is not the tipping fee, it is the load that gets rejected or surcharged at up to $766 a tonne, and the fee schedule a hauler writes into a contract after a bad month. That is why our primary metric is the contamination rate and not a projected saving: the rate is the number this tool can actually measure, and the money follows the rate.

## What it is, and who it is for

Clean Stream is a browser app with no backend. The person holding the phone is a building manager, a caretaker, a cleaner, a teacher or a volunteer at a drop-off point: someone responsible for a bin who has no audit budget and no hardware.

1. Choose the stream you are auditing: recycling, organic or residual.
2. Scan an item with the camera or a photo.
3. Get the material (one of nine classes), a verdict for that stream (Accepted, Contaminant, or Check by hand when the model is under 60% confident), and the top three probabilities, so the decision is inspectable instead of a black box.
4. The audit panel shows scanned, accepted, contaminants, the contamination rate, and which materials are causing it, with a one-click CSV export.

Nothing is uploaded. The audit log lives in the browser's local storage, and the model is fetched once and then served from the cache, so it works in a basement bin room with no signal.

## How we built it

The classifier is a frozen MobileNetV2 backbone exported to ONNX, plus a small MLP head trained on its 1280-dimensional embeddings. The backbone runs in the browser through onnxruntime-web with the WebAssembly backend (single-threaded, SIMD), so inference is local.

Training data is RealWaste: 4,752 real waste photos taken at a landfill, nine material classes. We split by photo (70/15/15), used horizontal flips of the training photos as augmentation, extracted embeddings once, and trained the head with a softmax loss and weight decay. The head is 1 MB of JSON. Inference runs in the browser, which is why the app needs no server and the photo never leaves the device.

The interesting part was not the accuracy, it was making the app refuse to guess. We measured the confidence curve on the held-out set and set the "check by hand" threshold at 0.6.

## Measured results

All numbers below are on the 717 held-out photos, which the head never saw during training. `docs/metrics.json` holds the raw values and `src/metrics.py` regenerates them.

| Metric | Value |
| --- | --- |
| Material, top-1 | 84.2% |
| Stream (bin), top-1 | 95.0% |
| Calibration error (10-bin ECE) | 0.06 |
| Mean confidence | 0.90 |

Per class, with the number of held-out photos in each:

| Material | Held-out photos | Recall | Precision |
| --- | --- | --- | --- |
| Cardboard | 70 | 82.9% | 82.9% |
| Food Organics | 62 | 87.1% | 93.1% |
| Glass | 63 | 74.6% | 81.0% |
| Metal | 119 | 82.4% | 83.8% |
| Miscellaneous Trash | 75 | 73.3% | 78.6% |
| Paper | 75 | 90.7% | 87.2% |
| Plastic | 139 | 87.1% | 82.9% |
| Textile Trash | 48 | 83.3% | 87.0% |
| Vegetation | 66 | 95.5% | 85.1% |

The nine materials map to three streams, which is the app's product decision, not a property of the data: Cardboard, Glass, Metal, Paper and Plastic are **recycling**; Food Organics and Vegetation are **organic**; Miscellaneous Trash and Textile Trash are **residual**. Measured per stream on the same held-out set:

| Stream | Held-out photos | Recall | Precision |
| --- | --- | --- | --- |
| Recycling | 466 | 97.6% | 96.4% |
| Organic | 128 | 96.9% | 96.1% |
| Residual | 123 | 82.9% | 87.9% |

Residual is the weak stream, and it is the one where "Miscellaneous Trash" carries most of the errors: an item the model calls Plastic instead of Miscellaneous Trash goes to the recycling stream and is a false accept there.

The confusions that matter are Metal with Plastic (10 and 8 photos), Glass with Metal and Plastic (7 and 6), and Food Organics with Vegetation (6). That is why the app shows the top three probabilities instead of one label, and why the stream decision is measured separately: for the person auditing a bin, "plastic or metal" rarely changes the verdict, but "is it organic" does.

The confidence gate, measured on the same held-out set:

| Threshold | Share of scans answered | Material accuracy | Stream accuracy |
| --- | --- | --- | --- |
| 0.5 | 96.5% | 85.8% | 95.5% |
| **0.6 (shipped)** | **91.8%** | **88.3%** | **96.7%** |
| 0.7 | 86.5% | 90.2% | 97.4% |
| 0.8 | 79.4% | 93.0% | 97.5% |

At the shipped threshold the app answers about 92% of items and sends the rest to a human, with 88.3% material accuracy and 96.7% stream accuracy on what it does answer.

Runtime, measured rather than estimated:

- First load: **15.7 MB over the wire** (the wasm runtime compresses to about 3 MB, the ONNX backbone is 12.7 MB, the head 1 MB), then everything comes from the browser cache.
- Model ready: **2.1 s** after load on a desktop CPU.
- One photo: **186 ms** per scan on a desktop CPU in headless Chrome.

## What it does not do, and why we chose that

A judge should not have to find the weak spots; here they are, each one a decision with a reason behind it rather than an oversight we are hoping nobody notices.

- **Nine classes and no "other" class, because a made-up "other" class would have been a lie.** The model can only answer with one of the nine RealWaste materials, so an object outside those classes still gets one of the nine labels. We tested what that means instead of assuming it: 18 photos of objects that are not in the training classes (alkaline and lithium batteries, a disposable nappy, a coffee cup, a plastic carrier bag, a ceramic mug, a brick, a lightbulb, styrofoam) were run through the shipped model. **15 of the 18 came back above the 0.6 gate, and 11 of the 18 would have been accepted into the recycling stream**; only 3 were sent to "check by hand". The confidences were high, not marginal: a lithium battery read as Cardboard at 0.99, a plastic bag as Paper at 0.89, a ceramic mug as Metal at 0.93. That is the honest result, and it says plainly that the confidence gate is not an out-of-distribution defence. `tools/ood.js` and `docs/ood-probe.json` reproduce it. This is a probe of 18 web photos, not a benchmark, but the direction is unambiguous. So the app now has an explicit **"Not one of these"** button under every verdict: it keeps the scan, marks it unrecognised, and leaves it out of the contamination rate, so a wrong confident label cannot turn into a wrong number. The model still cannot detect those items on its own; the person at the bin is the detector, and the app gives them a one-tap way to say so.
- **We left the confidence gate where the calibration put it, even though that is the uncomfortable choice.** The 0.06 ECE is measured on held-out RealWaste photos, and a softmax score is not a reliable out-of-distribution detector; the probe above shows exactly that failure mode. Raising the gate to 0.95 would have made the out-of-distribution numbers look better on paper, at the cost of shoving real items into "check by hand" and hiding the actual problem. We kept the gate, published the probe, and added the manual flag instead. This is the biggest technical risk in the project and we are stating it as one.
- **We report the held-out accuracy as an upper bound, because that is what it is.** RealWaste photos were taken at an Australian landfill, mostly single items on a plain background. A phone photo of a dirty item in a real bin is harder, and our held-out numbers come from the same dataset. So 84% is a ceiling, not field performance, and the number that would settle it is the one thing we could not produce without a site: a measured contamination rate from a real bin room, which is the first thing we would do with the tool.
- **The timings are desktop timings and they are labelled that way.** The 186 ms and 2.1 s were measured on a desktop CPU. A mid-range phone will be slower; we have not measured one yet, and publishing a phone number we did not take would have been easy and wrong.
- **It needs WebAssembly SIMD, and it has only been tested in Chrome.** Current Chrome, Edge, Firefox and Safari all ship it. Running the model in the browser with no server is what makes the privacy claim true, and the price of that choice is that we can only vouch for the browser we tested in.
- **There is no camera on desktop, so it falls back to choosing a photo.** That is why the samples exist: they let a judge try the loop without a phone in hand.

## Challenges

- **Making it refuse.** The hard part was not getting to 84%; it was deciding when to say nothing. We measured the confidence curve, chose the gate, and then had to make the UI honest about it: the "check by hand" state has to look like a first-class answer, not an error.
- **Shipping a model to a browser.** The runtime and the backbone are the whole download. We cut the first load from 37.5 MB to 15.7 MB by shipping the WebAssembly-only runtime instead of the bundle that carries WebGPU, and by keeping the head out of the graph.
- **Offline that actually works.** A cache-first service worker made updates invisible: the browser kept serving the old page after a deploy. It now fetches the page network-first and keeps the model and runtime cache-first, and there is an automated test that boots the app with the network off and runs a scan.

## What we learned

The measured confidence curve is more useful than the accuracy number. A model that is right 84% of the time and knows when it is unsure is usable by a caretaker; one that is right 84% of the time and always sounds certain is not. The second thing we learned is that the stream decision, not the material label, is what the person at the bin actually needs, and it is the easier of the two to get right (95.0% against 84.2%).

## What's next

1. **A two-week pilot in one bin room**, with the contaminants-per-100-scans number reported before and after, whatever it says.
2. **Out-of-distribution data** from that pilot, so "not one of the nine" becomes a real answer instead of a hope.
3. **A phone measurement**: latency and battery on a mid-range Android device, since that is the hardware the user actually holds.
4. **An on-device out-of-distribution check** so the app can flag "not one of these" before the person has to. A quantized backbone also cuts the 12.7 MB download with the accuracy cost measured on the same 717 photos rather than assumed.

## Reproduce it

- The app: `app/index.html`, no build step.
- The numbers: `python3 src/metrics.py` regenerates `docs/metrics.json` (per-class recall and precision, the confidence curve, the stream confusion matrix) from the extracted embeddings and labels in `work/`; `node tools/e2e.js` runs the 18-check end-to-end pass against the real app in a real browser; `node tools/offline.js` proves the offline boot and scan; `node tools/ood.js` re-runs the out-of-distribution probe against the photos in `_ood/` and writes `docs/ood-probe.json`; `node tools/unknown.js` checks the "not one of these" path keeps a rejected scan out of the rate.
- The model: `src/extract.py` (embeddings), `src/train.py` (head), `src/metrics.py` (measurement).
