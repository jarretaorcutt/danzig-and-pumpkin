# Sums up pets-modes.mjs runs: python test/pets-balance.py duels|foes
import collections, glob, json, sys
kind = sys.argv[1]
w = collections.Counter(); p = collections.Counter(); secs = []
for f in glob.glob(f'test/out/m_{kind}*.txt'):
    for l in open(f, encoding='utf8'):
        if l.startswith('R '):
            r = json.loads(l[2:]); secs.append(r['sec'])
            if r['w']: w[r['w']] += 1; p[r['w']] += 1; p[r['l']] += 1
        elif l.startswith('errors') and '[]' not in l: print(f, l.strip()[:600])
print(kind, {k: f'{w[k]}/{p[k]}' for k in sorted(p)}, 'matches', len(secs), 'avg s', round(sum(secs) / max(1, len(secs))))
