"""Practice drills and the coach that picks them, with made-up players whose
aim is known. Run: python3 tests/test_coach.py"""
import json
import os
import random
import sys
import tempfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "src"))
os.chdir(tempfile.mkdtemp())

import ai
import checkout
import coach
import dartboard
import detect
import player_stats as ps
import throws
from autodarts_adapter import AutodartsConsumer, notation_to_hit as H
from game import X01Game
from mock_autodarts import state, throw
from practice import PracticeGame

passed = failed = 0


def check(name, got, want=True):
    global passed, failed
    ok = got == want
    print(f"  {'OK ' if ok else 'FAIL'} {name}" + ("" if ok else f": got {got!r}, want {want!r}"))
    passed, failed = passed + ok, failed + (not ok)


def put(game, *names):
    for name in names:
        hit = H(name)
        label = throws.short_label(hit)
        game.record_hit(hit, (0, 180) if label == "Miss" else ai.get_target_coord(label))
    return game


def drill(kind, **more):
    return {"kind": kind, "title": kind, "intro": "Go.", "usual": None, **more}


show = lambda g: g.to_dict()["practice"]

print("drills")
g = PracticeGame("Ann", drill("round", targets=["20", "19"], darts=6))
check("starts with the first target and the intro", (show(g)["target"]["label"], show(g)["say"]["text"]), ("20", "Go."))
put(g, "S5", "T20")
check("anywhere in the number moves on", (show(g)["target"]["label"], show(g)["pips"]), ("19", ["hit", ""]))
put(g, "D19")
check("over once all are hit", (g.over, show(g)["target"], g.result()), (True, None, {"n": 3, "hit": 2, "beat": None}))
g = put(PracticeGame("Ann", drill("round", targets=["20", "19"], darts=6)), *["S5"] * 6)
check("or when the darts run out", (g.over, g.result()["hit"]), (True, 0))

g = put(PracticeGame("Ann", drill("bed", label="D16", darts=6, usual=0.3)), "D16", "S16", "D8", "D16", "MISS", "S8")
check("one bed: hits out of darts, against the usual", (g.over, g.result()), (True, {"n": 6, "hit": 2, "beat": True}))
g = put(PracticeGame("Ann", drill("tour", targets=["D20", "D16"])), "D20", "D16")
check("a visit at each double", [d["aim"][0] for d in g.throws], ["D20", "D20"])
g.enter_review()
g.confirm_review()
check("a short visit still moves on", show(g)["target"]["label"], "D16")
g = put(PracticeGame("Ann", drill("spot", spot=[0, 115], label="T20", darts=3, usual=40)), "S20", "S20", "T20")
check("a spot: points a visit", (g.result()["points"], g.result()["beat"]), (100.0, True))

take = drill("finish", score=60, goes=3, usual=0.1)
g = put(PracticeGame("Ann", take), "S20")
check("finish: what's left, and the next target", (g.left, show(g)["target"]["label"], show(g)["say"]["text"]),
      (40, "D20", "40 left. Go for double 20."))
put(g, "D20")
check("taken out before the third dart: the next go starts", (g.won, g.goes, g.left, g.visit_no), (1, 1, 60, 1))
put(g, "S20", "T20")
check("bust ends the go", (g.goes, g.left, len(g.turn)), (2, 60, 0))
put(g, "S1", "S1", "S1")
check("over after the last go", (g.over, g.result()), (True, {"n": 3, "hit": 1, "beat": True}))
check("landing on 0 without a double is a bust", put(PracticeGame("Ann", take), "S20", "S20", "S20").won, 0)
check("every total has something to aim at",
      all(ps.value(coach.PracticeGame("A", {**take, "score": s}).target()[0]) for s in range(2, 171)))

