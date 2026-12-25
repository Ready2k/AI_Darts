"""One player's detailed stats, worked out from the darts in throws/.

Nobody tells the app what they aimed at, so it is inferred for each dart from
the score it was thrown at and where it landed (`infer_aim`). It stays unknown
when there is no sensible guess, and nothing that depends on the aim uses it.

How a player misses is kept as a list of (dx, dy) from the target, for darts at
trebles and doubles. Moving that list to any other spot on the board gives what
they would hit there, so chances and the best place to aim need no model of
their throw. Practice darts (practice.py) come with their target.
"""

import math
from functools import lru_cache

import numpy as np

import checkout
import dartboard
import throws
from ai import get_target_coord

MIN_MISSES = 60          # darts needed before saying where to aim
MAX_MISSES = 1500        # the newest ones, so it follows the player
WILD_MM = 80             # further than this from every likely target: aim unknown
AIM_STEP = 5             # mm between spots on the "where to aim" map
SCORING = ("T20", "T19")
ROUND_MODES = {"Shanghai": lambda r: f"T{min(r, 20)}",
               "Bob's 27": lambda r: "DBull" if r > 20 else f"D{r}"}


def value(label):
    if label in ("DBull", "Bull", "Miss"):
        return {"DBull": 50, "Bull": 25, "Miss": 0}[label]
    return {"T": 3, "D": 2}.get(label[0], 1) * int(label.lstrip("TD"))


def is_double(label):
    return label == "DBull" or label[0] == "D"


def group_of(dart):
    """Which button on the stats screen a dart belongs to."""
    aim = None if dart["spot"] else dart["aim"]
    return aim if aim in SCORING else "D" if aim and is_double(aim) else ""


# ── Scoring many spots at once (dartboard.score_detail for arrays) ──────────

LABELS = (["Miss", "Bull", "DBull"] + [f"{m}{n}" for m in ("", "D", "T") for n in dartboard.SEGMENTS])
_POINTS = np.array([value(label) for label in LABELS])
_IS_DOUBLE = np.array([is_double(label) for label in LABELS])


def label_ids(x, y):
    """Index into LABELS for each spot."""
    r = np.hypot(x, y)
    seg = (((np.degrees(np.arctan2(x, y)) % 360 + 9) % 360) / 18).astype(int) % 20
    ids = 3 + seg
    ids = np.where((r >= dartboard.TREBLE_IN) & (r <= dartboard.TREBLE_OUT), 43 + seg, ids)
    ids = np.where(r >= dartboard.DOUBLE_IN, 23 + seg, ids)
    ids = np.where(r > dartboard.DOUBLE_OUT, 0, ids)
    ids = np.where(r <= dartboard.BULLS_R, 1, ids)
    return np.where(r <= dartboard.BULL_R, 2, ids)


# ── What was this dart aimed at? ────────────────────────────────────────────

@lru_cache(maxsize=None)
def likely_targets(left, darts, double_out=True):
    """[(label, how unlikely)] for a dart thrown with `left` to go."""
    if double_out and (left == 50 or 2 <= left <= 40 and left % 2 == 0) and darts == 1:
        return [("DBull" if left == 50 else f"D{left // 2}", 0)]
    if double_out and left == 50:      # the bull, or a single to leave a big double
        return [("DBull", 0), ("10", 1), ("18", 1)]
    options = []
    # Routes with the fewest darts, as the caller suggests them, and near rivals.
    for n in range(1, darts + 1):
        if n == 1:
            route = checkout.suggest(left, 1, double_out)
            if route:
                options.append((route[0], 0))
                break
            continue
        costs = checkout.route_costs(left, n, double_out)
        if costs:
            best = min(costs.values())
            options += [(label, c - best) for label, c in costs.items() if c - best <= 2.5]
            break
    if options:
        return options
    if left > 60:
        return [(label, 0) for label in SCORING]
    if left > 40:                      # leave a double for next time
        return [(str(left - to), i) for i, to in enumerate((40, 32, 36, 24)) if 1 <= left - to <= 20]
    return []


