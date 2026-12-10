# Generates build/retarget configs for the Meshy-regenerated units: python3 gen_units.py [unit ...]
# Each unit = body rig + weapon set + a movement style (how it walks, fights, idles) + soft parts (tail/wings) + hover.
import json, os, sys
R = os.environ.get('REGEN', '/tmp/claude-0/s/570087963266/scratchpad/regen')
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'units')
WD = R + '/ws/out/w_%s.glb'
# weapon library: file points in normalised units (long axis 1, tip at -X)
W = {
 'shurikencat': dict(grip=[0.12, -0.08], muzzle=[-0.5, 0.02], lh=[-0.22, -0.01]),
 'shotgun': dict(grip=[0.27, -0.03], muzzle=[-0.5, 0.07], lh=[-0.12, -0.03]),
 'plasmacannon': dict(grip=[0.27, -0.1], muzzle=[-0.5, 0.03], lh=[-0.15, -0.1]),
 'blowpipe': dict(grip=[0.22, 0.0], muzzle=[-0.5, 0.0], lh=[-0.12, 0.0]),
 'rokkit': dict(grip=[0.15, -0.1], muzzle=[-0.5, 0.05]),
 'scrappistol': dict(grip=[0.38, -0.1], muzzle=[-0.5, 0.12]),
 'plasmapistol': dict(grip=[0.37, -0.1], muzzle=[-0.5, 0.02]),
 'longbow': dict(grip=[0.0, 0.07], muzzle=[0.0, 0.07]),
 'cleaver': dict(grip=[0.25, 0.0], muzzle=[-0.5, -0.02], lh=[0.38, 0.0]),
 'greatsword': dict(grip=[0.28, 0.0], muzzle=[-0.5, 0.0], lh=[0.39, 0.0]),
 'choppa': dict(grip=[0.32, 0.0], muzzle=[-0.5, 0.0], lh=[0.43, 0.0]),
 'scythe': dict(grip=[0.36, 0.11], muzzle=[-0.43, -0.15], lh=[0.12, 0.115]),
 'sabre': dict(grip=[0.38, 0.0], muzzle=[-0.5, 0.03]),
 'dagger': dict(grip=[0.33, 0.0], muzzle=[-0.48, 0.05]),
 'macuahuitl': dict(grip=[0.32, 0.0], muzzle=[-0.5, 0.0]),
 'ghostsword': dict(grip=[0.36, 0.0], muzzle=[-0.5, 0.0]),
 'spear': dict(grip=[0.12, 0.0], muzzle=[-0.5, 0.0]),
 'elfstaff': dict(grip=[0.08, 0.0], muzzle=[-0.45, 0.0]),
 'sunstaff': dict(grip=[0.12, 0.0], muzzle=[-0.4, 0.0]),
 'ringstaff': dict(grip=[0.08, 0.0], muzzle=[-0.42, 0.0]),
 'kiteshield': dict(grip=[0.0, 0.0], muzzle=[0.0, 0.0], gy=0.09),
 'roundshield': dict(grip=[0.0, 0.0], muzzle=[0.0, 0.0], gy=0.09),
 'lanternpole': dict(grip=[0.18, 0.0], muzzle=[-0.464, -0.055]),
}
def wp(name, scale, bone='Weapon', hand='R', hold='gun', **kw):
    d = dict(bone=bone, hand=hand, glb=WD % name, scale=scale, hold=hold); d.update({k: v for k, v in W[name].items()}); d.update(kw)
    if hold != 'gun' and 'lh' in d and 'lhhold' not in d: d['lhhold'] = 'sword'
    return d
HIT = {'src': 'hit', 'w': 'free', 'ground': 'clamp', 'loop': False}
def deaths(w='free'):
    return {'hit': dict(HIT, w=w), 'death': {'src': 'deathback', 'w': w, 'release': 0.3, 'ground': 'clamp', 'inplace': False, 'loop': False, 'hscale': 0.7},
            'death2': {'src': 'blown', 'w': w, 'release': 0.2, 'ground': 'clamp', 'inplace': False, 'loop': False, 'hscale': 0.45}}
IDLEP = [14, -3]
def kneel(c):   # crouched-in-cover variants of aim and fire
    c['kneel'] = dict(c['aim'], kneel=True); c['kneelfire'] = dict(c['attack'], kneel=True)
