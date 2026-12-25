"""
Checkout (finishing) suggestions for X01 games.

Given a remaining score and how many darts are left in the visit, find a
sequence of throws that finishes the leg. With double-out (the default), the
final dart must be a double or the inner bull (D-Bull = 50).

Of the routes with the fewest darts it picks the one a player would actually
throw, by adding up how awkward each dart is: singles are easy to set up with,
then the big trebles, and the finish goes to a favourite double (D20, D16)
rather than D1 or an odd one. The caller reads these out, so they must sound right.
"""

from functools import lru_cache

# Finishing darts that legally close a double-out leg: value -> label.
DOUBLES = {2 * s: f"D{s}" for s in range(1, 21)}
DOUBLES[50] = "DBull"

# Every dart you might throw to *set up* a finish, in rough preference order:
# big trebles first, then the bull, then singles high→low, then doubles.
_SETUP = (
    [(3 * s, f"T{s}") for s in range(20, 0, -1)]
    + [(50, "DBull"), (25, "Bull")]
    + [(s, f"{s}") for s in range(20, 0, -1)]
    + [(2 * s, f"D{s}") for s in range(20, 0, -1)]
)

# Any single dart (used for straight-out / non-double finishes).
_ANY_SINGLE = {}
for _s in range(1, 21):
    _ANY_SINGLE.setdefault(_s, f"{_s}")
    _ANY_SINGLE.setdefault(2 * _s, f"D{_s}")
    _ANY_SINGLE.setdefault(3 * _s, f"T{_s}")
_ANY_SINGLE.setdefault(25, "Bull")
_ANY_SINGLE.setdefault(50, "DBull")

# How awkward each dart is. Only the order these put routes in matters.
_FINISH_COST = {20: 0, 16: 0, 18: 0.8, 12: 0.8, 10: 1, 8: 1, 14: 1.5, 4: 1.5, 6: 1.7,
                25: 3.6, 2: 2.6, 3: 3, 1: 4}   # by half the value; any other double is odd
_ODD_DOUBLE = 2.5
_TREBLE_COST = {20: 1, 19: 1.2, 17: 1.6, 18: 2, 15: 2.2, 16: 2.4, 10: 2.4, 14: 2.6, 13: 2.8, 11: 3.5}
_OTHER_TREBLE = 5


def _setup_cost(value, label):
    if label[0] == "T":
        return _TREBLE_COST.get(value // 3, _OTHER_TREBLE)
    return {"DBull": 3.5, "Bull": 2.5}.get(label, 5 if label[0] == "D" else 0.5)


@lru_cache(maxsize=None)
def _solve(score, darts, double_out):
    """(cost, labels) of the best finish of `score` in exactly `darts`, or None."""
    if darts == 1:
        if double_out:
            return (_FINISH_COST.get(score // 2, _ODD_DOUBLE), (DOUBLES[score],)) if score in DOUBLES else None
        label = _ANY_SINGLE.get(score)
        return (_setup_cost(score, label), (label,)) if label else None

    best = None
    for value, label in _SETUP:
        tail = _solve(score - value, darts - 1, double_out) if value < score else None
        if tail is None:
            continue
        cost = _setup_cost(value, label) + tail[0]
        # The first of equals wins, so big trebles are thrown first.
        if best is None or cost < best[0] - 1e-9:
            best = (cost, (label, *tail[1]))
    return best


@lru_cache(maxsize=None)
def route_costs(score, darts, double_out=True):
    """{first dart: how awkward the whole route is} for every way to finish
    `score` in exactly `darts` (2 or 3). The lowest is the suggested one."""
    routes = {}
    for value, label in _SETUP:
        tail = _solve(score - value, darts - 1, double_out) if value < score else None
        if tail:
            routes[label] = _setup_cost(value, label) + tail[0]
    return routes


def suggest(score, darts_left=3, double_out=True):
    """
    Best finishing path for `score` using up to `darts_left` darts.

    Returns a list of throw labels (e.g. ["T20", "T20", "DBull"]) or None if the
    score cannot be checked out with the darts available.
    """
    if score <= 1 and double_out:
        return None
    if score <= 0:
        return None
    for n in range(1, darts_left + 1):
        best = _solve(score, n, double_out)
        if best is not None:
            return list(best[1])
    return None


def is_checkout(score, darts_left=3, double_out=True):
    """True if `score` can be finished with the darts available."""
    return suggest(score, darts_left, double_out) is not None
