# verify unit GLBs: python3 tools/gen3d_verify.py <models dir>
import sys, os, json, struct
d = sys.argv[1]; units = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'units.json')))
HB = ['Hips', 'Spine', 'Chest', 'Neck', 'Head'] + [b + s for s in ('.L', '.R') for b in ('Shoulder', 'UpperArm', 'LowerArm', 'Hand', 'UpperLeg', 'LowerLeg', 'Foot')]
bad = 0; total = 0
for u in units:
    k = u['key']; p = os.path.join(d, k + '.glb'); issues = []
    if not os.path.exists(p): print('MISSING', k); bad += 1; continue
    b = open(p, 'rb').read(); total += len(b)
    n = struct.unpack('<I', b[12:16])[0]; j = json.loads(b[20:20 + n])
    clips = [a['name'] for a in j.get('animations', [])]; nodes = [x.get('name') for x in j['nodes']]
    tris = sum(j['accessors'][pr['indices']]['count'] // 3 for m in j['meshes'] for pr in m['primitives'])
    hum = u['art']['kind'] in ('hum', 'walker') or (u['art']['kind'] == 'ghost' and u['art'].get('sub') != 'wisp')
    need = ['idle', 'walk', 'run', 'attack', 'aim', 'hit', 'death', 'death2'] if hum else ['idle', 'walk', 'attack', 'death']
    for c in need:
        if c not in clips: issues.append('noclip:' + c)
    if hum:
        for bn in HB:
            if bn not in nodes: issues.append('nobone:' + bn)
        if not any(x and x.startswith('weapon') for x in nodes): issues.append('noweapon')
    for e in ('muzzle', 'eye'):
        if e not in nodes: issues.append('no' + e)
    bud = 5000 if (u['size'] <= 8 and not u['hero']) else (8000 if u['size'] <= 12 else 14000)
    szb = 350 if bud == 5000 else 900
    if tris > bud: issues.append('tris>%d' % bud)
    if len(b) > szb * 1024: issues.append('size>%dKB' % szb)
    if not j.get('skins'): issues.append('noskin')
    # bounds from POSITION accessors (bind pose, mesh space)
    mn = [1e9] * 3; mx = [-1e9] * 3
    for m in j['meshes']:
        for pr in m['primitives']:
            a = j['accessors'][pr['attributes']['POSITION']]
            for i in range(3): mn[i] = min(mn[i], a['min'][i]); mx[i] = max(mx[i], a['max'][i])
    print('%-22s tris=%5d size=%4dKB clips=%d nodes=%3d ymin=%.2f ymax=%.2f %s' % (k, tris, len(b) // 1024, len(clips), len(nodes), mn[1], mx[1], ' '.join(issues) or 'OK'))
    bad += bool(issues)
print('units=%d bad=%d total=%.1fMB' % (len(units), bad, total / 1e6))
