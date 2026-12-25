"""Correcting any recent dart, in every engine. Run: python3 tests/test_corrections.py"""
import os
import random
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "src"))

import autodarts_adapter as ad
import games
from autodarts_adapter import notation_to_hit as H
from game import X01Game

passed = failed = 0


def check(name, got, want=True):
    global passed, failed
    ok = got == want
    print(f"  {'OK ' if ok else 'FAIL'} {name}" + ("" if ok else f": got {got!r}, want {want!r}"))
    passed, failed = passed + ok, failed + (not ok)


def play(game, darts):
    for d in darts.split():
        game.record_hit(H(d))
    return game


def scores(g):
    return [p.score for p in g.players]


def labels(g):
    return [[d["label"] for d in v["darts"]] for v in g.recent_visits()]


print("any dart in a visit")
for seq, want in ((1, 501 - 50), (2, 501 - 75), (3, 501 - 85)):
    g = play(X01Game(["A", "B"]), "S5 S20 S20")
    before = g.dart_seq
    g.correct_dart(seq, H("T5") if seq == 1 else H("S20") if seq == 2 else H("D20"))
    check(f"dart {seq} of a finished visit", (scores(g)[0], g.current, g.dart_seq),
          ({1: 446, 2: 456, 3: 436}[seq], 1, before))
g = play(X01Game(["A", "B"]), "S5 S20 S20 T20")
g.correct_dart(1, H("S1"))
check("next player's dart is kept", (scores(g), g.current, len(g.turn)), ([460, 441], 1, 1))
check("both visits are offered", labels(g), [["1", "20", "20"], ["Triple 20"]])
g.correct_dart(4, H("S20"))
check("and the current one", scores(g), [460, 481])
check("unknown dart", g.correct_dart(99, H("S1")), None)
g.undo()
check("undo still takes the last dart", (scores(g), g.current, len(g.turn)), ([460, 501], 1, 0))

print("busts")
g = play(X01Game(["A", "B"], start_score=60), "S1 S2 S3 S5")
g.correct_dart(1, H("T20"))
check("a correction can finish the leg", (g.over, g.winner), (False, None))
check("T20 cannot check out 60, so it busts and the rest go", (scores(g), len(g.turn)), ([60, 55], 1))
g = play(X01Game(["A", "B"], start_score=60), "S10 T20")
check("misread bust", (scores(g)[0], g.current), (60, 1))
g.correct_dart(2, H("S20"))
check("no longer a bust: the visit goes on", (scores(g)[0], g.current, len(g.turn)), (30, 0, 2))
g = play(X01Game(["A", "B"], start_score=60), "S10 T20 S7")
g.correct_dart(2, H("S20"))
check("someone has thrown since: the visit stays ended", (scores(g), g.current, len(g.turn)), ([30, 53], 1, 1))

print("legs")
g = play(X01Game(["A", "B"], start_score=40, legs_to_win=2), "D20 S5")
check("leg won, B starts the next", (g.players[0].legs, g.current), (1, 1))
check("the right thrower is named after a leg", [v["player"] for v in g.recent_visits()], [0, 1])
g.correct_dart(1, H("S20"))
check("leg not won: the next leg's darts go", (g.players[0].legs, scores(g), g.current, len(g.turn)), (0, [20, 40], 0, 1))
g = play(X01Game(["A", "B"], start_score=40), "S1 S1 S1 S3")
g.correct_dart(1, H("D20"))
check("a correction can win the match", (g.over, g.winner.name), (True, "A"))

print("taking a dart away")
g = play(X01Game(["A", "B"]), "S5 S20 S20")
g.correct_dart(2, None)
check("the visit has a dart left", (scores(g)[0], g.current, len(g.turn)), (476, 0, 2))
g = play(X01Game(["A", "B"]), "S5 S20 S20 S1")
g.correct_dart(2, None)
check("unless someone has thrown since", (scores(g), g.current, labels(g)), ([476, 500], 1, [["5", "20"], ["1"]]))

