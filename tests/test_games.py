"""Tests for the alternative game modes (games.py) + X01 master-in."""

import random
import sys, pathlib
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent.parent / "src"))

from dartboard import Hit, score_detail
import games
import game as x01


def H(label, points, ring, segment, mult):
    return Hit(points, label, ring, segment, mult)


def single(n):  return H(f"S{n}", n, "SINGLE", n, 1)
def double(n):  return H(f"D{n}", 2 * n, "DOUBLE", n, 2)
def treble(n):  return H(f"T{n}", 3 * n, "TRIPLE", n, 3)
INNER_BULL = H("DBull", 50, "INNER_BULL", 25, 1)
OUTER_BULL = H("Bull", 25, "OUTER_BULL", 25, 1)
MISS = H("Miss", 0, "MISS", 0, 1)


def test_count_up():
    g = games.create_game("Count Up", ["A", "B"], rounds=2)
    assert g.mode == "Count Up"
    # Round 1
    for h in (treble(20), single(20), single(5)):  # A: 85
        g.record_hit(h)
    assert g.current == 1
    for h in (single(1), single(1), single(1)):    # B: 3
        g.record_hit(h)
    # Round 2 — A again
    for h in (single(10), single(10), single(10)):  # A: 115
        g.record_hit(h)
    assert not g.over
    for h in (single(1), single(1), single(1)):    # B: 6
        g.record_hit(h)
    assert g.over
    assert g.winner.name == "A"
    assert g.players[0].score == 115
    print("count_up OK")


def test_around_the_clock():
    g = games.create_game("Around the Clock", ["A"])
    assert g.players[0].state["target"] == "1"
    g.record_hit(single(1))
    assert g.players[0].state["target"] == "2"
    g.record_hit(single(5))   # miss target 2
    assert g.players[0].state["target"] == "2"
    # blitz through to bull
    for n in range(2, 21):
        g.record_hit(single(n))
    assert g.players[0].state["target"] == "Bull"
    assert not g.over
    g.record_hit(OUTER_BULL)
    assert g.over and g.winner.name == "A"
    print("around_the_clock OK")


def test_shanghai_instant_win():
    g = games.create_game("Shanghai", ["A", "B"], rounds=7)
    assert g.target == 1
    # A throws S1, D1, T1 in one visit -> Shanghai
    g.record_hit(single(1))
    g.record_hit(double(1))
    g.record_hit(treble(1))
    assert g.over and g.winner.name == "A"
    print("shanghai_instant_win OK")


def test_shanghai_highest():
    g = games.create_game("Shanghai", ["A", "B"], rounds=1)
    # round 1 target=1
    g.record_hit(single(1)); g.record_hit(single(1)); g.record_hit(single(1))  # A=3
    assert g.current == 1
    g.record_hit(double(1)); g.record_hit(single(5)); g.record_hit(single(5))  # B=2
    assert g.over and g.winner.name == "A"
    print("shanghai_highest OK")


def test_cricket():
    g = games.create_game("Cricket", ["A", "B"])
    # A closes 20 with a treble, then scores 40 on it while B has it open
    g.record_hit(treble(20))   # 20 closed (3 marks), 0 pts
    assert g.players[0].state["marks"]["20"] == 3
    assert g.players[0].score == 0
    g.record_hit(treble(20))   # +60 (B still open)
    assert g.players[0].score == 60
    g.record_hit(single(1))    # no mark
    # B closes 20 -> now closed for both, A can't score on it
    g.record_hit(treble(20)); g.record_hit(single(1)); g.record_hit(single(1))
    g.record_hit(treble(20))   # A again: 20 closed for both -> no points
    assert g.players[0].score == 60
    print("cricket OK")


