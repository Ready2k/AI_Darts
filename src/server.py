import asyncio
import json
import math
import os
from contextlib import asynccontextmanager
from pathlib import Path
from urllib.parse import urlsplit

from fastapi import FastAPI, HTTPException, Request, WebSocket, WebSocketDisconnect
from fastapi.responses import StreamingResponse
from fastapi.middleware.cors import CORSMiddleware
from fastapi.concurrency import run_in_threadpool
from starlette.datastructures import MutableHeaders

import check_cameras
import align
import detect
# Install stdout+stderr → logs/ mirroring as early as possible so even
# import-time output and crashes are captured. Idempotent.
detect._setup_logging()
import history
import leaderboard
import player_stats
import ai
import autodarts_adapter
import coach
import throws
import tour
import tournament
import request_guard
from party import RULES as PARTY_RULES, clean_text, party

# ── Persistent detection config ─────────────────────────────────────────────────
# Precedence: env var > server_config.json > hardcoded default.
# The /api/config POST endpoint updates the JSON file and hot-swaps the running
# autodarts task so no server restart is needed.

_CONFIG_PATH = Path("server_config.json")


def _load_config():
    if _CONFIG_PATH.exists():
        try:
            return json.loads(_CONFIG_PATH.read_text())
        except Exception:
            pass
    return {}


def _save_config(data):
    _CONFIG_PATH.write_text(json.dumps(data, indent=2))


_file_cfg = _load_config()
DETECTION_SOURCE = os.environ.get(
    "DETECTION_SOURCE", _file_cfg.get("detection_source", "autodarts")
).lower()
AUTODARTS_URL = os.environ.get(
    "AUTODARTS_URL", _file_cfg.get("autodarts_url", "ws://localhost:3180/api/events")
)

# Module-level handle so /api/config can cancel/restart the task without a restart.
_autodarts_task = None


def current_state():
    """Serialisable game state for the scoreboard, or a placeholder."""
    s = detect.game_state() or {"running": False}
    t = tournament.state()
    if t is not None:
        s["tournament"] = t
    if tour.tag():
        s["tour"] = tour.tag()
    return party.add_to_main_state(s)


class GameHub:
    """Tracks connected scoreboard clients and pushes game-state updates."""

    def __init__(self):
        self.clients = set()

    async def register(self, ws):
        await ws.accept()
        self.clients.add(ws)
        await self._send(ws, json.dumps(current_state()))

    def unregister(self, ws):
        self.clients.discard(ws)

    async def _send(self, ws, msg):
        try:
            await ws.send_text(msg)
            return True
        except Exception:
            return False

    async def broadcast(self, msg):
        for ws in list(self.clients):
            if not await self._send(ws, msg):
                self.clients.discard(ws)


hub = GameHub()


async def _watch_game():
    """
    Single in-process broadcaster: diff the shared game state every 100 ms and
    push to all clients only when it changes. Covers every mutation source
    (the detect thread, and the REST control endpoints) without cross-thread
    asyncio hazards — clients never poll.
    """
    # Seed with the current state so we don't re-broadcast what `register`
    # already sends to a freshly connected client.
    last_state = current_state()
    last = json.dumps(last_state)
    game_was_over = last_state.get("over", False)
    while True:
        try:
            state = current_state()
            msg = json.dumps(state)
            changed = msg != last
            if changed:
                last = msg
                await hub.broadcast(msg)
                
            # Handle saving match history if game just ended
            over_now = state.get("over", False)
            if over_now and not game_was_over:
                if detect.GAME and not coach.practising():     # a drill is not a match
                    print("Game is over, saving match history...")
                    history.save_match(detect.GAME)
                    # Nemesis: ramp its difficulty when it beats the humans.
                    if detect.GAME.winner and ai.ramps(detect.GAME.winner):
                        total = ai.nemesis_record_win()
                        print(f"[AI] {ai.NEMESIS_NAME} wins again — record now {total}")
                    # Advance the tournament bracket if a cup is in progress.
                    # Only the tie itself counts, not a friendly played mid-cup.
                    tie = tournament.current_match()
                    if (tie and detect.GAME.winner and not tour.tag()
                            and {p.name for p in detect.GAME.players} == {tie["a"]["name"], tie["b"]["name"]}):
                        tournament.record_result(detect.GAME.winner.name)
                        print(f"[cup] {detect.GAME.winner.name} advances")
                    await run_in_threadpool(tour.match_over, detect.GAME)
                # Flush/close any debug recording so the video + telemetry are
                # finalised and ready to zip up.
                detect.dbg.stop()
            game_was_over = over_now

            if changed:
                with detect.GAME_LOCK:
                    throws.save(detect.GAME)

        except Exception as e:
            import traceback
            traceback.print_exc()
        await asyncio.sleep(0.1)


