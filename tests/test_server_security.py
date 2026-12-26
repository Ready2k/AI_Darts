"""Who may call the API, and what input it accepts. Needs `httpx` (TestClient).
Run: python3 tests/test_server_security.py"""
import os
import sys
import tempfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "src"))
# The server writes config, logs and history relative to the working directory.
os.chdir(tempfile.mkdtemp())
os.environ["DETECTION_SOURCE"] = "native"

from fastapi.testclient import TestClient
from starlette.websockets import WebSocketDisconnect

import detect
import server

passed = failed = 0


def check(name, cond):
    global passed, failed
    print(f"  {'OK ' if cond else 'FAIL'} {name}")
    passed, failed = passed + bool(cond), failed + (not cond)


exits = []
server.os._exit = exits.append          # never really exit
detect.are_cameras_present = lambda: False

UI = {"origin": "http://localhost:5173"}
EVIL = {"origin": "https://evil.example"}


def client(ip="127.0.0.1", host="localhost:8000"):
    return TestClient(server.app, base_url=f"http://{host}", client=(ip, 50000))


local = client()

# ── pages ──
check("UI origin allowed", local.get("/api/game", headers=UI).status_code == 200)
check("UI gets CORS header", local.get("/api/game", headers=UI)
      .headers.get("access-control-allow-origin") == UI["origin"])
check("no-origin client allowed", local.get("/api/game").status_code == 200)
for origin in ("https://evil.example", "null", "http://localhost.evil.example",
               "http://localhost@evil.example", "http://192.168.1.20:5173"):
    check(f"origin refused: {origin}",
          local.post("/api/game/undo", headers={"origin": origin}).status_code == 403)
check("rebound host refused",
      client(host="evil.example:8000").get("/api/history").status_code == 403)
check("cross-site image refused", local.get(
      "/api/game", headers={"sec-fetch-site": "cross-site"}).status_code == 403)
check("cross-site image from trusted page allowed", local.get(
      "/api/game", headers={"sec-fetch-site": "cross-site",
                            "referer": "http://127.0.0.1:5173/"}).status_code == 200)
check("preflight from UI allowed", local.options("/api/game/new", headers={
      **UI, "access-control-request-method": "POST",
      "access-control-request-headers": "content-type"}).status_code == 200)


def ws_opens(headers):
    try:
        with local.websocket_connect("/ws/game", headers=headers) as ws:
            ws.receive_json()
        return True
    except WebSocketDisconnect:
        return False


check("UI websocket allowed", ws_opens({"host": "localhost:8000", **UI}))
check("hostile websocket refused", not ws_opens({"host": "localhost:8000", **EVIL}))

# ── shutdown ──
check("shutdown refused for hostile page",
      local.post("/api/shutdown", headers=EVIL).status_code == 403)
check("shutdown refused for another machine",
      client(ip="192.168.1.50").post("/api/shutdown", headers=UI).status_code == 403)
check("nothing exited", exits == [])
with client() as running:               # keeps one event loop for the delayed exit
    check("shutdown allowed from this machine",
          running.post("/api/shutdown", headers=UI).status_code == 200)
    import time
    time.sleep(0.6)
check("server exits", exits == [0])

# ── input ──
detect.new_game(players=["A"], start_score=501)
JSON = {**UI, "content-type": "application/json"}
for body in ('{"x_mm": NaN, "y_mm": 0}', '{"x_mm": "a", "y_mm": 0}', '{}', '[]', 'x'):
    check(f"bad position refused: {body}", local.post(
          "/api/game/correct", content=body, headers=JSON).status_code == 400)
check("good position accepted", local.post(
      "/api/debug/simulate_hit", json={"x_mm": 0, "y_mm": 103}, headers=UI)
      .json()["label"] == "Triple 20")
check("non-object event refused", local.post(
      "/api/event/detect", content="[]", headers=JSON).status_code == 400)
check("mouse event needs coordinates", local.post(
      "/api/event/align", json={"type": "mousedown"}, headers=UI).status_code == 400)
codes = {local.post("/api/event/detect", json={"type": "keydown", "key": "x"},
                    headers=UI).status_code for _ in range(server.MAX_QUEUED_EVENTS + 1)}
check("event queue is bounded", codes == {200, 503}
      and len(server.DETECT_EVENTS) == server.MAX_QUEUED_EVENTS)
for cfg in ({"autodarts_url": "http://localhost:3180/"}, {"autodarts_url": "ws://"},
            {"source": "other"}):
    check(f"bad config refused: {cfg}",
          local.post("/api/config", json=cfg, headers=UI).status_code == 400)
check("good config accepted", local.post("/api/config", json={
      "source": "native", "autodarts_url": "ws://localhost:3180/api/events"},
      headers=UI).status_code == 200)

# ── the arena ──
def played_in(**more):
    local.post("/api/game/new", json={"players": ["A", "B"], "mode": "X01", "start_score": 501, **more}, headers=UI)
    return local.get("/api/game", headers=UI).json().get("venue")


check("a match is played in the arena picked", played_in(venue="home") == "home")
check("the next one isn't, unless it says so", played_in() == "large")
check("an unknown arena is the default", played_in(venue="moon") == "large" and played_in(venue=["home"]) == "large")

print(f"\n{passed} passed, {failed} failed")
sys.exit(1 if failed else 0)
