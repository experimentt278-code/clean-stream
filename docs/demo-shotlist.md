# Demo video — final cut

`video/clean-stream-demo-16x9.mp4` — 1920x1080, 30 fps, 2:16, AAC mono, narrated.

The picture is the real app running in a headless browser, in a phone frame on a 16:9 stage. The
on-screen text is the narration, word for word, so a viewer with the sound off still follows it. Every
beat is held to the length of its narration block, so the cut lands on the voice.

Rules: 2 to 3 minutes, hosted publicly on YouTube or Vimeo, linked in the submission. 2:16 is inside
the window with room to trim.

## Beats

| Beat | On-screen label | Starts | Narration |
| --- | --- | --- | --- |
| b01 | The problem | 0:00.0 | 14.3s |
| b02 | What it is | 0:14.6 | 14.7s |
| b03 | Scan 1 | 0:29.5 | 1.9s |
| b04 | Scan 1 | 0:31.7 | 7.4s |
| b05 | Scan 2 | 0:39.3 | 9.5s |
| b06 | Scan 3 | 0:49.0 | 5.9s |
| b07 | The audit | 0:55.2 | 9.2s |
| b08 | How it works | 1:04.6 | 8.7s |
| b09 | How it works | 1:13.5 | 10.4s |
| b10 | Measured, not claimed | 1:24.2 | 13.4s |
| b11 | Checked, not assumed | 1:37.9 | 11.0s |
| b12 | What it does not do | 1:49.1 | 9.2s |
| b13 | The metric | 1:58.6 | 17.4s |

## How it was made (for the repo, not for judges)

- `docs/narration.md` — the script, one block per take.
- `video/audio/b01.wav` … `b13.wav` — the recorded takes; `video/audio/narration.wav` is the
  concatenation with 0.25 s of air between blocks.
- `tools/record-stage.html` — the 1920x1080 stage: text column, phone frame, app in an iframe.
- `tools/record16.js` — drives the stage beat by beat and screenshots on a timeline.
- `video/beats.json` — beat order, narration length and hold, the single place to change timings.

Re-record after a script change: update `docs/narration.md`, re-record the takes, refresh
`video/beats.json` from the audio durations, then `node tools/record16.js <from> <to>` per half and
re-encode. Two halves keep each run under the recording harness's per-call limit.

## If it is re-recorded

- Warm the model once before the first beat; the first inference is slower.
- Use the bundled samples so the demo is reproducible, and say that they are RealWaste photos.
- Never cut the verdict appearing; the latency is part of the honesty.
- Say the accuracy numbers in the same breath as the test set they come from.
