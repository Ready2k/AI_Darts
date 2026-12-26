"""Phone multiplayer: who may join, what a phone may do, what each screen is told.
Needs `httpx` (TestClient). Run: python3 tests/test_party.py"""
import json
import os
import sys
import tempfile
import time
import urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "src"))
# Characters, logs and history are written relative to the working directory.
os.chdir(tempfile.mkdtemp())
os.environ["DETECTION_SOURCE"] = "native"
os.environ["DARTS_PHONE_HOST"] = "192.168.1.20"

from fastapi.testclient import TestClient
from starlette.websockets import WebSocketDisconnect

import ai
import detect
from autodarts_adapter import notation_to_hit
import party as party_module
import server
from party import app, clean_persona, clean_text, parse_ifconfig, parse_windows_routes, party

passed = failed = 0


def check(name, cond):
    global passed, failed
    print(f"  {'OK ' if cond else 'FAIL'} {name}")
    passed, failed = passed + bool(cond), failed + (not cond)


detect.are_cameras_present = lambda: False
phones = TestClient(app, base_url="http://192.168.1.20:8765", client=("192.168.1.31", 50000))
CODE = party.code = "ABC234"
LOOK = {"head": "round", "skin": "#c68642"}


def ask(path, body=None, token=None, method="POST"):
    headers = {"x-phone-token": token} if token else {}
    if method == "GET":
        return phones.get(f"/api/{path}", headers=headers)
    return phones.post(f"/api/{path}", json=body or {}, headers=headers)


def join(name, code=CODE):
    return ask("join", {"code": code, "name": name})


# ── joining ──
check("wrong code refused", join("Sam", "ZZZ999").status_code == 403)
check("missing code refused", ask("join", {"name": "Sam"}).status_code == 403)
check("empty name refused", join("  ").status_code == 400)
check("computer's name refused", join(ai.NEMESIS_NAME).status_code == 409)
sam = join("Sam", "abc 234").json()
check("code may be typed loosely", sam["name"] == "Sam" and len(sam["token"]) > 20)
check("alone, you play the computer", party.setup["computer"] and party.setup["players"] == ["Sam"])
again = join("sam").json()
check("same name rejoins as the same person", again["name"] == "Sam" and len(party.phones) == 1)
check("the old token stops working", ask("stats", token=sam["token"], method="GET").status_code == 401)
sam = again["token"]
alex = join("Alex").json()["token"]
check("a friend replaces the computer", not party.setup["computer"] and party.setup["players"] == ["Sam", "Alex"])
kim = join("Kim").json()["token"]

for _ in range(party_module.WRONG_CODES):
    join("Eve", "WRONG1")
check("too many wrong codes locks joining, even with the right one", join("Eve").status_code == 429)
party._wrong.clear()

# ── what a phone can't reach ──
for path in ("leave", "setup", "start", "go", "spin", "rematch", "lobby", "end", "fix", "review", "jibe", "character"):
    check(f"{path} needs a token", ask(path).status_code == 401 and ask(path, token="x").status_code == 401)
check("stats needs a token", ask("stats", method="GET").status_code == 401)
main_routes = {r.path for r in server.app.routes if r.path.startswith("/api/")}
for path in sorted(main_routes):
    codes = {phones.request(m, path, headers={"x-phone-token": sam}).status_code for m in ("GET", "POST")}
    check(f"main route closed to phones: {path}", codes <= {404, 405})
check("no path tricks into the source", all(phones.get(p).status_code == 404 for p in (
    "/..%2f..%2fsrc%2fserver.py", "/fonts/..%2f..%2f..%2fpackage.json", "/docs", "/openapi.json")))
check("big bodies refused", phones.post("/api/character", content=b"x" * (party_module.MAX_BODY + 1),
      headers={"x-phone-token": sam}).status_code == 413)
check("bad JSON is a 400", phones.post("/api/setup", content=b"{", headers={"x-phone-token": sam}).status_code == 400)
check("the page can't be framed", "frame-ancestors 'none'" in ask("stats", token=sam, method="GET").headers["content-security-policy"])

