// ---------- AI (v2): squad tactics, stances, lanes, strategic commander ----------
'use strict';
const SquadAI = {
  think(sq) {
    const g = sq.g, d = sq.def; const units = sq.units.filter(u => u.alive); if (!units.length) return;
    const [cx, cy] = sq.center(); const side = sq.side; const melee = d.range < 45; const rng = d.range * (units[0].rangeMul || 1);
    const enemiesNear = g.queryEnemies(side, cx, cy, Math.max(rng + 190, 360)).filter(e => e.alive && !(e.stealthed && U.dist(cx, cy, e.x, e.y) > 80) && !(e.fx.veil > 0 && U.dist(cx, cy, e.x, e.y) > 140));
    sq.lastSeen = enemiesNear.length ? g.time : (sq.lastSeen || -99); sq.hurry = false;
    // suppression state of the squad
    let p1 = 0, p2 = 0; for (const u of units) { if (u.pin >= 1) p1++; if (u.pin === 2) p2++; }
    const pin = p2 * 2 > units.length ? 2 : p1 * 2 > units.length ? 1 : 0;
    if (pin === 2 && sq.pin !== 2) { g.fx.text(cx, cy, 'PINNED', '#ffcc40'); g.emit({ type: 'state', squad: sq, state: 'pinned', x: cx, y: cy }); }
    sq.pin = pin;
    // morale
    if (!enemiesNear.length) sq.morale = Math.min(100, sq.morale + 4);
    if (!d.fearless && !sq.auraFearless && sq.morale < 18 && !sq.broken) { sq.broken = true; g.fx.text(cx, cy, 'BROKEN!', '#ff6040'); g.emit({ type: 'state', squad: sq, state: 'broken', x: cx, y: cy }); g.react(side, 'losses'); }
    if (sq.broken && sq.morale > 60) { sq.broken = false; g.emit({ type: 'state', squad: sq, state: 'rallied', x: cx, y: cy }); }
    if (sq.broken) { sq.state = 'retreat'; const rp = g.rallyPoint(side, cx, cy); this.setPath(sq, rp[0], rp[1], 0); sq.formation = 'column'; sq.targetSquad = null; return; }
    // local strength
    let ourP = 0, theirP = 0;
    for (const s of g.squadsNear(cx, cy, 420)) { if (s.side === side) ourP += s.power(); else theirP += s.power(); }
    sq.pressure = theirP / Math.max(1, ourP);
    // pull back to reinforce when mauled (fearless things fight to the end)
    const str = sq.strength(), hf = sq.hpFrac();
    const mauled = sq.full > 1 ? str <= 0.4 : hf < 0.3;
    if (sq.state === 'retreat' || sq.state === 'reinforce') {
      const rp = sq.rally || g.rallyPoint(side, cx, cy); const near = U.dist(cx, cy, rp[0], rp[1]) < 150;
      const done = (str >= 0.99 && hf > 0.85) || (near && g.time - (sq.retreatT || 0) > 28) || (near && enemiesNear.length > 2 && str > 0.5);
      if (!done) { if (near) { sq.state = 'reinforce'; sq.formation = 'ring'; sq.anchor = [rp[0], rp[1]]; if (!enemiesNear.length) return; } else { sq.state = 'retreat'; sq.hurry = true; this.setPath(sq, rp[0], rp[1], 0.2); sq.formation = 'column'; sq.targetSquad = null; return; } }
      else { sq.state = 'move'; sq.rally = null; }
    } else if (mauled && !d.fearless && !sq.noRetreat && sq.side < 2 && !sq.scripted && g.time - (sq.retreatT || -99) > 45 && g.canReinforce(sq)) {
      sq.rally = g.rallyPoint(side, cx, cy); sq.retreatT = g.time; sq.state = 'retreat'; g.emit({ type: 'state', squad: sq, state: 'retreat', x: cx, y: cy }); g.fx.text(cx, cy, 'FALLING BACK', '#c0d0ff'); return;
    }
    const stance = sq.stance || 'assault';
    // player commands: forced move ignores enemies (units still return fire), attack hunts the chosen target
    const mo = sq.order;
    if (mo && mo.manual && sq.manualT > g.time) {
      if (mo.type === 'move') {
        const dist = U.dist(cx, cy, mo.x, mo.y);
        if (dist > 55) { sq.state = 'move'; sq.targetSquad = null; sq.formation = dist > 500 ? 'column' : 'wedge'; sq.hurry = dist > 260; if (!sq.path || sq.repathT <= 0 || !sq.pathTarget || U.dist(sq.pathTarget[0], sq.pathTarget[1], mo.x, mo.y) > 40) this.setPath(sq, mo.x, mo.y, 0); return; }
        sq.order = { type: 'defend', x: mo.x, y: mo.y, face: mo.face, manual: true };
      } else if (mo.type === 'attack') {
        const t = mo.target, live = t && (t.units ? t.alive && t.units.some(u => u.alive) : t.alive);
        if (!live) { sq.focus = null; sq.order = { type: 'defend', x: cx, y: cy, manual: true }; }
        else {
          const tp = t.units ? t.center() : [t.x, t.y]; mo.x = tp[0]; mo.y = tp[1]; sq.focus = t; sq.targetSquad = t.units ? t : null;
          const td = U.dist(cx, cy, tp[0], tp[1]); sq.facing = U.ang(cx, cy, tp[0], tp[1]); sq.state = 'engage';
          this.useAbilities(sq, units, enemiesNear, tp, td, cx, cy);
          const reach = melee ? (t.r || 0) + 10 : rng * 0.85 + (t.isStruct ? t.r : 0);
          if (td > reach) { sq.formation = melee ? 'wedge' : 'line'; sq.hurry = true; const k = Math.max(0, (td - reach * 0.9) / td); this.setPath(sq, cx + (tp[0] - cx) * (melee ? 1 : k), cy + (tp[1] - cy) * (melee ? 1 : k), 0); }
          else { sq.path = null; sq.anchor = [cx, cy]; sq.formation = melee ? 'wedge' : 'line'; }
          return;
        }
      }
    }
    if (enemiesNear.length) {
      // choose target squad by utility
      let best = null, bs = -1e9, bestU = null; const seen = new Set();
      for (const e of enemiesNear) {
        const es = e.squad || e; if (seen.has(es)) continue; seen.add(es);
        const ed = es.def || e.def; const dist = U.dist(cx, cy, e.x, e.y);
        let s = DMG[d.dtype][ed.armor] * 3 - dist / 150;
        if (es.hpFrac) s += (1 - es.hpFrac()) * 1.5;
        if (ed.hero) s += 0.6; if (sq.order && sq.order.point && U.dist(e.x, e.y, sq.order.point.x, sq.order.point.y) < 160) s += 1.2;
        if (es === sq.targetSquad) s += 0.9;
        if (DMG[ed.dtype] && DMG[ed.dtype][d.armor] > 1.2) s += 0.5;
        if (ed.fly && melee && !d.fly) s -= 9; if (ed.fly && !melee) s += 0.4;
        if ((ed.vehicle || ed.walker) && (d.dtype === 'ap' || d.dtype === 'plasma')) s += 1.2;
        if (stance === 'harass' && (ed.role === 'support' || ed.static || ed.range > 270)) s += 1.5;
        if (es.pin === 2 || es.broken) s += 0.5;
        if (s > bs) { bs = s; best = es; bestU = e; }
      }
      sq.targetSquad = best && best.units ? best : null;
      const tgtPos = best && best.units ? best.center() : [bestU.x, bestU.y];
      const tdist = U.dist(cx, cy, tgtPos[0], tgtPos[1]);
      this.useAbilities(sq, units, enemiesNear, tgtPos, tdist, cx, cy);
      if (sq.state === 'reinforce') { sq.facing = U.ang(cx, cy, tgtPos[0], tgtPos[1]); return; }
      const defending = stance === 'hold' || (sq.order && sq.order.type === 'defend');
      // tactical withdrawal
      const breakOff = stance === 'harass' ? 1.15 : 2.4;
      if (!d.fearless && sq.pressure > breakOff && !defending && (hf < 0.7 || stance === 'harass') && !melee) {
        sq.state = 'fallback'; sq.hurry = true; const rp = g.rallyPoint(side, cx, cy); const away = U.ang(tgtPos[0], tgtPos[1], cx, cy); const toR = U.ang(cx, cy, rp[0], rp[1]); const a = away + U.angDiff(away, toR) * 0.5;
        this.setPath(sq, cx + Math.cos(a) * 240, cy + Math.sin(a) * 240, 0); sq.formation = 'line'; sq.facing = U.ang(cx, cy, tgtPos[0], tgtPos[1]); return;
      }
      sq.state = 'engage';
      sq.facing = U.ang(cx, cy, tgtPos[0], tgtPos[1]);
      if (pin === 2) { sq.path = null; return; } // pinned: stay down, return fire
      if (melee) {
        sq.formation = 'wedge'; let tx = tgtPos[0], ty = tgtPos[1];
        if (defending && sq.order && U.dist(tx, ty, sq.order.x, sq.order.y) > 230) { this.setPath(sq, sq.order.x, sq.order.y, 0); return; }
        if ((sq.role === 'flank' || stance === 'flank') && tdist > 180) { const perp = sq.facing + (sq.id % 2 ? 1 : -1) * Math.PI / 2; tx += Math.cos(perp) * 150; ty += Math.sin(perp) * 150; }
        sq.hurry = tdist < 260; this.setPath(sq, tx, ty, 0.2); return;
      }
      sq.formation = 'line';
      if (defending) { // hold ground: fight from the best cover around the order point
        const ax = sq.order ? sq.order.x : cx, ay = sq.order ? sq.order.y : cy;
        if (U.dist(cx, cy, ax, ay) > 150) this.setPath(sq, ax, ay, 0.2);
        else if (!sq.coverT || g.time - sq.coverT > 7) { const cov = this.findCover(sq, ax, ay, 5, tgtPos, false); sq.coverT = g.time; if (cov && U.dist(cov[0], cov[1], cx, cy) > 30) this.setPath(sq, cov[0], cov[1], 0); }
        return;
      }
      if ((sq.role === 'flank' || stance === 'flank') && !d.static) {
        // swing wide: aim for a firing position on the enemy's side or rear
        const ef = best && best.facing !== undefined ? best.facing : sq.facing + Math.PI; const sideSign = (sq.flankSign = sq.flankSign || (U.angDiff(ef, U.ang(tgtPos[0], tgtPos[1], cx, cy)) > 0 ? 1 : -1));
        const fa = ef + sideSign * (Math.PI * 0.62); let tx = tgtPos[0] + Math.cos(fa) * rng * 0.8, ty = tgtPos[1] + Math.sin(fa) * rng * 0.8;
        if (U.dist(cx, cy, tx, ty) > 70) { [tx, ty] = g.world.nearestWalkable(tx, ty, units[0].mode, 6); sq.hurry = true; this.setPath(sq, tx, ty, 1.4); return; }
      }
      if (tdist > rng * 0.95) {
        let tx = tgtPos[0] - Math.cos(sq.facing) * rng * 0.8, ty = tgtPos[1] - Math.sin(sq.facing) * rng * 0.8;
        const cov = this.findCover(sq, tx, ty, 5, tgtPos, true); if (cov) { tx = cov[0]; ty = cov[1]; }
        this.setPath(sq, tx, ty, 0.4);
        // bounding overwatch: when already taking fire, half the squad covers while the other half moves
        if (units.length >= 4 && g.time - (sq.lastHitT || -9) < 3 && tdist < rng * 1.6 && g.time > sq.boundT) { sq.boundT = g.time + 1.4; sq.boundPhase ^= 1; units.forEach((u, i) => { if ((i & 1) === sq.boundPhase) u.holdT = 1.3; }); }
        sq.hurry = g.time - (sq.lastHitT || -9) < 3;
      } else {
        // in range: fight from cover; relocate if caught in the open or flanked
        const exposed = units.reduce((n, u) => n + (u.cover < 0.25 ? 1 : 0), 0) * 2 > units.length;
        if (exposed && !d.vehicle && !d.fly && (!sq.coverT || g.time - sq.coverT > 6)) {
          const cov = this.findCover(sq, cx, cy, 4, tgtPos, true); sq.coverT = g.time; if (cov) { sq.hurry = true; this.setPath(sq, cov[0], cov[1], 0); return; }
        }
        if (!sq.path || sq.pathI >= sq.path.length) sq.anchor = [cx, cy];
        if (sq.pressure < 0.6 && stance === 'assault' && (sq.role === 'assault' || sq.role === 'heavy' || sq.role === 'line') && tdist > rng * 0.55) this.setPath(sq, cx + Math.cos(sq.facing) * 60, cy + Math.sin(sq.facing) * 60, 0);
      }
      return;
    }
    sq.targetSquad = null; sq.flankSign = 0;
    if (sq.state === 'reinforce') return;
    this.useAbilities(sq, units, enemiesNear, null, 1e9, cx, cy);
    const o = sq.order; if (!o) { sq.state = 'idle'; return; }
    sq.state = 'move';
    const tx = o.x, ty = o.y; const dist = U.dist(cx, cy, tx, ty);
    if (dist < 70) {
      sq.state = 'hold'; sq.formation = (o.type === 'defend' || o.type === 'capture' || o.type === 'wait') ? 'ring' : 'line';
      sq.anchor = [tx, ty]; if (o.face !== undefined) sq.facing = o.face; else sq.facing = side === 1 ? Math.PI : 0;
      return;
    }
    sq.formation = dist > 500 ? 'column' : 'wedge';
    const thrW = (sq.role === 'flank' || stance === 'flank' || stance === 'harass') ? 2.4 : sq.role === 'heavy' ? 0.1 : 0.6;
    if (!sq.path || sq.repathT <= 0 || !sq.pathTarget || U.dist(sq.pathTarget[0], sq.pathTarget[1], tx, ty) > 60) this.setPath(sq, tx, ty, thrW);
  },
  useAbilities(sq, units, enemies, tgtPos, tdist, cx, cy) {
    const g = sq.g, d = sq.def, S = g.sides[sq.side]; if (!sq.abil.length || g.over) return;
    if (S && S.ai && S.diff === 'easy' && Math.random() < 0.6) return;
    if (units.some(u => u.possessed)) return; // the player decides for a possessed squad
    for (let i = 0; i < sq.abil.length; i++) {
      const a = sq.abil[i]; if (a.cd > 0) continue; const A = ABILITIES[a.id]; let go = false, tx = tgtPos ? tgtPos[0] : cx, ty = tgtPos ? tgtPos[1] : cy;
      const clusterAt = (r) => { let b = null, bn = 0; for (const e of enemies) { let n = 0; for (const o of enemies) if (U.dist(e.x, e.y, o.x, o.y) < r) n++; if (n > bn) { bn = n; b = e; } } return [b, bn]; };
      switch (a.id) {
        case 'grenade': case 'incendiary': case 'mindshock': case 'bombrun': {
          if (!enemies.length) break; const [b, n] = clusterAt(46); if (!b || b.def.fly && a.id !== 'mindshock') break; const dd = U.dist(cx, cy, b.x, b.y);
          if (dd > 60 && dd < A.range && (n >= 3 || b.cover >= 0.3 || b.def.hero || a.id === 'bombrun' && n >= 2) && !g.friendsNear(sq.side, b.x, b.y, 50)) { go = true; tx = b.x; ty = b.y; } break; }
        case 'barrage': case 'overcharge': go = sq.state === 'engage' && tdist < d.range * 1.05; break;
        case 'snipe': go = sq.state === 'engage' && tdist < d.range * 1.1; break;
        case 'smoke': if (tgtPos && (sq.pin >= 1 || sq.pressure > 1.3) && tdist > 120) { go = true; tx = cx + (tgtPos[0] - cx) * 0.4; ty = cy + (tgtPos[1] - cy) * 0.4; } break;
        case 'sprint': go = sq.state === 'retreat' || sq.state === 'fallback' || (tgtPos && tdist > 150 && tdist < 420 && sq.state === 'engage'); break;
        case 'leap': if (tgtPos && tdist > 90 && tdist < A.range && sq.state === 'engage') { const b = enemies.find(e => !e.def.fly && U.dist(cx, cy, e.x, e.y) < A.range && U.dist(cx, cy, e.x, e.y) > 80); if (b) { go = true; tx = b.x; ty = b.y; } } break;
        case 'brace': go = sq.state === 'engage' && g.time - (sq.lastHitT || -9) < 1.5 && sq.hpFrac() < 0.85; break;
        case 'warcry': go = sq.state === 'engage' && g.squadsNear(cx, cy, 220).filter(s => s.side === sq.side && s.state === 'engage').length >= 2; break;
        case 'mend': { let n = 0; for (const u of g.queryAll(cx, cy, 180)) if (u.side === sq.side && u.hp < u.maxHp * 0.65 && !u.def.vehicle) n++; go = n >= 3; break; }
        case 'cleave': case 'stomp': { let n = 0; const r = a.id === 'stomp' ? 80 : 56; for (const e of enemies) if (!e.def.fly && U.dist(cx, cy, e.x, e.y) < r) n++; go = n >= 2; break; }
      }
      if (go) g.useAbility(sq, i, tx, ty);
    }
  },
  setPath(sq, tx, ty, threatW) {
    const g = sq.g; if (sq.pathTarget && U.dist(sq.pathTarget[0], sq.pathTarget[1], tx, ty) < 30 && sq.repathT > 0 && sq.path) return;
    if (g.pathBudget <= 0 && sq.path) return; g.pathBudget--;
    const L = sq.leader; if (!L) return;
    sq.path = g.world.findPath(L.x, L.y, tx, ty, { mode: L.mode, threat: g.world.threat[sq.side], threatW, heavy: sq.def.vehicle, preferCover: sq.state === 'engage' });
    sq.pathI = 0; sq.pathTarget = [tx, ty]; sq.repathT = 3 + Math.random() * 2;
  },
  // best cover cell near (x,y) against a threat at tgt; inRange: must be able to shoot the threat from there
  findCover(sq, x, y, rad, tgt, inRange) {
    const g = sq.g, W = g.world; let best = null, bs = 0.15;
    const cx0 = Math.floor(x / CELL), cy0 = Math.floor(y / CELL); const rng = sq.def.range * 1.02;
    for (let dy = -rad; dy <= rad; dy++) for (let dx = -rad; dx <= rad; dx++) {
      const cx = cx0 + dx, cy = cy0 + dy; if (!W.inb(cx, cy) || !W.walkable(cx, cy, 0)) continue;
      const px = cx * CELL + CELL / 2, py = cy * CELL + CELL / 2;
      const c = tgt ? W.coverFrom(px, py, tgt[0], tgt[1]) : { v: TP[W.t[cy * W.W + cx]][1] }; if (c.v < 0.2) continue;
      if (tgt && inRange) { const dd = U.dist(px, py, tgt[0], tgt[1]); if (dd > rng || (sq.def.minRange && dd < sq.def.minRange)) continue; if (c.kind !== 'garrison' && !W.los(px, py, tgt[0], tgt[1])) continue; }
      const s = c.v * 2 + W.elev[cy * W.W + cx] * 0.12 - Math.hypot(dx, dy) * 0.09; if (s > bs) { bs = s; best = [px, py]; }
    }
    return best;
  },
  // per-tick movement: advance anchor along path, assign formation slots
  move(sq, dt) {
    const g = sq.g, units = sq.units.filter(u => u.alive); if (!units.length) return;
    sq.repathT -= dt; for (const a of sq.abil) a.cd -= dt;
    const L = units[0];
    if (sq.path && sq.pathI < sq.path.length) {
      const p = sq.path[sq.pathI]; const ax = sq.anchor[0], ay = sq.anchor[1];
      const dd = U.dist(ax, ay, p[0], p[1]);
      let lag = 0; for (const u of units) lag = Math.max(lag, U.dist(u.x, u.y, ax, ay)); const spd = L.def.speed * (sq.hurry ? 1.1 : 0.8) * g.world.speedAt(ax, ay, L.mode) * (lag > 110 ? 0.3 : lag > 60 ? 0.75 : 1.0);
      if (dd < 8) sq.pathI++; else { const k = Math.min(1, spd * dt / dd); sq.anchor = [ax + (p[0] - ax) * k, ay + (p[1] - ay) * k]; if (dd > 20 && sq.state !== 'engage') sq.facing = U.ang(ax, ay, p[0], p[1]); }
    }
    const n = units.length, sp = Math.max(24, sq.def.size * 3.2), f = sq.facing, cf = Math.cos(f), sf = Math.sin(f);
    const W = g.world; const still = !sq.path || sq.pathI >= sq.path.length; const wantCover = still && (sq.state === 'hold' || sq.state === 'engage' || sq.state === 'reinforce') && !sq.def.vehicle && !sq.def.fly && sq.def.range >= 45;
    const tgt = sq.targetSquad ? sq.targetSquad.center() : [sq.anchor[0] + cf * 300, sq.anchor[1] + sf * 300];
    const taken = wantCover ? new Set() : null;
    for (let i = 0; i < n; i++) {
      const u = units[i]; let ox = 0, oy = 0;
      switch (sq.formation) {
        case 'line': ox = (i % 2 ? -8 : 0); oy = (i - (n - 1) / 2) * sp; break;
        case 'wedge': { const r = Math.ceil(i / 2), s = i % 2 ? 1 : -1; ox = -r * sp * 0.8; oy = s * r * sp * 0.7; break; }
        case 'column': ox = -Math.floor(i / 2) * sp * 0.9; oy = (i % 2 ? 0.5 : -0.5) * sp * 0.8; break;
        case 'ring': { const a = i / n * Math.PI * 2 + sq.id; const rr = n > 1 ? 26 + n * 4 : 0; ox = Math.cos(a) * rr; oy = Math.sin(a) * rr; break; }
      }
      let gx = sq.anchor[0] + ox * cf - oy * sf, gy = sq.anchor[1] + ox * sf + oy * cf;
      if (wantCover) { // each soldier takes the best cover within a few steps of the slot, facing the threat
        if (!u.coverSlot || g.time - (u.coverSlotT || 0) > 4 || U.dist(u.coverSlot[0], u.coverSlot[1], gx, gy) > 70) { u.coverSlotT = g.time + (u.id % 7) * 0.1; u.coverSlot = SquadAI.findCover(sq, gx, gy, 2, tgt, false); if (u.coverSlot) u.coverSlot = W.snapCover(u.coverSlot[0], u.coverSlot[1], u.id); }
        if (u.coverSlot) { const key = (u.coverSlot[0] | 0) * 4096 + (u.coverSlot[1] | 0); if (!taken.has(key)) { taken.add(key); gx = u.coverSlot[0]; gy = u.coverSlot[1]; } }
      } else u.coverSlot = null;
      if (!W.walkAt(gx, gy, u.mode)) [gx, gy] = W.nearestWalkable(gx, gy, u.mode, 3);
      u.goal = [gx, gy];
    }
  }
};

