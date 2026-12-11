# Stage 2: render every voice line with Chatterbox (Resemble AI, MIT) cloning the speaker's designed reference
# (refs.py) with per-category emotion exaggeration -> raw wav cache. Stage 3 is post.py (FX + mp3).
#   python gen.py PART NPARTS [--only speakers] [--cats attack,death] [--lines F] [--keys F] [--force] [--take N]
import json, sys, os, hashlib, time, argparse, random
import numpy as np, soundfile as sf, torch
import torch.nn.functional as F
from voices import tts_text, exaggeration

D = os.path.dirname(os.path.abspath(__file__))
RAW = os.environ.get('VO_RAW', os.path.join(os.path.dirname(os.path.abspath(__file__)), '_cache', 'raw'))
REFS = os.environ.get('VO_REFS', os.path.join(os.path.dirname(os.path.abspath(__file__)), '_cache', 'refs'))
ap = argparse.ArgumentParser(); ap.add_argument('part', type=int); ap.add_argument('nparts', type=int)
ap.add_argument('--only'); ap.add_argument('--cats'); ap.add_argument('--limit', type=int); ap.add_argument('--force', action='store_true')
ap.add_argument('--threads', type=int, default=int(os.environ.get('VO_THREADS', '2'))); ap.add_argument('--lines', default=D + '/lines.json')
ap.add_argument('--keys', help='file with speaker|text keys to (re)render')
ap.add_argument('--take', type=int, default=0, help='alternate take (different seed) for retries')
a = ap.parse_args(); torch.set_num_threads(a.threads)
from chatterbox.tts import ChatterboxTTS, punc_norm, drop_invalid_tokens
from chatterbox.models.t3.modules.cond_enc import T3Cond

lines = json.load(open(a.lines))
only = set(a.only.split(',')) if a.only else None; cats = set(a.cats.split(',')) if a.cats else None
keys = set(open(a.keys).read().splitlines()) if a.keys else None
todo = []
for i, L in enumerate(lines):
    sp, text = L['speaker'], L['text']; key = sp + '|' + text
    h = hashlib.md5(key.encode()).hexdigest()[:10]; out = f'{RAW}/{sp}/{h}.wav'
    if i % a.nparts != a.part or (only and sp not in only) or (cats and L['cat'] not in cats) or (keys and key not in keys): continue
    if os.path.exists(out) and not (a.force or keys): continue
    todo.append((L, h, out))
PRI = ['reptile', 'goblin', 'human', 'demon', 'elf', 'slime', 'spirit', 'alien']   # most-complained-about factions first
todo.sort(key=lambda t: (PRI.index(t[0]['faction']), t[0]['speaker']))       # one conditioning per speaker
if a.limit: todo = todo[:a.limit]
print(f'part {a.part}: {len(todo)} lines', flush=True)
if not todo: sys.exit()
M = ChatterboxTTS.from_pretrained(device='cpu')
cur = None; t0 = time.time(); adur = 0
for n, (L, h, out) in enumerate(todo):
    sp = L['speaker']
    if sp != cur:
        ref = f'{REFS}/{sp}.wav'
        if not os.path.exists(ref): ref = f'{D}/refs/{sp}.mp3'      # the shipped references (see README)
        M.prepare_conditionals(ref, exaggeration=0.5); cur = sp
    ex = exaggeration(sp, L['faction'], L['cat']); cfg = 0.5 if ex < 0.7 else 0.3
    seed = int(h, 16) % (2 ** 31) + 7919 * a.take
    random.seed(seed); np.random.seed(seed % 2 ** 32); torch.manual_seed(seed)
    c = M.conds.t3
    M.conds.t3 = T3Cond(speaker_emb=c.speaker_emb, cond_prompt_speech_tokens=c.cond_prompt_speech_tokens, emotion_adv=ex * torch.ones(1, 1, 1))
    text = punc_norm(tts_text(L['text']))
    tt = M.tokenizer.text_to_tokens(text); tt = torch.cat([tt, tt], 0)
    tt = F.pad(F.pad(tt, (1, 0), value=M.t3.hp.start_text_token), (0, 1), value=M.t3.hp.stop_text_token)
    with torch.inference_mode():
        # 25 speech tokens / s; cap so a confused sample cannot ramble
        st = M.t3.inference(t3_cond=M.conds.t3, text_tokens=tt, max_new_tokens=int(25 * (1.2 + 0.09 * len(text) + 0.4 * L['text'].count('...'))), temperature=0.8,
                            cfg_weight=cfg, repetition_penalty=1.2, min_p=0.05, top_p=1.0)[0]
        st = drop_invalid_tokens(st); st = st[st < 6561]
        mel = M.s3gen.flow_inference(st, ref_dict=M.conds.gen, n_cfm_timesteps=5, finalize=True)
        wav, _ = M.s3gen.hift_inference(mel)
    wav = wav.squeeze(0).cpu().numpy(); wav = M.watermarker.apply_watermark(wav, sample_rate=M.sr)
    os.makedirs(os.path.dirname(out), exist_ok=True); sf.write(out, wav, M.sr); adur += len(wav) / M.sr
    if n % 5 == 0 or n == len(todo) - 1:
        el = time.time() - t0; print(f'part {a.part}: {n + 1}/{len(todo)} {sp} ex={ex:.2f} audio {adur:.0f}s in {el:.0f}s', flush=True)
