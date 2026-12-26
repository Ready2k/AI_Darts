# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Overview

The app is called **Big Stage Darts** (until 2026-12-25 it was DARTS.AI, then Chalky AI for a few hours, and the old launcher said DartTrack AI). The GitHub repository was renamed too, from `AI_Darts` to `Ready2k/big-stage-darts`; old links redirect only as long as no new repository takes the old name. Nothing else changed: James's local folder (`darts`), `DARTS_*` variables, log names and localStorage keys (`darts.personas`, `darts_tts`) keep their old names so nobody loses saved settings or characters.

Darts scoring system using 3 USB cameras (indices 0, 1, 2) and computer vision. Two UIs exist: a legacy OpenCV GUI and a web UI (FastAPI backend + React frontend).

## Repository layout

All application Python lives in **`src/`** (a flat module set — `import detect`, `import game`, … all resolve because entry points run as `python3 src/<x>.py`, putting `src/` on `sys.path`). Run **everything from the repo root** so CWD-relative state files (`alignment.json`, `match_history.json`, `server_config.json`, `logs/`, …) resolve to the root.

| Dir | Contents |
|---|---|
| `src/` | Application code: `server.py`, `party.py`, `request_guard.py`, `detect.py`, `game.py`, `games.py`, `dartboard.py`, `align.py`, `menu.py`, `gui.py`, etc. |
| `tests/` | Test suite. Each test prepends `../src` to `sys.path`; run from root as `python3 tests/test_x.py`. |
| `scripts/` | Standalone utilities not imported by the app: `check_cameras.sh`, `reactivate_cameras.sh`, `generate_checkerboard.py`, `fix_rotation.py`, `make_caller_pack.py`, `make_crowd.py`. |
| `docs/` | `getting-started.md` (hardware to buy, install, first run), `player-manual.md` (for players, not developers) with its screenshots in `manual/`, and printable checkerboard PDFs. |
| `frontend/` | React 19 + Vite web UI. |
| repo root | `start.sh` / `stop.sh` entry points (`start.bat` / `stop.bat` on Windows), `README`/`LICENSE`/`CLAUDE.md`, and runtime state/config JSON. |

## Commands

```bash
# Web UI — the primary path (start.sh runs the camera check, backend, frontend)
./start.sh                               # check cameras → phone pages built → backend :8000 + frontend :5173
                                         # (runs `npm install` first when package-lock.json is newer)
./start.sh --production                  # same, but serve an optimised frontend build
start.bat / stop.bat                     # the same on Windows (see "Windows" below)
./stop.sh                                # stop all app processes (SIGTERM, then SIGKILL after 8s)

# Web UI manual (two terminals)
python3 src/server.py                    # FastAPI backend on :8000 (run from repo root)
cd frontend && npm run dev               # Vite dev server on :5173
cd frontend && npm run build
cd frontend && npm run build:phone       # the page phones open → frontend/dist-phone (served by party.py)
cd frontend && npm run lint

# Legacy launchers. Their Detect and Align buttons do nothing: detect.main() and
# align.main() are empty since those moved to the web UI. Use the web UI instead.
python3 src/menu.py                      # OpenCV menu
python3 src/gui.py                       # CustomTkinter menu (needs `customtkinter`)

# Tests (run from repo root)
python3 tests/test_game.py               # X01 engine + checkout + hit detail + check-in
python3 tests/test_games.py              # every non-X01 mode + AI targeting + master-in
python3 tests/test_corrections.py        # correcting any recent dart, in every mode and with Autodarts
python3 tests/test_throws.py             # every dart kept; a match can be rebuilt from its record
python3 tests/test_player_stats.py       # detailed stats, against a made-up player whose aim is known
python3 tests/test_coach.py              # practice drills, and what the coach picks for made-up players
python3 tests/test_autocal.py            # ellipse auto-calibration
python3 tests/test_consensus.py          # multi-dart cross-camera tip clustering
python3 tests/test_line_tips.py          # shaft-line intersection tip localisation
python3 tests/test_autodarts_adapter.py  # Autodarts adapter notation + event parsing
python3 tests/test_capture_background.py # background averages distinct frames; stop/stall handling
python3 tests/test_server_security.py    # origin/host checks, shutdown, input validation (needs `httpx`)
python3 tests/test_party.py              # phone multiplayer: joining, permissions, each phone route (needs `httpx`)
python tests/test_windows_start.py       # Windows only: start, play, phones, stop (GitHub runs it)
bash tests/test_check_cameras.sh         # start-up camera check, with made-up camera lists
node tests/test_caller.mjs                # what the caller says; recordings match the wording
node tests/test_crowd.mjs                 # the crowd's reactions; arenas, entrances and tunes all exist
python3 tests/test_replay_state.py       # state-machine replay harness (needs debug_recordings/)
python3 tests/test_board_clear.py        # board-clear detection logic (needs debug_recordings/)
```

Dependencies (`requirements.txt`): `opencv-python`, `numpy`, `fastapi`, `uvicorn`, `websockets` (needed both for the game-state WebSocket and the Autodarts adapter). Backend score announcements use `say` (macOS) or `espeak-ng`/`espeak` (Linux) if present (`platform_speech.py`). The two replay tests fail with `FileNotFoundError` unless their recordings are in `debug_recordings/`, which is not in git.

## Architecture

### Coordinate system

Detection works in a **canonical board space**: a 500×500px image where the centre (250, 250) is the bullseye and radius 220px = the double-out ring (170mm). All homographies map camera pixels → this canonical space for scoring.

### Pipeline