class Commander {
  constructor(g, side, ai, difficulty = 'normal') {
    this.g = g; this.side = side; this.ai = ai; this.diff = difficulty; this.t = 0; this.buyT = 2; this.powerT = 10; this.laneT = 8; this.doctrine = 'balanced'; this.focus = null; this.saving = null;
  }
  update(dt) {
    this.t -= dt; this.buyT -= dt; this.powerT -= dt; this.laneT -= dt;
    if (this.t <= 0) { this.t = 1.5; this.assign(); }
    if (this.ai) {
      if (this.buyT <= 0) { this.buyT = { easy: 4, normal: 2.2, hard: 1.4, brutal: 0.9 }[this.diff] || 2; this.purchase(); this.research(); }
      if (this.powerT <= 0) { this.powerT = { easy: 12, normal: 6, hard: 3, brutal: 2 }[this.diff] || 6; this.usePowers(); }
      if (this.laneT <= 0) { this.laneT = 9; this.rebalance(); }
    }
  }
  // lane objectives ordered from our side toward the enemy
  laneObjs(li) { const g = this.g; const ids = g.lanes[li].objs; const arr = ids.map(i => g.objectives[i]); return this.side === 0 ? arr : arr.slice().reverse(); }
  laneNeed(li) { const g = this.g, L = g.lanes[li], me = this.side, en = me ? 0 : 1; const objs = this.laneObjs(li); let owned = 0; for (const o of objs) if (o.owner === me) owned++; return (L.power[en] - L.power[me]) / 300 + (objs.length - owned) * 0.35 + (L.threatHQ && L.threatHQ[me] ? 3 : 0); }
  assign() {
    const g = this.g, side = this.side, eside = side ? 0 : 1;
    const squads = g.squads.filter(s => s.side === side && s.alive && !s.broken);
    if (!squads.length) return;
    const myhq = g.hq[side], ehq = g.hq[eside];
    const hqThreat = myhq.alive ? g.queryEnemies(side, myhq.x, myhq.y, 520).length : 0;
    let defenders = hqThreat > 2 ? Math.ceil(hqThreat / 3) + 1 : 0;
    const byDist = hqThreat > 2 ? squads.slice().sort((a, b) => { const A = a.center(), B = b.center(); return U.dist(A[0], A[1], myhq.x, myhq.y) - U.dist(B[0], B[1], myhq.x, myhq.y); }) : null;
    const defSet = new Set(); if (byDist) for (const s of byDist) { if (defenders-- <= 0) break; if (s.stance !== 'harass') defSet.add(s); }
    for (const sq of squads) {
      if (sq.scripted || sq.manualT > g.time || sq.state === 'retreat' || sq.state === 'reinforce') continue;
      if (sq.lane < 0 || sq.lane >= g.lanes.length) sq.lane = g.nearestLane(...sq.center());
      if (!sq.stance) sq.stance = sq.role === 'flank' ? 'flank' : 'assault';
      const [cx, cy] = sq.center();
      if (defSet.has(sq)) { sq.order = { type: 'defend', x: myhq.x + (side ? -130 : 130), y: myhq.y + ((sq.id * 37) % 5 - 2) * 30, ref: myhq }; continue; }
      if (sq.state === 'engage' && sq.order) continue;
      const objs = this.laneObjs(sq.lane); let nextI = objs.findIndex(o => o.owner !== side); const next = nextI >= 0 ? objs[nextI] : null; const front = nextI > 0 ? objs[nextI - 1] : nextI < 0 ? objs[objs.length - 1] : null;
      const j = (sq.id % 5 - 2) * 18, jy = ((sq.id * 37) % 5 - 2) * 18;
      const hqPt = { x: ehq.x + (eside ? -150 : 150), y: ehq.y + (sq.lane - 1) * 110, hq: true };
      const noHQ = g.mission && g.mission.noHQAttack && side === 0;
      let o = null, type = 'capture';
      if (sq.role === 'support' || sq.role === 'hero') { // escort the strongest squad in the lane
        let best = null, bp = 0; for (const s of squads) if (s !== sq && s.lane === sq.lane && s.role !== 'support' && s.role !== 'hero' && s.stance !== 'hold') { const p = s.power(); if (p > bp) { bp = p; best = s; } }
        if (best && best.order) { const [bx, by] = best.center(); sq.order = { type: 'escort', x: bx - (side ? -50 : 50), y: by, ref: best.order.ref, point: best.order.point }; continue; }
      }
      switch (sq.stance) {
        case 'hold': if (front) { o = front; type = 'defend'; } else if (next && next.owner === -1) { o = next; } else { o = { x: myhq.x + (side ? -260 : 260), y: g.lanes[sq.lane].pts[side ? g.lanes[sq.lane].pts.length - 1 : 0][1] }; type = 'defend'; } break;
        case 'harass': { let best = null, bs = -1e9; for (const ob of g.objectives) { if (ob.owner === side) continue; const thr = g.world.threatAt(side, ob.x, ob.y); const depth = side === 0 ? ob.x : g.world.pw - ob.x; let s = -thr * 0.8 - U.dist(cx, cy, ob.x, ob.y) / 500 + (ob.owner === eside ? 2 : 1) + depth / 1500 + (sq.order && sq.order.ref === ob ? 1 : 0); if (s > bs) { bs = s; best = ob; } } o = best || next || hqPt; break; }
        default: { // assault / flank: push the lane, but gather at the forward point before attacking a defended one
          if (!next) { if (noHQ) { o = front; type = 'defend'; } else { o = hqPt; type = 'attack'; } break; }
          const L = g.lanes[sq.lane]; const thr = g.world.threatAt(side, next.x, next.y);
          const weak = L.power[side] < L.power[eside] * 0.6 && thr > 4 && next.owner === eside;
          if (weak && front && this.doctrine !== 'assault' && !(g.escalation >= 2)) { if (!sq.waitT) sq.waitT = g.time; if (g.time - sq.waitT < 25) { o = front; type = 'wait'; break; } } else sq.waitT = 0;
          o = next; if (this.doctrine === 'defend' && front && next.owner === eside && L.power[side] < L.power[eside] * 1.2) { o = front; type = 'defend'; }
        }
      }
      if (!o) continue;
      sq.order = { type, x: o.x + j, y: o.y + jy, point: o.hq ? null : (o.id !== undefined ? o : null), ref: o };
    }
  }
  // move a squad from the safest lane to the one in most need (AI only)
  rebalance() {
    const g = this.g; if (g.lanes.length < 2) return; const need = g.lanes.map((_, i) => this.laneNeed(i)); let hi = 0, lo = 0; need.forEach((v, i) => { if (v > need[hi]) hi = i; if (v < need[lo]) lo = i; });
    if (need[hi] - need[lo] < 1.6) return;
    const cand = g.squads.filter(s => s.side === this.side && s.alive && s.lane === lo && s.state !== 'engage' && !s.scripted && s.stance !== 'hold'); if (cand.length > 1) { const s = cand[0]; s.lane = hi; s.order = null; s.waitT = 0; }
  }
  enemyArmorMix() {
    const m = { light: 0, medium: 0, heavy: 0, ethereal: 0 }; let t = 0, air = 0;
    for (const s of this.g.squads) if (s.side !== this.side && s.side !== 2 && s.alive) { const w = s.def.cost; m[s.def.armor] += w; t += w; if (s.def.fly) air += w; }
    this.enemyAir = t ? air / t : 0;
    if (t === 0) return { light: 0.6, medium: 0.25, heavy: 0.1, ethereal: 0.05 };
    for (const k in m) m[k] /= t; return m;
  }
  purchase() {
    const g = this.g, S = g.sides[this.side]; const F = FACTIONS[S.faction]; if (g.over) return;
    const avail = F.units.filter(u => g.unlocked(this.side, u) && S.pop + u.pop <= S.popCap);
    if (!avail.length || g.squads.filter(s => s.side === this.side && s.alive).length >= g.squadCap) return;
    const mix = this.enemyArmorMix();
    const mine = {}; let myN = 0; for (const s of g.squads) if (s.side === this.side && s.alive) { mine[s.def.role] = (mine[s.def.role] || 0) + 1; mine['id:' + s.def.id] = (mine['id:' + s.def.id] || 0) + 1; myN++; }
    let best = null, bs = -1e9;
    for (const u of avail) {
      let v = 0; for (const k in mix) v += mix[k] * DMG[u.dtype][k]; v *= 3;
      v += { line: 1.3, assault: 1.1, flank: 0.9, heavy: 1.6, hero: 1.4, support: 0.8 }[u.role] || 1;
      v -= (mine[u.role] || 0) * (u.role === 'hero' ? 4 : u.role === 'heavy' ? 0.8 : 0.4) + (mine['id:' + u.id] || 0) * 0.35;
      if (u.hero && g.squads.some(s => s.side === this.side && s.alive && s.def === u)) v -= 10;
      if (this.enemyAir > 0.25 && u.range < 45 && !u.fly) v -= 1.5;
      if (myN < 3 && u.tier > 1 && u.role !== 'line') v -= 1;
      v += u.tier * 0.45 + Math.random() * 1.3;
      if (v > bs) { bs = v; best = u; }
    }
    if (!best) return;
    const order = this.pickLaneStance(best);
    if (S.req >= best.cost) { g.buy(this.side, best, order); return; }
    const wait = best.cost - S.req; const inc = Math.max(1, S.income || 5);
    if (wait / inc > 14 || myN < 3) { const cheap = avail.filter(u => u.cost <= S.req && u.role !== 'hero'); if (cheap.length && Math.random() < 0.7) { const c = U.pick(cheap); g.buy(this.side, c, this.pickLaneStance(c)); } }
  }
  pickLaneStance(u) {
    const g = this.g; let lane = 0, bv = -1e9; for (let i = 0; i < g.lanes.length; i++) { let v = this.laneNeed(i) + Math.random() * 1.2; if (this.focus && this.focus.lane === i) v += 3; if (v > bv) { bv = v; lane = i; } }
    const L = g.lanes[lane], me = this.side, en = me ? 0 : 1; const losing = L.power[me] < L.power[en] * 0.7;
    let stance = 'assault';
    if (u.role === 'flank') stance = Math.random() < 0.35 ? 'harass' : 'flank';
    else if (u.static || (losing && u.role === 'line' && Math.random() < 0.5) || this.doctrine === 'defend' && Math.random() < 0.5) stance = 'hold';
    if (this.doctrine === 'assault' && stance === 'hold') stance = 'assault';
    if (g.escalation >= 2 && stance === 'hold') stance = 'assault';
    return { lane, stance };
  }
  research() {
    const g = this.g, S = g.sides[this.side]; if (S.researching) return;
    const order = [['eco', 50], ['t2', 95], ['fort', 170], ['weap', 250], ['t3', 300], ['log', 340], ['arm', 380]];
    const k = { easy: 1.6, normal: 1, hard: 0.7, brutal: 0.5 }[this.diff] || 1;
    for (const [id, tm] of order) { if (S.done[id]) continue; const R = RESEARCH.find(r => r.id === id); if (!R || (R.req && !S.done[R.req])) continue; if (g.time < tm * k) break; if (S.req >= R.cost + 60) g.startResearch(this.side, id); break; }
  }
  usePowers() {
    const g = this.g, S = g.sides[this.side], F = FACTIONS[S.faction];
    F.powers.forEach((P, i) => {
      if (S.cp < P.cost || S.pcd[i] > 0) return;
      if (['rally', 'veil', 'frenzy', 'mitosis'].includes(P.id)) {
        let best = null, bn = 0; for (const s of g.squads) if (s.side === this.side && s.alive && s.state === 'engage') { const [x, y] = s.center(); const n = g.squadsNear(x, y, P.radius).filter(o => o.side === this.side).length + (s.pin ? 1 : 0); if (n > bn) { bn = n; best = [x, y]; } }
        if (best && (bn >= 2 || P.id === 'mitosis')) g.usePower(this.side, i, best[0], best[1]);
      } else {
        let best = null, bv = 0; for (const s of g.squads) if (s.side !== this.side && s.side !== 2 && s.alive) { const [x, y] = s.center(); let v = 0; for (const o of g.squadsNear(x, y, P.radius)) if (o.side !== this.side) v += o.power(); else v -= o.power() * 0.5; if (v > bv) { bv = v; best = [x, y]; } }
        if (!best) for (const st of g.structs) if (st.alive && st.side !== this.side && st.side < 2 && st.kind !== 'hq' && g.queryAll(st.x, st.y, 300).some(u => u.side === this.side)) { best = [st.x, st.y]; bv = 230; }
        if (best && bv > 220) g.usePower(this.side, i, best[0], best[1]);
      }
    });
  }
}