@asynccontextmanager
async def lifespan(app):
    global _autodarts_task
    tournament.load()   # restore an in-progress cup across restarts
    watcher = asyncio.create_task(_watch_game())
    ai_task = asyncio.create_task(ai.ai_loop())
    if DETECTION_SOURCE == "autodarts":
        print(f"[server] detection source = autodarts ({AUTODARTS_URL})")
        _autodarts_task = asyncio.create_task(autodarts_adapter.run(AUTODARTS_URL))
    try:
        yield
    finally:
        watcher.cancel()
        ai_task.cancel()
        await party.close()
        if _autodarts_task is not None:
            _autodarts_task.cancel()
        # Let the worker release the cameras.
        await run_in_threadpool(detect.stop_detection)
        # Finalise any in-progress debug recording so the video is playable.
        detect.dbg.stop()


app = FastAPI(lifespan=lifespan)


class CORPMiddleware:
    """
    Stamp `Cross-Origin-Resource-Policy: cross-origin` on every response.

    The frontend runs cross-origin isolated (COEP `require-corp`, set in
    frontend/vite.config.js) so ONNX Runtime can use SharedArrayBuffer and run
    Kokoro TTS multi-threaded. Under `require-corp` the browser blocks any
    cross-origin subresource that hasn't opted in — and the frontend (:5173) is
    a different origin to this API (:8000), so without this header the MJPEG
    `<img>` streams for detection and the cameras would silently go blank.

    Written as raw ASGI rather than BaseHTTPMiddleware so the long-lived
    multipart MJPEG responses aren't wrapped in an extra streaming layer.
    """

    def __init__(self, app):
        self.app = app

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return

        async def send_with_corp(message):
            if message["type"] == "http.response.start":
                MutableHeaders(scope=message).setdefault(
                    "cross-origin-resource-policy", "cross-origin")
            await send(message)

        await self.app(scope, receive, send_with_corp)


app.add_middleware(CORPMiddleware)

# CORS lets trusted pages read our responses; RequestGuard refuses everyone else
# outright (CORS alone doesn't stop a hostile page *sending* a POST). The guard is
# added last so it runs first.
app.add_middleware(
    CORSMiddleware,
    allow_origin_regex=request_guard.LOOPBACK_ORIGIN_REGEX,
    allow_methods=["*"],
    allow_headers=["*"],
)
app.add_middleware(request_guard.RequestGuard)

ALIGN_EVENTS = []
# Detect input events live on the detect module so the background detection
# worker (which the stream just observes) can drain them.
DETECT_EVENTS = detect.DETECT_EVENTS


# Input events waiting for a worker. Nothing drains the lists while no worker is
# running, so stop accepting events rather than growing without limit.
MAX_QUEUED_EVENTS = 200
_MOUSE_EVENTS = {"mousedown", "mousemove"}


async def _json_object(request: Request):
    """The request body as a dict, or a 400."""
    try:
        data = await request.json()
    except ValueError:
        raise HTTPException(400, "body must be JSON")
    if not isinstance(data, dict):
        raise HTTPException(400, "body must be a JSON object")
    return data