def nearest(x, y, options):
    """The likeliest target for a dart at (x, y), or None if it is near none."""
    best = None
    for label, unlikely in options:
        tx, ty = get_target_coord(label)
        far = math.hypot(x - tx, y - ty)
        if far <= WILD_MM:
            rank = far ** 2 / 1250 + unlikely      # a miss of about 25 mm is ordinary
            if best is None or rank < best[0]:
                best = (rank, label)
    return best and best[1]


def infer_aim(dart, mode, rules, left, darts, opened, round_no):
    if dart.get("aim"):
        return dart["aim"]                         # practice: it is known
    if "x" not in dart:
        return None
    if mode in ROUND_MODES:
        options = [(ROUND_MODES[mode](round_no), 0)]
    elif mode == "Count Up":
        options = [(label, 0) for label in SCORING]
    elif mode == "X01" and opened:
        options = likely_targets(left, darts, rules.get("double_out", True))
    else:
        return None
    return nearest(dart["x"], dart["y"], options)


# ── From records to visits ──────────────────────────────────────────────────

def visits_of(record, name):
    """The visits `name` threw in a match, each {start, darts, points, bust,
    won}. Points and the rest are only right for X01."""
    who = [i for i, p in enumerate(record["players"])
           if p["name"].casefold() == name.casefold() and not p.get("is_ai")]
    if not who:
        return []
    mode, rules = record["mode"], record.get("rules") or {}
    double_out, check_in = rules.get("double_out", True), rules.get("check_in", "straight")
    grouped = {}
    for d in record["darts"]:
        if d["p"] in who:
            grouped.setdefault(d["visit"], []).append(d)
    visits, leg, opened = [], None, True
    for n, darts in enumerate(grouped.values()):
        first = darts[0]
        if (first["set"], first["leg"]) != leg:
            leg, opened = (first["set"], first["leg"]), check_in == "straight"
        visit = {"start": first["score"], "leg": leg, "darts": [], "bust": False, "won": False,
                 "in_leg": first["set"] * 100 + first["leg"], "opened": opened}
        for i, d in enumerate(darts):
            label = d["hit"]
            aim = infer_aim(d, mode, rules, d["score"], 3 - i, opened, n + 1)
            dart = {"label": label, "aim": aim, "left": d["score"], "i": i,
                    "spot": "ax" in d, "known": "aim" in d, "x": d.get("x"), "y": d.get("y"), "sure": "x" in d and not d.get("by")}
            if dart["sure"] and aim:
                tx, ty = (d["ax"], d["ay"]) if dart["spot"] else get_target_coord(aim)
                dart["dx"], dart["dy"] = d["x"] - tx, d["y"] - ty
            visit["darts"].append(dart)
            if mode == "X01":
                if not opened:
                    opened = is_double(label) or check_in == "master" and label[0] == "T"
                    if not opened:
                        continue
                after = d["score"] - value(label)
                if after < 0 or double_out and (after == 1 or after == 0 and not is_double(label)):
                    visit["bust"] = True
                elif after == 0:
                    visit["won"] = True
        last = darts[-1]
        scored = opened and not visit["bust"]
        visit["points"] = first["score"] - last["score"] + (value(last["hit"]) if scored else 0) if scored else 0
        visits.append(visit)
    return visits


# ── The numbers ─────────────────────────────────────────────────────────────

def telling(darts):
    """The darts that show how the player misses: those at trebles, doubles and
    practice spots. Once the coach has had them aim beside a treble, a match dart
    near that treble no longer says where it was aimed, so those are left out."""
    out, moved = [], False
    for d in darts:
        moved = moved or d["spot"]
        if "dx" in d and (d["spot"] or d["aim"][0] in "TD") and (
                d["known"] or not moved or is_double(d["aim"])):
            out.append(d)
    return out


def misses_of(darts):
    """(n, 2) array of how far each telling dart was off."""
    out = [(d["dx"], d["dy"]) for d in telling(darts)]
    return np.array(out[-MAX_MISSES:], dtype=float).reshape(-1, 2)


def average_at(x, y, misses):
    """Points an average dart is worth when aimed at (x, y)."""
    return float(_POINTS[label_ids(x + misses[:, 0], y + misses[:, 1])].mean())


