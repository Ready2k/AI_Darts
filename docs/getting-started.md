# Getting started

What to buy, how it goes together, and how to get your first game on the screen. You
don't need to be a programmer, or own a 3D printer. When it runs, the
[player manual](player-manual.md) takes over.

> **Try it before you buy anything.** Do [step 3](#3-install-big-stage-darts), then click
> the board on the screen to score darts. No cameras needed.

1. [What to buy](#1-what-to-buy)
2. [Put it together](#2-put-it-together)
3. [Install Big Stage Darts](#3-install-big-stage-darts)
4. [Connect the cameras, with Autodarts](#4-connect-the-cameras-with-autodarts)
5. [Check it with a few darts](#5-check-it-with-a-few-darts)
6. [If something doesn't work](#if-something-doesnt-work)

## 1. What to buy

This is the setup Big Stage Darts is made and played on. The prices are roughly what it
cost in the UK around the start of 2026.

| Part | The one we use | About |
|---|---|---|
| **3 cameras** | GXIVISION OV9732 USB modules: 100° lens, 1280 × 720, 30 frames a second, 2 m cable. Often sold in threes. ([AliExpress](https://www.aliexpress.com/item/1005006966188430.html)) | £25 for 3 |
| **3 camera holders** | Ready-printed housings that fit the light ring below | £27 for 3 |
| **Light ring** | Target Corona Vision, 360° LED ([Amazon](https://www.amazon.co.uk/dp/B06Y3J4WMX)) | £62 |
| **Dartboard** | Winmau Blade 360 Triple Core Carbon ([Amazon](https://www.amazon.co.uk/dp/B0FT31NJBN)). Any standard steel-tip board should do. | £90 |
| **Surround** | Winmau, black ([Amazon](https://www.amazon.co.uk/dp/B0018D9D4M)). Optional, but it saves your wall. | £40 |
| **Computer** | A Mac or a Windows PC. We play on a Mac; Windows is new and needs Autodarts to read the darts. Linux starts too, but hasn't been tried with real cameras. | |

So the cameras, holders and light come to about £114 if you already have a board. Listings
come and go, so search for the name if a link is dead.

**Choosing cameras.** Search for "OV9732 100 autodarts". Autodarts' own
[hardware guide](https://autodarts.diy/getting-started/hardware-requirements/) suggests
this camera too. The 100° matters: the camera sits close to the board and has to see all
of it.

**Choosing holders without a 3D printer.** People sell printed holders on eBay and Etsy:
search for "Autodarts Target Corona camera holder". Before you pay, check two things with
the seller:

- They fit **your light ring**. Holders for a Winmau Plasma don't fit a Target Corona.
- They fit **your cameras**. The bare camera boards come in different sizes, commonly
  32 × 32 mm and 38 × 38 mm.

Have a printer, or a friend with one? Autodarts lists
[free designs](https://autodarts.diy/3d-printing/).

**Plugging in.** You need room for three USB cameras. If your computer is short of ports,
use a hub with its own power supply. Three cameras on one hub can be too much for it; if
one keeps dropping out, plug that one straight into the computer.

## 2. Put it together

![Three cameras on the light ring, at 2, 6 and 10 o'clock, looking across the board](manual/camera-positions.svg)

1. Hang the board and surround, and fit the light ring around them.
2. Put a camera in each holder and fix the holders to the ring, evenly spaced. Ours are at
   **2, 6 and 10 o'clock**.
3. Point each camera across the face of the board. It should see the **whole** board, with
   some space in front of it so that darts are in the picture too.
4. Route the cables away from where darts and feet go, and plug the cameras in.
5. Look at each picture. If it is blurred, turn the lens gently until the wires are sharp:
   these cameras don't focus by themselves. Do this before you line anything up.
6. Make sure nothing can wobble. A camera that moves has to be lined up again.

Always play with the ring switched on. Even light, without shadows, helps the cameras a lot.

## 3. Install Big Stage Darts

On a Windows PC, go to [On Windows](#on-windows). On a Mac, you need three free programs first:

| Program | Version | On a Mac with [Homebrew](https://brew.sh) |
|---|---|---|
| Git | any | `brew install git` |
| Python | 3.11 or newer | `brew install python` |
| Node.js | 22.12 or newer | `brew install node` |

Then open **Terminal** and paste this, one line at a time:

```bash
git clone https://github.com/Ready2k/big-stage-darts.git
cd big-stage-darts
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
./start.sh
```

The first start takes a little longer, because it fetches the parts of the screen. If it
can't find your cameras, or you don't have any yet, type `q` and then `y` to carry on.

When it says **Big Stage Darts is running!**, open <http://localhost:5173>. Pick a game,
type a name and press **Start**. Without cameras, click the board to score a dart.

**Next time**, open Terminal in the `big-stage-darts` folder and run:

```bash
source .venv/bin/activate
./start.sh
```

Press `Ctrl+C` to stop it. To get the newest version, run `git pull` before you start.

### On Windows

> **Windows is new.** It has been tested on a Windows computer in the cloud, but not yet
> with a real board and phones. [Tell us](https://github.com/Ready2k/big-stage-darts/issues)
> how you get on, good or bad.

1. Right-click the Start button and choose **Terminal** (**Windows PowerShell** on some
   computers). Paste this to get the three free programs, and say yes when Windows asks:

   ```powershell
   winget install Git.Git Python.Python.3.13 OpenJS.NodeJS.LTS
   ```

   If it doesn't know `winget`, get them from [git-scm.com](https://git-scm.com/downloads/win),
   [python.org](https://www.python.org/downloads/) and [nodejs.org](https://nodejs.org).
2. **Close that window and open a new one**, so that it can find the new programs. Then
   paste this, one line at a time:

   ```powershell
   git clone https://github.com/Ready2k/big-stage-darts.git
   cd big-stage-darts
   .\start.bat
   ```

The first start takes a few minutes, because it fetches everything it needs. Then the game
opens in your browser. Pick a game, type a name and press **Start**. Without cameras, click
the board to score a dart.

**Next time**, open the `big-stage-darts` folder, which is inside your user folder, and
double-click **start.bat**. (Windows may show it as **start**, a *Windows Batch File*.) To
stop, close its black window. To get the newest version, open Terminal in the folder and run
`git pull`.

**Playing with phones:** the first time, Windows asks whether Python may use the network.
Choose **Allow**. If you missed it, see [below](#if-something-doesnt-work).

Then carry on with [step 4](#4-connect-the-cameras-with-autodarts). On Windows, use Autodarts
to read the darts: our own way of reading the cameras hasn't been tried there.

### Start with a clean sheet

The download includes a few of the author's own matches, so **Stats** isn't empty on day
one. To clear them, stop the program, open `match_history.json` in a text editor, replace
everything in it with `[]` and save it.

## 4. Connect the cameras, with Autodarts

Something has to watch the board and work out where each dart landed. **Use
[Autodarts](https://autodarts.com/downloads) for that.** It is a separate program that reads
the darts, while Big Stage Darts runs the game and puts on the show. It's what we play with,
because it lines up the cameras far better than our own version does.

Big Stage Darts can also read the cameras by itself. Treat that as an experiment, for people
who like to tinker. Only one program can use the cameras at a time, so close Autodarts
before you try it.

1. Install and open [Autodarts Desktop](https://autodarts.com/downloads), sign in with an
   Autodarts account and create a board.
2. Choose your three cameras and let it calibrate. Its
   [setup guide](https://autodarts.diy/Autodarts-Desktop/Setup/) shows each step.
3. Throw a few darts and check that Autodarts reads them.
4. In Big Stage Darts, open **Settings**. **Autodarts** is already chosen, and it should say
   **Connected** under the board manager address.

Leave Autodarts running while you play, but start your games in Big Stage Darts.

### Without Autodarts (experimental)

Expect more misread darts than with Autodarts.

1. In **Settings**, choose **Our cameras** and press **Save**.
2. Press **Check the picture**. You should see all three board cameras. If you see yourself
   instead, the computer's built-in camera is taking one of the three places. There is no
   setting to skip it yet, so use Autodarts.
3. Press **Line up the cameras**. For each camera, press **Auto-detect**, then drag the four
   handles round to the doubles of **20, 6, 3 and 11**, until the numbers on the screen sit
   on the real ones. Press **Confirm this camera**.
4. Start a match with an empty board, and wait about fifteen seconds while the cameras
   learn what it looks like. Then throw.

Don't skip step 3. The download comes with the positions of *our* cameras, which won't
match yours.

## 5. Check it with a few darts

Start a **Count Up** game and throw at different parts of the board: some trebles, some
doubles, and all the way round. If a dart is read wrongly now and then, press **Correct a
dart**. If one side of the board is often wrong, calibrate the cameras again in Autodarts.

All good? Head for [your first game](player-manual.md#your-first-game).

## If something doesn't work

| What you see | What to do |
|---|---|
| Fewer than 3 cameras found | Plug them straight into the computer, without an extension cable. Try another cable or port. On a Mac, `./scripts/reactivate_cameras.sh` can wake up stuck ones. |
| The cameras are there, but the picture is black | On a Mac, allow Terminal under **System Settings › Privacy & Security › Camera**. Close other programs that use the cameras. |
| Autodarts says **Not connected** | Check that Autodarts is running, and that the address in Settings is `ws://localhost:3180/api/events`. |
| `No module named …` when it starts | Run `source .venv/bin/activate` first. |
| `pip` can't find a version that fits | Your Python is too old. Check with `python3 --version`. |
| Windows: a blue **Windows protected your PC** box | This can happen when you downloaded a ZIP file instead of using `git clone`. Choose **More info**, then **Run anyway**. |
| Windows: Python or Node.js "is needed", but you just installed it | Close the window and start again. |
| Windows: phones can't open the page | Under **Settings › Network & internet**, open your network's properties and choose **Private network**. Then search the Start menu for **Allow an app through Windows Firewall** and tick **Private** for each Python in the list. |
| Windows: it won't stop, or says another program is using port 8000 or 5173 | Double-click **stop.bat**. |
| Anything while playing | See [the manual](player-manual.md#if-something-goes-wrong). |

Still stuck? [Open an issue](https://github.com/Ready2k/big-stage-darts/issues) and say which
computer and cameras you have, and what you see.

*Big Stage Darts isn't connected to Autodarts, Target, Winmau or any seller named here.*
