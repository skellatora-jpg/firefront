# Render every voice line with Kokoro (Apache-2.0) + per-faction ffmpeg FX -> assets/vo/<speaker>/<hash>.mp3
import json, sys, os, hashlib, subprocess, tempfile
import soundfile as sf
from kokoro_onnx import Kokoro
D = os.path.dirname(os.path.abspath(__file__)); OUT = '/home/user/ironveil/assets/vo'
lines = json.load(open(D + '/lines.json')); part, nparts = int(sys.argv[1]), int(sys.argv[2])
K = Kokoro(D + '/m/kokoro-v1.0.onnx', D + '/m/voices-v1.0.bin')
VL = json.load(open(D + '/vcfg.json'))   # speaker -> {g, pitch, rate} from the game data
# faction: (male voices, female voices, base pitch, speed, fx chain)
REV = 'aecho=0.8:0.6:40|75:0.18|0.1'
FX = {
 'human':   (['bm_george', 'am_onyx', 'bm_daniel', 'am_michael', 'am_eric', 'bm_lewis'], ['bf_emma', 'bf_isabella'], 1.0, 1.0, 'highpass=f=180,lowpass=f=5200,acompressor=threshold=0.1:ratio=4:attack=5:release=60,' + REV),
 'elf':     (['bm_lewis', 'bm_fable', 'am_liam'], ['bf_isabella', 'af_aoede', 'bf_lily'], 1.03, 0.92, 'aecho=0.8:0.75:70|140|260:0.25|0.16|0.08,highpass=f=120'),
 'slime':   (['am_onyx', 'am_echo', 'am_puck'], ['af_kore', 'af_river'], 0.78, 0.88, 'vibrato=f=6:d=0.25,flanger=delay=4:depth=3:speed=0.6,lowpass=f=4000,aecho=0.7:0.5:30:0.3'),
 'demon':   (['am_fenrir', 'am_onyx', 'bm_george'], ['af_nicole', 'af_bella'], 0.76, 0.9, 'acrusher=bits=10:mix=0.25:mode=log,aecho=0.8:0.7:55|110:0.35|0.2,lowpass=f=6000,volume=1.4'),
 'reptile': (['am_fenrir', 'am_echo', 'bm_daniel'], ['af_kore', 'bf_alice'], 0.88, 0.95, 'vibrato=f=11:d=0.12,aphaser=type=t:speed=0.4:decay=0.3,' + REV),
 'goblin':  (['am_puck', 'am_echo', 'am_liam', 'am_eric'], ['af_sky', 'af_jessica'], 1.24, 1.12, 'acrusher=bits=11:mix=0.18:mode=log,highpass=f=220,lowpass=f=6500,acompressor=threshold=0.1:ratio=5'),
 'spirit':  (['bm_fable', 'am_echo', 'bm_daniel'], ['bf_lily', 'af_river', 'af_nova'], 0.9, 0.86, 'highpass=f=260,tremolo=f=5:d=0.25,aecho=0.85:0.9:180|360|720:0.45|0.3|0.16'),
 'alien':   (['am_echo', 'am_adam', 'am_liam'], ['af_nova', 'af_alloy'], 0.96, 0.95, "afftfilt=real='hypot(re,im)*cos(0.6*b)':imag='hypot(re,im)*sin(0.6*b)':win_size=256:overlap=0.75,aecho=0.6:0.5:20:0.4,highpass=f=150"),
}
LEADER = {'human': 'bf_emma', 'elf': 'bf_isabella', 'slime': 'am_onyx', 'demon': 'af_nicole', 'reptile': 'am_fenrir', 'goblin': 'am_fenrir', 'spirit': 'bm_george', 'alien': 'af_nova'}
LEADER_P = {'human': 1.0, 'elf': 1.02, 'slime': 0.7, 'demon': 0.82, 'reptile': 0.85, 'goblin': 0.86, 'spirit': 0.82, 'alien': 0.9}
def voice_for(sp, fac):
    m, f, bp, spd, fx = FX[fac]; c = VL.get(sp, {})
    if sp.startswith('leader_'):
        v, p = LEADER[fac], LEADER_P[fac]
        if fac == 'human': fx = 'acompressor=threshold=0.1:ratio=3,' + REV   # the colonel: clean, no radio
        return v, p, spd * 0.95, fx
    pool = f if c.get('g') == 'f' else m; h = int(hashlib.md5(sp.encode()).hexdigest(), 16)
    v = pool[h % len(pool)]; p = bp * (0.86 + 0.14 * c.get('pitch', 1.0)); return v, p, spd * min(1.2, max(0.85, c.get('rate', 1.0))), fx
os.makedirs(OUT, exist_ok=True); man = {}
for i, L in enumerate(lines):
    sp, fac, text = L['speaker'], L['faction'], L['text']; key = sp + '|' + text
    fn = f"{sp}/{hashlib.md5(key.encode()).hexdigest()[:10]}.mp3"; man[key] = fn
    if i % nparts != part or os.path.exists(f'{OUT}/{fn}'): continue
    v, p, spd, fx = voice_for(sp, fac); os.makedirs(f'{OUT}/{sp}', exist_ok=True)
    say = text if any(c in text for c in '.!?') else text + '.'
    a, sr = K.create(say, voice=v, speed=spd, lang='en-gb' if v.startswith('b') else 'en-us')
    with tempfile.NamedTemporaryFile(suffix='.wav', delete=False) as t: sf.write(t.name, a, sr)
    pf = f'asetrate={int(sr * p)},aresample={sr},atempo={1 / p:.4f},' if abs(p - 1) > 0.01 else ''
    af = pf + fx + ',silenceremove=start_periods=1:start_threshold=-50dB,areverse,silenceremove=start_periods=1:start_threshold=-50dB,areverse,apad=pad_dur=0.12,loudnorm=I=-16:TP=-1.5'
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', t.name, '-af', af, '-ar', '24000', '-ac', '1', '-c:a', 'libmp3lame', '-b:a', '40k', f'{OUT}/{fn}'], check=True); os.unlink(t.name)
    if i % 40 == part: print(part, i, sp, v, flush=True)
if part == 0: json.dump(man, open(D + '/man.json', 'w'))
