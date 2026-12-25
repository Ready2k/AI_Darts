"""
Alternative darts game engines (Cricket, Around the Clock, Shanghai, Count Up).

These share the same external interface as `game.X01Game` so the detection loop,
web API, history writer and cinematic UI can drive any of them unchanged:

    record_hit(hit, position, confidence) -> event dict
    correct_dart(seq, hit, position) / correct_last(hit, position)
    enter_review() / in_review() / add_review_dart() / confirm_review()
    undo()
    .over, .winner, .player, .darts_left, .checkout_hint(), .to_dict()

Scoring semantics live in each subclass's `_apply()` (and a couple of hooks);
all the turn / visit / undo / review / serialisation plumbing is shared in
`BaseGame`. Pure logic — no cameras, no I/O.
"""

import copy
import random

import checkout
from corrections import Corrections
from dartboard import Hit


class Player:
    def __init__(self, name, is_ai=False, ai_level=None):
        self.name = name
        self.is_ai = is_ai
        self.ai_level = ai_level
        self.score = 0            # headline number (points / progress, per mode)
        self.legs = 0
        self.sets = 0
        self.total_points = 0
        self.total_darts = 0
        self.state = {}           # mode-specific (cricket marks, ATC target, …)

    @property
    def three_dart_avg(self):
        if self.total_darts == 0:
            return 0.0
        return self.total_points / self.total_darts * 3

    def to_dict(self):
        return {
            "name": self.name,
            "score": self.score,
            "legs": self.legs,
            "sets": self.sets,
            "opened": True,
            "avg": round(self.three_dart_avg, 1),
            "darts": self.total_darts,
            "is_ai": self.is_ai,
            "ai_level": self.ai_level,
            "state": self.state,
        }