def _finite(data, key):
    """data[key] as a finite float, or a 400. Python's JSON parser accepts NaN,
    which would then be broadcast as JSON that browsers can't parse."""
    try:
        value = float(data[key])
    except (KeyError, TypeError, ValueError):
        raise HTTPException(400, f"{key} must be a number")
    if not math.isfinite(value):
        raise HTTPException(400, f"{key} must be finite")
    return value


async def _queue_event(request: Request, queue):
    """Validate and queue a stream input event. The workers trust the shape, and
    a malformed event would end the detection or alignment loop."""
    data = await _json_object(request)
    event = {"type": str(data.get("type", ""))}
    if event["type"] == "keydown":
        event["key"] = str(data.get("key", ""))
    elif event["type"] in _MOUSE_EVENTS:
        event["x"], event["y"] = _finite(data, "x"), _finite(data, "y")
    if len(queue) >= MAX_QUEUED_EVENTS:
        raise HTTPException(503, "no worker is reading events")
    queue.append(event)
    return {"status": "ok"}


async def _guarded_stream(gen, request: Request):
    """
    Wrap a synchronous MJPEG generator so it stops the moment the browser
    closes the connection. Without this, the sync generator keeps running in
    its thread even after Stop is clicked — cameras stay open and darts keep
    being scored into the game.
    """
    try:
        while True:
            if await request.is_disconnected():
                break
            frame = await run_in_threadpool(next, gen, None)
            if frame is None:
                break
            yield frame
    finally:
        gen.close()


@app.get("/api/config")
def get_config_endpoint():
    """Current detection source config + board-manager connection status."""
    ad = detect.STATUS.get("autodarts") or {}
    return {
        "source": DETECTION_SOURCE,
        "autodarts_url": AUTODARTS_URL,
        "autodarts_connected": autodarts_adapter.CONNECTED,
        "board_event": autodarts_adapter.LAST_EVENT,
        "board_awaiting_takeout": bool(ad.get("awaiting_takeout")),
        "board_ts": ad.get("ts", 0),
        "awaiting_clear": detect.STATUS.get("awaiting_clear", False),
        "cameras_present": detect.are_cameras_present() if DETECTION_SOURCE != "autodarts" else True,
    }


@app.post("/api/config")
async def set_config_endpoint(request: Request):
    """Update detection source and/or board-manager URL. Takes effect immediately
    (no restart): starts/cancels the autodarts WS task and stops our detect worker
    when switching to autodarts. Persisted to server_config.json."""
    global DETECTION_SOURCE, AUTODARTS_URL, _autodarts_task
    data = await _json_object(request)
    new_source = str(data.get("source", DETECTION_SOURCE)).lower()
    new_url = str(data.get("autodarts_url", AUTODARTS_URL)).strip()
    if new_source not in ("native", "autodarts"):
        raise HTTPException(400, "source must be native or autodarts")
    try:
        parsed = urlsplit(new_url)
        valid_url = parsed.scheme in ("ws", "wss") and bool(parsed.hostname)
    except ValueError:
        valid_url = False
    if not valid_url:
        raise HTTPException(400, "autodarts_url must be a ws:// or wss:// URL")

    _save_config({"detection_source": new_source, "autodarts_url": new_url})
    DETECTION_SOURCE = new_source
    AUTODARTS_URL = new_url

    if new_source == "autodarts":
        # Release our own cameras so Autodarts can use them.
        await run_in_threadpool(detect.stop_detection)
        # (Re)start the adapter task with the potentially new URL.
        if _autodarts_task and not _autodarts_task.done():
            _autodarts_task.cancel()
        _autodarts_task = asyncio.create_task(autodarts_adapter.run(new_url))
        print(f"[server] detection source → autodarts ({new_url})")
    else:
        if _autodarts_task and not _autodarts_task.done():
            _autodarts_task.cancel()
            _autodarts_task = None
        print(f"[server] detection source → {new_source}")

    return {
        "ok": True,
        "source": DETECTION_SOURCE,
        "autodarts_url": AUTODARTS_URL,
        "autodarts_connected": autodarts_adapter.CONNECTED,
    }


