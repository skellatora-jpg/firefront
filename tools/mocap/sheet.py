# Contact sheet of a retargeted .blend: blender -b --python sheet.py -- file.blend out.png "clip:frame:view,..."
import bpy, math, sys, os
f, out, shots = sys.argv[-3], sys.argv[-2], sys.argv[-1]
bpy.ops.wm.open_mainfile(filepath=f)
sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.samples = 5; sc.cycles.use_denoising = False
w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[1].default_value = 3.0
sc.render.resolution_x = 300; sc.render.resolution_y = 340
cam = bpy.data.objects.new('cam', bpy.data.cameras.new('c')); sc.collection.objects.link(cam); sc.camera = cam
cam.data.type = 'ORTHO'
ao = bpy.data.objects['rig']; H = max(v.co.z for v in bpy.data.objects['body'].data.vertices)
tmp = os.path.dirname(out) + '/_sh'; os.makedirs(tmp, exist_ok=True); files = []
for i, s in enumerate(shots.split(',')):
    a, fr, view = s.split(':')
    for tr in ao.animation_data.nla_tracks: tr.mute = (tr.name != a)
    sc.frame_set(int(fr)); cam.data.ortho_scale = H * 1.35; zc = H * 0.5
    if view == 'front': cam.location = (0, -6, zc); cam.rotation_euler = (math.pi / 2, 0, 0)
    elif view == 'side': cam.location = (6, 0, zc); cam.rotation_euler = (math.pi / 2, 0, math.pi / 2)
    elif view == 'top': cam.location = (0, 0, 6); cam.rotation_euler = (0, 0, 0)
    else: cam.location = (4.2, -4.2, zc + 2.6); cam.rotation_euler = (math.radians(63), 0, math.radians(45)); cam.data.ortho_scale = H * 1.6
    p = f'{tmp}/{i:02d}.png'; sc.render.filepath = p; bpy.ops.render.render(write_still=True); files.append((p, s))
import subprocess, json
json.dump(files, open(tmp + '/list.json', 'w'))
