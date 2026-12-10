// ---------- Physics: impulses, knockback, ragdoll corpses, debris, destructible props ----------
'use strict';
const Physics = {
  G: 980,            // px/s^2 (≈ 10 m/s² at 96px/m scaled)
  // apply an impulse to a unit (mass from size/vehicle); returns airtime-ish
  impulse(u, ix, iy, iz = 0) {
    if (!u || u.isStruct || !u.alive && !u.corpse) return;
    const m = this.mass(u.def); const kx = ix / m, ky = iy / m, kz = iz / m;
    u.kvx = (u.kvx || 0) + kx; u.kvy = (u.kvy || 0) + ky;
    if (kz > 40 && !u.def.fly) { u.kvz = Math.max(u.kvz || 0, kz); u.airborne = true; }
  },
  mass(d) { return d.vehicle ? 40 + d.size * 1.5 : d.walker ? 30 : Math.max(1, (d.size / 8) ** 2 * (d.armor === 'heavy' ? 2.2 : d.armor === 'medium' ? 1.3 : 1)); },
  // radial blast impulse
  blast(g, x, y, r, power, src) {
    for (const u of g.queryAll(x, y, r)) {
      if (!u.alive) continue; const dx = u.x - x, dy = u.y - y, d = Math.hypot(dx, dy) || 1; const f = power * (1 - d / r);
      if (f <= 0) continue; this.impulse(u, dx / d * f, dy / d * f, f * 0.9);
    }
    for (const b of g.phys.bodies) { const dx = b.x - x, dy = b.y - y, d = Math.hypot(dx, dy) || 1; if (d > r) continue; const f = power * (1 - d / r) / b.m; b.vx += dx / d * f; b.vy += dy / d * f; b.vz += f * 0.8; b.spin += (Math.random() - 0.5) * f * 0.05; b.rest = false; }
    for (const p of g.props) if (p.hp > 0 && U.dist(p.x, p.y, x, y) < r * 0.8) this.hitProp(g, p, power * 0.05 * (1 - U.dist(p.x, p.y, x, y) / r), src);
  },
  hitProp(g, p, dmg, src) {
    if (!p.destructible || p.hp <= 0) return; p.hp -= dmg; p.shake = 0.2;
    if (p.hp > 0) return;
    // destroyed: debris + explosive reaction
    g.world.decal('scorch', p.x, p.y, 18, 0.4);
    const n = 8 + Math.floor(p.spr.w / 6);
    for (let i = 0; i < n; i++) g.phys.debris(p.x + U.rand(-8, 8), p.y - U.rand(0, 20), U.rand(-160, 160), U.rand(-120, 80), U.rand(120, 360), p.debrisCol || '#5a4a3a', U.rand(2, 5));
    if (p.explosive) {
      const big = p.explosive; setTimeout(() => { if (!g.over) g.explode(p.x, p.y, big === 'tox' ? 70 : 85, big === 'tox' ? 60 : 120, big === 'tox' ? 'acid' : 'blast', src, big === 'tox' ? '#80ff40' : '#ffaa40'); if (big === 'tox') g.gasCloud(p.x, p.y, 90, 8, -1); }, 120 + Math.random() * 150);
    } else if (typeof Audio !== 'undefined' && Audio.play) Audio.play('collapse', p.x, p.y, 0.35);
  }
};

