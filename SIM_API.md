# IRONVEIL sim API (for renderer / UI / FPS)  — FINAL for v2 (sections at the end supersede anything earlier that disagrees)

Sim is 2D, pixels. 16 px = 1 m. sim (x, y) -> three (x/16, height, y/16). CELL = 24 px. Maps are 3600 x 1536 px (150 x 64 cells) unless `map.w/h` say otherwise.
Angles are radians in sim space: `Math.atan2(dy, dx)` (0 = +x/east, PI/2 = +y/south).
Load order: util, audio, factions, (art/sprites optional), world, maps, physics, units, ai, script, game, campaign.
The sim never needs canvas/Art/Sprites any more. `new Game(opt, canvas, ui)`: canvas may be null. Pass `opt.legacy2d = true` only if you want the old 2D ground painting.
`ui` must provide: `toast(text, kind)`, `react(side, key)`, `dirty` (bool the sim sets), `endScreen(game)`, optional `dialogue(d)`.
Globals the sim calls if defined: `Audio.play(name, x, y, vol)`, `Audio.setListener`, `FPS.active`, `FPS.exit(reason)`, `FPS.controlUnit(u, dt)`.

## Game `g`
- `g.time`, `g.over`, `g.winner` (0/1), `g.overReason`, `g.speed`, `g.paused`, `g.update(realDt)` (call once per frame).
- `g.sides[i]` (0 = left/player, 1 = right, 2 = neutral): `faction, ai, diff, req` (requisition), `cp` (0..100 command points), `income` (req/s, after upkeep), `upkeep` (0..0.4 fraction lost), `pop, popCap`, `tickets, maxTickets`, `done{researchId:true}`, `researching{id,t,max}`, `pcd[2]` power cooldowns, `kills, losses, spent`, `lastFail` (string reason of last failed buy).
- `g.units[]`, `g.squads[]`, `g.structs[]`, `g.props[]`, `g.projs[]`, `g.objectives[]` (alias `g.objs`), `g.lanes[]`, `g.hazards[]`, `g.warnings[]`, `g.pickups[]`, `g.buildings[]`, `g.hq[2]`.
- `g.rfx[]`: RENDERER EVENT FEED (see below). Drain it every frame (`g.rfx.length = 0`); the sim caps it at 400. (`g.events` is the map's gameplay event schedule, not this.)
- `g.camRequests[]`: `{x, y, zoom, dur, hold}` pushed by mission scripts; shift them off as you play them.
- `g.fx`: effects object. The sim calls the methods listed at the end; replace `g.fx` with your own object after construction if you like.
- `g.weather = {kind}` ('rain','snow','ash','embers','fireflies','dust','none'), `g.weatherFx = {blizzard, sandstorm, flood}` seconds remaining (>0 = active), `g.escalation` 0..3, `g.front` 0..1 overall front (0 = at side 0 HQ, 1 = at side 1 HQ).
- `g.map` (see Maps), `g.world` (see World), `g.mission` (campaign mission def or null), `g.script` (mission state, see Missions), `g.missionText` (one-line status string, legacy).
- `g.shake` (0..12 screen shake request), `g.flashT` (>0 = lightning flash), `g.hot[]` hotspots `{x,y,w,t}` for a director camera.

### Commands (UI)
- `g.canBuy(side, def)` -> `{ok, reason}` reason in 'req','locked','pop','cap','hero','over'.
- `g.buy(side, def, opt)` -> bool. `opt = {lane: 0|1|2|undefined(auto), stance: 'assault'|'hold'|'flank'|'harass', forward: true|false}`. Spawns at the most forward friendly spawn point of the lane (captured objective with `spawn`) unless `forward:false`.
- `g.orderSquad(sq, {lane, stance})`, `g.moveSquad(sq, x, y)` (manual move, AI resumes after ~20 s or on contact), `g.retreatSquad(sq)`.
- `g.usePower(side, i, x, y)`, `g.startResearch(side, id)`, `g.unlocked(side, def)`.
- `g.useAbility(unitOrSquad, i, tx, ty)` -> bool (for the possessed unit: pass the unit; target point optional).
- `g.unitAt(x, y, r=30)` nearest alive unit to a sim point. `g.queryAll(x,y,r)`, `g.queryEnemies(side,x,y,r)`.
- Possession: set `u.possessed = true`; the sim then calls `FPS.controlUnit(u, dt)` instead of the AI. Use `u.fire(target, u.def)` or `g.fireAt(u, tx, ty)` (free aim shot toward a point), `u.cd` (<=0 = can fire), `u.abilities`.
- Doctrine: `g.cmd[side].doctrine = 'balanced'|'assault'|'defend'`.

## Unit `u`
`id, side, def, squad, alive, x, y, z` (z = hover height px for flyers), `hp, maxHp, shield, maxShield`,
`ang` (body heading, rad, smoothed: along velocity when moving, at the target when engaging; `dir` is an alias), `aim` (weapon/turret heading, rad), `face` (+1/-1 legacy), `vx, vy, spd` (actual speed px/s), `moving`,
`gait`: 'idle'|'walk'|'run'|'crawl', `anim`: 'idle'|'walk'|'run'|'aim'|'attack'|'melee'|'throw'|'hit'|'pinned'|'flee'|'stun'|'air' (suggested clip),
`atkT` (>0 for 0.42 s after each attack; attack clip start = when it jumps up), `atkSeq` (increments every attack), `hitT` (>0 = just hit),
`target` (unit/struct or null), `supp` 0..150, `pin`: 0 ok | 1 suppressed | 2 pinned, `cover` (-0.2..0.65), `coverKind`: 'open'|'none'|'light'|'heavy'|'garrison'|'trench',
`coverDir` (rad toward the cover object, or null), `flankedT` (>0 = being flanked), `garrison` (building or null), `airborne`, `kz` (knock-up height px), `stunT`,
`stealthed` (getter), `fx{rally,frenzy,veil,slow,poison,corroded,charmed,bloodrage,brace,sprint,overcharge,burning}` seconds, `possessed`,
`abilities` (getter) -> `[{id, name, desc, cd, max, ready}]`, `rank` (getter = squad rank), `leap` (object while leaping).
`u.def`: unit definition from `FACTIONS[f].units` (`id, faction, name, tier, cost, pop, squad, hp, armor, speed, range, dmg, rof, dtype, proj, snd, role, size, fly, vehicle, walker, hero, abilities[], ...`).
Radius `u.r` px. Flyers: `def.fly`.

## Squad `sq`
`id, side, def, units[], alive, leader, center()`, `state`: 'idle'|'move'|'hold'|'engage'|'fallback'|'retreat'|'reinforce'|'garrison',
`stance`: 'assault'|'hold'|'flank'|'harass', `lane` 0..2, `order {type,x,y}`, `path`, `formation`, `facing`,
`morale` 0..100, `broken`, `pin` 0|1|2, `xp, rank` 0..3 (`RANKS[rank]` name), `kills`, `hpFrac()`, `strength()` alive/full, `abil[] {id, cd}`, `targetSquad`, `manualT`.

## Structs `g.structs[]`
`kind`: 'hq'|'turret'|'target'|'bunker', `side, x, y, r, hp, maxHp, alive, name, aim` (rad, gun heading), `hitT`, `gun{range,dmg,rof,dtype,proj}`, `missionTarget`, `lane`.

## Props `g.props[]`
`k` (kind), `x, y, seed, hp` (<=0 = destroyed, hide it), `destructible, explosive, shake` (>0 wobble), `cover` 0|1|2.

## Projectiles `g.projs[]`
`type` (key into `PROJ`: las, hellgun, bolt, rocket, shell, shuriken, arrow, glob, firebolt, fireball, dart, stone, scrap, pellets, tracer, soul, plasma, grenade, stikkbomb, bomb),
`x, y` (ground pos), `h` (height above ground px: arc + muzzle height), `sx, sy, tx, ty, t, dur, rot, side, P` (PROJ entry: `spd, col, arc, size, trail`), `id`.
Instant weapons (PROJ[..].inst: flame, beam, lightning, psy, ring, melee) make no projectile: see `shot` events.

## Objectives `g.objectives[]`
`id, x, y, r, name, lane, spawn` (bool: forward spawn point), `owner` (-1/0/1), `prog` (-1..1; +1 = side 0), `contested, flash, income, mission` (bool highlight).

## Lanes `g.lanes[]`
`id, name, pts [[x,y],...]` (west -> east polyline, HQ0 to HQ1), `len`, `front` 0..1, `power [p0, p1]`, `objs [objective ids west->east]`, `spawn[side] = [x,y]` current spawn point.

## World `g.world`
`W, H` cells, `pw, ph` px, `t` Uint8Array tile types `T.*` (GROUND 0, WALL 1, WATER 2, SHALLOW 3, TRENCH 4, SANDBAG 5, WIRE 6, FLOOR 7, RUBBLE 8, LAVA 9, ROAD 10, BRUSH 11, CRATER 12, BRIDGE 13, ICE 14, MUD 15, VOID 16),
`elev` Uint8Array 0..3 per cell (terrain height level, suggest ~1.6 m per level; trench/crater cells should be sunk by the renderer),
`elevAt(x,y)`, `type(x,y)`, `los(x0,y0,x1,y1)`, `walkAt(x,y,mode)`, `coverAt(x,y)`, `coverFrom(x,y,fromX,fromY)` -> `{v, kind, dir}`,
`pcov` Uint8Array prop cover per cell, `rev` (counter, incremented whenever cells/elev change: rebuild terrain; `dirtyRects[]` `[cx0,cy0,cx1,cy1]` lists changed cell rects, clear it yourself),
`decals[]` `{k:'scorch'|'blood'|'goo'|'crack', x, y, r, a, col, t}` (capped 300, newest last; also sent as events).
`g.buildings[]`: `{id, x, y, w, h, doors[[side,t,width]], ruined, tall, hp, maxHp, garrison[] (squads inside), col}` (walls are WALL cells on the rect edge, interior is FLOOR).
`g.map.features[]` raw features (river/trench/road/wall/sandbag/wire/lava/bridge/building/hill/plateau...) if you want to build nicer geometry from vectors.

## Maps `MAPS[]`
`id, name, desc, biome` ('mud','city','forest','foundry','snow','desert','breach'), `theme` (finer id e.g. 'trenches','hive','harbor','canyon','citadel'), `w, h, hq[2]{x,y}`,
`light {tod:'dawn'|'day'|'dusk'|'night'|'storm', sun:[azimuthDeg, elevationDeg], sunCol, ambCol, fogCol, fogNear, fogFar (m), sky}`, `weather`,
`lanes[3]`, `objectives[]`, `features[]`, `props[]`, `decals[]` (static dressing `{k, x, y, r, rot}`), `events[]` (gameplay events), `ambient[]` (cosmetic: `{k:'flyby'|'distantArty'|'birds'|'lightning'|'embers', every}`).

## Renderer event feed `g.rfx[]` (all have `type`, most have `x, y`)
- `shot` `{unit, weapon (proj key), dtype, x, y, tx, ty, inst (flame|beam|lightning|psy|ring|melee|undefined), hit (bool), pts (chain points for lightning)}`
- `impact` `{x, y, h, dtype, weapon, target ('flesh'|'metal'|'ground'|'wall'|'shield'|'ecto'), facing ('front'|'side'|'rear'|undefined)}`
- `explosion` `{x, y, r, dtype, col}`
- `death` `{unit, x, y, ix, iy, iz (impulse px/s), kind ('ragdoll'|'gib'|'wreck'|'dissolve'|'fall'), dtype}`
- melee swings arrive as `shot` with `inst:'melee'`
- `ability` `{unit, id, x, y, tx, ty}`
- `power` `{side, id, x, y, r}` and `strike` `{id, x, y, r}` when a delayed power lands
- `collapse` `{building, x, y, w, h, rot}`
- `capture` `{obj, side}`; `lost` `{obj, side}`
- `spawn` `{squad, x, y, side}`; `levelup` `{squad, rank, x, y}`; `reinforce` `{unit}`
- `decal` `{k, x, y, r, a, col}`; `text` `{x, y, s, col}`
- `state` `{squad, state ('broken'|'pinned'|'rallied'|'retreat'|'flanked'), x, y}`
- `dialogue` `{speaker, portrait (faction key), name, text, dur}`; `objective` `{id, text, state}`; `phase` `{name}`; `weather` `{kind}`; `music` `{cue}`; `escalation` `{level}`
- `tile` `{rect:[cx0,cy0,cx1,cy1]}` (terrain changed)

## Missions
`CAMPAIGN[]`: `{id, index, title, type, map, enemy, diff, brief[], obj (short text), speech, objectives[{id, text, optional}], rewards{...}, script{...}}`.
`g.script`: `{objectives[{id, text, optional, state:'hidden'|'active'|'done'|'failed', progress (string)}], vars{}, dialogue[] (log), phase}`.
`CampaignState` helper: `CampaignState.load()`, `.complete(missionId, stats)`, `.unlocks` (plain data), `.rewardsFor(missionId)`.

## g.fx methods the sim calls (keep these signatures)
`part(type, x, y, vx, vy, life, size, col, add=false, z=0, vz=0)` types: smoke, fire, spark, blood, debris, goo, ecto
`beam(x1, y1, x2, y2, col, w, life)`, `ring(x, y, r0, r1, col, life)`, `flash(x, y, r, col)`, `text(x, y, s, col)`, `slash(x, y, face, col, sc=1)`,
`lightning(x1, y1, x2, y2, col)`, `explosion(x, y, r, col, big)`, `update(dt)`.
Note: y passed to these is "screen-ish" (ground y minus height in px) as in the old 2D view; prefer the `g.rfx` feed for 3D placement.
`g.phys` (PhysWorld): `bodies[]`, `debris(x,y,vx,vy,vz,col,size)`, `casing(x,y,face)`, `gib(x,y,col,vx,vy)`, `corpse(u, impulse)`, `update(dt)`, `unitStep(u,dt)`.

---
# v2 FINAL addenda

## Load order
`util, audio, factions, world, maps, physics, units, ai, script (NEW), game, campaign`. Art/Sprites/FPS/Audio are optional at runtime (all guarded).
`new Game(opt, null, ui)` works with no canvas; `ui` may be omitted (stub). `opt.headless` skips timers. `opt.legacy2d` re-enables the old 2D painter.
`opt = { map, sides:[{faction, ai, diff, done?}, {...}], mission?, aivai?, settings?, campaignPop? }`; build campaign options with `missionOpt(CAMPAIGN[i], {playerAI?, playerDiff?, unlockAll?, settings?})`.

## Map feature schema (`g.map.features[]` is the exact vector source; px, y down, 16 px = 1 m)
Every feature has `k`. Shapes: **polyline** `pts:[x,y,x,y,...]` + `w` (full width px); **circle** `x, y, r`; **rect** `rect:[x,y,w,h]` + optional `rot` (radians, about rect centre); **poly** `poly:[x,y,...]` (elevation only).
| k | shapes | meaning / suggested 3D |
|---|---|---|
| `building` | `x,y,w,h` (unrotated top-left), `rot` (about centre `x+w/2, y+h/2`), `doors:[[side 'n'|'s'|'w'|'e', t 0..1 along that side, width px (default 64)]]`, `name`, `ruined`, `style` | walls 34 px thick around a FLOOR interior, door gaps in the local frame. Garrisonable. Runtime: `hp, maxHp, garrison[], collapsed, bid` |
| `wall`, `rock` | polyline (rasterised at least 34 px wide), circle | solid, blocks LOS; `h` optional height hint |
| `sandbag` | polyline, circle | light cover (0.3), walkable slowly |
| `wire` | polyline | slows and damages infantry, no cover |
| `trench` | polyline | heavy cover (0.5) on the centreline; sunken |
| `road`, `bridge` | polyline | fast movement; bridge overrides river/lava/void |
| `river` | polyline; `ford:[[x,y,r]]` shallow crossings; `banks` px of shallows | deep water blocks infantry |
| `lava`, `void` | polyline, circle | impassable, lava burns |
| `shallow`, `mud`, `ice`, `brush`, `crater`, `rubble`, `floor` | circle or rect(+rot) or polyline | surface types; brush conceals, crater/rubble light cover |
| `hill` | circle `x,y,r,h` (cone, steps down to 1), or `rect`+`rot`, `poly`, `pts`+`w` (flat) | elevation only (`world.elev` 0..3, 1 level about 2.5 m) |
| `plateau` | same shapes, always flat at `h` | elevation only |
Later features overwrite earlier ones. Runtime terrain changes never edit vectors: read `world.rev`, `tile` events (`rect` in cells) and `collapse` events; a collapsed building has `collapsed = true`, `ruined = true`, `hp <= 0`.
`world.trenchLines` (array of pts arrays), `world.decals[]` (runtime decals, cap 300), `world.coverFrom(x,y,fromX,fromY) -> {v, kind, dir}`, `world.elevAt(x,y)`, `world.inRect(f,px,py,pad)`.
Map extras: `props[]` `{k, x, y, rot?}`; `decals[]`; `events[]` `{fn, every}` with fn in artillery, gas, collapse, supply, lightning, flood, eruption, blizzard, sandstorm, icebreak, guardians, rift (each fires a `mapevent {id}` event); `g.weatherFx{}` holds active storm timers.

## g.fx calls: extra trailing height args (px above ground; ignore or use)
`beam(x1,y1,x2,y2,col,w,life,h1,h2)`, `flash(x,y,r,col,h)`, `slash(x,y,face,col,sc,h)`, `lightning(x1,y1,x2,y2,col,h1,h2)`. x,y are now true ground coordinates everywhere. `part`, `ring`, `text`, `explosion`, `update` unchanged.

## Extra rfx events
`structdown {struct, x, y, kind}`, `structup {struct, x, y}`, `smoke {x, y, r, dur}`, `mapevent {id}`, `supplydrop {x, y}`, `pickup {x, y, side}`, `reveal {x, y, r, dur}`, `gameover {winner, reason}`, `strike {id, x, y, r, fx?, fy?}`, `phase {name, title}`, `objective {id, text, state, optional}`, `dialogue {speaker, name, portrait, variant, enemy, text, dur}`.
`shot` carries `h`/`th` (muzzle and target height px); `impact` carries `h`. Decal events are frequent (thousands per match): batch them.
Camera requests from scripts: `g.camRequests[]` `{x, y, zoom, dur, hold}` (renderer/UI should shift and consume). Mission-marked objectives have `obj.mission = true`. Script toasts go to `ui.toast(text, kind)`.

## Economy and match flow (tuned)
Tickets: point bleed 0.15/s per point of ownership lead, each death costs `max(1, cost/squad*0.05)` (heroes x3). Escalation levels at 420/660/900 s (`escalation {level}` event) add income and ticket drain so AI vs AI always ends (observed 220..720 s, no timeouts).
`g.sides[i]`: `req, cp, tickets, pop, popCap, upkeep, income, kills, done{}, research`. `BALANCE` in factions.js holds the per-faction stat scale from the balance pass.

## Campaign data
`CAMPAIGN[12]`: `{id, index, title, type, map, enemy, diff, brief[], obj, speech, objectives[{id,text,optional,hidden,track}], rewards{units?, startReq?, vet?, research?, pop?, ending?, text}, targets?, script{vars?, start[], triggers[]}}` plus sim flags (`noEscalation, noBleed, noTickets, noHQAttack, holdObj, incMul, hqHp, weather, noEvents`).
`CampaignState`: `load() -> {done{}, best{}}`, `complete(id, {time, bonus})` (call on victory; returns the rewards), `unlocks() -> {units[], startReq, vet, research[], pop, ending, list[{mission,text}]}`, `isUnlocked(index)`, `rewardsFor(id)`. Storage key `campaign2` via `U.store`.
`g.script` (MissionScript): `objectives[{id,text,optional,state,progress}]`, `dialogue[]`, `phase`, `vars`, `timers`; `g.missionText` is a one-line status. Speakers: `SPEAKERS` in script.js (varn, voss, hale, magos, pilot, enemy).
Trigger format: `{id?, when: cond | cond[], do: action[], on?: false, repeat?, every?}`; conditions `{c: time|timer|area|dead|alive|structDead|structHp|tagHp|own|notOwn|ownCount|held|tickets|var|squads|kills|objective|phase|not|any|all|chance}`; actions `{a: spawn|order|say|objective|progress|enable|disable|cam|event|give|reveal|set|add|timer|stopTimer|phase|win|lose|weather|storm|music|toast|delay|struct|invuln|damageStruct|own|lock|mark|kill|research|collapse|doctrine|convert}`.

## Tests
`node tools/simtest.js maps | match f0 f1 map diff | matrix rounds [maps] | campaign | all`.