def aim_map(misses):
    """Points a visit for aiming at each spot on the board, and the best one."""
    few = misses[-600:]
    side = np.arange(-170, 171, AIM_STEP)
    gx, gy = np.meshgrid(side, side[::-1])
    grid = _POINTS[label_ids(gx[..., None] + few[:, 0], gy[..., None] + few[:, 1])].mean(axis=2) * 3
    grid[np.hypot(gx, gy) > dartboard.DOUBLE_OUT] = -1
    # Smooth a little: with few darts a single spot can be best by luck.
    padded = np.pad(np.where(grid < 0, np.nan, grid), 1, constant_values=np.nan)
    around = np.stack([padded[1 + j:padded.shape[0] - 1 + j, 1 + i:padded.shape[1] - 1 + i]
                       for j in (-1, 0, 1) for i in (-1, 0, 1)])
    counts = np.isfinite(around).sum(axis=0)
    smooth = np.where(counts, np.nansum(around, axis=0) / np.maximum(counts, 1), -1)
    smooth[grid < 0] = -1
    j, i = np.unravel_index(np.argmax(smooth), smooth.shape)
    x, y = float(gx[j, i]), float(gy[j, i])
    targets = [(label, average_at(*get_target_coord(label), misses) * 3)
               for label in ("T20", "T19", "T18", "T17", "T16", "DBull")]
    return {"step": AIM_STEP, "grid": [[round(float(v), 1) for v in row] for row in smooth],
            "low": round(float(smooth[smooth >= 0].min()), 1), "high": round(float(smooth.max()), 1),
            "best": [x, y], "label": LABELS[int(label_ids(np.array(x), np.array(y)))],
            "points": round(average_at(x, y, misses) * 3, 1),
            "targets": [[label, round(v, 1)] for label, v in sorted(targets, key=lambda t: -t[1])]}


class Chances:
    """How likely a player who misses like this is to finish."""

    def __init__(self, misses):
        self._misses = misses
        self._outcomes = {}
        self._memo = {}

    def outcomes(self, aim):
        """[(points, is a double, probability)] for a dart at `aim`."""
        if aim not in self._outcomes:
            x, y = get_target_coord(aim)
            ids = label_ids(x + self._misses[:, 0], y + self._misses[:, 1])
            share = np.bincount(ids, minlength=len(LABELS)) / len(ids)
            merged = {}
            for i in np.nonzero(share)[0]:
                key = int(_POINTS[i]), bool(_IS_DOUBLE[i])
                merged[key] = merged.get(key, 0) + float(share[i])
            self._outcomes[aim] = [(*k, p) for k, p in merged.items()]
        return self._outcomes[aim]

    def finish(self, left, darts, first=None):
        """Chance of finishing `left` on a double this visit, following the
        suggested route after `first`."""
        if not first and (left, darts) in self._memo:
            return self._memo[left, darts]
        aim = first or (checkout.suggest(left, darts) or [None])[0]
        total = 0.0
        if aim:
            for points, double, p in self.outcomes(aim):
                after = left - points
                if after == 0 and double:
                    total += p
                elif after >= 2 and darts > 1:
                    total += p * self.finish(after, darts - 1)
        if not first:
            self._memo[left, darts] = total
        return total


def finishes(visits, misses, limit=9):
    """The finishes faced most, how they went, and a better route if there is one.
    Finishes with one dart are left out: those are in doubles()."""
    chances = Chances(misses) if len(misses) >= MIN_MISSES else None
    faced = {}
    for v in visits:
        if v["opened"] and len(checkout.suggest(v["start"]) or []) > 1:
            f = faced.setdefault(v["start"], {"faced": 0, "taken": 0, "first": {}})
            f["faced"] += 1
            f["taken"] += v["won"]
            aim = v["darts"][0]["aim"]
            if aim:
                f["first"][aim] = f["first"].get(aim, 0) + 1
    rows = []
    for score, f in sorted(faced.items(), key=lambda kv: (-kv[1]["faced"], kv[0]))[:limit]:
        first = max(f["first"], key=f["first"].get) if f["first"] else checkout.suggest(score)[0]
        row = {"score": score, "faced": f["faced"], "taken": f["taken"],
               "route": route_from(score, first), "chance": None, "better": None}
        if chances:
            mine = chances.finish(score, 3, first)
            row["chance"] = round(100 * mine, 1)
            rivals = [a for a, _ in likely_targets(score, 3) if a != first]
            best = max(rivals, key=lambda a: chances.finish(score, 3, a), default=None)
            if best:
                theirs = chances.finish(score, 3, best)
                if theirs - mine >= 0.02 and theirs >= 1.15 * mine:
                    row["better"] = {"route": route_from(score, best), "chance": round(100 * theirs, 1)}
        rows.append(row)
    return sorted(rows, key=lambda r: -r["score"])


