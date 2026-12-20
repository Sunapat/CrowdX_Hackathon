import tempfile
import unittest
from pathlib import Path

from ai_node import Outbox, is_stream, new_ids


class WorkerTests(unittest.TestCase):
    def test_stream_addresses(self):
        self.assertTrue(is_stream("rtsp://camera/stream"))
        self.assertFalse(is_stream("video.mp4"))

    def test_duplicate_tracks(self):
        seen = set()
        self.assertEqual(new_ids(seen, [1, 1, 2]), 2)
        self.assertEqual(new_ids(seen, [2, 3]), 1)

    def test_retry_persists_same_id(self):
        with tempfile.TemporaryDirectory() as d:
            path = Path(d) / "outbox.json"
            box = Outbox(path)
            box.add("demo", 3)
            original = box.pending[0].copy()
            self.assertFalse(box.flush(lambda p: False))
            box = Outbox(path)
            self.assertEqual(box.pending[0], original)
            self.assertTrue(box.flush(lambda p: p == original))
            self.assertEqual(Outbox(path).pending, [])

    def test_zero_does_not_enqueue(self):
        with tempfile.TemporaryDirectory() as d:
            box = Outbox(Path(d) / "outbox.json")
            box.add("demo", 0)
            self.assertEqual(box.pending, [])


class CrossingTests(unittest.TestCase):
    def test_entries_and_exits(self):
        from ai_node import CrossingCounter

        c = CrossingCounter()
        for y in (0.2, 0.2, 0.5, 0.8):
            self.assertEqual(c.observe([(7, y)]), (0, 0))
        self.assertEqual(c.observe([(7, 0.8)]), (1, 0))
        self.assertEqual(c.observe([(7, 0.8)]), (0, 0))
        self.assertEqual(c.observe([(7, 0.2)]), (0, 0))
        self.assertEqual(c.observe([(7, 0.2)]), (0, 1))

    def test_jitter_and_new_ids_do_not_count(self):
        from ai_node import CrossingCounter

        c = CrossingCounter()
        for y in (0.49, 0.51, 0.48, 0.52, 0.5):
            self.assertEqual(c.observe([(1, y)]), (0, 0))
        self.assertEqual(c.observe([(2, 0.8)]), (0, 0))
        self.assertEqual(c.observe([(2, 0.8)]), (0, 0))

    def test_expiry_reverse_direction_and_reset(self):
        from ai_node import CrossingCounter

        c = CrossingCounter(direction="up", max_gap=2)
        c.observe([(3, 0.8)])
        c.observe([(3, 0.8)])
        c.observe([(3, 0.2)])
        self.assertEqual(c.observe([(3, 0.2)]), (1, 0))
        for _ in range(4):
            c.observe([])
        c.observe([(3, 0.8)])
        self.assertEqual(c.observe([(3, 0.8)]), (0, 0))
        c.reset()
        c.observe([(3, 0.2)])
        self.assertEqual(c.observe([(3, 0.2)]), (0, 0))

    def test_queue_scopes_crossing_events(self):
        with tempfile.TemporaryDirectory() as d:
            box = Outbox(Path(d) / "queue.json")
            box.add("live", 2, "event1", "camera1", "entry")
            self.assertEqual(box.pending[0]["eventId"], "event1")
            self.assertEqual(box.pending[0]["cameraId"], "camera1")
            self.assertEqual(box.pending[0]["source"], "entry")


