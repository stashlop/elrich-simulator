"""Composes the scary music and sounds of the game from nothing: no recordings, no samples.

usage: python scripts/dread.py [out-dir]            (needs numpy, and ffmpeg on the path)

music_dread.ogg  played while something is close: drone, bowed clusters, far bells. Ends where it begins, so it repeats without a seam
swell.ogg        strings that climb and stop dead, for the moment something comes near
hit.ogg          the blow under a sudden scare
bell.ogg         one far bell, now and then on an empty road
music_home.ogg   “Come Home, Elrich”, the score of the game, also under the credits: a broken music box plays a lullaby, and somebody hums along
"""
import subprocess, sys
from pathlib import Path
import numpy as np

SR = 44100; OUT = Path(sys.argv[1] if len(sys.argv) > 1 else Path(__file__).resolve().parent.parent / 'public/assets/audio'); R = np.random.default_rng(1207)
time = lambda s: np.arange(int(s * SR)) / SR
note = lambda n: 440 * 2 ** ((n - 69) / 12)


def band(x, lo, hi, soft=0.35):
    """Keeps lo to hi hertz, with gentle edges. Works in a circle, so loops stay whole."""
    f = np.fft.rfftfreq(len(x), 1 / SR) + 1e-3; return np.fft.irfft(np.fft.rfft(x) / (1 + (lo / f) ** (2 / soft)) / (1 + (f / hi) ** (2 / soft)), len(x))


def hall(x, secs, wet, seed, ring=False):
    """A large dark room. ring: the tail runs back into the beginning."""
    t = time(secs); ir = band(np.random.default_rng(seed).standard_normal(len(t)) * np.exp(-t * 6.2 / secs) * np.minimum(1, t / 0.02), 120, 3200); ir /= np.sqrt((ir ** 2).sum()); n = len(x) if ring else len(x) + len(t)
    y = np.fft.irfft(np.fft.rfft(x, n) * np.fft.rfft(ir, n), n); return np.pad(x, (0, n - len(x))) + y * wet


def saw(f, phase=0.0):
    """Sawtooth of a changing pitch, dull at the top so that it does not whistle."""
    p = np.cumsum(f) / SR + phase; return sum(np.sin(2 * np.pi * k * p) / k * (f * k < 9000) for k in range(1, 15))


def bow(n, secs, voices=5, spread=0.012, shiver=0.0):
    t = time(secs); out = np.zeros(len(t))
    for _ in range(voices): out += saw(note(n) * (1 + R.uniform(-spread, spread) + 0.004 * np.sin(2 * np.pi * (R.uniform(4, 6.2) * t + R.random())))) if not shiver else saw(note(n) * (1 + R.uniform(-spread, spread)) * np.ones(len(t))) * (1 - shiver * (0.5 + 0.5 * np.sin(2 * np.pi * 13 * t + R.random())))
    return out / voices


def bell(n, secs=6.0):
    """Cracked and slightly out of tune with itself."""
    t = time(secs); f = note(n); return sum(a * np.sin(2 * np.pi * f * r * t + R.random()) * np.exp(-t * d) for r, a, d in [(0.5, 0.5, 0.55), (1, 1, 0.8), (1.006, 0.7, 0.75), (1.19, 0.6, 1.1), (1.56, 0.35, 1.6), (2.02, 0.4, 2.1), (2.74, 0.22, 3.2), (4.1, 0.1, 5)]) * np.minimum(1, t / 0.004)


def boom(f=46, secs=2.2): t = time(secs); return np.sin(2 * np.pi * np.cumsum(f * (1 + 1.4 * np.exp(-t * 22))) / SR) * np.exp(-t * 2.6)


def save(name, chans, peak, q=4):
    x = np.stack(chans, 1); x = np.tanh(x / np.abs(x).max() * 1.3); x *= peak / np.abs(x).max(); raw = (x * 32767).astype('<i2').tobytes()
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 's16le', '-ar', str(SR), '-ac', str(len(chans)), '-i', '-', '-c:a', 'libvorbis', '-q:a', str(q), str(OUT / name)], input=raw, check=True); print(name, round(len(x) / SR, 2), 's')


