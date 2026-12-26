"""Phone multiplayer: friends on the home network join from their phone's browser.

The main API (server.py) has no login and only answers this computer. Phones
never reach it. While a party is open, a second small web app listens on the
home network instead, and it can only do what a player may do: join, pick a
game, fix a dart, send a jibe, dress their player. Camera set-up, settings and
shutdown have no route here, so leave it that way when adding one.

A phone proves it is in the room by scanning the code on the main screen. That
gets it a token, which every other request carries in a header (so another web
page cannot forge one) and the WebSocket sends as its first message.

The listener runs in the main server's event loop. Its endpoints are all
`async def`, so party state is only touched from that loop and needs no lock;
the game itself is still guarded by detect.GAME_LOCK.
"""

import asyncio
import contextlib
import json
import math
import mimetypes
import os
import re
import secrets
import socket
import subprocess
import sys
import time
from pathlib import Path

import uvicorn
from fastapi import Depends, FastAPI, HTTPException, Request, WebSocket, WebSocketDisconnect
from fastapi.responses import FileResponse, HTMLResponse
from fastapi.staticfiles import StaticFiles
from starlette.datastructures import MutableHeaders

import ai
import coach
import detect
import history
import venues
from autodarts_adapter import notation_to_hit
from files import replace_text

PORT = int(os.environ.get("DARTS_PHONE_PORT", "8765"))
FRONTEND = Path(__file__).resolve().parent.parent / "frontend"
PAGES = FRONTEND / "dist-phone"
PROFILES_FILE = Path("phone_players.json")

MAX_PHONES = 12
MAX_PLAYERS = 6
MAX_BODY = 16 * 1024
JIBE_LENGTH = 60
JIBE_SHOWN = 6.0        # seconds a jibe stays on the main screen
AI_WAIT = 300           # the longest the computer waits for the introductions
AI_WAIT_SHOW = 40       # and for a celebration during the match
JIBE_COOLDOWN = 3.0     # seconds before the same phone may send another
WRONG_CODES = 10        # wrong codes allowed a minute, over all phones

LEVELS = ("Beginner", "Semi Pro", "Pro")
BEST_OF = (1, 3, 5)
# Mode → the detect.new_game() values that differ from _BASE_GAME.
MODES = {
    "301": {"mode": "X01", "start_score": 301},
    "501": {"mode": "X01", "start_score": 501},
    "701": {"mode": "X01", "start_score": 701},
    "Cricket": {}, "Killer": {}, "Shanghai": {"rounds": 7}, "Around the Clock": {},
    "Count Up": {"rounds": 8}, "Halve It": {}, "Gotcha": {"start_score": 301},
    "Baseball": {"rounds": 9}, "Bob's 27": {}, "Scram": {},
}
# new_game() keeps the last game's value for anything left out, so send it all.
_BASE_GAME = {"start_score": 501, "double_in": False, "check_in": "straight",
              "lives": 3, "killer_in": "marks", "debug": False}

RULES = {"start": ("anyone", "host"), "jibes": ("spoken", "shown", "off")}

# No 0/O, 1/I/L or U/V: people read this off a television and type it.
_CODE_LETTERS = "ABCDEFGHJKMNPQRSTWXYZ23456789"


# ── Cleaning what phones send ───────────────────────────────────────────────

def clean_text(value, limit):
    """One line of printable text. No angle brackets or ampersands: names and
    jibes end up inside the speech markup the main screen reads aloud."""
    text = "".join(c if c.isprintable() else " " for c in str(value or ""))
    return re.sub(r"\s+", " ", re.sub(r"[<>&]", "", text)).strip()[:limit].strip()