# ── setting up and starting ──
for bad in ({"mode": "Chess"}, {"mode": ["501"]}, {"level": "God"}, {"best_of": 2}, {"best_of": True}, {"sets": 2}):
    check(f"setup refused: {bad}", ask("setup", bad, sam).status_code == 400)
ask("setup", {"players": ["Alex", "Sam", "Nobody"], "mode": "301", "best_of": 3, "sets": 5, "double_out": False}, kim)
check("only people here can be picked", party.setup["players"] == ["Sam", "Alex"])
party.rules["start"] = "host"
check("host rule stops others", ask("start", token=alex).status_code == 403 and ask("setup", {"mode": "501"}, alex).status_code == 403)
ask("setup", {"players": []}, sam)
check("nobody playing can't start", ask("start", token=sam).status_code == 409)
ask("setup", {"players": ["Sam"], "computer": False}, sam)
check("one player alone can't start", ask("start", token=sam).status_code == 409)
ask("setup", {"players": ["Sam", "Alex", "Kim"], "mode": "Scram"}, sam)
check("Scram needs two", ask("start", token=sam).status_code == 409)
ask("setup", {"players": ["Sam", "Alex"], "mode": "301"}, sam)
check("host starts", ask("start", token=sam).status_code == 200)
party.rules["start"] = "anyone"
game = detect.GAME
check("game has the right rules", [p.name for p in game.players] == ["Sam", "Alex"]
      and game.start_score == 301 and game.legs_to_win == 2 and game.sets_to_win == 3 and not game.double_out)
check("a second start is refused", ask("start", token=alex).status_code == 409)
check("a rematch mid-game is refused", ask("rematch", token=alex).status_code == 409)

# ── fixing darts ──
check("nothing to fix yet", ask("fix", {"dart": "T20"}, sam).status_code == 409)
throw = lambda name: game.record_hit(*party_module._dart({"dart": name}))
throw("S5")
check("wrong dart fixed", ask("fix", {"dart": "T20"}, sam).status_code == 200 and game.players[0].score == 241)
check("dart taken off", ask("fix", {"remove": True}, alex).status_code == 200 and game.players[0].score == 301)
throw("S20")
check("a watcher can't fix", ask("fix", {"dart": "Miss"}, kim).status_code == 403)
check("a watcher can't end the game", ask("end", token=kim).status_code == 403)
for bad in ("T21", "D0", "20", "T25", "", "S20\n", None):
    check(f"unknown dart refused: {bad!r}", ask("fix", {"dart": bad}, sam).status_code == 400)
for name, label in (("25", 25), ("Bull", 50), ("Miss", 0), ("D16", 32), ("S1", 1)):
    ask("fix", {"dart": name}, sam)
    check(f"{name} scores {label}", game.players[0].score == 301 - label)
check("no review to answer", ask("review", {"none": True}, sam).status_code == 409)
game.enter_review()
check("missed dart added", ask("review", {"dart": "S20"}, sam).status_code == 200 and game.players[0].score == 280)

game.undo()
throw("S20")
throw("S20")
last = game.dart_seq
check("an earlier dart fixed", ask("fix", {"dart": "S1", "seq": last - 1}, sam).status_code == 200 and game.dart_seq == last)
check("an earlier dart taken off", ask("fix", {"remove": True, "seq": last - 1}, sam).status_code == 200 and game.dart_seq == last - 1)
check("no such dart", ask("fix", {"dart": "S1", "seq": 999}, sam).status_code == 409)
check("bad dart number refused", ask("fix", {"dart": "S1", "seq": "1"}, sam).status_code == 400
      and ask("fix", {"dart": "S1", "seq": True}, sam).status_code == 400)

# ── jibes ──
check("jibe sent, markup removed", ask("jibe", {"text": "<b>Nice & slow</b>\n"}, kim).status_code == 200
      and party.jibe["text"] == "bNice slow/b")