class PhysWorld {
  constructor(g) { this.g = g; this.bodies = []; this.max = 450; }
  // generic rigid "chunk" bodies (corpses, debris, gibs, shells, helmets)
  add(b) { if (this.bodies.length >= this.max) { const i = this.bodies.findIndex(o => o.rest && !o.corpse); this.bodies.splice(i >= 0 ? i : 0, 1); } b.rot = b.rot || 0; b.spin = b.spin || 0; b.z = b.z || 0; b.vz = b.vz || 0; b.m = b.m || 1; b.life = b.life || 30; b.rest = false; this.bodies.push(b); return b; }
  debris(x, y, vx, vy, vz, col, size) { return this.add({ kind: 'chunk', x, y, vx, vy, vz, z: 6, col, size, spin: U.rand(-12, 12), bounce: 0.35, fric: 3.5, life: U.rand(6, 14) }); }
  casing(x, y, face) { return this.add({ kind: 'casing', x, y, vx: -face * U.rand(30, 70), vy: U.rand(-20, 20), vz: U.rand(90, 160), z: 14, col: '#d8b048', size: 1.6, spin: U.rand(-30, 30), bounce: 0.45, fric: 5, life: 3 }); }
  gib(x, y, col, vx, vy) { return this.add({ kind: 'gib', x, y, vx, vy, vz: U.rand(120, 300), z: 10, col, size: U.rand(2, 4), spin: U.rand(-15, 15), bounce: 0.2, fric: 6, life: U.rand(8, 16), blood: col }); }
  // corpse: keeps last death frame of the sprite, tumbles from impulse then rests (ragdoll-lite)
  corpse(u, impulse) {
    const m = Physics.mass(u.def);
    const ix = (impulse ? impulse[0] : 0) / m, iy = (impulse ? impulse[1] : 0) / m, iz = (impulse ? impulse[2] : 0) / m;
    const b = this.add({ kind: 'corpse', corpse: true, unit: u, spr: u.spr, face: u.face, x: u.x, y: u.y, z: u.z || 0, vx: (u.kvx || 0) + ix, vy: (u.kvy || 0) + iy, vz: Math.min(520, (u.kvz || 0) + iz), m, bounce: 0.25, fric: 4.5, spin: iz > 120 ? U.rand(-6, 6) : 0, life: u.def.vehicle ? 60 : 40, dieT: 0, fly: u.def.fly && !u.def.vehicle });
    if (Math.abs(b.vx) > 25) b.face = b.vx > 0 ? -1 : 1; // death frames fall backward: fall along the push
    if (b.vz > 150) b.spin = U.rand(4, 9) * (b.vx >= 0 ? 1 : -1);
    b.life = u.def.vehicle || u.def.walker ? 45 : 28; b.maxLife = b.life;
    if (b.fly) { b.z = 0; b.vz = 0; b.dropping = true; }
    return b;
  }
  update(dt) {
    const W = this.g.world, G = Physics.G;
    for (const b of this.bodies) {
      b.life -= dt; if (b.dieT !== undefined) b.dieT += dt;
      if (b.settle) { const tgt = Math.round(b.rot / (Math.PI * 2)) * Math.PI * 2; b.rot += (tgt - b.rot) * Math.min(1, dt * 6); }
      if (b.rest) continue;
      b.vz -= G * dt; b.z += b.vz * dt;
      let nx = b.x + b.vx * dt, ny = b.y + b.vy * dt;
      // wall collisions with bounce (only when low enough to hit walls)
      if (b.z < 18 && !W.walkAt(nx, ny, 0) && TP[W.type(nx, ny)][3]) {
        if (W.walkAt(b.x, ny, 0) || !TP[W.type(b.x, ny)][3]) { b.vx = -b.vx * 0.4; nx = b.x; } else if (W.walkAt(nx, b.y, 0) || !TP[W.type(nx, b.y)][3]) { b.vy = -b.vy * 0.4; ny = b.y; } else { b.vx *= -0.3; b.vy *= -0.3; nx = b.x; ny = b.y; }
        if (b.kind === 'corpse') b.spin *= -0.5;
      }
      b.x = U.clamp(nx, 4, W.pw - 4); b.y = U.clamp(ny, 4, W.ph - 4);
      b.rot += b.spin * dt;
      if (b.z <= 0) {
        b.z = 0; const t = W.type(b.x, b.y);
        if (t === T.WATER || t === T.LAVA || t === T.VOID) { if (b.vz < -60) this.splashFx(b, t); b.sink = true; b.vz = 0; b.vx *= 0.5; b.vy *= 0.5; b.life = Math.min(b.life, 1.5); }
        if (b.vz < -80) { b.vz = -b.vz * b.bounce; b.spin *= 0.6; if (b.kind === 'corpse' && b.vz > 40) { this.g.fx.part('smoke', b.x, b.y, U.rand(-20, 20), -10, 0.6, 6, '#8a7a60'); if (b.unit && b.unit.def.size > 14) Audio.play('hitmetal', b.x, b.y, 0.2); } if (b.blood) this.g.world.decal('blood', b.x, b.y, 4, 0.5, b.blood); }
        else { b.vz = 0; const fr = Math.max(0, 1 - b.fric * dt * (t === T.ICE ? 0.25 : t === T.MUD ? 2 : 1)); b.vx *= fr; b.vy *= fr; b.spin *= fr; if (Math.abs(b.vx) + Math.abs(b.vy) < 4 && Math.abs(b.spin) < 0.3) { b.rest = true; if (b.kind === 'corpse') b.settle = true; } }
      }
    }
    // body-body (corpses push light debris)
    this.bodies = this.bodies.filter(b => b.life > 0);
  }
  splashFx(b, t) { const col = t === T.LAVA ? '#ff8a20' : t === T.VOID ? '#a040ff' : '#a0c8e0'; for (let i = 0; i < 6; i++) this.g.fx.part(t === T.LAVA ? 'fire' : 'goo', b.x, b.y, U.rand(-40, 40), U.rand(-60, -10), 0.5, 3, col, t === T.LAVA); }
  // step unit knockback: called from Game per alive unit
  unitStep(u, dt) {
    if (!u.kvx && !u.kvy && !u.kvz && !u.airborne) return;
    const W = this.g.world;
    if (u.airborne) { u.kvz -= Physics.G * dt; u.kz = (u.kz || 0) + u.kvz * dt; if (u.kz <= 0) { u.kz = 0; u.airborne = false; u.kvz = 0; u.stunT = 0.5; if (!u.def.vehicle) { u.supp += 30; this.g.fx.part('smoke', u.x, u.y, 0, -8, 0.5, 5, '#8a7a60'); } } }
    const nx = u.x + (u.kvx || 0) * dt, ny = u.y + (u.kvy || 0) * dt;
    if (u.mode === 1 || W.walkAt(nx, ny, u.mode)) { u.x = nx; u.y = ny; }
    else { // slam into wall: extra damage from impact speed
      const sp = Math.hypot(u.kvx, u.kvy); if (sp > 220 && !u.def.vehicle) this.g.damage(u, sp * 0.04, 'melee', null);
      u.kvx *= -0.3; u.kvy *= -0.3;
    }
    const fr = u.airborne ? 0.995 : Math.max(0, 1 - 7 * dt); u.kvx *= fr; u.kvy *= fr;
    if (Math.abs(u.kvx) < 2) u.kvx = 0; if (Math.abs(u.kvy) < 2) u.kvy = 0;
  }
  draw(c, layer) {
    // layer: 'flat' for resting bodies under units
    for (const b of this.bodies) {
      if ((layer === 'flat') !== (b.rest || b.z < 2)) continue;
      const a = b.kind === 'corpse' ? 1 : b.life < 3 ? b.life / 3 : 1; c.globalAlpha = a * (b.sink ? Math.max(0, b.life / 1.5) : 1);
      if (b.kind === 'corpse') this.drawCorpse(c, b);
      else { c.save(); c.translate(b.x, b.y - b.z); c.rotate(b.rot); c.fillStyle = b.col; if (b.kind === 'casing') c.fillRect(-b.size, -b.size * 0.4, b.size * 2, b.size * 0.8); else { c.beginPath(); c.moveTo(-b.size, -b.size * 0.4); c.lineTo(b.size * 0.2, -b.size); c.lineTo(b.size, b.size * 0.3); c.lineTo(-b.size * 0.3, b.size * 0.8); c.closePath(); c.fill(); c.fillStyle = U.rgba('#000', 0.3); c.fillRect(-b.size * 0.3, 0, b.size, b.size * 0.5); } c.restore();
        if (b.z > 2) { c.fillStyle = U.rgba('#000', 0.25); c.beginPath(); c.ellipse(b.x, b.y, b.size, b.size * 0.5, 0, 0, 7); c.fill(); } }
      c.globalAlpha = 1;
    }
  }
  drawCorpse(c, b) {
    const S = b.spr; if (!S) return;
    const nDeath = 5; const fi = Math.min(nDeath - 1, Math.floor(b.dieT / 0.11));
    const frame = 16 + fi;
    if (b.z > 1 || b.fly) { c.fillStyle = U.rgba('#000', 0.25); c.beginPath(); c.ellipse(b.x, b.y, S.fw * S.s * 0.25, S.fw * S.s * 0.1, 0, 0, 7); c.fill(); }
    const fade = b.life < 4 ? b.life / 4 : 1; const sinkY = b.life < 4 ? (1 - fade) * 6 : 0;
    c.save(); c.translate(b.x, b.y - b.z + sinkY); c.rotate(b.rot);
    if (b.unit && b.unit.def.vehicle && b.dieT > 0.6) c.filter = 'brightness(0.45) saturate(0.4)';
    Sprites.draw(c, S, frame, 0, 0, b.face, (b.sink ? 0.5 : 1) * fade);
    c.filter = 'none';
    if (b.unit && (b.unit.def.vehicle || b.unit.def.walker) && b.life > 10 && Math.random() < 0.15) { const g = b.unit.g; g.fx.part('smoke', b.x + U.rand(-8, 8), b.y - 14, U.rand(-6, 6), -18, 2.2, 9, '#2a2a2a'); if (Math.random() < 0.3) g.fx.part('fire', b.x + U.rand(-8, 8), b.y - 10, 0, -25, 0.5, 6, '#ff8a20', true); }
    c.restore();
  }
}
