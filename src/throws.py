"""Keep every dart of every match, for the detailed stats and the coach.

The engines list the darts in `game.throws` as they are thrown (see
corrections.py). This writes each match to its own file, `throws/<id>.json`,
again after every change, so abandoned games, corrections and undone darts are
right and a crash loses nothing. The folder is git-ignored: it holds detailed
records of the people who played, and the repository is public.

A dart is {p, set, leg, visit, score, hit, t} plus, when known, {x, y, by}:
  p      index into the record's `players`
  score  the thrower's score before the dart (what was left, in X01)
  hit    "T20", "D16", "5", "Bull", "DBull" or "Miss", as in checkout.py
  t      seconds since the first dart
  x, y   where it landed, in mm from the bull (right and up are positive)
  aim    practice only: the target, as in `hit`; with ax, ay when it was a spot
         in mm instead of a bed
  by     "corrected" or "clicked" if a person placed it. Its position is then
         only roughly right: good for what was hit, not for accuracy.
Everything else can be worked out by playing the darts through the engine again.
"""

import json
import os
import secrets
import time
from pathlib import Path

THROWS_DIR = Path("throws")

# What create_game() or X01Game() needs to set the same match up again.
_RULES = ("start_score", "check_in", "double_out", "legs_to_win", "sets_to_win",
          "rounds", "lives0", "arm_mode", "target_score")

_saved = {"game": None, "id": None, "rules": None, "text": None}


def short_label(hit):
    if hit.ring in ("INNER_BULL", "OUTER_BULL", "MISS"):
        return {"INNER_BULL": "DBull", "OUTER_BULL": "Bull", "MISS": "Miss"}[hit.ring]
    return {"DOUBLE": "D", "TRIPLE": "T"}.get(hit.ring, "") + str(hit.segment)


def rules_of(game):
    return {k: getattr(game, k) for k in _RULES if hasattr(game, k)}


def record_of(game, rules=None):
    """The match so far as a JSON-ready dict. Needs at least one dart."""
    darts = game.throws[:game.dart_seq]     # undone darts stay in the list until replaced
    start = game.throws[0]["at"]
    out = []
    for d in darts:
        row = {k: d[k] for k in ("p", "set", "leg", "visit", "score")}
        row["hit"] = short_label(d["hit"])
        row["t"] = round(d["at"] - start, 1)
        if d["position"]:
            row["x"], row["y"] = (round(float(v), 1) for v in d["position"])
        if d.get("aim"):
            row["aim"], spot = d["aim"]
            if spot:
                row["ax"], row["ay"] = spot
        if d["by"]:
            row["by"] = d["by"]
        out.append(row)
    players = []
    for p in game.players:
        row = {"name": p.name, "is_ai": p.is_ai, "ai_level": p.ai_level}
        number = getattr(p, "state", {}).get("number")     # Killer
        if number is not None:
            row["number"] = number
        players.append(row)
    record = {
        "started": time.strftime("%Y-%m-%d %H:%M", time.localtime(start)),
        "mode": getattr(game, "mode", "X01"),
        "rules": rules or rules_of(game),
        "players": players,
        "finished": game.over,
        "winner": game.winner.name if game.winner else None,
        "visits": game.visit_no,      # how many have ended; the last can end short
        "darts": out,
    }
    if hasattr(game, "practice_record"):
        record["practice"] = game.practice_record()
    return record


def save(game):
    """Write the match if it changed since the last call. Matches between
    computer players only are not kept."""
    if game is None or all(p.is_ai for p in game.players):
        return
    if not game.throws:
        return
    if _saved["game"] is not game:
        stamp = time.strftime("%Y%m%d-%H%M%S", time.localtime(game.throws[0]["at"]))
        # The rules as the match began: Baseball adds innings when it's a draw.
        _saved.update(game=game, id=f"{stamp}-{secrets.token_hex(2)}",
                      rules=rules_of(game), text=None)
    text = json.dumps(record_of(game, _saved["rules"]), separators=(",", ":"))
    if text == _saved["text"]:
        return
    path = THROWS_DIR / f"{_saved['id']}.json"
    try:
        THROWS_DIR.mkdir(exist_ok=True)
        tmp = path.with_suffix(".tmp")
        tmp.write_text(text)
        os.replace(tmp, path)
        _saved["text"] = text
    except OSError as e:
        print(f"Could not save the darts: {e}")


def load_all():
    """Every saved match, oldest first."""
    records = []
    for path in sorted(THROWS_DIR.glob("*.json")):
        try:
            records.append(json.loads(path.read_text()))
        except (ValueError, OSError):
            continue
    return records
