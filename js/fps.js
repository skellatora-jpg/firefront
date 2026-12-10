// ---------- First-person possession: raycaster on the nav grid with billboarded Blender sprites ----------
'use strict';
const FPS = (() => {
  let g = null, u = null, active = false;
  let yaw = 0, pitch = 0, bob = 0, recoil = 0, hurt = 0, lastHp = 0, fireHeld = false, keys = {}, buf = null, bctx = null, img = null, zbuf = null;
  let ground = null, gW = 0, gH = 0, groundT = 0, fogRGB = [0, 0, 0], skyTop = '#000', skyBot = '#000', wallRGB = [120, 120, 120];
  const RW = 400, FOV = 1.15; let RH = 225, focal = 0;
  const GS = 2; // ground sample downscale
  const WALL_H = 70;
  function eyeZ() { const d = u.def; const base = d.vehicle ? 46 : d.walker ? 70 : Math.max(26, u.spr.oy * u.spr.s * 0.86); const t = g.world.type(u.x, u.y); return base + (u.z || 0) - (t === T.TRENCH && !d.vehicle ? 12 : 0) + Math.sin(bob * 2) * (u.moving ? 1.6 : 0.3); }
  function enter(game, unit) {
    if (!unit || !unit.alive || unit.isStruct) return false;
    g = game; u = unit; active = true; u.possessed = true; lastHp = u.hp; hurt = 0;
    yaw = u.face > 0 ? 0 : Math.PI; pitch = 0; keys = {};
    const B = g.world.biome; fogRGB = U.hex2rgb(U.mix(B.g2, B.light, 0.35)); skyTop = U.shade(B.g2, -0.5); skyBot = U.mix(B.light, B.g1, 0.4); wallRGB = U.hex2rgb(B.wall);
    refreshGround(); resize();
    const cv = g.canvas; try { cv.requestPointerLock(); } catch (e) { }
    g.ui.toast(`Possessing ${u.def.name}. WASD to move, mouse to aim, click to fire, Shift to sprint, Esc or right-click to leave.`);
    Audio.play('teleport', u.x, u.y, 0.6);
    return true;
  }
  function exit(reason) {
    if (!active) return; active = false; if (u) { u.possessed = false; u.goal = null; }
    try { document.exitPointerLock(); } catch (e) { }
    if (reason && g) g.ui.toast(reason);
    if (g && u) { g.cam.x = u.x; g.cam.y = u.y; }
    u = null; keys = {}; fireHeld = false;
  }
  function refreshGround() {
    const src = g.world.ground; gW = Math.ceil(src.width / GS); gH = Math.ceil(src.height / GS);
    const cv = U.canvas(gW, gH), c = cv.getContext('2d'); c.drawImage(src, 0, 0, gW, gH);
    ground = c.getImageData(0, 0, gW, gH).data; groundT = 5;
  }
  function resize() { const cv = g.canvas; RH = Math.round(RW * cv.height / cv.width); buf = U.canvas(RW, RH); bctx = buf.getContext('2d'); img = bctx.createImageData(RW, RH); zbuf = new Float32Array(RW); focal = RW / 2 / Math.tan(FOV / 2); }
  // ---- input ----
  function onKey(e, down) { if (!active) return false; const k = e.key.toLowerCase(); keys[k] = down; if (down && (k === 'escape' || k === 'q')) { exit('You left the soldier.'); return true; } return ['w', 'a', 's', 'd', ' ', 'shift', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k); }
  function onMouseMove(e) { if (!active) return; if (document.pointerLockElement) { yaw += e.movementX * 0.0028 * (g.settings.sens || 1); pitch = U.clamp(pitch - e.movementY * 0.6, -RH * 0.6, RH * 0.6); } }
  function onMouse(e, down) { if (!active) return false; if (e.button === 2 && down) { exit('You left the soldier.'); return true; } if (e.button === 0) { fireHeld = down; if (down && !document.pointerLockElement) try { g.canvas.requestPointerLock(); } catch (er) { } } return true; }
  // ---- simulation (called from Unit.update while possessed) ----
  function controlUnit(un, dt) {
    if (un !== u) return;
    const d = u.def, W = g.world;
    if (!document.pointerLockElement) { // keyboard turn fallback
      if (keys['arrowleft']) yaw -= 2.2 * dt; if (keys['arrowright']) yaw += 2.2 * dt;
    }
    let f = 0, s = 0; if (keys['w'] || keys['arrowup']) f++; if (keys['s'] || keys['arrowdown']) f--; if (keys['d']) s++; if (keys['a']) s--;
    const spd = u.speed() * (keys['shift'] ? 1.45 : 1) * (d.static ? 0.25 : 1);
    let mx = (Math.cos(yaw) * f - Math.sin(yaw) * s), my = (Math.sin(yaw) * f + Math.cos(yaw) * s); const ml = Math.hypot(mx, my);
    if (ml > 0) { mx = mx / ml * spd; my = my / ml * spd; }
    const nx = u.x + mx * dt, ny = u.y + my * dt;
    if (u.mode === 1 || W.walkAt(nx, ny, u.mode)) { u.x = nx; u.y = ny; } else if (W.walkAt(nx, u.y, u.mode)) u.x = nx; else if (W.walkAt(u.x, ny, u.mode)) u.y = ny;
    u.x = U.clamp(u.x, 10, W.pw - 10); u.y = U.clamp(u.y, 10, W.ph - 10);
    u.moving = ml > 0; if (u.moving) { u.walkT += dt * spd / (Sprites.WPPM * 0.19); bob += dt * spd / 18; }
    u.face = Math.cos(yaw) >= 0 ? 1 : -1;
    recoil = Math.max(0, recoil - dt * 6);
    if (u.hp < lastHp) hurt = Math.min(1, hurt + (lastHp - u.hp) / u.maxHp * 3); lastHp = u.hp; hurt = Math.max(0, hurt - dt * 0.8);
    groundT -= dt; if (groundT <= 0) refreshGround();
    if (fireHeld && u.cd <= 0) shoot();
  }
  function aimTarget() {
    const d = u.def; const range = d.range + 30; let best = null, bs = 1e9; const ca = Math.cos(yaw), sa = Math.sin(yaw);
    const cand = g.queryEnemies(u.side, u.x, u.y, range + 40).concat(g.structs.filter(s => s.alive && s.side !== u.side && U.dist(u.x, u.y, s.x, s.y) < range + s.r));
    for (const e of cand) {
      if (!e.alive) continue; const dx = e.x - u.x, dy = e.y - u.y; const depth = dx * ca + dy * sa; if (depth < 4) continue;
      const lat = -dx * sa + dy * ca; const ang = Math.abs(Math.atan2(lat, depth)); const tol = Math.atan2((e.r || 8) + 6, depth) + 0.035;
      if (ang > tol) continue; if (depth > range + (e.r || 0)) continue;
      if (!e.isStruct && d.range > 45 && !PROJ[d.proj].arc && !g.world.los(u.x, u.y - 8, e.x, e.y - 8)) continue;
      const s2 = ang * 400 + depth * 0.2; if (s2 < bs) { bs = s2; best = e; }
    }
    return best;
  }
  function shoot() {
    const d = u.def; let tr = aimTarget();
    if (!tr) { // fire at a point straight ahead
      if (d.range < 45) { u.cd = d.rof; u.atkT = 0.42; Audio.play(d.snd || 'blade', u.x, u.y, 0.6); recoil = 0.6; return; }
      let rr = d.range; for (let t = 10; t < d.range; t += 8) { const px = u.x + Math.cos(yaw) * t, py = u.y + Math.sin(yaw) * t; if (TP[g.world.type(px, py)][3]) { rr = t; break; } }
      tr = { fake: true, alive: true, x: u.x + Math.cos(yaw) * rr, y: u.y + Math.sin(yaw) * rr, z: 0, r: 0, def: { armor: 'light' }, fx: {} };
    }
    const save = d.acc; const dd = { ...d, acc: Math.min(0.98, d.acc + 0.25), dmg: d.dmg * 1.2 };
    u.fire(tr, dd); recoil = 1; u.face = Math.cos(yaw) >= 0 ? 1 : -1;
  }
  // ---- rendering ----
  function render(c, cw, ch) {
    if (!u) return; if (buf.width !== RW || Math.abs(RH - Math.round(RW * ch / cw)) > 1) resize();
    const W = g.world, data = img.data, ex = u.x, ey = u.y, ez = eyeZ();
    const hor = RH / 2 + pitch + recoil * 3; const ca = Math.cos(yaw), sa = Math.sin(yaw); const half = Math.tan(FOV / 2);
    const sky0 = U.hex2rgb(skyTop), sky1 = U.hex2rgb(skyBot); const maxD = 1400;
    const light = g.lightLevel ? g.lightLevel() : 1;
    // floor + sky
    for (let y = 0; y < RH; y++) {
      const row = y - hor;
      if (row <= 0.5) { const t = U.clamp(y / Math.max(1, hor), 0, 1); const r = U.lerp(sky0[0], sky1[0], t), gg = U.lerp(sky0[1], sky1[1], t), b = U.lerp(sky0[2], sky1[2], t); for (let x = 0; x < RW; x++) { const k = (y * RW + x) * 4; data[k] = r; data[k + 1] = gg; data[k + 2] = b; data[k + 3] = 255; } continue; }
      const dist = ez * focal / row; const fog = U.clamp(dist / maxD, 0, 1); const sh = light * (1 - fog * 0.2);
      const lx = ca + sa * half, ly = sa - ca * half, rx = ca - sa * half, ry = sa + ca * half; // left/right ray dirs scaled
      let wx = ex + lx * dist, wy = ey + ly * dist; const stx = (rx - lx) * dist / RW, sty = (ry - ly) * dist / RW;
      for (let x = 0; x < RW; x++, wx += stx, wy += sty) {
        const k = (y * RW + x) * 4; let gx = (wx / GS) | 0, gy = (wy / GS) | 0; let r, gg, b;
        if (gx < 0 || gy < 0 || gx >= gW || gy >= gH) { r = fogRGB[0] * 0.7; gg = fogRGB[1] * 0.7; b = fogRGB[2] * 0.7; }
        else { const q = (gy * gW + gx) * 4; r = ground[q] * sh; gg = ground[q + 1] * sh; b = ground[q + 2] * sh; }
        data[k] = r + (fogRGB[0] - r) * fog; data[k + 1] = gg + (fogRGB[1] - gg) * fog; data[k + 2] = b + (fogRGB[2] - b) * fog; data[k + 3] = 255;
      }
    }
    // walls (DDA on grid)
    for (let x = 0; x < RW; x++) {
      const cam = (2 * x / RW - 1) * half; const dx = ca - sa * cam, dy = sa + ca * cam;
      let mapX = Math.floor(ex / CELL), mapY = Math.floor(ey / CELL); const ddx = Math.abs(1 / dx) * CELL, ddy = Math.abs(1 / dy) * CELL;
      const stepX = dx < 0 ? -1 : 1, stepY = dy < 0 ? -1 : 1; let sdx = dx < 0 ? (ex / CELL - mapX) * ddx : (mapX + 1 - ex / CELL) * ddx, sdy = dy < 0 ? (ey / CELL - mapY) * ddy : (mapY + 1 - ey / CELL) * ddy;
      let hit = 0, side = 0, dist = maxD, n = 0;
      while (n++ < 90) { if (sdx < sdy) { sdx += ddx; mapX += stepX; side = 0; } else { sdy += ddy; mapY += stepY; side = 1; } if (!W.inb(mapX, mapY)) { break; } const t = W.t[mapY * W.W + mapX]; if (TP[t][3]) { hit = t; break; } }
      if (hit) dist = side === 0 ? sdx - ddx : sdy - ddy;
      zbuf[x] = dist;
      if (!hit || dist > maxD) continue;
      const hgt = hit === T.WALL ? WALL_H : 40; const top = Math.floor(hor - (hgt - ez) * focal / dist), bot = Math.floor(hor + ez * focal / dist);
      let wxh = side === 0 ? ey + dist * dy : ex + dist * dx; wxh = ((wxh % CELL) + CELL) % CELL;
      const fog = U.clamp(dist / maxD, 0, 1); const sh = light * (side ? 0.78 : 1) * (1 - fog * 0.3);
      const y0 = Math.max(0, top), y1 = Math.min(RH - 1, bot);
      for (let y = y0; y <= y1; y++) {
        const ty = (y - top) / Math.max(1, bot - top) * hgt; const brick = ((Math.floor(ty / 9) % 2 ? wxh + 6 : wxh) % 12 < 1 || ty % 9 < 1) ? 0.72 : 1;
        const grime = 0.85 + 0.15 * ((ty / hgt)); const s = sh * brick * grime;
        const k = (y * RW + x) * 4; const r = wallRGB[0] * s, gg = wallRGB[1] * s, b = wallRGB[2] * s;
        data[k] = r + (fogRGB[0] - r) * fog; data[k + 1] = gg + (fogRGB[1] - gg) * fog; data[k + 2] = b + (fogRGB[2] - b) * fog;
      }
    }
    bctx.putImageData(img, 0, 0);
    c.imageSmoothingEnabled = true; c.drawImage(buf, 0, 0, cw, ch);
    const K = cw / RW;
    // ---- billboards ----
    const bills = [];
    const proj = (wx, wy) => { const dx = wx - ex, dy = wy - ey; const depth = dx * ca + dy * sa; if (depth < 6) return null; const lat = -dx * sa + dy * ca; return { depth, sx: RW / 2 - lat / depth * focal * -1 }; };
    for (const o of g.units) { if (!o.alive || o === u || (o.stealthed && o.side !== u.side && U.dist(o.x, o.y, ex, ey) > 80)) continue; const p = proj(o.x, o.y); if (p && p.depth < maxD) bills.push({ p, kind: 'unit', o }); }
    for (const b of g.phys.bodies) if (b.kind === 'corpse') { const p = proj(b.x, b.y); if (p && p.depth < 900) bills.push({ p, kind: 'corpse', o: b }); }
    for (const pr of g.props) { if (pr.hp <= 0 && pr.destructible) continue; const p = proj(pr.x, pr.y); if (p && p.depth < maxD) bills.push({ p, kind: 'prop', o: pr }); }
    for (const st of g.structs) if (st.alive) { const p = proj(st.x, st.y); if (p) bills.push({ p, kind: 'struct', o: st }); }
    for (const pj of g.projs) { const p = proj(pj.x, pj.y); if (p && p.depth < maxD) bills.push({ p, kind: 'proj', o: pj }); }
    for (const pa of g.fx.parts) if (pa.add || pa.type === 'smoke') { const p = proj(pa.x, pa.y); if (p && p.depth < 900) bills.push({ p, kind: 'part', o: pa }); }
    for (const o of g.objectives) { const p = proj(o.x, o.y); if (p) bills.push({ p, kind: 'obj', o }); }
    bills.sort((a, b) => b.p.depth - a.p.depth);
    const sc = focal / 1; // world px -> screen at depth 1 (low-res)
    for (const B of bills) {
      const { depth, sx } = B.p; const k = sc / depth; const footY = hor + ez * k; const col = Math.floor(sx);
      const fog = U.clamp(depth / maxD, 0, 1);
      if (B.kind === 'unit' || B.kind === 'corpse') {
        const o = B.o, S = B.kind === 'unit' ? o.spr : o.spr; if (!S || !S.ok) continue;
        const fr = B.kind === 'unit' ? o.frame() : 16 + Math.min(4, Math.floor(o.dieT / 0.11));
        const h = S.fh * S.s * k, w = S.fw * S.s * k; const z = (B.kind === 'unit' ? (o.kz || 0) : o.z) * k;
        const left = sx - S.ox * S.s * k, top = footY - z - S.oy * S.s * k;
        // facing: unit's world facing projected to screen lateral
        drawClipped(c, S, fr, left, top, w, h, depth, K, (o.face * -sa) >= 0 ? 1 : -1, fog, B.kind === 'unit' && o.side !== u.side && o.side !== 2);
      } else if (B.kind === 'prop' || B.kind === 'struct') {
        const s = B.o.spr; if (!s || !s.img) continue; const scale = B.kind === 'struct' ? 1.2 : 1; const w = s.w * k * scale, h = s.h * k * scale;
        const zc = Math.min(RW - 1, Math.max(0, col)); if (zbuf[zc] < depth && !(zc - w / 2 > 0 && zbuf[Math.max(0, Math.floor(sx - w / 2))] > depth) && !(zbuf[Math.min(RW - 1, Math.floor(sx + w / 2))] > depth)) continue;
        c.save(); c.globalAlpha = 1 - fog * 0.7; c.drawImage(s.img, (sx - s.ox * k * scale) * K, (footY - s.oy * k * scale) * K, w * K, h * K); c.restore();
      } else if (B.kind === 'proj') {
        const o = B.o; if (zbuf[U.clamp(col, 0, RW - 1)] < depth) continue; const z = (o.z || 0) + 14 + (o.arcH || 0); const y = footY - z * k; const rr = Math.max(1.2, (o.P.size || o.P.w || 2) * k * 1.2);
        c.save(); c.globalCompositeOperation = 'lighter'; const gr = c.createRadialGradient(sx * K, y * K, 0, sx * K, y * K, rr * K * 3); gr.addColorStop(0, '#ffffff'); gr.addColorStop(0.25, o.P.col || '#ffaa44'); gr.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = gr; c.beginPath(); c.arc(sx * K, y * K, rr * K * 3, 0, 7); c.fill(); c.restore();
      } else if (B.kind === 'part') {
        const o = B.o; if (zbuf[U.clamp(col, 0, RW - 1)] < depth) continue; const a = U.clamp(o.life / o.max, 0, 1); const y = footY - ((o.z || 0) + 10) * k; const rr = o.size * k * 1.4;
        c.save(); if (o.add) c.globalCompositeOperation = 'lighter'; const gr = c.createRadialGradient(sx * K, y * K, 0, sx * K, y * K, rr * K); gr.addColorStop(0, U.rgba(o.col, o.type === 'smoke' ? a * 0.4 : a)); gr.addColorStop(1, U.rgba(o.col, 0)); c.fillStyle = gr; c.beginPath(); c.arc(sx * K, y * K, rr * K, 0, 7); c.fill(); c.restore();
      } else if (B.kind === 'obj') {
        const o = B.o; const colr = o.owner === -1 ? '#cccccc' : FACTIONS[g.sides[o.owner].faction].color; const y = footY - 90 * k;
        c.save(); c.globalAlpha = 0.85; c.fillStyle = colr; c.beginPath(); c.moveTo(sx * K, (y + 8 * k) * K); c.lineTo((sx - 5 * k) * K, y * K); c.lineTo((sx + 5 * k) * K, y * K); c.fill(); c.font = `bold ${Math.max(10, 12)}px Oswald,sans-serif`; c.textAlign = 'center'; c.fillText(o.name + ' ' + Math.round(U.dist(ex, ey, o.x, o.y) / Sprites.WPPM) + 'm', sx * K, (y - 4 * k) * K - 4); c.restore();
      }
    }
    drawViewmodel(c, cw, ch);
    drawHUD(c, cw, ch);
  }
  function drawClipped(c, S, fr, left, top, w, h, depth, K, face, fog, enemy) {
    // draw in vertical strips where sprite is in front of wall zbuffer
    const x0 = Math.max(0, Math.floor(left)), x1 = Math.min(RW - 1, Math.ceil(left + w)); if (x1 < x0) return;
    const f = fr | 0, sxp = (f % S.cols) * S.fw, syp = Math.floor(f / S.cols) * S.fh;
    let runStart = -1;
    const flush = (a, b) => { // columns [a,b)
      const u0 = (a - left) / w, u1 = (b - left) / w; let srcX0 = u0 * S.fw, srcX1 = u1 * S.fw;
      if (face < 0) { const t0 = S.fw - srcX1, t1 = S.fw - srcX0; srcX0 = t0; srcX1 = t1; }
      const sw = Math.max(0.5, srcX1 - srcX0);
      c.save(); c.globalAlpha = 1 - fog * 0.6;
      if (face < 0) { c.translate(b * K, 0); c.scale(-1, 1); c.drawImage(S.img, sxp + srcX0, syp, sw, S.fh, 0, top * K, (b - a) * K, h * K); }
      else c.drawImage(S.img, sxp + srcX0, syp, sw, S.fh, a * K, top * K, (b - a) * K, h * K);
      c.restore();
    };
    for (let x = x0; x <= x1 + 1; x++) { const vis = x <= x1 && zbuf[x] > depth; if (vis && runStart < 0) runStart = x; else if (!vis && runStart >= 0) { flush(Math.max(runStart, left), Math.min(x, left + w)); runStart = -1; } }
    if (enemy && h > 6) { c.fillStyle = 'rgba(255,60,40,0.85)'; const cx = (left + w / 2) * K; c.fillRect(cx - 2, top * K - 6, 4, 4); }
  }
  function drawViewmodel(c, cw, ch) {
    const d = u.def, F = FACTIONS[u.def.faction]; const mv = u.moving ? 1 : 0.25; const S = ch / 820;
    const bx = cw * 0.66 + Math.cos(bob) * 10 * mv * S, by = ch * 0.8 + Math.abs(Math.sin(bob)) * 12 * mv * S + recoil * 24 * S;
    const P = PROJ[d.proj]; const col = F.color, col2 = F.color2 || U.shade(col, -0.3), acc = F.accent || '#ffd040';
    const sleeve = d.faction === 'human' ? (d.art.c1 || col2) : d.art.c1 || col; const skin = d.art.skin || '#c89878'; const bare = ['bare', 'scale', 'light'].includes(d.art.body);
    const metal = (x, y, w, h, base) => { const gr = c.createLinearGradient(x, y, x, y + h); gr.addColorStop(0, U.shade(base, 0.4)); gr.addColorStop(0.45, base); gr.addColorStop(1, U.shade(base, -0.55)); c.fillStyle = gr; c.fillRect(x, y, w, h); };
    const arm = (x0, y0, x1, y1, w0, w1, base) => { const a = Math.atan2(y1 - y0, x1 - x0), nx = -Math.sin(a), ny = Math.cos(a); const gr = c.createLinearGradient(x0 + nx * w0, y0 + ny * w0, x0 - nx * w0, y0 - ny * w0); gr.addColorStop(0, U.shade(base, 0.25)); gr.addColorStop(0.5, base); gr.addColorStop(1, U.shade(base, -0.5)); c.fillStyle = gr; c.beginPath(); c.moveTo(x0 + nx * w0, y0 + ny * w0); c.lineTo(x1 + nx * w1, y1 + ny * w1); c.quadraticCurveTo(x1 + Math.cos(a) * w1 * 1.2, y1 + Math.sin(a) * w1 * 1.2, x1 - nx * w1, y1 - ny * w1); c.lineTo(x0 - nx * w0, y0 - ny * w0); c.closePath(); c.fill(); };
    const hand = (x, y, r) => { const base = bare || d.faction !== 'human' ? skin : '#6a5040'; const gr = c.createRadialGradient(x - r * 0.3, y - r * 0.3, 0, x, y, r * 1.2); gr.addColorStop(0, U.shade(base, 0.3)); gr.addColorStop(1, U.shade(base, -0.45)); c.fillStyle = gr; c.beginPath(); c.ellipse(x, y, r * 1.15, r * 0.85, -0.4, 0, 7); c.fill(); };
    c.save(); c.translate(bx, by); c.scale(S, S); c.rotate(-0.06 - recoil * 0.05);
    const armCol = bare ? skin : sleeve;
    if (d.proj === 'grenade' || d.proj === 'stikkbomb') { // throwing arm
      const th = u.atkT > 0 ? 1 - u.atkT / 0.42 : 0; const lift = th < 0.5 ? th * 2 : 2 - th * 2; const hx = 40 - lift * 60, hy = -30 - lift * 140;
      arm(260, 260, hx, hy, 70, 34, armCol); hand(hx, hy, 32);
      if (u.cd > d.rof * 0.5 || th < 0.5) { if (d.proj === 'grenade') { c.fillStyle = '#4a5a2a'; c.beginPath(); c.ellipse(hx - 6, hy - 30, 24, 30, 0.2, 0, 7); c.fill(); c.fillStyle = '#8a8a8a'; c.fillRect(hx - 14, hy - 66, 16, 12); c.strokeStyle = '#2a3018'; c.lineWidth = 2; for (let i = -1; i <= 1; i++) { c.beginPath(); c.moveTo(hx - 28, hy - 30 + i * 12); c.lineTo(hx + 16, hy - 30 + i * 12); c.stroke(); } } else { c.fillStyle = '#6a4a2a'; c.fillRect(hx - 8, hy - 90, 12, 90); metal(hx - 22, hy - 130, 40, 44, '#5a5a4a'); } }
    } else if (d.range < 45) { // melee
      const sw = u.atkT > 0 ? (1 - u.atkT / 0.42) : 0; c.rotate(-0.5 + sw * 1.5);
      arm(260, 240, 70, 10, 70, 36, armCol); hand(70, 10, 34);
      const blade = d.dtype === 'fire' ? '#ff9a30' : d.dtype === 'soul' ? '#a0f0ff' : d.dtype === 'acid' ? '#a0ff60' : '#d8dce0';
      if (d.art.weapon === 'claws' || !d.art.weapon) { c.fillStyle = '#f0e8d0'; for (let i = 0; i < 3; i++) { c.beginPath(); c.moveTo(60 + i * 14, -10); c.lineTo(20 + i * 22, -120); c.lineTo(80 + i * 14, -14); c.fill(); } }
      else { const gr = c.createLinearGradient(80, -40, 300, -150); gr.addColorStop(0, '#ffffff'); gr.addColorStop(0.3, blade); gr.addColorStop(1, U.shade(blade, -0.4)); c.fillStyle = gr; c.beginPath(); c.moveTo(70, -20); c.lineTo(300, -170); c.lineTo(315, -150); c.lineTo(90, 14); c.closePath(); c.fill(); metal(40, -30, 70, 20, '#3a3028'); if (d.dtype === 'fire') { c.globalCompositeOperation = 'lighter'; c.fillStyle = 'rgba(255,120,30,0.3)'; c.fill(); } }
    } else if (P.inst === 'psy' || P.inst === 'ring' || P.inst === 'lightning' || P.inst === 'beam' && !d.vehicle && d.art.weapon !== 'lasrifle' || d.dtype === 'psychic' || d.dtype === 'soul') { // caster
      arm(260, 260, 0, -10, 70, 36, armCol); hand(0, -10, 34);
      const pr = 26 + Math.sin(g.time * 8) * 4 + recoil * 22; c.globalCompositeOperation = 'lighter'; const gr = c.createRadialGradient(-30, -60, 0, -30, -60, pr * 2.6); gr.addColorStop(0, '#ffffff'); gr.addColorStop(0.3, P.col || acc); gr.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = gr; c.beginPath(); c.arc(-30, -60, pr * 2.6, 0, 7); c.fill();
    } else { // firearm held in both hands, shouldered
      const big = d.vehicle || d.walker || d.size > 10; const L = big ? 420 : 330, H = big ? 54 : 34; const gunCol = d.art.metal || '#3a3c40';
      arm(-120, 300, -40, 30, 60, 30, armCol); // support arm
      metal(-90, -H / 2, L * 0.5, H, U.shade(gunCol, -0.15)); metal(-90 + L * 0.48, -H * 0.3, L * 0.55, H * 0.5, '#2a2c30'); metal(-200, -H * 0.35, 120, H * 0.8, U.shade(d.art.c2 || '#5a4030', -0.1));
      metal(-60, -H / 2 - 12, 70, 12, '#1e1e20'); c.fillStyle = acc; c.fillRect(-40, -H / 2 + 5, 36, 3);
      hand(-30, 22, 26); arm(280, 280, -150, 30, 74, 34, armCol); hand(-150, 30, 30); // trigger hand
      if (P.glow || ['plasma', 'lance', 'laser', 'deathray', 'sunbeam', 'soulbeam', 'las', 'hellgun'].includes(d.proj)) { c.globalCompositeOperation = 'lighter'; c.fillStyle = U.rgba(P.col || acc, 0.45 + Math.sin(g.time * 6) * 0.2); c.fillRect(-60, -4, L * 0.45, 5); c.globalCompositeOperation = 'source-over'; }
      if (recoil > 0.55 && P.col) { c.globalCompositeOperation = 'lighter'; const mx = -90 + L * 1.03; const gr = c.createRadialGradient(mx, 0, 0, mx, 0, 80); gr.addColorStop(0, '#ffffff'); gr.addColorStop(0.3, P.col); gr.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = gr; c.beginPath(); c.arc(mx, 0, 80, 0, 7); c.fill(); }
    }
    c.restore();
  }
  function drawHUD(c, cw, ch) {
    const d = u.def; const cx = cw / 2, cy = ch / 2 + pitch * cw / RW * 0;
    const tgt = aimTarget(); const spread = 8 + (u.moving ? 6 : 0) + recoil * 10;
    c.strokeStyle = tgt ? '#ff5040' : 'rgba(255,255,255,0.85)'; c.lineWidth = 2; c.beginPath();
    c.moveTo(cx - spread - 8, cy); c.lineTo(cx - spread, cy); c.moveTo(cx + spread, cy); c.lineTo(cx + spread + 8, cy); c.moveTo(cx, cy - spread - 8); c.lineTo(cx, cy - spread); c.moveTo(cx, cy + spread); c.lineTo(cx, cy + spread + 8); c.stroke();
    if (tgt && !tgt.fake) { c.font = 'bold 13px Oswald,sans-serif'; c.textAlign = 'center'; c.fillStyle = '#ff7060'; c.fillText((tgt.def ? tgt.def.name : tgt.name || 'Target') + '  ' + Math.round(U.dist(u.x, u.y, tgt.x, tgt.y) / Sprites.WPPM) + 'm', cx, cy - 26); const hpf = tgt.hp / tgt.maxHp; c.fillStyle = 'rgba(0,0,0,0.6)'; c.fillRect(cx - 30, cy + 22, 60, 5); c.fillStyle = '#ff5040'; c.fillRect(cx - 30, cy + 22, 60 * hpf, 5); }
    // damage vignette
    if (hurt > 0.02 || u.hp / u.maxHp < 0.3) { const a = Math.max(hurt, (0.3 - u.hp / u.maxHp) * 1.5); const gr = c.createRadialGradient(cx, ch / 2, ch * 0.3, cx, ch / 2, ch * 0.85); gr.addColorStop(0, 'rgba(120,0,0,0)'); gr.addColorStop(1, `rgba(150,0,0,${U.clamp(a, 0, 0.75)})`); c.fillStyle = gr; c.fillRect(0, 0, cw, ch); }
    // panel
    const F = FACTIONS[d.faction]; const px = 24, py = ch - 96;
    c.fillStyle = 'rgba(10,10,14,0.72)'; c.fillRect(px, py, 300, 74); c.strokeStyle = F.color; c.lineWidth = 2; c.strokeRect(px, py, 300, 74);
    c.fillStyle = '#e8e2d0'; c.font = 'bold 16px Oswald,sans-serif'; c.textAlign = 'left'; c.fillText(d.name.toUpperCase(), px + 12, py + 22);
    c.font = '12px Oswald,sans-serif'; c.fillStyle = '#a8a090'; c.fillText(`${F.name}  ·  ${d.dtype} weapon  ·  rank ${u.squad.rank}`, px + 12, py + 40);
    c.fillStyle = '#222'; c.fillRect(px + 12, py + 50, 276, 10); c.fillStyle = u.hp / u.maxHp > 0.3 ? '#5ad060' : '#e04030'; c.fillRect(px + 12, py + 50, 276 * U.clamp(u.hp / u.maxHp, 0, 1), 10);
    if (u.maxShield) { c.fillStyle = '#60c0ff'; c.fillRect(px + 12, py + 62, 276 * u.shield / u.maxShield, 4); }
    const rl = U.clamp(1 - u.cd / d.rof, 0, 1); c.fillStyle = '#333'; c.fillRect(cx - 40, ch - 30, 80, 4); c.fillStyle = rl >= 1 ? '#ffd040' : '#887040'; c.fillRect(cx - 40, ch - 30, 80 * rl, 4);
    c.fillStyle = 'rgba(255,255,255,0.6)'; c.font = '12px Oswald,sans-serif'; c.textAlign = 'right'; c.fillText('ESC / Q / RIGHT-CLICK: LEAVE BODY   SHIFT: SPRINT', cw - 20, ch - 20);
    // compass + mini radar
    const R = 70, rx = cw - R - 20, ry = R + 20; c.fillStyle = 'rgba(10,10,14,0.6)'; c.beginPath(); c.arc(rx, ry, R, 0, 7); c.fill(); c.strokeStyle = 'rgba(255,255,255,0.3)'; c.stroke();
    for (const o of g.queryAll(u.x, u.y, 600)) { if (!o.alive || o === u) continue; if (o.side !== u.side && o.stealthed) continue; const dx = o.x - u.x, dy = o.y - u.y; const lx = (-dx * Math.sin(yaw) + dy * Math.cos(yaw)), ly = -(dx * Math.cos(yaw) + dy * Math.sin(yaw)); const dd = Math.hypot(lx, ly); if (dd > 600) continue; c.fillStyle = o.side === u.side ? '#60c0ff' : o.side === 2 ? '#c0c0c0' : '#ff5040'; c.fillRect(rx + lx / 600 * R - 1.5, ry + ly / 600 * R - 1.5, 3, 3); }
    c.fillStyle = '#ffd040'; c.beginPath(); c.moveTo(rx, ry - 6); c.lineTo(rx - 4, ry + 4); c.lineTo(rx + 4, ry + 4); c.fill();
  }
  return { enter, exit, controlUnit, render, onKey, onMouse, onMouseMove, get active() { return active; }, get unit() { return u; } };
})();
