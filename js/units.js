// ---------- Units, squads, combat, effects (v2 sim) ----------
'use strict';
const PROJ = {
  las: { spd: 950, col: '#ff6a2a', w: 2, len: 18 }, hellgun: { spd: 1050, col: '#ff3a1a', w: 2.6, len: 22 }, bolt: { spd: 800, col: '#ffcc44', w: 3, len: 10 },
  rocket: { spd: 430, col: '#ffaa44', size: 3, trail: 'smoke' }, shell: { spd: 950, col: '#ffe0a0', w: 3.5, len: 14 },
  flame: { inst: 'flame', col: '#ff8a2a' }, shuriken: { spd: 700, col: '#80ffe0', disc: 1 }, arrow: { spd: 1150, col: '#a0ff80', w: 2.2, len: 20, glow: 1 },
  lance: { inst: 'beam', col: '#80ffe0', w: 4, life: 0.25 }, zap: { inst: 'lightning', col: '#b0e8ff' }, psy: { inst: 'psy', col: '#d080ff' },
  glob: { spd: 330, arc: 70, col: '#a0ff40', size: 4.5 }, firebolt: { spd: 520, col: '#ffaa30', size: 2.6, glow: 1 }, fireball: { spd: 400, arc: 35, col: '#ff7a20', size: 5.5, trail: 'fire' },
  dart: { spd: 950, col: '#d0ff90', w: 1.2, len: 7 }, sunbeam: { inst: 'beam', col: '#ffe060', w: 5, life: 0.3 }, stone: { spd: 320, arc: 100, col: '#8a8a7a', size: 5.5, rock: 1 },
  scrap: { spd: 720, col: '#ffcc66', w: 1.5, len: 8 }, pellets: { spd: 850, col: '#ffdd88', w: 1.2, len: 5 }, tracer: { spd: 950, col: '#ffdd66', w: 2, len: 12 },
  wail: { inst: 'ring', col: '#e0d0ff' }, soul: { spd: 400, col: '#a0f0ff', size: 4, wavy: 1 }, soulbeam: { inst: 'beam', col: '#80f0ff', w: 7, life: 0.4 },
  plasma: { spd: 540, col: '#40ffd0', size: 4.2, glow: 1 }, laser: { inst: 'beam', col: '#40ffd0', w: 1.6, life: 0.1 }, deathray: { inst: 'beam', col: '#40ffd0', w: 6, life: 0.3 }, melee: { inst: 'melee' },
  grenade: { spd: 300, arc: 90, col: '#4a5a2a', size: 3.2, rock: 1, spin: 1 }, stikkbomb: { spd: 280, arc: 100, col: '#6a4a2a', size: 3.4, rock: 1, spin: 1 },
  bomb: { spd: 260, arc: 0, col: '#3a3a3a', size: 5, rock: 1, drop: 1 }
};
const _SND = (n, x, y, v) => { if (typeof Audio !== 'undefined' && Audio.play) Audio.play(n, x, y, v); };
const _FPS = () => (typeof FPS !== 'undefined' ? FPS : null);
let _uid = 1;
class Unit {
  constructor(g, sq, def, x, y) {
    this.id = _uid++; this.g = g; this.squad = sq; this.side = sq.side; this.def = def; this.x = x; this.y = y; this.vx = 0; this.vy = 0; this.spd = 0;
    const S = g.sides[this.side]; const armUp = S && S.done.arm ? 1.15 : 1;
    this.maxHp = def.hp * armUp * (g.diffMul(this.side, 'hp')) * (1 + sq.rank * 0.08); this.hp = this.maxHp; this.shield = def.shield || 0; this.maxShield = this.shield;
    this.ang = this.side === 1 ? Math.PI : 0; this.aim = this.ang; this.face = this.side === 1 ? -1 : 1;
    this.walkT = Math.random() * 4; this.atkT = 0; this.atkSeq = 0; this.cd = Math.random() * def.rof; this.altCd = 2;
    this.supp = 0; this.pin = 0; this.fx = {}; this.alive = true; this.goal = null; this.target = null; this.tgtT = Math.random() * 0.4; this.revealT = 0; this.moving = false;
    this.mode = def.fly ? 1 : def.phase ? 2 : 0; this.r = def.size * 1.3; this.hitT = 0; this.upath = null; this.upathT = 0; this.stuck = 0; this.teleT = def.teleport ? def.teleport * Math.random() : 0;
    this.spr = (g.legacy2d && typeof Sprites !== 'undefined') ? Sprites.get(def) : { w: def.size * 4.2, h: def.size * 5.5, oy: def.size * 5, s: 1, fw: def.size * 5 };
    this.z = def.fly ? (def.vehicle ? 60 : 30) : 0; this.mh = def.size * (def.vehicle || def.walker ? 1.3 : 2.1);
    this.gait = 'idle'; this.anim = 'idle'; this.cover = 0; this.coverKind = 'none'; this.coverDir = null; this.flankedT = 0; this.garrison = null; this.rangeMul = 1; this.lockT = 0; this.lockedBy = null; this.holdT = 0;
  }
  get dir() { return this.ang; }
  get rank() { return this.squad.rank; }
  get stealthed() { return this.def.stealth && this.revealT <= 0 && !this.fx.revealed; }
  get abilities() { return this.squad.abilities; }
  range() { return this.def.range * this.rangeMul; }
  dmgMul() {
    const S = this.g.sides[this.side]; let m = 1 + (S && S.done.weap ? 0.15 : 0) + this.squad.rank * 0.1;
    if (this.fx.rally > 0) m += 0.3; if (this.fx.frenzy > 0) m += 0.4; if (this.fx.bloodrage > 0) m += 0.3;
    m += this.squad.auraDmg || 0; return m * this.g.diffMul(this.side, 'dmg');
  }
  speed() {
    const d = this.def; let s = d.speed * this.g.world.speedAt(this.x, this.y, this.mode);
    s *= this.gait === 'run' ? 1.15 : this.gait === 'crawl' ? 0.3 : 0.82;
    if (this.pin === 1) s *= 0.75; if (this.fx.rally > 0) s *= 1.3; if (this.fx.frenzy > 0) s *= 1.4; if (this.fx.sprint > 0) s *= 1.6; if (this.fx.slow > 0) s *= 0.4; if (this.g.weatherFx.blizzard > 0) s *= 0.75;
    if (this.lockT > 0) s *= 0.4; if (this.charging) s *= 1.5; return s;
  }
  update(dt) {
    const g = this.g, d = this.def, fx = this.fx, sq = this.squad;
    for (const k in fx) if (typeof fx[k] === 'number' && fx[k] > 0) fx[k] -= dt;
    if (fx.poison > 0 && fx.poisonDmg) { this.hp -= fx.poisonDmg * dt; if (this.hp <= 0) { this.lastDtype = 'acid'; g.kill(this, fx.poisonSrc); return; } }
    if (fx.burning > 0) { this.hp -= 6 * dt; if (this.hp <= 0) { this.lastDtype = 'fire'; g.kill(this, fx.burnSrc); return; } }
    if (d.regen && this.hp < this.maxHp) this.hp = Math.min(this.maxHp, this.hp + d.regen * dt);
    if (this.maxShield && this.shield < this.maxShield && g.time - (this.lastHit || 0) > 4) this.shield = Math.min(this.maxShield, this.shield + this.maxShield * 0.15 * dt);
    this.supp = Math.max(0, this.supp - dt * (sq.broken ? 5 : this.cover > 0.25 ? 16 : 11) * (fx.sprint > 0 ? 3 : 1));
    const immune = d.vehicle || d.walker || d.fearless || d.hero || fx.frenzy > 0 || fx.rally > 0;
    this.pin = immune ? 0 : this.supp > 95 ? 2 : this.supp > 50 ? 1 : 0;
    this.revealT -= dt; this.hitT -= dt; this.atkT -= dt; this.cd -= dt; this.altCd -= dt; this.flankedT -= dt; this.lockT -= dt;
    if (this.possessed) { const F = _FPS(); if (F) F.controlUnit(this, dt); this.spd = Math.hypot(this.vx, this.vy); this.face = Math.cos(this.ang) >= 0 ? 1 : -1; this.anim = this.atkT > 0 ? 'attack' : this.moving ? 'run' : 'aim'; if ((this.senseT = (this.senseT || 0) - dt) <= 0) { this.senseT = 0.4; this.sense(); } return; }
    if (this.leap) { const L = this.leap; L.t += dt; const k = Math.min(1, L.t / L.dur); this.x = U.lerp(L.sx, L.tx, k); this.y = U.lerp(L.sy, L.ty, k); this.kz = Math.sin(k * Math.PI) * L.h; this.anim = 'air'; this.moving = true; this.ang = Math.atan2(L.ty - L.sy, L.tx - L.sx); if (k >= 1) { this.kz = 0; this.leap = null; g.leapLand(this); } return; }
    if (this.airborne || this.stunT > 0) { this.stunT = (this.stunT || 0) - dt; this.moving = false; this.spd = 0; this.anim = this.airborne ? 'air' : 'stun'; return; }
    if (fx.charmed > 0) { this.target = null; this.walkT += dt * 2; this.x += Math.sin(g.time * 3 + this.id) * 10 * dt; this.anim = 'stun'; return; }
    // retarget + sense environment
    this.tgtT -= dt; if (this.tgtT <= 0) { this.tgtT = 0.3 + Math.random() * 0.2; this.acquire(); this.sense(); }
    if (this.lockedBy && (!this.lockedBy.alive || this.lockT <= 0)) this.lockedBy = null;
    // teleport
    if (d.teleport && (this.teleT -= dt) <= 0 && this.target && this.target.alive && !this.target.isStruct) {
      this.teleT = d.teleport; const a = Math.random() * Math.PI * 2, rr = Math.min(d.range * 0.6, 120); const [nx, ny] = g.world.nearestWalkable(this.target.x + Math.cos(a) * rr, this.target.y + Math.sin(a) * rr, 0);
      g.fx.ring(this.x, this.y, 4, 30, '#40ffd0', 0.3); g.emit({ type: 'ability', id: 'teleport', unit: this, x: this.x, y: this.y, tx: nx, ty: ny }); this.x = nx; this.y = ny; g.fx.ring(nx, ny, 30, 4, '#40ffd0', 0.3); _SND('teleport', nx, ny, 0.6);
    }
    // movement goal
    let gx = this.goal ? this.goal[0] : this.x, gy = this.goal ? this.goal[1] : this.y;
    const melee = d.range < 45, tr = this.target && this.target.alive ? this.target : null; const rng = this.range();
    let run = sq.hurry || sq.state === 'retreat' || sq.state === 'fallback' || fx.sprint > 0;
    if (tr && (melee || sq.state === 'engage')) {
      const td = U.dist(this.x, this.y, tr.x, tr.y); const reach = d.range + (tr.r || 0) * 0.6 + this.r * 0.5;
      if (melee) { if (sq.stance === 'hold' && !sq.manualGo && U.dist(tr.x, tr.y, sq.anchor[0], sq.anchor[1]) > 200) { /* hold: do not chase */ } else if (td > reach * 0.85) { const a = Math.atan2(this.y - tr.y, this.x - tr.x); gx = tr.x + Math.cos(a) * reach * 0.6; gy = tr.y + Math.sin(a) * reach * 0.6; run = true; } else { gx = this.x; gy = this.y; } this.charging = !!d.charge && td < 190 && td > reach; }
      else if (td > rng * 0.95 && !sq.holdFire && sq.stance !== 'hold') { const k = (td - rng * 0.85) / td; gx = this.x + (tr.x - this.x) * k; gy = this.y + (tr.y - this.y) * k; }
    } else this.charging = false;
    if (this.holdT > 0) { this.holdT -= dt; if (tr && !melee) { gx = this.x; gy = this.y; } } // bounding overwatch: this half covers
    if (this.pin === 2) { this.gait = 'crawl'; } else this.gait = run || this.charging ? 'run' : 'walk';
    this.moveTo(gx, gy, dt);
    // attack
    if (tr && this.cd <= 0) {
      const td = U.dist(this.x, this.y, tr.x, tr.y), reach = rng + (tr.r || 0) * (tr.isStruct ? 1 : 0.6) + (melee ? this.r * 0.5 : 0);
      if (td <= reach && (!d.minRange || td > d.minRange) && !(d.static && this.moving) && this.canSee(tr)) this.fire(tr, d);
    }
    if (d.alt && this.altCd <= 0 && tr && U.dist(this.x, this.y, tr.x, tr.y) < d.range) { this.altCd = d.alt.rof; Combat.fire(this, tr, { ...d, ...d.alt, acc: 0.6 }); }
    // facing + animation hints
    const turn = d.vehicle && !d.fly ? 1.8 : d.walker ? 2.6 : d.fly ? 4.5 : 9;
    let want = this.ang; if (this.moving && !(tr && this.atkT > 0)) want = Math.atan2(this.vy, this.vx); else if (tr) want = Math.atan2(tr.y - this.y, tr.x - this.x); else if (!this.moving && sq.state === 'hold') want = sq.facing;
    this.ang += U.clamp(U.angDiff(this.ang, want), -turn * dt, turn * dt);
    const aimWant = tr ? Math.atan2(tr.y - this.y, tr.x - this.x) : this.ang; this.aim += U.clamp(U.angDiff(this.aim, aimWant), -7 * dt, 7 * dt);
    this.face = Math.cos(tr ? this.aim : this.ang) >= 0 ? 1 : -1;
    if (!this.moving) this.gait = 'idle';
    this.anim = this.atkT > 0 ? (melee ? 'melee' : PROJ[d.proj].arc && !d.vehicle ? 'throw' : 'attack') : this.pin === 2 ? 'pinned' : sq.broken ? 'flee' : this.moving ? (this.gait === 'run' ? 'run' : 'walk') : tr ? 'aim' : this.hitT > 0 ? 'hit' : 'idle';
  }
  // cover / garrison / high ground, refreshed a few times a second
  sense() {
    const g = this.g, W = g.world, d = this.def;
    if (d.fly || d.vehicle) { this.cover = 0; this.coverKind = 'none'; this.coverDir = null; this.garrison = null; this.rangeMul = d.fly ? 1 : 1 + 0.06 * W.elevAt(this.x, this.y); return; }
    let fx, fy; const tr = this.target;
    if (tr && tr.alive) { fx = tr.x; fy = tr.y; } else if (this.lastFrom && g.time - (this.lastHit || -9) < 4) { fx = this.lastFrom[0]; fy = this.lastFrom[1]; } else { fx = this.x + Math.cos(this.squad.facing) * 300; fy = this.y + Math.sin(this.squad.facing) * 300; }
    const c = W.coverFrom(this.x, this.y, fx, fy); const mv = this.moving && this.gait === 'run';
    this.cover = c.v > 0 && mv ? c.v * 0.4 : c.v; this.coverKind = c.kind; this.coverDir = c.dir;
    this.garrison = W.type(this.x, this.y) === T.FLOOR ? g.buildingAt(this.x, this.y) : null;
    this.rangeMul = d.range < 45 ? 1 : 1 + 0.08 * W.elevAt(this.x, this.y) + (this.garrison && this.garrison.tall ? 0.1 : 0);
    // stance in cover: kneel behind low cover, stand (or kneel, by temperament) behind tall cover, stand at a trench fire step / window
    let want = null; const pinned = this.squad.pinned || this.supp > 70;
    const settled = this.spd < 20 && (!this.goal || U.dist(this.x, this.y, this.goal[0], this.goal[1]) < 16);
    if (d.range >= 45 && settled && !this.possessed && !this.squad.def.big) {
      if (this.garrison || this.coverKind === 'trench') want = 'stand';
      else if (this.cover >= 0.2 && this.coverKind === 'heavy') want = ((this.id * 37) % 100) < 45 ? 'stand' : 'kneel';
      else if (this.cover >= 0.2 && this.coverKind === 'light') want = 'kneel';
      else if (pinned) want = 'kneel';
    }
    if (want !== this.stance) { this.stanceT = (this.stanceT || 0) + 0.25; if (this.stanceT > (want ? 0.5 : 0.25) || this.spd > 30) { this.stance = want; this.stanceT = 0; } } else this.stanceT = 0;
    if (this.stance === 'kneel' && this.coverKind === 'light') this.cover = Math.min(0.5, this.cover + 0.08); // smaller target behind low cover
  }
  canSee(tr) {
    const g = this.g;
    if (g.smokes.length && !this.def.fly) { const d = U.dist(this.x, this.y, tr.x, tr.y); if (d > 90) for (const s of g.smokes) if (U.segDist(s.x, s.y, this.x, this.y, tr.x, tr.y) < s.r * 0.9) return false; }
    if (this.def.fly || tr.z > 0 || tr.isStruct || PROJ[this.def.proj].arc || this.def.dtype === 'psychic') return true;
    return g.world.los(this.x, this.y, tr.x, tr.y, this.garrison ? 70 : 0, tr.garrison ? 70 : 0);
  }
  fire(tr, d) {
    let rof = d.rof * (0.9 + Math.random() * 0.2) / (this.fx.bloodrage > 0 ? 1.4 : 1); if (this.fx.overcharge > 0) rof *= 0.55; if (this.fx.barrage > 0) rof *= 0.34; if (this.pin === 2) rof *= 1.6;
    this.cd = rof; this.atkT = 0.42; this.atkSeq++; this.revealT = 2.5;
    this.aim = Math.atan2(tr.y - this.y, tr.x - this.x); if (!this.moving) this.ang += U.clamp(U.angDiff(this.ang, this.aim), -1.2, 1.2); this.face = Math.cos(this.aim) >= 0 ? 1 : -1;
    if (!d.fly && !d.vehicle && ['small', 'ap'].includes(d.dtype) && PROJ[d.proj].spd && Math.random() < 0.5) { this.g.phys.casing(this.x, this.y, this.face); }
    Combat.fire(this, tr, d);
  }
  acquire() {
    const g = this.g, d = this.def, sq = this.squad; const melee = d.range < 45; const rng = this.range();
    if (this.lockedBy && this.lockedBy.alive && U.dist(this.x, this.y, this.lockedBy.x, this.lockedBy.y) < Math.max(60, melee ? 60 : rng)) { this.target = this.lockedBy; return; }
    const f = sq.focus; // player-chosen target
    if (f && f.alive) {
      if (f.isStruct) { if (U.dist(this.x, this.y, f.x, f.y) < rng + f.r + (melee ? 40 : 0)) { this.target = f; return; } }
      else if (f.units) { let bu = null, bd = 1e9; for (const e of f.units) { if (!e.alive || (melee && !d.fly && e.def.fly && !e.def.static)) continue; const dd = U.dist(this.x, this.y, e.x, e.y); if (dd < bd) { bd = dd; bu = e; } } if (bu && (melee || (bd < rng * 1.05 && this.canSee(bu)))) { this.target = bu; return; } }
    }
    const leash = melee ? (sq.state === 'engage' ? 230 : 130) : rng * 1.05;
    const pref = sq.targetSquad; const danger = !melee && d.aoe >= 30 && (d.dtype === 'blast' || d.dtype === 'fire');
    let best = null, bs = 1e9, second = null;
    const cand = g.queryEnemies(this.side, this.x, this.y, leash + 30);
    for (const e of cand) {
      if (!e.alive) continue; const dist = U.dist(this.x, this.y, e.x, e.y);
      if (e.stealthed && dist > 70) continue; if (e.fx.veil > 0 && dist > 120) continue;
      if (d.minRange && dist < d.minRange) continue;
      if (melee && !d.fly && e.def.fly && !e.def.static) continue; // ground melee cannot reach aircraft
      let s = dist;
      if (pref && e.squad === pref) s *= 0.55;
      s /= (0.5 + DMG[d.dtype][e.def.armor]);
      if (e.def.fly && !melee) s *= 0.85; if (e.def.hero) s *= 0.85; s *= 0.7 + 0.3 * (e.hp / e.maxHp);
      if (e === this.target) s *= 0.85;
      if (s < bs && (melee || this.canSee(e))) { second = best; bs = s; best = e; }
    }
    if (best && danger && g.friendsNear(this.side, best.x, best.y, d.aoe * 0.75)) best = second && !g.friendsNear(this.side, second.x, second.y, d.aoe * 0.75) ? second : null;
    if (!best) { for (const st of g.structs) if (st.alive && st.side !== this.side && st.side !== 2 && U.dist(this.x, this.y, st.x, st.y) < rng + st.r) { best = st; break; } }
    this.target = best;
  }
  moveTo(gx, gy, dt) {
    const g = this.g, W = g.world, d = this.def; let dx = gx - this.x, dy = gy - this.y; let dist = Math.hypot(dx, dy); const gdist = dist;
    if (dist > 30 && this.mode !== 1) {
      this.upathT -= dt;
      if (this.upath && this.upath.length) { const p = this.upath[0]; if (U.dist(this.x, this.y, p[0], p[1]) < 14) this.upath.shift(); if (this.upath.length) { dx = this.upath[0][0] - this.x; dy = this.upath[0][1] - this.y; dist = Math.hypot(dx, dy); } }
      if (this.upathT <= 0) { this.upathT = 1 + Math.random() * 0.6; if (!W.lineWalk(this.x, this.y, gx, gy, this.mode)) { if (g.pathBudget > 0) { g.pathBudget--; this.upath = W.findPath(this.x, this.y, gx, gy, { mode: this.mode, heavy: d.vehicle }); } } else this.upath = null; }
    } else this.upath = null;
    let mx = 0, my = 0; let spd = this.speed();
    if (gdist > 4) { const arrive = Math.min(1, gdist / 26 + 0.25); let v = Math.min(spd * arrive, dist / dt); if (d.vehicle && !d.fly) { const off = Math.abs(U.angDiff(this.ang, Math.atan2(dy, dx))); v *= off > 1.6 ? 0.2 : off > 0.7 ? 0.55 : 1; } mx = dx / dist * v; my = dy / dist * v; }
    // separation (soft, proportional; ignored between ground and air)
    let px = 0, py = 0; const near = g.queryAll(this.x, this.y, this.r + 18);
    for (const o of near) { if (o === this || !o.alive || (o.mode === 1) !== (this.mode === 1)) continue; const ox = this.x - o.x, oy = this.y - o.y, od = Math.hypot(ox, oy) || 0.01, min = (this.r + o.r) * 0.8; if (od < min) { const push = (min - od) / min * 70 * (o.def.vehicle && !d.vehicle ? 2.2 : d.vehicle && !o.def.vehicle ? 0.15 : 1); px += (od > 0.02 ? ox / od : Math.cos(this.id)) * push; py += (od > 0.02 ? oy / od : Math.sin(this.id)) * push; } }
    if (d.vehicle && !d.fly) { const t = W.type(this.x, this.y); if (t === T.WIRE) W.setCell(Math.floor(this.x / CELL), Math.floor(this.y / CELL), T.GROUND); }
    // velocity smoothing
    const acc = Math.min(1, dt * (d.vehicle ? 3.2 : 9)); this.vx += (mx - this.vx) * acc; this.vy += (my - this.vy) * acc;
    if (gdist <= 4 && Math.abs(this.vx) + Math.abs(this.vy) < 5) { this.vx = 0; this.vy = 0; }
    const tx = this.vx + px, ty = this.vy + py;
    let nx = this.x + tx * dt, ny = this.y + ty * dt;
    if (this.mode === 1 || W.walkAt(nx, ny, this.mode)) { this.x = nx; this.y = ny; this.stuck = 0; }
    else if (W.walkAt(nx, this.y, this.mode)) { this.x = nx; this.vy *= 0.5; } else if (W.walkAt(this.x, ny, this.mode)) { this.y = ny; this.vx *= 0.5; }
    else { this.stuck += dt; this.vx = 0; this.vy = 0; if (this.stuck > 1.2) { const [wx, wy] = W.nearestWalkable(this.x, this.y, this.mode, 3); this.x = wx; this.y = wy; this.stuck = 0; } }
    this.x = U.clamp(this.x, 10, W.pw - 10); this.y = U.clamp(this.y, 10, W.ph - 10);
    this.spd = Math.hypot(this.vx, this.vy); this.moving = this.spd > 5;
    if (this.moving) this.walkT += dt * this.spd / 14;
  }
  frame() { return (typeof Sprites !== 'undefined' && Sprites.unitFrame) ? Sprites.unitFrame(this, this.g.time) : 0; }
}