def route_from(score, first):
    after = score - value(first)
    rest = checkout.suggest(after, 2) if after else []
    return [first] + (rest or [])


def doubles(darts):
    tally = {}
    for d in darts:
        if d["aim"] and is_double(d["aim"]) and not d["spot"]:
            t = tally.setdefault(d["aim"], {"label": d["aim"], "n": 0, "hit": 0})
            t["n"] += 1
            t["hit"] += d["label"] == d["aim"]
    return sorted(tally.values(), key=lambda t: (-t["n"], t["label"]))


def summary(darts, points_a_visit=None):
    """Accuracy of a group of darts."""
    aimed = [d for d in darts if d["aim"]]
    placed = np.array([(d["dx"], d["dy"]) for d in aimed if "dx" in d], dtype=float).reshape(-1, 2)
    out = {"n": len(aimed), "hit": sum(d["label"] == d["aim"] for d in aimed),
           "near": sum(d["label"].lstrip("TD") == d["aim"].lstrip("TD") for d in aimed),
           "outside": sum(d["label"] == "Miss" for d in aimed),
           "points": round(3 * float(np.mean([value(d["label"]) for d in aimed])), 1) if aimed else None}
    if len(placed):
        mid, spread = placed.mean(axis=0), placed.std(axis=0)
        out.update(dx=round(float(mid[0]), 1), dy=round(float(mid[1]), 1),
                   sx=round(float(spread[0]), 1), sy=round(float(spread[1]), 1),
                   far=round(float(np.hypot(placed[:, 0], placed[:, 1]).mean()), 1))
    return out


def _card(kind, number, darts, when, **more):
    return {"kind": kind, "value": number, "when": when, **more,
            "darts": [{"label": d["label"], "x": d["x"], "y": d["y"]} for d in darts]}


def records(matches):
    """Best and worst moments from [(when, X01 visits)]."""
    best, worst = {}, {}

    def keep(into, kind, rank, *card, **more):
        if kind not in into or rank > into[kind][0]:
            into[kind] = (rank, _card(kind, *card, **more))

    for when, visits in matches:
        legs = {}
        for v in visits:
            legs.setdefault(v["leg"], []).append(v)
            darts = v["darts"]
            keep(best, "visit", v["points"], v["points"], darts, when)
            if v["won"]:
                keep(best, "finish", v["start"], v["start"], darts, when)
            if v["bust"]:
                keep(worst, "bust", v["start"], v["start"], darts, when)
            if v["opened"] and v["start"] > 180 and len(darts) == 3:
                keep(worst, "visit", -v["points"], v["points"], darts, when)
            placed = [d for d in darts if d["sure"]]
            if len(placed) == 3:
                x, y = (sum(d[k] for d in placed) / 3 for k in "xy")
                size = sum(math.hypot(d["x"] - x, d["y"] - y) for d in placed) / 3
                keep(best, "group", -size, round(size, 1), darts, when)
            for d in darts:
                if "dx" in d:
                    far = math.hypot(d["dx"], d["dy"])
                    keep(worst, "wild", far, round(far / 10, 1), [d], when, aim=d["aim"])
        for leg in legs.values():
            if leg[-1]["won"]:
                n = sum(len(v["darts"]) for v in leg)
                start = leg[0]["start"]
                if start == 501:
                    keep(best, "leg", -n, n, leg[-1]["darts"], when)
                at = [d for v in leg for d in v["darts"] if d["aim"] and is_double(d["aim"])]
                if len(at) > 3:
                    keep(worst, "doubles", len(at), len(at), at, when)
    order = ("visit", "finish", "leg", "group"), ("wild", "visit", "bust", "doubles")
    return [[into[k][1] for k in kinds if k in into] for into, kinds in zip((best, worst), order)]


