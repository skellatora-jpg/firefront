# FireFront: War for Kharon's Reach

A 3D tug-of-war auto battler in the browser. Eight factions (Solar Dominion humans, Sylvaris elves, Gelid slimes, Infernal demons, Scaled reptiles, Rustgut goblins, Veiled spirits, Zh'kari aliens) fight over trench lines with AI-driven squads that flank, hold, push and retreat on their own.

## Play
Open `index.html` from any static web host (GitHub Pages works: Settings → Pages → Deploy from branch → `main` / root).
Running locally needs a web server, because browsers block model loading from `file://`:

```
python3 -m http.server 8000
# then open http://localhost:8000
```

## Controls
| Key | Action |
|---|---|
| 1–9 | Deploy squad card |
| Q / E | Commander powers |
| F or double-click a soldier | Possess them (first person); F/Esc to leave |
| WASD, mouse wheel, Z/X, right-drag | Camera |
| R | Order selected squad to retreat |
| Space / Tab | Pause / change speed |
| C | Cinematic director (AI vs AI) |

## Building the renderer
The three.js renderer lives in `src/r3d/` and is bundled into `js/r3d.js`:

```
npm install
npx esbuild src/r3d/main.js --bundle --format=iife --minify --outfile=js/r3d.js
```

Models are generated with Blender (`tools/gen3d.py`, `tools/gen_env.py`); `node tools/mkmanifest.js` rebuilds `assets/models/manifest.js`.

## Credits
Terrain textures: [Poly Haven](https://polyhaven.com) (CC0). Rendering: [three.js](https://threejs.org) (MIT).
