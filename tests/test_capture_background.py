"""Background capture must average distinct camera frames.
Run: python3 tests/test_capture_background.py"""
import os
import sys
import threading
import time

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "src"))

import numpy as np

import detect

passed = failed = 0


def check(name, cond):
    global passed, failed
    print(f"  {'OK ' if cond else 'FAIL'} {name}")
    passed, failed = passed + bool(cond), failed + (not cond)


class FakeCapture:
    """Delivers frames of brightness 0, 1, 2, … at a fixed rate."""

    def __init__(self, fps=200, limit=None):
        self.fps, self.limit, self.n = fps, limit, 0

    def isOpened(self):
        return True

    def read(self):
        time.sleep(1 / self.fps)
        if self.limit is not None and self.n >= self.limit:
            return False, None
        frame = np.full((48, 64, 3), self.n, np.uint8)
        self.n += 1
        return True, frame

    def release(self):
        pass


def make_reader(cap):
    real = detect.cv2.VideoCapture
    detect.cv2.VideoCapture = lambda _index: cap
    try:
        return detect.CameraReader(0)
    finally:
        detect.cv2.VideoCapture = real


# An idle poll returns the same object; a new frame is a different one.
reader = make_reader(FakeCapture())
reader._frame = np.zeros((2, 2, 3), np.uint8)
check("unchanged frame is the same object", reader.get_frame() is reader.get_frame())

# 10 warm-up + 10 averaged frames of brightness 0,1,2,… average to about 14.5 or
# more. Counting one early frame repeatedly would give a value near 0.
cap = FakeCapture()
reader = make_reader(cap).start()
bgs, _, _ = detect.capture_background([reader], n_frames=10, warmup_frames=10)
reader.stop()
check("consumed at least 20 distinct frames", cap.n >= 20)
check("averaged later, distinct frames", bgs[0].mean() >= 14)

# A stalled camera ends at the timeout with the frames it did deliver.
reader = make_reader(FakeCapture(limit=3)).start()
t0 = time.time()
bgs, _, _ = detect.capture_background([reader], n_frames=10, warmup_frames=0,
                                      per_cam_timeout=0.4)
reader.stop()
check("stalled camera doesn't hang", time.time() - t0 < 2)

# Stopping detection interrupts a capture instead of waiting out the timeout.
reader = make_reader(FakeCapture(limit=0)).start()
stop = threading.Event()
threading.Timer(0.1, stop.set).start()
t0 = time.time()
bgs, _, _ = detect.capture_background([reader], stop=stop)
reader.stop()
check("stop event ends capture early", time.time() - t0 < 2 and bgs == {})

print(f"\n{passed} passed, {failed} failed")
sys.exit(1 if failed else 0)
