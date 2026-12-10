import bpy, math, mathutils
from mathutils import Vector, Matrix, Quaternion
bpy.ops.wm.open_mainfile(filepath='dec.blend')
o=[x for x in bpy.data.objects if x.type=='MESH'][0]; o.name='body'
bpy.context.view_layer.objects.active=o; o.select_set(True)
m=o.modifiers.new('d','DECIMATE'); m.ratio=14000/26103; bpy.ops.object.modifier_apply(modifier='d')
S=1.84/1.902
def T(x,y,z): return Vector((x*S, (y-0.2)*S, (z+0.951)*S))
for v in o.data.vertices: v.co=T(*v.co)
o.data.update()
print('tris', sum(len(p.vertices)-2 for p in o.data.polygons))
# image downscale
for im in bpy.data.images:
    if im.size[0]>1024: im.scale(1024,1024)
J={'Hips': ((0, 0.2, 0.1), (0, 0.2, 0.28), None), 'Spine': ((0, 0.2, 0.28), (0, 0.19, 0.42), 'Hips'), 'Chest': ((0, 0.19, 0.42), (0, 0.2, 0.6), 'Spine'), 'Neck': ((0, 0.2, 0.6), (0, 0.21, 0.67), 'Chest'), 'Head': ((0, 0.21, 0.67), (0, 0.22, 0.94), 'Neck'), 'Shoulder.R': ((-0.08, 0.2, 0.56), (-0.25, 0.2, 0.53), 'Chest'), 'UpperArm.R': ((-0.25, 0.2, 0.53), (-0.39, 0.13, 0.31), 'Shoulder.R'), 'LowerArm.R': ((-0.39, 0.13, 0.31), (-0.42, -0.04, 0.46), 'UpperArm.R'), 'Hand.R': ((-0.42, -0.04, 0.46), (-0.43, -0.1, 0.5), 'LowerArm.R'), 'UpperLeg.R': ((-0.1, 0.2, 0.08), (-0.16, 0.23, -0.36), 'Hips'), 'LowerLeg.R': ((-0.16, 0.23, -0.36), (-0.29, 0.27, -0.81), 'UpperLeg.R'), 'Foot.R': ((-0.29, 0.27, -0.81), (-0.3, 0.03, -0.93), 'LowerLeg.R'), 'Shoulder.L': ((0.08, 0.2, 0.56), (0.25, 0.2, 0.53), 'Chest'), 'UpperArm.L': ((0.25, 0.2, 0.53), (0.39, 0.13, 0.31), 'Shoulder.L'), 'LowerArm.L': ((0.39, 0.13, 0.31), (0.42, -0.04, 0.46), 'UpperArm.L'), 'Hand.L': ((0.42, -0.04, 0.46), (0.43, -0.1, 0.5), 'LowerArm.L'), 'UpperLeg.L': ((0.1, 0.2, 0.08), (0.16, 0.23, -0.36), 'Hips'), 'LowerLeg.L': ((0.16, 0.23, -0.36), (0.29, 0.27, -0.81), 'UpperLeg.L'), 'Foot.L': ((0.29, 0.27, -0.81), (0.3, 0.03, -0.93), 'LowerLeg.L'), 'Weapon': ((-0.45, 0.02, 0.6), (-0.69, -0.46, 0.71), 'Hand.R'), 'Weapon2': ((0.45, 0.02, 0.6), (0.69, -0.46, 0.71), 'Hand.L')}
arm=bpy.data.armatures.new('rig'); ao=bpy.data.objects.new('rig',arm); bpy.context.scene.collection.objects.link(ao)
bpy.ops.object.select_all(action='DESELECT'); bpy.context.view_layer.objects.active=ao; ao.select_set(True)
bpy.ops.object.mode_set(mode='EDIT')
for n,(h,t,p) in J.items():
    b=arm.edit_bones.new(n); b.head=T(*h); b.tail=T(*t); b.roll=0
for n,(h,t,p) in J.items():
    if p: b=arm.edit_bones[n]; b.parent=arm.edit_bones[p]; b.use_connect=(n not in('Weapon','Weapon2','Shoulder.R','Shoulder.L','UpperLeg.R','UpperLeg.L') and (b.head-b.parent.tail).length<1e-4)
bpy.ops.object.mode_set(mode='OBJECT')
bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); ao.select_set(True); bpy.context.view_layer.objects.active=ao
bpy.ops.object.parent_set(type='ARMATURE_AUTO')
# weapon region rigid
vg={g.index:g.name for g in o.vertex_groups}
segs={'Weapon':(T(*J['Weapon'][0]),T(*J['Weapon'][1])),'Weapon2':(T(*J['Weapon2'][0]),T(*J['Weapon2'][1]))}
def dseg(p,a,b):
    ab=b-a; t=max(0,min(1,(p-a).dot(ab)/ab.length_squared)); return (a+ab*t-p).length
cnt=0; empty=0
for v in o.data.vertices:
    ws={vg[g.group]:g.weight for g in v.groups if g.weight>0}
    if not ws: empty+=1
    for wn,(a,b) in segs.items():
        if dseg(v.co,a,b)<0.13*S or ws.get(wn,0)>0.3:
            for g in list(v.groups): o.vertex_groups[vg[g.group]].remove([v.index])
            o.vertex_groups[wn].add([v.index],1.0,'REPLACE'); cnt+=1; break
for v in o.data.vertices:
    if not any(g.weight>0 for g in v.groups): o.vertex_groups['Chest'].add([v.index],1.0,'REPLACE')
print('weapon verts',cnt,'unweighted',empty)
# empties
bpy.ops.object.mode_set(mode='OBJECT')
def empty(name,bone,pos):
    e=bpy.data.objects.new(name,None); bpy.context.scene.collection.objects.link(e)
    e.parent=ao; e.parent_type='BONE'; e.parent_bone=bone
    bm=ao.data.bones[bone].matrix_local; e.matrix_world=Matrix.Translation(pos); return e
empty('muzzle','Weapon',T(-0.70,-0.48,0.71)); empty('muzzle2','Weapon2',T(0.70,-0.48,0.71)); empty('eye','Head',T(0,0.08,0.77))
bpy.ops.wm.save_as_mainfile(filepath='/tmp/claude-0/s/570087963266/scratchpad/storm/rigged.blend')