def clips(style, atk=None, fly=False):
    if style == 'rifle2h':
        c = {'idle': {'src': 'rifleaim', 'range': [0, 6], 'pingpong': 3.0, 'w': 'mocap', 'stab': 0.6}, 'walk': {'src': 'riflewalk', 'w': 'mocap', 'stab': 0.5}, 'run': {'src': 'riflerun', 'w': 'mocap'},
             'aim': {'src': 'rifleaim', 'range': [0, 6], 'pingpong': 2.0, 'w': 'mocap', 'stab': 0.7},
             'attack': {'src': 'rifleaim', 'hold': 2, 'len': 0.42, 'w': 'mocap', 'stab': 0.8, 'kick': 0.03, 'kickRot': 4, 'loop': False}}
        kneel(c); c.update(deaths('chest')); return c
    if style == 'shoulder':
        c = {'idle': {'src': 'idle', 'pitch': 14, 'stab': 0.4}, 'walk': {'src': 'riflewalk', 'stab': 0.85}, 'run': {'src': 'riflerun', 'stab': 0.3, 'pitch': 10},
             'aim': {'src': 'rifleaim', 'range': [0, 6], 'pingpong': 2.0, 'stab': 0.95},
             'attack': {'src': 'rifleaim', 'hold': 2, 'len': 0.5, 'stab': 0.95, 'kick': 0.1, 'kickRot': 5, 'kickChest': 5, 'loop': False}}
        kneel(c); c.update(deaths('chest')); return c
    if style == 'pistol':
        ov = {'src': 'idle', 'bones': ['Shoulder.L', 'UpperArm.L', 'LowerArm.L', 'Hand.L']}
        c = {'idle': {'src': 'idle', 'posture': IDLEP}, 'walk': {'src': 'walking'}, 'run': {'src': 'running'},
             'aim': {'src': 'pistol', 'range': [72, 96], 'pingpong': 2.0, 'fwd': ['Weapon'], 'overlay': ov},
             'attack': {'src': 'pistol', 'hold': 84, 'len': 0.36, 'fwd': ['Weapon'], 'kick': 0.03, 'kickRot': 14, 'kickChest': 2, 'loop': False, 'overlay': ov}}
        kneel(c); c.update(deaths()); return c
    # hand-held styles (melee, staff, unarmed casters, bow, throw)
    A = {'melee': {'src': 'melee', 'range': [5, 55], 'loop': False}, 'combo': {'src': 'combo', 'loop': False},
         'hammer': {'src': 'hammer', 'loop': False}, 'reap': {'src': 'reap', 'range': [60, 130], 'loop': False},
         'cast': {'src': 'cast', 'range': [30, 63], 'loop': False}, 'bow': {'src': 'bow', 'range': [100, 120], 'yaw': -90, 'loop': False},
         'throw': {'src': 'throw', 'range': [0, 38], 'yawLock': 1.0, 'loop': False}}[atk]
    heavy = atk in ('hammer', 'reap')
    c = {'idle': {'src': 'idle', 'posture': IDLEP}, 'walk': {'src': 'orcwalk' if heavy else 'walking'}, 'run': {'src': 'charge' if atk in ('hammer', 'melee', 'combo') else 'running'},
         'aim': {'src': 'combatidle'} if atk != 'bow' else {'src': 'bow', 'range': [2, 18], 'pingpong': 2.0, 'yaw': -90}, 'attack': A}
    if fly:   # airborne: no stepping, legs trail, body leans into flight
        for k in ('idle', 'walk', 'run', 'aim'):
            c[k] = {'src': 'combatidle' if k != 'idle' else 'idle', 'fly': True, 'flyKind': k, 'ground': 'none'}
            if k == 'run': c[k]['flap'] = [42, 3.2, 12]
        c['attack'] = dict(A, fly=True, flyKind='attack', ground='none')
    c.update(deaths())
    return c
U = {}
def unit(key, h, weapons=(), style='hand', atk='melee', **kw):
    U[key] = dict(h=h, weapons=list(weapons), style=style, atk=atk, kw=kw)
