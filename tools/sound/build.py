"""Rebuild Grimpack's sampled instruments and effects. See docs/SOUND.md.
CC0 recordings are pinned by commit and Git blob ID in sources.json.
The game itself has no Python, server or build requirement.
"""
import argparse
import base64
import hashlib
import json
import subprocess
import urllib.parse
import urllib.request
from pathlib import Path

import numpy as np
import scipy.signal as sig
import soundfile as sf

HERE = Path(__file__).resolve().parent
ASSETS = HERE.parent.parent / "assets"
RATE = 32000
RNG = np.random.default_rng(1877)
SOURCES = json.loads((HERE / "sources.json").read_text())
CACHE = None
USED = set()


def sample_path(key):
    if key.startswith("*"):
        return ASSETS / "sfx" / (key[1:] + ".mp3")
    item = SOURCES[key]
    path = CACHE / (key + ".wav")
    if not path.exists():
        url = "https://raw.githubusercontent.com/sgossner/{}/{}/{}".format(
            item["repo"], item["commit"], urllib.parse.quote(item["path"]))
        print("Fetching", item["path"])
        with urllib.request.urlopen(url, timeout=50) as f:
            path.write_bytes(f.read())
    b = path.read_bytes()
    if hashlib.sha1(b"blob %d\0" % len(b) + b).hexdigest() != item["sha"]:
        raise ValueError(f"{path} did not match the source manifest")
    USED.add(key)
    return path


def N(seconds):
    return round(seconds * RATE)


def time(seconds):
    return np.arange(N(seconds)) / RATE


def norm(a):
    return a / max(1e-9, np.max(np.abs(a)))


def filt(a, lo=0, hi=0):
    for freq, mode in ((lo, "high"), (hi, "low")):
        if freq:
            a = sig.sosfilt(sig.butter(2, freq, mode, fs=RATE, output="sos"), a)
    return a


def fade(a, attack=.001, release=.02):
    a = a.copy()
    if attack > 0:
        n = min(len(a), N(attack))
        a[:n] *= np.linspace(0, 1, n)
    if release > 0:
        n = min(len(a), N(release))
        a[-n:] *= np.linspace(1, 0, n)
    return a


def rec(name, dur, rate=1., offset=0, attack=.001, release=.06, lo=32, hi=0):
    a, sr = sf.read(sample_path(name), always_2d=True)
    a = a.mean(axis=1)
    if offset == 0:
        # Keep the leading edge of plucks and spiccato. Long bowed samples
        # may have several hundred milliseconds of silence before the bow.
        start = max(0, np.flatnonzero(abs(a) > abs(a).max() * .031)[0] - round(.003 * sr))
    else:
        start = round(sr * offset)
    a = sig.resample_poly(a[start:start + round(sr * (dur * rate + .01))], RATE,
                          round(sr * rate))[:N(dur)]
    a = np.pad(a, (0, N(dur) - len(a)))
    return norm(fade(filt(a, lo, hi), attack, release))


def mix(*parts):
    # Each part is (gain, signal[, start seconds]).
    out = np.zeros(max(len(a) + N(at[0] if at else 0) for _, a, *at in parts))
    for gain, a, *at in parts:
        i = N(at[0] if at else 0)
        out[i:i + len(a)] += gain * a
    return out


def noise(dur, lo, hi, attack=.002, release=.08):
    return norm(fade(filt(RNG.normal(size=N(dur)), lo, hi), attack, release))


def sweep(dur, f0, f1, decay, attack=.003, shape=25):
    t = time(dur)
    hz = f1 + (f0 - f1) * np.exp(-t * shape)
    return norm(fade(np.sin(np.cumsum(hz) * (2 * np.pi / RATE)) * np.exp(-t * decay), attack, .04))


def wind(dur, up, lo, hi, peak):
    t = time(dur)
    a = noise(dur, lo, hi, .02, .08)
    a *= np.interp(t, [0, peak, dur], [0, 1, 0]) ** 2
    x = np.linspace(0., 1., len(t))
    return norm(np.interp(x + (1 if up else -1) * .55 * (x * x - x), x, a))


def crush(a, drive=1.7):
    return np.tanh(a * drive)


