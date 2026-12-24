"""Renders every announcer clip in assets/voice (and its index.js) with voices that run on this PC.

    python tools/make-voice.py                 all clips
    python tools/make-voice.py fight "k o"     just these lines
    python tools/make-voice.py --check         only transcribe and measure what is there
    python tools/make-voice.py --reuse         choose again among the tries of the last full run (--all: hear every one)

1. Ming 3.0 TTS (MIT) invents a ring announcer from a written description: no real person's voice is involved.
2. It then shouts every line in that same invented voice, several tries each (REF below is its only reference).
3. Whisper listens to every try; the clearest, most energetic one that also stays in character wins.
4. tools/voice_dsp.py makes it big: lower, octave layer, compression, saturation, arena slap, equal loudness.

Needs: audio.cpp and the Ming model (AUDIOCPP, MING below), soundfile, scipy, openai-whisper, kokoro-onnx (only
its phonemizer, to compare how things sound rather than how they are spelled) and ffmpeg with librubberband.
"""
import difflib
import json
import os
import re
import subprocess
import sys
import tempfile

import numpy as np
import soundfile as sf

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from voice_dsp import SR, arena, lufs, pitch, tilt, true_peak  # noqa: E402

OUT = os.path.join(HERE, '..', 'assets', 'voice')
KIT = 'D:/01 Emergency AI Kit/4 Voice, Speech & Music'
AUDIOCPP = os.environ.get('AUDIOCPP', f'{KIT}/audio.cpp/cuda-12.4/audiocpp_cli.exe')
MING = os.environ.get('MING', f'{KIT}/Ming-3.0-TTS/ming-3.0-tts-0.5b-bf16.gguf')
WORK = os.environ.get('VOICE_WORK', os.path.join(tempfile.gettempdir(), 'dp-voice'))
BITRATE = '72k'
WHO = 'A middle-aged man, wrestling ring announcer, loud, hyped, theatrical, big chest voice, low pitch.'
WHO_SEED = 1895
REF = 'Ladies and gentlemen! Are you ready? The biggest battle in the world starts right now!'
SEEDS = [int(v) for v in os.environ.get('VOICE_SEEDS', '1895,7,21,42').split(',')]

# How each name must sound (IPA), and spellings that get the voice to say it that way.
NAMES = {
    'danzig': ('dˈænzɪɡ', ['Danzigg', 'Dan-zig']), 'pumpkin': ('pˈʌmpkɪn', ['Pumpkin']), 'kitty': ('kˈɪɾi', ['Kitty', 'Kit-tee']),
    'atreyu': ('ətɹˈeɪuː', ['Uh-tray-you', 'Atrayoo']), 'shiloh': ('ʃˈaɪloʊ', ['Shy-low', 'Shiloh']),
    'kyla': ('kˈaɪlə', ['Kyla', 'Kai-luh']), 'tahoe tessie': ('tˈɑːhˌoʊ tˈɛsi', ['Tahoe Tessie', 'Tah-ho Tessy']),
    'clawdius': ('klˈɔːdiəs', ['Clawdius', 'Claudius']), 'mount rose yeti': ('mˈaʊnt ɹˈoʊz jˈɛɾi', ['Mount Rose Yeti']),
    'suck o tron 9000': ('sˈʌk ˌoʊ tɹˈɑːn nˈaɪn θˈaʊzənd', ['Suck-oh-tron nine thousand', 'Suckotron nine thousand']),
}
PAIRS = [('danzig', 'pumpkin'), ('pumpkin', 'danzig'), ('kitty', 'danzig'), ('atreyu', 'shiloh'), ('shiloh', 'atreyu'), ('kyla', 'pumpkin')]