class DiagonalLineTests(unittest.TestCase):
    def test_diagonal_line_counts_both_directions(self):
        from ai_node import CrossingCounter

        c = CrossingCounter(points=((0.0, 1.0), (1.0, 0.0)))
        for _ in range(2):
            self.assertEqual(c.observe([(1, 0.2, 0.2)]), (0, 0))
        self.assertEqual(c.observe([(1, 0.8, 0.8)]), (0, 0))
        self.assertEqual(c.observe([(1, 0.8, 0.8)]), (1, 0))
        self.assertEqual(c.observe([(1, 0.2, 0.2)]), (0, 0))
        self.assertEqual(c.observe([(1, 0.2, 0.2)]), (0, 1))

    def test_direction_swaps_entries_and_exits(self):
        from ai_node import CrossingCounter

        c = CrossingCounter(direction="up", points=((0.0, 1.0), (1.0, 0.0)))
        for point in ((0.2, 0.2), (0.2, 0.2), (0.8, 0.8)):
            c.observe([(1, *point)])
        self.assertEqual(c.observe([(1, 0.8, 0.8)]), (0, 1))

    def test_horizontal_points_match_default_line(self):
        from ai_node import CrossingCounter

        by_points = CrossingCounter(points=((0.0, 0.5), (1.0, 0.5)))
        by_line = CrossingCounter(line=0.5)
        for y in (0.2, 0.2, 0.8, 0.8, 0.2, 0.2):
            self.assertEqual(by_points.observe([(4, 0.3, y)]), by_line.observe([(4, y)]))

    def test_moving_along_the_line_does_not_count(self):
        from ai_node import CrossingCounter

        c = CrossingCounter(points=((0.0, 1.0), (1.0, 0.0)))
        for t in (0.2, 0.2, 0.4, 0.4, 0.7, 0.7):
            self.assertEqual(c.observe([(2, t, 1 - t - 0.3)]), (0, 0))

    def test_invalid_points_are_rejected(self):
        from ai_node import CrossingCounter, parse_points

        with self.assertRaises(ValueError):
            CrossingCounter(points=((0.2, 0.2), (0.25, 0.2)))
        with self.assertRaises(ValueError):
            CrossingCounter(points=((0.0, 0.0), (1.5, 0.5)))
        with self.assertRaises(ValueError):
            CrossingCounter(points=((0.0, 0.0), (float("nan"), 0.5)))
        self.assertEqual(parse_points("0.1,0.9,0.8,0.2"), ((0.1, 0.9), (0.8, 0.2)))
        import argparse

        for bad in ("1,2,3", "a,b,c,d", "0,0,2,2"):
            with self.assertRaises(argparse.ArgumentTypeError):
                parse_points(bad)

    def test_offline_box_keeps_nothing(self):
        from ai_node import NullBox

        box = NullBox()
        box.add("live", 3, "event1", "camera1", "entry")
        self.assertTrue(box.flush(lambda payload: False))
        self.assertEqual(list(box.pending), [])


class WorkerAdapterTests(unittest.TestCase):
    def test_mock_frame_adapter_crossing_and_heartbeat(self):
        """Test the actual processing loop using synthetic model results, no inference."""
        import sys
        from types import ModuleType, SimpleNamespace
        from unittest.mock import patch

        from ai_node import process_video

        class Values:
            def __init__(self, values):
                self.values = values

            def int(self):
                return self

            def cpu(self):
                return self

            def tolist(self):
                return self.values

        class Capture:
            def __init__(self, src):
                self.ys = iter([0.2, 0.2, 0.8, 0.8, 0.2, 0.2])

            def isOpened(self):
                return True

            def read(self):
                try:
                    return True, next(self.ys)
                except StopIteration:
                    return False, None

            def release(self):
                pass

        class Model:
            def __init__(self, weights):
                pass

            def track(self, frame, **kwargs):
                assert kwargs["tracker"] == "bytetrack.yaml"
                assert kwargs["persist"] is True and kwargs["classes"] == [0]
                assert kwargs["save"] is False
                return [
                    SimpleNamespace(
                        boxes=SimpleNamespace(
                            id=Values([1]), xyxyn=Values([[0.3, 0.1, 0.4, frame]])
                        )
                    )
                ]

        cv = ModuleType("cv2")
        cv.VideoCapture = Capture
        ul = ModuleType("ultralytics")
        ul.YOLO = Model
        with tempfile.TemporaryDirectory() as d:
            box = Outbox(Path(d) / "queue.json")
            sent = []
            status = []
            args = SimpleNamespace(
                line=0.5,
                direction="down",
                video="test.mp4",
                model="mock.pt",
                preview=False,
                dataset="live",
                event="event1",
                camera="camera1",
            )

            def send(payload):
                sent.append(payload)
                return True

            def heart(state, detail):
                status.append(state)
                return True

            with patch.dict(sys.modules, {"cv2": cv, "ultralytics": ul}):
                process_video(args, box, send, heart)
            self.assertEqual(sum(p["count"] for p in sent if p["source"] == "entry"), 1)
            self.assertEqual(sum(p["count"] for p in sent if p["source"] == "exit"), 1)
            self.assertEqual(status[-1], "stopped")
            self.assertEqual(box.pending, [])

    def test_reference_metrics(self):
        from evaluate_counts import metrics

        self.assertEqual(metrics(10, 8)["percentage_error"], 20)
        self.assertIsNone(metrics(0, 2)["percentage_error"])
        with self.assertRaises(ValueError):
            metrics(-1, 2)


if __name__ == "__main__":
    unittest.main()