def voice(dur, shapes, notes, breath=.2, growl=0., voices=5, attack=.12, release=.25):
    """Synthetic unvoiced air + vibrating glottis through moving vowel formants.
    Notes are frequencies (one value, or an equally spaced pitch contour).
    """
    bands = {
        "a": [(750, 105, 1.), (1130, 110, .8), (2450, 170, .62), (3620, 160, .19)],
        "e": [(510, 85, 1.), (1770, 120, .82), (2500, 170, .63), (3770, 180, .31)],
        "i": [(310, 68, .83), (2240, 115, 1.), (2920, 150, .81), (3870, 135, .28)],
        "o": [(415, 72, 1.), (815, 100, .65), (2440, 145, .4), (3470, 190, .19)],
        "u": [(350, 78, 1.), (605, 95, .71), (2140, 150, .37), (3490, 175, .14)],
        "s": [(1100, 140, .25), (2130, 140, .44), (4300, 480, 1.), (6580, 500, .58)],
    }
    t = time(dur)
    contour = np.interp(t, np.linspace(0, dur, len(notes)), notes)
    total = np.zeros_like(t)
    for _ in range(voices):
        detune = RNG.uniform(.992, 1.008)
        vibrato = RNG.uniform(4.4, 6.3) * t + RNG.random()
        flutter = noise(dur, 2, 19)
        f0 = contour * detune * (1 + np.sin(vibrato * 2 * np.pi) * .006 + flutter * (.012 + .33 * growl))
        cycle = np.cumsum(f0) / RATE + RNG.random()
        pulse = np.mod(cycle, 1.)
        src = np.sin(np.pi * np.minimum(1., pulse * 2)) ** 1.5
        src = filt(src - src.mean(), 50, 4000)
        # Add a sub-harmonic rattle and irregular glottal closure.
        src *= 1 + growl * (.76 * np.sin(cycle * np.pi) + .56 * flutter)
        src = np.diff(src, prepend=0.) * 12
        src += RNG.normal(size=len(t)) * breath * .082
        src *= 1 + .28 * noise(dur, 0, 13)
        size = RNG.uniform(.937, 1.065) * (1 - .28 * growl)
        syllables = {v: np.zeros_like(t) for v in sorted(set(shapes))}
        for vowel, y in syllables.items():
            for hz, width, amp in bands[vowel]:
                b, a = sig.iirpeak(hz * size, hz / width, RATE)
                y += amp * sig.lfilter(b, a, src)
        for i, v in enumerate(shapes):
            w = np.maximum(0., 1 - abs(t / dur * (len(shapes) - 1) - i))
            total += fade(syllables[v] * w, attack * RNG.uniform(.8, 1.5), release)
    return norm(filt(total, 75, 8500))


def orchestra():
    # Short notes are played from the bow. Use a second attack on repeated
    # notes. Long notes have natural tails even if a frame arrives late.
    d2 = rec("shortC1", .68, 1.122)
    d3 = rec("shortD2", .6)
    brass = rec("tromboneD#1", 2.6, .944, release=.52)
    tuba = rec("tubaD#1", 2.6, .944, release=.6)
    horn = rec("hornD2", 2.6, 1, attack=.025, release=.53)
    floor = rec("contraD1", 4.8, .5, release=.85, lo=20)
    reed = rec("organ13", 4.8, 1.122, release=.8)
    vamp = rec("celloC1", 4.8, 1.122, release=.82)
    pedal = sweep(4.8, 36.7, 36.7, .12, .12)
    choir = voice(4.8, "uoooaou", [145., 146.82, 146.82], .28, voices=12, attack=.46, release=.72)
    descant = voice(3.5, "aieaa", [296, 293.66, 293.66], .48, voices=10, attack=.3, release=.53)
    return {
        "low": mix((1, d2), (.36, rec("cspD1", .68)), (.3, d3)),
        "low2": mix((.94, rec("chopC1", .7, 1.122)), (.4, rec("cspD1", .71)), (.26, rec("chopD2", .6))),
        "mid": d3,
        "mid2": rec("chopD2", .6),
        "high": rec("violaD3", .72),
        "pizz": rec("pluckD2", .86, release=.25),
        "psaltery": rec("zither", 1.52, .89, release=.38, hi=7800),
        "harp": rec("harpD4", 2.6, 1.008, release=.5),
        "pedal": mix((.8, vamp), (.24, floor), (.25, reed), (.13, fade(pedal, .08, .8))),
        "organ": mix((.6, rec("organ01", 4.6, 1.122, release=.8)), (.65, reed),
                     (.35, rec("organ37", 4.8, 1.122, release=.85))),
        "cello": rec("celloD2", 4.8, release=.82),
        "strings": rec("violinD3", 4.7, .997, release=.71),
        "tremolo": rec("shakeD2", 2.95, 1.006, release=.36),
        "shiver": rec("tremD3", 3.3, 1.009, release=.53),
        "glass": rec("glass", 3.8, .925, .2, .25, .8),
        "choir": choir,
        "soprano": descant,
        "brass": crush(mix((.64, tuba), (.77, brass), (.6, horn), (.25, d2)), 1.27),
        "horn": rec("hornA2", 3.2, release=.42),
        "iron": rec("iron", 1.2, .74, release=.28, hi=8550),
        "roll": rec("roll", 2.3, 1, .25, .06, .13),
        "scrape": rec("bow", 2.7, .89, .39, .25, .4),
        "rise": mix((.64, rec("cymbal", 1.87, .75, release=.38)[::-1]), (.37, wind(2., True, 200, 4900, 1.88))),
        "wash": rec("cymbal", 2.05, .93, release=.52),
        "gong": rec("gongbig", 3.9, .81, release=.8),
    }


