"""Every dart is kept, in every mode, and stays right after corrections and undo.
Run: python3 tests/test_throws.py"""
import json
import os
import random
import sys
import tempfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "src"))
os.chdir(tempfile.mkdtemp())

import games
import throws
from autodarts_adapter import notation_to_hit as H
from game import X01Game

passed = failed = 0


def check(name, got, want=True):
    global passed, failed
    ok = got == want
    print(f"  {'OK ' if ok else 'FAIL'} {name}" + ("" if ok else f": got {got!r}, want {want!r}"))
    passed, failed = passed + ok, failed + (not ok)


def hits(game):
    return [d["hit"] for d in throws.record_of(game)["darts"]]


def files():
    return sorted(throws.THROWS_DIR.glob("*.json"))


print("what is kept")
g = X01Game(["Ann", "Bo"], start_score=121)
for name, pos in (("T20", (0.04, 103.26)), ("S1", None), ("D20", (0, 166))):
    g.record_hit(H(name), pos)
g.record_hit(H("BULL"), (1, 2))
r = throws.record_of(g)
check("order, thrower and score before each dart",
      [(d["p"], d["visit"], d["score"], d["hit"]) for d in r["darts"]],
      [(0, 0, 121, "T20"), (0, 0, 61, "1"), (0, 0, 60, "D20"), (1, 1, 121, "DBull")])
check("rounded position, left out when unknown",
      ([r["darts"][0]["x"], r["darts"][0]["y"]], "x" in r["darts"][1]), ([0.0, 103.3], False))

g = X01Game(["Ann", "Bo"], start_score=40, legs_to_win=2)
for name in ("D20", "S20", "S1", "S2", "D20"):
    g.record_hit(H(name))
check("legs are counted", [d["leg"] for d in throws.record_of(g)["darts"]], [1, 2, 2, 2, 2])

print("corrections and undo")
g = X01Game(["Ann", "Bo"])
for name in ("T20", "S5", "S1", "S20"):
    g.record_hit(H(name), (0, 0), confidence="confirmed")
g.correct_dart(2, H("S20"), (1, 130))
check("corrected dart replaces the misread one", hits(g), ["T20", "20", "1", "20"])
g.correct_dart(1, H("S20"), (0, 130))
check("and stays marked when an earlier one is corrected too",
      [d.get("by") for d in throws.record_of(g)["darts"]], ["corrected", "corrected", None, None])
at = [d["at"] for d in g.throws]
g.correct_dart(3, None)
check("removed dart is gone", hits(g), ["20", "20", "20"])
check("the others keep their time", [d["at"] for d in g.throws[:3]], [at[0], at[1], at[3]])
g.undo()
check("undone dart is gone", hits(g), ["20", "20"])
g.record_hit(H("T19"))
check("and its place is taken", hits(g), ["20", "20", "T19"])

print("files")
g = X01Game(["Ann", {"name": "Bot", "is_ai": True}], start_score=40)
throws.save(g)
check("nothing before the first dart", files(), [])
g.record_hit(H("S20"))
throws.save(g)
g.record_hit(H("D10"))
throws.save(g)
check("one file per match", len(files()), 1)
saved = json.loads(files()[0].read_text())
check("finished match", (saved["finished"], saved["winner"], len(saved["darts"])), (True, "Ann", 2))
g.undo()
throws.save(g)
check("undoing the winning dart reopens it", [m["finished"] for m in throws.load_all()], [False])
g = X01Game([{"name": "Bot", "is_ai": True}])
g.record_hit(H("S20"))
throws.save(g)
check("computer-only match is not kept", len(files()), 1)
(throws.THROWS_DIR / "00000000-broken.json").write_text("{")
check("a broken file is skipped", len(throws.load_all()), 1)


print("a match can be rebuilt from its record")
LABELS = [f"{m}{n}" for m in "SSSDT" for n in range(1, 21)] + ["BULL", "OUTER", "MISS"]


def notation(label):
    return {"DBull": "BULL", "Bull": "OUTER", "Miss": "MISS"}.get(label, label)


def make(mode, names, rules):
    opts = dict(rules)
    if mode == "X01":
        return X01Game(names, **opts)
    return games.create_game(mode, names, lives=opts.pop("lives0", None),
                             killer_in=opts.pop("arm_mode", None),
                             target=opts.pop("target_score", None),
                             **{k: v for k, v in opts.items() if k in ("rounds", "legs_to_win", "sets_to_win")})


def end_visits(game, visit):
    """End visits that were short (or empty, if their only dart was removed)."""
    while game.visit_no < visit:
        game._end_turn()


def rebuild(record):
    game = make(record["mode"], [p["name"] for p in record["players"]], record["rules"])
    if record["mode"] == "Killer":
        game.assign_numbers([p["number"] for p in record["players"]])
    for d in record["darts"]:
        end_visits(game, d["visit"])
        game.record_hit(H(notation(d["hit"])))
    end_visits(game, record["visits"])
    return game


rng = random.Random(4)
MODES = ["X01", "Cricket", "Around the Clock", "Shanghai", "Count Up", "Killer",
         "Halve It", "Gotcha", "Baseball", "Bob's 27", "Scram"]
for mode in MODES:
    wrong = 0
    for _ in range(40):
        rules = {"start_score": rng.choice([101, 301]), "check_in": rng.choice(["straight", "double"]),
                 "legs_to_win": 2, "sets_to_win": 2} if mode == "X01" else {}
        g = make(mode, ["Ann", "Bo"], rules)
        if mode == "Killer":
            g.assign_numbers(rng.sample(range(1, 21), 2))
        start_rules = throws.rules_of(g)
        for _ in range(rng.randint(5, 120)):
            if g.over:
                break
            act = rng.random()
            if act < 0.05:
                g.undo()
            elif act < 0.12 and g.dart_seq:
                g.correct_dart(max(1, g.dart_seq - rng.randint(0, 5)),
                               rng.choice([None, H(rng.choice(LABELS))]))
            elif act < 0.17:
                g.enter_review()
                g.confirm_review()
            else:
                g.record_hit(H(rng.choice(LABELS)))
        if not g.dart_seq:
            continue
        r = json.loads(json.dumps(throws.record_of(g, start_rules)))
        again = rebuild(r)
        same = ([(p.name, p.score, p.legs, p.sets) for p in g.players], g.over) == \
               ([(p.name, p.score, p.legs, p.sets) for p in again.players], again.over)
        wrong += not (same and len(r["darts"]) == g.dart_seq)
    check(mode, wrong, 0)

print(f"\n{passed} passed, {failed} failed")
sys.exit(1 if failed else 0)
