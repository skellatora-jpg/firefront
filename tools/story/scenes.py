import sys
sys.path.insert(0, '/tmp/claude-0/s/570087963266/scratchpad/story/bin')
from compose import *
OUT = '/home/user/ironveil/assets/story/'
VEIL = OUT + 'i01_veil.webp'
SHRINE_SRC = DL + 'm4_shrine.png'

# ---- palettes ----
P = {
 'fire': dict(sky=[(0, '#12060a'), (0.45, '#4a1208'), (0.68, '#c2481a'), (0.8, '#3a0e08'), (1, '#0c0404')],
   clouds=dict(seed=11, scale=2.5, thr=0.52, color='#2a0c0a', hi='#ff8a3a', a=0.7, ylim=0.66),
   glows=[dict(at=(0.5, 0.7, 0.6, 0.12), color='#ff6a20', a=0.35)],
   layers=[dict(seed=5, ridge=(0.74, 0.08, 9), spires=(9, 0.38, 0.66, 14, 60), color='#2a0c08', fog='#ff7a30', fogy=(0.55, 0.7, 0.8), foga=0.25),
           dict(seed=8, ridge=(0.92, 0.12, 5), color='#0c0404')],
   particles=dict(color='#ffb050', n=420, size=(0.8, 2.4), a=0.9, seed=4)),
 'rain': dict(sky=[(0, '#20262c'), (0.55, '#4a545c'), (0.75, '#6a7076'), (1, '#1a1e22')],
   clouds=dict(seed=21, scale=2.2, thr=0.45, color='#2a3036', hi='#8a949c', a=0.6, ylim=0.62),
   layers=[dict(seed=31, ridge=(0.78, 0.05, 8), spires=(8, 0.46, 0.7, 10, 40), color='#30363c', fog='#9aa4ac', fogy=(0.6, 0.74, 0.86), foga=0.3),
           dict(seed=33, ridge=(0.93, 0.08, 4), color='#14181c')],
   particles=dict(color='#c8d4dc', n=900, streak=(-6, 26), a=0.35, seed=9)),
 'space': dict(sky=[(0, '#020308'), (0.6, '#0a0c1a'), (1, '#1a1206')], stars=True,
   glows=[dict(at=(0.82, 0.18, 0.35, 0.35), color='#ffd890', a=0.55), dict(at=(0.5, 1.25, 1.2, 0.5), color='#c87a2a', a=0.6)],
   layers=[], particles=None),
 'sun': dict(sky=[(0, '#3a1a06'), (0.4, '#c8781e'), (0.62, '#ffd070'), (0.78, '#7a4a14'), (1, '#1e1206')],
   clouds=dict(seed=41, scale=2.0, thr=0.55, color='#8a4a12', hi='#ffe0a0', a=0.5, ylim=0.6),
   glows=[dict(at=(0.5, 0.45, 0.25, 0.3), color='#fff0b0', a=0.8)],
   layers=[dict(seed=42, ridge=(0.8, 0.1, 6), color='#3a2208', fog='#ffd080', fogy=(0.6, 0.76, 0.86), foga=0.3), dict(seed=43, ridge=(0.95, 0.06, 3), color='#160c04')]),
 'canyon': dict(sky=[(0, '#2a0e14'), (0.45, '#a03a1a'), (0.65, '#ff9a4a'), (1, '#3a140a')],
   clouds=dict(seed=51, scale=2.0, thr=0.6, color='#5a1a14', hi='#ffb070', a=0.5, ylim=0.5),
   layers=[dict(seed=52, ridge=(0.7, 0.3, 5), color='#5a2014', fog='#ff9050', fogy=(0.5, 0.66, 0.8), foga=0.25), dict(seed=53, ridge=(0.95, 0.15, 4), color='#1e0a06')],
   particles=dict(color='#ffd0a0', n=160, size=(0.6, 1.6), a=0.5, seed=5)),
 'night': dict(sky=[(0, '#02060e'), (0.5, '#0e2236'), (0.75, '#2a4a62'), (1, '#060c14')],
   clouds=dict(seed=61, scale=2.5, thr=0.55, color='#0a1828', hi='#6aa8d0', a=0.55, ylim=0.6),
   glows=[dict(at=(0.72, 0.2, 0.08, 0.14), color='#d8f0ff', a=0.9), dict(at=(0.72, 0.2, 0.3, 0.4), color='#3a7aa8', a=0.4)],
   layers=[dict(seed=62, ridge=(0.78, 0.06, 7), spires=(12, 0.5, 0.72, 12, 50), color='#0c1a28', fog='#70d8ff', fogy=(0.6, 0.76, 0.9), foga=0.25),
           dict(seed=63, ridge=(0.93, 0.07, 4), color='#04080e')],
   particles=dict(color='#a0e8ff', n=200, size=(0.8, 2.2), a=0.6, seed=6, blur=1.2)),
 'ice': dict(sky=[(0, '#1a2230'), (0.5, '#6a7c90'), (0.72, '#b8c8d6'), (1, '#4a5a6a')],
   clouds=dict(seed=71, scale=2.5, thr=0.48, color='#3a4656', hi='#e0eaf2', a=0.55, ylim=0.62),
   glows=[dict(at=(0.5, 0.3, 0.08, 0.6), color='#b050ff', a=0.35)],
   layers=[dict(seed=72, ridge=(0.72, 0.08, 6), color='#5a6a7a', fog='#e8f0f8', fogy=(0.55, 0.72, 0.86), foga=0.45), dict(seed=73, ridge=(0.96, 0.04, 3), color='#c8d4de')],
   particles=dict(color='#ffffff', n=1100, size=(0.6, 2.0), a=0.7, seed=7)),
 'violet': dict(sky=[(0, '#06020e'), (0.5, '#1e0a36'), (0.8, '#3a1660'), (1, '#08040e')],
   glows=[dict(at=(0.65, 0.45, 0.3, 0.5), color='#b040ff', a=0.45), dict(at=(0.2, 0.3, 0.15, 0.25), color='#40d0ff', a=0.2)],
   layers=[dict(seed=82, ridge=(0.85, 0.02, 3), color='#120624')],
   particles=dict(color='#d0a0ff', n=150, size=(0.6, 1.8), a=0.5, seed=8, blur=1.5)),
 'green': dict(sky=[(0, '#040a04'), (0.5, '#16300c'), (0.72, '#4a8a1a'), (1, '#081206')],
   clouds=dict(seed=91, scale=2.5, thr=0.55, color='#0e1e08', hi='#b0ff40', a=0.5, ylim=0.6),
   layers=[dict(seed=92, ridge=(0.78, 0.05, 8), spires=(16, 0.3, 0.55, 18, 50), color='#0e1a0a', fog='#a0ff40', fogy=(0.55, 0.72, 0.86), foga=0.22), dict(seed=93, ridge=(0.94, 0.06, 4), color='#040804')],
   particles=dict(color='#d0ff60', n=220, size=(0.8, 2.0), a=0.6, seed=10, blur=1.0)),
 'workshop': dict(sky=[(0, '#0a0604'), (0.6, '#2a1a0c'), (1, '#0a0604')],
   glows=[dict(at=(0.2, 0.4, 0.12, 0.2), color='#ffb050', a=0.35), dict(at=(0.85, 0.3, 0.1, 0.18), color='#ffa040', a=0.3), dict(at=(0.6, 0.6, 0.4, 0.4), color='#40ff90', a=0.08)],
   layers=[], particles=dict(color='#ffc070', n=80, size=(0.8, 2.0), a=0.5, seed=11, blur=1.5)),
 'dawn': dict(sky=[(0, '#2a3a5a'), (0.35, '#c87a7a'), (0.6, '#ffd08a'), (0.75, '#a0603a'), (1, '#2a1a12')],
   clouds=dict(seed=101, scale=2.2, thr=0.52, color='#6a4a6a', hi='#ffe0b0', a=0.55, ylim=0.6),
   glows=[dict(at=(0.3, 0.62, 0.3, 0.12), color='#fff0c0', a=0.8)],
   layers=[dict(seed=102, ridge=(0.78, 0.04, 8), color='#4a3a3a', fog='#ffd8a0', fogy=(0.58, 0.74, 0.86), foga=0.35), dict(seed=103, ridge=(0.94, 0.05, 4), color='#1a120e')],
   particles=dict(color='#fff0d0', n=120, size=(0.6, 1.6), a=0.5, seed=12, blur=1.0)),
 'rift': dict(sky=[(0, '#0a0410'), (0.45, '#2a0a2a'), (0.75, '#5a1222'), (1, '#0a0406')],
   clouds=dict(seed=111, scale=2.5, thr=0.5, color='#1a0618', hi='#ff4a6a', a=0.6, ylim=0.7),
   glows=[dict(at=(0.55, 0.35, 0.45, 0.06), color='#ff2a5a', a=0.9, rot=-0.5), dict(at=(0.55, 0.35, 0.6, 0.3), color='#8a1aa0', a=0.5, rot=-0.5)],
   layers=[dict(seed=112, ridge=(0.82, 0.06, 7), spires=(10, 0.6, 0.72, 10, 30), color='#14060c', fog='#ff4a6a', fogy=(0.62, 0.78, 0.9), foga=0.2), dict(seed=113, ridge=(0.95, 0.05, 4), color='#060204')],
   particles=dict(color='#ff9a8a', n=300, size=(0.8, 2.2), a=0.7, seed=13)),
}

