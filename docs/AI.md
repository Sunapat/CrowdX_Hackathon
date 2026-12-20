# Vision worker

`vision/ai_node.py` is an optional worker that runs on your own machine. It counts people crossing a line in a video and sends only the totals to the CrowdX API. It does not identify anyone and never sends frames.

## How it works

```mermaid
flowchart TD
  A[Authorized video or RTSP stream] --> B[OpenCV frames]
  B --> C[YOLOv8 person detection]
  C --> D[ByteTrack track IDs]
  D --> E[CrossingCounter]
  E --> F[Persistent outbox]
  F --> G[Node API]
  G --> H[(SQLite)]
  H --> I[Dashboard]
```

1. **Detect and track.** YOLOv8 (`yolov8n.pt` by default) finds people. ByteTrack gives each person a track ID.
2. **Locate.** For each box, the worker takes the bottom-centre point, which is roughly the person's feet. It uses that point's position as a fraction of the frame.
3. **Count.** A person counts as crossing when they are seen on one side of the line, then on the other side, in two steady observations each. A dead zone of 0.025 on both sides of the line keeps jitter from counting.
4. **Direction.** `--direction up|down` says which way is an entry. The other way is an exit.
5. **First sighting.** A track seen for the first time, or one that comes back after it expired, only sets a starting side. It is not counted.
6. **Delivery.** Each batch of crossings is written to a local outbox before it is sent. See "Reliable delivery" below.

The default line is horizontal at `0.5`, which is only a starting point. For a diagonal line, pass `--line-points X1,Y1,X2,Y2`, with each value as a fraction of the width or height. The line is treated as infinite. Which side a person is on comes from the sign of a cross product, so for a line drawn left to right, `down` means moving from above the line to below it. `--offline` counts a local video and prints the totals without a server. Use `--preview` to see the line on your camera angle, then adjust `--line` or `--line-points` and `--direction`.

## Running it

You need macOS or Linux (the outbox uses POSIX file locks), Python 3.11 or 3.12, and a video you are allowed to use.

```bash
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r vision/requirements.txt
export CROWDX_TOKEN="<operator token from the server terminal>"
python vision/ai_node.py --video "/path/to/video.mp4" \
  --dataset live --event first-event --camera camera-1 \
  --line 0.5 --direction down --preview
```

In the browser, pick the **Live** dataset. **Footfall → Cameras** shows a ready-made command with the ID of the selected event. If the server is not on port 3000, add `--base`. Ultralytics downloads the model weights the first time you run it, and they are not in this repository. Read the license and telemetry settings of any third-party software before you use it.

Do not commit URLs with credentials, videos or weights. The preview window stays on your machine, and no frames or crops are saved.

## Reliable delivery

- Each batch of crossings gets an ID and is saved to a file under `.crowdx-outbox/`, one file per camera, event and dataset, before it is sent.
- A batch is removed only after the API confirms it. If delivery fails, the worker keeps the batch and sends it again with the same ID. The API ignores a repeated ID with the same payload, so a retry never counts twice.
- After five failed flushes in a row, the worker stops and keeps the queue.
- When the worker restarts, tracking starts fresh. That means replaying a video is not deduplicated. To retry delivery without reprocessing the video, flush the queue:

```bash
python vision/ai_node.py --flush-only --dataset live --event first-event --camera camera-1
```

Use the same options as the original run, including `--outbox` if you set it. Stop the worker before you close an event. If queued counts still need to go out, reopen the event.

## Limits

- A crossing is not a unique visitor. The worker cannot tell that the same person crossed twice, or appeared on two cameras.
- People hiding behind each other, track ID switches and the camera angle can all change the counts.
- Reconnecting to a stream resets the tracker.

## Measuring accuracy

I have not measured counting accuracy yet, so I make no accuracy claim. To measure it:

1. Pick clips you have permission to use, with people moving in both directions, hiding behind each other and coming back.
2. Count the crossings by hand and compare entries and exits separately. Write down the frame rate, the device, the camera angle, the dead zone and the confidence setting.
3. Cut the network during a run and check the queued IDs and the totals once it comes back.
4. Look at the stopped, reconnecting and stale-heartbeat states in the UI. If you are allowed to, repeat the test on real RTSP hardware.

`vision/evaluate_counts.py` reports the absolute error and the percentage error separately. The percentage is `null` when the manual count is zero. The numbers here are placeholders:

```bash
python vision/evaluate_counts.py --manual-entries 20 --manual-exits 12 --ai-entries 19 --ai-exits 11
```

The step-by-step method for the sample clip is in [BENCHMARK.md](BENCHMARK.md).

### What the tests cover

The automated tests cover the crossing logic with made-up coordinates, the outbox queue, a mocked frame loop, and a real run from Python through Node into SQLite. They do not run the model or use a camera.

Reference: [Ultralytics tracking documentation](https://docs.ultralytics.com/modes/track).
