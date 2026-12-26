"""Tour mode: a career for one player against the computer, from a front room to
a world final.

A career is a number of nights. Each night is a knockout at one venue, played a
match at a time as ordinary games of 501, so it can stop after any match and
carry on another day. Points open the next venue and never go down.

Opponents are set from the player's own average while the tour is still at home,
and stay put from the first night out: getting better is what beats them. One leg
says too little to set them for good: in simulated careers, players who had
thrown it well above their usual level never got off the road. Winning the world
final raises them to what the player averages by then. That makes the road as long for a beginner
as for a good player. Careers are kept in careers.json, by player name.
"""

import json
import math
import threading
import time
from pathlib import Path

import detect
import player_stats
import throws
from files import replace_text

CAREERS_FILE = Path("careers.json")
ENOUGH_DARTS = 60       # darts at X01 before an average means anything
FORM_DARTS = 450        # how far back the current average looks

# id: (name, their average as a share of the player's `start`, below).
# Their characters are in frontend/src/config/tour.js, by the same ids.
FOES = {
    "dave": ("Dave Next Door", 0.75), "pat": ("Auntie Pat", 0.8), "kev": ("Kev from Work", 0.85),
    "local": ("The Local", 0.85), "hammer": ("The Hammer", 0.92),
    "ninja": ("Shadow Dart", 0.92), "viking": ("Iron Dane", 0.98), "posh": ("Lord Double", 1.04),
    "rockstar": ("The Axe Man", 1.0), "cyber": ("Neon Shark", 1.06), "machine": ("The Machine", 1.12),
    # In the ranking and in the draw, but never on the player's own route.
    "cowboy": ("Lone Shooter", None), "wizard": ("Grand Magus", None),
}

# `at`: points that open it. `foes`: who stands in the way, in order; at home it's
# one of them a night, in turn. `legs`: legs that win each match. `points`: for a
# night with 0, 1, 2... matches won. The ids are what the broadcast view goes by.
VENUES = [
    {"id": "home", "name": "The Front Room", "size": "Home", "at": 0, "foes": ["dave", "pat", "kev"], "legs": [2],
     "points": [10, 40], "prize": "The good biscuits", "go": "Play in your front room",
     "about": "One match against a mate, best of 3 legs."},
    {"id": "club", "name": "The Crooked Dart", "size": "Small venue", "at": 100, "foes": ["local", "hammer"], "legs": [2, 2],
     "points": [20, 50, 100], "prize": "A pewter tankard", "go": "Play at the pub", "others": ["cowboy"],
     "about": "Four players, two rounds, best of 3 legs."},
    {"id": "medium", "name": "The Leisure Centre", "size": "Medium venue", "at": 350, "foes": ["ninja", "viking", "posh"], "legs": [2, 2, 3],
     "points": [40, 80, 140, 250], "prize": "The County Shield", "go": "Play the county open", "others": ["cowboy", "hammer", "rockstar", "local"],
     "about": "Eight players, three rounds, best of 3 legs. The final is best of 5."},
    {"id": "large", "name": "The Big Stage", "size": "The world final", "at": 1000, "foes": ["rockstar", "cyber", "machine"], "legs": [3, 3, 4],
     "points": [100, 200, 350, 800], "prize": "The world title", "go": "Play the world final", "others": ["wizard", "viking", "posh", "ninja"],
     "about": "Eight players, three rounds, best of 5 legs. The final is best of 7."},
]
ROUNDS = {1: ["match"], 2: ["semi-final", "final"], 3: ["quarter-final", "semi-final", "final"]}

# The rest of the ranking: computer players on fixed points, to climb past.
_KNOWN = {"machine": 3150, "wizard": 2480, "cyber": 2120, "rockstar": 1790, "posh": 1420, "viking": 1130, "ninja": 890,
          "hammer": 560, "cowboy": 430, "local": 310, "kev": 120, "pat": 80, "dave": 30}
_FIRST = ["Big", "Lucky", "Little", "Slow", "Steady", "Mad", "Quiet", "Gentle", "Sunday"]
_LAST = ["Trev", "Mo", "Brenda", "Olu", "Sue", "Stan", "Priya", "Ken"]
LADDER = [{"id": i, "name": FOES[i][0], "points": p} for i, p in _KNOWN.items()] + [
    {"name": f"{_FIRST[i % 9]} {_LAST[i % 8]}", "points": round(2760 * (1 - i / 51) ** 2.1 / 5) * 5 + 5} for i in range(51)]

_lock = threading.RLock()
_live = {"game": None, "name": None, "tag": None, "counts": False}     # the tour match on the board


# ── Careers on disk ─────────────────────────────────────────────────────────

