# FireFront v2 asset spec (3D rebuild)

The game is being rebuilt on three.js (real-time 3D). Sprites are retired. All models are glTF binary (`.glb`) exported from Blender 4.0 (`/usr/bin/blender`, headless, `bpy.ops.export_scene.gltf`).

## Common rules
- glTF coordinates: Y up, 1 unit = 1 metre. Model **faces +Z**. Origin on the ground at the centre of the footprint.
  (In Blender: build facing -Y with Z up, the exporter's default +Y-up conversion then gives +Z forward. Verify.)
- Real scale baked in (human 1.8 m; apply the unit's art `scale`/`build`). Apply all transforms before export.
- Materials: Principled BSDF with base colour, metallic, roughness, emission only (these export to glTF PBR). No image textures
  (keeps files small; the engine adds detail maps). Emissive strength exports via KHR_materials_emissive_strength: fine.
  Do NOT use transmission/alpha except where essential (slimes, ghosts, canopy glass: use alpha blend, `blend_method='BLEND'`).
- No Draco / meshopt compression (no decoder available at runtime). Keep geometry lean instead:
  infantry <= 5,000 triangles, heroes/large infantry <= 8,000, vehicles/walkers/monsters <= 14,000, props <= 3,000, HQ <= 20,000.
  Use Decimate (collapse) after applying modifiers where needed. Smooth shading + auto-smooth / custom normals OK.
- Target file size: infantry <= 350 KB, big units <= 900 KB, props <= 150 KB. Whole `assets/models` folder <= 30 MB.
- Quality bar: the user rejected "low poly / cylindrical / made-in-paint" looks. Shapes must read as sculpted and deliberate:
  bevelled armour plates, organic limbs (skin modifier + subsurf then decimate), layered kit (pouches, straps, pauldrons, helmets with rims),
  distinct silhouettes per unit. No bare cones/cylinders as bodies or robes.

## Units: `assets/models/<faction>_<id>.glb` (53 units, keys as in `tools/units.json`)
- One skinned mesh per unit where it has limbs (humanoids, quadrupeds, walkers); rigid node hierarchies are fine for vehicles/aircraft.
- Humanoid armature bone names (exact; ragdoll and first-person code rely on them):
  `Hips, Spine, Chest, Neck, Head, Shoulder.L, UpperArm.L, LowerArm.L, Hand.L, Shoulder.R, UpperArm.R, LowerArm.R, Hand.R,
   UpperLeg.L, LowerLeg.L, Foot.L, UpperLeg.R, LowerLeg.R, Foot.R` plus optional `Tail1..3, Wing.L, Wing.R, Cape` etc.
  (glTF export replaces `.` so expect `ShoulderL`-style names in three.js after sanitising; list actual names in the manifest.)
- Weapon: separate mesh object(s) named `weapon*`, parented to the `Hand.R` bone (or the relevant bone), so the engine can clone it for the first-person view.
- Empty named `muzzle` at the weapon tip (child of the weapon bone) and empty `eye` at eye position (child of Head).
- Animations: separate glTF animations (NLA tracks / actions) with these exact names, all **in place** (no root motion), 30 fps:
  - `idle`   loop, 2-4 s, breathing / weight shift / look around
  - `walk`   loop, ~1 s cycle, proper gait: heel strike, pelvis bob and sway, counter-rotating shoulders, weapon carried at low ready
  - `run`    loop, ~0.7 s cycle, leaning forward, bigger arm drive
  - `attack` one-shot 0.5-0.9 s: raise to aim (stock in shoulder, head to sights) -> fire with recoil at ~35% -> settle.
             Melee units: wind-up -> strike -> recover. Grenadiers: wind-up -> overhand throw. Casters: gather -> thrust.
  - `aim`    loop, 1-2 s, holding the aimed pose (used while engaging between shots)
  - `hit`    one-shot 0.3 s flinch
  - `death`  one-shot ~1.3 s: knees buckle, crumple, fall backward, settle lying (last frame held)
  - `death2` one-shot ~1.1 s: spun and thrown forward/sideways variant
  Non-humanoids provide the same names where meaningful (`idle`, `walk` = move loop, `attack`, `death`).
  Vehicles: `idle` (engine vibration), `walk` (tracks/bounce or hover bob), `attack` (barrel recoil), `death` (optional; engine blows them up).
  Named child nodes the engine animates itself if present: `turret` (yaw to target), `rotor*` (spin), `wheel*` (spin).
- Flyers: mesh modelled at hover height above the origin.

## Environment models (static)
- Props: `assets/models/prop_<kind>.glb` for every prop kind used in `js/maps.js` and `Art.prop` dims table:
  crate, barrel, xbarrel, toxbarrel, wreck, deadtree, pine, oak, rock, statue, lamp, pillar, crystal, bones, tomb, obelisk, pipe,
  banner, vent, icespike, mushroom, arch, cart, fern, skullpile, sandbag, hedgehog, ruin, brazier, palm. 2 variants where cheap (`prop_<kind>_b.glb`).
- Structures: `assets/models/hq_<faction>.glb` (8, footprint ~8 x 8 m, 6-10 m tall, strongly faction-themed),
  `assets/models/turret_<faction>.glb` (8, footprint ~2.5 m, with a child node `turret` that yaws, and `muzzle` empty).
- Debris: `assets/models/debris.glb` with 6 chunk meshes (`chunk0..5`), `supply.glb` (drop crate with parachute stub), `flag.glb` (pole + cloth with 2-3 bones or morph for waving).

## Manifest: `assets/models/manifest.json`
```json
{ "units": { "human_guard": { "file": "human_guard.glb", "kind": "hum", "height": 1.8, "radius": 0.35, "tris": 4200,
      "clips": { "idle": 3.0, "walk": 1.0, "run": 0.7, "attack": 0.7, "aim": 1.5, "hit": 0.3, "death": 1.3, "death2": 1.1 },
      "muzzle": [0.1, 1.4, 0.6], "eye": [0, 1.62, 0.08], "bones": { "Head": "Head", "HandR": "HandR", "...": "..." },
      "fireAt": 0.35, "nodes": ["turret"] } },
  "props": { "crate": { "files": ["prop_crate.glb"], "height": 0.8, "radius": 0.5 } },
  "structs": { "hq_human": { "file": "hq_human.glb", "height": 8 }, "turret_human": { "file": "turret_human.glb" } } }
```
`fireAt` = fraction of the `attack` clip at which the shot/strike happens.

## Verification (required before reporting done)
- Re-import each GLB in a fresh Blender scene (or load with three.js GLTFLoader in node) and confirm: loads, triangle count within budget,
  all required clips present, bone names as specified.
- Render a contact sheet (Eevee or Cycles, a few poses from the clips) per faction and LOOK at it; fix deformation glitches
  (bad weights, limbs detaching, weapon not in hands, feet sliding through ground).