class Squad {
  constructor(g, side, def, x, y, opt = {}) {
    this.id = _uid++; this.g = g; this.side = side; this.def = def; this.units = [];
    this.state = 'move'; this.order = null; this.path = null; this.pathI = 0; this.anchor = [x, y]; this.facing = side === 1 ? Math.PI : 0; this.formation = 'column';
    this.targetSquad = null; this.morale = 100; this.broken = false; this.xp = 0; this.rank = opt.rank || 0; this.thinkT = Math.random() * 0.5; this.repathT = 0; this.summonT = def.summon ? def.summon.cd : 0; this.auraDmg = 0;
    this.role = opt.role || def.role; this.kills = 0; this.spawnT = g.time; this.pin = 0;
    this.stance = opt.stance || null; this.lane = opt.lane === undefined ? -1 : opt.lane; this.tag = opt.tag || null; this.scripted = !!opt.scripted;
    this.abil = (def.abilities || []).map(id => ({ id, cd: 4 + Math.random() * 6 })); this.reinfT = 0; this.boundT = 0; this.boundPhase = 0; this.hurry = false;
    const n = opt.count || def.squad; this.full = n;
    for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2, rr = n > 1 ? 12 + i * 2.5 : 0; const [ux, uy] = g.world.nearestWalkable(x + Math.cos(a) * rr, y + Math.sin(a) * rr, def.fly ? 1 : 0, 4); this.units.push(new Unit(g, this, def, ux, uy)); }
  }
  get alive() { return this.units.some(u => u.alive); }
  get leader() { return this.units.find(u => u.alive); }
  get abilities() { return this.abil.map(a => { const A = ABILITIES[a.id]; return { id: a.id, name: A.name, desc: A.desc, cd: Math.max(0, a.cd), max: A.cd, ready: a.cd <= 0, kind: A.kind, range: A.range }; }); }
  center() { let x = 0, y = 0, n = 0; for (const u of this.units) if (u.alive) { x += u.x; y += u.y; n++; } return n ? [x / n, y / n] : this.anchor; }
  count() { let n = 0; for (const u of this.units) if (u.alive) n++; return n; }
  strength() { return this.count() / this.full; }
  power() { let p = 0; for (const u of this.units) if (u.alive) p += (u.hp + u.shield) / u.maxHp; return p * this.def.cost / this.def.squad * (1 + this.rank * 0.12); }
  hpFrac() { let h = 0, m = 0; for (const u of this.units) { m += u.maxHp; if (u.alive) h += u.hp; } m += Math.max(0, this.full - this.units.length) * this.def.hp; return m ? h / m : 0; }
  addXp(v) {
    this.xp += v; const need = [0, 140, 380, 800];
    while (this.rank < 3 && this.xp >= need[this.rank + 1] * (this.def.cost / 150)) {
      this.rank++; const c = this.center(); this.g.fx.text(c[0], c[1], RANKS[this.rank].toUpperCase(), '#ffd040'); this.g.emit({ type: 'levelup', squad: this, rank: this.rank, x: c[0], y: c[1] });
      for (const u of this.units) if (u.alive) { u.maxHp *= 1.08; u.hp = Math.min(u.maxHp, u.hp + u.maxHp * 0.3); }
    }
  }
}

