"""Start and stop Big Stage Darts on Windows. Run through start.bat and stop.bat,
which use the Python in .venv. The Mac and Linux version is start.sh.

There is no camera check: on Windows, Autodarts reads the darts."""

import http.client
import json
import os
import re
import shutil
import signal
import socket
import subprocess
import sys
import time
import webbrowser
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
FRONTEND = ROOT / "frontend"
SERVER = ROOT / "src" / "server.py"
VITE = FRONTEND / "node_modules" / "vite" / "bin" / "vite.js"
PAGE = "http://localhost:5173"
PORTS = {8000: "the game server", 5173: "the screen"}
NODE = (22, 12)


def fail(message):
    print(f"\n{message}")
    sys.exit(1)


# ── Stopping ────────────────────────────────────────────────────────────────

def ours():
    """Process ids of this copy of the app. Everything is started with its full
    path, so other programs, and other copies, are left alone."""
    script = ("[Console]::OutputEncoding = [Text.Encoding]::UTF8; "
              "Get-CimInstance Win32_Process | Select-Object ProcessId, CommandLine | ConvertTo-Json -Compress")
    out = subprocess.run(["powershell", "-NoProfile", "-Command", script],
                         stdin=subprocess.DEVNULL, capture_output=True).stdout
    marks = [str(SERVER).lower(), str(FRONTEND / "node_modules").lower() + os.sep]
    try:
        processes = json.loads(out.decode("utf-8", "replace"))
    except ValueError:
        return []
    return [p["ProcessId"] for p in processes
            if any(mark in (p["CommandLine"] or "").lower() for mark in marks)]


def stop():
    """Stop every process of the app. True if something was running."""
    if not ours():
        return False
    # Ask first, so debug recordings are finished and the cameras let go.
    try:
        server = http.client.HTTPConnection("127.0.0.1", 8000, timeout=8)
        server.request("POST", "/api/shutdown")
        server.getresponse().read()
        time.sleep(1)
    except (OSError, http.client.HTTPException):
        pass
    for pid in ours():
        subprocess.run(["taskkill", "/PID", str(pid), "/T", "/F"], capture_output=True)
    return True


# ── Getting ready ───────────────────────────────────────────────────────────

def find_node():
    node, npm = shutil.which("node"), shutil.which("npm")
    get_it = ("Get the LTS version from https://nodejs.org\n"
              "then close this window and start again.")
    if not node or not npm:
        fail(f"Node.js is needed for the screen. {get_it}")
    version = subprocess.run([node, "--version"], capture_output=True, text=True).stdout.strip()
    if tuple(int(n) for n in re.findall(r"\d+", version)[:2]) < NODE:
        fail(f"Node.js {version} is too old; {NODE[0]}.{NODE[1]} or newer is needed. {get_it}")
    return node, npm


def install(npm):
    """Fetch what is missing. An update can bring new packages."""
    wanted = (ROOT / "requirements.txt").read_text(encoding="utf-8")
    done = ROOT / ".venv" / "installed-requirements.txt"
    if not done.exists() or done.read_text(encoding="utf-8") != wanted:
        print("Installing the Python packages...")
        if subprocess.run([sys.executable, "-m", "pip", "install", "--disable-pip-version-check",
                           "-q", "-r", str(ROOT / "requirements.txt")]).returncode:
            fail("The Python packages could not be installed. Is this computer online?")
        done.write_text(wanted, encoding="utf-8")

    lock = FRONTEND / "package-lock.json"
    installed = FRONTEND / "node_modules" / ".package-lock.json"
    if not installed.exists() or lock.stat().st_mtime > installed.stat().st_mtime:
        print("Installing the screen's packages...")
        if subprocess.run([npm, "install", "--no-fund", "--no-audit"], cwd=FRONTEND).returncode:
            fail("The screen's packages could not be installed. Is this computer online?")
        installed.touch()


def in_use(port):
    for family, address in ((socket.AF_INET, "127.0.0.1"), (socket.AF_INET6, "::1")):
        try:
            with socket.socket(family, socket.SOCK_STREAM) as s:
                s.settimeout(0.5)
                if s.connect_ex((address, port)) == 0:
                    return True
        except OSError:
            pass
    return False


# ── Running ─────────────────────────────────────────────────────────────────

def run(node, production):
    vite = [node, str(VITE)] + (["preview"] if production else []) + ["--port", "5173", "--strictPort"]
    children = [subprocess.Popen([sys.executable, str(SERVER)], cwd=ROOT)]
    children.append(subprocess.Popen(vite, cwd=FRONTEND))
    alive = lambda: all(c.poll() is None for c in children)
    try:
        while alive() and not all(in_use(port) for port in PORTS):
            time.sleep(0.3)
        if not alive():
            fail("Big Stage Darts could not start. The reason should be a few lines up.")
        print(f"""
===========================================================
Big Stage Darts is running!
Open this in your browser: {PAGE}
Phones: choose "Play with phones" on that page. If Windows
        asks whether Python may use the network, choose Allow.
To stop, press Ctrl+C or close this window.
===========================================================
""", flush=True)
        if "--no-browser" not in sys.argv:
            webbrowser.open(PAGE)
        # "Exit & stop server" on the page ends the backend; the screen follows.
        while alive():
            time.sleep(0.5)
    except KeyboardInterrupt:
        # The children got the Ctrl+C too, so give them time to finish tidily.
        deadline = time.monotonic() + 8
        while children[0].poll() is None and time.monotonic() < deadline:
            time.sleep(0.2)
    finally:
        # Only our own children: another start.bat may have taken over already.
        for child in children:
            if child.poll() is None:
                subprocess.run(["taskkill", "/PID", str(child.pid), "/T", "/F"], capture_output=True)
        print("Stopped.")


def main():
    if sys.platform != "win32":
        fail("This is for Windows. Use ./start.sh here.")
    if "--stop" in sys.argv:
        print("Stopped." if stop() else "Nothing running.")
        return
    signal.signal(signal.SIGBREAK, signal.default_int_handler)
    os.environ["PYTHONUTF8"] = "1"          # logs and output hold more than cp1252 can
    production = "--production" in sys.argv or os.environ.get("DARTS_FRONTEND_MODE") == "production"

    node, npm = find_node()
    if stop():
        print("Stopped the copy that was already running.")
    for port, what in PORTS.items():
        if in_use(port):
            fail(f"Another program is using port {port}, which {what} needs. Close it and start again.")
    install(npm)
    print("Building the phone pages...")
    if subprocess.run([node, str(VITE), "build", "--config", "vite.phone.config.js",
                       "--logLevel", "error"], cwd=FRONTEND).returncode:
        print("Could not build the phone pages. Everything else still works.")
    if production:
        print("Building the screen...")
        if subprocess.run([node, str(VITE), "build"], cwd=FRONTEND).returncode:
            fail("The screen could not be built.")
    run(node, production)


if __name__ == "__main__":
    main()