def test_cricket_win():
    g = games.create_game("Cricket", ["A", "B"])
    for t in [20, 19, 18, 17, 16, 15]:
        g.record_hit(treble(t)); g.record_hit(single(1)); g.record_hit(single(1))
        # B throws nothing useful
        g.record_hit(single(2)); g.record_hit(single(2)); g.record_hit(single(2))
    # bull: needs 3 marks -> DBull(2)+OuterBull(1)
    g.record_hit(INNER_BULL)   # 2 marks
    g.record_hit(OUTER_BULL)   # 3rd mark -> all closed, score 0 >= 0 -> win
    assert g.over and g.winner.name == "A"
    print("cricket_win OK")


def test_killer_hard():
    g = games.create_game("Killer", ["A", "B"], lives=3, killer_in="double")
    assert g.arm_mode == "double"
    assert g.players[0].state["number"] == 20
    # A not armed: hitting opponent does nothing
    g.record_hit(single(19)); g.record_hit(single(19)); g.record_hit(single(19))
    assert g.players[1].state["lives"] == 3
    # single 20 does NOT arm in hard mode
    g.record_hit(single(20)); g.record_hit(single(20)); g.record_hit(single(20))
    assert g.players[0].state["killer"] is False
    g.record_hit(double(20))            # arms on double
    assert g.players[0].state["killer"] is True
    g.record_hit(treble(19)); g.record_hit(single(1))  # B -3 -> out -> A wins
    assert g.over and g.winner.name == "A"
    print("killer_hard OK")


def test_killer_standard():
    g = games.create_game("Killer", ["A", "B"], lives=3)  # default = marks
    assert g.arm_mode == "marks"
    # A arms with 3 singles on own number (not consecutive needed, but here are)
    g.record_hit(single(20)); g.record_hit(single(20))
    assert g.players[0].state["killer"] is False and g.players[0].state["arm"] == 2
    g.record_hit(single(20))
    assert g.players[0].state["killer"] is True
    # B arms instantly with a treble of its number
    g.record_hit(treble(19)); g.record_hit(single(1)); g.record_hit(single(1))
    assert g.players[1].state["killer"] is True
    print("killer_standard OK")


def test_killer_heal():
    g = games.create_game("Killer", ["A", "B"], lives=3)
    a, b = g.players
    g.record_hit(treble(20))            # A arms
    g.record_hit(double(20))            # already on full lives
    assert a.state["killer"] and a.state["lives"] == a.score == 3
    g.record_hit(single(1))
    g.record_hit(treble(19)); g.record_hit(double(20)); g.record_hit(single(1))   # B arms, A down to 1
    assert a.state["lives"] == 1
    g.record_hit(single(20))
    assert a.state["lives"] == a.score == 2 and "heals 1 (now 2)" in g.message
    g.record_hit(treble(20))            # never above the lives they started with
    assert a.state["lives"] == 3 and "heals 1 (now 3)" in g.message
    g.undo()
    assert a.state["lives"] == 2 and b.state["lives"] == 3
    # Hitting your number before you are armed only arms you.
    g = games.create_game("Killer", ["A", "B"], lives=3)
    g.players[0].state["lives"] = 1
    g.record_hit(treble(20))
    assert g.players[0].state["killer"] and g.players[0].state["lives"] == 1
    print("killer_heal OK")


def test_killer_spin():
    names = [f"P{i}" for i in range(6)]
    for _ in range(50):
        g = games.create_game("Killer", names)
        for name in random.sample(names, 6):
            assert g.spin_number(name) and not g.spin_number(name)
            assert len({p.state["number"] for p in g.players}) == 6
        assert g.all_spun()
    assert not g.spin_number("Nobody")
    assert g.spin_again() and not g.all_spun() and g.spin_number("P0")
    number = g.players[0].state["number"]
    g.record_hit(single(1))
    assert not g.spin_number("P1") and not g.spin_again()    # too late now
    g.undo()
    assert g.players[0].state["number"] == number and g.players[0].state["spun"]
    print("killer_spin OK")


