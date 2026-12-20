"""Local YOLOv8/ByteTrack worker. Counts line crossings, never identifies people."""

import argparse
import json
import math
import os
import re
import time
import uuid
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.parse import urlsplit
from urllib.request import Request, urlopen

MAX_BATCH = 100_000
SEND_INTERVAL_SECONDS = 3
RECONNECT_SECONDS = 3
ID_RE = re.compile(r"^[a-zA-Z0-9_-]{1,100}$")


def deliver(base, token, payload, attempts=3, endpoint="/api/update"):
    """Retries the same payload and ID. Do not log URLs, tokens or video addresses."""
    request = Request(
        base.rstrip("/") + endpoint,
        data=json.dumps(payload).encode(),
        headers={"Content-Type": "application/json", "Authorization": f"Bearer {token}"},
        method="POST",
    )
    for attempt in range(attempts):
        try:
            with urlopen(request, timeout=3) as response:
                if response.status in (200, 201):
                    return True
        except HTTPError as error:
            print(f"Sync HTTP {error.code}", flush=True)
            if 400 <= error.code < 500:
                return False
        except (URLError, TimeoutError, OSError):
            print("Sync unavailable; queued counts retained.", flush=True)
        if attempt + 1 < attempts:
            time.sleep(2**attempt)
    return False


class Outbox:
    """Atomic queue for a single worker. Do not share a path across processes."""

    def __init__(self, path):
        self.path = Path(path)
        self.pending = json.loads(self.path.read_text()) if self.path.exists() else []
        if not isinstance(self.pending, list):
            raise ValueError("Invalid outbox file; preserve it for recovery")

    def save(self):
        self.path.parent.mkdir(parents=True, exist_ok=True)
        temporary = self.path.with_suffix(".tmp")
        with temporary.open("w") as f:
            json.dump(self.pending, f)
            f.flush()
            os.fsync(f.fileno())
        temporary.replace(self.path)

    def add(self, dataset, count, event_id=None, camera_id=None, source="vision"):
        if not isinstance(count, int) or count < 0:
            raise ValueError("Count must be a nonnegative integer")
        if not count:
            return
        while count > 0:
            size = min(count, MAX_BATCH)
            batch = {"dataset": dataset, "id": uuid.uuid4().hex, "source": source, "count": size}
            if event_id:
                batch["eventId"] = event_id
            if camera_id:
                batch["cameraId"] = camera_id
            self.pending.append(batch)
            count -= size
        self.save()

    def flush(self, send):
        while self.pending:
            if not send(self.pending[0]):
                return False
            self.pending.pop(0)
            self.save()
        return True


def new_ids(seen, ids):
    fresh = set(ids) - seen
    seen.update(fresh)
    return len(fresh)


def is_stream(source):
    return source.lower().startswith(("rtsp://", "http://", "https://"))


class CrossingCounter:
    """Counts people whose feet cross a line, in normalized 0..1 coordinates.

    The line is horizontal at `line`, or any straight line through `points`. For a line drawn
    left to right, "down" means moving from above the line to below it.
    """

    def __init__(
        self, line=0.5, direction="down", deadband=0.025, confirm_frames=2, max_gap=90, points=None
    ):
        if direction not in ("down", "up"):
            raise ValueError("Invalid line or direction")
        if points is None:
            if not 0.05 <= line <= 0.95:
                raise ValueError("Invalid line or direction")
            self.points = None
        else:
            self.points = validate_points(points)
        self.line, self.direction, self.deadband = line, direction, deadband
        self.confirm_frames, self.max_gap = confirm_frames, max_gap
        self.tracks = {}
        self.frame = 0

    def reset(self):
        self.tracks.clear()
        self.frame = 0

    def signed_distance(self, x, y):
        """Signed distance to the line in normalized units; positive is the "down" side."""
        if self.points is None:
            return y - self.line
        (x1, y1), (x2, y2) = self.points
        length = math.hypot(x2 - x1, y2 - y1)
        return ((x2 - x1) * (y - y1) - (y2 - y1) * (x - x1)) / length

    def observe(self, tracks):
        """Takes (track_id, y) for a horizontal line or (track_id, x, y) for any line."""
        self.frame += 1
        entries = exits = 0
        self.tracks = {k: v for k, v in self.tracks.items() if self.frame - v[3] <= self.max_gap}
        for track_id, *coords in tracks:
            x, y = (0.5, coords[0]) if len(coords) == 1 else coords
            if not (0 <= x <= 1 and 0 <= y <= 1):
                continue
            distance = self.signed_distance(x, y)
            side = -1 if distance < -self.deadband else 1 if distance > self.deadband else 0
            stable, candidate, count, _last = self.tracks.get(track_id, (0, 0, 0, self.frame))
            if side == 0 or side == stable:
                candidate, count = 0, 0
            else:
                count = count + 1 if candidate == side else 1
                candidate = side
                if count >= self.confirm_frames:
                    if stable:
                        down = stable == -1 and side == 1
                        if down == (self.direction == "down"):
                            entries += 1
                        else:
                            exits += 1
                    stable, candidate, count = side, 0, 0
            self.tracks[track_id] = (stable, candidate, count, self.frame)
        return entries, exits


