# Retakes for lines the ASR could not understand (or that ran on too long).
#   python retake.py pick EVAL.jsonl KEYS.txt [--thr 0.55]         -> speaker|text keys worth another take
#   VO_RAW=<take dir> python gen.py 0 1 --keys KEYS.txt --take 1   (then post.py --out <take mp3 dir>, eval.py on it)
#   python retake.py merge EVAL.jsonl TAKE_EVAL.jsonl TAKE_RAW_DIR  -> copies better takes over $VO_RAW
# Pure interjections ("Argh!", "Hhk!", "Ssss...") are skipped: the ASR cannot score a scream.
import json, sys, os, re, shutil
RAW = os.environ.get('VO_RAW', os.path.join(os.path.dirname(os.path.abspath(__file__)), '_cache', 'raw'))
INTERJ = re.compile(r"^(a+h*|a+r+g+h+|u+r+g+h+|g+r+[rh]*s*|h+k+|k+h+|k+r+a+h+|r+a+g*h*|r+a+k+|s+|h+s+|e+k+|w+a+r+g+h+|"
                    r"(he)+h?|(ha)+h?|h+e+h+e+|blorp|plip|fzt|f+z+t+|glor+p|splat|pop|blurgh|bzt|u+h+|o+f+|ow+|e+|hm+|g+a+h+|a?u+g+h+|n+o+|yi+p?|wa+gh?|w+e+)$")


def squash(s): return re.sub(r'(.)\1+', r'\1', s)


def interjection(text):
    ws = re.findall(r"[a-z]+", text.lower())
    return bool(ws) and all(INTERJ.match(squash(w)) or INTERJ.match(w) for w in ws)


def expected_max(text): return 1.2 + 0.11 * len(text) + 0.6 * text.count('...')


def score(r):  # higher is better: intelligibility first, then not over-long
    return r['match'] - (0.3 if r['dur'] > expected_max(r['text']) else 0)


if __name__ == '__main__':
    cmd = sys.argv[1]
    if cmd == 'pick':
        thr = float(sys.argv[sys.argv.index('--thr') + 1]) if '--thr' in sys.argv else 0.55
        R = [json.loads(l) for l in open(sys.argv[2])]
        bad = [r for r in R if not interjection(r['text']) and (r['match'] < thr or r['dur'] > expected_max(r['text']))]
        keys = [r['file'].split('/')[0] + '|' + r['text'] for r in bad]
        open(sys.argv[3], 'w').write('\n'.join(keys) + '\n'); print(len(keys), 'retakes of', len(R))
    elif cmd == 'merge':
        A = {json.loads(l)['file']: json.loads(l) for l in open(sys.argv[2])}
        B = [json.loads(l) for l in open(sys.argv[3])]; td = sys.argv[4]; n = 0
        for r in B:
            a = A.get(r['file'])
            if a and score(r) > score(a) + 0.05:
                w = r['file'][:-4] + '.wav'; shutil.copy(f'{td}/{w}', f'{RAW}/{w}'); n += 1
                print(f"take1 {r['file']}: {a['match']:.2f}->{r['match']:.2f} {r['text']!r} -> {r['asr']!r}")
        print(n, 'takes replaced of', len(B))
