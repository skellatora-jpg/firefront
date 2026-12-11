# Stage 2: raw TTS wav -> per-faction FX -> trimmed, loudness-normalised mono mp3 in assets/vo, + man.json.
#   python post.py [--lines lines.json] [--out DIR] [--only speakers] [--force]
import json, os, sys, hashlib, subprocess, argparse
from concurrent.futures import ThreadPoolExecutor
from voices import FX, SPK_PITCH

D = os.path.dirname(os.path.abspath(__file__))
RAW = os.environ.get('VO_RAW', os.path.join(os.path.dirname(os.path.abspath(__file__)), '_cache', 'raw'))
ap = argparse.ArgumentParser(); ap.add_argument('--lines', default=D + '/lines.json'); ap.add_argument('--out', default='/home/user/ironveil/assets/vo')
ap.add_argument('--only'); ap.add_argument('--force', action='store_true'); ap.add_argument('-j', type=int, default=4)
a = ap.parse_args()
only = set(a.only.split(',')) if a.only else None
LUFS = -15  # every faction lands on the same integrated loudness (reptiles/goblins no quieter than humans)


def chain(sp, fac):
    pre = ''
    if sp in SPK_PITCH: pre = f'rubberband=pitch={SPK_PITCH[sp]}:formant=shifted,'
    trim = ('silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.03,areverse,'
            'silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.05,areverse')
    # trim first so the echo tails stay, then FX; loudness is applied in a second, measured pass (see job)
    return f'{trim},{pre}{FX[fac]},areverse,afade=t=in:d=0.03,areverse,apad=pad_dur=0.1'


def job(L):
    sp, fac, text = L['speaker'], L['faction'], L['text']; key = sp + '|' + text
    h = hashlib.md5(key.encode()).hexdigest()[:10]; fn = f'{sp}/{h}.mp3'; src = f'{RAW}/{sp}/{h}.wav'; dst = f'{a.out}/{fn}'
    if (only and sp not in only) or not os.path.exists(src): return key, fn, False
    if os.path.exists(dst) and not a.force and os.path.getmtime(dst) > os.path.getmtime(src): return key, fn, True
    os.makedirs(os.path.dirname(dst), exist_ok=True)
    tmp = dst + '.fx.wav'
    r = subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', src, '-af', chain(sp, fac), '-ar', '24000', '-ac', '1', tmp], capture_output=True, text=True)
    if r.returncode: print('FAIL', fn, r.stderr[-300:], flush=True); return key, fn, False
    # two-pass loudnorm (linear gain): single-pass loudnorm under-shoots on 1-2 s barks, which made some factions quiet
    m = subprocess.run(['ffmpeg', '-hide_banner', '-i', tmp, '-af', f'loudnorm=I={LUFS}:TP=-1.5:LRA=11:print_format=json', '-f', 'null', '-'],
                       capture_output=True, text=True).stderr
    j = json.loads(m[m.rindex('{'):m.rindex('}') + 1])
    # plain gain to the target + a look-ahead limiter (loudnorm's own linear mode falls back to dynamic on peaky barks).
    # Deep, peaky voices lose level in the limiter, so measure again and top up (2-3 rounds converge within ~0.5 LU).
    gain = 0.0
    for _ in range(3):
        gain = max(-20.0, min(30.0, gain + LUFS - float(j['input_i'])))
        af = f'volume={gain:.2f}dB,alimiter=limit=0.89:attack=3:release=40:level=false'
        m = subprocess.run(['ffmpeg', '-hide_banner', '-i', tmp, '-af', af + f',loudnorm=I={LUFS}:print_format=json', '-f', 'null', '-'],
                           capture_output=True, text=True).stderr
        j = json.loads(m[m.rindex('{'):m.rindex('}') + 1])
        if abs(float(j['input_i']) - LUFS) < 0.5: break
    r = subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', tmp, '-af', af, '-ar', '24000', '-ac', '1',
                        '-c:a', 'libmp3lame', '-b:a', '48k', dst], capture_output=True, text=True)
    os.unlink(tmp)
    if r.returncode: print('FAIL', fn, r.stderr[-300:], flush=True)
    return key, fn, r.returncode == 0


lines = json.load(open(a.lines))
with ThreadPoolExecutor(a.j) as ex: res = list(ex.map(job, lines))
man = {k: fn for k, fn, ok in res}
print(sum(ok for _, _, ok in res), 'of', len(lines), 'rendered')
if a.lines == D + '/lines.json': json.dump(man, open(D + '/man.json', 'w'))
