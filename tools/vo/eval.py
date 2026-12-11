# Objective listening proxies for rendered lines (we cannot listen in CI):
#   python eval.py DIR OUT.jsonl [--lines lines.json] [--only speakers] [--sample N]
#   python eval.py --summary OUT.jsonl [OUT2.jsonl]     # per-faction table (OLD vs NEW if two given)
# Per file: prosodic pitch spread (pyin f0 std in semitones after a 150 ms median filter; monotone ~<1.5), median f0, voiced ratio, integrated LUFS,
# duration, faster-whisper transcript and similarity to the script (intelligibility).
# Needs: librosa pyloudnorm faster-whisper (small.en, int8 on CPU).
import sys, os, json, re, hashlib, argparse, difflib, random
from concurrent.futures import ThreadPoolExecutor
D = os.path.dirname(os.path.abspath(__file__))


def norm(s): return ' '.join(re.sub(r"[^a-z ]", "", s.lower().replace('-', ' ')).split())
def squash(s): return re.sub(r'(.)\1+', r'\1', norm(s))   # 'Ssstrike'~'strike', 'Aaaa'~'a'


def summary(paths):
    import statistics as st
    tabs = []
    for p in paths:
        R = [json.loads(l) for l in open(p)]; by = {}
        for r in R: by.setdefault(r['faction'], []).append(r)
        tabs.append(by)
    facs = sorted(tabs[0])
    hdr = f"{'faction':9} {'n':>4} {'f0sd(st)':>9} {'LUFS':>6} {'LUFS<-18':>8} {'dur':>5} {'ASR sim':>7} {'sim<.5':>6}"
    print(hdr if len(tabs) == 1 else 'OLD -> NEW\n' + hdr)
    for f in facs + ['ALL']:
        cells = []
        for by in tabs:
            rs = [r for v in by.values() for r in v] if f == 'ALL' else by.get(f, [])
            if not rs: cells.append(None); continue
            md = lambda k: st.median([r[k] for r in rs if r[k] == r[k]])
            cells.append((len(rs), md('f0sd'), md('lufs'), sum(r['lufs'] < -18 for r in rs), md('dur'), st.mean(r['match'] for r in rs), sum(r['match'] < 0.5 for r in rs)))
        line = f'{f:9}'
        for c in cells:
            line += ' |' if line != f'{f:9}' else ''
            line += f" {c[0]:4} {c[1]:9.2f} {c[2]:6.1f} {c[3]:8} {c[4]:5.2f} {c[5]:7.2f} {c[6]:6}" if c else ' -'
        print(line)


def main():
    if sys.argv[1] == '--summary': return summary(sys.argv[2:])
    ap = argparse.ArgumentParser(); ap.add_argument('dir'); ap.add_argument('out'); ap.add_argument('--lines', default=D + '/lines.json')
    ap.add_argument('--only'); ap.add_argument('--sample', type=int); ap.add_argument('--threads', type=int, default=4)
    a = ap.parse_args()
    import numpy as np, librosa, pyloudnorm as pyln
    from faster_whisper import WhisperModel
    W = WhisperModel('small.en', device='cpu', compute_type='int8', cpu_threads=a.threads)
    lines = json.load(open(a.lines))
    if a.only: lines = [L for L in lines if L['speaker'] in set(a.only.split(','))]
    if a.sample: random.seed(1); lines = random.sample(lines, min(a.sample, len(lines)))
    fo = open(a.out, 'w')
    for L in lines:
        key = L['speaker'] + '|' + L['text']; fn = f"{L['speaker']}/{hashlib.md5(key.encode()).hexdigest()[:10]}.mp3"; p = f'{a.dir}/{fn}'
        if not os.path.exists(p): continue
        y, sr = librosa.load(p, sr=16000, mono=True)
        f0, _, _ = librosa.pyin(y, fmin=60, fmax=900, sr=sr, frame_length=1024)
        f = f0[~np.isnan(f0)]; stn = 12 * np.log2(f / np.median(f)) if len(f) > 3 else np.array([0.0])
        # prosody spread: median-filter the voiced contour over ~150 ms so FX vibrato/tremolo (6-11 Hz) does not count
        from scipy.signal import medfilt
        sm = medfilt(stn, 9) if len(stn) >= 9 else stn
        lufs = pyln.Meter(sr, block_size=0.2).integrated_loudness(y) if len(y) > sr * 0.25 else float('nan')
        segs, _ = W.transcribe(p, language='en', beam_size=3, vad_filter=False)
        asr = ' '.join(s.text for s in segs).strip()
        m = max(difflib.SequenceMatcher(None, norm(asr), norm(L['text'])).ratio(), difflib.SequenceMatcher(None, squash(asr), squash(L['text'])).ratio())
        r = dict(file=fn, faction=L['faction'], cat=L['cat'], text=L['text'], asr=asr, match=round(m, 3), f0sd=round(float(np.std(sm)), 3), f0sd_raw=round(float(np.std(stn)), 3),
                 f0med=round(float(np.median(f)), 1) if len(f) else 0, voiced=round(len(f) / max(len(f0), 1), 3), lufs=round(float(lufs), 2), dur=round(len(y) / sr, 3))
        fo.write(json.dumps(r) + '\n'); fo.flush()


if __name__ == '__main__': main()