print("corrections, undo and Autodarts")
g = put(PracticeGame("Ann", take), "S20", "S5", "S5")
g.correct_dart(2, H("D20"), ai.get_target_coord("D20"))
check("a corrected dart changes the go", (g.won, g.goes, g.left), (1, 1, 60))
check("and the target of the darts is worked out again", [d["aim"][0] for d in g.throws[:g.dart_seq]], ["20", "D20"])
g.undo()
check("undo", (g.won, g.goes, g.left, len(g.log)), (0, 0, 40, 1))
g = put(PracticeGame("Ann", drill("bed", label="T20", darts=3)), "T20", "S5", "S1")
g.correct_dart(3, H("T20"))
check("the last dart of a finished drill can be put right", (g.over, g.result()["hit"]), (True, 2))
wrong = 0
rng = random.Random(3)
KINDS = [take, drill("bed", label="D16", darts=12), drill("round", targets=["20", "19", "18"], darts=9),
         drill("tour", targets=["D20", "D16", "D8"]), drill("spot", spot=[0, 115], label="T20", darts=12, usual=40)]
for i in range(300):
    g = PracticeGame("Ann", KINDS[i % 5])
    for _ in range(rng.randint(3, 30)):
        act = rng.random()
        name = rng.choice(["S20", "T20", "D20", "S19", "D16", "S1", "MISS", "D8"])
        if act < 0.1:
            g.undo()
        elif act < 0.25 and g.dart_seq:
            g.correct_dart(max(1, g.dart_seq - rng.randint(0, 4)), rng.choice([None, H(name)]))
        elif act < 0.3:
            g.enter_review()
            g.confirm_review()
        elif not g.over:
            put(g, name)
        json.dumps(g.to_dict())
    again = PracticeGame("Ann", KINDS[i % 5])
    for d in g.throws[:g.dart_seq]:
        while again.visit_no < d["visit"]:
            again._end_turn()
        again.record_hit(d["hit"], d["position"])
    while again.visit_no < g.visit_no:
        again._end_turn()
    wrong += (again.log, again.left, again.goes, again.won, again.at, again.over) != (g.log, g.left, g.goes, g.won, g.at, g.over)
check("300 messy drills give the same as playing the darts afresh", wrong, 0)

g, board = PracticeGame("Ann", take), AutodartsConsumer()
board.on_message(state("Throw detected", "Throw", [throw("S20")]), g)
board.on_message(state("Throw detected", "Throw", [throw("S20"), throw("D20")]), g)
g2 = PracticeGame("Ann", take)
board.on_message(state("Throw detected", "Throw", [throw("S20"), throw("D20")]), g2)
check("darts still in the board don't count in the next drill", (g.won, g2.dart_seq), (1, 0))
board.on_message(state("Takeout finished", "Throw", []), g2)
board.on_message(state("Throw detected", "Throw", [throw("S20")]), g2)
check("the first one after taking them out does", (g2.dart_seq, g2.left), (1, 40))


# ── the coach ──

def sample(name, legs, drift, spread, seed=5):
    """Matches by someone who aims at treble 20 and the suggested finishes."""
    rng, out = random.Random(seed), []
    for i in range(legs):
        g = X01Game([name], start_score=501)
        while not g.over and g.dart_seq < 200:
            left = g.player.score
            aim = (checkout.suggest(left, g.darts_left) or ["T20" if left > 60 else "1"])[0]
            x, y = ai.get_target_coord(aim)
            at = x + rng.gauss(drift[0], spread), y + rng.gauss(drift[1], spread)
            g.record_hit(dartboard.score_detail(*at), at, confidence="confirmed")
        out.append(throws.record_of(g))
    return out


def practised(spec, hits, step=1, name="Ann", at=(0, 103)):
    g = PracticeGame(name, spec, "s", step)
    while not g.over:
        aim, spot = g.target()
        good = g.dart_seq < hits
        x, y = (at if good else (170, 60)) if spot else ai.get_target_coord(aim if good else "3")
        g.record_hit(dartboard.score_detail(x, y), (x, y))
    return throws.record_of(g)


print("choosing drills")
new = coach.new_session("Ann", [])
check("someone new is measured", (new["measuring"], [d["kind"] for d in new["drills"]]), (True, ["round", "bed", "tour", "bed"]))
rng = random.Random(9)
records = []
for i, spec in enumerate(new["drills"]):
    g = PracticeGame("Ann", spec, "s", i)
    while not g.over:
        x, y = ai.get_target_coord(g.target()[0])
        at = x + rng.gauss(-8, 18), y + rng.gauss(-9, 18)
        g.record_hit(dartboard.score_detail(*at), at)
    records.append(json.loads(json.dumps(throws.record_of(g))))