def effects():
    # Keep the foil from the original hand-drawn pack animation. The other
    # layers are performed, pitched and filtered as one hit before encoding.
    drum = rec("taiko", 1.58, 1.17, release=.53)
    frame = rec("frame", .9, .82, release=.33)
    kick = sweep(.55, 149, 50, 6, .002, 40)
    throb = sweep(.26, 103, 53, 15, .009, 23)
    slam = crush(mix((.65, kick), (.83, drum), (.4, frame), (.13, noise(.125, 65, 1090))))
    stick = rec("side", .25, .77)
    hand = rec("hand", .25, .85, hi=4600)
    crack = rec("*shoot", .18, .83, hi=6600)
    snap = rec("*hit", .21, .87, hi=5400)
    bone = rec("*die", .36, .68, release=.15)
    sweep_up = wind(.42, True, 270, 6350, .12)
    scrape = rec("scythe", .59, 1.03, hi=7400)
    metal = rec("iron2", .63, .55, release=.25, hi=6900)
    tinkle = rec("glassbell", .91, .743, release=.28, hi=7500)
    bell = rec("bell", 2.9, .998, release=.76)
    chime = rec("chime", 1.5, .996, release=.56)
    bass = rec("timp", 1.43, .88, release=.32)
    knock = sweep(.15, 314, 107, 26)
    death = voice(.75, "auo", [117, 81, 74, 58, 47, 42], 1.68, .95, 3, .019, .47)
    roar = voice(1.74, "eaaaou", [54, 100, 80, 89, 35], 1.71, 1., 4, .12, .61)
    cry = voice(1.79, "seeaaea", [379, 502, 549, 539, 558, 534, 519, 297], 2.1, .25, 6, .19, .76)
    crowd = voice(1.91, "eaaaeou", [185, 239, 229, 219, 158, 132], 2.39, .38, 8, .21, .83)
    choke = voice(.91, "oeaau", [61, 142, 115, 90, 63, 42], 2.53, .7, 3, .002, .57)
    rasp = voice(1.8, "suoaess", [0], 2, 0, 3, .23, .44)
    gasping = voice(.67, "aauo", [0], 1, .25, 2, .061, .51)
    inhale = voice(1.44, "ssueei", [0], 1, 0, 4, .68, .15)
    spark = noise(.28, 490, 5240, .001, .25)
    spark *= (.38 + .61 * noise(.28, 14, 144)) ** 2
    spark[:N(.19)] += sweep(.19, 3240, 635, 23, .001, 37) * .19
    return {
        "drum": slam,
        "frame": frame,
        "mute": rec("frame2", .37, .94),
        "hand": hand,
        "side": stick,
        "snare": rec("snare", .86, .89, release=.28),
        "timp": bass,
        "beat": mix((.82, throb), (.45, sweep(.17, 134, 61, 19, .005), .176),
                    (.18, noise(.39, 39, 262, .08, .24))),
        "bell": bell,
        "chime": chime,
        "spark": tinkle,
        "steel": metal,
        "peal": crush(mix((.7, rec("bell", 3.5, .5, release=1.09)), (.28, bell),
                          (.61, rec("gong", 2.2, .89, release=.81)), (.42, drum)), 1.22),
        "bolt": crush(mix((.62, stick), (.57, crack), (.48, knock), (.39, hand),
                          (.28, rec("pluckD2", .21, 1.49, hi=3700)), (.22, sweep_up, .013))),
        "strike": crush(mix((.73, snap), (.8, rec("frame2", .21, 1.31)), (.38, bone, .01),
                            (.56, sweep(.23, 276, 63, 17, .001, 51)), (.33, noise(.09, 650, 4490)))),
        "weight": crush(mix((.74, sweep(.39, 208, 67, 10, .001, 62)), (.61, stick),
                            (.71, bass), (.52, noise(.24, 156, 3180, .001, .23)), (.23, bone, .019))),
        "arc": crush(mix((1, spark), (.33, knock), (.38, crack, .029), (.21, snap, .08))),
        "rake": crush(mix((.56, scrape), (.65, sweep_up), (.36, metal), (.41, knock))),
        "break": crush(mix((.69, bone), (.62, snap, .08), (.29, noise(.5, 500, 4400, .009, .47)),
                           (.78, frame), (.33, sweep(.45, 177, 57, 12)))),
        "dispatch": mix((.64, bone), (.72, death), (.32, throb), (.33, stick, .041)),
        "dash": crush(mix((.76, wind(.38, False, 140, 3440, .067)), (.38, scrape),
                          (.25, rec("*dash", .39, .75, release=.22, hi=5800)),
                          (.41, sweep(.29, 435, 78, 13, .012, 19)), (.34, frame))),
        "punch": crush(mix((.66, kick), (.69, noise(.43, 50, 820, .004, .39)), (.42, bone),
                           (.53, rec("*hurt", .43, .9)), (.71, gasping, .024))),
        "thunder": crush(mix((.93, slam), (.61, rec("gongbig", 1.37, .63, release=.82)),
                             (.63, sweep(.85, 188, 39, 4, .002, 24)), (.68, wind(.91, False, 60, 2100, .042)))),
        "snarl": mix((.89, death), (.42, wind(.63, False, 164, 2090, .16))),
        "choke": crush(mix((.78, choke), (.56, noise(.46, 240, 1470, .025, .33)), (.31, bone))),
        "choirfall": mix((.66, crowd), (.52, roar), (.28, cry, .121), (.26, gasping)),
        "roar": crush(mix((.77, roar), (.29, rec("fall2", 1.75, .5, hi=1760)), (.44, wind(1.45, False, 74, 470, .28)))),
        "shriek": mix((.53, cry), (.68, crowd), (.51, rec("bow2", 1.76, 1.28, .7, .15, .49))),
        "whisper": rasp,
        "inhale": mix((.77, inhale), (.41, wind(1.51, True, 51, 1192, 1.42))),
        "gasp": gasping,
        "hex": mix((.64, sweep(.38, 520, 93, 8, .008, 9)), (.5, scrape), (.66, wind(.38, True, 109, 4840, .08))),
        "ash": mix((.71, rec("*ash", .21, .92, hi=5500)), (.64, tinkle)),
        "crinkle": rec("*crinkle", .37, hi=7050),
        "rip": rec("*rip", .56, release=.16, hi=8100),
        "tear": rec("*tear", 1.09, release=.3, hi=9000),
        "flip": rec("*flip", .51, hi=8300),
        "set": mix((.62, stick), (.73, throb), (.62, rec("*place", .29, hi=2850))),
    }


