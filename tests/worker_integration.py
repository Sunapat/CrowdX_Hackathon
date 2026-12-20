"""Exercise the Python crossing counter -> persistent queue -> Node API -> SQLite."""

import json
import os
import socket
import subprocess
import sys
import tempfile
import time
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "vision"))
from ai_node import CrossingCounter, Outbox, deliver  # noqa: E402

with socket.socket() as sock:
    sock.bind(("127.0.0.1", 0))
    port = sock.getsockname()[1]
token = "integration-test-only-123456789"
base = f"http://127.0.0.1:{port}"
with tempfile.TemporaryDirectory() as tmp:
    proc = subprocess.Popen(
        ["node", "server.js"],
        cwd=ROOT,
        env={
            **os.environ,
            "PORT": str(port),
            "CROWDX_TOKEN": token,
            "CROWDX_DB": str(Path(tmp) / "test.sqlite"),
        },
        stdout=subprocess.DEVNULL,
    )
    try:
        for _ in range(60):
            if proc.poll() is not None:
                raise RuntimeError("Server failed")
            try:
                urllib.request.urlopen(base + "/api/health", timeout=1).close()
                break
            except OSError:
                time.sleep(0.1)
        else:
            raise RuntimeError("Server unavailable")
        counter = CrossingCounter()
        box = Outbox(Path(tmp) / "queue.json")
        for y in [0.2, 0.2, 0.8, 0.8, 0.2, 0.2]:
            entered, exited = counter.observe([(1, y)])
            box.add("live", entered, "first-event", "camera-test", "entry")
            box.add("live", exited, "first-event", "camera-test", "exit")
        assert len(box.pending) == 2
        replay = box.pending[0].copy()
        assert not box.flush(lambda _: False)
        box = Outbox(box.path)

        def send(batch):
            return deliver(base, token, batch, attempts=1)

        assert box.flush(send)
        assert send(replay)
        assert deliver(
            base,
            token,
            {
                "dataset": "live",
                "eventId": "first-event",
                "cameraId": "camera-test",
                "status": "online",
                "detail": "synthetic test",
            },
            attempts=1,
            endpoint="/api/cameras",
        )
        req = urllib.request.Request(
            base + "/api/data?dataset=live&event=first-event",
            headers={"Authorization": "Bearer " + token},
        )
        with urllib.request.urlopen(req) as response:
            s = json.load(response)
        assert s["summary"]["cameraFlow"] == {"entries": 1, "exits": 1}
        assert s["summary"]["counts"] == {"manual": 0, "vision": 0}
        assert s["cameras"][0]["id"] == "camera-test"
        print("Worker/API integration passed (synthetic coordinates, duplicate replay, heartbeat).")
    finally:
        proc.terminate()
        proc.wait(timeout=5)
