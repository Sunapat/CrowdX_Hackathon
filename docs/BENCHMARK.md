# Measuring counting accuracy

This page explains how to measure the line counter on one clip and what to write down. I have not run it yet, so there is no result. Do not quote an accuracy figure until the table at the bottom has real numbers.

## The clip

[`worker-zone-detection.mp4`](../samples/README.md), from the Intel IoT DevKit sample videos (CC BY 4.0). The camera is fixed, people move at normal speed, and the video is 1920×1080. [samples/README.md](../samples/README.md) has the download command and the credit.

## 1. Place the line

The tape on the floor is diagonal, so use `--line-points` with fractions of the frame width and height. Open the first frame, read two points along the tape, and divide each by the frame size:

```bash
python3 vision/ai_node.py --offline --video samples/worker-zone-detection.mp4 \
  --line-points X1,Y1,X2,Y2 --direction down --preview
```

`--preview` draws the line. Change the numbers until it sits on the tape, then note the final values for the table. For a line drawn from left to right, `down` means moving from above the line to below it.

## 2. Count by hand

Watch the whole clip once without running the program. Each time someone's feet cross the tape, write it down, one tally per direction. Pause and rewind when two people walk together. If you can, ask a second person to count on their own, and settle any disagreement before you look at the program's output.

## 3. Run the counter

```bash
python3 vision/ai_node.py --offline --video samples/worker-zone-detection.mp4 \
  --line-points X1,Y1,X2,Y2 --direction down
```

The last line it prints looks like `Entries N; exits M; offline run, nothing sent`.

## 4. Compare

```bash
python3 vision/evaluate_counts.py --manual-entries A --manual-exits B --ai-entries N --ai-exits M
```

## Results

| Clip                      | Line points | Manual (in / out) | Program (in / out) | Error | Notes |
| ------------------------- | ----------- | ----------------- | ------------------ | ----- | ----- |
| worker-zone-detection.mp4 | not run     | not counted       | not run            |       |       |

A clip with only a few crossings means one miss changes the percentage a lot. Give the raw counts next to any percentage, and say that this is a small warehouse scene and not a mall.