def dread(L=56):
    t = time(L); w = lambda k: 2 * np.pi * k * t / L; side = [np.zeros(len(t)), np.zeros(len(t))]
    def put(x, at, pan, gain):
        i = (int(at * SR) + np.arange(len(x))) % len(t)
        for s, g in zip(side, (np.cos(pan * np.pi / 2), np.sin(pan * np.pi / 2))): np.add.at(s, i, x * g * gain)
    whole = lambda f: round(f * L)  # a pitch that fits the loop exactly
    for f, a, k in [(36.7, 0.14, 3), (69.3, 0.13, 5), (73.4, 0.15, 4), (103.8, 0.07, 7), (146.8, 0.05, 5), (155.6, 0.045, 3)]:
        for s, ph in zip(side, (0, 1.9)): s += a * np.sin(w(whole(f)) + 0.6 * np.sin(w(k) + ph)) * (0.7 + 0.3 * np.sin(w(k) + ph))
    for s, seed in zip(side, (5, 6)): s += band(np.random.default_rng(seed).standard_normal(len(t)), 180, 520, 0.6) * (0.5 + 0.5 * np.sin(w(6) + seed)) ** 3 * 0.9  # something breathing out
    for at, notes, secs, pan in [(6, (50, 51, 56), 9, 0.3), (21, (49, 50, 57), 8, 0.7), (33, (62, 63, 68, 69), 11, 0.45), (46.5, (50, 51, 55, 56), 8, 0.6)]:
        e = np.sin(np.pi * np.linspace(0, 1, int(secs * SR)) ** 1.7) ** 1.6
        for n in notes: put(band(bow(n, secs, shiver=0.7 if n > 60 else 0), 90, 1300) * e, at, pan + R.uniform(-0.15, 0.15), 0.42)
    for at, n, pan in [(3, 74, 0.2), (12.5, 68, 0.8), (13.4, 67, 0.75), (28, 75, 0.35), (40.5, 74, 0.7), (41.7, 68, 0.6), (52, 63, 0.4)]: put(bell(n), at, pan, 0.2)
    for at in (0.4, 1.05, 18.2, 18.85, 31.6, 44.3, 44.95): put(boom(52), at, 0.5, 0.5)
    save('music_dread.ogg', [hall(s, 4.5, 0.55, 20 + i, ring=True) for i, s in enumerate(side)], 0.8, 5)


def swell(L=3.4):
    t = time(L); u = t / L; e = np.exp((u - 1) * 4.2) * np.minimum(1, t / 0.3); out = np.zeros(len(t))
    for i in range(14): a, b = R.uniform(46, 58), 70 + i * 0.55; out += saw(note(a + (b - a) * u ** 2.4), R.random()) * (1 - 0.6 * (0.5 + 0.5 * np.sin(2 * np.pi * np.cumsum(6 + 12 * u) / SR + i)))
    out = (band(out, 150, 4200) / 5 + band(R.standard_normal(len(t)), 900, 5000) * u ** 3 * 0.5) * e; out[-220:] *= np.linspace(1, 0, 220); save('swell.ogg', [hall(out, 1.6, 0.3, 31)], 0.85)


def hit(L=2.6):
    t = time(L); out = boom(38, L) * 1.5 + band(R.standard_normal(len(t)), 500, 7000) * np.exp(-t * 26) * 1.1
    for n in (38, 39, 44, 45, 50, 51): out += band(bow(n, L, 3, 0.02), 60, 2600) * np.exp(-t * 2.4) * np.minimum(1, t / 0.006) * 0.42
    for f in (1310, 1873, 2411, 3170): out += np.sin(2 * np.pi * f * t) * np.exp(-t * 3.4) * 0.1
    save('hit.ogg', [hall(out, 3, 0.45, 41)], 0.92)


def box(n, secs=3.2):
    """One tooth of a music box that has been left in the rain."""
    t = time(secs); f = note(n) * (1 + 0.004 * np.sin(2 * np.pi * 0.7 * t + R.random() * 6) + R.uniform(-0.004, 0.004)); p = 2 * np.pi * np.cumsum(f) / SR
    return (np.sin(p) * np.exp(-t * 1.9) + 0.4 * np.sin(p * 2.003) * np.exp(-t * 3) + 0.22 * np.sin(p * 5.41) * np.exp(-t * 9) + 0.1 * np.sin(p * 8.9) * np.exp(-t * 20)) * np.minimum(1, t / 0.002)


