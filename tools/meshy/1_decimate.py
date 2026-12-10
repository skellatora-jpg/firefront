import bpy, math, mathutils
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath='rifleman.glb')
o=bpy.data.objects['geometry_0']; bpy.context.view_layer.objects.active=o; o.select_set(True)
bpy.ops.object.transform_apply(location=True,rotation=True,scale=True)
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.remove_doubles(threshold=0.0005); bpy.ops.object.mode_set(mode='OBJECT')
for r in (0.1, 0.11):
    m=o.modifiers.new('d','DECIMATE'); m.ratio=r; m.use_collapse_triangulate=True
    bpy.ops.object.modifier_apply(modifier='d')
    print('tris', sum(len(p.vertices)-2 for p in o.data.polygons))
bb=[o.matrix_world@mathutils.Vector(c) for c in o.bound_box]
print('min',[round(min(v[i] for v in bb),3) for i in range(3)],'max',[round(max(v[i] for v in bb),3) for i in range(3)])
bpy.ops.wm.save_as_mainfile(filepath='/tmp/claude-0/s/570087963266/scratchpad/meshy/dec.blend')