def test_killer_computers_finish():
    """Healing must not let computers play for ever."""
    import ai
    from dartboard import score_detail
    random.seed(3)
    for level in ("Beginner", "Semi Pro", "Pro"):
        spread = ai.LEVEL_SPREAD[level]
        for _ in range(10):
            g = games.create_game("Killer", ["A", "B", "C", "D"], lives=3)
            while not g.over and g.dart_seq < 3000:
                x, y = ai.get_target_coord(ai.decide_target_label(g))
                g.record_hit(score_detail(random.gauss(x, spread), random.gauss(y, spread)))
            assert g.over, level
    print("killer_computers_finish OK")


def test_killer_ai():
    import ai
    # Hard: aims own double to arm
    g = games.create_game("Killer", [{"name": "A", "is_ai": True}, "B"], killer_in="double")
    assert ai.decide_target_label(g) == "D20"
    # Standard: aims own treble (3 marks at once)
    g2 = games.create_game("Killer", [{"name": "A", "is_ai": True}, "B"])
    assert ai.decide_target_label(g2) == "T20"
    g2.players[0].state["killer"] = True
    assert ai.decide_target_label(g2) == "T19"   # armed -> strongest foe
    g3 = games.create_game("Killer", [{"name": "A", "is_ai": True}, "B", "C"])
    g3.players[0].state.update(killer=True, lives=1)
    assert ai.decide_target_label(g3) == "T20"   # last life -> heal first
    g3.players[2].state["out"] = True
    assert ai.decide_target_label(g3) == "T19"   # one treble wins it
    print("killer_ai OK")


def test_master_in():
    g = x01.X01Game(["A"], start_score=101, check_in="master")
    assert g.double_in is True
    g.record_hit(single(20))   # doesn't open
    assert g.player.score == 101
    g.record_hit(treble(20))   # treble opens (master-in)
    assert g.player.score == 101 - 60
    print("master_in OK")


def test_undo_alt():
    g = games.create_game("Count Up", ["A", "B"])
    g.record_hit(single(20))
    assert g.players[0].score == 20
    g.undo()
    assert g.players[0].score == 0
    print("undo_alt OK")


MISS = H("Miss", 0, "MISS", 0, 1)


def test_halve_it():
    g = games.create_game("Halve It", ["A", "B"])
    assert g.mode == "Halve It" and g.task[1] == "20"
    # Round 1 (20s): A hits, B blanks and is halved (0 stays 0).
    for h in (treble(20), single(20), single(1)):   # A: 80 (S1 is a miss, but the visit had hits)
        g.record_hit(h)
    assert g.players[0].score == 80
    for h in (single(5), single(5), single(5)):     # B: all miss → halved (0 → 0)
        g.record_hit(h)
    assert g.players[1].score == 0
    assert "HALVED" in g.message
    # Round 2 (16s)
    assert g.task[1] == "16"
    for h in (single(16), single(16), single(16)):  # A: +48 → 128
        g.record_hit(h)
    for h in (double(16), MISS, MISS):              # B: +32
        g.record_hit(h)
    assert g.players[0].score == 128 and g.players[1].score == 32
    # Round 3 (any double): A hits one double, B blanks → halved 32→16.
    assert g.task[1] == "DBL"
    for h in (double(10), single(10), single(10)):  # A: +20 → 148
        g.record_hit(h)
    for h in (single(10), single(10), single(10)):  # B: halved → 16
        g.record_hit(h)
    assert g.players[0].score == 148 and g.players[1].score == 16
    # Blitz the remaining rounds (17, 18, TRB, 19, BULL): A hits, B blanks.
    hits = {"17": single(17), "18": single(18), "TRB": treble(5),
            "19": single(19), "BULL": OUTER_BULL}
    while not g.over:
        h = hits[g.task[1]] if g.current == 0 else MISS
        g.record_hit(h)
    assert g.winner.name == "A"
    print("halve_it OK")