// --------- combat ---------
const Combat = {
  origin(u) { const r = u.isStruct ? (u.r || 20) * 0.5 : Math.max(u.r * 0.9, 8); const a = u.aim !== undefined ? u.aim : 0; return [u.x + Math.cos(a) * r, u.y + Math.sin(a) * r, (u.z || 0) + (u.kz || 0) + (u.mh || 30)]; },
  aimH(tr) { return (tr.z || 0) + (tr.isStruct ? 30 : (tr.def.size || 7) * 1.3); },
  fire(u, tr, d) {
    const g = u.g, P = PROJ[d.proj]; const [sx, sy, sh] = this.origin(u);
    if (d.snd) _SND(d.snd, u.x, u.y, 0.5 + (d.vehicle || d.hero ? 0.3 : 0));
    let dmg = d.dmg * u.dmgMul(); if (u.snipeNext) { dmg *= 3; u.snipeNext = false; }
    const W = g.world; const eS = W.elevAt(u.x, u.y), eT = W.elevAt(tr.x, tr.y);
    let acc = d.acc * (u.moving ? 0.75 : 1) * (u.pin === 2 ? 0.45 : u.pin === 1 ? 0.7 : 1) * (g.weatherFx.blizzard > 0 || g.weatherFx.sandstorm > 0 ? 0.75 : 1) * (1 + u.squad.rank * 0.06) * (1 + U.clamp(eS - eT, -1, 2) * 0.07);
    if (!tr.isStruct && tr.cover > 0 && !IGNORE_COVER[d.dtype]) { const c = g.coverOf(tr, u.x, u.y); if (c.v > 0) acc *= 1 - c.v * 0.4; }
    if (tr.isStruct) acc = 1;
    const th = this.aimH(tr);
    if (d.misfire && Math.random() < d.misfire) { const a = Math.random() * Math.PI * 2; g.projs.push(this.mk(u, sx, sy, sh, u.x + Math.cos(a) * 120, u.y + Math.sin(a) * 120, 0, null, d, P, dmg)); g.fx.text(u.x, u.y, 'MISFIRE!', '#ffaa30'); return; }
    if (P.inst) return this.instant(u, tr, d, P, dmg, sx, sy, sh, acc);
    const n = d.pellets || 1; let anyHit = false;
    for (let i = 0; i < n; i++) {
      const hit = Math.random() < acc; let tx = tr.x, ty = tr.y; anyHit = anyHit || hit;
      if (!hit) { const a = Math.random() * Math.PI * 2, rr = 14 + Math.random() * 30; tx += Math.cos(a) * rr; ty += Math.sin(a) * rr; }
      const p = this.mk(u, sx, sy, sh, tx, ty, hit ? th : (P.arc ? 0 : th * Math.random()), hit ? tr : null, d, P, dmg); p.hitGround = !hit; g.projs.push(p);
    }
    g.emit({ type: 'shot', unit: u, weapon: d.proj, dtype: d.dtype, x: sx, y: sy, h: sh, tx: tr.x, ty: tr.y, th, hit: anyHit });
    if (!d.fly) g.fx.flash(sx, sy, d.vehicle ? 10 : 5, P.col, sh);
  },
  mk(u, sx, sy, sh, tx, ty, th, tr, d, P, dmg) {
    const dist = Math.hypot(tx - sx, ty - sy); const dur = Math.max(0.05, dist / P.spd);
    return { id: _uid++, x: sx, y: sy, h: sh, sx, sy, sh, tx, ty, th, t: 0, dur, P, d, tgt: tr, dmg, side: u.side, src: u, arc: P.arc ? Math.min(P.arc, dist * 0.4) : 0, type: d.proj, rot: Math.atan2(ty - sy, tx - sx), arcH: 0 };
  },
  instant(u, tr, d, P, dmg, sx, sy, sh, acc) {
    const g = u.g; const th = this.aimH(tr); const ev = { type: 'shot', unit: u, weapon: d.proj, dtype: d.dtype, inst: P.inst, x: sx, y: sy, h: sh, tx: tr.x, ty: tr.y, th, hit: true };
    switch (P.inst) {
      case 'melee': {
        const hit = Math.random() < acc + 0.1; ev.type = 'melee'; ev.target = tr; ev.hit = hit;
        g.fx.slash(tr.x, tr.y, u.face, d.dtype === 'fire' ? '#ff8a20' : d.dtype === 'soul' ? '#a0f0ff' : d.dtype === 'acid' ? '#a0ff40' : '#ffffff', d.aoe ? 1.6 : 1, th);
        if (hit) {
          _SND('mhit_' + (d.snd || 'smash'), tr.x, tr.y, 0.45);
          g.damage(tr, dmg, d.dtype, u);
          if (!tr.isStruct && tr.alive && !tr.def.vehicle && tr.def.range >= 45) { tr.lockedBy = u; tr.lockT = 1.6; }
          if (d.charm && Math.random() < d.charm && !tr.isStruct && !tr.def.vehicle && !tr.def.fearless) { tr.fx.charmed = 3; g.fx.text(tr.x, tr.y, '♥ charmed', '#ff60a0'); _SND('charm', tr.x, tr.y, 0.5); }
          if (u.charging) { g.damage(tr, dmg * 0.6, d.dtype, u); u.charging = false; if (!tr.isStruct) { tr.supp += 40; Physics.impulse(tr, Math.cos(u.ang) * 120, Math.sin(u.ang) * 120, 0); } }
        }
        if (d.aoe) g.splash(tr.x, tr.y, d.aoe, dmg * 0.6, d.dtype, u, tr);
        if (d.lifesteal) u.hp = Math.min(u.maxHp, u.hp + dmg * d.lifesteal);
        break; }
      case 'beam': {
        const hit = Math.random() < acc + 0.1; const ex = hit ? tr.x : tr.x + U.rand(-30, 30), ey = hit ? tr.y : tr.y + U.rand(-30, 30); ev.hit = hit; ev.tx = ex; ev.ty = ey;
        g.fx.beam(sx, sy, ex, ey, P.col, P.w, P.life, sh, th); g.fx.flash(ex, ey, P.w * 3, P.col, th); if (hit) g.damage(tr, dmg, d.dtype, u); if (d.aoe) g.splash(ex, ey, d.aoe, dmg * 0.6, d.dtype, u, tr);
        break; }
      case 'lightning': {
        let cur = tr, px = sx, py = sy, ph = sh; const hitList = [tr]; const n = d.chain || 1; ev.pts = [[sx, sy, sh]];
        for (let i = 0; i < n && cur; i++) { const ch = this.aimH(cur); g.fx.lightning(px, py, cur.x, cur.y, P.col, ph, ch); ev.pts.push([cur.x, cur.y, ch]); g.damage(cur, dmg * (i ? 0.7 : 1), d.dtype, u); px = cur.x; py = cur.y; ph = ch;
          const nx = g.queryEnemies(u.side, cur.x, cur.y, 90).filter(e => e.alive && !hitList.includes(e)); cur = nx[0]; if (cur) hitList.push(cur); }
        break; }
      case 'psy': { const r = d.aoe || 20; g.fx.ring(tr.x, tr.y, 4, r + 14, P.col, 0.35); g.fx.beam(sx, sy, tr.x, tr.y, P.col, 2, 0.15, sh, th); g.damage(tr, dmg, d.dtype, u); if (d.aoe) g.splash(tr.x, tr.y, d.aoe, dmg * 0.7, d.dtype, u, tr); if (d.suppress && !tr.isStruct) tr.supp += d.suppress; break; }
      case 'ring': { g.fx.ring(tr.x, tr.y, 6, d.aoe, P.col, 0.5); g.fx.ring(sx, sy, 2, 30, P.col, 0.3); g.splash(tr.x, tr.y, d.aoe, dmg, d.dtype, u, null, d.suppress); break; }
      case 'flame': {
        const ex = tr.x, ey = tr.y, len = Math.hypot(ex - sx, ey - sy) || 1;
        for (let i = 0; i < 4; i++) { const t = Math.random(); g.fx.part('fire', U.lerp(sx, ex, t), U.lerp(sy, ey, t), (ex - sx) / len * 160 + U.rand(-30, 30), (ey - sy) / len * 160 + U.rand(-30, 30), 0.45, U.lerp(4, 11, t), '#ff8a20', true, U.lerp(sh, th, t)); }
        g.damage(tr, dmg, d.dtype, u); g.splash(tr.x, tr.y, 26, dmg * 0.6, d.dtype, u, tr); if (Math.random() < 0.08) g.world.decal('scorch', ex, ey, 14, 0.25);
        if (!tr.isStruct && tr.alive && Math.random() < 0.25) { tr.fx.burning = 3; tr.fx.burnSrc = u; }
        break; }
    }
    g.emit(ev);
  }
};