def clean_persona(raw):
    """A character safe to store and hand to other screens, or None. The option
    ids are checked against the real list by cleanLook() in the frontend."""
    if not isinstance(raw, dict) or not isinstance(raw.get("look"), dict):
        return None
    look = {k: v for k, v in list(raw["look"].items())[:60]
            if isinstance(k, str) and isinstance(v, str)
            and re.fullmatch(r"[A-Za-z]{1,20}", k) and re.fullmatch(r"#?[A-Za-z0-9]{1,20}", v)}
    bg = raw.get("bg")
    theme = raw.get("theme")
    walk_on = raw.get("walkOn")
    return {
        "name": clean_text(raw.get("name"), 24),
        "look": look,
        "bg": bg if isinstance(bg, str) and re.fullmatch(r"#[0-9a-fA-F]{6}", bg) else "#7fa8cf",
        "theme": theme if isinstance(theme, str) and re.fullmatch(r"[a-z]{1,20}", theme) else "fanfare",
        # Empty means the entrance that goes with the music (config/walkons.js).
        "walkOn": walk_on if isinstance(walk_on, str) and re.fullmatch(r"[a-z]{1,20}", walk_on) else "",
        "catchphrase": clean_text(raw.get("catchphrase"), 60),
    }


# ── Finding this computer on the home network ───────────────────────────────

_IFCONFIG_INET = re.compile(r"inet (?:addr:)?(\d+\.\d+\.\d+\.\d+).*?(?:broadcast|Bcast:?)", re.I)
_VIRTUAL = re.compile(r"^(docker|br-|bridge|vmnet|veth|virbr|utun|tun|tap|lo)")


def parse_ifconfig(text):
    """IPv4 addresses of real network interfaces. VPN tunnels have no broadcast
    address, and a phone on the Wi-Fi can't reach them or a virtual machine's."""
    found, name = [], ""
    for line in text.splitlines():
        if line and not line[0].isspace():
            name = line.split(":")[0].split()[0]
        m = _IFCONFIG_INET.search(line)
        if m and not _VIRTUAL.match(name) and not m.group(1).startswith(("127.", "169.254.")):
            found.append(m.group(1))
    return found


_WINDOWS_ROUTE = re.compile(r"^\s*0\.0\.0\.0\s+0\.0\.0\.0\s+\d+(?:\.\d+){3}\s+(\d+(?:\.\d+){3})\s+(\d+)\s*$", re.M)


def parse_windows_routes(text):
    """This computer's addresses on networks with a router, best route first, from
    `route print`. It has no words to translate in the lines we need. Virtual
    machines' networks have no router, and a VPN's says "On-link" instead."""
    routes = sorted(_WINDOWS_ROUTE.findall(text), key=lambda r: int(r[1]))
    return list(dict.fromkeys(address for address, _metric in routes))


def _default_route_address():
    with contextlib.suppress(OSError), socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as s:
        s.connect(("8.8.8.8", 53))      # UDP: picks a route, sends nothing
        return s.getsockname()[0]
    return None


def lan_addresses():
    """Addresses phones could use, most likely first."""
    override = os.environ.get("DARTS_PHONE_HOST")
    if override:
        return [override]
    found = []
    with contextlib.suppress(OSError, subprocess.SubprocessError):
        command, parse = ((["route", "print", "-4", "0.0.0.0"], parse_windows_routes)
                          if sys.platform == "win32" else (["ifconfig"], parse_ifconfig))
        found = parse(subprocess.run(
            command, capture_output=True, text=True, errors="replace", timeout=3).stdout)
    default = _default_route_address()
    if default and not default.startswith("127.") and (default in found or not found):
        found = [default] + [a for a in found if a != default]
    return found


# ── The party ───────────────────────────────────────────────────────────────

class Phone:
    def __init__(self, name):
        self.name = name
        self.token = secrets.token_urlsafe(24)
        self.sockets = set()
        self.last_jibe = 0.0


