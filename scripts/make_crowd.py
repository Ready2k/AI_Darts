"""Make the crowd's sounds: frontend/public/hall/*.mp3.

Nobody's recording is used. Each sound is the app's own free Kokoro voices
shouting and chatting, layered many times over, with claps and whistles made from
noise and a made-up room around them. The big hall's sounds have a plain name; the
front room's end in _home and the pub's in _club (cinematic/hall.js picks).

Needs what make_caller_pack.py needs, plus scipy, and the same model:

    python3 scripts/make_crowd.py kokoro-v1.0.onnx
"""
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np
import onnxruntime
from kokoro_onnx.config import DEFAULT_VOCAB
from scipy.signal import butter, fftconvolve, sosfilt

from make_caller_pack import FRONTEND, RATE, phonemes, trim

OUT = FRONTEND / "public" / "hall"
VOICES = ("am_adam am_echo am_eric am_fenrir am_liam am_michael am_onyx am_puck bm_daniel bm_fable bm_george "
          "bm_lewis bf_alice bf_emma bf_isabella bf_lily af_bella af_heart af_nova af_sarah").split()
SHOUTS = {"yeah": ("Yeeeaaah!", .75), "woo": ("Woooooo!", .7), "come": ("Come on!", .85),
          "aww": ("Awwwww!", .62), "hey": ("Hey!", .9), "ooh": ("Oooooh!", .65)}
CHATTER = [
    "I'm telling you, he had that double in the bag, and then he bottled it.",
    "Whose round is it? It's not mine, I got the last lot in.",
    "Did you see that finish last week? Unbelievable, absolutely unbelievable.",
    "Have you got any crisps left? No, not those, the other ones.",
    "She's been practising every night in the garage, you know.",
    "Budge up a bit, I can't see the board from here.",
    "Forty quid on the night and I'd do it again tomorrow.",
    "Who's on next then? Is it the big lad with the moustache?",
    "I had a dartboard once, but the wall never recovered.",
    "We came on the train, it took us three hours, and it was packed.",
    "Where did you get that hat? I want one of those.",
    "Honestly, I reckon it goes all the way tonight, last leg, last dart.",
]
rng = np.random.default_rng(7)


# ── The voices ───────────────────────────────────────────────────────────────
def speak_all(model):
    """Every shout and every bit of chatter, by every voice: {(what, voice): samples}."""
    options = onnxruntime.SessionOptions()
    options.intra_op_num_threads = 1
    session = onnxruntime.InferenceSession(model, options)
    styles = {v: np.fromfile(FRONTEND / f"node_modules/kokoro-js/voices/{v}.bin", np.float32).reshape(-1, 1, 256) for v in VOICES}
    lines = {}
    for i, voice in enumerate(VOICES):
        for name, (text, speed) in SHOUTS.items():
            lines[name, i] = voice, text, speed
        for k in range(3):
            lines[f"chat{k}", i] = voice, CHATTER[(i * 3 + k * 5) % len(CHATTER)], 1 + .06 * ((i + k) % 3)
    # espeak isn't safe to share between threads, so this part goes first.
    ids = {key: [DEFAULT_VOCAB[c] for c in phonemes(text, "en-gb" if voice[0] == "b" else "en-us") if c in DEFAULT_VOCAB]
           for key, (voice, text, _) in lines.items()}

    def make(key):
        voice, _, speed = lines[key]
        audio = session.run(None, {"tokens": [[0, *ids[key], 0]], "style": styles[voice][len(ids[key])],
                                   "speed": np.array([speed], np.float32)})[0]
        return key, trim(audio.ravel()).astype(np.float64)

    with ThreadPoolExecutor(4) as pool:
        return dict(pool.map(make, lines))


# ── Making a noise ───────────────────────────────────────────────────────────
def band(x, low, high, order=2):
    return sosfilt(butter(order, [low, high], "band", fs=RATE, output="sos"), x)


def faster(x, by):
    return np.interp(np.arange(0, len(x) - 1, by), np.arange(len(x)), x)


def even(x):
    return x / (np.sqrt(np.mean(x ** 2)) + 1e-9) * .1


def pan():
    return rng.uniform(-.85, .85)


def clap():
    n = int(.05 * RATE)
    pitch = rng.uniform(900, 2200)
    noise = rng.standard_normal(n) * np.exp(-np.arange(n) / RATE * rng.uniform(70, 130))
    return band(noise, pitch * .6, pitch * 1.7) * rng.uniform(.5, 1.3)