check("and one session is enough to coach them", coach.new_session("Ann", records)["measuring"], False)

low = sample("Ann", 40, (-3, -12), 12)
s = coach.new_session("Ann", low)
spot = s["drills"][1]
check("darts that drift low: aim higher", (spot["kind"], spot["spot"][1] > 103), ("spot", True))
check("the promised gain is real",
      3 * ps.average_at(*spot["spot"], ps.misses_of([d for r in low for v in ps.visits_of(r, "Ann") for d in v["darts"]])) > spot["usual"] + 2)
tight = coach.new_session("Ann", sample("Ann", 25, (0, 0), 6))
check("darts that go where they are aimed: tighten up", tight["drills"][1]["title"], "Tighten up")
check("a session can be sent to a screen", bool(json.dumps([s, tight, new])))
check("names match whatever the capitals", coach.new_session("ann", low)["measuring"], False)

print("learning")
double = s["drills"][2]
key = double["label"]
others = lambda recs: coach.new_session("Ann", recs)["drills"]
check("tried once: again, and says how it went",
      (others(low + [practised(double, 1)])[2]["label"], others(low + [practised(double, 1)])[2]["why"].startswith("Last time 1 of 12")),
      (key, True))
check("beaten twice: on to another double", others(low + [practised({**double, "usual": 0.1}, 4)] * 2)[2]["label"] != key)
check("three tries without moving: something else", others(low + [practised({**double, "usual": 0.5}, 0)] * 3)[2]["label"] != key)
bad, good = practised(spot, 0), practised(spot, 15)
check("a new aim that works is kept", others(low + [good, good])[1]["kind"], "spot")
check("one that fails twice is dropped", others(low + [bad, bad])[1]["title"], "Tighten up")
check("and tried again later", others(low + [bad, bad, practised(others(low + [bad, bad])[1], 3)])[1]["kind"], "spot")

moved = sample("Ann", 25, (4, 6), 18, seed=8)     # now aiming beside the treble
darts = [d for r in low + [good] + moved for v in ps.visits_of(r, "Ann") for d in v["darts"]]
kept = ps.telling(darts)
n_low = len(ps.telling([d for r in low for v in ps.visits_of(r, "Ann") for d in v["darts"]]))
check("after moving the aim, trebles in matches no longer say how they miss",
      all(ps.is_double(d["aim"]) for d in kept[n_low + 15:]) and len(kept) > n_low + 15)

print("a session")
throws.save(X01Game(["Zoe"]))      # nothing thrown, so nothing saved
throws.THROWS_DIR.mkdir()
for i, r in enumerate(low):
    (throws.THROWS_DIR / f"2026010{i // 10}-{i:06d}-aaaa.json").write_text(json.dumps(r))
check("players to pick from", [p["name"] for p in coach.players()], ["Ann"])
g = coach.begin("Ann")
check("starts with the warm-up, on the board", (g is detect.GAME, g.step, g.titles[0]), (True, 0, "Warm-up"))
put(g, "S20", "S19", "S18", "S17", "S16", "S15")
throws.save(g)
now = coach.session_for("Ann")
check("done drills are ticked off", ([r and r["hit"] for r in now["results"]], now["done"]), ([6, None, None, None], False))
planned = [d["title"] for d in now["drills"]]
g = coach.next_drill()
check("the plan doesn't change under them", (g.step, g.titles), (1, planned))
g = coach.begin("Scarlett")
check("switching player starts their own session", (g.player.name, g.drill["title"], coach.session_for("Ann")["begun"]), ("Scarlett", "Warm-up", True))
check("back to the first drill not done", coach.begin("ann").step, 1)
for _ in range(3):
    g = detect.GAME
    while not g.over:
        put(g, "S20")
    throws.save(g)
    coach.next_drill()
check("after the last the board is free", detect.GAME, None)
now = coach.session_for("Ann")
check("the session is done", (now["done"], all(now["results"])), (True, True))
coach.begin("Ann")
check("another one is a new session", coach.session_for("Ann")["id"] != now["id"])
detect.new_game(players=["Ann", "Bo"])
check("a match is in the way", coach.board_is_free(), False)

print(f"\n{passed} passed, {failed} failed")
sys.exit(1 if failed else 0)
