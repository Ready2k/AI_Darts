"""The coach: works out a practice session from a player's own darts.

A session is four drills (practice.py). Which ones comes from the detailed stats
of the player's recent matches and practice, and from how earlier drills went:
a target that has been beaten twice, or that three tries haven't moved, rests for
a while so another weak spot gets its turn, and aiming at a new spot is dropped
for tightening up if it scores no better. Nothing is stored but the darts
themselves, in throws/, so correcting a dart corrects the coach as well.
"""

import math
import secrets
import time

import checkout
import detect
import player_stats as ps
import throws
from ai import get_target_coord
from practice import PracticeGame, capital, direction, long_label

RECENT = 50              # matches looked at, with the practice in between
ENOUGH_DOUBLES = 15      # darts at a double before judging it
WORTH_MOVING = 2         # points a visit to gain before suggesting a new aim
REMEMBERED = 4           # results of a kind of drill that decide what rests
CHUNK, CHUNKS = 60, 10   # darts for one point on the progress chart, and most points

WARM_UP = {"kind": "round", "title": "Warm-up", "minutes": 3, "targets": ["20", "19", "18", "17", "16", "15"], "darts": 18,
           "usual": None, "why": "Hit each of 20 to 15 once, anywhere in the number.",
           "intro": "Loosen up. No rush, same throw every time. Start with the 20."}

_sessions = {}           # lower-case name → today's session, once it has begun


# ── What earlier practice says ──────────────────────────────────────────────

def past_drills(mine):
    """The player's earlier drills, oldest first, leaving out barely started ones."""
    return [p for r, _ in mine if (p := r.get("practice")) and (r["finished"] or p["result"]["n"] >= 6)]


def key_of(drill):
    return drill["kind"], drill.get("label") or drill.get("score")


def resting(past, kind, key):
    """Whether to leave this target alone for now: it's going well, or nowhere."""
    lately = [p for p in past if p["kind"] == kind and (kind != "bed" or p["label"][0] == key[0])][-REMEMBERED:]
    beat = [p["result"]["beat"] for p in lately if key_of(p)[1] == key]
    return len(beat) >= 2 and all(beat[-2:]) or len(beat) >= 3 and not any(beat)


def last_time(past, kind, key):
    """"Last time 3 of 12. " when this drill has been done before."""
    done = [p["result"] for p in past if key_of(p) == (kind, key)]
    return f"Last time {done[-1]['hit']} of {done[-1]['n']}. " if done else ""


# ── Choosing drills ─────────────────────────────────────────────────────────

def beside(x, y):
    """A spot in words, from the nearest big target, and the bed it stands for:
    ("12 mm above the treble 20", "T20"), or ("in the single 7", "7") far from any."""
    near = min(("T20", "T19", "T18", "T17", "DBull"), key=lambda t: math.dist((x, y), get_target_coord(t)))
    dx, dy = x - get_target_coord(near)[0], y - get_target_coord(near)[1]
    if math.hypot(dx, dy) < 5:
        return f"at the {long_label(near)}", near
    if math.hypot(dx, dy) > 20:
        bed = ps.LABELS[int(ps.label_ids(ps.np.array(x), ps.np.array(y)))]
        return f"in the {long_label(bed)}", bed
    words = [w for w, on in (("above", dy > 2), ("below", dy < -2), ("left of", dx < -2), ("right of", dx > 2)) if on]
    return f"{math.hypot(dx, dy):.0f} mm {' and '.join(words)} the {long_label(near)}", near


def bed_drill(label, tally, darts, minutes, intro, title=None, before=""):
    n, hit = tally
    usual = hit / n if n else None
    return {"kind": "bed", "title": title or f"Own {long_label(label)}", "minutes": minutes, "label": label, "darts": darts,
            "usual": usual, "why": before + (f"You hit {hit} of {n}. " if n else "") + f"{darts} darts" + (
                f", and we try to beat {100 * usual:.0f}%." if usual else " to get the first one in." if n
                else " to see where you are."),
            "intro": intro}


