import bpy, math, mathutils
from mathutils import Vector, Matrix, Quaternion
bpy.ops.wm.open_mainfile(filepath='dec.blend')
o=[x for x in bpy.data.objects if x.type=='MESH'][0]; o.name='body'
bpy.context.view_layer.objects.active=o; o.select_set(True)
m=o.modifiers.new('d','DECIMATE'); m.ratio=14000/26103; bpy.ops.object.modifier_apply(modifier='d')
S=1.84/1.90
def T(x,y,z): return Vector(((x+0.17)*S, (y-0.05)*S, (z+0.951)*S))
for v in o.data.vertices: v.co=T(*v.co)
o.data.update()
print('tris', sum(len(p.vertices)-2 for p in o.data.polygons))
# image downscale
for im in bpy.data.images:
    if im.size[0]>1024: im.scale(1024,1024)
J={'Hips': ((-0.18, 0.08, 0.1), (-0.18, 0.08, 0.28), None), 'Spine': ((-0.18, 0.08, 0.28), (-0.18, 0.09, 0.42), 'Hips'), 'Chest': ((-0.18, 0.09, 0.42), (-0.19, 0.09, 0.6), 'Spine'), 'Neck': ((-0.19, 0.09, 0.6), (-0.2, 0.09, 0.66), 'Chest'), 'Head': ((-0.2, 0.09, 0.66), (-0.2, 0.09, 0.92), 'Neck'), 'Shoulder.R': ((-0.25, 0.08, 0.55), (-0.38, 0.08, 0.52), 'Chest'), 'UpperArm.R': ((-0.38, 0.08, 0.52), (-0.5, 0.1, 0.28), 'Shoulder.R'), 'LowerArm.R': ((-0.5, 0.1, 0.28), (-0.23, -0.08, 0.16), 'UpperArm.R'), 'Hand.R': ((-0.23, -0.08, 0.16), (-0.18, -0.12, 0.14), 'LowerArm.R'), 'Shoulder.L': ((-0.12, 0.08, 0.55), (0.02, 0.08, 0.52), 'Chest'), 'UpperArm.L': ((0.02, 0.08, 0.52), (0.08, 0.0, 0.27), 'Shoulder.L'), 'LowerArm.L': ((0.08, 0.0, 0.27), (0.03, -0.15, 0.12), 'UpperArm.L'), 'Hand.L': ((0.03, -0.15, 0.12), (0.06, -0.2, 0.08), 'LowerArm.L'), 'UpperLeg.R': ((-0.27, 0.08, 0.08), (-0.33, 0.06, -0.34), 'Hips'), 'LowerLeg.R': ((-0.33, 0.06, -0.34), (-0.47, 0.12, -0.81), 'UpperLeg.R'), 'Foot.R': ((-0.47, 0.12, -0.81), (-0.48, -0.12, -0.93), 'LowerLeg.R'), 'UpperLeg.L': ((-0.09, 0.08, 0.08), (-0.06, 0.06, -0.34), 'Hips'), 'LowerLeg.L': ((-0.06, 0.06, -0.34), (0.11, 0.12, -0.81), 'UpperLeg.L'), 'Foot.L': ((0.11, 0.12, -0.81), (0.12, -0.12, -0.93), 'LowerLeg.L'), 'Weapon': ((-0.28, -0.05, 0.25), (0.75, -0.4, -0.13), 'Hand.R')}
arm=bpy.data.armatures.new('rig'); ao=bpy.data.objects.new('rig',arm); bpy.context.scene.collection.objects.link(ao)
bpy.ops.object.select_all(action='DESELECT'); bpy.context.view_layer.objects.active=ao; ao.select_set(True)
bpy.ops.object.mode_set(mode='EDIT')
for n,(h,t,p) in J.items():
    b=arm.edit_bones.new(n); b.head=T(*h); b.tail=T(*t); b.roll=0
for n,(h,t,p) in J.items():
    if p: b=arm.edit_bones[n]; b.parent=arm.edit_bones[p]; b.use_connect=(n not in('Weapon','Shoulder.R','Shoulder.L','UpperLeg.R','UpperLeg.L') and (b.head-b.parent.tail).length<1e-4)
bpy.ops.object.mode_set(mode='OBJECT')
bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); ao.select_set(True); bpy.context.view_layer.objects.active=ao
bpy.ops.object.parent_set(type='ARMATURE_AUTO')
# weapon region rigid
vg={g.index:g.name for g in o.vertex_groups}
wseg=(T(*J['Weapon'][0]),T(*J['Weapon'][1]))
def dseg(p,a,b):
    ab=b-a; t=max(0,min(1,(p-a).dot(ab)/ab.length_squared)); return (a+ab*t-p).length
cnt=0; empty=0
W=o.vertex_groups['Weapon']
for v in o.data.vertices:
    ws={vg[g.group]:g.weight for g in v.groups if g.weight>0}
    if not ws: empty+=1
    near=dseg(v.co,*wseg)<0.075*S
    if v.co.x < (-0.48+0.17)*S and v.co.z > (-0.2+0.951)*S and not near:
        for g in list(v.groups): o.vertex_groups[vg[g.group]].remove([v.index])
        o.vertex_groups['Chest'].add([v.index],1.0,'REPLACE'); continue
    if near or ws.get('Weapon',0)>0.3:
        for g in list(v.groups): o.vertex_groups[vg[g.group]].remove([v.index])
        W.add([v.index],1.0,'REPLACE'); cnt+=1
print('weapon verts',cnt,'unweighted',empty)
# empties
bpy.ops.object.mode_set(mode='OBJECT')
def empty(name,bone,pos):
    e=bpy.data.objects.new(name,None); bpy.context.scene.collection.objects.link(e)
    e.parent=ao; e.parent_type='BONE'; e.parent_bone=bone
    bm=ao.data.bones[bone].matrix_local; e.matrix_world=Matrix.Translation(pos); return e
empty('muzzle','Weapon',T(0.77,-0.41,-0.14)); empty('eye','Head',T(-0.20,-0.03,0.74))
bpy.ops.wm.save_as_mainfile(filepath='/tmp/claude-0/s/570087963266/scratchpad/pyre/rigged.blend')
