# post.py <in.wav> <name> <bpm> <loop|oneshot> <outdir>
import sys, json, subprocess, numpy as np, soundfile as sf
src, name, bpm, mode, outdir = sys.argv[1], sys.argv[2], float(sys.argv[3]), sys.argv[4], sys.argv[5]
x, sr = sf.read(src, always_2d=True)
win = sr // 2
rms = np.array([np.sqrt(np.mean(x[i:i+win]**2) + 1e-12) for i in range(0, len(x) - win, win)])
db = 20 * np.log10(rms); med = np.median(db)
loud = np.where(db > med - 9)[0]
ok = [i for i in range(len(db)) if (db[i:i+8] > med - 12).all()]
s0 = (ok[0] if mode == 'loop' else loud[0]) * win; e0 = (loud[-1] + 1) * win
info = {'name': name, 'raw_s': len(x) / sr, 'med_db': round(float(med), 1)}
if mode == 'loop':
    C = int(2.5 * sr)
    e0 = e0 - int(1.0 * sr)               # stay clear of the ending tail
    bar = 4 * 60.0 / bpm * sr
    nb = int((e0 - s0 - C) // bar)
    L = int(round(nb * bar))
    seg = x[s0:s0 + L + C]
    t = np.linspace(0, np.pi / 2, C)[:, None]
    y = seg[C:L + C].copy()
    y[-C:] = seg[L:L + C] * np.cos(t) + seg[:C] * np.sin(t)
    info.update(start_s=s0 / sr, loop_s=L / sr, bars=nb)
else:
    y = x[s0:min(len(x), e0 + int(1.5 * sr))].copy()
    f = int(0.02 * sr); y[:f] *= np.linspace(0, 1, f)[:, None]
    f = int(1.0 * sr); y[-f:] *= np.linspace(1, 0, f)[:, None] ** 2
    info.update(start_s=s0 / sr, len_s=len(y) / sr)
tmp = f'{outdir}/{name}_cut.wav'; sf.write(tmp, y, sr)
# two-pass loudnorm to -16 LUFS, -1.5 dBTP
r = subprocess.run(['ffmpeg', '-hide_banner', '-nostats', '-i', tmp, '-af', 'loudnorm=I=-16:TP=-1.5:LRA=11:print_format=json', '-f', 'null', '-'], capture_output=True, text=True).stderr
m = json.loads(r[r.rindex('{'):r.rindex('}') + 1])
af = f"loudnorm=I=-16:TP=-1.5:LRA=11:measured_I={m['input_i']}:measured_TP={m['input_tp']}:measured_LRA={m['input_lra']}:measured_thresh={m['input_thresh']}:offset={m['target_offset']}:linear=true,aresample=48000"
out = f'/home/user/ironveil/assets/music/{name}.ogg'
subprocess.run(['ffmpeg', '-hide_banner', '-loglevel', 'error', '-y', '-i', tmp, '-af', af, '-ac', '2', '-c:a', 'libvorbis', '-b:a', '104k', out], check=True)
print(json.dumps(info))
