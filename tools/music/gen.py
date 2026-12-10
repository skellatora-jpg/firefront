import sys, os, time, json
ROOT = '/tmp/claude-0/s/570087963266/scratchpad/music'
sys.path.insert(0, ROOT + '/src')
os.chdir(ROOT + '/src')
import torch
torch.set_num_threads(4)
from acestep.handler import AceStepHandler
from acestep.inference import GenerationParams, GenerationConfig, generate_music

jobs = json.load(open(sys.argv[1]))
only = sys.argv[2:] if len(sys.argv) > 2 else None
t0 = time.time()
h = AceStepHandler()
msg = h.initialize_service(project_root=ROOT + '/src', config_path='acestep-v15-turbo', device='cpu')
print('init', time.time() - t0, msg, flush=True)
for j in jobs:
    if only and j['name'] not in only: continue
    t = time.time()
    p = GenerationParams(caption=j['caption'], lyrics='[Instrumental]', instrumental=True, bpm=j.get('bpm'),
                         keyscale=j.get('key', ''), timesignature='4', duration=j['dur'], inference_steps=j.get('steps', 8),
                         seed=j.get('seed', 42), thinking=False, use_cot_metas=False, use_cot_caption=False, use_cot_language=False)
    c = GenerationConfig(batch_size=1, use_random_seed=False, seeds=[j.get('seed', 42)], audio_format='wav')
    od = f"{ROOT}/out/{j['name']}_{j.get('seed',42)}"
    r = generate_music(h, None, p, c, save_dir=od)
    print('JOB', j['name'], 'ok' if r.success else 'FAIL ' + str(r.error), [a['path'] for a in r.audios] if r.success else '', 'time', round(time.time() - t, 1), flush=True)
print('ALLDONE', time.time() - t0, flush=True)