def validate_points(points):
    """Returns ((x1, y1), (x2, y2)) as floats, or raises ValueError."""
    try:
        (x1, y1), (x2, y2) = points
        values = [float(v) for v in (x1, y1, x2, y2)]
    except (TypeError, ValueError) as error:
        raise ValueError("Line points must be four numbers") from error
    if not all(math.isfinite(v) and 0 <= v <= 1 for v in values):
        raise ValueError("Line points must be between 0 and 1")
    x1, y1, x2, y2 = values
    if math.hypot(x2 - x1, y2 - y1) < 0.1:
        raise ValueError("Line points must be at least 0.1 apart")
    return (x1, y1), (x2, y2)


def parse_points(value):
    """argparse type for --line-points x1,y1,x2,y2 (normalized to the frame)."""
    parts = value.split(",")
    if len(parts) != 4:
        raise argparse.ArgumentTypeError("Use x1,y1,x2,y2")
    try:
        return validate_points(((parts[0], parts[1]), (parts[2], parts[3])))
    except ValueError as error:
        raise argparse.ArgumentTypeError(str(error)) from error


class NullBox:
    """Offline mode: nothing is queued or sent. Counts are only printed."""

    pending = ()

    def add(self, *args, **kwargs):
        pass

    def flush(self, send):
        return True


def local_base(value):
    p = urlsplit(value)
    if (
        p.scheme != "http"
        or p.hostname not in ("127.0.0.1", "localhost", "::1")
        or p.username
        or p.password
        or p.path not in ("", "/")
        or p.query
        or p.fragment
    ):
        raise argparse.ArgumentTypeError("Use a local HTTP API base")
    return value


def valid_id(value):
    if not ID_RE.fullmatch(value):
        raise argparse.ArgumentTypeError("Use 1–100 letters, digits, underscores or hyphens")
    return value