class BaseGame(Corrections):
    """Shared turn/visit/undo/review machinery for the non-X01 modes."""

    mode = "base"
    _undo_also = ()     # attributes a mode changes during play, for undo

    def __init__(self, player_names, legs_to_win=1, sets_to_win=1):
        if not player_names:
            raise ValueError("need at least one player")
        self.legs_to_win = legs_to_win
        self.sets_to_win = sets_to_win
        # history.save_match compatibility
        self.start_score = 0
        self.double_in = False
        self.double_out = False

        self.players = []
        for p in player_names:
            if isinstance(p, dict):
                self.players.append(Player(p["name"], is_ai=p.get("is_ai", False),
                                           ai_level=p.get("ai_level")))
            else:
                self.players.append(Player(p))

        self.current = 0
        self.leg_starter = 0
        self.leg_no = 1
        self.round_no = 1
        self.turn = []
        self.turn_pos = []
        self.turn_conf = []
        self.winner = None
        self.message = ""
        self.dart_seq = 0
        self.visit_no = 0         # goes up when a visit ends
        self.last_dart_label = None
        self.last_dart_pos = None
        self._last_visit_turn = []
        self._last_visit_pos = []
        self._last_visit_conf = []
        self.review = None
        self._undo_stack = []
        self.throws = []          # every dart of the match (see corrections.py)

        self._init_players()

    # ── subclass hooks ──────────────────────────────────────────────────────

    def _init_players(self):
        """Set up a leg: every player's score and mode state, and anything else
        the mode changes during one. Runs again at the start of each leg."""

    def _apply(self, player, hit):
        """Apply one dart to `player`. Return (points_scored, message).
        May set self.winner for an instant win."""
        raise NotImplementedError

    def _on_round_end(self):
        """Called after every player has thrown once (a full round)."""

    def mode_label(self):
        return self.mode

    def _player_summary(self):
        """Short status line for the active player (shown after a visit)."""
        return ""

    # ── helpers ─────────────────────────────────────────────────────────────

    @property
    def player(self):
        return self.players[self.current]

    @property
    def over(self):
        return self.winner is not None

    @property
    def darts_left(self):
        return 3 - len(self.turn)

    def checkout_hint(self):
        return None

    # ── recording darts ─────────────────────────────────────────────────────

    def record_score(self, points, ring="SINGLE", segment=0, multiplier=1,
                     label=None, position=None, confidence=None):
        hit = Hit(points, label or str(points), ring, segment, multiplier)
        return self.record_hit(hit, position, confidence=confidence)

    def record_hit(self, hit, position=None, confidence=None):
        if self.over:
            return self._event(hit, turn_over=False, message="Game over")

        self._push_undo(hit, position, confidence)
        leg = self.leg_no
        p = self.player
        points, msg = self._apply(p, hit)
        p.total_points += points

        self.dart_seq += 1
        self.last_dart_label = hit.label
        self.last_dart_pos = list(position) if position else None
        self.turn.append(hit)
        self.turn_pos.append(position)
        self.turn_conf.append(confidence)
        self.message = msg

        match_won = self.over         # this leg is won; _finish_leg() decides the match
        turn_over = match_won or len(self.turn) >= 3 or self._visit_should_end(p)
        if turn_over and not match_won:
            self._end_turn()
        elif match_won:
            p.total_darts += len(self.turn)
            self._finish_leg()

        return self._event(hit, turn_over=turn_over, message=self.message,
                           leg_won=self.leg_no != leg or self.over)

    def _end_turn(self):
        p = self.player
        p.total_darts += len(self.turn)
        self._advance_player()
        if self.over:
            self._finish_leg()

    def _finish_leg(self):
        """The modes play one leg and set `winner` when it is won. Count that leg,
        and start another one if it doesn't win the match."""
        p = self.winner
        p.legs += 1
        set_won = p.legs >= self.legs_to_win
        if set_won:
            p.sets += 1
            for q in self.players:
                q.legs = 0
            if p.sets >= self.sets_to_win:
                return
        self.winner = None
        if self.turn:                 # won mid-visit, so the visit is still open
            self._close_visit()
        self.leg_no += 1
        self.leg_starter = (self.leg_starter + 1) % len(self.players)
        self.current = self.leg_starter
        self.round_no = 1
        self._init_players()
        self.message = f"{p.name} wins the {'set' if set_won else 'leg'}"

    def _close_visit(self):
        self.visit_no += 1
        self._last_visit_turn = list(self.turn)
        self._last_visit_pos = list(self.turn_pos)
        self._last_visit_conf = list(self.turn_conf)
        self.turn = []
        self.turn_pos = []
        self.turn_conf = []

    def _advance_player(self):
        self._close_visit()
        self.current = (self.current + 1) % len(self.players)
        self._begin_visit()
        if self.current == self.leg_starter:
            self.round_no += 1
            self._on_round_end()

    def _begin_visit(self):
        """Per-visit reset hook (e.g. Shanghai's instant-win multiplier set)."""

    def _visit_should_end(self, player):
        """Subclass hook: end the visit early (before 3 darts), e.g. when the
        thrower is out of the game."""
        return False

    # ── visit review (missing-dart prompt) ──────────────────────────────────

    def enter_review(self, reason="incomplete"):
        if self.over or self.review is not None:
            return self.review
        n = len(self.turn)
        if n <= 0 or n >= 3:
            return None
        self.review = {
            "reason": reason,
            "player": self.player.name,
            "thrown": n,
            "missing": 3 - n,
            "darts": [h.label for h in self.turn],
            "remaining": self.player.score,
        }
        self.message = (f"{self.player.name}: only {n} dart"
                        f"{'s' if n != 1 else ''} detected — add the missing "
                        f"dart or confirm")
        return self.review

    def in_review(self):
        return self.review is not None

    def add_review_dart(self, hit, position=None, confidence="confirmed"):
        if self.review is None:
            return None
        ev = self.record_hit(hit, position, confidence=confidence)
        self.mark_by_hand("clicked")
        if ev["turn_over"] or len(self.turn) >= 3:
            self.review = None
        else:
            self.review.update(
                thrown=len(self.turn), missing=3 - len(self.turn),
                darts=[h.label for h in self.turn], remaining=self.player.score)
        return ev

    def confirm_review(self):
        if self.review is None:
            return None
        self.review = None
        if self.turn:
            self._push_undo()
            self._end_turn()
        self.message = "Visit confirmed"
        return self._event(Hit(0, self.last_dart_label or "-", "MISS", 0, 1),
                           turn_over=True, message=self.message)

    # ── undo ─────────────────────────────────────────────────────────────────

    def _snapshot(self):
        return {
            "players": [{**p.__dict__} for p in self.players],
            "current": self.current,
            "leg_starter": self.leg_starter,
            "leg_no": self.leg_no,
            "round_no": self.round_no,
            "turn": list(self.turn),
            "turn_pos": list(self.turn_pos),
            "turn_conf": list(self.turn_conf),
            "winner": self.winner.name if self.winner else None,
            "message": self.message,
            "dart_seq": self.dart_seq,
            "visit_no": self.visit_no,
            "extra": {k: getattr(self, k) for k in self._undo_also},
            "last_dart_label": self.last_dart_label,
            "last_dart_pos": self.last_dart_pos,
            "_last_visit_turn": list(self._last_visit_turn),
            "_last_visit_pos": list(self._last_visit_pos),
            "_last_visit_conf": list(self._last_visit_conf),
            "review": copy.deepcopy(self.review),
        }

    def undo(self):
        if not self._undo_stack:
            return False
        snap = self._undo_stack.pop()
        for player, data in zip(self.players, snap["players"]):
            player.__dict__.update(copy.deepcopy(data))
        self.current = snap["current"]
        self.leg_starter = snap["leg_starter"]
        self.leg_no = snap["leg_no"]
        self.round_no = snap["round_no"]
        self.turn = list(snap["turn"])
        self.turn_pos = list(snap["turn_pos"])
        self.turn_conf = list(snap["turn_conf"])
        self.winner = next((p for p in self.players if p.name == snap["winner"]), None)
        self.message = snap["message"]
        self.dart_seq = snap["dart_seq"]
        self.visit_no = snap["visit_no"]
        self.__dict__.update(copy.deepcopy(snap["extra"]))
        self.last_dart_label = snap["last_dart_label"]
        self.last_dart_pos = snap["last_dart_pos"]
        self._last_visit_turn = list(snap["_last_visit_turn"])
        self._last_visit_pos = list(snap["_last_visit_pos"])
        self._last_visit_conf = list(snap["_last_visit_conf"])
        self.review = copy.deepcopy(snap["review"])
        return True

    # ── serialisation ────────────────────────────────────────────────────────

    def _event(self, hit, turn_over, message, leg_won=False):
        return {
            "dart": len(self.turn),
            "label": hit.label,
            "points": hit.points,
            "remaining": self.player.score if not turn_over else None,
            "bust": False,
            "leg_won": leg_won,
            "set_won": leg_won and not any(p.legs for p in self.players),
            "match_won": self.over,
            "turn_over": turn_over,
            "message": message,
        }

    def to_dict(self):
        disp_turn = self.turn if self.turn else self._last_visit_turn
        disp_pos = self.turn_pos if self.turn else self._last_visit_pos
        disp_conf = self.turn_conf if self.turn else self._last_visit_conf
        t_conf = list(self.turn_conf) + [None] * (len(self.turn) - len(self.turn_conf))
        d_conf = list(disp_conf) + [None] * (len(disp_turn) - len(disp_conf))
        return {
            "mode": self.mode,
            "mode_label": self.mode_label(),
            "start_score": 0,
            "double_in": False,
            "double_out": False,
            "legs_to_win": self.legs_to_win,
            "sets_to_win": self.sets_to_win,
            "current": self.current,
            "round": self.round_no,
            "visits": self.recent_visits(),
            "last_thrower": self.last_thrower(),
            "darts_left": self.darts_left,
            "dart_seq": self.dart_seq,
            "turn": [
                {"label": h.label, "points": h.points,
                 "pos": list(pos) if pos else None, "confidence": conf}
                for h, pos, conf in zip(self.turn, self.turn_pos, t_conf)
            ],
            "display_turn": [
                {"label": h.label, "points": h.points,
                 "pos": list(pos) if pos else None, "confidence": conf}
                for h, pos, conf in zip(disp_turn, disp_pos, d_conf)
            ],
            "turn_points": sum(h.points for h in self.turn),
            "checkout": None,
            "message": self.message,
            "over": self.over,
            "winner": self.winner.name if self.winner else None,
            "players": [p.to_dict() for p in self.players],
            "review": self.review,
        }


