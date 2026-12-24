"""Turns a dry spoken line into the arena announcer: bigger, hotter, wider, always equally loud."""
import subprocess
import numpy as np
from scipy import signal

SR = 44100


def trim(x, sr, floor_db=-38, pre=0.035, post=0.05):
    # Starts a little early: the breath of a K or an H is quiet but it is what makes the word.
    n = int(0.01 * sr)
    env = np.sqrt(np.convolve(x ** 2, np.ones(n) / n, 'same'))
    on = np.where(env > env.max() * 10 ** (floor_db / 20))[0]
    a, b = max(0, on[0] - int(pre * sr)), min(len(x), on[-1] + int(post * sr))
    y = x[a:b].copy()
    f = min(len(y) // 4, int(0.004 * sr))
    y[:f] *= np.linspace(0, 1, f)
    g = min(len(y) // 4, int(0.04 * sr))
    y[-g:] *= np.linspace(1, 0, g) ** 1.5
    return y


def ffmpeg(x, chain, sr=SR):
    p = subprocess.run(['ffmpeg', '-v', 'error', '-f', 'f32le', '-ar', str(sr), '-ac', '1', '-i', '-', '-af', chain,
                        '-f', 'f32le', '-ar', str(sr), '-ac', '1', '-'], input=x.astype('<f4').tobytes(), capture_output=True, check=True)
    return np.frombuffer(p.stdout, '<f4').astype(np.float64)


def biquad(x, kind, f, gain=0.0, q=0.7):
    a = 10 ** (gain / 40)
    w = 2 * np.pi * f / SR
    c, s = np.cos(w), np.sin(w)
    al = s / (2 * q)
    if kind == 'peak':
        b, d = [1 + al * a, -2 * c, 1 - al * a], [1 + al / a, -2 * c, 1 - al / a]
    else:
        r = 2 * np.sqrt(a) * al
        k = 1 if kind == 'low' else -1
        b = [a * ((a + 1) - k * (a - 1) * c + r), k * 2 * a * ((a - 1) - k * (a + 1) * c), a * ((a + 1) - k * (a - 1) * c - r)]
        d = [(a + 1) + k * (a - 1) * c + r, -k * 2 * ((a - 1) + k * (a + 1) * c), (a + 1) + k * (a - 1) * c - r]
    return signal.lfilter(np.array(b) / d[0], np.array(d) / d[0], x)


def filt(x, kind, f, order=2):
    return signal.sosfilt(signal.butter(order, f, kind, fs=SR, output='sos'), x)


def compress(x, thr_db, ratio, attack=0.004, release=0.09):
    """Feed-forward compressor on a smoothed level; the threshold is relative to the line's own loud parts."""
    n = int(0.006 * SR)
    lev = np.sqrt(np.convolve(x ** 2, np.ones(n) / n, 'same')) + 1e-9
    ref = np.percentile(lev, 95)
    over = np.maximum(0, 20 * np.log10(lev / ref) - thr_db)
    want = over * (1 - 1 / ratio)
    ca, cr = np.exp(-1 / (attack * SR)), np.exp(-1 / (release * SR))
    red = np.empty_like(want)
    g = 0.0
    for i, w in enumerate(want):
        c = ca if w > g else cr
        g = c * g + (1 - c) * w
        red[i] = g
    return x * 10 ** (-red / 20)


def saturate(x, drive):
    """Soft, slightly uneven clipping (warm even harmonics), oversampled so it never aliases into metal."""
    up = signal.resample_poly(x, 4, 1) * drive
    y = np.tanh(up + 0.12) - np.tanh(0.12)
    return signal.resample_poly(y, 1, 4)[:len(x)] / np.tanh(drive)


def room(x, wet_db=-15.0, slap_db=-15.0, rt=0.42, tail=0.55, seed=7):
    """Arena slap plus a short, dark plate. The tail stops early so the next line stays clean."""
    r = np.random.default_rng(seed)
    n = int(tail * SR)
    t = np.arange(n) / SR
    ir = r.standard_normal(n) * 10 ** (-3 * t / rt) * np.minimum(1, t / 0.012)
    ir *= np.minimum(1, (tail - t) / 0.12)
    ir = filt(filt(ir, 'highpass', 260), 'lowpass', 4800)
    ir /= np.sqrt((ir ** 2).sum())
    pre = int(0.018 * SR)
    pad = np.concatenate([x, np.zeros(n + int(0.12 * SR))])
    wet = signal.fftconvolve(x, ir)
    out = pad.copy()
    out[pre:pre + len(wet)] += wet[:len(out) - pre] * 10 ** (wet_db / 20)
    dark = filt(filt(x, 'highpass', 300), 'lowpass', 3000)
    for delay, db in ((0.093, slap_db), (0.171, slap_db - 6)):
        d = int(delay * SR)
        m = min(len(dark), len(out) - d)
        out[d:d + m] += dark[:m] * 10 ** (db / 20)
    return out


def kweight(x):
    y = signal.lfilter([1.5308412300503478, -2.6509799951547297, 1.1690790799215869], [1, -1.6636551132560204, 0.7125954280732254], x)
    return signal.lfilter([1, -2, 1], [1, -1.9891696736297957, 0.9891990357870394], y)


def lufs(x):
    """BS.1770 gated loudness of a mono clip that plays in both speakers (coefficients for 44.1 kHz)."""
    y = kweight(x) ** 2
    n, h = int(0.4 * SR), int(0.1 * SR)
    if len(y) < n:
        y = np.pad(y, (0, n - len(y)))
    p = np.array([y[i:i + n].mean() for i in range(0, len(y) - n + 1, h)]) * 2 + 1e-12
    db = lambda v: -0.691 + 10 * np.log10(v)
    p = p[db(p) > -70]
    p = p[db(p) > db(p.mean()) - 10]
    return db(p.mean())


def true_peak(x):
    return 20 * np.log10(np.abs(signal.resample_poly(x, 4, 1)).max() + 1e-12)


def limit(x, ceiling_db=-1.6):
    c = 10 ** (ceiling_db / 20)
    n = len(x)
    pk = np.abs(signal.resample_poly(x, 4, 1))[:4 * n].reshape(n, 4).max(1)
    g = np.minimum(1, c / np.maximum(pk, 1e-9))
    w = int(0.004 * SR) | 1
    from scipy.ndimage import minimum_filter1d
    g = minimum_filter1d(g, 2 * w + 1)
    win = np.hanning(w + 2)[1:-1]
    g = np.convolve(np.pad(g, w // 2, 'edge'), win / win.sum(), 'valid')
    return x * g


def master(x, target=-14.0, ceiling=-1.6):
    for _ in range(6):
        x = limit(x * 10 ** ((target - lufs(x)) / 20), ceiling)
    return x


def arena(dry, sr, drop=0.90, sub_db=-13.0, drive=1.7, low=4.0, presence=2.0, air=1.5, wet_db=-16.0, slap_db=-15.5, target=-14.0):
    """The whole chain. `drop` lowers pitch and body together (a bigger chest) and slows the line a little."""
    x = trim(dry, sr)
    x = signal.resample_poly(x, *_ratio(SR / sr / drop))
    x /= np.abs(x).max()
    x = filt(x, 'highpass', 70)
    # An octave below, felt more than heard: only its low end, so it never sounds like a second person.
    sub = ffmpeg(np.pad(x, (0, SR // 5)), 'rubberband=pitch=0.5:formant=shifted:transients=smooth')[:len(x)]
    sub = np.pad(sub, (0, len(x) - len(sub)))
    sub = filt(filt(sub, 'lowpass', 420), 'highpass', 55)
    x = compress(x, -14, 3.0)
    x = x + sub * (np.sqrt((x ** 2).mean() / ((sub ** 2).mean() + 1e-12)) * 10 ** (sub_db / 20))
    x = biquad(x, 'low', 170, low)
    x = biquad(x, 'peak', 420, -3.0, 0.9)
    x = saturate(x / np.abs(x).max(), drive)
    x = biquad(x, 'peak', 2700, presence, 0.8)
    x = biquad(x, 'high', 6200, air)
    x = compress(x, -8, 2.5, 0.002, 0.06)
    x = filt(x, 'highpass', 75)
    x = room(x, wet_db, slap_db)
    x = master(x, target)
    f = int(0.05 * SR)
    x[-f:] *= np.linspace(1, 0, f)
    return x


def _ratio(r):
    from fractions import Fraction
    f = Fraction(r).limit_denominator(400)
    return f.numerator, f.denominator


def pitch(x, sr, lo=60, hi=420):
    """Median voiced pitch in Hz (autocorrelation), 0 if nothing is voiced."""
    n, h = int(0.045 * sr), int(0.01 * sr)
    win = np.hanning(n)
    ac = lambda v: np.fft.irfft(np.abs(np.fft.rfft(v, 4 * n)) ** 2)
    w = ac(win)
    found, level = [], []
    for i in range(0, len(x) - n, h):
        f = x[i:i + n] - x[i:i + n].mean()
        c = ac(f * win) / (w + 1e-9 * w[0])
        a, b = int(sr / hi), int(sr / lo)
        s = c[a:b]
        j = int(s.argmax())
        if c[0] <= 1e-9 or s[j] < 0.45 * c[0]:
            continue
        k = int(np.where(s > 0.9 * s[j])[0][0])
        while k + 1 < len(s) and s[k + 1] > s[k]:
            k += 1
        found.append(sr / (a + k))
        level.append(np.sqrt((f ** 2).mean()))
    found, level = np.array(found), np.array(level)
    return float(np.median(found[level > 0.25 * level.max()])) if len(found) else 0.0


def tilt(x, sr):
    """How bright the voice is: 1-5 kHz against 80 Hz-1 kHz, in dB. Shouting pushes it up."""
    p, f = np.abs(np.fft.rfft(x)) ** 2, np.fft.rfftfreq(len(x), 1 / sr)
    band = lambda a, b: 10 * np.log10(p[(f >= a) & (f < b)].sum() + 1e-12)
    return band(1000, 5000) - band(80, 1000)
