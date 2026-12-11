# Stage 1: render every voice line with Qwen3-TTS-12Hz-1.7B-VoiceDesign (Apache-2.0) -> raw wav cache.
#   python gen.py PART NPARTS [--only speaker1,speaker2] [--cats attack,death] [--limit N] [--force]
# Each line gets a natural-language instruction: the speaker's voice (voices.SPK) + the delivery for its
# category (voices.CAT: shouted attacks, pained deaths, ...) + the faction style (hissing, cackling, ...).
# Output: $VO_RAW/<speaker>/<hash>.wav (hash = same md5 as the final mp3 name). Stage 2 is post.py.
import json, sys, os, hashlib, time, argparse, random
import numpy as np, soundfile as sf, torch
from voices import instruct, tts_text

D = os.path.dirname(os.path.abspath(__file__))
RAW = os.environ.get('VO_RAW', os.path.join(os.path.dirname(os.path.abspath(__file__)), '_cache', 'raw'))
ap = argparse.ArgumentParser(); ap.add_argument('part', type=int); ap.add_argument('nparts', type=int)
ap.add_argument('--only'); ap.add_argument('--cats'); ap.add_argument('--limit', type=int); ap.add_argument('--force', action='store_true')
ap.add_argument('--threads', type=int, default=int(os.environ.get('VO_THREADS', '4'))); ap.add_argument('--batch', type=int, default=1)
ap.add_argument('--dtype', default=os.environ.get('VO_DTYPE', 'float32'), help='float32 (bf16 is very slow on CPU here)')
ap.add_argument('--int8', action='store_true', help='dynamic int8 quantisation of Linear layers (CPU speed-up)')
ap.add_argument('--lines', default=D + '/lines.json')
ap.add_argument('--take', type=int, default=0, help='alternate take index (retries use a different seed)')
a = ap.parse_args()
torch.set_num_threads(a.threads)
from qwen_tts import Qwen3TTSModel

lines = json.load(open(a.lines))
only = set(a.only.split(',')) if a.only else None; cats = set(a.cats.split(',')) if a.cats else None
todo = []
for i, L in enumerate(lines):
    sp, text = L['speaker'], L['text']; key = sp + '|' + text
    h = hashlib.md5(key.encode()).hexdigest()[:10]; out = f'{RAW}/{sp}/{h}.wav'
    if i % a.nparts != a.part or (only and sp not in only) or (cats and L['cat'] not in cats): continue
    if os.path.exists(out) and not a.force: continue
    todo.append((L, h, out))
if a.limit: todo = todo[:a.limit]
print(f'part {a.part}: {len(todo)} lines', flush=True)
if not todo: sys.exit()
M = Qwen3TTSModel.from_pretrained('Qwen/Qwen3-TTS-12Hz-1.7B-VoiceDesign', device_map='cpu', dtype=getattr(torch, a.dtype))
if a.int8:
    M.model.talker = torch.ao.quantization.quantize_dynamic(M.model.talker, {torch.nn.Linear}, dtype=torch.qint8)
t0 = time.time(); adur = 0
for j in range(0, len(todo), a.batch):
    chunk = todo[j:j + a.batch]
    texts = [tts_text(L['text']) for L, _, _ in chunk]
    ins = [instruct(L['speaker'], L['faction'], L['cat']) for L, _, _ in chunk]
    # deterministic per line (and per take) so re-runs are reproducible
    seed = int(chunk[0][1], 16) % (2 ** 31) + 7919 * a.take
    random.seed(seed); np.random.seed(seed % (2 ** 32)); torch.manual_seed(seed)
    # 12 codec frames per second; cap length so a confused sample cannot ramble on
    mx = int(12 * (1.6 + 0.1 * max(len(t) for t in texts)))
    wavs, sr = M.generate_voice_design(text=texts, instruct=ins, language=['English'] * len(texts), max_new_tokens=mx)
    for (L, h, out), w in zip(chunk, wavs):
        os.makedirs(os.path.dirname(out), exist_ok=True); sf.write(out, w, sr); adur += len(w) / sr
    el = time.time() - t0
    print(f'part {a.part}: {j + len(chunk)}/{len(todo)} {chunk[0][0]["speaker"]} audio {adur:.0f}s in {el:.0f}s (RTF {el / max(adur, 1e-3):.1f})', flush=True)