# ── Around the Clock ─────────────────────────────────────────────────────────

class AroundTheClockGame(BaseGame):
    """Hit 1→20 then bull, in sequence. First to clear the bull wins.
    Any single/double/treble of the current target counts."""

    mode = "Around the Clock"
    SEQUENCE = list(range(1, 21)) + [25]

    def _init_players(self):
        for p in self.players:
            p.state = {"idx": 0, "target": self._label(0)}
            p.score = 0

    def _label(self, idx):
        if idx >= len(self.SEQUENCE):
            return "Done"
        n = self.SEQUENCE[idx]
        return "Bull" if n == 25 else str(n)

    def _hits_target(self, hit, target):
        if target == 25:
            return hit.ring in ("INNER_BULL", "OUTER_BULL")
        return hit.segment == target and hit.ring in ("SINGLE", "DOUBLE", "TRIPLE")

    def _apply(self, p, hit):
        idx = p.state["idx"]
        if idx >= len(self.SEQUENCE):
            return 0, "Already finished"
        target = self.SEQUENCE[idx]
        if self._hits_target(hit, target):
            idx += 1
            p.state["idx"] = idx
            p.state["target"] = self._label(idx)
            p.score = idx
            if idx >= len(self.SEQUENCE):
                self.winner = p
                return 0, f"{p.name} clears the board — game shot!"
            return 0, f"{p.name} hits {self._label(idx - 1)} → now on {self._label(idx)}"
        return 0, f"{hit.label} — still on {self._label(idx)}"

    def mode_label(self):
        return "Around the Clock · 1→20→Bull"


# ── Count Up (High Score) ────────────────────────────────────────────────────

class CountUpGame(BaseGame):
    """Most points over a fixed number of rounds. Every hit scores its value."""

    mode = "Count Up"

    def __init__(self, player_names, rounds=8, legs_to_win=1, sets_to_win=1):
        self.rounds = rounds
        super().__init__(player_names, legs_to_win, sets_to_win)

    def _init_players(self):
        for p in self.players:
            p.score = 0
            p.state = {}

    def _apply(self, p, hit):
        p.score += hit.points
        return hit.points, f"{hit.label} ({hit.points}) — total {p.score}"

    def _on_round_end(self):
        if self.round_no > self.rounds:
            self.winner = max(self.players, key=lambda q: q.score)
            self.message = f"{self.winner.name} wins with {self.winner.score}!"

    def mode_label(self):
        return f"Count Up · {self.rounds} rounds"

    def to_dict(self):
        d = super().to_dict()
        d["rounds"] = self.rounds
        return d


# ── Shanghai ─────────────────────────────────────────────────────────────────

