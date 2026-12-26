"""Tour mode: venues, opponents, nights that stop and carry on, points and the
ranking. Needs `httpx` (TestClient). Run: python3 tests/test_tour.py"""
import json
import os
import random
import sys
import tempfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "src"))
os.chdir(tempfile.mkdtemp())
os.environ["DETECTION_SOURCE"] = "native"

from fastapi.testclient import TestClient

import ai
import detect
import server
import throws
import tour
from autodarts_adapter import notation_to_hit as H
from game import X01Game

random.seed(5)
detect.are_cameras_present = lambda: False
passed = failed = 0


def check(name, got, want=True):
    global passed, failed
    ok = got == want
    print(f"  {'OK ' if ok else 'FAIL'} {name}" + ("" if ok else f": got {got!r}, want {want!r}"))
    passed, failed = passed + ok, failed + (not ok)


def put(game, *names):
    for name in names:
        game.record_hit(H(name), None)


NINE = ["T20"] * 7 + ["T19", "D12"]


def settle(win):
    """Play the match on the board to its end, then count it as the server does."""
    game = detect.GAME
    while not game.over:
        if (game.current == 0) == win:
            put(game, *(NINE[:3] if game.player.score == 501 else NINE[3:6] if game.player.score == 321 else NINE[6:]))
        else:
            put(game, "S1", "S1", "S1")
    throws.save(game)
    tour.match_over(game)


def refused(name, venue):
    try:
        tour.play(name, venue)
    except ValueError as e:
        return str(e)


print("opponents play at the average they are given")
check("a named level is as before", (ai.spread_for("Pro"), ai.spread_for(None)), (6.0, 15.0))
check("spread grows as the average falls", ai.spread_for(100) < ai.spread_for(60) < ai.spread_for(30) < ai.spread_for(10))
check("out of range stays on the table", (ai.spread_for(500), ai.spread_for(1)), (4, 85))
for want in (30, 60):
    points = darts = 0
    for _ in range(60):
        game = X01Game(["Bot", "Rob"], start_score=501, double_out=True, legs_to_win=2)
        while not game.over:
            ai.execute_ai_throw(game, want)
        for p in game.players:
            points, darts = points + p.three_dart_avg * p.total_darts / 3, darts + p.total_darts
    check(f"about {want} ({3 * points / darts:.1f})", abs(3 * points / darts - want) < 0.1 * want)

print("before the tour")
v = tour.view("Ann")
check("a stranger must throw first", (v["needs"], "venues" in v), (60, False))
tour.play("Ann", 0)
check("on their own, a leg of 501", ([p.name for p in detect.GAME.players], detect.GAME.start_score, detect.GAME.over), (["Ann"], 501, False))
check("the screens are told", tour.tag()["player"], "Ann")
put(detect.GAME, *["S20", "S20", "S5"] * 11)
throws.save(detect.GAME)
check("darts count even if the leg isn't finished", tour.view("Ann")["needs"], 27)
tour.play("Ann", 0)
put(detect.GAME, *["S20", "S20", "S5"] * 10)
throws.save(detect.GAME)
v = tour.view("Ann")
check("then the road is there", ("needs" in v, v["start"], v["points"], v["at"]), (False, 45.0, 0, 0))
check("looking doesn't start a career", tour.CAREERS_FILE.exists(), False)
check("opponents come from that average", [r["average"] for r in v["venues"][3]["route"]], [45.0, 47.7, 50.4])
check("easier ones first", [x["route"][0]["odds"] for x in v["venues"]] == sorted((x["route"][0]["odds"] for x in v["venues"]), reverse=True))
check("only home is open", [x["open"] for x in v["venues"]], [True, False, False, False])
check("a closed venue can't be played", refused("Ann", 1), "That venue isn’t open yet.")

print("nights")
tour.play("Ann", 0)
foe = detect.GAME.players[1]
check("a mate at 75%", (foe.name, foe.is_ai, foe.ai_level, detect.GAME.legs_to_win), ("Dave Next Door", True, 33.8, 2))
check("the match says where it is", (tour.tag()["venue"], tour.tag()["title"]), ("home", "The Front Room"))
game = detect.GAME
settle(False)
v = tour.view("ann")
check("a loss still earns points", (v["points"], v["nights"][-1]["wins"], v["night"]), (10, 0, None))
check("the name is the one first used", v["name"], "Ann")
tour.match_over(game)
check("a match counts once", tour.view("Ann")["points"], 10)
for who in ("Auntie Pat", "Kev from Work", "Dave Next Door"):
    tour.play("Ann", 0)
    check(f"next mate: {who}", detect.GAME.players[1].name, who)
    settle(True)