def whistle():
    n = int(rng.uniform(.35, .7) * RATE)
    u = np.arange(n) / n
    pitch = rng.uniform(2000, 2700) * (1 + .25 * np.sin(np.pi * u * rng.uniform(.8, 1.6)))
    return np.sin(2 * np.pi * np.cumsum(pitch) / RATE) * np.sin(np.pi * u) ** .5 * .05


def glass():
    t = np.arange(int(.3 * RATE)) / RATE
    return sum(np.sin(2 * np.pi * f * t) for f in (2650, 3020, 5400)) * np.exp(-t * 18) * .018


def throats(secs, loudness):
    """Hundreds of people too far off to tell apart: noise through the vowel "ah"."""
    n = int(secs * RATE)
    x = rng.standard_normal(n)
    vowel = band(x, 550, 950) + band(x, 1000, 1500) * .7 + band(x, 2300, 3200) * .25
    points = int(secs * 9)
    drift = np.interp(np.arange(n), np.linspace(0, n, points), rng.uniform(.65, 1.25, points))
    return vowel * drift * loudness(np.arange(n) / RATE)


def room(secs, decay, low, high):
    """An echo: dying noise, different on each side."""
    n = int(secs * RATE)
    sides = [band(rng.standard_normal(n), low, high, 1) * np.exp(-np.arange(n) / RATE * decay) for _ in range(2)]
    return [s / np.sqrt(np.sum(s ** 2)) for s in sides]


class Mix:
    """Stereo, `secs` long. A loop's end runs on into its start."""

    def __init__(self, secs, loop=False):
        self.n, self.loop = int(secs * RATE), loop
        self.sides = np.zeros((2, self.n + (0 if loop else 2 * RATE)))

    def add(self, at, x, gain=1.0, where=0.0):
        start = int(max(0, at) * RATE)
        for side, share in zip(self.sides, ((1 - where) / 2, (1 + where) / 2)):
            if self.loop:
                np.add.at(side, (start + np.arange(len(x))) % self.n, x * gain * share)
            else:
                fits = x[:max(0, len(side) - start)]
                side[start:start + len(fits)] += fits * gain * share

    def finish(self, echo, wet, level, peak=.9, fade=False):
        out = []
        for side, tail in zip(self.sides, echo):
            if self.loop:
                far = np.fft.irfft(np.fft.rfft(side) * np.fft.rfft(tail, self.n), self.n)
            else:
                far = fftconvolve(side, tail)[:len(side)]
            out.append(side * (1 - wet) + far * wet)
        x = np.array(out)
        x = np.tanh(x * level / np.sqrt(np.mean(x ** 2)) / peak) * peak
        if fade:
            x[:, -RATE:] *= np.linspace(1, 0, RATE)
        return x


def save(name, x, kbps=64):
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-f", "f32le", "-ar", str(RATE), "-ac", "2", "-i", "-",
                    "-b:a", f"{kbps}k", str(OUT / f"{name}.mp3")], input=x.T.astype(np.float32).tobytes(), check=True)
    print(f"{name:15} {x.shape[1] / RATE:5.1f} s, level {np.sqrt(np.mean(x ** 2)):.3f}, peak {abs(x).max():.2f}")


# ── The big hall ─────────────────────────────────────────────────────────────
def big_hall(voices):
    echo = room(1.6, 4.2, 200, 3800)

    def shout(name, i, up=1.12):
        return even(faster(voices[name, i % len(VOICES)], up * rng.uniform(.88, 1.14)))

    def cheer(secs, rise, hold, people, claps, whistles, level):
        def loudness(t):
            return np.minimum(1, t / rise) * np.where(t > hold, np.exp(-(t - hold) * 1.5), 1)
        mix = Mix(secs)
        for side in mix.sides:
            side[:int(secs * RATE)] += throats(secs, loudness) * .55
        for _ in range(people):
            at = abs(rng.normal(0, .35)) if rng.random() < .6 else rng.uniform(0, hold)
            mix.add(at, shout(rng.choice(["yeah", "yeah", "woo", "come"]), rng.integers(20)), rng.uniform(.25, .7), pan())
        for _ in range(claps):
            at = rng.uniform(rise, secs - .1)
            mix.add(at, clap(), .1 * float(loudness(np.array(at)) + .15), pan())
        for _ in range(whistles):
            mix.add(rng.uniform(.3, hold), whistle(), .9, pan())
        return mix.finish(echo, .55, level, fade=True)

    save("roar", cheer(6.5, .25, 3.2, 90, 900, 7, .17))
    save("cheer", cheer(3.6, .18, 1.4, 42, 420, 3, .12))

    mix = Mix(5.5)
    for _ in range(1500):
        at = rng.uniform(0, 5.2)
        mix.add(at, clap(), .12 * min(1, at / .5) * (1 if at < 3 else np.exp(-(at - 3) * 1.3)), pan())
    save("applause", mix.finish(echo, .4, .08, fade=True))

    # Everybody at once, more or less: `late` is by how much.
    for name, secs, people, late, up, wet, level in (("ooh", 2.6, 46, (0, .09), .98, .55, .12),
                                                     ("aww", 2.8, 46, (.1, .12), 1, .55, .11),
                                                     ("hey", 1.0, 60, (.03, .025), 1, .35, .14)):
        mix = Mix(secs)
        for i in range(people):
            mix.add(abs(rng.normal(*late)), shout(name, i, up), rng.uniform(.3, .7), pan())
        if name == "ooh":
            for side in mix.sides:
                side[:int(2.2 * RATE)] += throats(2.2, lambda t: np.minimum(1, t / .15) * np.exp(-t * 1.6)) * .25
        save(name, mix.finish(echo, wet, level))

    mix = Mix(18, loop=True)
    for i in range(len(VOICES)):
        for k in [0, 1, 2] * 2:
            talk = faster(voices[f"chat{k}", i], rng.uniform(.92, 1.1))
            mix.add(rng.uniform(0, 18), even(band(talk, 160, rng.uniform(1500, 3400), 1)), rng.uniform(.2, .75), pan())
    for _ in range(9):
        mix.add(rng.uniform(0, 18), glass(), 1, pan())
    for side in mix.sides:
        side += even(band(rng.standard_normal(mix.n), 180, 700, 1)) * .35
    save("murmur", mix.finish(echo, .6, .09), 72)