class Party:
    def __init__(self):
        self.phones = []            # in the order they joined; the first is the host
        self.rules = {"start": "anyone", "jibes": "spoken"}
        self.setup = {"mode": "501", "players": [], "computer": True,
                      "level": "Semi Pro", "best_of": 1, "sets": 1, "double_out": True, "venue": venues.DEFAULT}
        self.code = None
        self.addresses = []
        self.port = None
        self.jibe = None
        self.starts = 0             # goes up whenever a phone starts a game
        self.last_start = None      # its new_game() values, for a rematch
        self.phone_game = None      # the game object a phone started
        self.intro = (None, None)   # (game, what the main screen shows before it)
        self.walking = None         # whose walk-on that is
        self.go = 0                 # goes up when a phone moves the intro on
        self.mac_characters = {}    # player name → character chosen on the main screen
        self.decor = {"art": "ink", "gear": []}
        self._wrong = []
        self._server = None
        self._tasks = []
        self._message = None
        self._profiles = None

    # ── opening and closing ──

    @property
    def is_open(self):
        return self._server is not None

    async def open(self):
        """Start listening on the home network. Raises OSError if it can't."""
        if self.is_open:
            self.addresses = await asyncio.to_thread(lan_addresses)
            return
        sock = self._bind()
        self.port = sock.getsockname()[1]
        self.addresses = await asyncio.to_thread(lan_addresses)
        self.code = "".join(secrets.choice(_CODE_LETTERS) for _ in range(6))
        self._server = _Server(uvicorn.Config(
            app, log_level="warning", lifespan="off", timeout_graceful_shutdown=1))
        self._tasks = [asyncio.create_task(self._server.serve(sockets=[sock])),
                       asyncio.create_task(self._watch())]
        print(f"[party] phones can join on port {self.port}")

    @staticmethod
    def _bind():
        """The usual port, or one of the next few if something else has it."""
        for port in range(PORT, PORT + 10):
            sock = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
            # On Windows, REUSEADDR would share a port that another program has.
            option = getattr(socket, "SO_EXCLUSIVEADDRUSE", socket.SO_REUSEADDR)
            sock.setsockopt(socket.SOL_SOCKET, option, 1)
            try:
                sock.bind(("0.0.0.0", port))
                return sock
            except OSError:
                sock.close()
        raise OSError("no free port for phones")

    async def close(self):
        if not self.is_open:
            return
        server, (serving, watching) = self._server, self._tasks
        self._server, self._tasks = None, []
        for phone in self.phones:
            await self._drop_sockets(phone)
        self.phones, self.jibe, self.code = [], None, None
        self.setup.update(players=[], computer=True)
        watching.cancel()
        server.should_exit = True
        with contextlib.suppress(asyncio.TimeoutError, asyncio.CancelledError):
            await asyncio.wait_for(serving, 4)
        print("[party] closed")

    # ── people ──

    def phone_named(self, name):
        key = str(name or "").casefold()
        return next((p for p in self.phones if p.name.casefold() == key), None)

    def phone_with(self, token):
        if not token:
            return None
        return next((p for p in self.phones
                     if secrets.compare_digest(p.token.encode(), str(token).encode())), None)

    def is_host(self, phone):
        return bool(self.phones) and self.phones[0] is phone

    def check_code(self, code):
        """True for the right code. Too many wrong ones a minute locks everyone
        out for the rest of it, so the code can't be guessed."""
        now = time.monotonic()
        self._wrong = [t for t in self._wrong if now - t < 60]
        if len(self._wrong) >= WRONG_CODES:
            raise HTTPException(429, "Too many wrong codes. Wait a minute, then try again.")
        given = re.sub(r"[^A-Z0-9]", "", str(code or "").upper())
        if self.code and secrets.compare_digest(given.encode(), self.code.encode()):
            return True
        self._wrong.append(now)
        return False

    async def join(self, name):
        name = clean_text(name, 14)
        if not name:
            raise HTTPException(400, "Type your name first.")
        if ai.is_nemesis(name):
            raise HTTPException(409, f"{ai.NEMESIS_NAME} is the computer. Pick another name.")
        known = self.phone_named(name)
        if known and known.sockets:
            raise HTTPException(409, f"{known.name} is already here. Pick another name.")
        if known:                       # the same person on a fresh page
            known.token = secrets.token_urlsafe(24)
            return known
        if len(self.phones) >= MAX_PHONES:
            raise HTTPException(409, "This game is full.")
        profile = self.profiles().get(name.casefold())
        phone = Phone(profile["name"] if profile else name)
        self.phones.append(phone)
        if len(self.setup["players"]) < MAX_PLAYERS:
            self.setup["players"].append(phone.name)
        # The computer fills in only until there is someone to play.
        if len(self.setup["players"]) == 2:
            self.setup["computer"] = False
        print(f"[party] {phone.name} joined")
        return phone

    async def remove(self, phone):
        if phone in self.phones:
            self.phones.remove(phone)
        self.setup["players"] = [n for n in self.setup["players"] if n != phone.name]
        if len(self.setup["players"]) < 2:
            self.setup["computer"] = True
        await self._drop_sockets(phone)
        print(f"[party] {phone.name} left")

    @staticmethod
    async def _drop_sockets(phone):
        for ws in list(phone.sockets):
            with contextlib.suppress(Exception):
                await asyncio.wait_for(ws.close(4001), 1)
        phone.sockets.clear()

    # ── characters ──

    def profiles(self):
        """Characters made on phones, by lower-case player name."""
        if self._profiles is None:
            self._profiles = {}
            with contextlib.suppress(OSError, ValueError, AttributeError):
                for key, p in json.loads(PROFILES_FILE.read_text()).items():
                    persona = clean_persona(p.get("persona"))
                    if persona and clean_text(p.get("name"), 14):
                        self._profiles[key] = {"name": clean_text(p["name"], 14), "persona": persona}
        return self._profiles

    def save_character(self, name, persona):
        self.profiles()[name.casefold()] = {"name": name, "persona": persona}
        try:
            replace_text(PROFILES_FILE, json.dumps(self.profiles(), indent=2))
        except OSError as e:
            print(f"[party] could not save {PROFILES_FILE}: {e}")

    def character(self, name):
        profile = self.profiles().get(name.casefold())
        return profile["persona"] if profile else self.mac_characters.get(name)

    def phone_character(self, name):
        """The character this player made on a phone, if they did."""
        return (self.profiles().get(name.casefold()) or {}).get("persona")

    def set_decor(self, data):
        """What the main screen knows and phones need: how it draws characters,
        which gear has been earned and who its own players are."""
        art, gear, characters = data.get("art"), data.get("gear"), data.get("characters")
        if isinstance(art, str) and re.fullmatch(r"[a-z]{1,12}", art):
            self.decor["art"] = art
        if isinstance(gear, list):
            self.decor["gear"] = [g for g in gear[:50] if isinstance(g, str) and len(g) < 60]
        if isinstance(characters, dict):
            cleaned = {clean_text(n, 40): clean_persona(p) for n, p in list(characters.items())[:200]}
            self.mac_characters = {n: p for n, p in cleaned.items() if n and p}

    # ── games ──

    def may_start(self, phone):
        return self.rules["start"] == "anyone" or self.is_host(phone)

    def may_control(self, phone):
        """End the game or fix a dart: the host, or whoever is playing."""
        game = detect.GAME
        return self.is_host(phone) or bool(
            game and phone.name in [p.name for p in game.players])

    def change_setup(self, data):
        s = dict(self.setup)
        for key, allowed in (("mode", MODES), ("level", LEVELS), ("best_of", BEST_OF), ("sets", BEST_OF),
                             ("venue", venues.VENUES)):
            if key in data:
                if isinstance(data[key], bool) or not isinstance(data[key], (str, int)) or data[key] not in allowed:
                    raise HTTPException(400, f"unknown {key}")
                s[key] = data[key]
        for key in ("computer", "double_out"):
            if key in data:
                s[key] = bool(data[key])
        if isinstance(data.get("players"), list):
            here = [p.name for p in self.phones]
            wanted = [n for n in data["players"] if n in here]
            s["players"] = [n for n in here if n in wanted][:MAX_PLAYERS]
        self.setup = s

    def start(self):
        s = self.setup
        players = [{"name": n, "is_ai": False} for n in s["players"]]
        if not players:
            raise HTTPException(409, "Pick who is playing first.")
        if s["computer"] and len(players) < MAX_PLAYERS:
            players.append({"name": ai.NEMESIS_NAME, "is_ai": True, "ai_level": s["level"]})
        if len(players) < 2:
            raise HTTPException(409, "Pick someone to play against.")
        if s["mode"] == "Scram" and len(players) != 2:
            raise HTTPException(409, "Scram needs exactly two players.")
        config = {**_BASE_GAME, "mode": s["mode"], "double_out": s["double_out"],
                  "legs_to_win": math.ceil(s["best_of"] / 2),
                  # A set is made of legs, so one game can't have sets.
                  "sets_to_win": math.ceil(s["sets"] / 2) if s["best_of"] > 1 else 1,
                  **MODES[s["mode"]], "players": players, "venue": s["venue"]}
        self._begin(config)

    def rematch(self):
        if not self.last_start or detect.GAME is not self.phone_game:
            raise HTTPException(409, "Pick a game to play.")
        self._begin(self.last_start)

    def _begin(self, config):
        if detect.GAME and not detect.GAME.over:
            raise HTTPException(409, "A game is already being played.")
        detect.STATUS["paused"] = False
        self.phone_game = detect.new_game(**config)
        self.last_start = config
        self.jibe = None
        self.starts += 1

    def set_intro(self, stage, player=None):
        """What the main screen shows before the first dart: "cards" (walk-ons
        and rules, `player` being the one walking on), "spin" (Killer's wheel)
        or None once play has begun. "show" is a celebration during the match,
        which phones needn't know about. The computer waits for all of them."""
        wait = AI_WAIT_SHOW if stage == "show" else AI_WAIT if stage else 0
        detect.STATUS["ai_waits_until"] = time.monotonic() + wait if wait else 0
        stage = None if stage == "show" else stage
        self.intro = (detect.GAME, stage)
        self.walking = clean_text(player, 40) or None if stage == "cards" else None

    def intro_stage(self):
        game, stage = self.intro
        return stage if game and game is detect.GAME and not game.dart_seq else None

    def move_on(self, stage):
        """A phone presses on from `stage`. If the main screen got there first,
        there is nothing to do."""
        if stage is None or stage != self.intro_stage():
            return
        killer = getattr(detect.GAME, "mode", None) == "Killer"
        if stage == "spin" and not detect.GAME.all_spun():
            raise HTTPException(409, "Not everyone has a number yet.")
        self.set_intro("spin" if killer and stage == "cards" else None)
        self.go += 1

    def spin(self, name):
        if self.intro_stage() == "spin":
            with detect.GAME_LOCK:
                if detect.GAME.spin_number(name):
                    return
        raise HTTPException(409, "You can’t spin right now.")

    async def practise(self, name, step):
        """Start a drill for whoever holds this phone."""
        if not coach.board_is_free():
            raise HTTPException(409, "A match is being played. Finish it first.")
        self.phone_game = await asyncio.to_thread(coach.begin, name, step)
        self.last_start = None          # there is no match to play again
        self.jibe = None
        self.starts += 1

    def say(self, phone, text, cheer=False):
        if self.rules["jibes"] == "off":
            raise HTTPException(403, "Messages are switched off.")
        text = clean_text(text, JIBE_LENGTH)
        if not text:
            raise HTTPException(400, "Type something first.")
        now = time.monotonic()
        if now - phone.last_jibe < JIBE_COOLDOWN:
            raise HTTPException(429, "Give them a second.")
        phone.last_jibe = now
        n = self.jibe["n"] + 1 if self.jibe else int(time.time() * 1000)
        self.jibe = {"n": n, "name": phone.name, "text": text, "cheer": cheer, "at": now}

    # ── what each screen is told ──

    def _people(self):
        return [{"name": p.name, "host": self.is_host(p), "online": bool(p.sockets)}
                for p in self.phones]

    def _characters(self, names):
        return {n: c for n in names if (c := self.character(n))}

    def _shared(self):
        jibe = self.jibe
        if jibe and time.monotonic() - jibe["at"] > JIBE_SHOWN:
            jibe = None
        return {"rules": self.rules, "setup": self.setup, "people": self._people(),
                "starts": self.starts, "intro": self.intro_stage(), "walking": self.walking, "go": self.go,
                "jibe": jibe and {k: jibe[k] for k in ("n", "name", "text", "cheer")}}

    def add_to_main_state(self, state):
        """Extra keys for the main screen. It alone is told the join code."""
        names = [p.name for p in self.phones]
        if detect.GAME and (detect.GAME is self.phone_game or coach.practising()):
            names += [p.name for p in detect.GAME.players if not p.is_ai]
        characters = self._characters(names)
        if characters:
            state["characters"] = characters
        if self.is_open:
            state["party"] = {**self._shared(), "code": self.code,
                              "urls": [f"http://{a}:{self.port}" for a in self.addresses]}
        return state

    def phone_state(self):
        game = detect.game_state()
        names = [p.name for p in self.phones] + [p["name"] for p in (game or {}).get("players", [])]
        return {"party": {**self._shared(), "decor": self.decor,
                          "rematch": self.last_start is not None and self.phone_game is not None and detect.GAME is self.phone_game},
                "characters": self._characters(names), "game": game}

    async def _watch(self):
        """Work out what phones should see, and wake their sockets on a change.
        Each socket sends for itself: a phone that has gone to sleep mid-send
        must not hold up anyone else."""
        while True:
            try:
                message = json.dumps(self.phone_state())
                if message != self._message:
                    self._message = message
                    for phone in self.phones:
                        for ws in phone.sockets:
                            ws.state.changed.set()
            except Exception as e:
                print(f"[party] could not update phones: {e}")
            await asyncio.sleep(0.1)