def test_gotcha():
    g = games.create_game("Gotcha", ["A", "B"], start_score=50)
    assert g.target_score == 50
    # A climbs to 40.
    for h in (single(20), single(20), MISS):
        g.record_hit(h)
    assert g.players[0].score == 40
    # B lands exactly on A's 40 → A knocked back to zero.
    g.record_hit(double(20))
    assert g.players[0].score == 0
    assert "GOTCHA" in g.message
    g.record_hit(single(9))   # B on 49
    g.record_hit(MISS)
    assert g.players[1].score == 49
    # A busts: 20+20 fine, then 20 overshoots 50 → visit wiped, turn ends.
    g.record_hit(single(20))
    g.record_hit(single(20))
    ev = g.record_hit(single(20))
    assert g.players[0].score == 0 and ev["turn_over"]
    # B wins with the exact single 1.
    g.record_hit(single(1))
    assert g.over and g.winner.name == "B"
    print("gotcha OK")


def test_gotcha_checkout_hint():
    g = games.create_game("Gotcha", ["A"], start_score=101)
    assert g.checkout_hint()   # 101 is finishable straight-out in 3
    g.players[0].score = 61    # needs 40 — hint must exist and sum to 40
    path = g.checkout_hint()
    assert path
    assert g.to_dict()["checkout"] == path
    g.players[0].score = 100   # needs 1 — a single 1 finishes it
    assert g.checkout_hint() == ["1"]
    print("gotcha_checkout OK")


def test_baseball():
    g = games.create_game("Baseball", ["A", "B"], rounds=2)
    # Inning 1: only segment 1 scores.
    for h in (single(1), double(1), treble(1)):     # A: 6 runs
        g.record_hit(h)
    for h in (single(1), MISS, single(2)):          # B: 1 run (S2 is inning 1 → nothing)
        g.record_hit(h)
    assert g.players[0].score == 6 and g.players[1].score == 1
    # Inning 2
    for h in (single(2), MISS, MISS):               # A: +1 → 7
        g.record_hit(h)
    for h in (MISS, MISS, MISS):
        g.record_hit(h)
    assert g.over and g.winner.name == "A"
    assert g.players[0].state["innings"] == [6, 1]
    print("baseball OK")


def test_baseball_extra_innings():
    g = games.create_game("Baseball", ["A", "B"], rounds=1)
    for h in (single(1), MISS, MISS):               # A: 1
        g.record_hit(h)
    for h in (single(1), MISS, MISS):               # B: 1 → tie → extra innings
        g.record_hit(h)
    assert not g.over and g.rounds == 2
    for h in (single(2), MISS, MISS):               # A: 2
        g.record_hit(h)
    for h in (MISS, MISS, MISS):
        g.record_hit(h)
    assert g.over and g.winner.name == "A"
    print("baseball_extra OK")


def test_bobs27():
    g = games.create_game("Bob's 27", ["A", "B"])
    assert g.players[0].score == 27 and g.target_num == 1
    # Round 1: A hits D1 (+2 → 29); B blanks (-2 → 25).
    for h in (double(1), MISS, MISS):
        g.record_hit(h)
    assert g.players[0].score == 29
    for h in (MISS, MISS, MISS):
        g.record_hit(h)
    assert g.players[1].score == 25
    # B keeps blanking: 25-4=21, -6=15, -8=7, then -10 → out in round 5.
    # A hits every round's double; drive until B is out.
    while not g.players[1].state["out"]:
        if g.current == 0:
            t = g.target_num
            g.record_hit(INNER_BULL if t == 25 else double(t))
            g.record_hit(MISS)
            g.record_hit(MISS)
        else:
            for _ in range(3):
                g.record_hit(MISS)
    assert g.round_no == 6 and g.players[1].score == 0
    assert not g.over
    # A (sole survivor) plays out the remaining rounds and wins.
    while not g.over:
        t = g.target_num
        g.record_hit(INNER_BULL if t == 25 else double(t))
        g.record_hit(MISS)
        g.record_hit(MISS)
    assert g.winner.name == "A"
    # 27 + sum of all doubles (2*1..2*20 = 420) + 50 = 497
    assert g.players[0].score == 27 + 420 + 50
    print("bobs27 OK")


