# Sample clip

This repository contains no video. To repeat the offline counting run, download one public sample clip yourself:

```bash
curl -L -o samples/worker-zone-detection.mp4 \
  https://github.com/intel-iot-devkit/sample-videos/raw/master/worker-zone-detection.mp4
```

Git ignores `*.mp4`, so the file stays on your machine.

## Credit and license

`worker-zone-detection.mp4` comes from [intel-iot-devkit/sample-videos](https://github.com/intel-iot-devkit/sample-videos), which is published under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). That repository is archived. The clip is not changed here and is not redistributed. If you publish results or a recording that shows the clip, keep this credit.

## What is in the clip

A fixed camera in a warehouse. A yellow and black tape runs diagonally across the floor, and workers in orange vests walk over it. It is not a shopping mall. It is good for testing the line crossing logic, because the line is clear and there are only a few crossings to count. It says nothing about how accurate the counter is in a crowded mall.