check("a jibe is not a cheer", party.jibe["cheer"] is False)
check("jibes need a rest", ask("jibe", {"text": "again"}, kim).status_code == 429)
check("another phone may jibe", ask("jibe", {"text": "x" * 200}, alex).status_code == 200 and len(party.jibe["text"]) == 60)
first = party.jibe["n"]
party.phones[2].last_jibe = 0
check("empty jibe refused", ask("jibe", {"text": " "}, kim).status_code == 400)
party.rules["jibes"] = "off"
check("jibes off", ask("jibe", {"text": "hi"}, kim).status_code == 403)
party.rules["jibes"] = "spoken"
party.jibe["at"] -= party_module.JIBE_SHOWN + 1
check("jibe goes away by itself", party.phone_state()["party"]["jibe"] is None)
party.phones[2].last_jibe = 0
check("cheer sent", ask("jibe", {"text": "Come on!", "cheer": True}, kim).status_code == 200
      and party.phone_state()["party"]["jibe"]["cheer"] is True)
check("each jibe has a new number", party.jibe["n"] > first)

# ── characters ──
check("not a character", ask("character", {"look": "x"}, sam).status_code == 400)
check("character saved", ask("character", {"name": "Slammer", "look": LOOK, "bg": "#112233", "theme": "fanfare"}, sam).status_code == 200)
party._profiles = None
check("character survives a restart", party.character("SAM")["look"] == LOOK)
dirty = clean_persona({"name": "<i>A</i>", "bg": "url(x)", "theme": "../x", "look": {
    "head": "round", "hat": "a b", "x-y": "z", "skin": "url(http://x)", "n": 3}})
check("persona cleaned", dirty["look"] == {"head": "round"} and dirty["bg"].startswith("#")
      and dirty["theme"] == "fanfare" and "<" not in dirty["name"])
party.set_decor({"art": "arcade", "gear": ["crown", 3], "characters": {"Alex": {"look": LOOK}, "Sam": {"look": {}}}})
state = party.phone_state()
check("the main screen's character is the fallback", state["characters"]["Alex"]["look"] == LOOK
      and state["characters"]["Sam"]["name"] == "Slammer")
check("decor reaches phones", state["party"]["decor"] == {"art": "arcade", "gear": ["crown"]})
check("text cleaned", clean_text("a\u202e\x00b\n c", 9) == "a b c")

# ── the live socket ──
with phones.websocket_connect("/ws") as ws:
    ws.send_text(sam)
    state = json.loads(ws.receive_text())
    check("socket sends the game", state["game"]["players"][0]["name"] == "Sam")
    check("phones aren't told the code or tokens", CODE not in json.dumps(state) and "token" not in json.dumps(state))
    check("a name in use can't be taken", join("Sam").status_code == 409)
for first_message in ("nope", ""):
    try:
        with phones.websocket_connect("/ws") as ws:
            ws.send_text(first_message)
            ws.receive_text()
        check("bad token closed", False)
    except WebSocketDisconnect as e:
        check(f"bad token closed: {first_message!r}", e.code == 4001)

# ── finishing ──
check("can't go to the lobby mid-game", ask("lobby", token=kim).status_code == 409)
while not game.over:
    if game.player is game.players[0]:
        game.player.score = 20
        throw("S20")
    else:
        throw("Miss")
check("match won", detect.game_state()["winner"] == "Sam")
check("anyone may ask for a rematch", ask("rematch", token=kim).status_code == 200
      and detect.GAME is not game and detect.GAME.start_score == 301)
check("a player ends the game", ask("end", token=alex).status_code == 200 and not detect.GAME)
check("no rematch once put away", ask("rematch", token=sam).status_code == 409)

# ── every mode starts ──
for mode in party_module.MODES:
    ask("setup", {"mode": mode, "players": ["Sam", "Alex"], "computer": False}, sam)
    ok = ask("start", token=sam).status_code == 200
    ok = ok and json.dumps(party.phone_state()) and len(detect.GAME.players) == 2
    check(f"{mode} starts", ok)
    ask("end", token=sam)

