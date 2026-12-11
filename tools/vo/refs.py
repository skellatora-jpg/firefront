# Stage 1: design one reference voice per speaker with Qwen3-TTS-12Hz-1.7B-VoiceDesign (Apache-2.0).
#   python refs.py [--only speakers] [--force]       -> $VO_REFS/<speaker>.wav (~6-10 s, in character)
# The clip is spoken from the speaker's own lines with an energetic delivery; gen.py then clones it with
# Chatterbox and pushes intensity per line category. Nothing here is recorded from a real person.
import json, os, sys, argparse, random, hashlib
import numpy as np, soundfile as sf, torch
from voices import instruct, SPK

D = os.path.dirname(os.path.abspath(__file__))
REFS = os.environ.get('VO_REFS', os.path.join(os.path.dirname(os.path.abspath(__file__)), '_cache', 'refs'))
ap = argparse.ArgumentParser(); ap.add_argument('--only'); ap.add_argument('--force', action='store_true'); ap.add_argument('--threads', type=int, default=4)
ap.add_argument('--take', type=int, default=0)
a = ap.parse_args(); torch.set_num_threads(a.threads)
lines = json.load(open(D + '/lines.json'))
by = {}
for L in lines: by.setdefault(L['speaker'], []).append(L)
todo = []
for sp, ls in by.items():
    if a.only and sp not in a.only.split(','): continue
    if os.path.exists(f'{REFS}/{sp}.wav') and not a.force: continue
    order = {'deploy': 0, 'attack': 1, 'kill': 2, 'start': 0, 'power': 1, 'taunt': 2, 'brief': 3, 'objTaken': 4}
    pick = sorted([L for L in ls if L['cat'] in order and len(L['text']) > 8], key=lambda L: order[L['cat']])
    text = ''
    for L in pick:
        if len(text) > 85: break
        text += (' ' if text else '') + L['text']
    todo.append((sp, ls[0]['faction'], text))
print(len(todo), 'refs to design', flush=True)
if not todo: sys.exit()
from qwen_tts import Qwen3TTSModel
M = Qwen3TTSModel.from_pretrained('Qwen/Qwen3-TTS-12Hz-1.7B-VoiceDesign', device_map='cpu', dtype=torch.float32)
os.makedirs(REFS, exist_ok=True)
for sp, fac, text in todo:
    seed = int(hashlib.md5(sp.encode()).hexdigest()[:8], 16) + 7919 * a.take
    random.seed(seed); np.random.seed(seed % 2 ** 32); torch.manual_seed(seed)
    w, sr = M.generate_voice_design(text=text, instruct=instruct(sp, fac, 'ref'), language='English', max_new_tokens=int(12 * (2 + 0.1 * len(text))))
    sf.write(f'{REFS}/{sp}.wav', w[0], sr); print(sp, f'{len(w[0]) / sr:.1f}s', text, flush=True)
