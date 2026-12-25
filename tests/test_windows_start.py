"""Start the whole app on Windows as a player would, and stop it again: start.bat,
the pages, a dart from a pretend Autodarts, a phone joining, Ctrl+C, stop.bat.
It leaves a match behind, so use a spare copy of the project.
Run: python tests/test_windows_start.py (the first run installs everything)"""
import json
import os
import re
import signal
import subprocess
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PYTHON = ROOT / ".venv" / "Scripts" / "python.exe"
API = "http://localhost:8000/api"
passed = failed = 0

if sys.platform != "win32":
    print("Skipped: this is for Windows.")
    sys.exit(0)


def check(name, cond):
    global passed, failed
    print(f"  {'OK ' if cond else 'FAIL'} {name}", flush=True)
    passed, failed = passed + bool(cond), failed + (not cond)


web = urllib.request.build_opener(urllib.request.ProxyHandler({}))


def ask(url, body=None, **headers):
    data = None if body is None else json.dumps(body).encode()
    request = urllib.request.Request(url, data, {"content-type": "application/json", **headers})
    with web.open(request, timeout=20) as r:
        return r.headers.get("content-type"), r.read().decode("utf-8")


def answers(url):
    try:
        return bool(ask(url))
    except OSError:
        return False


def wait(what, seconds):
    end = time.monotonic() + seconds
    while time.monotonic() < end:
        if what():
            return True
        time.sleep(0.5)
    return False


up = lambda: answers(f"{API}/game") and answers("http://localhost:5173/")
down = lambda: not answers(f"{API}/game") and not answers("http://localhost:5173/")


def start(*args, seconds=600):
    began = time.monotonic()
    app = subprocess.Popen(["cmd", "/c", str(ROOT / "start.bat"), "--no-browser", *args],
                           stdin=subprocess.DEVNULL, creationflags=subprocess.CREATE_NEW_PROCESS_GROUP)
    ok = wait(lambda: app.poll() is not None or up(), seconds) and app.poll() is None
    check(f"start.bat {' '.join(args)} starts the app ({time.monotonic() - began:.0f} s)", ok)
    return app


# ── first start, with everything to install ──
app = start()
check("the main page loads", '<div id="root">' in ask("http://localhost:5173/")[1])
board = subprocess.Popen([str(PYTHON), str(ROOT / "src" / "mock_autodarts.py"), "--delay", "0.3"],
                         stdout=subprocess.DEVNULL)
game = lambda: json.loads(ask(f"{API}/game")[1])
ask(f"{API}/game/new", {"players": ["Zoë", "Sam"], "mode": "X01", "start_score": 501})
check("Autodarts connects", wait(lambda: (game().get("autodarts") or {}).get("connected"), 30))
check("and its darts score", wait(lambda: any(p["remaining"] < 501 for p in game()["players"]), 30))
board.kill()
check("the darts are saved", wait(lambda: list((ROOT / "throws").glob("*.json")), 5))

# ── phones ──
ask(f"{API}/party/open", {})
sys.path.insert(0, str(ROOT / "src"))
listing = subprocess.run(["netstat", "-ano", "-p", "TCP"], capture_output=True, text=True, errors="replace").stdout
port = int(re.search(r"0\.0\.0\.0:(87(?:6[5-9]|7[0-4]))\s", listing).group(1))
found = subprocess.run([str(PYTHON), "-c", "import sys; sys.path.insert(0, 'src'); import party; print(*party.lan_addresses())"],
                       cwd=ROOT, capture_output=True, text=True).stdout.split()
print("  this computer's addresses:", found)
check("finds this computer's address", bool(found) and answers(f"http://{found[0]}:{port}/"))
page = ask(f"http://{found[0]}:{port}/")[1]
script = re.search(r'src="(/assets/[^"]+\.js)"', page)
check("the phone page is built", script)
check("and its program has the right type", script and ask(f"http://{found[0]}:{port}{script[1]}")[0].startswith("text/javascript"))

snapshot = json.loads(ask(f"{API}/debug/snapshot", {})[1])
log = (ROOT / snapshot["folder"] / "logs.txt").read_text(encoding="utf-8")
check("a debug snapshot holds this session's log", "phones can join" in log)

# ── starting twice, stopping ──
second = start(seconds=120)
check("starting again replaces the first copy", wait(lambda: app.poll() is not None, 20) and up())
second.send_signal(signal.CTRL_BREAK_EVENT)     # as Ctrl+C, which a test can't send
check("Ctrl+C stops everything", wait(lambda: second.poll() is not None and down(), 20))

third = start("--production", seconds=180)
subprocess.run(["cmd", "/c", str(ROOT / "stop.bat")], stdin=subprocess.DEVNULL)
check("stop.bat stops everything", wait(lambda: third.poll() is not None and down(), 20))

fourth = start(seconds=120)
ask(f"{API}/shutdown", {})
check("so does the button on the page", wait(lambda: fourth.poll() is not None and down(), 20))

print(f"\n{passed} passed, {failed} failed")
sys.exit(1 if failed else 0)