# ── before the first dart: moving the main screen on, and Killer's wheel ──
ask("setup", {"mode": "501"}, sam)
ask("start", token=sam)
go = party.go
check("nothing to move on yet", ask("go", {"stage": "cards"}, sam).status_code == 200 and party.go == go)
party.set_intro("cards")
check("phones see the introductions", party.phone_state()["party"]["intro"] == "cards")
check("a watcher can't move it on", ask("go", {"stage": "cards"}, kim).status_code == 403)
check("a player can", ask("go", {"stage": "cards"}, alex).status_code == 200 and party.go == go + 1)
check("and play begins", party.phone_state()["party"]["intro"] is None)
ask("go", {"stage": "cards"}, sam)
check("a second press does nothing", party.go == go + 1)
check("no wheel in 501", ask("spin", token=sam).status_code == 409)
ask("end", token=sam)

ask("setup", {"venue": "club"}, sam)
check("a phone picks the arena", party.setup["venue"] == "club" and ask("setup", {"venue": "moon"}, sam).status_code == 400
      and ask("setup", {"venue": ["club"]}, sam).status_code == 400)
ask("start", token=sam)
check("and the match is played there", detect.game_state()["venue"] == "club")
party.set_intro("cards", "Sam")
check("phones hear who walks on", party.phone_state()["party"]["walking"] == "Sam")
check("the computer waits for the walk-ons", detect.STATUS["ai_waits_until"] > time.monotonic())
party.set_intro("cards")
check("then for the rules", party.phone_state()["party"]["walking"] is None and party.intro_stage() == "cards")
party.set_intro(None)
party.set_intro("show")
check("a celebration is only for the computer", party.intro_stage() is None and detect.STATUS["ai_waits_until"] > time.monotonic())
party.set_intro(None)
check("which carries on after it", not detect.STATUS["ai_waits_until"])
ask("end", token=sam)

ask("setup", {"mode": "Killer"}, sam)
ask("start", token=sam)
party.set_intro("cards")
check("no spinning before the wheel is up", ask("spin", token=sam).status_code == 409)
check("the computer waits for the numbers", detect.STATUS["ai_waits_until"] > time.monotonic())
ask("go", {"stage": "cards"}, sam)
check("on to the wheel", party.intro_stage() == "spin")
check("a watcher can't spin", ask("spin", token=kim).status_code == 409)
check("a player spins for themselves", ask("spin", token=alex).status_code == 200
      and [p.state["spun"] for p in detect.GAME.players] == [False, True])
check("only once", ask("spin", token=alex).status_code == 409)
check("not before everyone has a number", ask("go", {"stage": "spin"}, alex).status_code == 409)
ask("spin", token=sam)
check("then a phone starts it", ask("go", {"stage": "spin"}, alex).status_code == 200 and party.intro_stage() is None)
check("and the computer may throw", not detect.STATUS["ai_waits_until"])
party.set_intro("spin")
detect.GAME.record_hit(notation_to_hit("S3"))
check("a dart ends it", party.intro_stage() is None and ask("spin", token=sam).status_code == 409)
ask("end", token=sam)

# ── how somebody walks on is part of their character ──
check("the entrance is kept", party_module.clean_persona({"look": {}, "walkOn": "legend", "theme": "riff"})["walkOn"] == "legend")
check("unless it isn't one", all(party_module.clean_persona({"look": {}, "walkOn": w})["walkOn"] == "" for w in ("<b>", 3, None, "x" * 40)))

# ── stats ──
with open("match_history.json", "w") as f:
    json.dump([
        {"mode": "X01", "start_score": 501, "winner": "Sam", "ts": "2026-12-01 20:00:00",
         "players": [{"name": "Sam", "avg": 40.0, "darts": 30, "maxima": 1}, {"name": "Alex", "avg": 30.0, "darts": 30}]},
        {"mode": "Cricket", "winner": "Alex", "ts": "2026-12-02 20:00:00",
         "players": [{"name": "sam", "avg": 99.0, "darts": 30}, {"name": "Alex"}]},
        {"mode": "X01", "start_score": 301, "winner": "Alex", "players": [{"name": "Alex"}, {"name": "Kim"}]}], f)
