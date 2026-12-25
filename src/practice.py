"""Practice drills, played on the real board like any other game.

`PracticeGame` is one drill for one player. It runs as `detect.GAME`, so both
detection engines, corrections, undo and the record of every dart work as in a
match. It is not a match: server.py keeps it out of the match history. coach.py
decides which drills to do; this knows the target of each dart, when the drill is
over and what the coach says about the darts just thrown.

A drill is a JSON-ready dict: {kind, title, intro, usual, ...} with, by kind:
  round   targets, darts   hit each number once, anywhere in it, in at most `darts`
  tour    targets          a visit of three darts at each target
  bed     label, darts     every dart at the same bed
  spot    spot, label, darts   every dart at [x, y] in mm, which is near bed `label`
  finish  score, goes      take `score` out, a visit each time
`usual` is what the player normally gets, to beat: the share of darts that hit
(bed), points a visit (spot) or the chance of taking it out (finish), or None.
"""

import math

import checkout
from ai import get_target_coord
from games import BaseGame

ENOUGH_TO_JUDGE = 6      # darts before the coach mentions which way they drift


def long_label(label):
    if label in ("DBull", "Bull", "Miss"):
        return {"DBull": "bullseye", "Bull": "outer bull", "Miss": "off the board"}[label]
    return {"T": "treble ", "D": "double "}.get(label[0], "single ") + label.lstrip("TD")


def capital(text):
    return text[:1].upper() + text[1:]


def direction(dx, dy, least=3):
    """"low and left", or "" when it is too little to mention."""
    words = []
    if abs(dy) >= least:
        words.append("low" if dy < 0 else "high")
    if abs(dx) >= least:
        words.append("left" if dx < 0 else "right")
    return " and ".join(words)


def next_target(left, darts):
    """What to throw at with `left` to go: the finish, or a single that leaves one."""
    route = checkout.suggest(left, darts)
    if route:
        return route[0]
    if left > 60:
        return "T20"
    return next((str(left - to) for to in (40, 32, 36, 24, 16, 8, 4, 2) if 1 <= left - to <= 20), "1")