class _Server(uvicorn.Server):
    """Runs inside the main server, which keeps Ctrl+C for itself."""

    @contextlib.contextmanager
    def capture_signals(self):
        yield

    def install_signal_handlers(self):      # uvicorn before 0.29
        pass


party = Party()


# ── The web app phones talk to ──────────────────────────────────────────────

app = FastAPI(docs_url=None, redoc_url=None, openapi_url=None)


class _PhoneHeaders:
    """Raw ASGI: cap request bodies and lock down what the page may load."""

    HEADERS = {
        "content-security-policy": "default-src 'self'; style-src 'self' 'unsafe-inline'; "
                                   "img-src 'self' data: blob:; connect-src 'self' ws:; frame-ancestors 'none'",
        "x-content-type-options": "nosniff",
        "referrer-policy": "no-referrer",
    }

    def __init__(self, app):
        self.app = app

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return
        seen = 0

        async def limited():
            nonlocal seen
            message = await receive()
            seen += len(message.get("body") or b"")
            if seen > MAX_BODY:
                raise HTTPException(413, "too much data")
            return message

        async def with_headers(message):
            if message["type"] == "http.response.start":
                headers = MutableHeaders(scope=message)
                for name, value in self.HEADERS.items():
                    headers.setdefault(name, value)
                if not scope["path"].startswith(("/assets/", "/fonts/")):
                    headers.setdefault("cache-control", "no-store")
            await send(message)

        await self.app(scope, limited, with_headers)


