"""Detailed stats from saved darts, checked against a made-up player whose aim
and drift are known. Run: python3 tests/test_player_stats.py"""
import math
import os
import random
import sys
import time

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "src"))

import ai
import checkout
import dartboard
import player_stats as ps
import throws
from autodarts_adapter import notation_to_hit as H
from game import X01Game

passed = failed = 0


def check(name, got, want=True):
    global passed, failed
    ok = got == want
    print(f"  {'OK ' if ok else 'FAIL'} {name}" + ("" if ok else f": got {got!r}, want {want!r}"))
    passed, failed = passed + ok, failed + (not ok)


def play(darts, names=("Ann",), **rules):
    g = X01Game(list(names), **rules)
    for d in darts.split():
        hit = H(d)
        g.record_hit(hit, ai.get_target_coord(throws.short_label(hit)) if hit.points else (0, 180))
    return throws.record_of(g)


print("scoring spots in bulk")
rng = random.Random(1)
spots = [(rng.uniform(-180, 180), rng.uniform(-180, 180)) for _ in range(20000)]
ids = ps.label_ids(*map(ps.np.array, zip(*spots)))
check("same as the board", all(ps.LABELS[i] == throws.short_label(dartboard.score_detail(x, y))
                               for i, (x, y) in zip(ids, spots)))

print("visits")
v = ps.visits_of(play("T20 T20 T20 S20 S5 S1", start_score=501), "Ann")
check("points", [x["points"] for x in v], [180, 26])
v = ps.visits_of(play("S20 T20 S1 S20 D20", start_score=61), "Ann")
check("bust, then the finish", [(x["points"], x["bust"], x["won"]) for x in v], [(0, True, False), (61, False, True)])
v = ps.visits_of(play("S20 D10 T20", start_score=301, check_in="double"), "Ann")
check("double in: nothing before the double", (v[0]["points"], v[0]["opened"]), (80, False))
check("another player's darts are not mixed in",
      [x["points"] for x in ps.visits_of(play("T20 S1 S1 S5 S5 S5", names=("Ann", "Bo")), "Bo")], [15])
check("unknown name", ps.visits_of(play("T20"), "Zed"), [])

print("aim")
aims = lambda text, **rules: [d["aim"] for x in ps.visits_of(play(text, **rules), "Ann") for d in x["darts"]]
check("scoring", aims("T20 S5 S1 S19 S7 S3"), ["T20", "T20", "T20", "T19", "T19", "T19"])
check("nowhere near a target: unknown", aims("S6"), [None])
check("finishing", aims("T20 S1 D20", start_score=121)[-1], "20")
check("one dart at a double", aims("S20 D20", start_score=60), ["20", "D20"])
rec = play("T20 S5")
rec["darts"][1]["by"] = "corrected"
d = ps.visits_of(rec, "Ann")[0]["darts"][1]
check("a corrected dart counts for what it hit, not for accuracy", (d["aim"], "dx" in d), ("T20", False))
rec["darts"][0]["aim"] = "D7"
check("a known aim wins", ps.visits_of(rec, "Ann")[0]["darts"][0]["aim"], "D7")


print("a made-up player")
DRIFT, SPREAD = (-8, -7), (16, 19)
rng = random.Random(7)
random.seed(7)


def match(name="Ann", other=None):
    g = X01Game([name] + ([other] if other else []), start_score=501)
    aimed = []
    while not g.over and g.dart_seq < 180:
        left = g.player.score
        hint = checkout.suggest(left, g.darts_left)
        aim = hint[0] if hint else "T19" if rng.random() < 0.2 else "T20" if left > 60 else "1"
        x, y = ai.get_target_coord(aim)
        at = x + rng.gauss(DRIFT[0], SPREAD[0]), y + rng.gauss(DRIFT[1], SPREAD[1])
        g.record_hit(dartboard.score_detail(*at), at, confidence="confirmed")
        aimed.append(aim)
    return throws.record_of(g), aimed


games = [match() for _ in range(60)]
recs = [r for r, _ in games]
guessed = [d["aim"] for r in recs for x in ps.visits_of(r, "Ann") for d in x["darts"]]
real = [a for _, aimed in games for a in aimed]
known = [(g, a) for g, a in zip(guessed, real) if g]
right = sum(g == a for g, a in known) / len(known)
print(f"     {len(real)} darts, aim guessed for {len(known) / len(real):.0%}, right {right:.1%}")
check("aim is guessed for nearly every dart", len(known) / len(real) > 0.9)
check("and nearly always right", right > 0.93)

start = time.time()
s = ps.stats("Ann", 50, recs)
took = time.time() - start
print(f"     worked out in {took:.2f} s")
check("quick enough", took < 5)
t20 = s["groups"]["T20"]
check("finishes need more than one dart", all(len(f["route"]) > 1 for f in s["finishes"]))
check("drift is found", math.hypot(t20["dx"] - DRIFT[0], t20["dy"] - DRIFT[1]) < 3)
check("spread is found", abs(t20["sx"] - SPREAD[0]) < 2 and abs(t20["sy"] - SPREAD[1]) < 2)
check("last 50 matches", s["matches"], 50)
bx, by = s["aim"]["best"]
check("best aim allows for the drift", bx >= 0 and by > 103 or s["aim"]["label"].endswith("19"))
check("best aim is at least as good as any target", s["aim"]["points"] >= s["aim"]["targets"][0][1] - 0.5)
check("card kinds", ([c["kind"] for c in s["best"]], [c["kind"] for c in s["worst"]]),
      (["visit", "finish", "leg", "group"], ["wild", "visit", "bust", "doubles"]))
legs = sum(r["finished"] for r in recs[-50:])
check("every finish taken is counted", s["all"]["legs_won"], legs)
check("visits add up", sum(b[2] for b in s["scoring"]["buckets"]), s["scoring"]["visits"])

print("chance of finishing")
misses = ps.misses_of([d for r in recs for x in ps.visits_of(r, "Ann") for d in x["darts"]])
chances = ps.Chances(misses)
for left, darts in ((40, 1), (60, 3), (81, 3)):
    won, tries = 0, 20000
    for _ in range(tries):
        score = left
        for n in range(darts, 0, -1):
            hint = checkout.suggest(score, n)
            if not hint:
                break
            x, y = ai.get_target_coord(hint[0])
            dx, dy = misses[rng.randrange(len(misses))]
            hit = dartboard.score_detail(x + dx, y + dy)
            score -= hit.points
            if score == 0:
                won += dartboard.is_double(hit)
            if score < 2:
                break
    check(f"{left} with {darts}: same as playing it out", abs(won / tries - chances.finish(left, darts)) < 0.012)

print("little or nothing to go on")
empty = ps.stats("Nobody", 50, recs)
check("unknown player", (empty["darts_thrown"], empty["aim"], empty["finishes"], empty["best"]), (0, None, [], []))
few = ps.stats("Ann", 50, [play("T20 S5 S1")])
check("too few darts to say where to aim", (few["aim"], few["aim_needs"] > 0), (None, True))
check("who has darts", ps.players([recs[0], play("T20", names=("Bo",))]),
      [{"name": "Ann", "matches": 1, "darts": len(recs[0]["darts"])}, {"name": "Bo", "matches": 1, "darts": 1}])

print(f"\n{passed} passed, {failed} failed")
sys.exit(1 if failed else 0)