class ShanghaiGame(BaseGame):
    """Round r → only number r counts (single=r, double=2r, treble=3r). Highest
    total after the final round wins. Hitting single+double+treble of the target
    in one visit is an instant 'Shanghai' win."""

    mode = "Shanghai"
    _undo_also = ("_turn_mults",)

    def __init__(self, player_names, rounds=7, legs_to_win=1, sets_to_win=1):
        self.rounds = max(1, min(20, rounds))
        super().__init__(player_names, legs_to_win, sets_to_win)

    def _init_players(self):
        for p in self.players:
            p.score = 0
            p.state = {"target": 1}
        self._turn_mults = set()

    @property
    def target(self):
        return min(self.round_no, self.rounds)

    def _begin_visit(self):
        self._turn_mults = set()
        for p in self.players:
            p.state["target"] = self.target

    def _apply(self, p, hit):
        target = self.target
        p.state["target"] = target
        if hit.segment == target and hit.ring in ("SINGLE", "DOUBLE", "TRIPLE"):
            mult = {"SINGLE": 1, "DOUBLE": 2, "TRIPLE": 3}[hit.ring]
            pts = target * mult
            p.score += pts
            self._turn_mults.add(mult)
            if {1, 2, 3} <= self._turn_mults:
                self.winner = p
                return pts, f"SHANGHAI! {p.name} wins outright on {target}"
            return pts, f"{hit.label} ({pts}) — total {p.score}"
        return 0, f"{hit.label} — needs {target}"

    def _on_round_end(self):
        if self.round_no > self.rounds:
            self.winner = max(self.players, key=lambda q: q.score)
            self.message = f"{self.winner.name} wins with {self.winner.score}!"

    def mode_label(self):
        return f"Shanghai · target {self.target}/{self.rounds}"

    def to_dict(self):
        d = super().to_dict()
        d["rounds"] = self.rounds
        d["target"] = self.target
        return d


# ── Cricket ──────────────────────────────────────────────────────────────────

class CricketGame(BaseGame):
    """Standard cricket. Close 20-15 + bull (3 marks each); marks beyond a close
    score points while at least one opponent has that number open. Win by closing
    everything with a points lead (or tie)."""

    mode = "Cricket"
    TARGETS = [20, 19, 18, 17, 16, 15, 25]

    def _init_players(self):
        for p in self.players:
            p.score = 0
            p.state = {"marks": {str(t): 0 for t in self.TARGETS}}

    def _target_of(self, hit):
        if hit.ring in ("INNER_BULL", "OUTER_BULL"):
            return 25
        if hit.segment in self.TARGETS and hit.ring in ("SINGLE", "DOUBLE", "TRIPLE"):
            return hit.segment
        return None

    def _marks_of(self, hit):
        if hit.ring == "INNER_BULL":
            return 2
        if hit.ring == "OUTER_BULL":
            return 1
        return {"SINGLE": 1, "DOUBLE": 2, "TRIPLE": 3}.get(hit.ring, 0)

    def _all_closed(self, p):
        return all(p.state["marks"][str(t)] >= 3 for t in self.TARGETS)

    def _check_win(self, p):
        if self._all_closed(p) and p.score >= max(q.score for q in self.players):
            self.winner = p
            self.message = f"{p.name} closes out and wins!"
            return True
        return False

    def _apply(self, p, hit):
        target = self._target_of(hit)
        if target is None:
            return 0, f"{hit.label} — no mark"
        key = str(target)
        marks = self._marks_of(hit)
        gained = 0
        label = "Bull" if target == 25 else str(target)
        was_closed = p.state["marks"][key] >= 3
        for _ in range(marks):
            if p.state["marks"][key] < 3:
                p.state["marks"][key] += 1
            else:
                # scoring: only if an opponent still has this number open
                if any(q.state["marks"][key] < 3 for q in self.players if q is not p):
                    p.score += target
                    gained += target
        if self._check_win(p):
            return gained, self.message
        now = p.state["marks"][key]
        to_close = 3 - now
        # Build a message that explains the closing model rather than a raw score.
        if gained:
            msg = f"{p.name} scores {gained} on {label}"
        elif now >= 3 and not was_closed:
            msg = f"{p.name} closes {label}!"
        elif to_close > 0:
            msg = f"{p.name} {label} — {to_close} more to close"
        else:
            # Already closed, no points (everyone has it closed → dead number)
            msg = f"{p.name} {label} closed (no points — all closed)"
        return gained, msg

    def mode_label(self):
        return "Cricket · 20-15 + Bull"


# ── Killer ───────────────────────────────────────────────────────────────────