app.add_middleware(_PhoneHeaders)


async def _body(request: Request):
    try:
        data = json.loads(await request.body() or b"{}")
    except ValueError:
        raise HTTPException(400, "body must be JSON")
    if not isinstance(data, dict):
        raise HTTPException(400, "body must be a JSON object")
    return data


async def _me(request: Request):
    phone = party.phone_with(request.headers.get("x-phone-token"))
    if phone is None:
        raise HTTPException(401, "Join the game first.")
    return phone


async def _starter(phone=Depends(_me)):
    if not party.may_start(phone):
        raise HTTPException(403, "Only the host can pick the game.")
    return phone


async def _player(phone=Depends(_me)):
    if not party.may_control(phone):
        raise HTTPException(403, "Only the players can do that.")
    return phone


@app.post("/api/join")
async def join(request: Request):
    data = await _body(request)
    if not party.check_code(data.get("code")):
        raise HTTPException(403, "That code isn’t right. Check the main screen.")
    phone = await party.join(data.get("name"))
    return {"token": phone.token, "name": phone.name}


@app.post("/api/leave")
async def leave(phone=Depends(_me)):
    await party.remove(phone)
    return {"ok": True}


@app.post("/api/setup")
async def change_setup(request: Request, phone=Depends(_starter)):
    party.change_setup(await _body(request))
    return {"ok": True}