stats = ask("stats", token=sam, method="GET").json()
check("stats count your matches", (stats["played"], stats["won"], stats["maxima"]) == (2, 1, 1))
check("averages are X01 only", stats["averages"] == [40.0] and stats["best"] == 40.0)
check("newest match first", stats["recent"][0]["game"] == "Cricket" and stats["recent"][0]["others"] == ["Alex"])

# ── practice ──
detect.end_game()
party.change_setup({"players": ["Sam", "Alex"]})
party.rules["start"] = "anyone"
check("practice needs a token", ask("practice", method="GET").status_code == 401
      and ask("practice/start").status_code == 401 and ask("practice/next").status_code == 401)
check("your own session", ask("practice", token=alex, method="GET").json()["name"] == "Alex")
party.rules["start"] = "host"
check("only the host may start, if so set", ask("practice/start", token=alex).status_code == 403)
party.rules["start"] = "anyone"
check("nonsense drill refused", ask("practice/start", {"step": 9}, token=alex).status_code == 400
      and ask("practice/start", {"step": True}, token=alex).status_code == 400)
starts = party.starts
check("starts", ask("practice/start", token=alex).status_code == 200 and detect.GAME.player.name == "Alex")
check("the main screen is told to show it", party.starts == starts + 1)
state = party.phone_state()
check("phones see the drill and the coach", state["game"]["practice"]["title"] == "Warm-up" and state["game"]["practice"]["say"]["text"])
check("the main screen gets the player's character", "Alex" in party.add_to_main_state({}).get("characters", {}) or party.character("Alex") is None)
check("others can't move it on", ask("practice/next", token=kim).status_code == 403)
for _ in range(18):
    detect.GAME.record_hit(notation_to_hit("S3"), (0, 0))
check("the last dart of a finished drill can be fixed", detect.GAME.over and ask("fix", {"dart": "S20"}, token=alex).status_code == 200)
check("nothing to play again", not state["party"]["rematch"] and ask("rematch", token=alex).status_code == 409)
check("next drill", ask("practice/next", token=alex).status_code == 200 and detect.GAME.step == 1)
detect.new_game(players=["Sam", "Alex"])
check("not during a match", ask("practice/start", token=alex).status_code == 409 and ask("practice/next", token=sam).status_code == 409)

# ── leaving ──
ask("leave", token=kim)
check("leaving ends the token", ask("stats", token=kim, method="GET").status_code == 401)
ask("leave", token=sam)
check("the next in line becomes host", party.is_host(party.phones[0]) and party.phones[0].name == "Alex")
check("the computer steps back in", party.setup["computer"])

# ── finding this computer ──
MAC = """lo0: flags=8049<UP,LOOPBACK,RUNNING,MULTICAST> mtu 16384
\tinet 127.0.0.1 netmask 0xff000000
en0: flags=8863<UP,BROADCAST,SMART,RUNNING> mtu 1500
\tinet6 fe80::1%en0 prefixlen 64
\tinet 192.168.1.20 netmask 0xffffff00 broadcast 192.168.1.255
en5: flags=8863<UP,BROADCAST> mtu 1500
\tinet 169.254.8.8 netmask 0xffff0000 broadcast 169.254.255.255
bridge100: flags=8a63<UP,BROADCAST> mtu 1500
\tinet 192.168.64.1 netmask 0xffffff00 broadcast 192.168.64.255
utun4: flags=8051<UP,POINTOPOINT,RUNNING> mtu 1380
\tinet 10.8.0.2 --> 10.8.0.2 netmask 0xffffffff
"""
check("only the Wi-Fi address is offered", parse_ifconfig(MAC) == ["192.168.1.20"])

WINDOWS = """===========================================================================
Schnittstellenliste
 12...00 15 5d 00 01 02 ......Hyper-V Virtual Ethernet Adapter
===========================================================================
IPv4-Routentabelle
Aktive Routen:
     Netzwerkziel    Netzwerkmaske          Gateway    Schnittstelle Metrik
          0.0.0.0          0.0.0.0      192.168.1.1     192.168.1.21     50
          0.0.0.0          0.0.0.0      192.168.1.1     192.168.1.20     25
          0.0.0.0          0.0.0.0   Auf Verbindung         10.8.0.2      5
Ständige Routen:
          0.0.0.0          0.0.0.0      192.168.1.1  Standard
"""
check("on Windows too, whatever its language", parse_windows_routes(WINDOWS) == ["192.168.1.20", "192.168.1.21"])

