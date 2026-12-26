# How to play Big Stage Darts

A guide for players. You throw at a real dartboard; the computer watches, keeps the
score and puts on the show. Setting up the cameras and starting the program is covered
in the [getting started guide](getting-started.md).

> **Quick start**
>
> 1. Pick a game, type your names and press **Start**.
> 2. Throw three darts.
> 3. Pull them out. The next player throws. Repeat until somebody wins.
>
> The computer does the adding up. If it reads a dart wrongly, press **Correct a dart**.

**Contents**

1. [Your first game](#your-first-game)
2. [During a match](#during-a-match)
3. [When a dart is wrong](#when-a-dart-is-wrong)
4. [The broadcast view](#the-broadcast-view)
5. [The games](#the-games)
6. [Playing the computer](#playing-the-computer)
7. [Playing with phones](#playing-with-phones)
8. [Your character](#your-character)
9. [The tour](#the-tour)
10. [Cups](#cups)
11. [Stats](#stats)
12. [The coach](#the-coach)
13. [Settings](#settings)
14. [If something goes wrong](#if-something-goes-wrong)
15. [Darts words](#darts-words)

## Your first game

Open `http://localhost:5173` on the computer. It starts on **Play**.

![The Play screen: games on the left, players and rules on the right](manual/play.webp)

1. **Pick a game** on the left. New to darts? Try **Count Up** (every dart scores, the
   highest total wins) or **301**. [Which game?](#which-game) compares them all.
2. **Type each player's name** on the right. Use the same name every time, because your
   stats are kept under it. Up to six can play.
3. For each player, choose **Human** or a computer level. Click the face to
   [pick a character](#your-character).
4. **Check the rules** below the players. They change with the game.
5. Press **Start**.

The app remembers your last game, so next time you may only need to press **Start**.

| Rule | What it does |
|---|---|
| **Start on** (301, 501, 701) | *Any*: score from your first dart. *Double*: nothing counts until you hit a double. *Master*: a double or a treble gets you going. |
| **Finish on** (301, 501, 701) | *Double*: your last dart must be a double or the bullseye. *Any*: any dart that lands you on exactly zero. |
| **Match** | *One game*, *Best of 3* (first to win 2) or *Best of 5* (first to win 3). It works for every game, and players take turns to start. Each of those games is called a leg. |
| **Sets** | Shown when a match has more than one leg. *No sets*, *Best of 3* or *Best of 5*: win enough legs to take a set, and enough sets to win the match. |
| **Rounds** (Shanghai, Count Up) | How long the game lasts. |
| **Lives**, **Arm with** (Killer) | See [Killer](#killer). |
| **Race to** (Gotcha) | The score to land on exactly. |

## During a match

A turn is three darts. Throw them, then take them out of the board. That is how the
computer knows the next player is ready.

**Never leave darts in the board between players.** Until the board is empty, the next
player's darts may not count, or may count for you.

![The scoreboard, with Sam on 96 and the way to finish shown at the bottom](manual/scoreboard.webp)

- The **cream panel** is whoever is throwing now.
- The three boxes show the darts of this turn, or of the last one. A red box with a
  **?** means not every camera saw that dart, so check it.
- The line at the bottom says what to do next. When you can win this turn, it shows how:
  `T20 D18` means treble 20, then double 18.
- The small circles by a name are legs won. In a match with sets they start again for
  each set, and **Sets** counts the sets won.
- The numbers worth aiming at light up on the board in games that have targets.

The buttons along the top:

| Button | What it does |
|---|---|
| **←** | Leaves the screen. The game keeps going; **Back to match** returns to it. |
| **Undo dart** | Takes back the last dart. |
| **Correct a dart** | Fixes a dart that was read wrongly. See below. |
| **Pause** | Holds the game. The computer waits, and Autodarts throws don't count until you press **Resume**. |
| **Broadcast view** | Switches to the big show, and **Scoreboard view** switches back. |
| **End game** | Stops the game. Nothing is saved. |

**No cameras?** You can still play. Throw as normal, then click the board on the screen
where each dart landed.

### Bounce-outs and missed darts

A dart that bounces out or misses the board scores nothing, and you don't throw it again.
What to do depends on what watches your board (**Settings** says which):

- **Autodarts:** take out your other darts, and the turn ends.
- **Our cameras:** the turn waits for a third dart. Open **Settings** and press **Ask about
  a missed dart**, then choose **No, it bounced out**. If the dart is in the board but
  wasn't seen, click where it landed instead.

Both need at least one dart of the turn on the screen. If none of them counted, it is still
your turn.

### The end of a match

When someone wins, the result screen offers a **Rematch**, a different game or your stats.
If the winning dart was a misread, press **Wrong dart? Undo it**.

![The result screen](manual/winner.webp)

## When a dart is wrong

Cameras sometimes misread a dart. You can fix any dart from the last two turns thrown by
people, even after play has moved on.

![Correcting a dart: the wrong one is picked at the bottom, and the board waits for a click](manual/correct-a-dart.webp)

1. Press **Correct a dart**.
2. Pick the wrong dart at the bottom of the screen.
3. Click the board where it really landed. If there was no dart, press **There was no
   dart**.

The scores after it are worked out again for you.

> **If you're on Autodarts:** fix the dart here, not in Autodarts. A dart changed there
> after it has scored doesn't change here.

## The broadcast view

The same game, shown like darts on television: walk-ons, a crowd, a caller and slow-motion
replays. It works with every game. Turn it on with **Broadcast view** in a match, or make
it the usual view in [Settings](#settings).

Every player gets a walk-on, with their own entrance and music: you choose yours in
[your character](#your-character). With two players, you then see who has won more of your
past meetings, and the rules of the game follow. Press **Let's play** when you're ready. In
a hurry? **Skip this walk-on** goes to the next player, **Skip to rules** skips them all, and
so does throwing a dart. Walk-ons are shorter with three or more players and for a rematch.

| Walk-on | Past meetings | Rules |
|---|---|---|
| ![Sam stopping to sign autographs](manual/walk-on.webp) | ![Both players, and 8 wins against 4](manual/head-to-head.webp) | ![The rules card for 301](manual/rules-card.webp) |

![The broadcast view of a match, with both characters beside the board](manual/broadcast.webp)

- The **caller** reads out scores, and tells you how to finish: "Sam. You require
  ninety-six. Triple twenty, double eighteen."
- A second voice backs the players, and has something kind to say after a bad turn.
- **The crowd follows the game.** Fans in your colours cheer for you, everybody goes quiet
  when you're on a finish, and a missed double gets an "ooh".
- **Winning is celebrated**: a call for every leg, a moment on the stage for a set, and
  the trophy for the match. A button at the top right skips the longer ones, and so does the
  next dart.
- **Characters react.** They puff up after a 180, wince when you go bust and sulk over a
  missed double.
- The buttons at the top right pause, fill the whole screen and turn the sound off.

![A 180 in the broadcast view](manual/180.webp)

![Winning a set](manual/set-won.webp)

You choose the **arena** when you set up the game, at the top of the panel or at the bottom
of the phone's page: the front room with your mates, a league night at The Crooked Dart, a
county open in the leisure centre, or The Big Stage. Each has its own crowd, lights and sound.

![The four arenas](manual/arenas.webp)

To see it without throwing a dart, go to **Settings** and press **Watch the demo**.

## The games

In every game a turn is three darts. A **double** is the thin outer ring, a **treble** is
the thin inner ring, and the **bull** is the middle.

### Which game?

| Game | Best for | Level |
|---|---|---|
| [Count Up](#count-up) | A first game: just score | Easy |
| [Around the Clock](#around-the-clock) | Learning where the numbers are | Easy |
| [Shanghai](#shanghai) | A short game that can end in one turn | Easy |
| [Baseball](#baseball) | Friends who like close scores | Easy |
| [301](#301-501-and-701) | A first taste of proper darts | Medium |
| [Halve It](#halve-it) | A group who enjoy a disaster | Medium |
| [Gotcha](#gotcha) | Knocking your friends back to zero | Medium |
| [Killer](#killer) | A party of three or more | Medium |
| [Scram](#scram) | Two players who want something different | Medium |
| [Cricket](#cricket) | Two players who like tactics | Medium |
| [501 and 701](#301-501-and-701) | The classic match, as on television | Hard |
| [Bob's 27](#bobs-27) | Practising doubles, even alone | Hard |

For an easier 301, 501 or 701, set **Finish on** to *Any*.

### 301, 501 and 701

Start on that number and count **down** to exactly zero. Whatever you hit comes off your
score. By default your last dart must be a double, or the bullseye, which counts as
double 25.

Go below zero, or leave 1 when you need a double, and you are **bust**: your turn ends and
your score goes back to where that turn started.

### Cricket

Only 20, 19, 18, 17, 16, 15 and the bull matter. Hit a number three times to **close** it.
A double counts as two hits and a treble as three.

Once you have closed a number, every extra hit scores its value, as long as someone else
hasn't closed it yet. Close everything and be ahead (or level) on points to win.

![Cricket, with the table of closed numbers under the board](manual/cricket.webp)

In the table, `/` is one hit, `X` is two, and a circled X is closed. Greyed-out numbers
are closed by everyone and score nothing.

### Killer

For two or more, and best with at least three. In the broadcast view you spin a wheel for
your number; on the scoreboard, numbers are handed out from 20 down. When you
[play with phones](#playing-with-phones), everyone spins on their own phone, in either view.

![Spinning the wheel for a number in Killer](manual/killer-spin.webp)

1. **Arm yourself.** Hit your own number three times (a double counts as two, a treble as
   three). With *Arm with: Your double*, you need the double of your number instead.
2. **Take lives.** Now you are a killer. Hit someone else's number to take their lives:
   one for a single, two for a double, three for a treble.
3. **Heal yourself.** Once you are armed, hitting your own number wins lives back: one for a
   single, two for a double, three for a treble. You can't have more than you started with.

Lose them all and you are out. The last one standing wins. In a best of 3 or 5, everyone keeps
their number.

![Killer: everyone's number, lives and whether they are armed](manual/killer.webp)

### Shanghai

In round 1 only the number 1 scores, in round 2 only the 2, and so on. Singles, doubles and
trebles count. The highest total after the last round wins, but hit the single, double
**and** treble in one turn and you win on the spot.

### Around the Clock

Hit 1, then 2, then 3, all the way to 20, and finish on the bull. Any part of the number
counts. First one home wins.

### Count Up

Every dart scores what it hits. The highest total after the last round wins. A good
first game.

### Halve It

Each round has a target: 20, 16, any double, 17, 18, any treble, 19, then the bull. Darts
that hit it score. Miss with all three and your score is **halved**. The highest total at
the end wins.

![Halve It with three players](manual/halve-it.webp)

### Gotcha

Count **up** to exactly the target. Go past it and that turn is wiped. Land exactly on
someone else's score and they go back to zero.

### Baseball

Nine innings. In inning 1 aim at the 1, in inning 2 at the 2, and so on. A single is one
run, a double two and a treble three. Most runs wins, and a tie goes to extra innings.

### Bob's 27

Practice for doubles, alone or against others. You start with 27 points and go through
double 1, double 2, up to double 20, then the bullseye. Each hit adds what the double is
worth. Miss with all three and you lose that much. Drop below 1 and you are out.

### Scram

For exactly two. One player **blocks**: each number they hit, from 20 to 15 and the bull,
is dead. The other **scores** on whatever is still open. When everything is dead you swap
jobs. The higher score wins. In a best of 3 or 5, whoever starts a leg blocks first.

## Playing the computer

Set any player to **AI, Beginner**, **Semi Pro** or **Pro**, in any game. The computer
waits until your darts are out of the board, then throws.

| Level | What to expect |
|---|---|
| **Beginner** | Often misses into the numbers next door |
| **Semi Pro** | Finds the right number most of the time, with the odd treble |
| **Pro** | Hits trebles regularly, but not always |

Give a player the character **The Machine** for a rival with a memory. For every two games
it wins it moves up a level, until it plays like a Pro, and it likes to talk.

## Playing with phones

Everyone can join from their own phone. There is nothing to install.

![The phone lobby on the main screen, with the code to scan and the players who joined](manual/phone-lobby.webp)

1. On the computer, choose **Play**, then **Play with phones**.
2. Join the same Wi-Fi with your phone and point its camera at the code.
3. Type your name and press **Join**. The first phone to join is the **host**.
4. On any phone, pick who is playing and the game, then press **Start**. With nobody to
   play against, you get the computer.

![On the phone: joining, picking a game, and your score during a match](manual/phone-play.webp)

The main screen then introduces the players and the rules. Press **Let's play** on your phone
to skip ahead, or wait and it carries on by itself.

In **Killer** you press **Spin for numbers** instead, then **Spin** to draw your own number.
Once everyone has one, press **Start game**. If someone doesn't spin, the main screen soon
does it for them.

During a match your phone shows your score and how to finish. The full show stays on the
main screen, which is the official view: if the two ever differ, go by that one. Your phone
follows a moment behind. Big moments such as a 180 or the win wait about a second on
purpose, so your phone doesn't give them away.

From your phone you can:

- **Cheer or jibe.** Tap a ready-made line or write your own. It pops up on the main
  screen and is read aloud.
- **Fix a dart**, if you are playing or you are the host.
- **Practise with [the coach](#the-coach)**, **see your stats** and **change your player** at the bottom of the screen.
- Start a **Rematch**, or pick another game, when it's over.

![A cheer from Alex on the main screen](manual/phone-message.webp)

![On the phone: fixing a dart, changing your player, and your stats](manual/phone-more.webp)

In the lobby on the main screen you can let only the host start games, and choose whether
messages are read aloud, only shown, or off. During a match, **Mute messages** stops them.

Come back another day with the same name, and your character and stats are waiting. Up to
twelve phones can join, and up to six people can play at once. Press **Close to phones**
when you're done.

## Your character

Click a player's face on the **Play** screen to choose a character.

![Choosing a character](manual/characters.webp)

**New character** lets you build your own; **Copy** starts from the one you picked. Choose
the head, hair, hat, clothes, hands and what you're holding, and design your own darts:
they are the ones you'll see in the board. **Surprise me** picks a look for you.

Under **Walk-on** you set your nickname, the line that is shouted, your entrance and your
music. There are eleven entrances, from *Nervous rookie* to *Techno*. On the main screen,
**Watch the walk-on** shows you a short version of yours.

![Choosing an entrance](manual/walk-on-picker.webp)

![The character creator](manual/character-creator.webp)

Three pieces are locked until somebody earns them:

| Gear | How to earn it |
|---|---|
| The crown | Win a cup |
| The flames shirt | Hit a 180 |
| Gold barrels | Finish on 100 or more in 301, 501 or 701 |

Once earned, a piece stays unlocked for everyone, next time too. It is remembered by the
browser on the main computer, so clearing that browser's data locks it again.

There are also three drawing styles, for everyone at once: comic ink, clean cut and arcade.

![The same character in comic ink, clean cut and arcade](manual/drawing-styles.webp)

## The tour

A career against the computer, from your own front room to the world final. Choose **Tour**,
then pick whose tour it is. Everyone has their own.

![Alex's road: two matches won at The Leisure Centre, and the final next](manual/tour.webp)

| Venue | Opens at | A night there | Points |
|---|---|---|---|
| **The Front Room** | 0 points | One match against a mate | 10, or 40 for winning |
| **The Crooked Dart** | 100 | Four players, two rounds | 20, 50, or 100 for winning it all |
| **The Leisure Centre** | 350 | Eight players, three rounds | 40, 80, 140, or 250 for winning it all |
| **The Big Stage** | 1000 | Eight players, three rounds, longer matches | 100, 200, 350, or 800 for winning it all |

Every match is 501, finishing on a double. You get more points the further you go, and even a
lost night earns some. Points never go down, so you always get there in the end.

- **The first time**, The Gaffer has to see you throw. If you haven't played enough 501 yet,
  you throw a leg on your own first.
- **Your opponents** are chosen from your own average, so the tour is as hard for a beginner as
  for a good player. They settle on your first night out and stay put after that: get better and
  you start to beat them. Win the world final and they come back as good as you have become.
- **Stop when you like.** Your place in a night is kept, so you can play the final another day.
  **Go home** ends the night with the points you have won so far.
- A match you end early doesn't count, and you can play it again.
- In [the broadcast view](#the-broadcast-view), each venue is its own arena, from your front room to
  thousands of people.
- **Ranking** shows where you stand among 64 computer players and everyone else on the tour here.
  **Career** has every night so far, your average at each, and your prizes.

## Cups

A knockout for two to eight players. Choose **Cups**, pick a game, fill in the names and
press **Start the cup**. Players can be people or the computer.

![Setting up a cup with two teams](manual/cup-setup.webp)

**Team kits** dress everyone in team colours for the cup. They keep their own head, hat and
darts.

Each match is one leg, and 301, 501 and 701 finish on a double. Press **Play this match** for
the next one, and **Back to the cup** when it's over. If the numbers don't work out, some
players get a **bye**: they go through to the next round without playing. Win the cup and you
earn the crown.

![The cup bracket after the first semi-final](manual/cup-bracket.webp)

## Stats

Choose **Stats**, then a player at the top right.

![Sam's average over time, the leaderboard and recent matches](manual/stats.webp)

The number to watch is your **average**: how much you score with three darts, on average. It
only counts 301, 501 and 701, because points mean something else in the other games. Wins and
losses count in all of them.

A game shows up here once it's finished. Games you end early don't.

**Stats for nerds**, at the top, is about where your darts really land.

![Sam's treble 20s as a heatmap, landing low and left of the target](manual/stats-for-nerds.webp)

- **Heatmap** and **Each dart** show your darts at a target, and which way they drift.
- **Where to aim** colours every spot on the board by what you would score aiming there. It
  needs 60 darts at trebles and doubles first.
- Further down: your finishes and whether another route suits you better, your doubles, and
  your best and worst throws.

Nobody tells the app what you aimed at. It works that out from what you had left and where
the dart went, so now and then it is wrong.

## The coach

Your coach is called **The Gaffer**. Choose **Coach**, then pick who is practising. Everyone
gets their own drills, built from their own darts.

![The Gaffer's advice for Sam, and four drills](manual/coach.webp)

The first time, The Gaffer only wants to see you throw. After that a session is four drills,
about 20 minutes: a warm-up, your scoring, a double that costs you legs, and a finish you
miss too often. Press **Start today's session**, or **Just this one** for a single drill.

![A drill at double 16, with the target lit up and The Gaffer's advice](manual/coach-drill.webp)

Throw at what is lit up in yellow and take your darts out as usual. The Gaffer talks to
you after each turn. If a dart is wrong, use **Correct a dart**. To hand over to someone else,
press **Switch player**; your darts so far are kept.

The Gaffer learns from every match and drill. What you beat twice makes room for the next
weak spot, and what doesn't help is changed. Practice never counts as a match.

**On your phone:** [join with your phone](#playing-with-phones), then choose **Coach** at the
bottom. Your name is already known, so you go straight to your own session. The phone shows
the target and what The Gaffer says; the computer scores the darts and does the talking.

![On the phone: picking a drill, the target, and how it went](manual/phone-coach.webp)

## Settings

![The Settings screen](manual/settings.webp)

| Setting | What it does |
|---|---|
| **Match screen** | Which view a match opens in |
| **Walk-ons** | *Full*, *Short* or *None*, in the broadcast view |
| **Drawing style** | How characters are drawn |
| **Caller voice** | Who calls the scores. **Test voice** lets you listen first. |
| **Commentary** | The second voice in the broadcast view, on or off |
| **Read out the finish** | Whether the caller tells you how to finish |
| **Broadcast demo** | Plays a made-up final from start to finish |

The rest is for whoever looks after the board: which cameras to use, lining them up, and
stopping the program at the end of the night (**Stop the server**).

## If something goes wrong

| What you see | What to do |
|---|---|
| A dart scored the wrong number | **Correct a dart**, then click where it landed |
| A dart was counted that isn't there | **Correct a dart**, then **There was no dart** |
| A dart wasn't counted, or bounced out | See [Bounce-outs and missed darts](#bounce-outs-and-missed-darts) |
| "Take out your darts" won't go away | Check the board is empty and nobody is standing in front of it. Then: |
| … if you're on Autodarts | When it turns red and says "Stuck?", reset the board in Autodarts. |
| … with our own cameras | With the board empty, open **Settings**, press **Check the picture**, close it and go back to the match. The cameras start afresh, so wait about fifteen seconds before you throw. The score is kept. |
| Many darts are wrong | A camera has probably moved. Line it up again in **Settings**, or in Autodarts if that watches your board. |
| No sound | Look for the speaker button in the broadcast view, and check the computer's volume |
| "The server isn’t running" | Start the program again with `./start.sh`, or `start.bat` on Windows |
| A phone can't open the page | Check it is on the same Wi-Fi, not on mobile data or a guest network. The [README](../README.md#play-with-phones) has more. |

## Darts words

| Word | Meaning |
|---|---|
| **Visit** | One turn of three darts |
| **Leg** | One game. Win enough legs to win the match, or the set. |
| **Set** | A group of legs. Only used if you pick sets for a longer match. |
| **T20, D18** | Treble 20, double 18 |
| **Bull** | On its own in a list of darts, the red centre: 50 points |
| **25** | The green ring around it |
| **Finish** or **checkout** | The darts that take you to exactly zero |
| **Bust** | Scoring too many, so the turn doesn't count |
| **180** | Three treble 20s: the best turn there is |