@app.post("/api/start")
async def start(phone=Depends(_starter)):
    party.start()
    return {"ok": True}


@app.post("/api/go")
async def go(request: Request, phone=Depends(_player)):
    """Move the main screen on from its introductions, or from Killer's wheel."""
    party.move_on((await _body(request)).get("stage"))
    return {"ok": True}


@app.post("/api/spin")
async def spin(phone=Depends(_me)):
    """Draw this player's own number for Killer."""
    party.spin(phone.name)
    return {"ok": True}


@app.post("/api/rematch")
async def rematch(phone=Depends(_starter)):
    party.rematch()
    return {"ok": True}


@app.post("/api/lobby")
async def back_to_lobby(phone=Depends(_starter)):
    """Put a finished game away."""
    if detect.GAME and not detect.GAME.over:
        raise HTTPException(409, "A game is still being played.")
    detect.end_game()
    return {"ok": True}


@app.post("/api/end")
async def end(phone=Depends(_player)):
    detect.end_game()
    return {"ok": True}


def _dart(data):
    """A dart picked by name ("T20", "25", "Bull", "Miss") → (hit, position)."""
    name = str(data.get("dart") or "")
    if not re.fullmatch(r"[SDT](?:[1-9]|1\d|20)|25|Bull|Miss", name):
        raise HTTPException(400, "unknown dart")
    if name == "Miss":
        return notation_to_hit(name), None
    aim = {"25": "Bull", "Bull": "DBull"}.get(name, name.lstrip("S"))
    return notation_to_hit(name), ai.get_target_coord(aim)


