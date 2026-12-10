import bpy, math, mathutils
from mathutils import Vector, Matrix, Quaternion
bpy.ops.wm.open_mainfile(filepath='dec.blend')
o=[x for x in bpy.data.objects if x.type=='MESH'][0]; o.name='body'
bpy.context.view_layer.objects.active=o; o.select_set(True)
m=o.modifiers.new('d','DECIMATE'); m.ratio=14000/26103; bpy.ops.object.modifier_apply(modifier='d')
S=2.12/1.90
def T(x,y,z): return Vector(((x+0.05)*S, (y-0.02)*S, (z+0.951)*S))
for v in o.data.vertices: v.co=T(*v.co)
o.data.update()
print('tris', sum(len(p.vertices)-2 for p in o.data.polygons))
# image downscale
for im in bpy.data.images:
    if im.size[0]>1024: im.scale(1024,1024)
J={'Hips': ((-0.05, 0.02, 0.1), (-0.05, 0.02, 0.28), None), 'Spine': ((-0.05, 0.02, 0.28), (-0.05, 0.02, 0.42), 'Hips'), 'Chest': ((-0.05, 0.02, 0.42), (-0.05, 0.02, 0.6), 'Spine'), 'Neck': ((-0.05, 0.02, 0.6), (-0.06, 0.01, 0.67), 'Chest'), 'Head': ((-0.06, 0.01, 0.67), (-0.06, 0.0, 0.94), 'Neck'), 'Shoulder.R': ((-0.1, 0.02, 0.56), (-0.25, 0.02, 0.53), 'Chest'), 'UpperArm.R': ((-0.25, 0.02, 0.53), (-0.47, -0.05, 0.36), 'Shoulder.R'), 'LowerArm.R': ((-0.47, -0.05, 0.36), (-0.53, -0.15, 0.56), 'UpperArm.R'), 'Hand.R': ((-0.53, -0.15, 0.56), (-0.55, -0.16, 0.62), 'LowerArm.R'), 'Shoulder.L': ((0.0, 0.02, 0.56), (0.15, 0.02, 0.53), 'Chest'), 'UpperArm.L': ((0.15, 0.02, 0.53), (0.36, -0.02, 0.22), 'Shoulder.L'), 'LowerArm.L': ((0.36, -0.02, 0.22), (0.44, -0.09, -0.04), 'UpperArm.L'), 'Hand.L': ((0.44, -0.09, -0.04), (0.46, -0.1, -0.1), 'LowerArm.L'), 'UpperLeg.R': ((-0.14, 0.02, 0.08), (-0.15, 0.02, -0.34), 'Hips'), 'LowerLeg.R': ((-0.15, 0.02, -0.34), (-0.32, 0.06, -0.81), 'UpperLeg.R'), 'Foot.R': ((-0.32, 0.06, -0.81), (-0.34, -0.18, -0.93), 'LowerLeg.R'), 'UpperLeg.L': ((0.04, 0.02, 0.08), (0.08, 0.02, -0.34), 'Hips'), 'LowerLeg.L': ((0.08, 0.02, -0.34), (0.21, 0.06, -0.81), 'UpperLeg.L'), 'Foot.L': ((0.21, 0.06, -0.81), (0.23, -0.18, -0.93), 'LowerLeg.L'), 'Weapon': ((-0.53, -0.15, 0.55), (-0.6, -0.19, 0.88), 'Hand.R'), 'Weapon2': ((0.44, -0.09, -0.04), (0.77, -0.28, -0.93), 'Hand.L')}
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
segs={'Weapon':(T(*J['Weapon'][0]),T(*J['Weapon'][1]),0.06),'Weapon2':(T(*J['Weapon2'][0]),T(*J['Weapon2'][1]),0.04)}
larm=[(T(*J[n][0]),T(*J[n][1])) for n in ('UpperArm.L','LowerArm.L','Hand.L','Weapon2')]
def dseg(p,a,b):
    ab=b-a; t=max(0,min(1,(p-a).dot(ab)/ab.length_squared)); return (a+ab*t-p).length
cnt=0; empty=0; cape=0
def setw(v,name):
    for g in list(v.groups): o.vertex_groups[vg[g.group]].remove([v.index])
    o.vertex_groups[name].add([v.index],1.0,'REPLACE')
for v in o.data.vertices:
    done=False
    for wn,(a,b,rr) in segs.items():
        if dseg(v.co,a,b)<rr*S: setw(v,wn); cnt+=1; done=True; break
    if done: continue
    ox=v.co.x/S-0.05; oy=v.co.y/S+0.02; oz=v.co.z/S-0.951
    if oz<0.35 and oz>-0.75 and (oy>0.10 or abs(ox+0.05)>0.28) and min(dseg(v.co,a,b) for a,b in larm)>0.10*S:
        setw(v,'Hips'); cape+=1
for v in o.data.vertices:
    if not any(g.weight>0 for g in v.groups): o.vertex_groups['Chest'].add([v.index],1.0,'REPLACE')
print('cape verts',cape)
print('weapon verts',cnt,'unweighted',empty)
# empties
bpy.ops.object.mode_set(mode='OBJECT')
def empty(name,bone,pos):
    e=bpy.data.objects.new(name,None); bpy.context.scene.collection.objects.link(e)
    e.parent=ao; e.parent_type='BONE'; e.parent_bone=bone
    bm=ao.data.bones[bone].matrix_local; e.matrix_world=Matrix.Translation(pos); return e
empty('muzzle','Weapon',T(-0.60,-0.20,0.90)); empty('eye','Head',T(-0.06,-0.08,0.78))
bpy.ops.wm.save_as_mainfile(filepath='/tmp/claude-0/s/570087963266/scratchpad/comm/rigged.blend')