class PracticeGame(BaseGame):
    mode = "Practice"
    _undo_also = ("log", "at", "left", "goes", "won", "said", "warned")

    def __init__(self, name, drill, session=None, step=0, titles=()):
        self.drill = drill
        self.session = session      # which session it belongs to, and which of its
        self.step = step            # drills it is; `titles` names them all
        self.titles = list(titles) or [drill["title"]]
        self.log = []               # this drill's darts: {ok, points, visit, off}
        self.at = 0                 # round: how many targets have been hit
        self.left = drill.get("score", 0)
        self.goes = self.won = 0    # finish
        self.warned = False         # has mentioned which way the darts drift
        self.said = [0, drill["intro"]]     # [darts thrown at the time, words]
        super().__init__([name])
        self.player.score = self.left

    # ── the target ──

    def target(self):
        """(label, spot in mm or None) for the next dart, or None when it's over."""
        d = self.drill
        if self.over:
            return None
        if d["kind"] == "round":
            return d["targets"][self.at], None
        if d["kind"] == "tour":
            return d["targets"][min(self.visit_no, len(d["targets"]) - 1)], None
        if d["kind"] == "finish":
            return next_target(self.left, self.darts_left), None
        return d["label"], d.get("spot")

    def _note_throw(self, hit, position):
        super()._note_throw(hit, position)
        self.throws[self.dart_seq]["aim"] = self.target()

    # ── scoring ──

    def _apply(self, player, hit):
        from throws import short_label      # throws.py is only about saving

        throw = self.throws[self.dart_seq]
        aim, spot = throw["aim"]
        label, kind = short_label(hit), self.drill["kind"]
        tx, ty = spot or get_target_coord(aim)
        number = lambda text: text.lstrip("TD")
        ok = number(label) == number(aim) if kind in ("round", "spot") else label == aim
        where = throw["position"]
        self.log.append({"ok": ok, "points": hit.points, "visit": self.visit_no,
                         "off": [where[0] - tx, where[1] - ty] if where else None})
        if kind == "round":
            self.at += ok
            if ok and self.at < len(self.drill["targets"]):
                self._say(f"Good. Now the {self.drill['targets'][self.at]}.")
            elif not ok:
                self._say(f"That’s {long_label(label)}. Stay on the {aim}.")
        elif kind == "finish":
            self._finish_dart(player, hit)
        return hit.points, ""

    def _finish_dart(self, player, hit):
        after = self.left - hit.points
        self.go_over = None
        if after == 0 and (hit.ring in ("DOUBLE", "INNER_BULL")):
            self.go_over = "won"
        elif after < 2:
            self.go_over = "bust"
        else:
            self.left = player.score = after
            more = 2 - len(self.turn)       # this dart isn't in `turn` yet
            if more > 0:
                aim = long_label(next_target(after, more))
                self._say(f"{after} left. " + (f"Go for {aim}." if checkout.suggest(after, more)
                                               else f"Leave a double: {aim}."))

    go_over = None      # only between a dart and the end of its visit

    def _visit_should_end(self, player):
        return self._done() or self.go_over is not None

    def _done(self):
        d = self.drill
        if d["kind"] == "round":
            return self.at >= len(d["targets"]) or len(self.log) >= d["darts"]
        if d["kind"] == "tour":
            return self.visit_no >= len(d["targets"])
        if d["kind"] == "finish":
            return self.goes >= d["goes"]
        return len(self.log) >= d["darts"]

    def _end_turn(self):
        visit = [d for d in self.log if d["visit"] == self.visit_no]
        if self.drill["kind"] == "finish":
            how, after = self.go_over, self.left
            self.goes += 1
            self.won += how == "won"
            self.go_over = None
            self.left = self.player.score = self.drill["score"]
            again = "" if self.goes >= self.drill["goes"] else f" {self.drill['score']} again."
            self._say({"won": "That’s it, taken out!", "bust": "Bust. Shake it off."}
                      .get(how, f"{after} left that time.") + again)
        super()._end_turn()
        if self._done():
            self.winner = self.player
            self._say(self.verdict())
        elif self.drill["kind"] in ("bed", "spot", "tour"):
            self._say(self._about(visit))

    # ── the coach's words ──

    def _say(self, text):
        self.said = [len(self.log), text]

    def _about(self, visit):
        kind = self.drill["kind"]
        n, hit = len(visit), sum(d["ok"] for d in visit)
        points = sum(d["points"] for d in visit)
        if kind == "tour":
            now = long_label(self.target()[0])
            return f"{hit} out of {n}. Now {now}." if hit else f"None that time. Now {now}."
        drift = self._drift()
        if drift and not self.warned:
            self.warned = True
            return f"They’re drifting {drift}. " + (
                "Keep your eyes on the ring." if kind == "spot" else "Same aim, and follow through towards it.")
        if kind == "spot":
            if n and points * 3 / n >= self.drill["usual"]:
                return f"{points}. That beats your usual. Same spot again."
            return f"{points}. Trust the new spot, don’t steer it."
        if hit >= 2:
            return f"{hit} out of {n}. Lovely, change nothing."
        if hit:
            return "One in. Same throw again."
        if self._spread(visit) < 16:
            return "Tight group, right around it. Same again."
        return ("No rush. Same throw every time.", "Shake your arm out, then go again.",
                "Pick your spot before you lift the dart.")[len(self.log) // 3 % 3]

    def _spread(self, darts):
        """Average distance from the target, in mm."""
        off = [math.hypot(*d["off"]) for d in darts if d["off"]]
        return sum(off) / len(off) if off else math.inf

    def _drift(self):
        """Which way this drill's darts lean, once it is more than chance."""
        off = [d["off"] for d in self.log if d["off"]]
        n = len(off)
        if n < ENOUGH_TO_JUDGE:
            return ""
        lean = []
        for axis in (0, 1):
            values = [o[axis] for o in off]
            mean = sum(values) / n
            error = math.sqrt(sum((v - mean) ** 2 for v in values) / (n - 1) / n)
            lean.append(mean if abs(mean) > max(6, 2 * error) else 0)
        return direction(*lean)

    def result(self):
        """How it went: {n, hit} or {n, points}, and whether it `beat` the usual
        (None when there is nothing to compare with)."""
        d, n = self.drill, len(self.log)
        usual = d.get("usual")
        if d["kind"] == "spot":
            points = round(3 * sum(x["points"] for x in self.log) / n, 1) if n else 0
            return {"n": n, "points": points, "beat": points > usual}
        if d["kind"] == "finish":
            return {"n": self.goes, "hit": self.won,
                    "beat": None if usual is None else self.won > usual * self.goes}
        hit = self.at if d["kind"] == "round" else sum(x["ok"] for x in self.log)
        return {"n": n, "hit": hit, "beat": None if usual is None or not n else hit / n > usual}

    def verdict(self):
        d, r = self.drill, self.result()
        if d["kind"] == "round":
            return (f"Warm in {r['n']} darts. On to the real work." if self.at >= len(d["targets"])
                    else f"{r['hit']} of {len(d['targets'])}. Arm’s moving, that’s what counts.")
        if d["kind"] == "spot":
            line = f"{r['points']:.0f} a visit. You usually get {d['usual']:.0f}. "
            return line + ("Take that spot into your next match." if r["beat"]
                           else f"{r['n']} darts is not many, so we’ll try it again next time.")
        if d["kind"] == "finish":
            return f"{r['hit']} of {r['n']}. " + (
                f"You’ll fancy {d['score']} next time you leave it." if r["hit"]
                else f"{d['score']} goes on the list for next time.")
        line = f"{r['hit']} of {r['n']}. "
        if r["beat"] is None:
            return line + "Now I know where you are."
        if not d["usual"]:
            return line + ("You’re off the mark. We’ll build on that." if r["hit"] else "Not yet. We’ll come back to it.")
        usual = f"your usual {100 * d['usual']:.0f}%"
        return line + (f"That beats {usual}. Well thrown." if r["beat"] else f"That’s not past {usual} yet. We’ll come back to it.")

    # ── what screens show ──

    def _pips(self):
        d = self.drill
        if d["kind"] == "round":
            return ["hit"] * self.at + [""] * (len(d["targets"]) - self.at)
        if d["kind"] == "finish":
            # Won goes first: their order isn't worth remembering.
            return (["hit"] * self.won + ["miss"] * (self.goes - self.won) + [""] * (d["goes"] - self.goes))
        total = d.get("darts") or 3 * len(d["targets"])
        done = ["hit" if x["ok"] else "miss" for x in self.log]
        return done + [""] * (total - len(done) if not self.over else 0)

    def _facts(self):
        """[label, value, note] for the two figures beside the board."""
        d, r = self.drill, self.result()
        away = self._spread(self.log)
        distance = ["From the target", "–" if away == math.inf else f"{away:.0f} mm", "on average"]
        if d["kind"] == "round":
            return [["Numbers hit", f"{self.at} of {len(d['targets'])}", ""], ["Darts", str(r["n"]), f"{d['darts']} at most"]]
        if d["kind"] == "finish":
            return [["Taken out", f"{self.won} of {self.goes}", ""], ["Left", "–" if self.over else str(self.left), ""]]
        if d["kind"] == "spot":
            return [["Points a visit", f"{r['points']:.0f}" if r["n"] else "–", f"usually {d['usual']:.0f}"], distance]
        usual = d.get("usual")
        return [["Hit", f"{r['hit']} of {r['n']}", "" if usual is None else f"usually {100 * usual:.0f}%"], distance]

    def practice_record(self):
        """What throws.py keeps beside the darts, for the coach to learn from."""
        keep = {k: v for k, v in self.drill.items() if k not in ("intro", "why")}
        return {**keep, "session": self.session, "step": self.step, "result": self.result()}

    def mode_label(self):
        return self.drill["title"]

    def to_dict(self):
        target = self.target()
        return {**super().to_dict(), "practice": {
            "kind": self.drill["kind"], "title": self.drill["title"], "step": self.step, "titles": self.titles,
            "target": target and {"label": target[0], "spot": target[1]},
            "say": {"n": self.said[0], "text": self.said[1]},
            "pips": self._pips(), "facts": self._facts()}}