def _load():
    try:
        data = json.loads(CAREERS_FILE.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return {}
    return data if isinstance(data, dict) else {}


def _save(career):
    data = _load()
    data[career["name"].casefold()] = career
    replace_text(CAREERS_FILE, json.dumps(data, indent=1))


def is_computer(name):
    """Whether this is the name of a computer player on the tour."""
    return name.casefold() in {r["name"].casefold() for r in LADDER}


# ── Averages and chances ────────────────────────────────────────────────────

def form(name, records=None):
    """(three-dart average over the latest X01 darts, how many there were). Only
    501 and up when there is enough of it: a short game has more darts at doubles."""
    best = (0.0, 0)
    records = throws.load_all() if records is None else records
    for shortest in (501, 0):
        points = darts = 0
        for r in reversed(records):
            if r["mode"] != "X01" or r["rules"].get("start_score", 0) < shortest:
                continue
            for v in reversed(player_stats.visits_of(r, name)):
                if v["opened"] and darts < FORM_DARTS:
                    points, darts = points + v["points"], darts + len(v["darts"])
            if darts >= FORM_DARTS:
                break
        best = (3 * points / darts if darts else 0.0, darts)
        if darts >= ENOUGH_DARTS:
            break
    return best


def match_odds(me, foe, first):
    """How often a player averaging `me` beats one averaging `foe`, first to
    `first` legs. The 4.5 fits legs thrown by ai.py at averages from 28 to 75."""
    leg = 1 / (1 + math.exp(-4.5 * (1 - foe / max(me, 1))))
    n = 2 * first - 1
    return sum(math.comb(n, k) * leg ** k * (1 - leg) ** (n - k) for k in range(first, n + 1))


# ── Where a career stands ───────────────────────────────────────────────────

def reached(points):
    """The best venue these points open, as an index into VENUES."""
    return max(i for i, v in enumerate(VENUES) if points >= v["at"])


def won(nights, venue):
    return any(n["venue"] == venue and n["wins"] == n["of"] for n in nights)


def _settled(career, average):
    """The career, with opponents set from `average` if it hasn't left home yet."""
    if not any(n["venue"] for n in [*career["nights"], career["night"] or {"venue": 0}]):
        career["start"] = round(average, 1)
    return career


def _route(career, venue):
    """[[id, average]] of the opponents for a night at VENUES[venue]."""
    foes = VENUES[venue]["foes"]
    if venue == 0:
        foes = [foes[sum(n["venue"] == 0 for n in career["nights"]) % len(foes)]]
    return [[i, round(career["start"] * FOES[i][1], 1)] for i in foes]


def ranking(name):
    """The top of the ranking and the places around every person: rows of
    {place, name, points, id or person}, and the place of `name`."""
    people = [{"name": c["name"], "points": c["points"], "person": True} for c in _load().values()]
    if all(p["name"].casefold() != name.casefold() for p in people):
        people.append({"name": name, "points": 0, "person": True})
    rows = sorted(LADDER + people, key=lambda r: (-r["points"], "person" not in r))
    rows = [{"place": i + 1, **r} for i, r in enumerate(rows)]
    near = [r["place"] for r in rows if "person" in r]
    mine = next(r["place"] for r in rows if "person" in r and r["name"].casefold() == name.casefold())
    return [r for r in rows if r["place"] <= 6 or any(abs(r["place"] - p) <= 1 for p in near)], mine


def says(career, average):
    """The Gaffer's heading and a sentence or two, for the road."""
    nights, points = career["nights"], career["points"]
    at = reached(points)
    last, night = nights[-1] if nights else None, career["night"]
    if night:
        v = VENUES[night["venue"]]
        name = FOES[night["foes"][night["round"]][0]][0]
        if not night["round"]:
            return f"{name} is waiting", f"You’re in the draw at {v['name']}. Play when you’re ready."
        return f"{name} next", f"You’re still in it at {v['name']}. Breathe, have some water, same throw."
    if not last:
        return "Everyone starts in somebody’s front room", (
            f"You average {average:.0f}, so I’ve found mates you can beat. {VENUES[1]['at']} points and {VENUES[1]['name']} opens.")
    took = f"You take {last['gained']} points."
    if last["wins"] == last["of"] and last["venue"] == 3:
        return "Champion of the world", ("I’ve waited thirty years to say that. Now they’re all coming for you, "
                                         "and they’ll be as good as you’ve become.")
    if last["opened"]:
        v = VENUES[at]
        return f"{v['name']} wants you", f"{took} You’ve earned it. {v['about']} They’re better there."
    if last["wins"] == last["of"]:
        prize = VENUES[last["venue"]]["prize"]
        return "That’s the way", f"{took} And you win {prize[0].lower()}{prize[1:]}."
    if last["wins"]:
        return "So close", f"{took} You won {last['wins']} of {last['of']}. Next time you finish it."
    return "We go again", f"No shame in it. {took} Do a session with me before the next one."


def view(name):
    """Everything the tour screen shows for one player."""
    with _lock:
        career = _load().get(name.casefold())
        average, darts = form(name)
        rows, place = ranking(name)
        out = {"name": career["name"] if career else name, "average": round(average, 1), "place": place, "ranking": rows,
               "computers": len(LADDER)}
        if not career and darts < ENOUGH_DARTS:
            return {**out, "needs": ENOUGH_DARTS - darts}
        # Shown before the first match too; it's only kept once that starts.
        career = _settled(career or _new(name), average)
        average = max(average, 1)
        at, night, venues = reached(career["points"]), career["night"], []
        for i, v in enumerate(VENUES):
            tonight = night if night and night["venue"] == i else None
            foes = tonight["foes"] if tonight else _route(career, i)
            names = ROUNDS[len(foes)]
            venues.append({**{k: v[k] for k in ("id", "name", "size", "at", "about", "prize", "go", "points")},
                           "open": i <= at, "won": won(career["nights"], i),
                           "others": [FOES[o][0] for o in v.get("others", ())],
                           "route": [{"id": f, "name": FOES[f][0], "average": a, "round": names[n],
                                      "odds": round(match_odds(average, a, v["legs"][n]), 2)} for n, (f, a) in enumerate(foes)]})
        title, text = says(career, average)
        return {**out, "start": career["start"], "points": career["points"], "at": at, "venues": venues,
                "nights": career["nights"], "night": night and {"venue": night["venue"], "round": night["round"]},
                "title": title, "text": text}


def _new(name):
    return {"name": name, "start": 0, "points": 0, "nights": [], "night": None}


# ── Playing ─────────────────────────────────────────────────────────────────

def _begin(players, legs, debug, **live):
    game = detect.new_game(players=players, mode="X01", start_score=501, check_in="straight", double_in=False,
                           double_out=True, legs_to_win=legs, sets_to_win=1, debug=debug)
    _live.update(game=game, **live)


def play(name, venue=None, debug=False):
    """Put the next match of the player's night on the board, or their first at
    VENUES[venue]. Someone without enough darts throws a leg of 501 alone. Raises
    ValueError with what to tell them. The caller checks the board is free."""
    with _lock:
        career = _load().get(name.casefold())
        average, darts = form(name)
        if not career:
            if darts < ENOUGH_DARTS:
                _begin([{"name": name}], 1, debug, name=name, counts=False, tag={
                    "player": name, "title": "A leg on your own, so The Gaffer can see you throw"})
                return
            career = _new(name)
        career, night = _settled(career, average), career["night"]
        if not night:
            if venue is None or venue > reached(career["points"]):
                raise ValueError("That venue isn’t open yet.")
            night = career["night"] = {"venue": venue, "foes": _route(career, venue), "round": 0, "darts": 0, "points": 0}
        elif venue not in (None, night["venue"]):
            raise ValueError(f"The night at {VENUES[night['venue']]['name']} isn’t over yet.")
        _save(career)
        v, n = VENUES[night["venue"]], night["round"]
        foe, plays_at = night["foes"][n]
        rounds = ROUNDS[len(night["foes"])]
        _begin([{"name": career["name"]}, {"name": FOES[foe][0], "is_ai": True, "ai_level": plays_at}], v["legs"][n], debug,
               name=career["name"], counts=True, tag={
                   "player": career["name"], "venue": v["id"], "venue_name": v["name"], "round_name": rounds[n],
                   "final": n == len(rounds) - 1, "title": f"{v['name']}, {rounds[n]}" if len(rounds) > 1 else v["name"]})


def tag():
    """What the game on the board is in the tour, for the screens, or None."""
    return _live["tag"] if _live["game"] is not None and detect.GAME is _live["game"] else None


def match_over(game):
    """Count a finished match, once. Other games are ignored."""
    with _lock:
        if game is None or game is not _live["game"] or not _live["counts"] or not game.over:
            return
        _live["counts"] = False
        career = _load().get(_live["name"].casefold())
        if not career or not career["night"]:
            return
        me, night = game.players[0], career["night"]
        night["darts"] += me.total_darts
        night["points"] += round(me.three_dart_avg * me.total_darts / 3)
        if game.winner is me:
            night["round"] += 1
        if game.winner is not me or night["round"] == len(night["foes"]):
            _end_night(career)
        _save(career)


def leave_night(name):
    """Go home early: the night counts with the matches won so far, or not at all
    if there are none, since turning up shouldn't be worth points. The caller
    checks that none of its matches is on the board."""
    with _lock:
        career = _load().get(name.casefold())
        if career and career["night"]:
            if career["night"]["round"]:
                _end_night(career)
            career["night"] = None
            _save(career)


def _end_night(career):
    night, before = career["night"], reached(career["points"])
    wins, gained = night["round"], VENUES[night["venue"]]["points"][night["round"]]
    career["points"] += gained
    career["night"] = None
    career["nights"].append({
        "day": time.strftime("%Y-%m-%d"), "venue": night["venue"], "wins": wins, "of": len(night["foes"]), "gained": gained,
        "average": round(3 * night["points"] / night["darts"], 1) if night["darts"] else None,
        "opened": reached(career["points"]) > before})
    if night["venue"] == 3 and wins == len(night["foes"]):
        career["start"] = max(career["start"], round(form(career["name"])[0], 1))
