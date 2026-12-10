import bpy, math
from mathutils import Vector, Matrix, Quaternion
bpy.ops.wm.open_mainfile(filepath='rigged.blend')
ao=bpy.data.objects['rig']; sc=bpy.context.scene; sc.render.fps=30
body=bpy.data.objects['body']
for v in body.data.vertices:
    if not any(g.weight>0 for g in v.groups): body.vertex_groups['Chest'].add([v.index],1.0,'REPLACE')
D=math.radians
for pb in ao.pose.bones: pb.rotation_mode='QUATERNION'
def lq(name, axis, ang):
    axis=Vector(axis).normalized()
    B=ao.data.bones[name].matrix_local.to_3x3()
    R=Matrix.Rotation(ang,3,Vector(axis))
    return (B.inverted()@R@B).to_quaternion()
def comp(name, rots):
    q=Quaternion()
    for ax,a in rots: q=lq(name,ax,a)@q
    return q
X=(1,0,0); Y=(0,1,0); Z=(0,0,1)
def make(name, length, posefn, loop=True, step=1):
    act=bpy.data.actions.new(name); ao.animation_data_create(); ao.animation_data.action=act
    n=max(2,round(length*30))
    frames=list(range(0,n+1,step))
    if frames[-1]!=n: frames.append(n)
    for f in frames:
        t=f/n
        pose=posefn(t)
        for pb in ao.pose.bones:
            r=pose.get(pb.name,[]); loc=pose.get(pb.name+'@',None)
            pb.rotation_quaternion=comp(pb.name,r) if r else Quaternion()
            pb.keyframe_insert('rotation_quaternion',frame=f+1)
            if pb.name=='Hips':
                B=ao.data.bones['Hips'].matrix_local.to_3x3()
                pb.location=B.inverted()@Vector(loc or (0,0,0)); pb.keyframe_insert('location',frame=f+1)
    tr=ao.animation_data.nla_tracks.new(); tr.name=name; st=tr.strips.new(name,1,act); ao.animation_data.action=None
    return act
s=math.sin; c=math.cos; P=2*math.pi
def legs(t, amp, knee, ph=0):
    out={}
    for side,o in (('L',0),('R',0.5)):
        a=(t+o+ph)%1
        sw=s(a*P)               # +1 forward
        out['UpperLeg.'+side]=[(X,-D(amp)*sw)]
        bend=knee*max(0,s(a*P+1.3))  # knee bends during swing
        out['LowerLeg.'+side]=[(X,D(8+bend))]
        out['Foot.'+side]=[(X,-D(8+bend*0.5)+D(amp*0.5)*sw)]
    return out
def stance_aim(t=0, kick=0):
    p={'Hips':[(Z,D(-42))],'Spine':[(Z,D(-24)),(Y,D(-kick*0.3))],'Chest':[(Z,D(-24)),(Y,D(-kick))],
       'Neck':[(Z,D(36))],'Head':[(Z,D(44)),(X,D(6))],
       'UpperLeg.R':[(Z,D(22)),(X,D(-12))],'LowerLeg.R':[(X,D(16))],'Foot.R':[(X,D(-4))],
       'UpperLeg.L':[(Z,D(22)),(X,D(10))],'LowerLeg.L':[(X,D(12))],'Foot.L':[(X,D(-20))]}
    p['Hips@']=(0,-0.02*kick/10,-0.04)
    return p
def idle(t):
    b=s(t*P); p={'LowerArm.L':[(X,D(-8))],'Chest':[(X,D(1.5*b))],'Spine':[(X,D(-0.8*b))],'Head':[(Z,D(12*s(t*P*0.5+0.4))),(X,D(-2*b))],'Hips@':(0,0,0.006*b)}
    p.update({'UpperLeg.L':[(X,D(2))],'UpperLeg.R':[(X,D(-2))]}); return p
def walk(t):
    p=legs(t,24,38); b=c(t*2*P)
    p['Hips@']=(0.012*s(t*P),0,-0.01-0.022*b); p['Hips']=[(Z,D(5*s(t*P))),(Y,D(3*s(t*P)))]
    p['UpperArm.L']=[(X,D(18*s(t*P)))]; p['LowerArm.L']=[(X,D(-18))]
    p['Spine']=[(Z,D(-6*s(t*P))),(X,D(4))]; p['Chest']=[(Z,D(-3*s(t*P)))]; p['Head']=[(Z,D(6*s(t*P)))]
    return p