def hum(n, secs, last):
    """A closed mouth, sliding into the note from the one before."""
    t = time(secs); slide = note(last) + (note(n) - note(last)) * np.minimum(1, t / 0.28) ** 0.6; f = slide * (1 + 0.009 * np.sin(2 * np.pi * 5.1 * t) * np.minimum(1, t / 0.9)); x = saw(f, R.random()) + 0.6 * saw(f * 1.004, R.random())
    return (band(x, 200, 420, 0.5) + 0.35 * band(x, 700, 1150, 0.4) + 0.02 * band(R.standard_normal(len(t)), 900, 3000)) * np.minimum(1, t / 0.22) * np.minimum(1, (secs - t) / 0.3)


def lullaby(beat=0.86):
    """Three beats to a bar, 32 bars: alone, with a hum, with strings, and at last falling apart. Repeats without a seam."""
    L = 96 * beat; n = int(L * SR); side = [np.zeros(n), np.zeros(n)]
    def put(x, at, pan, gain):
        i = (int(at * beat * SR) + np.arange(len(x))) % n
        for s, g in zip(side, (np.cos(pan * np.pi / 2), np.sin(pan * np.pi / 2))): np.add.at(s, i, x * g * gain)
    A = [(74, 2), (77, 1), (76, 2), (74, 1), (81, 2), (79, 1), (77, 3), (77, 2), (76, 1), (74, 2), (70, 1), (73, 2), (76, 1), (74, 3)]
    B = [(81, 2), (82, 1), (81, 2), (77, 1), (79, 2), (77, 1), (76, 3), (74, 2), (76, 1), (77, 2), (74, 1), (73, 2), (69, 1), (75, 3)]  # the last note is wrong
    chords = [(38, 53, 57), (38, 53, 57), (36, 52, 57), (34, 50, 53), (43, 50, 58), (43, 50, 55), (45, 49, 55), (38, 53, 57)]; at = 0.0
    for verse, tune in enumerate((A, A, B, A)):
        last = tune[0][0] - 12
        for n0, d in tune:
            late = R.uniform(0, 0.05) + (0.16 * max(0, at - 84) / 12 if verse == 3 else 0); put(box(n0), at + late, 0.42, 0.3)
            if verse in (0, 2) and d == 2 and R.random() < 0.5: put(box(n0 + 12, 1.6), at + 1.5, 0.7, 0.08)
            if verse in (1, 2): put(hum(n0 - 12, d * beat * 1.06, last), at, 0.58, 0.34); last = n0 - 12
            if verse == 3: put(hum(n0 - 24, d * beat * 1.06, last - 12 if last > 60 else last), at + 0.1, 0.4, 0.3); last = n0 - 24
            at += d
        for bar, (lo, *up) in enumerate(chords):
            b = verse * 24 + bar * 3; put(boom(note(lo) * (0.5 if lo > 40 else 1), 2.4), b, 0.5, 0.3)
            for k, u in enumerate(up): put(box(u + 12, 2), b + 1 + k, 0.25, 0.1)
            if verse >= 2:
                secs = 3 * beat * 1.35; e = np.sin(np.pi * np.linspace(0, 1, int(secs * SR))) ** 0.8
                for u in (*up, *((up[0] + 1,) if verse == 3 and bar % 2 else ())): x = band(bow(u, secs, shiver=0.5 if verse == 3 else 0), 100, 1500); put(x[:len(e)] * e[:len(x)], b, R.uniform(0.2, 0.8), 0.2)
    t = np.arange(n) / SR; w = 2 * np.pi / (n / SR)
    for s, ph in zip(side, (0, 1.7)): s += 0.09 * np.sin(w * round(36.7 * n / SR) * t + 0.5 * np.sin(w * 4 * t + ph)) + band(np.random.default_rng(60 + int(ph)).standard_normal(n), 250, 900, 0.6) * (0.5 + 0.5 * np.sin(w * 7 * t + ph)) ** 3 * 0.12
    for b, m in ((23, 62), (47, 61), (71, 63), (94, 62)): put(bell(m), b, 0.75, 0.1)
    save('music_home.ogg', [hall(s, 3.6, 0.42, 70 + i, ring=True) for i, s in enumerate(side)], 0.8, 4)


if __name__ == '__main__': dread(); swell(); hit(); save('bell.ogg', [band(hall(bell(66, 5), 5, 1.6, 51), 150, 2600)], 0.7); lullaby()