@app.websocket("/ws/game")
async def ws_game(ws: WebSocket):
    """Live scoreboard feed — pushes game state on every change."""
    await hub.register(ws)
    try:
        while True:
            await ws.receive_text()   # no client messages expected; detects disconnect
    except WebSocketDisconnect:
        pass
    finally:
        hub.unregister(ws)


# ── Game state / control API (drives the React scoreboard) ─────────────────────

@app.get("/api/game")
def get_game():
    """Current X01 game state, or {running: False} before a game exists."""
    return detect.game_state() or {"running": False}


@app.post("/api/game/new")
async def new_game(request: Request):
    """Start a new game. Body: players[], start_score, double_in, double_out, legs_to_win, sets_to_win,
    venue (see venues.py)."""
    cfg = await request.json()
    players_raw = cfg.get("players")
    players = []
    if players_raw:
        for p in players_raw:
            if isinstance(p, dict) and p.get("name") and p["name"].strip():
                p["name"] = p["name"].strip()
                players.append(p)
            elif isinstance(p, str) and p.strip():
                players.append(p.strip())
    
    if not players:
        players = None
    detect.new_game(
        players=players,
        mode=cfg.get("mode"),
        start_score=cfg.get("start_score"),
        double_in=cfg.get("double_in"),
        check_in=cfg.get("check_in"),
        rounds=cfg.get("rounds"),
        lives=cfg.get("lives"),
        killer_in=cfg.get("killer_in"),
        double_out=cfg.get("double_out"),
        legs_to_win=cfg.get("legs_to_win"),
        sets_to_win=cfg.get("sets_to_win"),
        debug=bool(cfg.get("debug", False)),
        venue=cfg.get("venue"),
    )
    return detect.game_state()


@app.post("/api/game/killer/spin")
async def killer_spin(request: Request):
    """Killer, before the first dart: draw a number for {"player": name}, or let
    everyone draw again with {"again": true}."""
    data = await _json_object(request)
    with detect.GAME_LOCK:
        g = detect.GAME
        ok = bool(g and getattr(g, "mode", "") == "Killer" and (
            g.spin_again() if data.get("again") is True else g.spin_number(data.get("player"))))
    return {"ok": ok}


@app.post("/api/game/intro")
async def game_intro(request: Request):
    """The main screen says what it is showing before the first dart, so phones
    can move it on, and whose walk-on it is. "show" is a celebration during the
    match. The computer doesn't throw until it is null again.
    Body: {"stage": "cards" | "spin" | "show" | null, "player": name}."""
    data = await _json_object(request)
    stage = data.get("stage")
    if stage not in (None, "cards", "spin", "show"):
        raise HTTPException(400, "unknown stage")
    party.set_intro(stage, data.get("player"))
    return {"ok": True}


@app.post("/api/game/undo")
def undo_game():
    """Undo the last recorded dart (manual misread correction)."""
    with detect.GAME_LOCK:
        ok = detect.GAME.undo() if detect.GAME else False
    if ok:
        detect.dbg.event("undo", source="api")
    return {"ok": ok, "game": detect.game_state()}


@app.post("/api/game/pause")
async def pause_game(request: Request):
    """Pause/resume the live game. Body `{paused: bool}` sets it explicitly;
    omit `paused` to toggle. While paused the AI holds its turn and incoming
    Autodarts board throws are ignored (the WS broadcast carries `paused` so the
    UI can show a paused overlay)."""
    try:
        body = await request.json()
    except Exception:
        body = {}
    cur = detect.STATUS.get("paused", False)
    paused = bool(body.get("paused", not cur))
    detect.STATUS["paused"] = paused
    return {"ok": True, "paused": paused, "game": detect.game_state()}