def run(t):
    p=legs(t,42,70); b=c(t*2*P)
    p['Hips@']=(0.015*s(t*P),0,-0.04-0.045*b); p['Hips']=[(Z,D(7*s(t*P))),(X,D(10))]
    p['UpperArm.L']=[(X,D(32*s(t*P)))]; p['LowerArm.L']=[(X,D(-50))]
    p['Spine']=[(Z,D(-9*s(t*P))),(X,D(8))]; p['Chest']=[(Z,D(-4*s(t*P))),(X,D(3))]; p['Head']=[(X,D(-14))]
    return p
def aim(t):
    p=stance_aim(); p['Chest']=p['Chest']+[(X,D(0.6*s(t*P)))]; p['Hips@']=(0,0,-0.03+0.004*s(t*P)); return p
def attack(t):
    k=0 if t<0.3 else (12*math.exp(-(t-0.3)*14) if t<1 else 0)
    return stance_aim(kick=k)
def hit(t):
    k=s(min(1,t/0.35)*math.pi)*(1 if t<0.35 else 0); k=s(t*math.pi)
    return {'Spine':[(X,D(-10*k))],'Chest':[(X,D(-8*k)),(Z,D(6*k))],'Head':[(X,D(-14*k))],'Hips@':(0,0.02*k,-0.02*k)}
def ease(x): x=max(0,min(1,x)); return x*x*(3-2*x)
def death(t):
    a=ease(t/0.45); b=ease((t-0.3)/0.55)
    p={'UpperLeg.L':[(X,D(-60*a+40*b))],'UpperLeg.R':[(X,D(-45*a+30*b))],'LowerLeg.L':[(X,D(100*a-70*b))],'LowerLeg.R':[(X,D(90*a-60*b))],
       'Hips':[(X,D(-88*b)),(Z,D(10*b))],'Spine':[(X,D(-10*a-5*b))],'Chest':[(X,D(-8*b))],'Head':[(X,D(-20*a+10*b)),(Z,D(25*b))],
       'UpperArm.L':[(X,D(-60*b))]}
    p['Hips@']=(0,0.28*b,-0.38*a-(0.46)*b+0.0*a*b)
    p['Hips@']=(0, 0.30*b, -(0.35*a)*(1-b) - 0.84*b + 0.0)
    return p
def death2(t):
    a=ease(t/0.35); b=ease((t-0.2)/0.6)
    p={'Hips':[(Z,D(70*a)),(X,D(85*b))],'Spine':[(X,D(12*a)),(Z,D(15*a))],'Chest':[(Y,D(-20*a))],'Head':[(X,D(25*a)),(Z,D(-20*b))],
       'UpperLeg.L':[(X,D(-30*a+20*b))],'LowerLeg.L':[(X,D(40*a))],'UpperLeg.R':[(X,D(20*a))],'LowerLeg.R':[(X,D(60*a-20*b))],
       'UpperArm.L':[(X,D(-70*b)),(Y,D(30*b))]}
    p['Hips@']=(0.10*b,-0.32*b,-(0.25*a)*(1-b)-0.82*b)
    return p
make('idle',3.0,idle,step=3); make('walk',1.0,walk); make('run',0.7,run); make('aim',1.6,aim,step=4)
make('attack',0.5,attack); make('hit',0.3,hit); make('death',1.3,death,False); make('death2',1.1,death2,False)
bpy.ops.wm.save_as_mainfile(filepath='/tmp/claude-0/s/570087963266/scratchpad/lancer/anim.blend')

# IK bake for left hand onto the tube in aim/attack
bpy.context.view_layer.objects.active=ao; bpy.ops.object.mode_set(mode='POSE')
c=ao.pose.bones['LowerArm.L'].constraints.new('IK'); c.target=bpy.data.objects['lh_t']; c.chain_count=2
for nm in ('aim','attack'):
    act=bpy.data.actions[nm]
    for tr in ao.animation_data.nla_tracks: tr.mute=True
    ao.animation_data.action=act
    for b in ao.data.bones: b.select=b.name in ('UpperArm.L','LowerArm.L')
    fr=[int(k.co[0]) for fc in act.fcurves for k in fc.keyframe_points]
    bpy.ops.nla.bake(frame_start=min(fr),frame_end=max(fr),only_selected=True,visual_keying=True,clear_constraints=False,use_current_action=True,bake_types={'POSE'})
    ao.animation_data.action=None
c.mute=True; ao.pose.bones['LowerArm.L'].constraints.remove(c)
for tr in ao.animation_data.nla_tracks: tr.mute=False
bpy.ops.object.mode_set(mode='OBJECT')
bpy.ops.wm.save_as_mainfile(filepath='/tmp/claude-0/s/570087963266/scratchpad/lancer/anim.blend')
print('ACTS',[a.name for a in bpy.data.actions])