def test_scram():
    g = games.create_game("Scram", ["A", "B"])
    assert g.players[0].state["role"] == "blocker"
    assert g.players[1].state["role"] == "scorer"
    # A (blocker) kills 20, 19, 18.
    for h in (single(20), single(19), single(18)):
        g.record_hit(h)
    assert sorted(g.killed) == [18, 19, 20]
    # B (scorer): T20 is dead (0), T17 scores 51, S16 scores 16.
    for h in (treble(20), treble(17), single(16)):
        g.record_hit(h)
    assert g.players[1].score == 67
    # A kills 17, 16, 15.
    for h in (single(17), single(16), single(15)):
        g.record_hit(h)
    # B: only bull open — outer bull scores 25 → 92.
    for h in (OUTER_BULL, single(5), single(9)):
        g.record_hit(h)
    assert g.players[1].score == 92
    # A kills the bull → half over mid-visit, roles swap.
    ev = g.record_hit(OUTER_BULL)
    assert ev["turn_over"] and g.half == 2 and len(g.killed) == 0
    assert g.players[0].state["role"] == "scorer"
    assert g.players[1].state["role"] == "blocker"
    # Half 2: B blocks slowly, A out-scores B's 92.
    for h in (single(15), MISS, MISS):              # B kills 15
        g.record_hit(h)
    for h in (treble(20), treble(20), single(20)):  # A: 140 > 92
        g.record_hit(h)
    for h in (single(20), single(19), single(18)):  # B kills 20, 19, 18
        g.record_hit(h)
    for h in (MISS, MISS, MISS):                    # A adds nothing
        g.record_hit(h)
    for h in (single(17), single(16), OUTER_BULL):  # B kills the rest → over
        g.record_hit(h)
    assert g.over and g.winner.name == "A"
    assert g.players[0].score == 140
    print("scram OK")


def test_scram_undo_restores_killed():
    g = games.create_game("Scram", ["A", "B"])
    g.record_hit(single(20))
    assert 20 in g.killed
    g.undo()
    assert 20 not in g.killed and g.half == 1
    print("scram_undo OK")


def test_new_modes_ai():
    import ai
    g = games.create_game("Halve It", ["A"])
    assert ai.decide_target_label(g) == "T20"
    g = games.create_game("Gotcha", ["A"], start_score=50)
    g.players[0].score = 18
    assert ai.decide_target_label(g) == "D16"      # needs 32
    g.players[0].score = 30
    assert ai.decide_target_label(g) == "20"       # needs 20 → exact single
    g = games.create_game("Baseball", ["A"])
    assert ai.decide_target_label(g) == "T1"
    g = games.create_game("Bob's 27", ["A"])
    assert ai.decide_target_label(g) == "D1"
    g = games.create_game("Scram", ["A", "B"])
    assert ai.decide_target_label(g) == "20"       # blocker kills 20 first
    g.record_hit(MISS); g.record_hit(MISS); g.record_hit(MISS)
    assert ai.decide_target_label(g) == "T20"      # scorer trebles the top open
    print("new_modes_ai OK")


def test_to_dict_shape():
    g = games.create_game("Cricket", ["A", "B"])
    d = g.to_dict()
    for k in ("mode", "mode_label", "current", "players", "turn",
              "display_turn", "over", "winner", "checkout", "review"):
        assert k in d, k
    assert d["players"][0]["name"] == "A"
    print("to_dict_shape OK")


def _play_out(g, darts, legs):
    """Throw `darts` over and over until `legs` legs have been won."""
    i = 0
    while g.leg_no <= legs and not g.over:
        g.record_hit(darts(g, i))
        i += 1
        assert i < 5000, g.mode
    return g