def gain_from_moving(misses):
    """Points a visit from aiming at the best spot instead of the treble 20. The
    spot is picked with half the darts and scored with the other half: with few
    darts, the best of a thousand spots looks good on its own darts by luck."""
    gains = []
    for pick, judge in ((misses[::2], misses[1::2]), (misses[1::2], misses[::2])):
        spot = ps.aim_map(pick)["best"]
        gains.append(ps.average_at(*spot, judge) - ps.average_at(*get_target_coord("T20"), judge))
    return 3 * sum(gains) / 2


def scoring_drill(past, darts, aim, gain):
    """Move the aim if that is worth it and working, otherwise tighten up."""
    worth = dict(aim["targets"])
    x, y = aim["best"]
    tries = [p for p in past if p["kind"] == "spot" or p["kind"] == "bed" and p["label"][0] == "T"]
    # Keep to the spot they know unless another one is clearly better.
    known = next((p["spot"] for p in reversed(tries) if p["kind"] == "spot"), None)
    if known:
        there = 3 * ps.average_at(*known, ps.misses_of(darts))
        if aim["points"] - there < 1:
            (x, y), aim = known, {**aim, "points": there}
    failed = len(tries) >= 2 and all(p["kind"] == "spot" and not p["result"]["beat"] for p in tries[-2:])
    if gain >= WORTH_MOVING and not failed:
        where, near = beside(x, y)
        return {"kind": "spot", "title": "Move your aim", "minutes": 6, "spot": [x, y], "label": near, "darts": 15,
                "usual": round(worth["T20"], 1),
                "why": f"15 darts {where}. Beat your usual {worth['T20']:.0f} a visit.",
                "intro": f"Aim at the yellow ring, {where}. Throw your normal dart and don’t steer it."}
    label = max(("T20", "T19"), key=worth.get)
    at = [d for d in darts if d["aim"] == label and not d["spot"]]
    return bed_drill(label, (len(at), sum(d["label"] == label for d in at)), 15, 6,
                     f"{capital(long_label(label))}, three at a time. We want them close together, wherever they land.",
                     "Tighten up", "The new aim isn’t paying yet, so first a tighter group. " if failed else "")


def double_drill(past, tallies):
    """The double that costs the most: hit less than the others, and left often."""
    rate = sum(t["hit"] for t in tallies) / max(1, sum(t["n"] for t in tallies))
    weak = sorted((t for t in tallies if t["n"] >= ENOUGH_DOUBLES), key=lambda t: t["hit"] - rate * t["n"])
    if not weak:
        return doubles_tour()
    pick = next((t for t in weak if not resting(past, "bed", t["label"])), weak[0])
    label = pick["label"]
    return bed_drill(label, (pick["n"], pick["hit"]), 12, 5,
                     f"Feet still, smooth release. {capital(long_label(label))}, three at a time.",
                     before=last_time(past, "bed", label))


def doubles_tour():
    return {"kind": "tour", "title": "Round the doubles", "minutes": 6, "targets": ["D20", "D16", "D8", "D10", "D18", "D12"],
            "usual": None, "why": "Three darts at each of the six doubles you’ll leave most.",
            "intro": "Three at each double. Start with double 20."}


def finish_drill(past, faced, chances):
    """The two-dart finish that gets away most."""
    known = [f for f in faced if 40 < f["score"] <= 80]
    known.sort(key=lambda f: f["taken"] - f["faced"])
    pick = next((f for f in known if not resting(past, "finish", f["score"])), known[0] if known else None)
    score = pick["score"] if pick else 60
    route = ", ".join(long_label(x) for x in checkout.suggest(score))
    taken = pick and {0: "never", 1: "once", 2: "twice"}.get(pick["taken"], f"{pick['taken']} times")
    times = pick and {1: "once", 2: "twice"}.get(pick["faced"], f"{pick['faced']} times")
    return {"kind": "finish", "title": f"Take out {score}", "minutes": 6, "score": score, "goes": 5,
            "usual": chances and round(chances.finish(score, 3), 3),
            "why": last_time(past, "finish", score) + (f"Left {times}, taken out {taken}. " if pick else "One everybody leaves. ")
            + f"Five goes at {route}.",
            "intro": f"{score} left. {capital(route.replace(', ', ', then '))}."}