def _start_current_tie():
    """Start the next pending tie of the active tournament via detect.new_game."""
    cm = tournament.current_match()
    if cm is None or cm.get("a") is None or cm.get("b") is None:
        return False
    t = tournament.state()
    cfg = dict(t.get("config") or {})
    detect.new_game(players=[cm["a"], cm["b"]], mode=t.get("mode"), **cfg)
    return True


@app.post("/api/tournament/new")
async def tournament_new(request: Request):
    """Create a single-elimination cup and start the first tie.
    Body: {players[], mode, start_score, legs_to_win, ...}."""
    cfg = await request.json()
    keys = ("start_score", "double_in", "check_in", "double_out", "rounds",
            "lives", "killer_in", "legs_to_win", "sets_to_win")
    config = {k: cfg[k] for k in keys if cfg.get(k) is not None}
    t = tournament.create(cfg.get("players") or [], mode=cfg.get("mode"), config=config)
    if t is None:
        return {"ok": False, "error": "need at least 2 players"}
    _start_current_tie()
    return {"ok": True, "tournament": tournament.state(), "current": tournament.current_match()}


@app.get("/api/tournament")
def tournament_get():
    return {"tournament": tournament.state(), "current": tournament.current_match()}


@app.post("/api/tournament/next")
def tournament_next():
    """Start the next pending tie (call after the previous one finished)."""
    ok = _start_current_tie()
    return {"ok": ok, "tournament": tournament.state(), "current": tournament.current_match()}


@app.post("/api/tournament/end")
def tournament_end():
    tournament.clear()
    return {"ok": True}


@app.post("/api/game/end")
def end_game():
    """Abandon the current game (no winner recorded)."""
    detect.end_game()
    return {"ok": True}


# ── Phone multiplayer: the main screen's side (phones talk to party.py) ────────

@app.post("/api/party/open")
async def party_open(request: Request):
    """Let phones on the home network join. Body: see Party.set_decor()."""
    party.set_decor(await _json_object(request))
    try:
        await party.open()
    except OSError as e:
        raise HTTPException(503, f"Phones can't connect: {e}")
    return {"ok": True}


@app.post("/api/party/close")
async def party_close():
    await party.close()
    return {"ok": True}


@app.post("/api/party/decor")
async def party_decor(request: Request):
    party.set_decor(await _json_object(request))
    return {"ok": True}


@app.post("/api/party/rules")
async def party_rules(request: Request):
    """Body: any of {start, jibes}. The choices are in party.RULES."""
    data = await _json_object(request)
    for key, choices in PARTY_RULES.items():
        if key in data:
            if data[key] not in choices:
                raise HTTPException(400, f"{key} must be one of {', '.join(choices)}")
            party.rules[key] = data[key]
    return {"ok": True, "rules": party.rules}


@app.post("/api/party/remove")
async def party_remove(request: Request):
    phone = party.phone_named((await _json_object(request)).get("name"))
    if phone:
        await party.remove(phone)
    return {"ok": phone is not None}


@app.post("/api/shutdown")
async def shutdown(request: Request):
    """Abandon the current game and stop the server process entirely.

    Only this machine may do it, whatever address the server is bound to.
    RequestGuard has already refused untrusted web pages."""
    if not request_guard.is_loopback_client(request.scope):
        raise HTTPException(403, "shutdown is only allowed from this machine")
    with detect.GAME_LOCK:
        detect.GAME = None
    detect.STATUS["game_gen"] += 1
    await run_in_threadpool(detect.stop_detection)
    detect.dbg.stop()

    # Defer the actual exit so this response can be flushed to the client first.
    async def _stop():
        await asyncio.sleep(0.3)
        os._exit(0)

    asyncio.create_task(_stop())
    return {"ok": True}


@app.get("/api/history")
def get_history(limit: int = 20):
    """Recently completed matches, most recent first (at most 500)."""
    return list(reversed(history.load_history(limit=min(max(limit, 1), 500))))