1. **Calibration** (`calibrate.py`) — optional one-time step, saves `calibration.npz` (intrinsic + extrinsic camera parameters). Nothing in detection reads it at present
2. **Alignment** (`align.py`) — required before detection. User drags 4 diamond handles (top/right/bottom/left = Seg 20/6/3/11 outer doubles) to fit the board mesh on each camera. Saves homographies to `alignment.json`. Diamond layout (not a cross) prevents degenerate homographies where 3 points share the same canonical y. **Auto-detect** (`A` key / web button → `auto_calibrate.py`) fits the board boundary as an ellipse (perspective-aware) and snaps the handles to it; the user then only rotates to line up the numbers (ellipse fixes position/size/perspective but not rotation). `test_autocal.py` covers it.
3. **Detection** (`detect.py`) — background subtraction loop:
   - Cameras warm up (2s sleep + 30 discarded frames per camera) before background capture to let auto-exposure/AWB settle
   - `capture_background()` averages 20 distinct frames per camera (`R` recapture skips the warm-up). "Distinct" relies on `CameraReader.get_frame()` returning the *same array object* until a new frame arrives, so never make it return a copy, and treat its frames as read-only. The board ROI mask comes from `roi_from_homography()` (inverse-warps a canonical disc of 1.2× the double ring through the alignment homography — deterministic); `detect_board_roi()` (HoughCircles) is only the fallback when no alignment exists
   - Contour detection diffs against the **empty board** (`backgrounds`, lighting-healed while empty; `bg_detect` tracks it). All darts on the board are visible at once; flight-end/contamination phantoms are filtered by the downstream gates (tightness + multi-camera agreement + consecutive-consensus), **not** by absorbing scored darts into the reference — absorbing created detection *blind spots* around already-scored darts, so a nearby dart was seen by too few cameras and got missed.
   - Per frame: `absdiff` vs `bg_detect` → threshold → morphology → contour filtering by area + aspect ratio
   - `line_tips.find_tips_by_lines()` intersects the cameras' warped shaft lines to get one tip per dart (see *Line-based tip localisation*) — since dart flights are ~10cm above the board, only the true tip (at board-plane z=0) projects to consistent canonical coords across cameras; the flight end scatters
   - Each tip comes with a **spread** (how far the cameras' lines miss each other). Loose tips are rejected as flight-end/noise coincidences. The limit depends on camera count: `CLUSTER_TIGHT_3CAM` for 3 cameras (looser, since alignment error grows toward the board edges), `CLUSTER_TIGHT` for 2. Two lines always meet exactly, so spread says nothing about a 2-camera read; `dart_confidence()` therefore grades by camera count (3 = confirmed, 2 = provisional). `find_consensus_tips()` (endpoint clustering) is the previous method, now used only by `test_consensus.py`
   - **Multi-target tracker** (replaces the old `watching → stabilising` state machine): each frame, every cluster that is *new* (not within `CANONICAL_MATCH` of an already-scored dart) **and seen by ≥`MIN_CAMS_TO_TRIGGER` cameras** is matched to a `pending` candidate (a lone single-camera blip never starts one); a pending is scored once it has persisted `CONFIRM_FRAMES` frames with a **consecutive** run of ≥`CONFIRM_CONSENSUS_FRAMES` multi-camera frames (`consensus` is a streak that resets to 0 on any 1-camera / unseen frame — a cumulative count let a persistent edge artifact that was only *occasionally* multi-camera crawl to a score after sitting ~100 frames). One dart is committed per frame, re-checking turn-over before the next, so darts thrown in quick succession are each scored independently. The visit ends (3 darts, bust, or finished leg) → `all_done` until the board clears.
   - **Camera-agreement requirement**: a dart is only committed if it has been seen tightly by ≥`CONFIRM_MIN_CAMS` cameras (2: one camera on this rig intermittently misses a plainly visible dart, so requiring all 3 dropped real darts) **and** still has multi-camera support on the confirming frame (`cur_cams ≥ MIN_CAMS_TO_TRIGGER`). A real static dart is seen every frame; a flight-end phantom's agreement flickers.
   - **Anti-phantom scene-settle gate**: a dart is only *committed* while the scene is **settled** (frame-to-frame `max_fg` change < `FG_SETTLE_DELTA` for `FG_STABLE_FRAMES` frames — i.e. the dart has landed and the arm/motion is gone). A transient blob from an incoming dart or arm wash spikes fg and so can't confirm mid-motion. Plus the `recent_arrival` (fg-rose) gate and the in-board scoring check.
   - **Contamination gate**: the scene-settle test alone is fooled by an arm held momentarily still (high fg, low frame-to-frame delta → "settled"). A real settled board shows only a few blobs per camera (≈ one per dart); a hand/arm reaching in shatters into many contours. So a dart is **also** only committed while **no camera shows more than `MAX_SCORE_CONTOURS` blobs** (`scene_clean`, logged as `clean` in the `fg` telemetry). The pending persists across the contamination and scores once the arm clears, so a real dart is delayed, never lost. (This is what was missing when a phantom `Double 14` scored at the moment one camera saw 24 contours from the throwing arm.)
   - **Confirmation tie-break**: when several pendings are ready in one frame, the most *trustworthy* is committed first — sorted by **tightest spread, then most cameras, then persistence** — *not* by longest-lived (`seen`). A lingering edge artifact accumulates a high `seen` while a freshly-landed real dart has a low one, so the old `-seen` sort let the stale phantom win.
   - Pendings unseen for `PENDING_GRACE_FRAMES` frames are forgotten (flicker / arm motion)
   - **Board-clear** (`all_done` → next visit): the darts-in fg level is measured on the first settled `all_done` frame. The board is clear once an arm has been seen reaching in (`max_fg` > darts-in × `COLLECT_SPIKE_FACTOR`, or a contour storm) **and** fg then settles below darts-in × `COLLECT_DROP_FRACTION`; or simply when `max_fg < EMPTY_FG`. This must hold for `ABSENT_SECS`. The test is relative because a small camera shift can leave an *empty* board reading above any absolute threshold.
   - **Short visits** (1–2 darts, then collected) can pause for review, but `REVIEW_SHORT_VISITS` is off, so with the native engine the review modal only appears via the debug button/API.
   - Background healing: while the board is empty (`watching`/`all_done`), live grayscale frames are blended into the uint8 background reference (α=0.05, via `cv2.addWeighted`) to compensate for lighting drift
   - Runtime keys (web or legacy): `B` set bull reference · `U` undo last dart (misread correction) · `N` new game · `R` recapture background
   - Dart tips are kept as sub-pixel floats through the consensus/perspective math

### Scoring & game engine (`dartboard.py`, `game.py`, `checkout.py`)

- `dartboard.score_detail(x_mm, y_mm)` → a `Hit(points, label, ring, segment, multiplier)`; `ring` ∈ {INNER_BULL, OUTER_BULL, DOUBLE, TRIPLE, SINGLE, MISS}. `score_at()` still returns the `(points, label)` tuple for back-compat. `is_double(hit)` (DOUBLE or INNER_BULL) drives double-in/out.
- `game.X01Game` is the X01 engine: 301/501/701, 3-dart visits, bust (revert visit), multiple players, legs/sets, 3-dart averages, `undo()` (snapshot stack), and `to_dict()` for the web UI. Check-in is set via `check_in` ∈ {`straight`, `double`, `master`} (`master` opens on a double **or** treble; `is_master()`/`is_triple()` live in `dartboard.py`); the legacy `double_in=True` flag still maps to `check_in="double"`. `double_out` controls the finish. Driven by `record_hit(hit, position)` where `position` is the optional board-mm coord. Misread darts are fixed through `corrections.py` (see *Correcting a dart*). Finished matches are appended to `match_history.json` via `history.save_match()` (called by `server._watch_game()` when a game finishes; the file is replaced atomically).
- **Match format** — the setup screens offer one game, best of 3 or best of 5 for every mode (`LENGTHS` in `config/games.js`; cups are always one leg) and, when that is more than one leg, sets (`SETS`: none, best of 3 or 5; `sets_to_win` stays 1 for one game), converted to `legs_to_win` via `ceil(N/2)` (so Best of 3 → first to 2 legs, Best of 5 → first to 3 legs). The backend `_win_leg()` checks `p.legs >= legs_to_win`; once a player crosses that threshold, their `sets` increments and all players' `legs` reset to 0 for the next set. If `p.sets >= sets_to_win`, the match ends. The other modes do the same in `BaseGame._finish_leg()`: a mode only plays one leg and sets `winner`, and `_init_players()` must reset everything a leg changes, because it runs again for each one (Killer keeps its numbers; in Scram the leg's starter blocks first). Use `last_thrower` for whose visit just ended, not the player before `current`: after a leg they can differ.
- **Correcting a dart** (`corrections.py`, a mixin for every engine): each undo snapshot also holds the dart that followed it, so `correct_dart(seq, hit, position)` goes back to before that dart and replays everything after it (`hit=None` takes the dart away). `seq` is the dart's `dart_seq`. `to_dict()["visits"]` lists the darts that can be picked: the last two visits by people, so a misread can still be fixed after the turn has passed or the computer has thrown. Replay rules: darts left in a visit that now busts are dropped; a visit that no longer busts carries on, unless someone has thrown since; later darts go if the leg or the thrower changes. Anything a mode changes outside `Player` must be in its `_undo_also` (or `_snapshot()`), or undo and corrections will be wrong. A finished match can't be corrected from the UI, because it is already saved.
- **Every dart is kept** (`throws.py`, for the detailed stats and the coach; the file's docstring has the format). `_push_undo()` lists each dart in `game.throws` with the thrower's score before it, so dart n is always `throws[n - 1]` and undo and corrections need nothing extra. `server._watch_game()` writes `throws/<id>.json` after every change, also for games that are abandoned. Darts a person placed are marked `by` (`corrected`/`clicked`): use what they hit, but not their position, for accuracy. Nothing says what a player aimed at; that has to be inferred. `match_history.json` has no darts, so detailed stats only cover games since this was added.
- **Detailed stats** (`player_stats.py` → `GET /api/stats/players`, `GET /api/stats/player?name=&matches=`; `screens/NerdStats.jsx`, the second tab of Stats). All sums are in Python, the screen only draws. `infer_aim()` guesses each dart's target from the score it was thrown at and where it landed (99% right for a simulated player with a 25 mm miss; darts at treble 18 or 17 as a scoring choice are read as wide 20s and 19s, or unknown). Misses at trebles and doubles are kept as a list of offsets and moved to any other spot, which gives the "where to aim" map and the chance of each finishing route without a model of the throw. A player is their name.
- **Coach**, called The Gaffer on screen (`COACH_NAME`; the menu tab and the code say coach) (`coach.py` picks, `practice.py` plays; `GET /api/coach`, `/api/coach/players`, `POST /api/coach/start|next`; phones have `/api/practice*`). Each drill is a `PracticeGame` (mode `Practice`) run as `detect.GAME`, so both detection engines, corrections and `throws/` work unchanged. It's never saved as a match (`_watch_game` checks `coach.practising()`), it can still be corrected when finished, and it doesn't touch `GAME_CONFIG`. Practice darts record their `aim`, and the record a `practice` entry with the drill and its `result`: that is all the coach remembers, so there is no coach file to keep in step. Today's session is held in memory, so a restart plans a new one. Rules that are easy to break: a target rests after being beaten twice or missed three times (`resting()`); a new aim is dropped after two failures; the promised gain is measured on darts that weren't used to pick the spot (`gain_from_moving()`), otherwise few darts promise far too much; once someone has practised a new aim, their match darts at trebles no longer say how they miss (`player_stats.telling()`), or the coach would chase its own advice.
- **Alternative game modes** (`games.py`): `CricketGame`, `AroundTheClockGame`, `ShanghaiGame`, `CountUpGame`, `KillerGame`, `HalveItGame`, `GotchaGame` (race to an exact score; `start_score` is the target), `BaseballGame`, `Bobs27Game`, `ScramGame` (strictly 2 players) all subclass `BaseGame`, which shares the X01-compatible interface (`record_hit`, `to_dict`, `undo`, `enter_review`/`confirm_review`, `.player`, `.over`, `.winner`, `.checkout_hint()`→None). `games.create_game(mode, players, rounds=…, lives=…, legs_to_win=…)` is the factory; it returns `None` for X01 modes so the caller falls back to `X01Game`. Killer arming is configurable via `arm_mode` ∈ {`marks` (Standard — 3 marks on your own number), `double` (Hard — your own double)}, surfaced in `to_dict()` as `arm_mode` and selected in the setup UI as Standard/Hard. Once armed, your own number heals you, up to the starting lives. Players draw numbers on a pre-game wheel (`KillerSpin.jsx`, the `spin` phase after the rules card): the server picks each one (`spin_number()`, through `/api/game/killer/spin` or a phone's `/api/spin`), marks it `state.spun`, and refuses once a dart is thrown; the screens only turn the wheel (`useWheel.js`, `Wheel.jsx`) to it. `to_dict()` carries `mode`, `mode_label`, and per-player `state` (cricket marks, ATC target, Killer number/lives/killer/out/arm, …) so the same scoreboard + cinematic UI render every mode. `BaseGame._visit_should_end()` lets a mode end a visit early; `KillerGame._advance_player` skips eliminated players. Covered by `tests/test_games.py`.
- **AI opponents across modes** (`ai.py`): `decide_target_label(game)` switches on `game.mode` to pick a sensible throw (Cricket: close own numbers high-first then score on opponents' open; ATC: current target; Shanghai: treble the round number; Count Up: T20; Killer: arm on own treble (own double in Hard), then treble the strongest alive foe, healing first on the last life; X01: checkout solver). `decide_target()` maps the label to ideal mm coords, then `execute_ai_throw` adds per-level Gaussian spread.
- `checkout.suggest(score, darts_left, double_out)` returns a finishing path (e.g. `["T20","T20","DBull"]`) or `None`: the fewest darts, then the least awkward ones.
- `tests/test_game.py` covers the engine, checkout solver, and hit detail.

### Web UI vs. legacy GUI

- **Legacy** (`menu.py`, `gui.py`): launcher windows only. Detection and alignment no longer have a standalone window; they run through the web UI
- **Web UI** (`server.py` + `frontend/`): FastAPI streams MJPEG via `StreamingResponse`; frontend `StreamViewer` renders the stream and POSTs mouse/keyboard events back to `/api/event/{detect|align}`. The backend stores events in `ALIGN_EVENTS` / `detect.DETECT_EVENTS` lists that the detection worker drains each loop iteration. The server validates events and caps each queue at `MAX_QUEUED_EVENTS`. Frontend is React 19 + Tailwind CSS v4 + Vite.
- **Detection runs in a background thread, decoupled from the stream.** `detect._run_detection()` owns the cameras + scoring state machine and publishes the latest annotated JPEG to `detect._latest_jpeg` (rendered only while someone is viewing or a debug recording is running, at most `DARTS_STREAM_FPS`, default 15); `detect.stream_frames()` is a thin generator that calls `start_detection()` and just serves that frame. Leaving the match screen only detaches a viewer — detection keeps running, so darts still score while you're on another screen and the background is **captured once** (no re-capture/poisoning on remount). Cameras are exclusive and shared with the camera dialogs in Settings, so `/api/stream/{align,check}` call `detect.stop_detection()` to take the hardware; detection restarts when the match screen is reopened. `stop_detection()` also runs on FastAPI lifespan shutdown.
- **Game state** is pushed to the React scoreboard over a WebSocket (`/ws/game`) — no client polling. `server.GameHub` tracks clients; a single lifespan-managed watcher task diffs `current_state()` every 100 ms and broadcasts on change, so it catches both detect-thread scoring and REST mutations without cross-thread asyncio hazards. The frontend `useGame()` hook auto-reconnects.
- **Game control API** (REST): `POST /api/game/new` (`players[]`, `start_score`, `double_in`, `double_out`, `legs_to_win`, `sets_to_win`), `POST /api/game/undo`, `POST /api/game/correct` (`{x_mm, y_mm}` from a board click or `{remove: true}`, plus `seq` for which dart; the last one if left out), `GET /api/game` (fallback snapshot), `GET /api/history?limit=N` (default 20, at most 500). The shared `X01Game` lives at `detect.GAME` (guarded by `detect.GAME_LOCK`); `detect.game_state()` / `detect.new_game()` are the thread-safe accessors. `new_game()` ignores `None` and keeps the previous game's value for it, so send every rule that matters. The detection loop also paints a scoreboard strip into the MJPEG as a fallback.
- **Screens** (`frontend/src/screens/`; `App.jsx` is only the shell plus the throw-animation and score-call effects): **Play** (game picker + players + rules, prefilled from the last game), **Match** (full-window scoreboard for every mode), **Cups** (`tournament.py`), **Stats** (results: trend, averages chart, `leaderboard.py`, recent matches; and the detailed stats), **Coach** (pick a player, then their session; `Practice.jsx` fills the window during a drill, whatever the match view), **Settings** (match view, caller, detection source, camera line-up and check in dialogs, developer tools, stop server). The top menu lists all but Match, which fills the window. A match opens as the scoreboard or the broadcast view for *every* mode, following the saved choice.
- **Shared match logic**: `gameInfo.js` decides what each mode shows (panel score/sub-line, board targets, winner stats, `rematchPayload`) and `hooks/useBoardInput.js` handles undo, correcting a dart (`CorrectBar.jsx`) and click-to-score; both match views use them, so change modes there. `cinematic/BroadcastBoard.jsx` is the dartboard for matches (`onPick` gives board mm); `components/PlainBoard.jsx` is the still one for stats, in board mm, with the geometry in `boardMm.js`. `components/Winner.jsx` is the result screen for both views.
- **Opening `/api/stream/detect` is what starts our own detection**, so both match views mount that stream even when nobody needs to see it. Not when `cameras_present` is false: the worker would start, report cameras as present, then give up. With no cameras (or Autodarts disconnected) a click on the board scores through `/api/debug/simulate_hit`.
- **Look**: colours and fonts are `@theme` tokens in `index.css` (baize, panel, sisal, ink, treble…) plus `.btn`, `.btn-go`, `.field`. Cream (`sisal`) means "throwing now" or "selected"; red is the one main action. Fonts are self-hosted in `public/fonts`. The UI has no chart library; `stats.js` paints the heatmaps on a canvas.
- **Fitting the window**: the root font size grows with the window (`html` in `index.css`, from about 1440×800 up), so write sizes in rem, not px, or they stay small on a big screen. On a wide screen the match and drill boards, the broadcast stage (`.cin-stage`) and the score panels (`.score-panel`) are size containers: their contents use `cqw`/`cqh`, the space really left, never `100dvh` minus a guess, because the top buttons wrap onto a second line for long titles. `short:` is for small laptops (under about 740px high). Check changes at 1280×665 and 1440×790, which is what a browser leaves on a laptop, and with six players.
- **localStorage keys** (a phone only has `phoneSession`, `phoneName` and `earnedGear`): `lastSetup`, `lastCup`, `avatarMap`, `cinematicMode` (`1` = broadcast), `walkOns` (`full`/`short`/`off`), `commentary`, `callFinish`, `debugRecording`, `cinematicCamPos`, `artStyle`, `earnedGear`, plus the caller voice and custom characters.
- **Who may call the API** (`request_guard.py`): the server binds to 127.0.0.1 and has no login, so the risk is a web page open in a browser on the same machine. `RequestGuard` refuses any request or WebSocket whose `Host` or `Origin` isn't a loopback name (any port), and cross-site `<img>` loads without a loopback `Referer`. `POST /api/shutdown` additionally requires the caller to be this machine. Read request bodies with `server._json_object()` / `_finite()` so bad input is a 400; the detection and alignment loops end on an unhandled exception.

### Phone multiplayer (`party.py`, `frontend/src/phone/`)

Friends on the home Wi-Fi join from a phone's browser; the main screen keeps the cinematics and phones get short versions. An open session is called a *party*.

- **Two servers in one process.** The main API stays on 127.0.0.1 behind `RequestGuard`. `Party.open()` starts a second uvicorn on `0.0.0.0:8765` (`DARTS_PHONE_PORT`, or the next free of 10) in the same event loop, with its own FastAPI app that has only player routes. Never proxy the main API to phones: it has no login, and a proxied request looks local, which is what `/api/shutdown` trusts. `test_party.py` checks that every main route is closed to phones.
- **Joining**: the QR code is `http://<address>:<port>/#<code>`. `POST /api/join` swaps code + name for a token; later requests send it as `X-Phone-Token`, and `/ws` takes it as the first message and closes with 4001 when it isn't known (removed, or the party was closed). Ten wrong codes a minute lock joining. The name is the identity: rejoining with the same name brings back the character and stats, unless that name's phone is connected.
- **Permissions**: `rules.start` (`anyone`/`host`; the host is whoever joined first) covers picking, starting and rematches. Fixing a dart or ending a game takes the host or someone playing. Messages (`POST /api/jibe`, `cheer: true` for a supportive one) are open to everyone who joined, `rules.jibes` ∈ `spoken`/`shown`/`off`. The main screen sets the rules (`/api/party/*` on the main API).
- **State**: `add_to_main_state()` adds `party` (with the code) and `characters` to `/ws/game` only, not to `GET /api/game`; `phone_state()` is what phones get, without the code. `App.jsx` jumps to the match when `party.starts` goes up. All party state is touched only from the event loop, so its endpoints must stay `async def`.
- **Characters** made on phones are saved in `phone_players.json` and win over the main screen's choice for that name. The main screen pushes its own players' characters, drawing style and earned gear with `useDecor()`. `getAvatar()` finds them through `setGuests()` as `phone:<name>`.
- **Unattended main screen**: `handsFree` makes the rules card and the Killer spin carry on by themselves.
- **Before the first dart**: the main screen reports what it shows (`useIntroStage()` → `POST /api/game/intro`, `cards`/`spin`/null, plus `player`, whose walk-on it is) and phones get it as `party.intro` and `party.walking` (`PhoneIntro.jsx`). A phone's `POST /api/go` moves it on by raising `party.go`, which the main screen follows. With phones, Killer's wheel shows in the scoreboard view too. The computer waits while an intro is up, and during a set's celebration (stage `show`, which phones aren't told about) (`STATUS["ai_waits_until"]`). Don't use `paused` for that: board throws and take-outs missed while paused can make the first dart of a rematch go uncounted.
- **Phone page**: its own Vite build (`vite.phone.config.js`), without audio or Kokoro. Its code must not import `config/api.js`, whose addresses mean the main computer. Plain HTTP, so no wake lock, push or clipboard. Big moments wait 1.2 s (`useMoment.js`) so a phone doesn't spoil the main screen.
- **Trying it on one machine**: `DARTS_PHONE_HOST=127.0.0.2` plus `mock_autodarts.py` gives a full game with several browser windows. James played it for real on 2026-12-25 and it worked.

### Persistent state files

| File | Contents |
|---|---|
| `alignment.json` | Per-camera homography matrices (cam → canonical) |
| `calibration.npz` | Intrinsic + extrinsic camera parameters |
| `bull_reference.json` | Per-camera bull pixel coords (set with `B` key during detection) |
| `board_config.json` | `rotation_deg` offset (legacy — currently unused; board orientation is encoded in the alignment homographies) |
| `server_config.json` | Detection source + Autodarts URL (written by the Settings screen; env vars win) |
| `tournament.json` | Cup in progress (git-ignored) |
| `nemesis.json` | Win count that ramps up "The Machine" AI opponent (git-ignored) |
| `phone_players.json` | Characters made on phones, by player name (git-ignored) |
| `debug_recordings/` | One folder per match started with debug recording on (git-ignored) |
| `match_history.json` | Completed matches (winner, players, legs/sets, averages) |
| `throws/` | One file per match with every dart (git-ignored: personal records, public repo) |
| `logs/darts_<ts>.log` | Per-session log — `detect._setup_logging()` tees **both** stdout and stderr here. Installed at `server.py` import so it captures everything (incl. import-time crashes) regardless of launch path; idempotent. Each restart prunes old sessions to the newest `LOG_KEEP` (default 10). |
| `darts.log` | Symlink to the newest `logs/darts_<ts>.log` (stable name read by the debug-snapshot endpoint and humans). |

### Autodarts adapter (pluggable detection engine)

`autodarts_adapter.py` skins the **Autodarts local board manager** (`:3180` WebSocket) as the detection engine, feeding each dart event into `detect.GAME` so the frontend and cinematic UI work unchanged. The `DETECTION_SOURCE` env var switches between `native` (our CV) and `autodarts`. The WS message schema (`/api/events`) was captured live from board manager v1.0.7; `_parse_message()` is the only place that knows the wire format — everything downstream uses `notation_to_hit()` which is unit-tested in `tests/test_autodarts_adapter.py`.

The adapter publishes board-manager status (`connected`, last `event`, `awaiting_takeout`, and a `ts` that only advances when the state changes) into `detect.STATUS["autodarts"]`, which rides along on the game-state WS (`detect.game_state()` adds it) and is also in `GET /api/config`. The match screen's top bar renders it (`components/AutodartsStatus.jsx`, in both match views): a stuck board (e.g. stuck mid-takeout) shows the non-progressing state and, after ~12s, a red "Stuck? … · Ns" so a silent hang is visible. `Takeout finished` stays the latest event until the next throw, so the UI must treat it as *ready*; once it (or a reset) arrives, `dartsPulled()` in `gameInfo.js` clears the finished visit from the on-screen board. Take-outs and resets are printed to the session log. Only newly added throws are read, so a dart changed in Autodarts after it scored doesn't change here; players correct it in our UI.

To develop without a real board: `mock_autodarts.py` replays a scripted 501 game on `:3180` using the exact captured schema.

```bash
python3 src/mock_autodarts.py
DETECTION_SOURCE=autodarts AUTODARTS_URL=ws://localhost:3180/api/events python3 src/server.py
```

### Line-based tip localisation (`line_tips.py`)

Replaces dual-endpoint clustering. Each camera's dart contour is fit to a **shaft line**; the line is warped into canonical board space via the alignment homography. Because a homography maps lines to lines and maps the on-board tip pixel correctly (the flight end is ~10 cm off-plane and warps differently per camera), the **intersection of the warped shaft lines from all cameras is the true tip** — no endpoint ambiguity, no flight-end phantoms. Unit-tested in `tests/test_line_tips.py`.

### Replay rigs (`replay.py`, `replay_state.py`)

`replay_state.py` — the authoritative offline test harness. Feeds a `debug_recorder.py` recording through the **same** `detect.step_tracker` function the live loop calls, so the full scoring state machine (pending/confirm/bust/board-clear) can be reproduced and diagnosed without cameras. Frame rate caveat: recorder throttles to ~15 fps vs live ~30 fps, so per-frame counters advance at half rate.

`replay.py` — geometry-only replay: re-runs `detect_all_darts` + `find_tips_by_lines` on recorded frames to validate tip positions without the state machine.

```bash
python3 src/replay_state.py <recording_dir>   # full state-machine replay
python3 src/replay.py <recording_dir>         # geometry/tip validation only
```

### Cinematic game mode (`frontend/src/cinematic/`)

Broadcast-style overlay for live games driven entirely by WebSocket game state. Key files:
- `CinematicGame.jsx` — live game driver; maps `useGame()` state to the broadcast `pl` player shape, decides which scene of the show is on, and does throw animations
- `show.js`, `ShowStage.jsx`, `arena.js`, `rooms.js`, `hall.js`, `tunes.js`: walk-ons, celebrations, arenas and the crowd; see *The show* below
- `CinematicDemo.jsx` — canned scripted final (no live WS needed) for demos
- `broadcastParts.jsx` — shared presentational components: `WalkOnCard` (now only in the demo), `SideChar` (caricature flanking panels), lower-third score `Panel`, `WinReplay`, and the `cin-*` stylesheet
- `audio.js` — sound effects keyed by game event; see **Speech & TTS** below
- `modeThemes.js` — per-mode visual identity (accent colour, emblem, themed rules-card entrance, win-shot call, confetti palette). `CinematicGame` is mode-aware: walk-on for every player → two players face each other → a click-to-continue `RulesCard` (themed, mode-specific how-to-play) → match. The board highlights the active player's targets (`BroadcastBoard` `targets`/`targetColor`); Cricket, Killer and Baseball swap the score panels for `components/ModeBoard.jsx`. Win/elimination moments use themed big-calls + confetti; the X01-only 180/ton calls are suppressed in other modes (and the spoken visit-total in `App.jsx` is X01-only).

**The show.** Reworked on 2026-12-26, because announcements felt rushed: cards ran on fixed timers and the voice fell behind.

- `show.js` is a set of scripts (`walk`, `face`, `set`, `final`). Each step waits for the voice (`sound.speak()` resolves when a line has been said, skipped or cut; with the sound off it takes about as long as the line would), so never put a line on a timer. Starting another scene, `rest()` or `stop()` ends the running one at its next wait. Work with names is asked for early (`sound.ready()`) and waited for a few seconds at most.
- `ShowStage.jsx` draws it: a back canvas (the room and crowd, `arena.js`), up to two figures, a front canvas (confetti, lasers), captions. Everything is measured in a 1600×900 world that covers the window; captions are scaled to fit it instead. It stays mounted for the whole match as the background. The figures are moved by changing the element, not by React state.
- **Entrances** are in `ENTRANCES` and `MOVES` in `show.js`, and named in `config/walkons.js`. **Arenas** are named in `config/venues.js`, drawn in `rooms.js`, and listed in `src/venues.py` for the server. `POST /api/game/new` and the phones' setup take `venue`; it isn't carried over from the last game, and a cup is always on the big stage. `venueOf(game)` prefers `game.tour.venue`, which tour mode will set. `test_crowd.mjs` checks that the lists match.
- **The crowd** in a match is `hooks/useCrowd.js`, with the decisions in `crowdMood.js`. It draws at half the frame rate when calm.
- **Lengths**: full walk-ons for one or two players; short for more, for a rematch of the same players, or by the setting. A dart ends the introductions at once, and also ends a set's celebration. The match's celebration has no song when the computer wins.
- **Lights**: techno sweeps fast, but the screen as a whole must never flash (photosensitive epilepsy). Reduced motion turns off the hopping and the bloom, and slows the crowd and the lights.
- **Sounds are all our own**, since the repository is public: tunes are made in the browser from notes (`tunes.js`, in a worker), crowd sounds from the Kokoro voices by `scripts/make_crowd.py` (`public/hall/`). The four earlier mp3 files, whose origin wasn't recorded, are gone. Claude can't listen, so only levels and lengths were checked.
- A winner's name is chanted by four voices (`sound.voices()`), made while that player is throwing for the set; if they aren't ready, the chant is left out.

**Characters.** A persona (`config/avatars.js`) is a nickname, card colour, `theme` (the walk-on tune), `walkOn` (the entrance), catchphrase and a `look`. Characters saved before entrances existed have no `walkOn`; `walkOnOf()` gives them one to suit their tune. `draftOf()` is what is sent to or from a phone, so a new field goes there and in `party.clean_persona`. A look is a flat object with one option id per part and one hex colour per slot, all listed in `config/looks.js`; `art/Caricature.jsx` draws it (and `DartShape`, the player's own darts, which `BroadcastBoard` also uses via `d.look`). To add a part, add the option to `looks.js` and its drawing to `Caricature.jsx`. Each arm is a single curve from shoulder to wrist (`armsFor()`): the sleeve covers the first part of it and the hand continues its direction. Limbs are drawn behind the body and hands in front; keep it that way, since arms built from separate pieces looked stuck on. Give every outline the class `ink`: the flat drawing style hides them through it (`index.css`). The drawing style (comic ink, clean cut, arcade) is one setting for the whole app in `config/artStyle.js`; arcade draws the same SVG small onto a canvas. **Reactions**: `gameInfo.reactionTo(prev, game)` decides them (180 → `proud`, bust → `wince`, missed double → `sulk`, a leg or set → `celebrate`) and `hooks/useReaction.js` times them for both match views. **Earned gear** (`config/gear.js`): the crown, flames shirt and gold barrels stay locked in the creator until a human player on this browser earns them; `components/GearToast.jsx` announces it. Built-ins and already saved characters keep what they wear. **Team kits**: chosen in the cup setup, stored on each player in the tournament state (`players[].kit`), and put on with `wearKit(look, cupKit(game, name))`, so only cup ties show them. `components/PersonaEditor.jsx` is the creator. Custom characters live in this browser's localStorage (`darts.personas`) and are run through `cleanLook()` when read; ones saved before looks existed only name a built-in `variant` and get that character's look.

### Speech & TTS (`frontend/src/cinematic/`: `audio.js`, `voices.js`, `scoreSpeech.js`, `commentary.js`)

Everything is free and stays on this computer: no text goes to a voice service. (The Kokoro model itself is downloaded once from huggingface.co by the browser.)

- **Who speaks** (`voices.js`): the *caller* (scores, finishes, walk-ons), the *mate* (a contrasting voice for every remark about the darts), the *coach* (`useCoachVoice.js`; its lines hold numbers, so they aren't in the recordings and are made live), `fan:<n>` (somebody in the crowd) and `phone:<name>` (a steady voice per person). `DELIVERY` says how a line is performed; `deliveryForScore()` makes the energy follow the score. Pass `{ who, delivery }` to `sound.say()`.
- **Performance** (`shapeVoice.js`): Kokoro has no pitch or emotion control, so the finished samples are bent (pitch contour, held vowels at the end, `grip` to stop a shout trailing off), then go through `_voiceChain()` (a rumble filter and a light compressor). Keep it clean: an echo, a tanh loudness push (up to 15% distortion on a 180) and stronger bending were tried, and James said it sounded low quality. Change deliveries there, not with new recordings, except `speed`, which is part of the recording.
- **Recordings** (`public/voices/<voice>.{bin,json}`, about 870 lines each): making a line in the browser takes roughly twice its length (measured in a 4-core container, not on James's Mac), too slow for a score. `scripts/make_caller_pack.py` records every line without a name for the voices marked `pack: true`. **Run it again after changing wording in `scoreSpeech.js`/`showSpeech.js`/`commentary.js`, a `speed`, or `checkout.py`** (only new lines are recorded; `--all` does every one); `tests/test_caller.mjs` fails when a line is missing (the app still works, the line is just made live).
- **Lines with names** are made live by `kokoro.worker.js` (a worker, so the page doesn't stutter) and readied early with `sound.prepare()`: in the phones' lobby and at walk-on. Clips are kept in memory and IndexedDB (`darts_tts`). A line not ready in `PATIENCE` ms is skipped, or read by the computer's own voice if it is `priority`. So keep names out of lines that must be heard, or in a `<break>` segment of their own ("Sam." + "You require ninety-seven.").
- **Queue**: one line at a time; droppable lines expire after `ttl` (3 s default), `priority` ones never; `tag` replaces a waiting line with the same tag. `sound.remark()` is for the mate: it waits for the score and allows one remark a visit, first come first served, so effects that matter most must run first in `CinematicGame.jsx`.
- **SSML**: only `<break>` splits a line; the first `rate`/`pitch`/`emphasis` in a segment applies to all of it. Plain text plus a `delivery` is preferred.
- **Finishes** (`hooks/useFinishCall.js`, both match views): "Sam. You require ninety-seven. Triple nineteen, double twenty." as a visit starts, then the new route after each dart. Not for computer players; localStorage `callFinish`. It replaces the player's introduction. `checkout.py` picks routes by a cost per dart (favourite doubles, big trebles), since they're read aloud.
- **Support** (`support.js`, `hooks/useSupport.js`): encouragement for people, never the computer, by chance and never two visits running. The Commentary setting turns off every line from `commentary.js`.
- The default is `kokoro:bm_george` when nothing was ever picked; a voice picked in Settings before stays.

### AI player simulation (`ai.py`)

`execute_ai_throw(game, level)` adds Gaussian spread (σ configurable per `LEVEL_SPREAD` dict) to an ideal target coordinate and records the resulting hit. `ai_loop()` throws for AI players in live games in any mode; the board must be clear and the game not paused. Three levels: `Beginner` (σ=45 mm), `Semi Pro` (σ=15 mm), `Pro` (σ=6 mm).

### Detection tuning constants (top of `detect.py`)

`DIFF_THRESH`, `MIN_DART_AREA`, `MAX_DART_AREA`, `CAM_MIN_ASPECT`, `MIN_CAMS_TO_TRIGGER`, `CANONICAL_CLUSTER` (loose association radius), `CLUSTER_TIGHT` (confirmed clusters must agree within this — raise if real darts are dropped as "loose", lower if phantoms slip through), `CANONICAL_JUMP`, `CANONICAL_MATCH` — and the multi-dart tracker constants `CONFIRM_FRAMES` (frames a new dart must persist before scoring, ~0.25s), `CONFIRM_CONSENSUS_FRAMES` (of those, how many need ≥`MIN_CAMS_TO_TRIGGER` cameras), `PENDING_GRACE_FRAMES`, `FG_SETTLE_DELTA` + `FG_STABLE_FRAMES` (scene-settle anti-phantom gate), `MAX_SCORE_CONTOURS` (contamination gate — max blobs any camera may show while a score is committed; raise if real grouped darts are being held back, lower if arm-motion phantoms still slip through), `EMPTY_FG` + `COLLECT_SPIKE_FACTOR` + `COLLECT_DROP_FRACTION` (board-clear). Lower `CONFIRM_FRAMES` for faster scoring at the cost of more flicker sensitivity; raise `FG_STABLE_FRAMES` / lower `FG_SETTLE_DELTA` if motion phantoms still slip through. (`CLEAR_FRACTION`, `STABLE_SECS`, `CANDIDATE_GRACE`, `STABLE_FRAMES`, `CONSENSUS_FRAMES_TO_SCORE`, `POST_SCORE_SETTLE_SECS`, `FG_SETTLE_ALPHA` are legacy/unused after the multi-dart rewrite.)

## Getting started guide (`docs/getting-started.md`)

For people who buy the hardware and install the app for the first time. Update it when the install, `start.sh` or the camera screens change. James's rig, which it describes: three GXIVISION OV9732 100° cameras, bought-in printed holders, and a Target Corona Vision light ring. James plays with Autodarts and says our own camera calibration is nowhere near as good, so the guide and README recommend Autodarts and call our engine experimental. The cameras sit at 2, 6 and 10 o'clock (worked out from `alignment.json`). A fresh clone starts with `server_config.json` set to Autodarts and with James's `alignment.json`, so someone using our own cameras must line them up first. The camera indices are fixed at 0, 1, 2 in several modules, so a built-in webcam that takes one of them can't be skipped yet. `check_cameras.sh` looks for the name James's cameras report ("Autodarts DIY Cam") and otherwise counts external cameras; outside macOS it doesn't check. `tests/test_check_cameras.sh` covers it.

## Windows

Added 2026-12-25 so other people can use the app; James has no Windows computer. Tested only on GitHub's Windows machine (`.github/workflows/windows.yml`, on every pull request), never with a real board, phones or the firewall prompt. Autodarts reads the darts there; our own camera engine on Windows is out of scope and untried.

- `start.bat` only finds Python and makes `.venv`; `scripts/start_windows.py` does the rest (packages, phone pages, both servers, stopping). It starts everything with full paths, because that is how `ours()` recognises this copy's processes. Keep the two launchers in step: a new step in `start.sh` belongs there too. Batch files need CRLF line endings (`.gitattributes`).
- Things that differ there: text files default to cp1252, so pass `encoding="utf-8"` unless the text is plain ASCII (`json.dumps` is); a file that is open can't be replaced, so save through `files.replace_text()`; `SO_REUSEADDR` would share a port with another program (`Party._bind`); `.js` files can get the wrong type from the registry (`mimetypes` in `party.py`); no `darts.log` symlink without developer mode, so use `detect.LOG_PATH`; addresses come from `route print`, not `ifconfig`.
- The backend's own `say()` is silent on Windows. The caller's voices are in the browser, so they aren't affected.

## Player manual (`docs/player-manual.md`)

Update it when a screen, a button's name or a game's rules change. The README shows some of the same pictures. To retake screenshots without touching the real state files, run the backend from an empty folder (`cd /tmp/run && python3 <repo>/src/server.py`; state files follow the working directory), with a made-up `match_history.json`, `server_config.json` set to `autodarts`, and any WebSocket server that stays silent on :3180, so the board reads "Board ready". Set `DARTS_PHONE_HOST=192.168.1.20` so the QR code holds no real address, throw darts through `/api/debug/simulate_hit` (those count as placed by hand, so for the coach or the detailed stats send real board messages instead, built with `mock_autodarts.state()`), and use invented player names: the repository is public. In Playwright, click "Let's play" with `page.mouse`; a locator click can scroll the broadcast stage out of place.

## Raspberry Pi 3B port: not planned

James decided on 2026-12-25 not to do this. Notes on what it would have needed, never started or tested on a Pi: hardcoded localhost URLs (`frontend/src/config/api.js`) and local-only server binding (which `request_guard.py` now also enforces); Linux camera numbering and MJPEG capture format; the Mac-only `scripts/check_cameras.sh`; building the frontend off the Pi; and scoring gates that count loop iterations rather than time (the loop polls the latest frame about every 30 ms, so a slow camera's frame can be counted more than once).

## Darts Vision Debugging

When diagnosing darts misscoring, prioritise cross-camera alignment / consensus clustering as a likely root cause rather than chasing sharpness/rotation metrics or assuming duplicate detections. (Past dead ends: a rotation search when alignment was already fine, and a dedup "fix" that reverted a *real* Triple 7 — confirm the throw before assuming a phantom.)