def faced_finishes(visits):
    """How often each finish of two darts or more was left and taken."""
    out = {}
    for v in visits:
        if v["opened"] and len(checkout.suggest(v["start"]) or []) > 1:
            f = out.setdefault(v["start"], {"score": v["start"], "faced": 0, "taken": 0})
            f["faced"] += 1
            f["taken"] += v["won"]
    return list(out.values())


# ── The session ─────────────────────────────────────────────────────────────

def progress(darts):
    """Average distance from the target in mm, over equal helpings of darts."""
    off = [math.hypot(d["dx"], d["dy"]) for d in ps.telling(darts)]
    parts = min(CHUNKS, len(off) // CHUNK)
    if parts < 2:
        return []
    size = len(off) / parts
    return [round(sum(part) / len(part), 1) for i in range(parts)
            if (part := off[round(i * size):round((i + 1) * size)])]


def costs(gain, x01, doubles):
    """[[number, what it is]]: where points and legs go."""
    out = []
    if gain >= WORTH_MOVING:
        out.append([f"{gain:.1f}", "points a visit, from aiming at the treble 20 instead of your best spot"])
    legs = sum(v["won"] for v in x01)
    at = [d for v in x01 for d in v["darts"] if d["aim"] and ps.is_double(d["aim"])]
    if legs and at:
        sure = [t for t in doubles if t["n"] >= ENOUGH_DOUBLES and t["hit"]]
        best = max(sure, key=lambda t: t["hit"] / t["n"], default=None)
        out.append([f"{len(at) / legs:.1f}", "darts at a double for each leg you win" + (
            f". At {long_label(best['label'])}, your best, it’s about {best['n'] / best['hit']:.0f}" if best else "")])
    busts = sum(v["bust"] for v in x01)
    if busts:
        out.append([str(busts), f"bust{'s' if busts > 1 else ''} in your recent matches"])
    return out


def new_session(name, records=None):
    """What the coach page shows, with four drills chosen for this player."""
    mine = ps.recent(name, RECENT, records)
    darts = [d for _, visits in mine for v in visits for d in v["darts"]]
    x01 = [v for r, visits in mine if r["mode"] == "X01" and r["rules"].get("double_out", True) for v in visits]
    past = past_drills(mine)
    misses = ps.misses_of(darts)
    session = {"id": secrets.token_hex(4), "name": name, "day": time.strftime("%Y-%m-%d"),
               "progress": progress(darts), "costs": [], "measuring": len(misses) < ps.MIN_MISSES}
    if session["measuring"]:
        return {**session,
                "title": "First, let me see you throw",
                "text": "I’m The Gaffer, your coach, and I don’t know your darts yet. Throw this session at your "
                        "normal pace. After it I can say where you "
                        "should aim, and pick drills for you.",
                "drills": [WARM_UP, bed_drill("T20", (0, 0), 30, 7, "Treble 20, three at a time. Your normal throw.", "Treble 20"),
                           doubles_tour(), bed_drill("T19", (0, 0), 12, 3, "Last one. Treble 19, normal throw.", "Treble 19")]}

    aim = ps.aim_map(misses)
    tallies = ps.doubles(darts)
    gain = gain_from_moving(misses)
    scoring = scoring_drill(past, darts, aim, gain)
    double = double_drill(past, tallies)
    finish = finish_drill(past, faced_finishes(x01), ps.Chances(misses))
    return {**session, **headline(scoring, double, gain, misses), "costs": costs(gain, x01, tallies),
            "drills": [WARM_UP, scoring, double, finish]}


def headline(scoring, double, gain, misses):
    then = "Then we work on " + (long_label(double["label"]) if "label" in double else "your doubles") + "."
    if scoring["kind"] == "spot":
        middle = misses.mean(axis=0)
        way = direction(*middle)
        drift = f"Your darts land about {math.hypot(*middle):.0f} mm {way}. " if way else ""
        return {"title": f"Move your aim and you’d score {gain:.0f} more a visit",
                "text": f"{drift}Aim {beside(*scoring['spot'])[0]}, and more of them score. We’ll practise that first. {then}"}
    if "label" in double and double["usual"] is not None:
        per = f"one in {1 / double['usual']:.0f}" if double["usual"] else "none yet"
        return {"title": f"Let’s sort out {long_label(double['label'])}",
                "text": f"You hit {per}. Moving your aim wouldn’t gain much, so first a tighter group, then that double."}
    return {"title": "Tighter group, then doubles", "text": f"Moving your aim wouldn’t gain much. {then}"}


def session_for(name, records=None):
    """Today's session with how each drill went, or a new one. A session only
    settles once a drill is started: until then it follows the newest darts."""
    session = _sessions.get(name.casefold())
    if session is None or session["day"] != time.strftime("%Y-%m-%d"):
        return {**new_session(name, records), "results": [None] * 4, "begun": False, "done": False}
    results = [None] * len(session["drills"])
    for r in records if records is not None else throws.load_all():
        p = r.get("practice")
        if p and p["session"] == session["id"] and r["finished"]:
            results[p["step"]] = p["result"]
    done = all(results)
    out = {**session, "results": results, "begun": True, "done": done}
    if done:
        beat = sum(r["beat"] is True for r in results)
        compared = sum(r["beat"] is not None for r in results)
        out["title"] = "That’s today’s session done"
        out["text"] = ("Now I know how you throw. The next session is built for you." if session["measuring"] else
                       f"You beat your usual in {beat} of {compared} drills. Whatever moved, we build on; whatever didn’t, we change.")
    return out


def begin(name, step=None):
    """Start a drill of today's session: number `step`, or the first one not done.
    Once all are done, a new session starts. The caller checks the board is free."""
    session = session_for(name)
    if session["done"]:
        _sessions.pop(name.casefold(), None)
        session = session_for(name)
        step = None
    if step is None:
        step = session["results"].index(None)
    if not session["begun"]:
        _sessions[name.casefold()] = {k: v for k, v in session.items() if k not in ("results", "begun", "done")}
    drills = session["drills"]
    game = PracticeGame(name, drills[step], session["id"], step, [d["title"] for d in drills])
    detect.start_practice(game)
    return game


def practising():
    game = detect.GAME
    return game if isinstance(game, PracticeGame) else None


def board_is_free():
    """Whether a drill can start: no match is being played."""
    return detect.GAME is None or detect.GAME.over or practising() is not None


def players():
    """Everyone with saved darts, whoever threw last first: [{name, darts, last}]."""
    records = throws.load_all()
    people = {p["name"]: {"name": p["name"], "darts": p["darts"]} for p in ps.players(records)}
    lower = {n.casefold(): n for n in people}
    for r in records:
        for i in {d["p"] for d in r["darts"]}:
            name = lower.get(r["players"][i]["name"].casefold())
            if name and not r["players"][i].get("is_ai"):
                people[name]["last"] = r["started"]
    return sorted(people.values(), key=lambda p: p["last"], reverse=True)


def next_drill():
    """On to the drill after this one. After the last, the board is put away."""
    game = practising()
    if game is None:
        return None
    if game.step + 1 < len(game.titles):
        return begin(game.player.name, game.step + 1)
    detect.end_game()
    return None