@app.get("/api/leaderboard")
def get_leaderboard():
    """Returns the current leaderboard statistics."""
    return leaderboard.get_leaderboard()


@app.get("/api/stats/players")
def stats_players():
    """Everyone with saved darts: [{name, matches, darts}]."""
    return player_stats.players()


@app.get("/api/stats/player")
def stats_player(name: str, matches: int = 0):
    """One player's detailed stats over their last `matches` (0 for all)."""
    return player_stats.stats(name, max(matches, 0) or None)


def _match_in_the_way():
    if not coach.board_is_free():
        raise HTTPException(409, "A match is being played. Finish it or end it first.")


@app.get("/api/coach/players")
def coach_players():
    """Who can practise: [{name, darts, last, character}], from the saved darts.
    `character` is only there for people who made one on a phone."""
    return [{**p, "character": party.phone_character(p["name"])} for p in coach.players()]


@app.get("/api/coach")
def coach_session(name: str):
    """Today's practice session for one player, built from their own darts."""
    return coach.session_for(name)


@app.post("/api/coach/start")
async def coach_start(request: Request):
    """Start a drill. Body: {name, step}; without `step`, the first one not done."""
    data = await _json_object(request)
    name, step = clean_text(data.get("name"), 40), data.get("step")
    if not name or ai.is_nemesis(name):
        raise HTTPException(400, "Whose practice is it?")
    if step is not None and (type(step) is not int or not 0 <= step < 4):
        raise HTTPException(400, "unknown drill")
    _match_in_the_way()
    await run_in_threadpool(coach.begin, name, step)
    return {"ok": True}


@app.post("/api/coach/next")
async def coach_next():
    """Go on to the next drill, or finish the session after the last."""
    await run_in_threadpool(coach.next_drill)
    return {"ok": True}


def _tour_player(name):
    name = clean_text(name, 40)
    if not name:
        raise HTTPException(400, "Whose tour is it?")
    if tour.is_computer(name):
        raise HTTPException(400, f"{name} is one of the computer players. Pick another name.")
    return name


@app.get("/api/tour")
def tour_view(name: str):
    """One player's career: the venues, tonight's opponents and the ranking. With
    `needs`, they must throw that many more darts first."""
    return tour.view(_tour_player(name))


@app.post("/api/tour/play")
async def tour_play(request: Request):
    """Play the next match. Body: {name, venue}; `venue` (0 to 3) starts a night."""
    data = await _json_object(request)
    name, venue = _tour_player(data.get("name")), data.get("venue")
    if venue is not None and (type(venue) is not int or not 0 <= venue < len(tour.VENUES)):
        raise HTTPException(400, "unknown venue")
    _match_in_the_way()
    try:
        await run_in_threadpool(tour.play, name, venue, data.get("debug") is True)
    except ValueError as e:
        raise HTTPException(409, str(e))
    return {"ok": True}


@app.post("/api/tour/leave")
async def tour_leave(request: Request):
    """End the player's night with the matches won so far. Body: {name}."""
    name = _tour_player((await _json_object(request)).get("name"))
    _match_in_the_way()
    await run_in_threadpool(tour.leave_night, name)
    return {"ok": True}


@app.get("/api/h2h")
def get_h2h(a: str, b: str):
    """Head-to-head record between two players from match history.
    Returns {a, b, a_wins, b_wins, meetings, last_winner, never_met}."""
    a = (a or "").strip()
    b = (b or "").strip()
    a_wins = b_wins = meetings = 0
    last_winner = None
    if a and b and a.lower() != b.lower():
        for m in history.load_history():
            names = {p.get("name", "").lower() for p in (m.get("players") or [])}
            if a.lower() in names and b.lower() in names:
                meetings += 1
                w = (m.get("winner") or "")
                if w.lower() == a.lower():
                    a_wins += 1
                    last_winner = a
                elif w.lower() == b.lower():
                    b_wins += 1
                    last_winner = b
                else:
                    last_winner = last_winner  # draw / unknown winner
    return {
        "a": a, "b": b,
        "a_wins": a_wins, "b_wins": b_wins,
        "meetings": meetings,
        "last_winner": last_winner,
        "never_met": meetings == 0,
    }