BUCKETS = ((0, 19), (20, 39), (40, 59), (60, 79), (80, 99), (100, 139), (140, 180))


def scoring(visits):
    """How visits score before a finish is on."""
    full = [v for v in visits if v["opened"] and v["start"] > 180 and len(v["darts"]) == 3]
    if not full:
        return None
    return {"visits": len(full),
            "buckets": [[a, b, sum(a <= v["points"] <= b for v in full)] for a, b in BUCKETS],
            "by_dart": [round(sum(value(v["darts"][i]["label"]) for v in full) / len(full), 1) for i in range(3)]}


def players(records_=None):
    """Everyone with saved darts, most darts first: [{name, matches, darts}]."""
    out = {}
    for r in throws.load_all() if records_ is None else records_:
        for i, p in enumerate(r["players"]):
            n = sum(d["p"] == i for d in r["darts"])
            if n and not p.get("is_ai"):
                row = out.setdefault(p["name"].casefold(), {"name": p["name"], "matches": 0, "darts": 0})
                row["matches"] += r["mode"] != "Practice"
                row["darts"] += n
    return sorted(out.values(), key=lambda r: -r["darts"])


def recent(name, matches=None, records_=None):
    """[(record, visits)] for the player's last `matches` matches, oldest first,
    with the practice they did in between."""
    mine = []
    seen = 0
    for r in reversed(throws.load_all() if records_ is None else records_):
        if matches and seen >= matches:
            break
        visits = visits_of(r, name)
        if visits:
            mine.append((r, visits))
            seen += r["mode"] != "Practice"
    return mine[::-1]


def stats(name, matches=None, records_=None):
    """Everything the detailed stats screen shows, for the last `matches`."""
    mine = recent(name, matches, records_)
    all_visits = [v for _, visits in mine for v in visits]
    darts = [d for v in all_visits for d in v["darts"]]
    x01 = [(r["started"], visits) for r, visits in mine if r["mode"] == "X01"]
    x01_visits = [v for _, visits in x01 for v in visits]
    x01_out = [v for r, visits in mine if r["mode"] == "X01" and r["rules"].get("double_out", True)
               for v in visits]
    misses = misses_of(darts)
    thrown = sum(len(v["darts"]) for v in x01_visits)
    legs = {}
    for i, (_, visits) in enumerate(x01):
        for v in visits:
            legs.setdefault((i, v["leg"]), []).append(v)
    opening = [v["points"] for leg in legs.values() for v in leg[:3] if v["start"] > 180 or v["won"]]
    best, worst = records(x01)
    return {
        "name": name,
        "matches": sum(r["mode"] != "Practice" for r, _ in mine),
        "darts_thrown": len(darts),
        "groups": {g: summary([d for d in darts if group_of(d) == g]) for g in (*SCORING, "D")},
        "all": {"n": len(darts), "trebles": sum(d["label"][0] == "T" for d in darts),
                "average": round(3 * sum(v["points"] for v in x01_visits) / thrown, 1) if thrown else None,
                "first_nine": round(sum(opening) / len(opening), 1) if opening else None,
                "legs_won": sum(v["won"] for v in x01_visits)},
        # [x, y, group, what it hit, did it hit the target]
        "darts": [[d["x"], d["y"], group_of(d), d["label"], d["label"] == d["aim"]]
                  for d in darts if d["sure"]],
        "aim": aim_map(misses) if len(misses) >= MIN_MISSES else None,
        "aim_needs": max(0, MIN_MISSES - len(misses)),
        "finishes": finishes(x01_out, misses),
        "doubles": doubles(darts)[:8],
        "best": best, "worst": worst,
        "scoring": scoring(x01_visits),
    }