print("the computer, short visits and reviews")
g = play(X01Game(["A", {"name": "CPU", "is_ai": True}]), "S5 S20 S20 T20 T20 T20 S1")
check("only people's darts are offered", labels(g), [["5", "20", "20"], ["1"]])
g.correct_dart(1, H("T20"))
check("the computer's darts are kept", scores(g), [400, 321])
g = play(X01Game(["A", "B"]), "S5 S20")
g.enter_review()
g.correct_dart(1, H("T5"))
check("a review survives", (g.review["darts"], g.review["remaining"]), (["Triple 5", "20"], 466))
g.confirm_review()
g.correct_last(H("S1"))
check("a short visit stays ended", (scores(g)[0], g.current), (485, 1))

print("modes")
g = play(games.create_game("Shanghai", ["A", "B"]), "S1 D1 T2")
g.correct_dart(1, H("S5"))
g.correct_dart(3, H("T1"))
check("Shanghai needs all three rings", (g.over, scores(g)[0]), (False, 5))
MODES = ["X01", "Cricket", "Killer", "Shanghai", "Around the Clock", "Count Up", "Halve It",
         "Gotcha", "Baseball", "Bob's 27", "Scram"]
DARTS = [f"{r}{n}" for r in "SDT" for n in range(1, 21)] + ["25", "BULL", "MISS"]
rng = random.Random(7)
clean = lambda g: {k: v for k, v in g.to_dict().items() if k not in ("visits", "turn", "display_turn")}
compared = 0
for mode in MODES:
    bad = 0
    for _ in range(150):
        new = lambda: games.create_game(mode, ["A", "B"]) or X01Game(["A", "B"], start_score=301, legs_to_win=2)
        right, wrong = new(), new()
        darts = [H(rng.choice(DARTS)) for _ in range(rng.randint(3, 60))]
        misread = rng.randrange(max(0, len(darts) - 4), len(darts))
        for i, d in enumerate(darts):
            right.record_hit(d)
            wrong.record_hit(H(rng.choice(DARTS)) if i == misread else d)
        same_shape = [s["visit_no"] for s in right._undo_stack] == [s["visit_no"] for s in wrong._undo_stack]
        corrected = wrong.correct_dart(misread + 1, darts[misread])
        # Darts may be dropped when a leg turns out won, so compare full ones.
        if corrected and same_shape and not right.over and right.dart_seq == wrong.dart_seq:
            compared += 1
            if clean(right) != clean(wrong) or labels(right) != labels(wrong):
                bad += 1
                print("   ", clean(right), clean(wrong), sep="\n    ")
    check(f"{mode}: corrected equals read right first time", bad, 0)
check("enough games compared", compared > 800)

print("Autodarts")
throw = lambda name: {"segment": {"name": name}}
state = lambda event, *names: {"type": "state", "data": {
    "event": event, "numThrows": len(names), "throws": [throw(n) for n in names]}}
g, c = X01Game(["A", "B"], start_score=60), ad.AutodartsConsumer()
c.on_message(state("Throw detected", "S10", "T20"), g)
c.on_message(state("Throw detected", "S10", "T20", "S5"), g)
check("dart after a bust is held back", (scores(g), g.current), ([60, 60], 1))
g.correct_dart(2, H("S20"))
c.on_message(state("Takeout started", "S10", "T20", "S5"), g)
check("and counts once it wasn't a bust", (scores(g), g.current, len(g.turn)), ([25, 60], 1, 0))
g, c = X01Game(["A", "B"], start_score=60), ad.AutodartsConsumer()
c.on_message(state("Throw detected", "S1", "S1"), g)
g.correct_dart(1, H("T20"))
c.on_message(state("Throw detected", "S1", "S1", "S1"), g)
check("a correction that busts doesn't pass the third dart on", (scores(g), g.current), ([60, 60], 1))
c.on_message(state("Takeout finished"), g)
c.on_message(state("Throw detected", "S1"), g)
check("the next visit scores", scores(g), [60, 59])
g2 = X01Game(["A", "B"], start_score=60)
c.on_message(state("Throw detected", "S1", "S2"), g2)
check("a new game only gets darts thrown in it", scores(g2), [58, 60])

print(f"\n{passed} passed, {failed} failed")
sys.exit(1 if failed else 0)