def process_video(args, box, send, heartbeat):
    import cv2
    from ultralytics import YOLO

    capture = None
    points = getattr(args, "line_points", None)
    counter = CrossingCounter(args.line, args.direction, points=points)
    entries = exits = 0
    model = None
    last_sent = 0.0
    failures = 0
    synced = True
    failed = False
    try:
        while True:
            if capture is None or not capture.isOpened():
                if capture is not None:
                    capture.release()
                heartbeat("reconnecting", "Opening source")
                capture = cv2.VideoCapture(args.video)
                if not capture.isOpened():
                    if not is_stream(args.video):
                        raise RuntimeError("Unable to open video")
                    time.sleep(RECONNECT_SECONDS)
                    continue
                model = YOLO(args.model)
                counter.reset()
            has_frame, frame = capture.read()
            if not has_frame:
                if not is_stream(args.video):
                    break
                capture.release()
                capture = None
                heartbeat("reconnecting", "Source unavailable")
                time.sleep(RECONNECT_SECONDS)
                continue

            result = model.track(
                frame,
                classes=[0],
                persist=True,
                tracker="bytetrack.yaml",
                verbose=False,
                save=False,
                save_txt=False,
                save_crop=False,
            )[0]
            tracks = []
            if result.boxes is not None and result.boxes.id is not None:
                ids = result.boxes.id.int().cpu().tolist()
                boxes = result.boxes.xyxyn.cpu().tolist()
                tracks = [
                    (track_id, (bbox[0] + bbox[2]) / 2, bbox[3])
                    for track_id, bbox in zip(ids, boxes, strict=True)
                ]
            entered, exited = counter.observe(tracks)
            if entered:
                box.add(args.dataset, entered, args.event, args.camera, "entry")
                entries += entered
            if exited:
                box.add(args.dataset, exited, args.event, args.camera, "exit")
                exits += exited

            if time.monotonic() - last_sent >= SEND_INTERVAL_SECONDS:
                synced = box.flush(send)
                heartbeat(
                    "online", "Crossing counter active" if synced else "Counts queued; sync pending"
                )
                failures = 0 if synced else failures + 1
                if failures >= 5:
                    raise RuntimeError("Persistent API delivery failure")
                last_sent = time.monotonic()

            if args.preview:
                view = result.plot()
                height, width = view.shape[:2]
                if points:
                    (x1, y1), (x2, y2) = points
                    start = (int(x1 * (width - 1)), int(y1 * (height - 1)))
                    end = (int(x2 * (width - 1)), int(y2 * (height - 1)))
                else:
                    y = int(height * args.line)
                    start, end = (0, y), (width - 1, y)
                cv2.line(view, start, end, (80, 200, 110), 2)
                cv2.putText(
                    view,
                    f"Entries {entries} | Exits {exits}",
                    (15, 30),
                    cv2.FONT_HERSHEY_SIMPLEX,
                    0.8,
                    (80, 200, 110),
                    2,
                )
                cv2.imshow("CrowdX local preview", view)
                if cv2.waitKey(1) & 0xFF == ord("q"):
                    break
    except KeyboardInterrupt:
        print("Stopping…")
    except Exception as error:
        failed = True
        print("Worker error:", type(error).__name__, flush=True)
    finally:
        if capture is not None:
            capture.release()
        if args.preview:
            cv2.destroyAllWindows()
        synced = box.flush(send)
        heartbeat(
            "error" if failed else "stopped",
            (
                "Worker failed"
                if failed
                else ("Run complete" if synced else "Counts retained in outbox")
            ),
        )
        if isinstance(box, NullBox):
            print(f"Entries {entries}; exits {exits}; offline run, nothing sent", flush=True)
        else:
            print(f"Entries {entries}; exits {exits}; outbox synced: {synced}", flush=True)
    if failed or not synced:
        raise SystemExit(
            "Check the source/worker, then use --flush-only for queued batches. "
            "Do not replay video to retry delivery."
        )


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--video", help="Authorized local video or camera stream address")
    parser.add_argument("--model", default="yolov8n.pt")
    parser.add_argument("--dataset", choices=["demo", "live"], default="demo")
    parser.add_argument("--event", type=valid_id, default="first-event")
    parser.add_argument("--camera", type=valid_id, default="camera-1")
    parser.add_argument(
        "--line", type=float, default=0.5, help="Horizontal line as fraction of frame height"
    )
    parser.add_argument(
        "--line-points",
        type=parse_points,
        metavar="X1,Y1,X2,Y2",
        help="Counting line through two points (fractions of width and height). "
        "Replaces --line. For a left-to-right line, entries go from above to below",
    )
    parser.add_argument(
        "--offline",
        action="store_true",
        help="Count a video and print the totals. No server, token or outbox is used",
    )
    parser.add_argument(
        "--direction",
        choices=["down", "up"],
        default="down",
        help="Entry direction across the line",
    )
    parser.add_argument("--base", type=local_base, default="http://127.0.0.1:3000")
    parser.add_argument("--outbox", help="Unique durable queue path for this worker")
    parser.add_argument("--flush-only", action="store_true")
    parser.add_argument("--preview", action="store_true")
    args = parser.parse_args()
    if not 0.05 <= args.line <= 0.95:
        parser.error("--line must be between 0.05 and 0.95")
    if args.offline:
        if args.flush_only:
            parser.error("--flush-only cannot be combined with --offline")
        if not args.video or not Path(args.video).is_file():
            parser.error("--offline needs an existing local video file")
        process_video(args, NullBox(), lambda payload: True, lambda status, detail: True)
        return
    token = os.environ.get("CROWDX_TOKEN")
    if not token:
        parser.error("Set CROWDX_TOKEN to the local operator token")
    path = Path(args.outbox or f".crowdx-outbox/{args.dataset}-{args.event}-{args.camera}.json")
    path.parent.mkdir(parents=True, exist_ok=True)
    import fcntl

    with path.with_suffix(".lock").open("a") as lock:
        try:
            fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except BlockingIOError:
            parser.error("Another worker is using this queue")
        box = Outbox(path)

        def send(payload):
            return deliver(args.base, token, payload, attempts=1)

        def heartbeat(status, detail):
            return deliver(
                args.base,
                token,
                {
                    "dataset": args.dataset,
                    "eventId": args.event,
                    "cameraId": args.camera,
                    "status": status,
                    "detail": detail,
                },
                attempts=1,
                endpoint="/api/cameras",
            )

        if not box.flush(send):
            raise SystemExit(
                "Pending counts could not sync; no video processed. Retry --flush-only."
            )
        if args.flush_only:
            print("Outbox synced.")
            return
        if not args.video or not (is_stream(args.video) or Path(args.video).is_file()):
            parser.error("Provide existing authorized video or stream")
        if not heartbeat("reconnecting", "Starting worker"):
            raise SystemExit("Cannot connect to selected event. Check token and event ID.")
        process_video(args, box, send, heartbeat)


if __name__ == "__main__":
    main()