class KillerGame(BaseGame):
    """Last player standing.

    • Each player is assigned a unique number and starts with `lives` lives.
    • Arm yourself to become a 'killer'. Two arming rules (`arm_mode`):
        - "double"  (Hard)     — hit the DOUBLE of your OWN number.
        - "marks"   (Standard) — land 3 marks on your number in total (single 1,
          double 2, treble 3; they don't need to be consecutive).
    • As a killer, hitting an opponent's number removes lives equal to the
      multiplier (single 1, double 2, treble 3).
    • Once armed, hitting your OWN number heals you by the multiplier, up to the
      lives you started with.
    • Drop to 0 lives and you're eliminated. Last player alive wins.
    """

    mode = "Killer"
    NUMBER_POOL = [20, 19, 18, 17, 16, 15, 14, 13, 12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1]

    def __init__(self, player_names, lives=3, arm_mode="marks",
                 legs_to_win=1, sets_to_win=1):
        self.lives0 = max(1, min(9, lives or 3))
        self.arm_mode = arm_mode if arm_mode in ("double", "marks") else "marks"
        super().__init__(player_names, legs_to_win, sets_to_win)

    def _init_players(self):
        for i, p in enumerate(self.players):
            # Numbers drawn on the wheel last the whole match.
            num = p.state.get("number") or self.NUMBER_POOL[i % len(self.NUMBER_POOL)]
            p.state = {"number": num, "spun": p.state.get("spun", False),
                       "lives": self.lives0, "killer": False, "out": False, "arm": 0}
            p.score = self.lives0

    def _seg_mult(self, hit):
        """(segment, multiplier) for a numbered hit, or (None, 0). Bull is ignored
        in Killer (numbers are 1-20)."""
        if hit.ring in ("SINGLE", "DOUBLE", "TRIPLE"):
            return hit.segment, {"SINGLE": 1, "DOUBLE": 2, "TRIPLE": 3}[hit.ring]
        return None, 0

    def _owner_of(self, seg):
        for q in self.players:
            if q.state["number"] == seg and not q.state["out"]:
                return q
        return None

    def _alive(self):
        return [q for q in self.players if not q.state["out"]]

    def _check_win(self):
        alive = self._alive()
        if len(self.players) > 1 and len(alive) == 1:
            self.winner = alive[0]
            self.message = f"{self.winner.name} is the last one standing — winner!"
            return True
        return False

    def _eliminate(self, q):
        q.state["out"] = True
        q.state["lives"] = 0
        q.score = 0

    def _apply(self, p, hit):
        seg, mult = self._seg_mult(hit)
        own = p.state["number"]
        label = str(own)

        if seg is None:
            return 0, f"{hit.label} — off target"

        # Phase 1 — arm yourself.
        if not p.state["killer"]:
            if self.arm_mode == "double":
                if seg == own and hit.ring == "DOUBLE":
                    p.state["killer"] = True
                    return 0, f"{p.name} is ARMED on double {own} — killer!"
                if seg == own:
                    return 0, f"{p.name} {own} — need DOUBLE {own} to arm"
                return 0, f"{hit.label} — {p.name} must arm on double {own}"
            # marks: accumulate 3 marks on your own number to arm.
            if seg == own:
                p.state["arm"] = min(3, p.state["arm"] + mult)
                if p.state["arm"] >= 3:
                    p.state["killer"] = True
                    return 0, f"{p.name} is ARMED on {own} — killer!"
                need = 3 - p.state["arm"]
                return 0, f"{p.name} {own} — {need} more to arm"
            return 0, f"{hit.label} — {p.name} must arm on {own}"

        # Phase 2 — armed killer.
        if seg == own:
            healed = min(mult, self.lives0 - p.state["lives"])
            if not healed:
                return 0, f"{p.name} hit their own {own} — already on full lives"
            p.state["lives"] += healed
            p.score = p.state["lives"]
            return 0, f"{p.name} heals {healed} (now {p.state['lives']})"

        victim = self._owner_of(seg)
        if victim is None:
            return 0, f"{hit.label} — no one on {seg}"
        victim.state["lives"] = max(0, victim.state["lives"] - mult)
        victim.score = victim.state["lives"]
        if victim.state["lives"] == 0:
            self._eliminate(victim)
            if self._check_win():
                return 0, self.message
            return 0, f"{p.name} KNOCKS OUT {victim.name} ({victim.state['number']})!"
        return 0, f"{p.name} takes {mult} off {victim.name} (now {victim.state['lives']})"

    def spin_number(self, name):
        """Draw this player's number on the wheel, once each and only before the
        first dart. Returns whether it did. Nobody ever shares a number: if it was
        dealt to someone who hasn't spun yet, they swap."""
        p = next((q for q in self.players if q.name == name), None)
        if p is None or p.state["spun"] or self.dart_seq:
            return False
        drawn = {q.state["number"] for q in self.players if q.state["spun"]}
        number = random.choice([n for n in self.NUMBER_POOL if n not in drawn])
        for q in self.players:
            if q.state["number"] == number:
                q.state["number"] = p.state["number"]
        p.state.update(number=number, spun=True)
        return True

    def spin_again(self):
        """Let everyone draw a new number, if nobody has thrown yet."""
        if self.dart_seq:
            return False
        for p in self.players:
            p.state["spun"] = False
        return True

    def all_spun(self):
        return all(p.state["spun"] for p in self.players)

    def assign_numbers(self, numbers):
        """Set players' numbers, to play a saved match again. `numbers` is a
        list aligned to players, or a {name: number} dict. Only valid before play
        (resets arm/killer just in case). Returns True on success."""
        if isinstance(numbers, dict):
            pairs = [(p, numbers.get(p.name)) for p in self.players]
        else:
            pairs = list(zip(self.players, numbers or []))
        for p, n in pairs:
            if n is not None:
                p.state["number"] = int(n)
            p.state["arm"] = 0
            p.state["killer"] = False
        return True

    def _advance_player(self):
        self._close_visit()
        n = len(self.players)
        nxt = self.current
        for _ in range(n):
            nxt = (nxt + 1) % n
            if not self.players[nxt].state["out"]:
                break
        self.current = nxt

    def mode_label(self):
        arm = "double to arm" if self.arm_mode == "double" else "3 marks to arm"
        return f"Killer · {self.lives0} lives · {arm}"

    def to_dict(self):
        d = super().to_dict()
        d["lives"] = self.lives0
        d["arm_mode"] = self.arm_mode
        return d


# ── Halve It ─────────────────────────────────────────────────────────────────