# key (what the game asks for, letters and digits only) -> (sound, spellings, number of different takes)
LINES = {
    'fight': ('fˈaɪt', ['Fight!'], 3),
    'k o': ('kˈeɪ ˈoʊ', ['Kay, oh!', 'K.O.!', 'Kay-oh!'], 3),
    'round 1': ('ɹˈaʊnd wˈʌn', ['Round one!'], 2),
    'round 2': ('ɹˈaʊnd tˈuː', ['Round two!'], 1),
    'round 3': ('ɹˈaʊnd θɹˈiː', ['Round three!'], 1),
    'round 4': ('ɹˈaʊnd fˈoːɹ', ['Round four!'], 1),
    'round 5': ('ɹˈaʊnd fˈaɪv', ['Round five!'], 1),
    'go': ('ɡˈoʊ', ['Go!', 'Gooo!'], 2),
    'time': ('tˈaɪm', ['Time!'], 1),
    'draw': ('dɹˈɔː', ['Draw!'], 1),
    'new record': ('nˈuː ɹˈɛkɚd', ['New record!'], 1),
    'rampage': ('ɹˈæmpeɪdʒ', ['Rampage!'], 1),
    'free for all': ('fɹˈiː fɔːɹ ˈɔːl', ['Free for all!'], 1),
    'stage 1': ('stˈeɪdʒ wˈʌn', ['Stage one!'], 1),
    'stage 2': ('stˈeɪdʒ tˈuː', ['Stage two!'], 1),
    'stage 3': ('stˈeɪdʒ θɹˈiː', ['Stage three!'], 1),
    'stage 4': ('stˈeɪdʒ fˈoːɹ', ['Stage four!'], 1),
    'finale': ('fɪnˈæli', ['Finale!', 'Fin-alley!'], 1),
    'the army is here': ('ðɪ ˈɑːɹmi ɪz hˈɪɹ', ['The army is here!'], 1),
    'air support inbound': ('ˈɛɹ səpˈoːɹt ˈɪnbˌaʊnd', ['Air support inbound!'], 1),
    '30 seconds': ('θˈɜːɾi sˈɛkəndz', ['Thirty seconds!'], 1),
    '10 seconds': ('tˈɛn sˈɛkəndz', ['Ten seconds!'], 1),
    'story': ('stˈoːɹi', ['Story!'], 1),
    'versus': ('vˈɜːsəs', ['Versus!'], 1),
    'how to play': ('hˌaʊ tə plˈeɪ', ['How to play!'], 1),
    'options': ('ˈɑːpʃənz', ['Options!'], 1),
}
for _n, (_p, _s) in NAMES.items():
    LINES[_n] = (_p, [f'{v}!' for v in _s], 1)
    LINES[f'{_n} wins'] = (f'{_p} wˈɪnz', [f'{v} wins!' for v in _s], 1)
    LINES[f'{_n} is out'] = (f'{_p} ɪz ˈaʊt', [f'{v} is out!' for v in _s], 1)
for _a, _b in PAIRS:
    LINES[f'{_a} and {_b} save the day'] = (f'{NAMES[_a][0]} ænd {NAMES[_b][0]} sˈeɪv ðə dˈeɪ',
                                            [f'{x} and {y} save the day!' for x, y in zip(NAMES[_a][1], NAMES[_b][1] * 2)], 1)


def ming(task, extra):
    subprocess.run([AUDIOCPP, '--family', 'ming3_tts', '--task', task, '--backend', 'cuda', '--model', MING,
                    '--request-option', 'language=en', *extra], check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)


def perform(keys):
    """Every line, every spelling, every seed -> [(key, wav path)]."""
    os.makedirs(WORK, exist_ok=True)
    ref = os.path.join(WORK, f'ref-{WHO_SEED}.wav')
    if not os.path.exists(ref):
        ming('vdes', ['--request-option', f'instruct={WHO}', '--request-option', f'seed={WHO_SEED}', '--text', REF, '--out', ref])
    reuse = '--reuse' in sys.argv
    jobs = [(key, text) for key in (LINES if reuse else keys) for text in LINES[key][1]]
    script = os.path.join(WORK, f'lines-{len(jobs)}.txt')
    with open(script, 'w', encoding='utf8') as f:
        f.write('\n'.join(text for _, text in jobs) + '\n')
    out = []
    for seed in SEEDS:
        folder = os.path.join(WORK, f'seed{seed}-{len(jobs)}')
        if not reuse:
            os.makedirs(folder, exist_ok=True)
            ming('clon', ['--voice-ref', ref, '--request-option', f'reference_text={REF}', '--request-option', f'seed={seed}',
                          '--batch-text-file', script, '--out-dir', folder])
        out += [(key, os.path.join(folder, f'line_{i + 1}.wav')) for i, (key, _) in enumerate(jobs) if key in keys]
    return out


class Ear:
    """Whisper plus a phonemizer: how closely does what it hears sound like what was meant?"""

    def __init__(self):
        import whisper
        from kokoro_onnx.tokenizer import Tokenizer
        self.device = os.environ.get('WHISPER_DEVICE', 'cuda')
        self.w = whisper.load_model(os.environ.get('WHISPER_MODEL', 'small.en'), device=self.device)
        self.tk = Tokenizer()

    @staticmethod
    def clean(s):
        s = s.replace('ː', '').replace('ɾ', 't').replace('ɚ', 'əɹ').replace('ɜ', 'ə').replace('ᵻ', 'ɪ').replace('oːɹ', 'ɔɹ')
        return re.sub(r'[^a-zæɑɔəɛɪʃʊʌʒθðŋɹɡʤʧ]', '', s)

    def hear(self, x, sr, key):
        a = np.pad(np.interp(np.arange(0, len(x), sr / 16000), np.arange(len(x)), x), (4800, 8000)).astype(np.float32)
        r = self.w.transcribe(a, language='en', fp16=self.device == 'cuda', temperature=0, condition_on_previous_text=False)
        said = r['text'].strip()
        sure = float(np.mean([s['avg_logprob'] for s in r['segments']])) if r['segments'] else -3.0
        got = self.clean(self.tk.phonemize(said, 'en-us')) if said else ''
        same = re.sub(r'[^a-z0-9]+', ' ', said.lower()).strip() == key
        return said, 1.0 if same else difflib.SequenceMatcher(None, self.clean(LINES[key][0]), got).ratio(), sure