# ---------------- elves ----------------
unit('elf_dawn', 1.84, [wp('shurikencat', 1.0)], 'rifle2h', gunBack=0.1, skirt=0.8, istyle='rifle')
unit('elf_thorn', 1.84, [wp('longbow', 1.45, hand='L', hold='bow')], atk='bow', skirt=1.0, istyle='bow', gait=dict(walk='stylish', run='runfast4'))
unit('elf_wraithd', 1.94, [wp('sabre', 0.85, hold='sword'), wp('sabre', 0.85, bone='Weapon2', hand='L', hold='sword')], atk='combo', istyle='dual', gait=dict(walk='quickwalk', run='runfast4'))
unit('elf_sentinel', 5.65, [wp('plasmacannon', 2.35)], 'rifle2h', gunBack=0.15, istyle='armgun', kind='walker')
unit('elf_starseer', 2.13, [wp('elfstaff', 1.9, hold='staff')], atk='cast', skirt=1.0, istyle='staff', gait=dict(walk='stylish'))
# ---------------- demons ----------------
unit('demon_imp', 1.18, [], atk='cast', fly=True, hover=1.5, wings=dict(back=0.085, below=0.15), flap=[34, 2.6, 18], muzzleHand='R', istyle='cast', kind='hum', flyPose={'idle': 2, 'aim': 4, 'walk': 10, 'run': 16, 'attack': 4, 'trail': 14})
unit('demon_succubus', 1.9, [wp('dagger', 0.55, hold='sword')], atk='combo', istyle='melee', gait=dict(walk='stylish', run='run2'))
unit('demon_pyrefiend', 2.0, [], atk='cast', muzzleHand='R', istyle='cast', gait=dict(walk='monster'))
unit('demon_brute', 2.62, [wp('cleaver', 1.6, hold='sword')], atk='hammer', posture=[8, -2], istyle='melee', gait=dict(walk='monster'))
unit('demon_archfiend', 2.81, [wp('greatsword', 2.0, hold='sword')], atk='hammer', posture=[6, -2], istyle='melee', wings=dict(back=0.14, minx=0.08, below=0.3), flap=[9, 0.7, 14])
# ---------------- reptiles ----------------
unit('reptile_skink', 1.47, [wp('blowpipe', 1.25)], 'rifle2h', gunBack=0.05, istyle='mouth', gait=dict(walk='crouch', run='runfast4'))
unit('reptile_scaleguard', 2.12, [wp('spear', 2.2, hold='staff'), wp('roundshield', 0.8, bone='Weapon2', hand='L', hold='shield')], atk='melee', istyle='spear', gait=dict(walk='spearwalk'))
unit('reptile_raptor', 1.93, [wp('macuahuitl', 0.9, hold='sword'), wp('macuahuitl', 0.9, bone='Weapon2', hand='L', hold='sword')], atk='combo', istyle='dual', gait=dict(walk='crouch', run='runfast4'))
unit('reptile_basilisk', 1.84, [], atk='throw', muzzleHand='R', istyle='throw', gait=dict(walk='crouch', run='run2'))
unit('reptile_sunpriest', 2.23, [wp('sunstaff', 2.0, hold='staff')], atk='cast', skirt=0.8, istyle='staff')
unit('reptile_thunderhorn', 4.4, [wp('rokkit', 2.9)], 'shoulder', contact=-0.1, sx=-0.05, sz=-0.12, tubeR=0.08, support=0.24, supx=0.0, istyle='shoulder')
unit('reptile_drake', 1.87, [wp('spear', 2.2, hold='staff')], atk='melee', fly=True, hover=2.6, wings=dict(back=0.165, minx=0.09, below=0.6), flap=[30, 1.8, 15], istyle='spear', flyPose={'idle': 2, 'aim': 4, 'walk': 10, 'run': 16, 'attack': 4, 'trail': 14})
# ---------------- goblins ----------------
unit('goblin_grot', 1.25, [wp('scrappistol', 0.36)], 'pistol', istyle='pistol', gait=dict(walk='sneaky', run='runfast7'))
unit('goblin_boomstick', 1.61, [wp('shotgun', 0.95)], 'rifle2h', gunBack=0.12, istyle='rifle', gait=dict(walk='crouch', run='runfast7'))
unit('goblin_rokkit', 1.52, [wp('rokkit', 1.2)], 'shoulder', contact=-0.1, sx=-0.05, sz=-0.12, tubeR=0.08, support=0.24, supx=0.0, istyle='shoulder', gait=dict(walk='sneaky'))
unit('goblin_sneaky', 1.33, [wp('dagger', 0.5, hold='sword'), wp('dagger', 0.5, bone='Weapon2', hand='L', hold='sword')], atk='combo', skirt=0.7, istyle='dual', gait=dict(walk='sneaky', run='runfast7'))
unit('goblin_stikk', 1.25, [], atk='throw', muzzleHand='R', istyle='throw', rig='rig_goblin_grot', gait=dict(walk='sneaky', run='jumprun'))
unit('goblin_stompa', 4.25, [wp('shotgun', 3.4)], 'rifle2h', gunBack=0.15, istyle='armgun', kind='walker')
unit('goblin_boss', 2.5, [wp('choppa', 1.4, hold='sword')], atk='hammer', posture=[6, -2], istyle='melee', rigid=[dict(bone='Chest', ymin=0.1, zmin=0.3), dict(bone='Chest', ymin=0.075, zmin=0.78), dict(bone='Head', xmin=-0.068, xmax=0.068, ymax=-0.048, zmin=0.592)])
# ---------------- aliens ----------------
unit('alien_infil', 1.58, [wp('plasmapistol', 0.42)], 'pistol', istyle='pistol', gait=dict(walk='quickwalk', run='runfast4'))
unit('alien_exo', 2.3, [wp('plasmacannon', 1.15)], 'rifle2h', gunBack=0.15, istyle='hip')
unit('alien_adept', 1.72, [], atk='cast', muzzleHand='R', istyle='cast', rig='rig_alien_infil', gait=dict(walk='quickwalk'))
unit('alien_overseer', 2.33, [wp('ringstaff', 1.8, hold='staff')], atk='cast', skirt=1.0, istyle='staff', gait=dict(walk='stylish'))
# ---------------- spirits ----------------
unit('spirit_revenant', 2.02, [wp('ghostsword', 1.1, hold='sword'), wp('kiteshield', 0.8, bone='Weapon2', hand='L', hold='shield')], atk='melee', istyle='melee', kind='spirit', gait=dict(walk='monster'))
unit('spirit_reaper', 2.2, [wp('scythe', 2.3, hold='staff')], atk='reap', hover=0.45, skirt=1.0, fly=True, istyle='two', kind='spirit', flyPose={'idle': 4, 'aim': 6, 'walk': 12, 'run': 16, 'attack': 6, 'trail': 4, 'knee': [12, 22], 'point': 55, 'dangle': 3})
unit('spirit_banshee', 1.84, [], atk='cast', fly=True, hover=1.0, skirt=1.0, muzzleHand='R', istyle='cast', kind='spirit', flyPose={'idle': 4, 'aim': 6, 'walk': 12, 'run': 16, 'attack': 6, 'trail': 4, 'knee': [12, 22], 'point': 55, 'dangle': 3})
unit('spirit_hollow', 6.9, [wp('ghostsword', 3.6, hold='sword')], atk='hammer', posture=[6, -2], istyle='melee', kind='spirit')
unit('spirit_lantern', 1.95, [wp('lanternpole', 2.0, hold='staff')], atk='cast', fly=True, hover=0.35, skirt=1.0, istyle='lantern', kind='spirit', flyPose={'idle': 4, 'aim': 6, 'walk': 12, 'run': 16, 'attack': 6, 'trail': 4, 'knee': [12, 22], 'point': 55, 'dangle': 3})
# ---------------- humans (bodies from the earlier human pass) ----------------
unit('human_grenadier', 1.84, [], atk='throw', muzzleHand='R', istyle='throw', rig='guard_rig')

