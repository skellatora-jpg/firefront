import bpy, math
bpy.ops.wm.open_mainfile(filepath='anim.blend')
sc=bpy.context.scene; sc.render.engine='CYCLES'; sc.cycles.samples=6; sc.cycles.use_denoising=False
w=bpy.data.worlds.new('w'); sc.world=w; w.use_nodes=True; w.node_tree.nodes['Background'].inputs[1].default_value=3.0
sc.render.resolution_x=360; sc.render.resolution_y=420
cam=bpy.data.objects.new('cam',bpy.data.cameras.new('c')); sc.collection.objects.link(cam); sc.camera=cam
cam.data.type='ORTHO'; cam.data.ortho_scale=2.3
ao=bpy.data.objects['rig']
shots=[('idle',1,'front'),('walk',8,'side'),('run',6,'side'),('aim',1,'front'),('aim',1,'side'),('aim',1,'top'),('death',40,'side'),('death2',34,'side')]
for i,(a,f,view) in enumerate(shots):
    for tr in ao.animation_data.nla_tracks: tr.mute=(tr.name!=a)
    sc.frame_set(f)
    if view=='front': cam.location=(0,-5,0.95); cam.rotation_euler=(math.pi/2,0,0)
    elif view=='side': cam.location=(5,0,0.95); cam.rotation_euler=(math.pi/2,0,math.pi/2)
    else: cam.location=(3.5,-3.5,2.4); cam.rotation_euler=(math.radians(62),0,math.radians(45)); cam.data.ortho_scale=2.8
    sc.render.filepath=f'//p{i}.png'; bpy.ops.render.render(write_still=True)