class HalveItGame(BaseGame):
    """Classic pub game. Each round has a set target; darts that hit it score
    their face value. Miss the target with all three darts and your total is
    HALVED (rounded up). Highest score after the final round wins."""

    mode = "Halve It"
    # (key, short display label) — key drives the hit test.
    TASKS = [
        ("20", "20"),
        ("16", "16"),
        ("double", "DBL"),
        ("17", "17"),
        ("18", "18"),
        ("treble", "TRB"),
        ("19", "19"),
        ("bull", "BULL"),
    ]

    def _init_players(self):
        for p in self.players:
            p.score = 0
            p.state = {"task": self.TASKS[0][1]}

    @property
    def task(self):
        return self.TASKS[min(self.round_no, len(self.TASKS)) - 1]

    def _task_points(self, hit):
        """Points this dart scores against the current task (0 = miss)."""
        key = self.task[0]
        if key == "double":
            return hit.points if hit.ring in ("DOUBLE", "INNER_BULL") else 0
        if key == "treble":
            return hit.points if hit.ring == "TRIPLE" else 0
        if key == "bull":
            return hit.points if hit.ring in ("INNER_BULL", "OUTER_BULL") else 0
        n = int(key)
        if hit.segment == n and hit.ring in ("SINGLE", "DOUBLE", "TRIPLE"):
            return hit.points
        return 0

    def _apply(self, p, hit):
        pts = self._task_points(hit)
        if pts:
            p.score += pts
            return pts, f"{hit.label} ({pts}) — total {p.score}"
        return 0, f"{hit.label} — needs {self.task[1]}"

    def _end_turn(self):
        # The signature rule: no dart in the visit hit the task → score halves.
        p = self.player
        if not self.over and self.turn and \
                all(self._task_points(h) == 0 for h in self.turn):
            p.score = (p.score + 1) // 2
            self.message = f"{p.name} misses {self.task[1]} — HALVED to {p.score}!"
        super()._end_turn()

    def _begin_visit(self):
        for p in self.players:
            p.state["task"] = self.task[1]

    def _on_round_end(self):
        for p in self.players:
            p.state["task"] = self.task[1]
        if self.round_no > len(self.TASKS):
            self.winner = max(self.players, key=lambda q: q.score)
            self.message = f"{self.winner.name} survives the halvings with {self.winner.score}!"

    def mode_label(self):
        return f"Halve It · round {min(self.round_no, len(self.TASKS))}/{len(self.TASKS)}"

    def to_dict(self):
        d = super().to_dict()
        key, label = self.task
        d["rounds"] = len(self.TASKS)
        d["target"] = label
        d["target_seg"] = (25 if key == "bull"
                           else int(key) if key.isdigit() else None)
        d["tasks"] = [t[1] for t in self.TASKS]
        return d


# ── Gotcha ───────────────────────────────────────────────────────────────────

class GotchaGame(BaseGame):
    """Race UP to an exact target score. Overshoot and the visit is a bust
    (this visit's darts are wiped). Land exactly on an opponent's score and
    they're knocked back to zero — gotcha!"""

    mode = "Gotcha"
    _undo_also = ("_bust",)

    def __init__(self, player_names, target=301, legs_to_win=1, sets_to_win=1):
        self.target_score = max(50, int(target or 301))
        super().__init__(player_names, legs_to_win, sets_to_win)

    def _init_players(self):
        self._bust = False
        for p in self.players:
            p.score = 0
            p.state = {}

    def _begin_visit(self):
        self._bust = False

    def _visit_should_end(self, p):
        return self._bust

    def _apply(self, p, hit):
        self._bust = False
        new = p.score + hit.points
        if new > self.target_score:
            # Bust: wipe the visit. Only this player's own additions need
            # reverting (catches only ever zero OPPONENTS), and the busting
            # dart hasn't been applied — so subtract the darts already thrown.
            p.score -= sum(h.points for h in self.turn)
            self._bust = True
            return 0, f"{hit.label} — BUST! Back to {p.score}"
        p.score = new
        if new == self.target_score:
            self.winner = p
            return hit.points, f"GOTCHA! {p.name} hits {new} exactly — game shot!"
        victims = [q for q in self.players if q is not p and q.score == new and new > 0]
        for q in victims:
            q.score = 0
        if victims:
            names = ", ".join(q.name for q in victims)
            return hit.points, f"GOTCHA! {p.name} catches {names} — back to zero!"
        return hit.points, f"{hit.label} ({hit.points}) — {p.name} on {new}"

    def mode_label(self):
        return f"Gotcha · race to {self.target_score}"

    def checkout_hint(self):
        """Finishing path to land EXACTLY on the target (straight out — any
        ring counts). Drives the CHECKOUT chip + crowd hush in the UI."""
        if self.over:
            return None
        need = self.target_score - self.player.score
        if 0 < need <= 170:
            return checkout.suggest(need, self.darts_left, double_out=False)
        return None

    def to_dict(self):
        d = super().to_dict()
        d["target_score"] = self.target_score
        d["checkout"] = self.checkout_hint()
        return d


# ── Baseball ─────────────────────────────────────────────────────────────────