BUILD_KEYS = ('tail', 'wings', 'muzzleHand', 'rigid')
RT_KEYS = ('tubeR', 'support', 'supx', 'gripF', 'flyPose', 'armflap', 'gunBack', 'skirt', 'posture', 'hover', 'flap', 'legBend', 'contact', 'sx', 'sz', 'tailAmp')
def write(key):
    u = U[key]; kw = u['kw']
    b = dict(rig=f"{R}/dl/{kw.get('rig', 'rig_' + key)}.glb", out=f'{R}/b/{key}.blend', height=u['h'], weapons=u['weapons'])
    for k in BUILD_KEYS:
        if k in kw: b[k] = kw[k]
    rs = 'hand' if u['style'] in ('hand', 'pistol') else u['style']
    rt = dict(rig=f'{R}/b/{key}.blend', out=f'{R}/b/out/{key}.glb', style=rs, clips=clips(u['style'], u['atk'], kw.get('fly', False)))
    for k, src in kw.get('gait', {}).items():   # faction-specific locomotion (goblin skulk, raptor sprint ...)
        c = rt['clips'][k]; orig = c['src']; c['src'] = src
        if u['style'] in ('rifle2h', 'shoulder'):   # keep the weapon-holding arms from the original clip
            c['overlay'] = {'src': orig, 'bones': ['Shoulder.L', 'UpperArm.L', 'LowerArm.L', 'Hand.L', 'Shoulder.R', 'UpperArm.R', 'LowerArm.R', 'Hand.R']}
    if any(w.get('lh') and w.get('hold') == 'sword' for w in u['weapons']):   # two-handed blades: one-hand carry out of combat (no arm wrapped behind the back)
        for k in ('idle', 'walk', 'run'): rt['clips'][k]['lh'] = False
    if kw.get('kind') == 'walker': rt['clips']['run'] = dict(rt['clips']['walk'])   # heavy walkers never sprint
    for k in RT_KEYS:
        if k in kw: rt[k] = kw[k]
    if kw.get('fly'):
        for c in rt['clips'].values():
            if c['src'] in ('deathback', 'blown', 'hit'): c['hover'] = kw.get('hover', 0)
    json.dump(b, open(f'{OUT}/{key}.json', 'w'), indent=1); json.dump(rt, open(f'{OUT}/{key}_rt.json', 'w'), indent=1)
    inst = dict(style=kw.get('istyle', 'melee'), hover=kw.get('hover', 0.0), kind=kw.get('kind', 'hum'))
    json.dump(inst, open(f'{OUT}/{key}_inst.json', 'w'))
if __name__ == '__main__':
    for k in (sys.argv[1:] or U): write(k)
    print('wrote', len(sys.argv[1:]) or len(U))