def print_bank(name, samples, dest, preview):
    # A click outside the playable region lets Safari and Chromium agree on
    # offsets even on devices whose MP3 decoders keep the encoder delay.
    marker = np.zeros(N(.19))
    marker[N(.06)] = .9
    clips = [marker]
    cursor = len(marker)
    table = {}
    for key, signal in samples.items():
        a = fade(filt(signal, 27), .0004, .01)
        energy = np.cumsum(np.square(a))
        n = min(N(.085), len(a) - 1)
        loud = np.sqrt(np.max((energy[n:] - energy[:-n]) / n))
        a *= min(.79 / np.max(abs(a)), .169 / loud)
        table[key] = [round(cursor / RATE, 5), round(len(a) / RATE, 5)]
        pad = np.zeros(N(.035))
        clips.extend((a, pad))
        cursor += len(a) + len(pad)
        if preview:
            sf.write(preview / (key + ".wav"), a, RATE, subtype="PCM_24")
    b = subprocess.run(["ffmpeg", "-hide_banner", "-loglevel", "error", "-f", "f32le",
                        "-ar", str(RATE), "-ac", "1", "-i", "pipe:0", "-c:a", "libmp3lame",
                        "-q:a", "2", "-map_metadata", "-1", "-f", "mp3", "pipe:1"],
                       input=np.concatenate(clips).astype("<f4").tobytes(), check=True,
                       stdout=subprocess.PIPE).stdout
    data = base64.b64encode(b).decode()
    payload = json.dumps([name, table, data], separators=(",", ":"))
    script = "/* Generated by tools/sound/build.py */\n(window.GrimSounds ||= []).push(" + payload + ");\n"
    (dest / (name + ".js")).write_text(script)
    print(f"{name}: {len(samples)} sounds, {cursor / RATE:.1f}s, {len(b) // 1024} KiB MP3")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--cache", type=Path, required=True, help="external directory for original WAVs")
    parser.add_argument("--dest", type=Path, default=ASSETS / "choir")
    parser.add_argument("--preview", type=Path, help="optional directory for individual sounds")
    args = parser.parse_args()
    CACHE = args.cache
    for folder in (CACHE, args.dest, args.preview):
        if folder:
            folder.mkdir(parents=True, exist_ok=True)
    print_bank("foley", effects(), args.dest, args.preview)
    print_bank("orchestra", orchestra(), args.dest, args.preview)
    if USED != set(SOURCES):
        print("Unused sources:", " ".join(sorted(set(SOURCES) - USED)))