@app.post("/api/game/correct")
async def correct_game(request: Request):
    """Re-score a misread dart from a board click, or take it away. Body:
    {x_mm, y_mm} or {remove: true}, plus `seq`, the dart's number in the game
    state's `visits` (the last dart if left out)."""
    import dartboard
    data = await _json_object(request)
    seq = data.get("seq")
    if seq is not None and type(seq) is not int:
        raise HTTPException(400, "seq must be a whole number")
    hit = position = None
    if data.get("remove") is not True:
        position = _finite(data, "x_mm"), _finite(data, "y_mm")
        hit = dartboard.score_detail(*position)
    with detect.GAME_LOCK:
        game = detect.GAME
        ev = game.correct_dart(game.dart_seq if seq is None else seq, hit, position) if game else None
    label = hit.label if hit else None
    if ev is not None:
        detect.dbg.event("correct", seq=seq, label=label, position=position)
    return {"ok": ev is not None, "label": label, "game": detect.game_state()}


@app.post("/api/game/review/add")
async def review_add(request: Request):
    """Add a manually-entered missing dart during a short-visit review. Body:
    {x_mm, y_mm} (board click). Completing the visit advances the player."""
    import dartboard
    data = await _json_object(request)
    x_mm, y_mm = _finite(data, "x_mm"), _finite(data, "y_mm")
    hit = dartboard.score_detail(x_mm, y_mm)
    with detect.GAME_LOCK:
        ev = (detect.GAME.add_review_dart(hit, (x_mm, y_mm))
              if detect.GAME else None)
    if ev is not None:
        detect.dbg.event("review_add", label=hit.label, ring=hit.ring,
                         segment=hit.segment, x_mm=x_mm, y_mm=y_mm)
    return {"ok": ev is not None, "label": hit.label, "game": detect.game_state()}


@app.post("/api/game/review/confirm")
def review_confirm():
    """Confirm a short visit as thrown (missing dart(s) left the board) and advance."""
    with detect.GAME_LOCK:
        ev = detect.GAME.confirm_review() if detect.GAME else None
    if ev is not None:
        detect.dbg.event("review_confirm")
    return {"ok": ev is not None, "game": detect.game_state()}

@app.post("/api/debug/enter_review")
def debug_enter_review():
    """Force the current game into review state (UI testing without cameras).
    Requires at least one dart already in the turn."""
    with detect.GAME_LOCK:
        if not detect.GAME:
            return {"ok": False, "reason": "no game"}
        if not detect.GAME.turn:
            return {"ok": False, "reason": "no darts in turn yet — simulate a hit first"}
        ev = detect.GAME.enter_review(reason="debug")
    return {"ok": ev is not None, "review": ev}


@app.post("/api/debug/simulate_hit")
async def simulate_hit(request: Request):
    """Simulates a hit on the dartboard for testing UI animations."""
    import dartboard
    data = await _json_object(request)
    
    # Calculate a valid (x,y) for Treble 20 to drive the UI. T20 is at angle=0, radius=103
    # 0 angle is straight up, so x=0, y=103
    x_mm, y_mm = 0.0, 103.0 
    
    # Override if explicitly passed
    if "x_mm" in data and "y_mm" in data:
        x_mm, y_mm = _finite(data, "x_mm"), _finite(data, "y_mm")

    hit = dartboard.score_detail(x_mm, y_mm)
    with detect.GAME_LOCK:
        if detect.GAME:
            if not detect.GAME.over:
                detect.GAME.record_hit(hit, (x_mm, y_mm))
                detect.GAME.mark_by_hand("clicked")
            
    return {"ok": True, "label": hit.label, "game": detect.game_state()}

@app.post("/api/event/detect")
async def detect_event(request: Request):
    return await _queue_event(request, DETECT_EVENTS)

