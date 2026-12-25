"""Undo history and dart corrections, shared by every game engine.

Each undo snapshot also holds the action that followed it: a dart, or the end
of a short visit. So any recent dart can be changed by going back to the
snapshot before it and playing everything after it again.

The engine provides `_snapshot()`, `undo()`, `record_hit()`, `_end_turn()`,
`enter_review()`, `dart_seq` (one more for every dart, so it names a dart),
`visit_no` (one more for every visit) and an empty `throws` list.
"""

import copy
import time

UNDO_LIMIT = 200
VISITS_SHOWN = 2      # how many visits by people can be corrected from the UI


class Corrections:

    def _push_undo(self, hit=None, position=None, confidence=None):
        """Remember the state before a dart, or before ending a short visit
        when there is no `hit`."""
        snap = copy.deepcopy(self._snapshot())
        snap["action"] = hit and (hit, position, confidence)
        self._undo_stack.append(snap)
        if hit:
            self._note_throw(hit, position)
        if len(self._undo_stack) > UNDO_LIMIT:
            self._undo_stack.pop(0)

    def _note_throw(self, hit, position):
        """List the dart about to be recorded in `throws`, which throws.py saves.
        Dart n is throws[n - 1]; darts that were undone are dropped here."""
        del self.throws[self.dart_seq:]
        self.throws.append({
            "p": self.current, "visit": self.visit_no, "score": self.player.score,
            "set": sum(p.sets for p in self.players) + 1,
            "leg": sum(p.legs for p in self.players) + 1,
            "hit": hit, "position": position, "at": time.time(), "by": None})

    def mark_by_hand(self, how):
        """Say that a person placed the newest dart: "corrected" or "clicked"."""
        if self.dart_seq:
            self.throws[self.dart_seq - 1]["by"] = how

    def recent_visits(self):
        """The last visits thrown by people, oldest first. Computer players'
        darts are never misread, so theirs are left out."""
        visits = {}
        for snap in reversed(self._undo_stack):
            if not snap["action"] or self.players[snap["current"]].is_ai:
                continue
            if snap["visit_no"] not in visits:
                if len(visits) == VISITS_SHOWN:
                    break
                visits[snap["visit_no"]] = {"player": snap["current"], "darts": []}
            hit, position, confidence = snap["action"]
            visits[snap["visit_no"]]["darts"].insert(0, {
                "seq": snap["dart_seq"] + 1, "label": hit.label, "points": hit.points,
                "pos": list(position) if position else None, "confidence": confidence})
        return list(visits.values())[::-1]

    def last_thrower(self):
        """Who threw the newest dart, as an index into `players`, or None. After
        a leg that isn't always the player before `current`."""
        return self.throws[self.dart_seq - 1]["p"] if self.dart_seq else None

    def correct_last(self, hit, position=None):
        """correct_dart() for the newest dart."""
        return self.correct_dart(self.dart_seq, hit, position)

    def correct_dart(self, seq, hit, position=None):
        """Replace dart number `seq` with `hit`, or take it away if `hit` is
        None, and work out everything after it again. Returns the last event,
        or None if that dart is not in the undo history.

        A later dart is dropped if it could no longer have been thrown: its
        visit now ends sooner (a bust), or the leg or the thrower is different.
        """
        start = next((i for i, s in enumerate(self._undo_stack)
                      if s["action"] and s["dart_seq"] + 1 == seq), None)
        if start is None:
            return None
        review = self.review
        tail = self._undo_stack[start:]
        thrown = list(self.throws)
        while len(self._undo_stack) > start:
            self.undo()

        # What the person says is certain.
        event = (self.record_hit(hit, position, confidence="confirmed") if hit
                 else {"turn_over": False, "message": "Dart removed"})
        if hit:
            self.mark_by_hand("corrected")
            self.throws[self.dart_seq - 1]["at"] = thrown[seq - 1]["at"]
        else:
            self.message = event["message"]
        for snap in tail[1:]:
            if self.over:
                break
            if snap["visit_no"] > self.visit_no:
                if self._stage(self._snapshot())[1:] != self._stage(snap)[1:]:
                    break
                # The visit used to end here, and someone has thrown since.
                self._push_undo()
                self._end_turn()
                if self.over:
                    break
            if snap["visit_no"] < self.visit_no:
                continue
            if self._stage(self._snapshot()) != self._stage(snap):
                break
            if snap["action"]:
                again, where, confidence = snap["action"]
                event = self.record_hit(again, where, confidence=confidence)
                was = thrown[snap["dart_seq"]]
                self.throws[self.dart_seq - 1].update(at=was["at"], by=was["by"])
            else:
                self._push_undo()
                self._end_turn()
        if review:
            self.enter_review(review["reason"])
        return event

    @staticmethod
    def _stage(snap):
        """Who is throwing, in which leg (and which half of Scram)."""
        return (snap["current"], [(p["legs"], p["sets"]) for p in snap["players"]],
                snap.get("scram", {}).get("half"))
