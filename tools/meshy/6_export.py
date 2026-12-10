import bpy
bpy.ops.wm.open_mainfile(filepath='anim.blend')
ao=bpy.data.objects['rig']
for tr in ao.animation_data.nla_tracks: tr.mute=False
for b in ao.pose.bones: b.rotation_quaternion=(1,0,0,0); b.location=(0,0,0)
kw=dict(filepath='/home/user/ironveil/assets/models/human_guard.glb', export_format='GLB', export_animations=True, export_nla_strips=True,
        export_image_format='JPEG', export_apply=False, export_yup=True, export_skins=True, export_def_bones=False, export_force_sampling=True, export_frame_range=False)
try: bpy.ops.export_scene.gltf(export_jpeg_quality=82, **kw)
except TypeError: bpy.ops.export_scene.gltf(**kw)