class BaseballGame(BaseGame):
    """9 innings; in inning N only segment N scores — single 1 run, double 2,
    treble 3. Most runs wins; a tie forces extra innings."""

    mode = "Baseball"
    _undo_also = ("rounds",)

    def __init__(self, player_names, rounds=9, legs_to_win=1, sets_to_win=1):
        self.innings = max(1, min(20, rounds or 9))
        super().__init__(player_names, legs_to_win, sets_to_win)

    def _init_players(self):
        self.rounds = self.innings    # a tie adds extra innings, for that leg only
        for p in self.players:
            p.score = 0
            p.state = {"innings": []}

    @property
    def inning(self):
        return min(self.round_no, 20)

    def _apply(self, p, hit):
        inn = self.inning
        innings = p.state["innings"]
        while len(innings) < min(self.round_no, 20):
            innings.append(0)
        if hit.segment == inn and hit.ring in ("SINGLE", "DOUBLE", "TRIPLE"):
            runs = {"SINGLE": 1, "DOUBLE": 2, "TRIPLE": 3}[hit.ring]
            p.score += runs
            innings[-1] += runs
            plural = "s" if runs != 1 else ""
            return runs, f"{hit.label} — {runs} run{plural}! {p.name} on {p.score}"
        return 0, f"{hit.label} — inning {inn}, no runs"

    def _on_round_end(self):
        if self.round_no <= self.rounds:
            return
        best = max(p.score for p in self.players)
        leaders = [p for p in self.players if p.score == best]
        if len(leaders) > 1 and self.rounds < 20:
            self.rounds += 1
            self.message = f"Tied at {best} — EXTRA INNINGS!"
            return
        self.winner = leaders[0]
        self.message = f"{self.winner.name} wins the ball game — {best} runs!"

    def mode_label(self):
        return f"Baseball · inning {self.inning}/{self.rounds}"

    def to_dict(self):
        d = super().to_dict()
        d["rounds"] = self.rounds
        d["target"] = self.inning
        return d


# ── Bob's 27 ─────────────────────────────────────────────────────────────────

class Bobs27Game(BaseGame):
    """The doubles gauntlet. Start on 27; round r targets D(r) (D1→D20, then
    DBull). Every hit of the round's double ADDS its value; miss with all three
    darts and it's SUBTRACTED. Drop below 1 and you're bust out. Highest
    surviving score after the bull wins."""

    mode = "Bob's 27"
    _undo_also = ("_bust_order",)
    SEQUENCE = list(range(1, 21)) + [25]

    def _init_players(self):
        for p in self.players:
            p.score = 27
            p.state = {"out": False, "target": "D1"}
        self._bust_order = []        # player indices

    @property
    def target_num(self):
        return self.SEQUENCE[min(self.round_no, len(self.SEQUENCE)) - 1]

    def _target_label(self):
        n = self.target_num
        return "DBull" if n == 25 else f"D{n}"

    def _target_value(self):
        n = self.target_num
        return 50 if n == 25 else 2 * n

    def _is_hit(self, hit):
        n = self.target_num
        if n == 25:
            return hit.ring == "INNER_BULL"
        return hit.ring == "DOUBLE" and hit.segment == n

    def _apply(self, p, hit):
        if p.state["out"]:
            return 0, f"{p.name} is out"
        if self._is_hit(hit):
            v = self._target_value()
            p.score += v
            return v, f"{self._target_label()}! +{v} — {p.name} on {p.score}"
        return 0, f"{hit.label} — needs {self._target_label()}"

    def _end_turn(self):
        p = self.player
        if not self.over and not p.state["out"] and self.turn and \
                not any(self._is_hit(h) for h in self.turn):
            v = self._target_value()
            p.score -= v
            if p.score < 1:
                p.score = 0
                p.state["out"] = True
                self._bust_order.append(self.current)
                self.message = f"{p.name} BUSTS OUT of Bob's 27!"
                if all(q.state["out"] for q in self.players):
                    self.winner = self.players[self._bust_order[-1]]
                    self.message = f"Everyone busts — {self.winner.name} lasted longest!"
            else:
                self.message = (f"{p.name} misses {self._target_label()} — "
                                f"minus {v}, down to {p.score}")
        super()._end_turn()

    def _begin_visit(self):
        for p in self.players:
            if not p.state["out"]:
                p.state["target"] = self._target_label()

    def _advance_player(self):
        self._close_visit()
        # Skip busted players, and keep round tracking correct even when the
        # leg starter is out (the base wrap check would never fire then).
        n = len(self.players)
        nxt = self.current
        for _ in range(n):
            nxt = (nxt + 1) % n
            if nxt == self.leg_starter:
                self.round_no += 1
                self._on_round_end()
            if not self.players[nxt].state["out"]:
                break
        self.current = nxt
        self._begin_visit()

    def _on_round_end(self):
        if self.over:
            return
        if self.round_no > len(self.SEQUENCE):
            alive = [q for q in self.players if not q.state["out"]]
            self.winner = (max(alive, key=lambda q: q.score) if alive
                           else self.players[self._bust_order[-1]])
            self.message = f"{self.winner.name} survives Bob's 27 with {self.winner.score}!"

    def mode_label(self):
        return (f"Bob's 27 · {self._target_label()} "
                f"({min(self.round_no, len(self.SEQUENCE))}/{len(self.SEQUENCE)})")

    def to_dict(self):
        d = super().to_dict()
        d["rounds"] = len(self.SEQUENCE)
        d["target"] = self._target_label()
        d["target_seg"] = self.target_num
        return d


# ── Scram ────────────────────────────────────────────────────────────────────