def test_legs_every_mode():
    """Best of 3: a won leg starts a fresh one, and two of them win the match."""
    import ai
    import random
    random.seed(7)
    for mode in ("Cricket", "Around the Clock", "Shanghai", "Count Up", "Killer", "Halve It",
                 "Gotcha", "Baseball", "Bob's 27", "Scram"):
        def make(legs):
            return games.create_game(mode, ["A", "B"], legs_to_win=legs)

        def darts(g, i):
            x, y = ai.decide_target(g)
            return score_detail(x + random.gauss(0, 6), y + random.gauss(0, 6))

        fresh = make(2)
        g = _play_out(make(2), darts, 1)
        assert not g.over and "wins the leg" in g.message, (mode, g.message)
        assert sorted(p.legs for p in g.players) == [0, 1], mode
        assert (g.current, g.leg_starter, g.round_no, g.turn) == (1, 1, 1, []), mode
        if mode != "Scram":         # its roles swap with the starter
            assert [(p.score, p.state) for p in g.players] == \
                [(p.score, p.state) for p in fresh.players], mode
        assert g.last_thrower() in (0, 1) and g.to_dict()["display_turn"], mode

        # Undo goes back into the leg that was won, and the dart wins it again.
        won = g.to_dict()
        hit = g._undo_stack[-1]["action"][0]
        assert g.undo() and g.leg_no == 1 and not any(p.legs for p in g.players), mode
        g.record_hit(hit)
        assert g.to_dict()["players"] == won["players"] and g.leg_no == 2, mode

        _play_out(g, darts, 99)
        assert g.over and g.winner.sets == 1, mode
        assert not _play_out(make(1), darts, 99).leg_no > 1, mode     # one game stays one
    print("legs_every_mode OK")


def test_legs_details():
    g = games.create_game("Killer", ["A", "B"], lives=1, legs_to_win=2)
    g.assign_numbers([7, 12])
    ev = [g.record_hit(h) for h in (treble(7), single(12))][-1]
    assert ev["leg_won"] and ev["turn_over"] and not ev["match_won"]
    assert [p.state["number"] for p in g.players] == [7, 12]    # kept from the wheel
    assert g.last_thrower() == 0 and g.current == 1 and g.visit_no == 1

    g = games.create_game("Baseball", ["A", "B"], rounds=1, legs_to_win=2)
    for _ in range(6):
        g.record_hit(MISS)
    assert g.rounds == 2                                        # extra inning
    for h in (single(2), MISS, MISS, MISS, MISS, MISS):
        g.record_hit(h)
    assert g.players[0].legs == 1 and g.rounds == 1

    g = games.create_game("Scram", ["A", "B"], legs_to_win=2)
    kill = [single(n) for n in (20, 19, 18, 17, 16, 15)] + [OUTER_BULL]
    while g.leg_no == 1:
        blocker = g.players[g.blocker_idx] is g.player
        g.record_hit(next(h for h in kill if g._target_of(h) not in g.killed) if blocker
                     else MISS if g.current == 0 else single(20))
    assert [p.state["role"] for p in g.players] == ["scorer", "blocker"] and g.current == 1

    # Misread: the dart that won the leg was really a miss.
    g = games.create_game("Count Up", ["A", "B"], rounds=1, legs_to_win=2)
    for h in (single(20), single(20), single(20), single(20), single(20), treble(20)):
        g.record_hit(h)
    assert g.players[1].legs == 1
    g.correct_dart(6, MISS)
    assert [p.legs for p in g.players] == [1, 0] and g.leg_no == 2
    print("legs_details OK")


if __name__ == "__main__":
    test_count_up()
    test_around_the_clock()
    test_shanghai_instant_win()
    test_shanghai_highest()
    test_cricket()
    test_cricket_win()
    test_killer_hard()
    test_killer_standard()
    test_killer_heal()
    test_killer_spin()
    test_killer_computers_finish()
    test_killer_ai()
    test_master_in()
    test_halve_it()
    test_gotcha()
    test_gotcha_checkout_hint()
    test_baseball()
    test_baseball_extra_innings()
    test_bobs27()
    test_scram()
    test_scram_undo_restores_killed()
    test_new_modes_ai()
    test_undo_alt()
    test_to_dict_shape()
    test_legs_every_mode()
    test_legs_details()
    print("\nAll games tests passed.")