@app.post("/api/fix")
async def fix(request: Request, phone=Depends(_player)):
    """The cameras misread a dart: replace it, or take it away with
    {"remove": true}. `seq` says which one; without it, the last."""
    data = await _body(request)
    remove = data.get("remove") is True
    seq = data.get("seq")
    if seq is not None and type(seq) is not int:
        raise HTTPException(400, "unknown dart")
    hit, position = (None, None) if remove else _dart(data)
    with detect.GAME_LOCK:
        game = detect.GAME
        # A finished match is already saved. A drill can still be put right.
        if not game or game.over and not coach.practising():
            raise HTTPException(409, "There is no dart to fix.")
        done = game.correct_dart(game.dart_seq if seq is None else seq, hit, position)
    if not done:
        raise HTTPException(409, "There is no dart to fix.")
    detect.dbg.event("correct", source="phone", seq=seq, label=hit and hit.label)
    return {"ok": True}


@app.post("/api/review")
async def review(request: Request, phone=Depends(_player)):
    """Answer "did we miss a dart?": add it, or {"none": true} to carry on."""
    data = await _body(request)
    none = data.get("none") is True
    hit, position = (None, None) if none else _dart(data)
    with detect.GAME_LOCK:
        game = detect.GAME
        done = game and (game.confirm_review() if none else game.add_review_dart(hit, position))
    if not done:
        raise HTTPException(409, "That has already been answered.")
    detect.dbg.event("review_confirm" if none else "review_add", source="phone", label=hit and hit.label)
    return {"ok": True}


@app.post("/api/jibe")
async def jibe(request: Request, phone=Depends(_me)):
    data = await _body(request)
    party.say(phone, data.get("text"), cheer=data.get("cheer") is True)
    return {"ok": True}


@app.post("/api/character")
async def character(request: Request, phone=Depends(_me)):
    persona = clean_persona(await _body(request))
    if persona is None:
        raise HTTPException(400, "not a character")
    party.save_character(phone.name, persona)
    return {"ok": True}