@app.get("/api/stream/detect")
async def stream_detect(request: Request):
    return StreamingResponse(
        _guarded_stream(detect.stream_frames(), request),
        media_type="multipart/x-mixed-replace; boundary=frame"
    )

@app.post("/api/event/align")
async def align_event(request: Request):
    return await _queue_event(request, ALIGN_EVENTS)

@app.get("/api/stream/align")
async def stream_align(request: Request):
    ALIGN_EVENTS.clear()
    # Align needs exclusive camera access — release the detection worker first.
    await run_in_threadpool(detect.stop_detection)
    return StreamingResponse(
        _guarded_stream(align.stream_frames(ALIGN_EVENTS), request),
        media_type="multipart/x-mixed-replace; boundary=frame"
    )

@app.get("/api/stream/check")
async def stream_check(request: Request):
    # The Cameras viewer needs exclusive camera access too.
    await run_in_threadpool(detect.stop_detection)
    return StreamingResponse(
        _guarded_stream(check_cameras.stream_frames(), request),
        media_type="multipart/x-mixed-replace; boundary=frame"
    )

@app.post("/api/debug/snapshot")
def debug_snapshot():   # sync: camera reads must not block the event loop
    """
    Save a debug bundle: last 300 log lines + live camera frames + alignment views.
    Writes to debug_snapshots/<timestamp>/ so you can share the folder for review.
    """
    import time as _time
    from pathlib import Path
    import json as _json
    import cv2 as _cv2
    import numpy as _np

    ts = _time.strftime("%Y%m%d_%H%M%S")
    out = Path("debug_snapshots") / ts
    out.mkdir(parents=True, exist_ok=True)

    # --- logs ---
    log_lines = []
    for log_path in [detect.LOG_PATH, "/tmp/darts_backend.log"]:
        p = Path(log_path)
        if p.exists():
            lines = p.read_text(encoding="utf-8", errors="replace").splitlines()
            log_lines.append(f"=== {log_path} (last 300 lines) ===")
            log_lines.extend(lines[-300:])
    (out / "logs.txt").write_text("\n".join(log_lines), encoding="utf-8")

    # --- game state ---
    state = detect.game_state() or {"running": False}
    (out / "game_state.json").write_text(_json.dumps(state, indent=2))

    # --- camera frames + alignment views ---
    homographies = detect.load_alignment()
    saved_cams   = []
    frames_by_cam = {}

    for idx in detect.CAMERAS:
        cap = _cv2.VideoCapture(idx)
        if cap.isOpened():
            for _ in range(5):   # drain stale frames
                cap.read()
            ret, frame = cap.read()
            cap.release()
            if ret:
                _cv2.imwrite(str(out / f"cam{idx}_raw.jpg"), frame)
                frames_by_cam[idx] = frame
                saved_cams.append(idx)

                # Per-camera warped view (camera → canonical board space)
                H = homographies.get(idx)
                if H is not None:
                    warped = _cv2.warpPerspective(
                        frame, H,
                        (detect.CANONICAL_SIZE, detect.CANONICAL_SIZE)
                    )
                    _cv2.imwrite(str(out / f"cam{idx}_warped.jpg"), warped)

    # --- merged canonical board view (all cameras blended) ---
    if frames_by_cam and homographies:
        merged = detect.make_merged_view(frames_by_cam, homographies)
        _cv2.imwrite(str(out / "board_merged.jpg"), merged)

    summary = {
        "ts": ts,
        "cameras_saved": saved_cams,
        "alignment_loaded": bool(homographies),
        "log_lines": len(log_lines),
        "folder": str(out),
    }
    print(f"[snapshot] saved debug bundle → {out}")
    return summary


if __name__ == "__main__":
    import uvicorn
    # Open MJPEG streams never finish by themselves, so bound the graceful wait.
    uvicorn.run(app, host="127.0.0.1", port=8000, timeout_graceful_shutdown=2)
