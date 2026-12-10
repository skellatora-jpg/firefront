"""Recompress embedded textures of a GLB: python3 tools/glb_shrink.py in.glb [out.glb] [maxsize=1024] [quality=80]"""
import sys, json, struct, io
from PIL import Image
src=sys.argv[1]; dst=sys.argv[2] if len(sys.argv)>2 else src; MAX=int(sys.argv[3]) if len(sys.argv)>3 else 1024; Q=int(sys.argv[4]) if len(sys.argv)>4 else 80
b=open(src,'rb').read(); jl=struct.unpack('<I',b[12:16])[0]; j=json.loads(b[20:20+jl]); off=20+jl; bl=struct.unpack('<I',b[off:off+4])[0]; binc=b[off+8:off+8+bl]
normal_imgs=set()
for m in j.get('materials',[]):
    if 'normalTexture' in m: normal_imgs.add(j['textures'][m['normalTexture']['index']]['source'])
views=[]
for i,bv in enumerate(j['bufferViews']):
    views.append(binc[bv.get('byteOffset',0):bv.get('byteOffset',0)+bv['byteLength']])
for ii,im in enumerate(j.get('images',[])):
    k=im['bufferView']; img=Image.open(io.BytesIO(views[k])).convert('RGB'); mx=MAX//2 if ii in normal_imgs else MAX
    if max(img.size)>mx: img=img.resize((mx,mx*img.size[1]//img.size[0]),Image.LANCZOS)
    o=io.BytesIO(); img.save(o,'JPEG',quality=Q if ii not in normal_imgs else 88); views[k]=o.getvalue(); im['mimeType']='image/jpeg'
out=bytearray()
for i,bv in enumerate(j['bufferViews']):
    while len(out)%4: out.append(0)
    bv['byteOffset']=len(out); bv['byteLength']=len(views[i]); out+=views[i]
while len(out)%4: out.append(0)
j['buffers'][0]['byteLength']=len(out)
js=json.dumps(j,separators=(',',':')).encode()
while len(js)%4: js+=b' '
glb=struct.pack('<III',0x46546C67,2,12+8+len(js)+8+len(out))+struct.pack('<II',len(js),0x4E4F534A)+js+struct.pack('<II',len(out),0x004E4942)+out
open(dst,'wb').write(glb); print(dst,len(glb))
