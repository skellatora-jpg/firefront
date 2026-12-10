import bpy, math
bpy.ops.wm.open_mainfile(filepath='dec.blend')
sc=bpy.context.scene; sc.render.engine='CYCLES'; sc.cycles.samples=8; sc.cycles.use_denoising=False; w=bpy.data.worlds.new('w'); sc.world=w; w.use_nodes=True; w.node_tree.nodes['Background'].inputs[1].default_value=1.5; w.node_tree.nodes['Background'].inputs[0].default_value=(1,1,1,1)
sc.render.resolution_x=sc.render.resolution_y=640
cam=bpy.data.objects.new('cam',bpy.data.cameras.new('c')); sc.collection.objects.link(cam); sc.camera=cam
cam.data.type='ORTHO'; cam.data.ortho_scale=2.0
for name,loc,rot in [('front',(0,-5,0),(math.pi/2,0,0)),('back',(0,5,0),(math.pi/2,0,math.pi)),('right',(5,0,0),(math.pi/2,0,math.pi/2)),('top',(0,0,5),(0,0,0))]:
    cam.location=loc; cam.rotation_euler=rot; sc.render.filepath=f'//v_{name}.png'; bpy.ops.render.render(write_still=True)