v = tour.view("Ann")
check("points open the pub", (v["points"], v["at"], v["nights"][-1]["opened"], v["title"]), (130, 1, True, "The Crooked Dart wants you"))
check("at home, opponents follow the average", v["start"] == v["average"] > 60)
start = v["start"]

tour.play("Ann", 1)
settle(True)
v = tour.view("Ann")
check("between matches", (v["night"], v["title"], v["points"]), ({"venue": 1, "round": 1}, "The Hammer next", 130))
check("from the first night out they stay put", (v["start"], v["average"] > start), (start, True))
check("another venue has to wait", refused("Ann", 0), "The night at The Crooked Dart isn’t over yet.")
tour.play("Ann")
check("the final", (tour.tag()["final"], tour.tag()["title"]), (True, "The Crooked Dart, final"))
detect.new_game(players=["Bob"], mode="X01", start_score=501)
put(detect.GAME, *NINE)
tour.match_over(detect.GAME)
check("another game changes nothing", (tour.tag(), tour.view("Ann")["night"]), (None, {"venue": 1, "round": 1}))
tour.play("Ann")
settle(False)
v = tour.view("Ann")
check("losing the final", (v["points"], v["nights"][-1]["wins"], v["nights"][-1]["of"], v["title"]), (180, 1, 2, "So close"))
check("a prize only for winning it all", [x["won"] for x in v["venues"]], [True, False, False, False])
tour.play("Ann", 1)
settle(True)
detect.end_game()
tour.leave_night("Ann")
check("going home early keeps the wins", (tour.view("Ann")["points"], tour.view("Ann")["night"]), (230, None))

print("the world final")
data = json.loads(tour.CAREERS_FILE.read_text())
data["ann"]["points"] = 1200
tour.CAREERS_FILE.write_text(json.dumps(data))
tour.play("Ann", 3)
for _ in range(2):
    settle(True)
    tour.play("Ann")
check("The Machine at its tour average", (detect.GAME.players[1].name, detect.GAME.players[1].ai_level, ai.ramps(detect.GAME.players[1])), ("The Machine", round(start * 1.12, 1), False))
check("best of seven", detect.GAME.legs_to_win, 4)
settle(True)
v = tour.view("Ann")
check("champion", (v["title"], v["points"], v["venues"][3]["won"]), ("Champion of the world", 2000, True))
check("the opponents catch up", v["start"] == v["average"] > start)

print("ranking")
rows = v["ranking"]
check("sorted by points", [r["points"] for r in rows], sorted((r["points"] for r in rows), reverse=True))
check("the player is in it", next(r for r in rows if r.get("person"))["place"], v["place"])
check("a newcomer is last", tour.view("Zoe")["place"], len(tour.LADDER) + 2)
check("nobody shares a name", len({r["name"] for r in tour.LADDER}), len(tour.LADDER))
check("every venue adds up", all(len(x["points"]) == len(x["legs"]) + 1 and x["points"] == sorted(x["points"]) for x in tour.VENUES))

print("over the API")
with TestClient(server.app, base_url="http://localhost:8000", client=("127.0.0.1", 50000)) as api:
    check("the road", api.get("/api/tour?name=Ann").json()["points"], 2000)
    check("not as a computer player", api.get("/api/tour?name=the hammer").status_code, 400)
    for body in ({}, {"name": "Ann", "venue": 4}, {"name": "Ann", "venue": True}, {"name": "Ann", "venue": "1"}):
        check(f"refused: {body}", api.post("/api/tour/play", json=body).status_code, 400)
    check("starts a match", api.post("/api/tour/play", json={"name": "Ann", "venue": 2}).status_code, 200)
    with api.websocket_connect("ws://localhost:8000/ws/game", headers={"origin": "http://localhost:5173"}) as ws:
        state = ws.receive_json()
        check("the game state names the venue", state["tour"]["venue"], "medium")
    check("one match at a time", api.post("/api/tour/play", json={"name": "Ann"}).status_code, 409)
    check("can't go home during a match", api.post("/api/tour/leave", json={"name": "Ann"}).status_code, 409)
    api.post("/api/game/end")
    check("goes home, and turning up earns nothing", (api.post("/api/tour/leave", json={"name": "Ann"}).status_code, tour.view("Ann")["points"], tour.view("Ann")["night"]), (200, 2000, None))

tour.CAREERS_FILE.write_text("{broken")
check("a broken file is an empty one", tour.view("Ann")["points"], 0)

print(f"\n{passed} passed, {failed} failed")
sys.exit(1 if failed else 0)
