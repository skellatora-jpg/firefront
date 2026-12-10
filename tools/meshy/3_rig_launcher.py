import bpy, math, mathutils
from mathutils import Vector, Matrix, Quaternion
bpy.ops.wm.open_mainfile(filepath='dec.blend')
o=[x for x in bpy.data.objects if x.type=='MESH'][0]; o.name='body'
bpy.context.view_layer.objects.active=o; o.select_set(True)
m=o.modifiers.new('d','DECIMATE'); m.ratio=14000/26103; bpy.ops.object.modifier_apply(modifier='d')
S=1.0
def T(x,y,z): return Vector(((x+0.04)*S, y*S, (z+0.947)*S))
for v in o.data.vertices: v.co=T(*v.co)
o.data.update()
print('tris', sum(len(p.vertices)-2 for p in o.data.polygons))
# image downscale
for im in bpy.data.images:
    if im.size[0]>1024: im.scale(1024,1024) if 'normal' not in im.name.lower() else im.scale(512,512)
J={'Hips':((-0.03,0.05,0.07),(-0.03,0.05,0.25),None),
 'Spine':((-0.03,0.05,0.25),(-0.03,0.06,0.40),'Hips'),
 'Chest':((-0.03,0.06,0.40),(-0.02,0.08,0.57),'Spine'),
 'Neck':((-0.02,0.08,0.57),(-0.02,0.10,0.63),'Chest'),
 'Head':((-0.02,0.10,0.63),(-0.02,0.12,0.86),'Neck'),
 'Shoulder.R':((-0.10,0.06,0.53),(-0.26,0.06,0.50),'Chest'),
 'UpperArm.R':((-0.26,0.06,0.50),(-0.50,0.08,0.37),'Shoulder.R'),
 'LowerArm.R':((-0.50,0.08,0.37),(-0.38,0.12,0.56),'UpperArm.R'),
 'Hand.R':((-0.38,0.12,0.56),(-0.34,0.14,0.62),'LowerArm.R'),
 'Shoulder.L':((0.06,0.06,0.53),(0.25,0.06,0.50),'Chest'),
 'UpperArm.L':((0.25,0.06,0.50),(0.31,0.06,0.19),'Shoulder.L'),
 'LowerArm.L':((0.31,0.06,0.19),(0.30,0.02,-0.06),'UpperArm.L'),
 'Hand.L':((0.30,0.02,-0.06),(0.30,0.0,-0.14),'LowerArm.L'),
 'UpperLeg.R':((-0.12,0.05,0.04),(-0.18,0.04,-0.41),'Hips'),
 'LowerLeg.R':((-0.18,0.04,-0.41),(-0.27,0.10,-0.80),'UpperLeg.R'),
 'Foot.R':((-0.27,0.10,-0.80),(-0.29,-0.14,-0.93),'LowerLeg.R'),
 'UpperLeg.L':((0.06,0.05,0.04),(0.10,0.04,-0.41),'Hips'),
 'LowerLeg.L':((0.10,0.04,-0.41),(0.19,0.10,-0.80),'UpperLeg.L'),
 'Foot.L':((0.19,0.10,-0.80),(0.21,-0.14,-0.93),'LowerLeg.L'),
 'Weapon':((-0.94,0.19,0.62),(0.95,0.19,0.86),'Hand.R')}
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
    dd=dseg(v.co,*wseg); tt=(v.co-wseg[0]).dot(wseg[1]-wseg[0])/(wseg[1]-wseg[0]).length_squared
    rad=0.20 if tt<0.4 else (0.14 if tt<0.75 else 0.11)
    hd=(v.co-T(-0.02,0.10,0.72)).length
    near=(-0.03<tt<1.03) and dd<rad and not (hd<0.14 and dd>0.07)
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
empty('muzzle','Weapon',T(0.97,0.19,0.86)); empty('eye','Head',T(-0.02,0.0,0.70)); empty('lh_t','Weapon',T(0.36,0.15,0.66))
bpy.ops.wm.save_as_mainfile(filepath='/tmp/claude-0/s/570087963266/scratchpad/lancer/rigged.blend')
