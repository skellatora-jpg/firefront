import bpy, math
from mathutils import Vector, Matrix, Quaternion
bpy.ops.wm.open_mainfile(filepath='rigged.blend')
ao=bpy.data.objects['rig']; sc=bpy.context.scene; sc.render.fps=30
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
def bdir(n): b=ao.data.bones[n]; return (b.tail_local-b.head_local).normalized()
def rotto(src,dst):
    q=Vector(src).rotation_difference(Vector(dst)); ax,an=q.to_axis_angle(); return (tuple(ax),an)
FWD=Vector((-0.12,-1,0.04)).normalized()
_ua=rotto(bdir('UpperArm.R'),FWD)
_R=Quaternion(Vector(_ua[0]),_ua[1]).to_matrix()
_la=rotto(bdir('LowerArm.R'),_R.inverted()@FWD)
def pistol(p,amt=1.0,kick=0):
    p['UpperArm.R']=[(_ua[0],_ua[1]*amt),(X,D(-kick))]; p['LowerArm.R']=[(_la[0],_la[1]*amt)]; return p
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
    p={'Hips':[(Z,D(-18))],'Spine':[(Z,D(-8))],'Chest':[(Z,D(-6)),(X,D(-kick*0.2))],'Neck':[(Z,D(14))],'Head':[(Z,D(16)),(X,D(-3))],
       'UpperLeg.R':[(Z,D(18)),(X,D(-6))],'UpperLeg.L':[(Z,D(18)),(X,D(6))],'LowerLeg.L':[(X,D(6))],
       'UpperArm.L':[(X,D(6))]}
    return pistol(p,1.0,kick)
def idle(t):
    b=s(t*P); p={'Chest':[(X,D(1.5*b))],'Spine':[(X,D(-0.8*b))],'Head':[(Z,D(12*s(t*P*0.5+0.4))),(X,D(-2*b))],'Hips@':(0,0,0.006*b)}
    p.update({'UpperLeg.L':[(X,D(2))],'UpperLeg.R':[(X,D(-2))]}); return p
def walk(t):
    p=legs(t,24,38); b=c(t*2*P)
    p['Hips@']=(0.012*s(t*P),0,-0.01-0.022*b); p['Hips']=[(Z,D(5*s(t*P))),(Y,D(3*s(t*P)))]
    p['UpperArm.L']=[(X,D(16*s(t*P)))]; p['LowerArm.L']=[(X,D(-10))]
    p['Spine']=[(Z,D(-4*s(t*P))),(X,D(2))]; p['Chest']=[(Z,D(-3*s(t*P)))]; p['Head']=[(Z,D(6*s(t*P)))]
    return p
def run(t):
    p=legs(t,42,70); b=c(t*2*P)
    p['Hips@']=(0.015*s(t*P),0,-0.04-0.045*b); p['Hips']=[(Z,D(7*s(t*P))),(X,D(10))]
    p['UpperArm.L']=[(X,D(30*s(t*P)))]; p['LowerArm.L']=[(X,D(-30))]; p['UpperArm.R']=[(X,D(-8*s(t*P)))]
    p['Spine']=[(Z,D(-9*s(t*P))),(X,D(8))]; p['Chest']=[(Z,D(-4*s(t*P))),(X,D(3))]; p['Head']=[(X,D(-14))]
    return p
def aim(t):
    p=stance_aim(); p['Chest']=p['Chest']+[(X,D(0.6*s(t*P)))]; p['Hips@']=(0,0,-0.03+0.004*s(t*P)); return p
def attack(t):
    k=0 if t<0.3 else 22*math.exp(-(t-0.3)*12)
    return stance_aim(kick=k)
def hit(t):
    k=s(min(1,t/0.35)*math.pi)*(1 if t<0.35 else 0); k=s(t*math.pi)
    return {'Spine':[(X,D(-10*k))],'Chest':[(X,D(-8*k)),(Z,D(6*k))],'Head':[(X,D(-14*k))],'Hips@':(0,0.02*k,-0.02*k)}
def ease(x): x=max(0,min(1,x)); return x*x*(3-2*x)
def death(t):
    a=ease(t/0.45); b=ease((t-0.3)/0.55)
    p={'UpperLeg.L':[(X,D(-60*a+40*b))],'UpperLeg.R':[(X,D(-45*a+30*b))],'LowerLeg.L':[(X,D(100*a-70*b))],'LowerLeg.R':[(X,D(90*a-60*b))],
       'Hips':[(X,D(-88*b)),(Z,D(10*b))],'Spine':[(X,D(-10*a-5*b))],'Chest':[(X,D(-8*b))],'Head':[(X,D(-20*a+10*b)),(Z,D(25*b))],
       'UpperArm.R':[(X,D(40*b))],'UpperArm.L':[(X,D(-30*b))]}
    p['Hips@']=(0,0.28*b,-0.38*a-(0.46)*b+0.0*a*b)
    p['Hips@']=(0, 0.30*b, -(0.35*a)*(1-b) - 0.84*b + 0.0)
    return p
def death2(t):
    a=ease(t/0.35); b=ease((t-0.2)/0.6)
    p={'Hips':[(Z,D(70*a)),(X,D(85*b))],'Spine':[(X,D(12*a)),(Z,D(15*a))],'Chest':[(Y,D(-20*a))],'Head':[(X,D(25*a)),(Z,D(-20*b))],
       'UpperLeg.L':[(X,D(-30*a+20*b))],'LowerLeg.L':[(X,D(40*a))],'UpperLeg.R':[(X,D(20*a))],'LowerLeg.R':[(X,D(60*a-20*b))],
       'UpperArm.R':[(X,D(-60*b))],'UpperArm.L':[(X,D(-50*b))]}
    p['Hips@']=(0.10*b,-0.32*b,-(0.25*a)*(1-b)-0.82*b)
    return p
make('idle',3.0,idle,step=3); make('walk',1.0,walk); make('run',0.7,run); make('aim',1.6,aim,step=4)
make('attack',0.5,attack); make('hit',0.3,hit); make('death',1.3,death,False); make('death2',1.1,death2,False)
bpy.ops.wm.save_as_mainfile(filepath='/tmp/claude-0/s/570087963266/scratchpad/comm/anim.blend')
print('ACTS',[a.name for a in bpy.data.actions])
