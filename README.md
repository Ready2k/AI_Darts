# Big Stage Darts

A TV-style darts show for your own dartboard, with automatic scoring.

Big Stage Darts follows every dart you throw at a real dartboard, runs a full multi-mode game engine, and presents it through a **cinematic, broadcast-style React UI** — complete with AI opponents, walk-ons, live stats, and audio commentary. Three cameras watch the board, and [Autodarts](https://autodarts.com/downloads) reads the darts: that is the setup we play with and recommend. There is also an experimental detection engine of our own.

**Setting it up?** The [getting started guide](docs/getting-started.md) covers what to buy (no 3D printer needed), how it fits together and the first run.

**Ready to play?** Read the [player manual](docs/player-manual.md): your first game, the rules of every game, phones, characters and cups, with pictures.

![A match in the broadcast view](docs/manual/broadcast.webp)

| Pick a game | Scoreboard |
|---|---|
| ![The Play screen](docs/manual/play.webp) | ![The scoreboard](docs/manual/scoreboard.webp) |
| **Play with phones** | **Build your player** |
| ![The phone lobby](docs/manual/phone-lobby.webp) | ![The character creator](docs/manual/character-creator.webp) |

---

## Features

### 🎯 Our own detection engine (experimental)
Autodarts calibrates the cameras better than this does, so use Autodarts to play. This is for tinkering, or for going without it.

- **Three USB cameras** fused into a single **canonical board space** (a 500×500 board image where every camera's pixels are mapped through a homography), so scoring is perspective-correct.
- **Line-based tip localisation** — each camera's dart is fit to a shaft line, warped into board space, and the intersection of all cameras' lines is the true tip. Because a flight sits ~10 cm off the board plane, false "flight-end" points scatter and are rejected, while the real tip is pinpoint.
- **Multi-dart tracker** with layered anti-phantom gates: cross-camera consensus, scene-settle, contamination (arm-in-frame) rejection, and multi-camera confirmation. Darts thrown in quick succession are each scored independently.
- **Automatic board-clear detection** — recognises when you pull the darts and resets for the next visit, even through arm motion.
- **Live corrections**: undo a misread (`U`), correct any dart of the last two visits by clicking where it really landed, even after the turn has passed, recapture the background (`R`), or set the bull reference (`B`).
- **Confidence badges** flag low-certainty reads. A **missing-dart review modal** also exists, but its automatic trigger is switched off (`REVIEW_SHORT_VISITS` in `src/detect.py`).

### 🕹️ Game modes
A shared engine powers eleven modes, each with its own scoreboard and cinematic theme:

| Mode | Description |
|---|---|
| **X01** | 301 / 501 / 701. Check-in *straight / double / master*, double-out, legs & sets, bust handling, 3-dart averages, and a checkout solver that suggests a throwable finish (e.g. `T20 T20 DBull`). |
| **Cricket** | Open and close 20→15 + bull, score on opponents' open numbers. |
| **Around the Clock** | Race through 1→20 (and bull) in order. |
| **Shanghai** | Hit single/double/treble of the round's number; a "Shanghai" wins instantly. |
| **Count Up** | Pure points race over a set number of rounds. |
| **Killer** | Claim a number via a pre-game **spin-the-wheel**, arm yourself (Standard = 3 marks on your number, Hard = your double), then knock out rivals' lives. Hit your own number to win lives back. |
| **Halve It** | Score on each round's task or your total is halved. |
| **Gotcha** | Race to an exact target score. |
| **Baseball** | Nine innings; hit the inning's number to score runs. |
| **Bob's 27** | Doubles practice from a starting score of 27. |
| **Scram** | Two players: a blocker closes numbers while the scorer scores on what is left. |

### 🤖 AI opponents
Play any mode against the computer at three skill levels, modelled with realistic Gaussian throw spread:

| Level | Spread (σ) | Behaviour |
|---|---|---|
| **Beginner** | 45 mm | Frequent misses into neighbouring beds |
| **Semi Pro** | 15 mm | Consistent 20s, occasional trebles |
| **Pro** | 6 mm | Hits trebles regularly, not flawlessly |

The AI picks mode-appropriate targets (checkout solver for X01, close-then-score for Cricket, treble-the-round for Shanghai, arm-then-attack for Killer, …).

### 📱 Play with phones
- Friends on the same Wi-Fi scan a code on the main screen and join in their phone's browser. Nothing to install.
- On your own you play the computer; when someone joins you can play each other. Any game can be picked, started and rematched from a phone.
- The phone shows your score, your finish and your stats, and is where you **dress your player**. The full show stays on the main screen.
- Send **cheers and jibes** that pop up on the main screen and are read aloud (you can switch that off), and fix a misread dart without walking to the computer.

### 🎬 Cinematic broadcast mode
- **Walk-ons**: eleven entrances and ten tunes to choose from, called by the announcer, for every player.
- **Four arenas**, from the front room to the big stage, with a crowd that follows the game, and celebrations for a leg, a set and the match.
- Flanking **caricature art** for every player.
- **Character creator**: build your own player from heads, hair, hats, clothes, hands, props and darts. Your own flights show up in the board too.
- Characters **react** to 180s, busts and missed doubles, come in **three drawing styles**, and wear **special gear** you earn by playing.
- Themed, mode-specific **rules cards**, accent colours, emblems, and confetti palettes.
- Live **throw animations**, target highlighting on the board, dedicated Cricket & Killer lower-thirds.
- **Audio**: a caller who reads out scores and finishes, a commentator who backs
  the players (Kokoro or browser speech, plus optional
  `say` or `espeak` backend prompts), event sound effects, and X01 "180!" / ton calls.
- Pick the scoreboard or the broadcast view for any game, and switch mid-match; a fully scripted demo final is available with no cameras needed.

### 📊 Stats & history
- **The Gaffer**, your coach: picks four drills from your own darts, lights up the target, talks you through it and learns from how each drill went. Works from your phone too.
- **Stats for nerds**: a heatmap of where your darts really land, the spot on the board you should aim at, your finishing routes and doubles, and your best and worst throws.
- **3-dart average** chart, per-match history, and a cross-match **leaderboard** (wins, win-rate, average).
- **Tour**: a career for each player against the computer, from the front room through the pub and the leisure centre to the world final, with a ranking to climb.
- Single-elimination **cups** for 2 or more players, with matching **team kits**.

### 🔌 Pluggable detection source
- Uses the **Autodarts** local board manager by default. Switch to our **native CV engine** in Settings or with the `DETECTION_SOURCE` env var — the game engine, UI, and cinematic layer are identical either way.
- Board-manager status (connected / take-out in progress / stuck) is surfaced live in the UI.

### 🛠️ Calibration & alignment
- **Auto-detect** fits the board boundary as a perspective-aware ellipse and snaps the alignment mesh to it — you only rotate to line up the numbers.
- Manual 4-handle drag alignment and optional checkerboard intrinsic calibration are also supported.

---

## Getting started

The [getting started guide](docs/getting-started.md) takes you through the hardware and the
install step by step. This is the short version.

### Prerequisites
- Python 3.11 or newer, with the packages in `requirements.txt`
- Node.js 22.12 or newer, with npm (for the frontend)
- macOS, Windows (new, with Autodarts), or Linux with optional `espeak-ng`/`espeak` for backend audio prompts
- 3 USB cameras, such as OV9732 modules with a 100° lens, and Autodarts to read them

### Run the web app

```bash
git clone https://github.com/Ready2k/big-stage-darts.git && cd big-stage-darts
python3 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
./start.sh
```

This checks the cameras, then starts the FastAPI backend and the Vite frontend:

- **Frontend UI**: `http://localhost:5173` ← open this
- **Backend API**: `http://localhost:8000`

Stop everything with `Ctrl+C` or `./stop.sh`.

**On Windows**, run `start.bat` after the `git clone`. It sets up Python's packages by itself,
and `stop.bat` stops everything. It skips the camera check: Autodarts reads the darts there.

The backend has no login. It listens only on this computer and refuses requests
from web pages that aren't served from it, so open the UI on the same machine.
Phones use a separate, much smaller server (below).

#### Play with phones

1. On the computer, choose **Play**, then **Play with phones**. If macOS or Windows asks
   whether Python may accept incoming connections, choose **Allow**.
2. On each phone, join the same Wi-Fi and point the camera at the code. (Or type the
   address and code shown under it.)
3. Pick who's playing and a game on a phone, then press **Start**.

If a phone can't open the page, check it isn't on mobile data or a guest network
(many routers keep guests apart from everything else), and that the Mac's firewall
allows Python under System Settings › Network › Firewall. On Windows, the Wi-Fi must be set
to **Private network** and Python allowed through Windows Firewall.

Phones connect on port 8765 (`DARTS_PHONE_PORT` changes it), only between opening the
lobby and choosing **Close to phones**, and only with the code. They can play, but
can't reach the cameras, settings or shutdown. The connection isn't encrypted, so use
it on a network you trust. If the code shows the wrong address, for example because of
a VPN, set the right one with `DARTS_PHONE_HOST=192.168.1.20 ./start.sh`.

#### Low-power devices

The scoring loop reads the latest frame from each camera about 30 times a second.
The diagnostic MJPEG feed is rendered at most 15 times a second, and only while
someone is viewing it. To lower the preview rate without changing scoring:

```bash
DARTS_STREAM_FPS=10 ./start.sh --production
```

The natural match callers are the default. Their voice model (about 90 MB) is
downloaded once. Choosing one of the computer's own voices in Settings avoids
loading it, which is the
lighter option when the browser also runs on the low-power host. The
`--production` launcher builds the optimized frontend and serves its static build
instead of keeping Vite's development transforms and hot-reload watcher active.

#### Run manually (two terminals)

```bash
python3 src/server.py          # backend on :8000 (run from the repo root)
cd frontend && npm run dev     # frontend on :5173
cd frontend && npm run build:phone   # the page phones open (start.sh does this)
```

#### Choose what reads the darts

Autodarts is the default. These variables override what is chosen in Settings; use
`DETECTION_SOURCE=native` for our own engine.

```bash
DETECTION_SOURCE=autodarts AUTODARTS_URL=ws://localhost:3180/api/events python3 src/server.py
```

To develop without any hardware, replay a scripted game on `:3180`:

```bash
python3 src/mock_autodarts.py
```

### Web UI screens
**Play** (pick a game, players and rules) · **Match** (scoreboard or broadcast view, undo, click-to-correct, rematch) · **Tour** (a career against the computer) · **Cups** (knockouts) · **Stats** (averages, leaderboard, recent matches) · **Coach** (practice drills for each player) · **Settings** (match view, caller, detection source, camera line-up).

---

## Project structure

```
darts/
├── src/                # Application code (FastAPI backend, CV pipeline, game engine)
├── tests/              # Test suite (run from the repo root)
├── scripts/            # Standalone utilities (camera checks, checkerboard generator)
├── docs/               # Getting started guide, player manual and its screenshots, printable checkerboard PDFs
├── frontend/           # React 19 + Vite + Tailwind web UI
├── start.sh / stop.sh  # Launchers (start.bat / stop.bat on Windows)
└── *.json              # Runtime state (alignment, history, config)
```

Run everything from the repo root so state files resolve correctly. See [CLAUDE.md](CLAUDE.md) for a deep dive into the detection pipeline, scoring engine, and tuning constants.

## Architecture
- **Backend**: Python FastAPI server. Detection runs in a background thread that owns the cameras and the scoring state machine, streaming annotated MJPEG and pushing game state to the UI over a WebSocket. The game engine (X01 + alternative modes), checkout solver, AI, stats, and persistence all live here.
- **Frontend**: React 19 + Vite + Tailwind CSS single-page app, with a WebSocket-driven live scoreboard and the cinematic broadcast layer.

## Tests

```bash
python3 tests/test_game.py               # X01 engine + checkout + hit detail
python3 tests/test_games.py              # Cricket / ATC / Shanghai / Killer and the other modes + AI
python3 tests/test_autocal.py            # ellipse auto-calibration
python3 tests/test_consensus.py          # multi-dart cross-camera clustering
python3 tests/test_line_tips.py          # shaft-line tip localisation
python3 tests/test_autodarts_adapter.py  # Autodarts adapter parsing
python3 tests/test_capture_background.py # empty-board capture
python3 tests/test_server_security.py    # API access and input checks (needs httpx)
python3 tests/test_party.py              # phone multiplayer: joining, permissions, jibes (needs httpx)
python3 tests/test_replay_state.py       # state-machine replay (needs debug_recordings/)
python3 tests/test_board_clear.py        # board-clear detection (needs debug_recordings/)
```

## Logging
Each run mirrors stdout **and** stderr to a timestamped `logs/darts_<timestamp>.log` (with `darts.log` symlinked to the latest), pruned to the most recent 10 sessions — handy for troubleshooting a session after the fact.