// --------- effects ---------
class Effects {
  constructor() { this.parts = []; this.beams = []; this.rings = []; this.flashes = []; this.texts = []; this.slashes = []; this.bolts = []; this.max = 2600; }
  part(type, x, y, vx, vy, life, size, col, add = false, z = 0, vz = 0) { if (this.parts.length > this.max) this.parts.shift(); this.parts.push({ type, x, y, vx, vy, life, max: life, size, col, add, z, vz }); }
  beam(x1, y1, x2, y2, col, w, life) { this.beams.push({ x1, y1, x2, y2, col, w, life, max: life }); }
  ring(x, y, r0, r1, col, life) { this.rings.push({ x, y, r0, r1, col, life, max: life }); }
  flash(x, y, r, col) { this.flashes.push({ x, y, r, col, life: 0.08, max: 0.08 }); }
  text(x, y, s, col) { this.texts.push({ x, y, s, col, life: 1.4, max: 1.4 }); }
  slash(x, y, face, col, sc = 1) { this.slashes.push({ x, y, face, col, life: 0.18, max: 0.18, sc }); }
  lightning(x1, y1, x2, y2, col) { const pts = [x1, y1]; const n = 7; for (let i = 1; i < n; i++) { const t = i / n; pts.push(U.lerp(x1, x2, t) + U.rand(-10, 10), U.lerp(y1, y2, t) + U.rand(-10, 10)); } pts.push(x2, y2); this.bolts.push({ pts, col, life: 0.18, max: 0.18 }); }
  explosion(x, y, r, col = '#ffaa40', big) {
    this.flashes.push({ x, y, r: r * 1.6, col, life: 0.18, max: 0.18 }); this.ring(x, y, r * 0.3, r * 1.3, '#ffffff', 0.25);
    for (let i = 0; i < r / 2.5; i++) { const a = Math.random() * 7, s = U.rand(40, 200) * r / 40; this.part('fire', x, y, Math.cos(a) * s, Math.sin(a) * s * 0.6, U.rand(0.3, 0.7), U.rand(5, 12) * r / 40, col, true); }
    for (let i = 0; i < r / 4; i++) { const a = Math.random() * 7, s = U.rand(10, 60); this.part('smoke', x, y, Math.cos(a) * s, Math.sin(a) * s * 0.5 - 20, U.rand(1, 2.4), U.rand(8, 18) * r / 40, '#555'); }
    for (let i = 0; i < r / 5; i++) { const a = Math.random() * 7, s = U.rand(60, 220); this.part('debris', x, y, Math.cos(a) * s, Math.sin(a) * s * 0.5, U.rand(0.5, 1.1), U.rand(1.5, 3.5), '#3a2a1a', false, 0, U.rand(80, 260)); }
  }
  update(dt) {
    for (const p of this.parts) { p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt; if (p.type === 'smoke') { p.vx *= 0.97; p.vy = p.vy * 0.97 - 6 * dt; p.size += dt * 8; } else if (p.type === 'fire') { p.vx *= 0.9; p.vy = p.vy * 0.9 - 30 * dt; } else if (p.type === 'debris' || p.type === 'blood') { p.vz -= 600 * dt; p.z = Math.max(0, p.z + p.vz * dt); if (p.z === 0) { p.vx *= 0.5; p.vy *= 0.5; } } else if (p.type === 'ecto') { p.vy -= 20 * dt; } }
    this.parts = this.parts.filter(p => p.life > 0);
    for (const L of [this.beams, this.rings, this.flashes, this.texts, this.slashes, this.bolts]) { for (const e of L) e.life -= dt; }
    this.beams = this.beams.filter(e => e.life > 0); this.rings = this.rings.filter(e => e.life > 0); this.flashes = this.flashes.filter(e => e.life > 0); this.texts = this.texts.filter(e => e.life > 0); this.slashes = this.slashes.filter(e => e.life > 0); this.bolts = this.bolts.filter(e => e.life > 0);
  }
  drawUnder(c) { // non-additive particles
    for (const p of this.parts) { if (p.add) continue; const a = U.clamp(p.life / p.max, 0, 1);
      if (p.type === 'smoke') { c.fillStyle = U.rgba(p.col, a * 0.35); c.beginPath(); c.arc(p.x, p.y, p.size, 0, 7); c.fill(); }
      else if (p.type === 'debris' || p.type === 'blood') { c.fillStyle = p.col; c.globalAlpha = Math.min(1, a * 2); c.fillRect(p.x - p.size / 2, p.y - p.z - p.size / 2, p.size, p.size); c.globalAlpha = 1; }
      else if (p.type === 'goo') { c.fillStyle = U.rgba(p.col, a); c.beginPath(); c.arc(p.x, p.y, p.size, 0, 7); c.fill(); }
      else if (p.type === 'weather') { }
    }
  }
  drawOver(c, time) {
    c.save(); c.globalCompositeOperation = 'lighter';
    for (const p of this.parts) { if (!p.add) continue; const a = U.clamp(p.life / p.max, 0, 1); const r = p.size * (p.type === 'fire' ? (0.6 + a * 0.6) : 1);
      const g = c.createRadialGradient(p.x, p.y, 0, p.x, p.y, r); g.addColorStop(0, U.rgba(p.type === 'fire' && a > 0.6 ? '#fff0a0' : p.col, a)); g.addColorStop(1, U.rgba(p.col, 0)); c.fillStyle = g; c.beginPath(); c.arc(p.x, p.y, r, 0, 7); c.fill(); }
    for (const b of this.beams) { const a = b.life / b.max; c.strokeStyle = U.rgba(b.col, a * 0.5); c.lineWidth = b.w * 3; c.lineCap = 'round'; c.beginPath(); c.moveTo(b.x1, b.y1); c.lineTo(b.x2, b.y2); c.stroke(); c.strokeStyle = U.rgba('#ffffff', a); c.lineWidth = b.w * 0.6; c.stroke(); }
    for (const b of this.bolts) { const a = b.life / b.max; c.strokeStyle = U.rgba(b.col, a); c.lineWidth = 3; c.beginPath(); c.moveTo(b.pts[0], b.pts[1]); for (let i = 2; i < b.pts.length; i += 2) c.lineTo(b.pts[i], b.pts[i + 1]); c.stroke(); c.strokeStyle = U.rgba('#ffffff', a); c.lineWidth = 1; c.stroke(); }
    for (const f of this.flashes) { const a = f.life / f.max; const g = c.createRadialGradient(f.x, f.y, 0, f.x, f.y, f.r * 2); g.addColorStop(0, U.rgba('#ffffff', a)); g.addColorStop(0.3, U.rgba(f.col, a * 0.8)); g.addColorStop(1, U.rgba(f.col, 0)); c.fillStyle = g; c.beginPath(); c.arc(f.x, f.y, f.r * 2, 0, 7); c.fill(); }
    for (const r of this.rings) { const t = 1 - r.life / r.max; c.strokeStyle = U.rgba(r.col, (1 - t) * 0.8); c.lineWidth = 3 * (1 - t) + 1; c.beginPath(); c.ellipse(r.x, r.y, U.lerp(r.r0, r.r1, t), U.lerp(r.r0, r.r1, t) * 0.6, 0, 0, 7); c.stroke(); }
    for (const s of this.slashes) { const a = s.life / s.max; c.strokeStyle = U.rgba(s.col, a); c.lineWidth = 2.5 * s.sc; c.beginPath(); c.arc(s.x - s.face * 4, s.y, 12 * s.sc, s.face > 0 ? -1.2 : Math.PI - 0.4 + (1 - a), s.face > 0 ? 0.4 - (1 - a) : Math.PI + 1.2); c.stroke(); }
    c.restore();
    c.save(); c.font = 'bold 11px "Oswald", sans-serif'; c.textAlign = 'center';
    for (const t of this.texts) { const a = Math.min(1, t.life / t.max * 2); c.fillStyle = U.rgba('#000', a * 0.7); c.fillText(t.s, t.x + 1, t.y - (1 - t.life / t.max) * 26 + 1); c.fillStyle = U.rgba(t.col, a); c.fillText(t.s, t.x, t.y - (1 - t.life / t.max) * 26); }
    c.restore();
  }
}
