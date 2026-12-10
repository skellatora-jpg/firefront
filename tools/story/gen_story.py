# Render story narration/character lines with Kokoro -> assets/story/vo/<file>.mp3
import json, os, sys, subprocess, tempfile
import soundfile as sf
from kokoro_onnx import Kokoro
VO = '/tmp/claude-0/s/570087963266/scratchpad/vo'
D = os.path.dirname(os.path.abspath(__file__)); OUT = '/home/user/ironveil/assets/story/vo'
K = Kokoro(VO + '/m/kokoro-v1.0.onnx', VO + '/m/voices-v1.0.bin')
NARR = 'aecho=0.8:0.6:40|75:0.15|0.08'
REV = 'aecho=0.8:0.6:40|75:0.18|0.1'
# who: (voice, speed, pitch, fx)  -- leader voices match the in-game VO choices
V = {
 'n':      ('bm_george', 0.95, 1.0, NARR),
 'varn':   ('bf_emma', 0.95, 1.0, 'acompressor=threshold=0.1:ratio=3,' + REV),
 'voss':   ('bm_lewis', 1.0, 0.94, 'highpass=f=120,acompressor=threshold=0.1:ratio=4,' + REV),
 'ferrik': ('bm_fable', 0.93, 0.97, 'aecho=0.6:0.4:12:0.3,' + REV),
 'hale':   ('bf_isabella', 1.02, 1.0, 'highpass=f=200,lowpass=f=5200,acompressor=threshold=0.1:ratio=4,' + REV),
 'gutrot': ('am_fenrir', 1.08, 0.86, 'acrusher=bits=11:mix=0.18:mode=log,highpass=f=160,lowpass=f=6500,acompressor=threshold=0.1:ratio=5'),
 'tzalok': ('am_fenrir', 0.88, 0.85, 'vibrato=f=11:d=0.12,aphaser=type=t:speed=0.4:decay=0.3,' + REV),
 'ylvaine':('bf_isabella', 0.9, 1.02, 'aecho=0.8:0.75:70|140|260:0.25|0.16|0.08,highpass=f=120'),
 'xhul':   ('af_nova', 0.92, 0.9, "afftfilt=real='hypot(re,im)*cos(0.6*b)':imag='hypot(re,im)*sin(0.6*b)':win_size=256:overlap=0.75,aecho=0.6:0.5:20:0.4,highpass=f=150"),
 'regent': ('bm_daniel', 0.84, 0.86, 'highpass=f=200,tremolo=f=5:d=0.2,aecho=0.85:0.9:180|360|720:0.4|0.26|0.14'),
 'sythra': ('af_nicole', 0.9, 0.84, 'aecho=0.8:0.7:55|110:0.3|0.16,lowpass=f=7000,volume=1.3'),
}
lines = json.load(open(D + '/lines.json')); os.makedirs(OUT, exist_ok=True)
for L in lines:
    fn = f"{OUT}/{L['file']}.mp3"
    if os.path.exists(fn): continue
    v, spd, p, fx = V[L['who']]
    a, sr = K.create(L['text'], voice=v, speed=spd, lang='en-gb' if v.startswith('b') else 'en-us')
    with tempfile.NamedTemporaryFile(suffix='.wav', delete=False) as t: sf.write(t.name, a, sr)
    pf = f'asetrate={int(sr * p)},aresample={sr},atempo={1 / p:.4f},' if abs(p - 1) > 0.01 else ''
    af = pf + fx + ',silenceremove=start_periods=1:start_threshold=-50dB,areverse,silenceremove=start_periods=1:start_threshold=-50dB,areverse,apad=pad_dur=0.25,loudnorm=I=-16:TP=-1.5'
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', t.name, '-af', af, '-ar', '24000', '-ac', '1', '-c:a', 'libmp3lame', '-b:a', '48k', fn], check=True); os.unlink(t.name)
    print('ok', L['file'], L['who'], flush=True)
print('DONE')