# ── A handful of mates at home, and a pub's worth in the back room ───────────
def small_room(voices, end, people, echo, wet):
    big = people > 10
    crowd = list(rng.permutation(len(VOICES)))[:people]

    def shout(name, i, up=1.12):
        return even(faster(voices[name, crowd[i % len(crowd)]], up * rng.uniform(.88, 1.14)))

    def clapping(mix, since, until, loudness):   # each clapper keeps their own time
        step, at = rng.uniform(.19, .27), rng.uniform(*since)
        while at < until:
            mix.add(at + rng.normal(0, .008), clap(), .5 * loudness(at), pan() * .8)
            at += step

    for name, secs, hold, times in (("roar", 4.2, 2.3, 2.0), ("cheer", 2.9, 1.2, 1.1)):
        mix = Mix(secs)
        for _ in range(int(people * times)):
            at = abs(rng.normal(0, .22)) if rng.random() < .55 else rng.uniform(0, hold)
            mix.add(at, shout(rng.choice(["yeah", "yeah", "woo", "come"]), rng.integers(20)), rng.uniform(.35, .8), pan())
        for _ in range(people // (1 if name == "roar" else 2)):
            clapping(mix, (.2, .7), secs - .4, lambda at, hold=hold: np.exp(-max(0, at - hold) * .9))
        for _ in range(2 if big else 1):
            mix.add(rng.uniform(.3, hold), whistle(), .8, pan())
        save(f"{name}{end}", mix.finish(echo, wet, .13 if big else .1, fade=True))

    mix = Mix(4.2)
    for _ in range(people):
        clapping(mix, (0, .5), rng.uniform(2.4, 3.9), lambda at: 1)
    save(f"applause{end}", mix.finish(echo, wet, .06))

    for name, secs, late, up, level in (("ooh", 2.4, (0, .09), .98, .09), ("aww", 2.4, (0, .14), .98, .09), ("hey", .9, (.03, .03), 1, .1)):
        mix = Mix(secs)
        for i in range(people):
            mix.add(abs(rng.normal(*late)), shout(name, i, up), rng.uniform(.35, .7), pan())
        save(f"{name}{end}", mix.finish(echo, wet, level))

    mix = Mix(14, loop=True)
    for i in crowd[:12 if big else 3]:
        for k in [0, 1, 2] * (2 if big else 1):
            talk = faster(voices[f"chat{k}", i], rng.uniform(.95, 1.06))
            mix.add(rng.uniform(0, 14), even(band(talk, 160, 3600, 1)), rng.uniform(.25, .7), pan())
    save(f"murmur{end}", mix.finish(echo, wet, .075 if big else .05))


if __name__ == "__main__":
    if len(sys.argv) != 2 or not Path(sys.argv[1]).is_file():
        sys.exit(__doc__)
    OUT.mkdir(exist_ok=True)
    spoken = speak_all(sys.argv[1])
    big_hall(spoken)
    small_room(spoken, "_home", 8, room(.22, 28, 200, 5000), .22)
    small_room(spoken, "_club", 26, room(.6, 10, 200, 5000), .35)