def player_stats(name):
    """One player's record, from the saved matches. Averages are X01 only."""
    key = name.casefold()
    mine = []
    for m in history.load_history():
        me = next((p for p in m.get("players") or [] if str(p.get("name", "")).casefold() == key), None)
        if me:
            mine.append((m, me))
    won = lambda m: str(m.get("winner") or "").casefold() == key
    averages = [me["avg"] for m, me in mine
                if m.get("mode", "X01") == "X01" and me.get("darts") and me.get("avg") is not None]
    return {
        "played": len(mine), "won": sum(won(m) for m, _ in mine),
        "maxima": sum(me.get("maxima") or 0 for _, me in mine),
        "best": max(averages, default=None), "averages": averages[-8:],
        "recent": [{
            "game": m.get("start_score") if m.get("mode", "X01") == "X01" else m.get("mode"),
            "won": won(m), "winner": m.get("winner"), "ts": m.get("ts"),
            "others": [p.get("name") for p in m["players"] if p is not me],
        } for m, me in reversed(mine[-8:])],
    }


@app.get("/api/stats")
async def stats(phone=Depends(_me)):
    return player_stats(phone.name)


@app.get("/api/practice")
async def practice_session(phone=Depends(_me)):
    """This player's practice session for today."""
    return await asyncio.to_thread(coach.session_for, phone.name)


@app.post("/api/practice/start")
async def practice_start(request: Request, phone=Depends(_starter)):
    step = (await _body(request)).get("step")
    if step is not None and (type(step) is not int or not 0 <= step < 4):
        raise HTTPException(400, "unknown drill")
    await party.practise(phone.name, step)
    return {"ok": True}


@app.post("/api/practice/next")
async def practice_next(phone=Depends(_player)):
    """On to the next drill, or back to the lobby after the last."""
    if coach.practising() is None:
        raise HTTPException(409, "Nobody is practising.")
    party.phone_game = await asyncio.to_thread(coach.next_drill)
    return {"ok": True}


@app.websocket("/ws")
async def phone_socket(ws: WebSocket):
    """Live state for one phone. Its first message must be its token."""
    await ws.accept()
    try:
        phone = party.phone_with(await asyncio.wait_for(ws.receive_text(), 5))
    except (asyncio.TimeoutError, WebSocketDisconnect, KeyError):
        phone = None
    if phone is None:
        with contextlib.suppress(Exception):
            await ws.close(4001)
        return

    changed = ws.state.changed = asyncio.Event()
    phone.sockets.add(ws)
    # Send at once: phone_state() now counts this phone as here.
    first = json.dumps(party.phone_state())

    async def send_changes():
        await ws.send_text(first)
        while True:
            await changed.wait()
            changed.clear()
            await ws.send_text(party._message)

    sender = asyncio.create_task(send_changes())
    try:
        while True:
            await ws.receive_text()     # nothing expected; notices it going away
    except (WebSocketDisconnect, RuntimeError, KeyError):
        pass
    finally:
        sender.cancel()
        phone.sockets.discard(ws)


@app.get("/")
async def page():
    if not (PAGES / "phone.html").exists():
        return HTMLResponse("<h1>The phone pages haven’t been built</h1><p>On the computer, run "
                            "<code>npm run build:phone</code> in the <code>frontend</code> folder, "
                            "or start the game with <code>./start.sh</code> "
                            "(<code>start.bat</code> on Windows).</p>", 503)
    return FileResponse(PAGES / "phone.html")


# Windows takes file types from its registry, where other programs sometimes set
# .js to plain text. Browsers then refuse to run the page.
mimetypes.add_type("text/javascript", ".js")
mimetypes.add_type("text/css", ".css")

# Built by ./start.sh or start.bat, maybe after this import, so don't insist it exists yet.
app.mount("/fonts", StaticFiles(directory=FRONTEND / "public" / "fonts", check_dir=False))
app.mount("/", StaticFiles(directory=PAGES, check_dir=False))
