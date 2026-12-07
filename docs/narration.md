# Narration script — Clean Stream demo

Read at a normal, unhurried pace (about 145 words a minute). Each block is one shot, so each take
should be its own file: `b01.wav`, `b02.wav`, and so on. No need to hit a timecode; the picture gets
cut to the voice.

Recorded: thirteen takes, one per block, total read 2:13 (takes in `video/audio/`, b01 to b13). The rules cap the video at three minutes, so
there is headroom, and if a block runs long the cut absorbs it.

---

**B01 — problem**

Recycling rarely fails at the sorting machine. It fails before it: a bale with too much of the wrong
material can't be sold, so it goes to landfill. The people who could prevent that have no instrument
to tell them what is landing in the bin.

**B02 — what it is**

Clean Stream is that instrument. Pick the stream you're auditing, scan an item, and it tells you the
material, whether it belongs, and how confident it is. It runs in the browser: no account, no upload,
the photo never leaves the phone.

**B03 — app, empty state**

Auditing a recycling stream.

**B04 — plastic accepted**

Plastic caps: accepted. It shows what else it considered, so the decision is inspectable, not a black
box.

**B05 — glass as contaminant**

Now auditing the organic stream. Glass is recyclable, so here it is a contaminant, at ninety-four
percent confidence.

**B06 — check by hand**

And when it isn't sure, it doesn't guess. Under sixty percent, it says check by hand.

**B07 — the audit**

Every scan becomes a number a building can track: contaminants per hundred items, and which material
causes them. One click exports the week.

**B08 — how it works, part 1**

The photo is cropped and normalised in the browser, then a frozen MobileNetV2 turns it into a
twelve-hundred-and-eighty-number fingerprint.

**B09 — how it works, part 2**

A small head we trained maps that to nine materials, then to a bin decision. The whole model is
fifteen megabytes of static files, with no server behind it.

**B10 — the numbers**

Trained on four thousand seven hundred and fifty-two real waste photos, measured on seven hundred and
seventeen held out: eighty-four percent material accuracy, ninety-five percent correct bin decisions.

**B11 — verification**

The browser version is checked, not assumed: the same eighteen photos through both pipelines,
seventeen identical, and the difference is a low-confidence item both versions send to a human.

**B12 — limits**

It can't yet tell PET from HDPE, it doesn't see food residue, and a cluttered bag is harder than
anything in our test set.

**B13 — next and the metric**

Next: polymer-level classes, a residue check, fine-tuning on site photos. And the metric we would hold
ourselves to is contaminants per hundred items, same bin, two weeks of real use. If that rate doesn't
fall, the tool hasn't worked, and that is what we would report.