def choose(tries, ear):
    """Clear first, then energetic (bright, shouted) and in character (pitch near the reference's 210 Hz)."""
    pool, ranked = {}, {}
    for key, path in tries:
        x, sr = sf.read(path)
        if np.abs(x).max() < 0.02 or len(x) < 0.35 * sr:
            continue
        p, t = pitch(x, sr), tilt(x, sr)
        pool.setdefault(key, []).append((0.04 * np.clip(t, -12, 4) - 1.2 * abs(np.log2(max(p, 60) / 210)), path, x, sr, p, t))
    for key, options in pool.items():
        found = ranked[key] = []
        need = LINES[key][2]
        # Listening is the slow part: start with the best voices and stop once enough of them are clear.
        for style, path, x, sr, p, t in sorted(options, key=lambda o: -o[0]):
            said, match, sure = ear.hear(x, sr, key)
            found.append((3 * match + 0.6 * max(sure, -1.5) + style, path, said, match, p, t))
            if '--all' not in sys.argv and sum(f[3] >= 0.9 for f in found) >= need + 1:
                break
        found.sort(reverse=True)
        print(f'{key}: heard {len(found)} of {len(options)}', flush=True)
    return ranked


def slug(key, take):
    return f"{key.replace(' ', '-')}{'' if LINES[key][2] == 1 else '-' + str(take + 1)}.mp3"


def encode(x, path):
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-map_metadata', '-1',
                    '-c:a', 'libmp3lame', '-b:a', BITRATE, '-id3v2_version', '0', path], input=x.astype('<f4').tobytes(), check=True)


def decode(path):
    p = subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-'], capture_output=True, check=True)
    return np.frombuffer(p.stdout, '<f4').astype(np.float64)


def write_index():
    rows, imports, i = [], [], 0
    for key, (_, _, takes) in LINES.items():
        ids = []
        for t in range(takes):
            imports.append(f"import c{i} from './{slug(key, t)}';")
            ids.append(f'c{i}')
            i += 1
        rows.append(f"  {json.dumps(key)}: [{', '.join(ids)}],")
    with open(os.path.join(OUT, 'index.js'), 'w', encoding='utf8', newline='\n') as f:
        f.write('// Written by tools/make-voice.py. What the game says -> its recorded takes.\n' + '\n'.join(imports)
                + '\n\nexport const CLIPS = {\n' + '\n'.join(rows) + '\n};\n')


def check(keys, ear):
    bad = []
    for key in keys:
        for t in range(LINES[key][2]):
            x = decode(os.path.join(OUT, slug(key, t)))
            said, match, _ = ear.hear(x, SR, key)
            flag = '' if match >= 0.72 else '  <-- CHECK'
            if flag:
                bad.append(slug(key, t))
            print(f'{slug(key, t):42s} {len(x) / SR:5.2f}s {lufs(x):6.1f} LUFS {true_peak(x):5.1f} dBTP  {pitch(x, SR):4.0f} Hz  match {match:.2f}  "{said}"{flag}', flush=True)
    print('unclear:', bad or 'none')


def main():
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    keys = args or list(LINES)
    os.makedirs(OUT, exist_ok=True)
    tries = None if '--check' in sys.argv else perform(keys)
    ear = Ear()
    if tries:
        ranked = choose(tries, ear)
        for key in keys:
            done = []
            # The effects can blur a consonant, so the finished clip has to be clear as well.
            for score, path, _, _, p, tl in ranked[key]:
                x, sr = sf.read(path)
                y = arena(x, sr)
                said, match, _ = ear.hear(y, SR, key)
                done.append((match >= 0.9, round(match, 1), score, path, said, y))
                if sum(d[0] for d in done) >= LINES[key][2]:
                    break
            done.sort(key=lambda d: d[:3], reverse=True)
            for t in range(LINES[key][2]):
                _, match, score, path, said, y = done[min(t, len(done) - 1)]
                print(f'{slug(key, t):42s} score {score:5.2f} match {match:.2f}  "{said}"  {path[len(WORK) + 1:]}', flush=True)
                encode(y, os.path.join(OUT, slug(key, t)))
        write_index()
        total = sum(os.path.getsize(os.path.join(OUT, f)) for f in os.listdir(OUT) if f.endswith('.mp3'))
        print(f'{sum(v[2] for v in LINES.values())} clips, {total / 1e6:.2f} MB')
    check(keys, ear)


if __name__ == '__main__':
    main()