class ScramGame(BaseGame):
    """Two halves, two roles (2 players). The BLOCKER kills numbers — one hit
    on each of 20-15 + bull; the SCORER piles up points on anything still open.
    When the board is dead the half ends and the roles swap. Highest scoring
    half wins."""

    mode = "Scram"
    TARGETS = [20, 19, 18, 17, 16, 15, 25]

    def __init__(self, player_names, legs_to_win=1, sets_to_win=1):
        if len(player_names) != 2:
            raise ValueError("Scram is a 2-player game")
        super().__init__(player_names, legs_to_win, sets_to_win)

    def _init_players(self):
        self.half = 1
        self.killed = set()
        self._half_over = False
        for i, p in enumerate(self.players):
            p.score = 0
            p.state = {"role": "blocker" if i == self.blocker_idx else "scorer"}

    @property
    def blocker_idx(self):
        """Whoever starts the leg blocks first."""
        return self.leg_starter if self.half == 1 else 1 - self.leg_starter

    def _set_roles(self):
        b = self.blocker_idx
        self.players[b].state["role"] = "blocker"
        self.players[1 - b].state["role"] = "scorer"

    def _target_of(self, hit):
        if hit.ring in ("INNER_BULL", "OUTER_BULL"):
            return 25
        if hit.segment in self.TARGETS and hit.ring in ("SINGLE", "DOUBLE", "TRIPLE"):
            return hit.segment
        return None

    def _apply(self, p, hit):
        self._half_over = False
        t = self._target_of(hit)
        if t is None:
            return 0, f"{hit.label} — no target"
        if t in self.killed:
            return 0, f"{hit.label} — dead number"
        label = "Bull" if t == 25 else str(t)
        if self.players[self.blocker_idx] is p:
            self.killed.add(t)
            open_left = [x for x in self.TARGETS if x not in self.killed]
            if open_left:
                return 0, f"{p.name} kills {label} — {len(open_left)} to go"
            return self._finish_half(p, label)
        p.score += hit.points
        return hit.points, f"{hit.label} ({hit.points}) — {p.name} on {p.score}"

    def _finish_half(self, p, label):
        self._half_over = True
        if self.half == 1:
            scorer = self.players[1 - self.blocker_idx]
            self.half = 2
            self.killed = set()
            self._set_roles()
            return 0, (f"{p.name} kills {label} — board dead! ROLES SWAP — "
                       f"{scorer.name} banked {scorer.score}")
        self.winner = max(self.players, key=lambda q: q.score)
        return 0, f"Board dead! {self.winner.name} takes Scram with {self.winner.score}"

    def _visit_should_end(self, p):
        return self._half_over

    # killed/half are game-level, so they ride along with each undo snapshot.
    def _snapshot(self):
        snap = super()._snapshot()
        snap["scram"] = {"half": self.half, "killed": list(self.killed)}
        return snap

    def undo(self):
        if not self._undo_stack:
            return False
        extra = self._undo_stack[-1].get("scram")
        ok = super().undo()
        if ok and extra:
            self.half = extra["half"]
            self.killed = set(extra["killed"])
            self._set_roles()
        return ok

    def mode_label(self):
        return f"Scram · half {self.half}/2"

    def to_dict(self):
        d = super().to_dict()
        d["half"] = self.half
        d["killed"] = sorted(self.killed)
        return d


# ── factory ──────────────────────────────────────────────────────────────────

def create_game(mode, players, **opts):
    """Build a game by mode name. `opts` may include rounds, legs_to_win,
    sets_to_win. Returns a game instance or None if `mode` isn't a non-X01 mode
    handled here (the caller falls back to X01Game)."""
    legs = opts.get("legs_to_win", 1) or 1
    sets = opts.get("sets_to_win", 1) or 1
    m = (mode or "").strip().lower()
    if m in ("around the clock", "around-the-clock", "atc", "clock"):
        return AroundTheClockGame(players, legs_to_win=legs, sets_to_win=sets)
    if m in ("count up", "count-up", "countup", "high score", "highscore"):
        return CountUpGame(players, rounds=opts.get("rounds") or 8,
                           legs_to_win=legs, sets_to_win=sets)
    if m == "shanghai":
        return ShanghaiGame(players, rounds=opts.get("rounds") or 7,
                            legs_to_win=legs, sets_to_win=sets)
    if m == "cricket":
        return CricketGame(players, legs_to_win=legs, sets_to_win=sets)
    if m == "killer":
        return KillerGame(players, lives=opts.get("lives") or 3,
                          arm_mode=opts.get("killer_in") or "marks",
                          legs_to_win=legs, sets_to_win=sets)
    if m in ("halve it", "halve-it", "halveit", "halves"):
        return HalveItGame(players, legs_to_win=legs, sets_to_win=sets)
    if m == "gotcha":
        return GotchaGame(players,
                          target=opts.get("target") or opts.get("start_score") or 301,
                          legs_to_win=legs, sets_to_win=sets)
    if m == "baseball":
        return BaseballGame(players, rounds=opts.get("rounds") or 9,
                            legs_to_win=legs, sets_to_win=sets)
    if m in ("bob's 27", "bobs 27", "bobs27", "bobs-27"):
        return Bobs27Game(players, legs_to_win=legs, sets_to_win=sets)
    if m == "scram":
        return ScramGame(players, legs_to_win=legs, sets_to_win=sets)
    return None