def proc(name, **kw):
    p = dict(P[name]); p.update(kw); return background(p)

def L(c, src, **kw):
    lo, hi = kw.pop('lo', 4), kw.pop('hi', 40); box = kw.pop('box', None); fe = kw.pop('feather', 0)
    rgb, al = load_layer(src, lo, hi, box, fe); return place(c, rgb, al, **kw)

S = {}
def scene(f): S[f.__name__] = f; return f

@scene
def i02_dominion(): c = proc('space', glows=[dict(at=(0.62, 0.3, 0.5, 0.4), color='#ffc870', a=0.55), dict(at=(0.5, 1.25, 1.2, 0.5), color='#c87a2a', a=0.6)]); return L(c, 'i02_dominion', scale=1.25, cx=0.45, cy=0.42, dim=1.25)
@scene
def i03_horde(): c = from_image(VEIL, crop=(0.25, 0, 1, 0.75), dim=0.75); return L(c, 'i03_horde', scale=1.1, cx=0.48, cy=0.5)
@scene
def i04_kharon(): c = proc('night', glows=[dict(at=(0.5, 0.75, 0.6, 0.1), color='#ff3040', a=0.35)]); c = L(c, 'e3_dawn', scale=1.15, cx=0.5, cy=0.56, grade='#6a9ac8', gk=0.6, dim=0.7); return L(c, 'i04_kharon', scale=1.0, cx=0.5, cy=0.5, grade='#70d8ff', gk=0.4, dim=0.9)
@scene
def i05_landing(): c = proc('fire'); return L(c, 'i05_landing', scale=1.1, cx=0.5, cy=0.52)
@scene
def i06_varn(): c = from_image(VEIL, crop=(0.3, 0, 0.9, 0.6), blur=3, dim=0.8); return L(c, 'i06_varn', scale=1.15, cx=0.5, cy=0.52)
@scene
def i07_trench(): c = proc('fire', glows=[dict(at=(0.6, 0.25, 0.4, 0.05), color='#ff2a5a', a=0.7, rot=-0.4)]); return L(c, 'i07_trench', scale=1.1, cx=0.5, cy=0.5)
@scene
def i08_banner(): c = from_image(VEIL, crop=(0, 0, 1, 1)); return L(c, 'i08_banner', scale=1.5, cx=0.38, cy=0.6)
@scene
def c_voss(): c = proc('fire'); return L(c, 'c_voss', scale=1.2, cx=0.42, cy=0.55)
@scene
def c_ferrik(): c = proc('workshop'); return L(c, 'c_ferrik', scale=1.2, cx=0.52, cy=0.55)
@scene
def c_hale(): c = proc('rain'); return L(c, 'c_hale', scale=1.15, cx=0.45, cy=0.5)
@scene
def m1_gutrot(): c = proc('fire'); return L(c, 'm1_gutrot', scale=1.1, cx=0.55, cy=0.52, box=(468, 0, 935, 768), feather=12, lo=90, hi=190)
@scene
def m1_charge(): c = proc('fire', glows=[dict(at=(0.5, 0.7, 0.6, 0.12), color='#ff6a20', a=0.35)]); return L(c, 'm1_charge', scale=1.1, cx=0.45, cy=0.52)
@scene
def m2_vesh(): c = proc('fire', layers=[dict(seed=8, ridge=(0.97, 0.03, 5), color='#0c0404')], glows=[dict(at=(0.45, 0.55, 0.5, 0.25), color='#ff6a20', a=0.55)]); c = L(c, 'm2_vesh2', scale=1.15, cx=0.5, cy=0.5, dim=1.5, lo=10, hi=60); return L(c, 'm2_vesh', scale=1.0, cx=0.62, cy=0.62, lo=60, hi=180, dim=1.2)
@scene
def m2_tzalok(): c = proc('sun'); return L(c, 'm2_tzalok', scale=1.1, cx=0.5, cy=0.5)
@scene
def m3_quay(): c = proc('rain'); return L(c, 'm3_quay', scale=1.1, cx=0.5, cy=0.5)
@scene
def m4_ylvaine(): c = from_image(SHRINE_SRC, crop=(0.2, 0.15, 0.8, 0.8), blur=4, dim=0.7); return L(c, 'm4_ylvaine', scale=1.15, cx=0.55, cy=0.52)
@scene
def m5_foundry(): c = proc('green'); return L(c, 'm5_foundry', scale=1.12, cx=0.5, cy=0.5)
@scene
def m6_canyon(): c = proc('canyon'); return L(c, 'm6_canyon', scale=1.1, cx=0.5, cy=0.5)
@scene
def m6_hale(): c = from_image(DL + 'm6_canyon.png', crop=(0.15, 0.1, 0.85, 0.8), blur=4, dim=0.65); return L(c, 'm6_hale', scale=1.1, cx=0.5, cy=0.48)
@scene
def m7_relay(): c = proc('ice'); return L(c, 'm7_relay', scale=1.25, cx=0.5, cy=0.5)
@scene
def m7_xhul(): c = proc('violet'); return L(c, 'm7_xhul', scale=1.5, cx=0.38, cy=0.55)
@scene
def m8_regent(): c = proc('night'); return L(c, 'm8_regent', scale=1.15, cx=0.55, cy=0.52)
@scene
def m9_citadel(): c = proc('fire'); return L(c, 'm9_citadel', scale=1.08, cx=0.5, cy=0.5)
@scene
def m9_sythra(): c = proc('fire'); return L(c, 'm9_sythra', scale=1.25, cx=0.55, cy=0.55)
@scene
def m10_night(): c = proc('fire', sky=[(0, '#06020a'), (0.5, '#2a0806'), (0.7, '#8a2a10'), (1, '#060202')]); return L(c, 'm10_night', scale=1.08, cx=0.5, cy=0.5)
@scene
def m11_vesh(): c = proc('rain', glows=[dict(at=(0.3, 0.4, 0.2, 0.3), color='#9a40ff', a=0.25)], particles=dict(color='#888888', n=300, size=(0.6, 1.8), a=0.4, seed=14)); return L(c, 'm11_vesh', scale=1.1, cx=0.5, cy=0.5)
@scene
def m12_march(): c = proc('rift'); return L(c, 'm12_march', scale=1.1, cx=0.5, cy=0.5)
@scene
def m12_tyrant(): c = proc('rift'); return L(c, 'm12_tyrant', scale=1.12, cx=0.5, cy=0.52)
@scene
def e1_fall(): c = proc('rift', glows=[dict(at=(0.65, 0.4, 0.4, 0.4), color='#ffd070', a=0.6)]); return L(c, 'e1_fall', scale=1.1, cx=0.5, cy=0.5)
@scene
def e2_close(): c = from_image(VEIL, crop=(0.2, 0, 1, 0.7), dim=0.9, tint='#ffd080', tk=0.35); return L(c, 'e2_close', scale=1.3, cx=0.4, cy=0.55)
@scene
def e3_dawn(): c = proc('dawn'); return L(c, 'e3_dawn', scale=1.1, cx=0.5, cy=0.55)
@scene
def e4_varn(): c = proc('dawn'); return L(c, 'e4_varn', scale=1.2, cx=0.42, cy=0.52)

if __name__ == '__main__':
    want = sys.argv[1:] or list(S)
    for k in want:
        img = vignette(S[k]()); save(img, OUT + k + '.webp'); print('ok', k)