# ── opening and closing, as the main screen does ──
party.phones.clear()
party.code = None
UI = {"origin": "http://localhost:5173"}
with TestClient(server.app, base_url="http://localhost:8000", client=("127.0.0.1", 50000)) as main:
    def shown_state():
        with main.websocket_connect("ws://localhost:8000/ws/game", headers=UI) as ws:
            return json.loads(ws.receive_text())

    check("closed: nothing about phones in the state", "party" not in shown_state())
    check("another web page can't open it", main.post("/api/party/open", headers={"origin": "https://evil.example"}).status_code == 403)
    check("opens", main.post("/api/party/open", json={}, headers=UI).status_code == 200)
    shown = shown_state()["party"]
    port = party.port
    check("main screen gets the code and address", shown["code"] == party.code
          and shown["urls"] == [f"http://192.168.1.20:{port}"])
    check("opening twice keeps the code", main.post("/api/party/open", json={}, headers=UI).status_code == 200
          and party.code == shown["code"])
    request = urllib.request.Request(f"http://127.0.0.1:{port}/api/join", method="POST",
                                     data=json.dumps({"code": party.code, "name": "Sam"}).encode())
    opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
    check("a phone really can join", json.load(opener.open(request, timeout=5))["name"] == "Sam")
    main.post("/api/party/rules", json={"jibes": "shown", "start": "nonsense"}, headers=UI)
    main.post("/api/game/new", json={"players": ["Ann", "Bo"], "mode": "Killer"}, headers=UI)
    check("the main screen says where it is", main.post("/api/game/intro", json={"stage": "spin"}, headers=UI).status_code == 200
          and party.intro_stage() == "spin" and main.post("/api/game/intro", json={"stage": "x"}, headers=UI).status_code == 400)
    spin = lambda body: main.post("/api/game/killer/spin", json=body, headers=UI).json()["ok"]
    check("the main screen spins for anyone", spin({"player": "Bo"}) and not spin({"player": "Bo"}) and not spin({"player": ["x"]}))
    check("and lets everyone draw again", spin({"again": True}) and not detect.GAME.players[1].state["spun"])
    detect.end_game()
    check("rules change, nonsense ignored or refused", party.rules["start"] == "anyone")
    main.post("/api/party/remove", json={"name": "Sam"}, headers=UI)
    check("main screen can remove someone", not party.phones)
    matches = len(json.load(open("match_history.json")))
    check("a drill starts from the main screen", main.post("/api/coach/start", json={"name": "Sam"}, headers=UI).status_code in (200, 409))
    detect.end_game()
    check("bad names refused", main.post("/api/coach/start", json={"name": " "}, headers=UI).status_code == 400)
    main.post("/api/coach/start", json={"name": "Sam"}, headers=UI)
    for _ in range(18):
        detect.GAME.record_hit(notation_to_hit("S3"), (0, 0))
    time.sleep(0.4)
    check("a finished drill is saved, but not as a match", len(json.load(open("match_history.json"))) == matches
          and any(json.load(open(f"throws/{f}"))["mode"] == "Practice" for f in os.listdir("throws")))
    check("and shows on the coach's page", main.get("/api/coach?name=sam", headers=UI).json()["results"][0]["n"] == 18)
    check("and in the list of players", "Sam" in [p["name"] for p in main.get("/api/coach/players", headers=UI).json()])
    check("closes", main.post("/api/party/close", json={}, headers=UI).status_code == 200 and not party.is_open)
    try:
        opener.open(f"http://127.0.0.1:{port}/", timeout=2)
        check("nothing listens once closed", False)
    except OSError:
        check("nothing listens once closed", True)

print(f"\n{passed} passed, {failed} failed")
sys.exit(1 if failed else 0)
