// ---------- Procedural art: units, structures, props, portraits, emblems ----------
'use strict';
const Art = (() => {
  const RES = 3; // sprite supersampling
  const sh = U.shade, rgba = U.rgba;
  // ---- primitive helpers ----
  function lg(c, x0, y0, x1, y1, col, lt = 0.35, dk = -0.5) { const g = c.createLinearGradient(x0, y0, x1, y1); g.addColorStop(0, sh(col, lt)); g.addColorStop(0.45, col); g.addColorStop(1, sh(col, dk)); return g; }
  function rg(c, x, y, r, col, lt = 0.4, dk = -0.5, ox = -0.35, oy = -0.4) { const g = c.createRadialGradient(x + r * ox, y + r * oy, r * 0.05, x, y, r); g.addColorStop(0, sh(col, lt)); g.addColorStop(0.55, col); g.addColorStop(1, sh(col, dk)); return g; }
  function poly(c, pts, smooth) {
    c.beginPath();
    if (!smooth) { c.moveTo(pts[0], pts[1]); for (let i = 2; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1]); c.closePath(); return; }
    const n = pts.length / 2; const mx = (i) => (pts[(i % n) * 2] + pts[((i + 1) % n) * 2]) / 2, my = (i) => (pts[(i % n) * 2 + 1] + pts[((i + 1) % n) * 2 + 1]) / 2;
    c.moveTo(mx(0), my(0)); for (let i = 1; i <= n; i++) c.quadraticCurveTo(pts[(i % n) * 2], pts[(i % n) * 2 + 1], mx(i), my(i)); c.closePath();
  }
  function bbox(pts) { let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (let i = 0; i < pts.length; i += 2) { x0 = Math.min(x0, pts[i]); x1 = Math.max(x1, pts[i]); y0 = Math.min(y0, pts[i + 1]); y1 = Math.max(y1, pts[i + 1]); } return [x0, y0, x1, y1]; }
  // filled shaded shape with outline
  function shp(c, pts, col, o = {}) {
    poly(c, pts, o.smooth); const b = bbox(pts);
    c.fillStyle = o.flat ? col : lg(c, b[0], b[1], b[2] + (o.hz ? 0 : (b[3] - b[1]) * 0.3), b[3], col, o.lt ?? 0.35, o.dk ?? -0.5);
    if (o.alpha != null) c.globalAlpha = o.alpha; c.fill(); c.globalAlpha = 1;
    if (o.line !== false) { c.strokeStyle = o.stroke || sh(col, -0.75); c.lineWidth = o.lw || 0.8; c.lineJoin = 'round'; c.stroke(); }
    if (o.hi) { c.save(); poly(c, pts, o.smooth); c.clip(); c.strokeStyle = rgba('#ffffff', 0.35); c.lineWidth = 1.2; c.beginPath(); c.moveTo(b[0], b[3]); c.lineTo(b[0], b[1]); c.lineTo(b[2], b[1]); c.stroke(); c.restore(); }
  }
  function ell(c, x, y, rx, ry, col, o = {}) {
    c.beginPath(); c.ellipse(x, y, Math.abs(rx), Math.abs(ry), o.rot || 0, 0, Math.PI * 2);
    c.fillStyle = o.flat ? col : rg(c, x, y, Math.max(rx, ry), col, o.lt ?? 0.4, o.dk ?? -0.5);
    if (o.alpha != null) c.globalAlpha = o.alpha; c.fill(); c.globalAlpha = 1;
    if (o.line !== false) { c.strokeStyle = o.stroke || sh(col, -0.75); c.lineWidth = o.lw || 0.8; c.stroke(); }
  }
  // tapered limb with joint caps
  function limb(c, x1, y1, x2, y2, w1, w2, col, o = {}) {
    const a = Math.atan2(y2 - y1, x2 - x1), px = -Math.sin(a), py = Math.cos(a);
    c.beginPath();
    c.moveTo(x1 + px * w1, y1 + py * w1); c.lineTo(x2 + px * w2, y2 + py * w2);
    c.arc(x2, y2, w2, a + Math.PI / 2, a - Math.PI / 2, true);
    c.lineTo(x1 - px * w1, y1 - py * w1);
    c.arc(x1, y1, w1, a - Math.PI / 2, a + Math.PI / 2, true); c.closePath();
    const g = c.createLinearGradient(x1 + px * w1, y1 + py * w1 - 2, x1 - px * w1, y1 - py * w1 + 2);
    g.addColorStop(0, sh(col, -0.45)); g.addColorStop(0.4, col); g.addColorStop(0.75, sh(col, 0.25)); g.addColorStop(1, sh(col, -0.2));
    c.fillStyle = g; if (o.alpha != null) c.globalAlpha = o.alpha; c.fill(); c.globalAlpha = 1;
    if (o.line !== false) { c.strokeStyle = sh(col, -0.75); c.lineWidth = o.lw || 0.7; c.stroke(); }
  }
  function glowDot(c, x, y, r, col, a = 1) { const g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, rgba('#ffffff', a)); g.addColorStop(0.25, rgba(col, a)); g.addColorStop(1, rgba(col, 0)); c.fillStyle = g; c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill(); }
  function line(c, pts, col, w, cap = 'round') { c.beginPath(); c.moveTo(pts[0], pts[1]); for (let i = 2; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1]); c.strokeStyle = col; c.lineWidth = w; c.lineCap = cap; c.lineJoin = 'round'; c.stroke(); }
  function ik(sx, sy, hx, hy, l1, l2, bendDown = 1) {
    let dx = hx - sx, dy = hy - sy; let d = Math.hypot(dx, dy); const maxd = l1 + l2 - 0.01; if (d > maxd) { hx = sx + dx / d * maxd; hy = sy + dy / d * maxd; dx = hx - sx; dy = hy - sy; d = maxd; }
    const a = Math.atan2(dy, dx); const cosA = U.clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1); const b = Math.acos(cosA) * bendDown;
    return [sx + Math.cos(a + b) * l1, sy + Math.sin(a + b) * l1, hx, hy];
  }

  // ================= HUMANOID =================
  function weaponPose(w, f, sY) {
    // returns {gx,gy (near hand), fx,fy (far hand), ang, raise}
    const atk = f >= 4, fire = f === 5;
    const rec = fire ? -1.2 : 0;
    switch (w) {
      case 'launcher': case 'rokkit': return { gx: 2 + rec, gy: sY + 4, fx: 7 + rec, fy: sY + 2.5, ang: -0.04, shoulder: true };
      case 'longbow': return { gx: atk ? 9 : 7, gy: sY + 4, fx: atk ? 0 : 3, fy: sY + 4, ang: 0 };
      case 'staff': return { gx: atk ? 7 : 5, gy: atk ? sY + 1 : sY + 6, fx: atk ? 8 : 6, fy: atk ? sY + 5 : sY + 9, ang: -Math.PI / 2 + (atk ? 0.3 : 0.1) };
      case 'claws': case 'none': case 'fireball': return { gx: atk ? 9 : 5, gy: atk ? sY + 2 : sY + 8, fx: atk ? 8 : -3, fy: atk ? sY + 4 : sY + 9, ang: 0, empty: true };
      case 'twinblades': case 'knives': return { gx: fire ? 9 : atk ? 2 : 5, gy: fire ? sY + 6 : atk ? sY - 4 : sY + 8, fx: fire ? 1 : 7, fy: fire ? sY - 3 : sY + 7, ang: fire ? 0.6 : atk ? -1.9 : 0.3, dual: true };
      case 'cleaver': case 'flamesword': case 'choppa': case 'scythe':
        return { gx: fire ? 8 : atk ? 0 : 5, gy: fire ? sY + 7 : atk ? sY - 5 : sY + 6, fx: fire ? 6 : atk ? 1 : 3, fy: fire ? sY + 8 : atk ? sY - 4 : sY + 7, ang: fire ? 0.5 : atk ? -2.2 : -1.2, melee: true };
      case 'spear': return { gx: fire ? 6 : 3, gy: sY + 5, fx: -3, fy: sY + 7, ang: fire ? -0.05 : -0.25, thrust: fire ? 5 : 0 };
      case 'whip': return { gx: fire ? 9 : atk ? 0 : 5, gy: fire ? sY + 5 : atk ? sY - 5 : sY + 8, fx: -3, fy: sY + 9, ang: fire ? 0.3 : atk ? -2 : 0.8 };
      case 'sling': return { gx: atk ? 2 : 4, gy: atk ? sY - 6 : sY + 8, fx: 6, fy: sY + 5, ang: atk ? -1.5 : 1.2 };
      case 'pistol': case 'plasmapistol': return { gx: atk ? 10 + rec : 6, gy: atk ? sY + 2 : sY + 8, fx: -3, fy: sY + 9, ang: atk ? 0 : 0.6, one: true };
      case 'pistolsword': return { gx: atk ? 10 + rec : 7, gy: atk ? sY + 2 : sY + 7, fx: -2, fy: sY + 3, ang: atk ? 0 : 0.4, one: true };
      case 'blowpipe': return { gx: 4, gy: sY + 0.5, fx: 9, fy: sY + 0, ang: -0.1, mouth: true };
      default: return { gx: 1 + rec, gy: sY + 7, fx: 7 + rec * 0.6, fy: sY + 6, ang: atk ? -0.02 : -0.12 };
    }
  }
  function drawWeapon(c, a, w, p, f) {
    const m = a.metal || '#777', gl = a.glow || '#fa0', dark = '#2a2a2e';
    c.save(); c.translate(p.gx, p.gy); c.rotate(p.ang);
    const fire = f === 5;
    switch (w) {
      case 'lasrifle':
        shp(c, [-6, -1, -1, -1.6, -1, 1.6, -6, 2.4], '#5a3a22'); // stock
        shp(c, [-1.5, -2, 9, -2, 10, -0.6, 10, 1.2, -1.5, 1.6], sh(m, -0.2), { hi: true });
        shp(c, [10, -1, 17, -0.8, 17, 0.4, 10, 0.6], dark); shp(c, [2, 1.4, 5, 1.4, 4.5, 4.5, 2.5, 4.5], dark);
        c.fillStyle = gl; c.fillRect(4, -1.4, 3, 1); break;
      case 'hellgun':
        shp(c, [-5, -1.5, 0, -2, 0, 2, -5, 2.4], dark); shp(c, [-1, -2.6, 11, -2.4, 12, 1.6, -1, 2], sh(m, -0.3), { hi: true });
        shp(c, [11, -1.4, 18, -1.2, 18, 0.6, 11, 0.8], '#333'); c.fillStyle = gl; c.fillRect(3, -2, 5, 1.2); glowDot(c, 5.5, -1.4, 2, gl, 0.6);
        line(c, [-1, 1.5, -6, 6, -9, 4], '#222', 0.9); break;
      case 'launcher': case 'rokkit': {
        const col = w === 'rokkit' ? '#8a6a3a' : sh(a.c1, -0.1);
        shp(c, [-10, -3, 12, -3, 12, 3, -10, 3], col, { hi: true }); shp(c, [12, -3.6, 14, -3.6, 14, 3.6, 12, 3.6], dark); shp(c, [-12, -3.4, -10, -3.4, -10, 3.4, -12, 3.4], dark);
        shp(c, [1, 2.8, 3.5, 2.8, 3, 6, 1.5, 6], dark);
        if (w === 'rokkit') { shp(c, [14, -2.2, 18, -2.2, 21, 0, 18, 2.2, 14, 2.2], '#c83a2a'); line(c, [-4, -3, -3, 3], '#c8a03a', 0.8); line(c, [4, -3, 5, 3], '#c8a03a', 0.8); }
        else if (f !== 5) shp(c, [14, -2, 17, -2, 19.5, 0, 17, 2, 14, 2], '#6a7a5a');
        break; }
      case 'flamer':
        shp(c, [-4, -1.5, 8, -1.8, 8, 1.8, -4, 2], sh(m, -0.1), { hi: true }); shp(c, [8, -1.2, 15, -1, 15, 1, 8, 1.2], dark); shp(c, [0, 1.5, 6, 1.5, 6, 4, 0, 4], '#7a2a1a');
        glowDot(c, 15.5, 0, f === 5 ? 6 : 2.5, gl, 0.9); line(c, [-4, 0, -8, 4, -9, 1], '#222', 0.9); break;
      case 'pistolsword': case 'pistol': case 'plasmapistol': {
        const pc = w === 'plasmapistol' ? '#6a7a90' : w === 'pistol' ? '#6a5a4a' : '#3a3a3a';
        shp(c, [-1, -1.5, 6, -1.5, 6.5, 0.5, -1, 1], pc, { hi: true }); shp(c, [-1, 0.5, 1.5, 0.5, 1, 4, -1.2, 4], dark);
        if (w === 'plasmapistol') { glowDot(c, 3, -0.5, 2.5, gl, 0.8); }
        if (w === 'pistol') { line(c, [1, -1.5, 3, -2.5], '#aa5a2a', 0.6); }
        break; }
      case 'shurikencat':
        shp(c, [-4, -1, 0, -2.2, 12, -1.6, 14, 0, 12, 1.4, 0, 1.6, -4, 1.4], sh(a.c2, -0.05), { smooth: true, hi: true });
        ell(c, 4, -2.4, 3.2, 1.4, a.c1); c.fillStyle = gl; c.fillRect(6, -0.6, 6, 0.8); break;
      case 'longbow': {
        c.rotate(-p.ang); c.strokeStyle = sh(a.c1, -0.4); c.lineWidth = 1.6; c.beginPath(); c.moveTo(1, -15); c.quadraticCurveTo(7, 0, 1, 15); c.stroke();
        c.strokeStyle = sh(a.c2, 0.4); c.lineWidth = 0.9; c.stroke();
        const pull = f >= 4 ? -7 : -2; c.strokeStyle = rgba(gl, 0.9); c.lineWidth = 0.4; c.beginPath(); c.moveTo(1, -15); c.lineTo(pull, 0); c.lineTo(1, 15); c.stroke();
        if (f !== 5) { line(c, [pull, 0, 9, 0], gl, 0.7); glowDot(c, 9, 0, 2.2, gl, 0.8); }
        ell(c, 3.5, 0, 1.2, 2.5, '#5a4a2a'); break; }
      case 'staff':
        shp(c, [-10, -0.8, 18, -0.8, 18, 0.8, -10, 0.8], sh(a.metal || '#c9a43a', -0.2));
        shp(c, [18, -2.5, 21, -3.5, 24, 0, 21, 3.5, 18, 2.5], a.metal || '#c9a43a', { hi: true }); glowDot(c, 21.5, 0, f >= 4 ? 7 : 4.5, gl, 0.95); break;
      case 'fireball': case 'none': {
        if (w === 'fireball') { glowDot(c, 3, -3, f >= 4 ? 7 : 4.5, '#ff7a20', 1); glowDot(c, 3, -3, 2.5, '#fff4a0', 1); }
        else if (f >= 4) glowDot(c, 4, -2, 6, gl, 0.9);
        break; }
      case 'twinblades': case 'knives': {
        const L = w === 'knives' ? 6 : 13;
        shp(c, [0, -0.8, L * 0.7, -1.8, L, 0, L * 0.7, 0.8, 0, 0.8], '#e0e8f0', { hi: true, lw: 0.5 }); if (w === 'twinblades') line(c, [2, -0.4, L * 0.8, -0.8], rgba(gl, 0.8), 0.6);
        shp(c, [-2.5, -0.8, 0, -0.8, 0, 0.8, -2.5, 0.8], '#3a2a2a'); break; }
      case 'cleaver':
        shp(c, [-3, -1, 6, -1, 6, 1, -3, 1], '#3a2a1a'); shp(c, [6, -3, 22, -5.5, 24, 1, 21, 4, 6, 3], '#7a7a7a', { hi: true }); line(c, [8, 2.5, 21, 3.5], '#4a1a10', 0.8); break;
      case 'flamesword':
        shp(c, [-3, -0.9, 3, -0.9, 3, 0.9, -3, 0.9], '#2a1a1a'); shp(c, [3, -3, 4, -3, 4, 3, 3, 3], '#c9a43a');
        shp(c, [4, -1.6, 26, -1, 29, 0, 26, 1, 4, 1.6], '#3a1a1a', { hi: true }); line(c, [5, 0, 26, 0], '#ff8a20', 0.9);
        for (let i = 0; i < 5; i++) glowDot(c, 8 + i * 4.5, 0, 3.5, '#ff6a10', 0.55); break;
      case 'choppa':
        shp(c, [-3, -1.2, 10, -1.2, 10, 1.2, -3, 1.2], '#5a4a3a'); shp(c, [8, -6, 18, -7, 20, -1, 18, 5, 10, 4], '#8a8a7a', { hi: true });
        for (let i = 0; i < 4; i++) shp(c, [18 + i * 0, -5 + i * 2.6, 21, -4 + i * 2.6, 18, -3 + i * 2.6], '#cacaca', { lw: 0.3 });
        line(c, [11, 0, 17, -2], '#c83a2a', 1); break;
      case 'spear': {
        c.translate(p.thrust || 0, 0); shp(c, [-14, -0.7, 16, -0.7, 16, 0.7, -14, 0.7], '#6a4a2a');
        shp(c, [16, -1.8, 23, 0, 16, 1.8], '#2a2a3a', { hi: true }); line(c, [15, -1.5, 15, 1.5], a.c1 || '#d8b040', 0.8); break; }
      case 'whip': {
        shp(c, [-2, -1, 4, -1, 4, 1, -2, 1], '#2a1a1a'); c.strokeStyle = '#3a1a2a'; c.lineWidth = 0.9; c.beginPath(); c.moveTo(4, 0);
        if (f === 5) c.bezierCurveTo(10, -2, 16, 3, 24, 0); else if (f === 4) c.bezierCurveTo(6, -8, 0, -12, -6, -10); else c.bezierCurveTo(6, 5, 3, 10, 6, 13);
        c.stroke(); break; }
      case 'sling': line(c, [0, 0, 7, 0], '#5a4a2a', 0.6); ell(c, 8, 0, 2.2, 2.2, '#8a8a7a'); break;
      case 'blowpipe': shp(c, [-2, -0.6, 16, -0.6, 16, 0.6, -2, 0.6], '#7a5a3a'); line(c, [3, -0.6, 3, 0.6], '#d8b040', 0.6); line(c, [10, -0.6, 10, 0.6], '#d8b040', 0.6); break;
      case 'shotgun':
        shp(c, [-6, -1, -1, -1.5, -1, 2, -6, 2.6], '#4a3a2a'); shp(c, [-1, -2.2, 8, -2.2, 8, 1.5, -1, 1.5], '#5a5a5a', { hi: true });
        shp(c, [8, -2, 14, -2, 14, -0.2, 8, -0.2], '#333'); shp(c, [8, 0, 14, 0, 14, 1.4, 8, 1.4], '#3a3a3a'); line(c, [2, -2.2, 5, -3.2], '#c83a2a', 0.8); break;
      case 'plasmacannon':
        shp(c, [-6, -3, 10, -3.5, 12, 0, 10, 3.5, -6, 3], sh(m, -0.1), { smooth: true, hi: true }); shp(c, [10, -2, 18, -1.5, 18, 1.5, 10, 2], '#2a3040');
        for (let i = 0; i < 3; i++) glowDot(c, 0 + i * 3.5, -1, 2, gl, 0.8); glowDot(c, 18, 0, f === 5 ? 6 : 2.5, gl, 0.9); break;
    }
    c.restore();
    // second weapons
    if (w === 'pistolsword') { c.save(); c.translate(p.fx, p.fy); c.rotate(f === 5 ? 0.6 : -1.1); shp(c, [0, -0.7, 14, -0.5, 16, 0, 14, 0.5, 0, 0.7], '#c0c8d0', { hi: true, lw: 0.5 }); shp(c, [-0.5, -2, 0.5, -2, 0.5, 2, -0.5, 2], '#c9a43a'); c.restore(); }
    if (p.dual) { c.save(); c.translate(p.fx, p.fy); c.rotate(p.ang + (f === 5 ? -1.2 : 0.7)); const L = w === 'knives' ? 6 : 12; shp(c, [0, -0.8, L * 0.7, -1.6, L, 0, L * 0.7, 0.8, 0, 0.8], '#d0d8e0', { lw: 0.5 }); c.restore(); }
  }
  function drawHead(c, a, hx, hy, f) {
    const sk = a.skin, h = a.head, dark = sh(sk, -0.7), gl = a.glow || '#ff0';
    const eye = (x, y, r = 0.7, col = '#111') => { c.fillStyle = col; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); };
    if (h === 'human') {
      shp(c, [hx - 3.8, hy - 2, hx - 1, hy - 4.6, hx + 3.2, hy - 3.6, hx + 4.4, hy - 0.6, hx + 4.6, hy + 1.4, hx + 3.6, hy + 3.4, hx + 1, hy + 4.6, hx - 2.6, hy + 3.6, hx - 4, hy + 1], sk, { smooth: true });
      ell(c, hx - 1.6, hy + 0.4, 1.1, 1.5, sh(sk, -0.15), { lw: 0.5 }); eye(hx + 2.4, hy - 0.2, 0.55);
      line(c, [hx + 1.6, hy - 1.2, hx + 3.6, hy - 1.4], sh(sk, -0.6), 0.5); line(c, [hx + 2.2, hy + 2.6, hx + 3.6, hy + 2.4], sh(sk, -0.5), 0.5);
      if (a.hat === 'helmet') { shp(c, [hx - 5, hy - 0.4, hx - 4.4, hy - 4.6, hx, hy - 6.4, hx + 4.2, hy - 4.6, hx + 5, hy - 0.8, hx + 6.4, hy - 0.4, hx + 6.2, hy + 0.6, hx - 5.4, hy + 0.6], a.c1, { smooth: true, hi: true }); line(c, [hx - 2.5, hy + 0.5, hx - 1, hy + 4.2], '#3a2a1a', 0.5); }
      else if (a.hat === 'cap') { shp(c, [hx - 4.4, hy - 2, hx - 4, hy - 5.6, hx + 2, hy - 7.2, hx + 5, hy - 5.4, hx + 4.4, hy - 2], a.c1, { smooth: true, hi: true }); shp(c, [hx + 1, hy - 2.6, hx + 7, hy - 2, hx + 6.6, hy - 1.2, hx + 1, hy - 1.4], '#111'); shp(c, [hx - 4.4, hy - 3, hx + 4.4, hy - 3, hx + 4.4, hy - 1.8, hx - 4.4, hy - 1.8], a.c2 || '#7a1a1a', { line: false }); ell(c, hx + 1.5, hy - 4.6, 1.1, 1.1, a.metal || '#c9a43a', { lw: 0.4 }); }
      else if (a.hat === 'gasmask') { shp(c, [hx - 4.6, hy + 2, hx - 4.8, hy - 4, hx, hy - 6, hx + 4.6, hy - 3.6, hx + 5, hy + 2, hx + 2, hy + 5, hx - 3, hy + 4], sh(a.c1, -0.2), { smooth: true }); ell(c, hx + 3, hy - 0.8, 1.6, 1.6, '#222'); glowDot(c, hx + 3, hy - 0.8, 1.8, gl, 0.6); ell(c, hx + 4.4, hy + 3.2, 1.8, 1.6, '#3a3a3a'); }
      else if (a.hat === 'visor') { shp(c, [hx - 4.8, hy + 2.5, hx - 4.8, hy - 3.6, hx - 0.5, hy - 6.2, hx + 4.4, hy - 4.2, hx + 5.2, hy + 1, hx + 4, hy + 4.6, hx - 2, hy + 4.6], a.c1, { smooth: true, hi: true }); shp(c, [hx + 0.8, hy - 1.8, hx + 5.2, hy - 1.6, hx + 5, hy - 0.2, hx + 0.8, hy - 0.2], '#111', { line: false }); c.fillStyle = gl; c.fillRect(hx + 1.2, hy - 1.4, 3.8, 0.8); glowDot(c, hx + 4, hy - 1, 2, gl, 0.5); }
    } else if (h === 'elf') {
      if (a.hat !== 'hood') { shp(c, [hx - 3, hy - 3, hx - 7, hy + 2, hx - 6, hy + 7, hx - 2, hy + 3], a.hair || '#f0f0f8', { smooth: true, lw: 0.5 }); }
      shp(c, [hx - 3.4, hy - 2.6, hx, hy - 4.6, hx + 3.4, hy - 3, hx + 4.2, hy + 0.6, hx + 3.2, hy + 3.4, hx + 0.6, hy + 4.4, hx - 2.4, hy + 3, hx - 3.6, hy + 0.2], sk, { smooth: true });
      shp(c, [hx - 1, hy - 0.4, hx - 5.5, hy - 4.5, hx - 2.2, hy + 1.4], sh(sk, -0.1), { lw: 0.5 }); eye(hx + 2.2, hy - 0.4, 0.55, sh(gl, -0.2));
      if (a.hat === 'elfhelm') { shp(c, [hx - 4, hy + 0.5, hx - 4, hy - 4, hx + 1, hy - 7, hx + 5.4, hy - 4, hx + 4.6, hy - 0.8, hx + 1, hy - 1.6], a.c1, { smooth: true, hi: true }); shp(c, [hx - 1, hy - 6, hx - 7, hy - 9, hx - 4, hy - 4], a.c2, { smooth: true, lw: 0.5 }); glowDot(c, hx + 2.5, hy - 4.2, 1.6, gl, 0.8); }
      else if (a.hat === 'crest') { shp(c, [hx - 4, hy - 1, hx - 3.6, hy - 4.6, hx + 1, hy - 6.6, hx + 4.8, hy - 4, hx + 4, hy - 1.6], a.c1, { smooth: true, hi: true }); shp(c, [hx - 2, hy - 5.5, hx, hy - 11, hx - 6, hy - 13, hx - 10, hy - 6, hx - 4, hy - 3], a.c2 === '#e8e4d0' ? '#d03050' : a.c2, { smooth: true, lw: 0.5 }); glowDot(c, hx + 3, hy - 3.6, 1.4, gl, 0.9); }
      else if (a.hat === 'hood') { shp(c, [hx - 5, hy + 4, hx - 5.4, hy - 3, hx - 1, hy - 8, hx + 4, hy - 4.5, hx + 5.4, hy + 0.5, hx + 2.6, hy - 2.4, hx + 1, hy + 1, hx + 1, hy + 5], a.c1, { smooth: true, hi: true }); eye(hx + 3, hy - 0.4, 0.7, gl); glowDot(c, hx + 3, hy - 0.4, 1.6, gl, 0.5); }
    } else if (h === 'goblin') {
      const big = a.hat === 'boss';
      shp(c, [hx - 1, hy - 1, hx - 9, hy - 3.5, hx - 2, hy + 1.6], sk, { lw: 0.5 }); // ear
      shp(c, [hx - 4.4, hy - 1, hx - 1.4, hy - 5, hx + 3.6, hy - 4.2, hx + 5, hy - 0.6, hx + 6.8, hy + 1.6, hx + 5.4, hy + 4.6, hx + 1, hy + 5.6, hx - 3, hy + 3.8], sk, { smooth: true });
      shp(c, [hx + 4, hy - 1, hx + 8.4, hy + 1.6, hx + 4.8, hy + 2.2], sh(sk, -0.1), { lw: 0.5 }); // nose
      eye(hx + 2.8, hy - 1.4, 0.8, a.glow === '#ff3a1a' ? '#ff2a10' : '#ff4a10'); glowDot(c, hx + 2.8, hy - 1.4, 1.4, '#ff3010', 0.5);
      shp(c, [hx + 1.2, hy + 3, hx + 6, hy + 3, hx + 5.4, hy + 4.4, hx + 1.4, hy + 4.4], '#3a1010', { lw: 0.3 }); for (let i = 0; i < 4; i++) shp(c, [hx + 1.6 + i * 1.1, hy + 3, hx + 2.3 + i * 1.1, hy + 3, hx + 1.95 + i * 1.1, hy + 4], '#f0f0d0', { line: false });
      if (a.hat === 'mohawk') shp(c, [hx - 3, hy - 3.6, hx - 1, hy - 9, hx + 1, hy - 6, hx + 2.6, hy - 9, hx + 3.4, hy - 4], a.hair || '#f30', { lw: 0.5 });
      if (a.hat === 'goggles') { line(c, [hx - 4, hy - 2.6, hx + 4.6, hy - 2.6], '#3a2a1a', 1.2); ell(c, hx + 3, hy - 2.6, 1.8, 1.6, '#c8a03a', { lw: 0.5 }); ell(c, hx + 3, hy - 2.6, 1, 1, '#80c0ff', { lw: 0.3 }); }
      if (a.hat === 'hood') shp(c, [hx - 5, hy + 3, hx - 5, hy - 3, hx, hy - 7, hx + 4.6, hy - 4, hx + 4, hy - 2, hx - 1, hy - 2.5, hx - 1, hy + 4], a.c1, { smooth: true });
      if (big) { shp(c, [hx - 5, hy - 1, hx - 4.6, hy - 5, hx + 0.6, hy - 7, hx + 5, hy - 5, hx + 5, hy - 1.6], '#5a5a5a', { smooth: true, hi: true }); shp(c, [hx - 3, hy - 5, hx - 7, hy - 12, hx - 1, hy - 6.4], '#d0c8a0', { lw: 0.5 }); shp(c, [hx + 2, hy - 6, hx + 4, hy - 13, hx + 4.6, hy - 5], '#d0c8a0', { lw: 0.5 }); }
    } else if (h === 'lizard') {
      shp(c, [hx - 4, hy - 1, hx - 2, hy - 4, hx + 2, hy - 4, hx + 6, hy - 2.4, hx + 10, hy - 0.8, hx + 10.4, hy + 0.8, hx + 6, hy + 1.6, hx + 9.4, hy + 2.6, hx + 5, hy + 3.8, hx - 1, hy + 4, hx - 4, hy + 2], sk, { smooth: true });
      line(c, [hx + 3, hy + 1.4, hx + 9.6, hy + 0.9], sh(sk, -0.6), 0.5); eye(hx + 2.4, hy - 1.6, 0.9, '#ffd040'); line(c, [hx + 2.4, hy - 2.3, hx + 2.4, hy - 0.9], '#111', 0.35);
      for (let i = 0; i < 4; i++) shp(c, [hx - 3 + i * 1.5, hy - 3 + i * 0.2, hx - 6 + i * 1.2, hy - 6 - (i % 2) * 1.2, hx - 1.5 + i * 1.5, hy - 3.4], a.c2 && i % 2 ? a.c2 : sh(sk, -0.25), { lw: 0.4 });
      if (a.hat === 'feather') { for (let i = 0; i < 3; i++) shp(c, [hx - 1, hy - 3.5, hx - 4 + i * 2, hy - 11 - i, hx + 0.5 + i, hy - 4], ['#ff3a3a', '#3ad0ff', '#ffd040'][i], { lw: 0.4, smooth: true }); }
      if (a.hat === 'crown') { shp(c, [hx - 3, hy - 3, hx - 4, hy - 8, hx - 1.5, hy - 5.5, hx, hy - 10, hx + 1.6, hy - 5.5, hx + 4, hy - 8, hx + 3, hy - 3], '#ffd040', { hi: true }); glowDot(c, hx, hy - 5, 1.6, '#40ffd0', 0.9); }
    } else if (h === 'demon' || h === 'imp' || h === 'succubus') {
      const fem = h === 'succubus';
      if (fem) shp(c, [hx - 2, hy - 4, hx - 9, hy, hx - 8, hy + 9, hx - 4, hy + 6, hx - 1, hy + 3], a.hair || '#1a0a1a', { smooth: true, lw: 0.5 });
      if (h === 'imp') shp(c, [hx - 1, hy - 1, hx - 7, hy - 4, hx - 2, hy + 1.2], sk, { lw: 0.5 });
      const jaw = fem ? 3.2 : 4.4;
      shp(c, [hx - 3.8, hy - 2, hx - 1, hy - 4.6, hx + 3, hy - 3.8, hx + 4.4, hy - 1, hx + 5, hy + 1.4, hx + 3.6, hy + jaw, hx + 0.6, hy + jaw + 0.8, hx - 2.6, hy + 3.2, hx - 4, hy + 0.6], sk, { smooth: true });
      eye(hx + 2.6, hy - 0.6, 0.7, gl); glowDot(c, hx + 2.6, hy - 0.6, 1.8, gl, 0.6);
      line(c, [hx + 1.4, hy - 1.8, hx + 4, hy - 1.2], sh(sk, -0.7), 0.6);
      if (fem) { line(c, [hx + 2.4, hy + 2.6, hx + 3.6, hy + 2.4], '#5a0a1a', 0.6); shp(c, [hx - 3, hy - 3.4, hx + 4, hy - 4.4, hx + 3, hy - 2.6, hx - 3.6, hy - 1], a.hair || '#1a0a1a', { smooth: true, lw: 0.4 }); }
      else { shp(c, [hx + 1.4, hy + 2.6, hx + 5, hy + 2.2, hx + 4.6, hy + 3.4, hx + 1.4, hy + 3.6], '#2a0a0a', { lw: 0.3 }); shp(c, [hx + 2, hy + 2.6, hx + 2.6, hy + 4.4, hx + 3, hy + 2.5], '#f0e0c0', { line: false }); }
      if (a.hat === 'horns') { shp(c, [hx - 1.6, hy - 4, hx - 4, hy - 8, hx - 7, hy - 9, hx - 3.6, hy - 6.4, hx + 0.6, hy - 4.2], fem ? '#2a1a1a' : '#3a2a20', { smooth: true, lw: 0.5 }); shp(c, [hx + 1.4, hy - 4, hx + 1, hy - 8, hx - 1.4, hy - 10, hx + 0.8, hy - 9.4, hx + 3, hy - 4], fem ? '#2a1a1a' : '#4a3a2a', { smooth: true, lw: 0.5 }); }
      if (a.hat === 'bighorns') { shp(c, [hx - 2, hy - 3.6, hx - 6, hy - 9, hx - 2, hy - 13, hx + 4, hy - 13, hx + 6, hy - 9, hx + 3, hy - 10, hx - 1, hy - 9.5, hx - 2.6, hy - 6.8, hx + 0, hy - 4], '#d8cfb0', { smooth: true, lw: 0.6 }); for (let i = 0; i < 4; i++) line(c, [hx - 4 + i * 1.6, hy - 9 - i, hx - 3 + i * 1.6, hy - 10.6 - i], '#8a7a5a', 0.4); }
      if (a.magma) { line(c, [hx - 2, hy - 2, hx + 1, hy + 1, hx, hy + 3], '#ffaa30', 0.5); }
    } else if (h === 'grey') {
      const bg = a.bighead ? 1.35 : 1;
      shp(c, [hx - 4.6 * bg, hy - 2 * bg, hx - 3 * bg, hy - 6.5 * bg, hx + 1 * bg, hy - 7.6 * bg, hx + 5 * bg, hy - 5 * bg, hx + 5.2 * bg, hy - 1, hx + 3.4, hy + 2.4, hx + 1, hy + 4, hx - 1.4, hy + 3, hx - 3.4 * bg, hy + 1], sk, { smooth: true, hi: true });
      shp(c, [hx + 1, hy - 2.6, hx + 4.4, hy - 3, hx + 4.8, hy - 1, hx + 2.6, hy + 0.6], '#0a0a12', { smooth: true, lw: 0.4 }); ell(c, hx + 3.6, hy - 2.2, 0.5, 0.4, '#ffffff', { line: false, flat: true });
      if (a.hat === 'psyhalo') { c.strokeStyle = rgba(gl, 0.9); c.lineWidth = 0.8; c.beginPath(); c.ellipse(hx, hy - 9 * bg, 5.5, 1.6, 0, 0, 7); c.stroke(); glowDot(c, hx, hy - 9 * bg, 4, gl, 0.4); }
    } else if (h === 'xeno') {
      shp(c, [hx - 5, hy, hx - 4, hy - 5, hx + 2, hy - 6.6, hx + 7, hy - 4, hx + 8, hy + 0, hx + 6, hy + 3, hx + 9, hy + 5.5, hx + 5, hy + 5, hx + 2, hy + 4.4, hx - 2, hy + 4], a.c1, { smooth: true, hi: true });
      shp(c, [hx + 1.5, hy - 2.6, hx + 7, hy - 2, hx + 6.6, hy - 0.8, hx + 1.5, hy - 1], '#000', { line: false }); c.fillStyle = gl; c.fillRect(hx + 2, hy - 2.2, 4.4, 0.8); glowDot(c, hx + 4.5, hy - 1.8, 2.2, gl, 0.6);
      shp(c, [hx - 3, hy - 5, hx - 8, hy - 9, hx - 4, hy - 3], sh(a.c1, 0.2), { lw: 0.4 });
    }
  }
  function drawHumanoid(c, a, f) {
    const atk = f >= 4, p = (f % 4) * Math.PI / 2, walking = !atk;
    const fly = a.wings && a.build && a.build < 0.8;
    const sw = walking ? Math.sin(p) : 0.15, bob = walking ? -Math.abs(Math.cos(p)) * 0.9 : 0;
    const bulk = a.bulk || 1, slim = a.slim ? 0.85 : 1, bx = bulk * slim;
    c.save(); c.translate(0, bob + (fly ? -6 + Math.sin(p) * 1.5 : 0));
    const hipY = -16, sY = -29, gl = a.glow;
    const legC = a.body === 'bare' || a.body === 'scale' ? a.skin : (a.body === 'coat' ? sh(a.c2, -0.1) : a.c2);
    const bootC = a.body === 'bare' || a.body === 'scale' ? sh(a.skin, -0.25) : '#2a2420';
    // tail
    if (a.tail) { const tw = Math.sin(p) * 2; c.save(); c.beginPath(); c.moveTo(-2, hipY - 1); c.bezierCurveTo(-8, hipY + 2, -12, hipY - 2 + tw, -16, hipY - 5 + tw); c.bezierCurveTo(-12, hipY + 1 + tw, -8, hipY + 4, -1, hipY + 2.5); c.closePath(); c.fillStyle = lg(c, -16, hipY - 6, -2, hipY + 4, a.tail); c.fill(); c.strokeStyle = sh(a.tail, -0.7); c.lineWidth = 0.7; c.stroke(); if (a.head === 'demon' || a.head === 'imp' || a.head === 'succubus') shp(c, [-16, hipY - 5 + tw, -19, hipY - 8 + tw, -18, hipY - 3 + tw], sh(a.tail, -0.3), { lw: 0.4 }); c.restore(); }
    // cape back
    if (a.cape) { const cw = walking ? Math.sin(p + 1) * 1.5 : 1; shp(c, [-3.5 * bx, sY - 0.5, 2 * bx, sY - 1, 0, hipY + 4, -4 + cw, -2, -10 + cw * 1.5, -1.5, -8, hipY + 2], a.cape, { smooth: true }); }
    // wings
    if (a.wings) {
      const wf = fly ? Math.sin(p * 2) : (atk ? 0.6 : Math.sin(p) * 0.2), wc = sh(a.tail || a.c1, -0.25);
      c.save(); c.translate(-2, sY + 2); c.rotate(-0.2 - wf * 0.35);
      shp(c, [0, 0, -6, -10, -16, -14, -22, -9, -18, -6, -19, -2, -14, -1, -13, 3, -7, 1], wc, { smooth: false, alpha: 0.95 });
      line(c, [0, 0, -16, -14], sh(wc, -0.5), 0.7); line(c, [-16, -14, -18, -6], sh(wc, -0.5), 0.5); line(c, [-16, -14, -13, 3], sh(wc, -0.5), 0.5);
      c.restore();
    }
    // backpack
    if (a.pack) { if (a.pack === 'tank') { shp(c, [-8 * bx, sY + 1, -3.5 * bx, sY, -3.5 * bx, hipY + 1, -8 * bx, hipY + 2], '#8a3a1a', { smooth: true, hi: true }); line(c, [-7 * bx, sY + 4, -4.5 * bx, sY + 4], '#c9a43a', 0.6); } else shp(c, [-8 * bx, sY + 1.5, -3.5 * bx, sY + 0.5, -3.5 * bx, hipY + 3, -7.4 * bx, hipY + 3.6], sh(a.c2 || a.c1, -0.2), { hi: true }); }
    // banner
    if (a.banner) { line(c, [-4, hipY, -5, sY - 20], '#3a2a1a', 1); const wv = Math.sin(p) * 1.5; shp(c, [-5, sY - 20, 3, sY - 19 + wv, 2, sY - 12 + wv, -5, sY - 12], a.banner, { smooth: true }); }
    const W = weaponPose(a.weapon, f, sY);
    // far arm (behind)
    const shF = [-2.5 * bx, sY + 1.5], shN = [2.5 * bx, sY + 1.5];
    const armC = a.body === 'bare' || a.body === 'scale' || a.body === 'light' ? a.skin : a.c1;
    const ua = 1.7 * bulk, fa = 1.4 * bulk;
    if (!W.one || a.weapon === 'pistolsword') { const e = ik(shF[0], shF[1], W.fx, W.fy, 6.5, 6.2, -1); limb(c, shF[0], shF[1], e[0], e[1], ua, fa, sh(armC, -0.25)); limb(c, e[0], e[1], e[2], e[3], fa, 1.1, sh(armC, -0.25)); ell(c, e[2], e[3], 1.3, 1.3, sh(a.body === 'armor' || a.body === 'heavy' ? a.c2 : a.skin, -0.25), { lw: 0.4 }); }
    else { const fx = -3 - sw * 2, fy = sY + 10; limb(c, shF[0], shF[1], fx, fy - 4, ua, fa, sh(armC, -0.25)); limb(c, fx, fy - 4, fx + 1, fy + 1, fa, 1.1, sh(armC, -0.25)); }
    // legs
    function leg(ph, near) {
      const col = near ? legC : sh(legC, -0.3), bc = near ? bootC : sh(bootC, -0.3);
      const hx = near ? 1.4 : -1.4, s = walking ? Math.sin(ph) * 0.55 : (near ? 0.25 : -0.2);
      if (a.legs === 'robe') return;
      if (a.legs === 'digi') {
        const kx = hx + Math.cos(Math.PI / 2 - s - 0.5) * 6, ky = hipY + Math.sin(Math.PI / 2 - s - 0.5) * 6;
        const ax = kx - 3 + s * 3, ay = -3.5 - Math.max(0, Math.cos(ph)) * (walking ? 1.5 : 0);
        limb(c, hx, hipY, kx, ky, 2.4 * bulk, 1.6 * bulk, col); limb(c, kx, ky, ax, ay, 1.6 * bulk, 1.1 * bulk, col); limb(c, ax, ay, ax + 3, -0.3, 1.1, 0.9, bc);
        shp(c, [ax + 2, -1.5, ax + 5.5, -0.6, ax + 5, 0.4, ax + 1.6, 0.3], sh(bc, -0.2), { lw: 0.4 }); return;
      }
      const tA = Math.PI / 2 - s, kx = hx + Math.cos(tA) * 8, ky = hipY + Math.sin(tA) * 8;
      const bend = walking ? Math.max(0, -Math.sin(ph + 0.6)) * 0.9 : 0.1, sA = tA + bend, fx = kx + Math.cos(sA) * 7.6, fy = Math.min(-0.8, ky + Math.sin(sA) * 7.6);
      limb(c, hx, hipY, kx, ky, 2.3 * bulk, 1.8 * bulk, col); limb(c, kx, ky, fx, fy, 1.8 * bulk, 1.5 * bulk, near ? bc : sh(bc, 0));
      if (a.body === 'armor' || a.body === 'heavy') ell(c, kx + 0.6, ky, 1.7 * bulk, 1.5 * bulk, near ? a.c1 : sh(a.c1, -0.3), { lw: 0.5 });
      shp(c, [fx - 1.6 * bulk, fy - 1.4, fx + 3.4 * bulk, fy - 0.6, fx + 3.6 * bulk, fy + 0.9, fx - 1.6 * bulk, fy + 0.9], bc, { lw: 0.5 });
    }
    leg(p + Math.PI, false); leg(p, true);
    // torso
    const tC = a.body === 'bare' || a.body === 'scale' ? a.skin : a.c1;
    if (a.legs === 'robe' || a.body === 'robe') {
      const sw2 = walking ? Math.sin(p) * 1.2 : 0;
      shp(c, [-4.2 * bx, sY + 1, 4.6 * bx, sY + 1, 6.6 * bx + sw2, -0.4, 2 + sw2, 0.4, -5.4 * bx + sw2 * 0.5, 0, -6.4 * bx - sw2 * 0.4, -0.6], a.c1, { smooth: false, hi: true });
      line(c, [0.5, sY + 4, 1.5 + sw2 * 0.5, -0.5], sh(a.c1, -0.4), 0.6); shp(c, [-1, sY + 3, 1.5, sY + 3, 2.5 + sw2 * 0.6, 0, -1 + sw2 * 0.3, 0], a.c2, { lw: 0.4 });
      if (a.legs === 'robe' && walking) { shp(c, [3 + sw2 * 2, -1.2, 6.5 + sw2 * 2, -0.6, 6 + sw2 * 2, 0.6, 3 + sw2 * 2, 0.6], '#2a2420', { lw: 0.4 }); }
    }
    const tp = [-4 * bx, hipY + 0.5, 4.2 * bx, hipY + 0.5, 5.6 * bx, -23, 5.4 * bx, sY - 0.5, 2 * bx, sY - 2.2, -3 * bx, sY - 2.2, -5.6 * bx, sY - 0.4, -5.2 * bx, -22];
    shp(c, tp, tC, { smooth: true, hi: true });
    if (a.body === 'coat') { shp(c, [-4.4 * bx, hipY - 0.5, 4.6 * bx, hipY - 0.5, 5.6 * bx + sw * 0.6, hipY + 7, 1, hipY + 6, -5.2 * bx - sw * 0.6, hipY + 6.4], sh(a.c1, -0.08), { hi: true }); line(c, [3 * bx, sY, -1, hipY - 1], sh(a.c2 || '#5a4a30', -0.1), 1.1); line(c, [1, sY - 1, 2.2, hipY + 6], sh(a.c1, -0.45), 0.4); for (let i = 0; i < 3; i++) ell(c, 2.6 * bx, sY + 3 + i * 3.6, 0.45, 0.45, '#c9a43a', { line: false }); }
    if (a.body === 'armor' || a.body === 'heavy') { shp(c, [-2 * bx, sY + 1, 5 * bx, sY + 1.5, 5.4 * bx, -22, 1 * bx, -19.5, -3 * bx, -21], sh(a.c1, 0.08), { smooth: true, hi: true, lw: 0.5 }); line(c, [-3.6 * bx, -19, 4.8 * bx, -19], a.c2, 1); }
    if (a.body === 'light') { line(c, [3.6 * bx, sY, -3 * bx, hipY], sh(a.c2, -0.1), 0.9); shp(c, [-4 * bx, hipY - 1.4, 4.2 * bx, hipY - 1.4, 4.2 * bx, hipY + 0.6, -4 * bx, hipY + 0.6], a.c2, { lw: 0.4 }); }
    if (a.body === 'bare' || a.body === 'scale') {
      line(c, [1.2 * bx, sY + 3, 4.4 * bx, sY + 4.2], sh(a.skin, -0.45), 0.6); line(c, [2.4 * bx, -24, 2.6 * bx, -18], sh(a.skin, -0.4), 0.45); line(c, [1, -21.5, 4.4 * bx, -21.5], sh(a.skin, -0.35), 0.4);
      shp(c, [-4.4 * bx, hipY - 1, 4.6 * bx, hipY - 1, 3.4 + sw, hipY + 6, -0.5, hipY + 4, -3.8 - sw, hipY + 5.4], a.c1, { lw: 0.5 });
      if (a.body === 'scale') { c.save(); poly(c, tp, true); c.clip(); c.strokeStyle = rgba(sh(a.skin, -0.6), 0.5); c.lineWidth = 0.35; for (let y = sY; y < hipY; y += 1.6) for (let x = -6; x < 6; x += 1.8) { c.beginPath(); c.arc(x + (y % 3.2 ? 0.9 : 0), y, 0.9, 0, Math.PI); c.stroke(); } c.restore(); shp(c, [-3 * bx, sY - 1.5, 4 * bx, sY - 1, 3 * bx, sY + 2.5, -2 * bx, sY + 2.5], a.c1, { lw: 0.5, hi: true }); }
      if (a.magma) { line(c, [-2, sY + 2, 1, -24, -1, -20, 2, hipY], '#ffaa30', 0.7); glowDot(c, 0, -22, 4, '#ff6a10', 0.35); }
    }
    // shoulder pads
    if (a.body === 'armor' || a.body === 'heavy') { const s = a.body === 'heavy' ? 1.45 : 1; ell(c, shF[0] - 0.4, sY + 0.6, 3 * s * bulk, 2.3 * s * bulk, sh(a.c1, -0.25), { lw: 0.6 }); }
    // shield
    if (a.shield) { const sx = 4.5 * bx, sy = sY + 7; ell(c, sx, sy, 3.6 * bulk, 6.6 * bulk, a.shield, { lw: 0.8 }); ell(c, sx + 0.4, sy, 2.2 * bulk, 4.4 * bulk, sh(a.shield, -0.2), { lw: 0.5 }); glowDot(c, sx + 0.5, sy, 2.2, a.glow, 0.7); }
    // head
    const nH = a.head === 'grey' && a.bighead ? 1 : 0;
    limb(c, 0.6, sY - 1.5, 1, sY - 4, 1.6, 1.5, a.skin);
    drawHead(c, a, 1, sY - 6.6 - nH, f);
    // weapon + near arm
    if (a.weapon !== 'longbow') drawWeapon(c, a, a.weapon, W, f);
    if (W.shoulder) { const e = ik(shN[0], shN[1], W.gx, W.gy, 6.5, 6.2, 1); limb(c, shN[0], shN[1], e[0], e[1], ua, fa, armC); limb(c, e[0], e[1], e[2], e[3], fa, 1.2, armC); }
    else { const e = ik(shN[0], shN[1], W.gx, W.gy, 6.5, 6.4, 1); limb(c, shN[0], shN[1], e[0], e[1], ua, fa, armC); limb(c, e[0], e[1], e[2], e[3], fa, 1.2, armC); if (a.weapon === 'claws') { for (let i = 0; i < 3; i++) line(c, [e[2], e[3], e[2] + 2.6, e[3] - 1 + i], '#f0e0c0', 0.5); } }
    ell(c, W.gx, W.gy, 1.35 * bulk, 1.35 * bulk, a.body === 'armor' || a.body === 'heavy' ? a.c2 : (a.body === 'coat' ? '#3a2a1a' : a.skin), { lw: 0.4 });
    if (a.weapon === 'longbow') drawWeapon(c, a, a.weapon, W, f);
    if (a.body === 'armor' || a.body === 'heavy') { const s = a.body === 'heavy' ? 1.45 : 1; ell(c, shN[0] + 0.5, sY + 0.6, 3.2 * s * bulk, 2.4 * s * bulk, a.c1, { lw: 0.6 }); line(c, [shN[0] - 2 * s, sY + 2.4 * s, shN[0] + 3 * s, sY + 2.4 * s], a.c2, 0.7); }
    if (a.weapon === 'staff' && atk) glowDot(c, W.gx + 3, W.gy - 6, 4, gl, 0.4);
    c.restore();
  }

  // ================= OTHER BODY TYPES =================
  function drawBlob(c, a, f) {
    const p = (f % 4) * Math.PI / 2, atk = f >= 4;
    const S = { small: 0.75, spitter: 1.0, bulwark: 1.6, nucleus: 1.5, colossus: 3.0 }[a.sub] || 1;
    const sq = atk ? (f === 5 ? 1.25 : 0.82) : 1 + Math.sin(p) * 0.09, w = 9 * S * (2 - sq) * 0.95 + 1, h = 10 * S * sq;
    c.save();
    const bp = [-w, 0, -w * 1.05, -h * 0.45, -w * 0.6, -h * 0.95, 0, -h * 1.1, w * 0.7, -h * 0.9, w * 1.05, -h * 0.4, w, 0];
    // inner stuff
    poly(c, bp, true); const g = c.createRadialGradient(-w * 0.3, -h * 0.7, 1, 0, -h * 0.4, w * 1.3); g.addColorStop(0, rgba(sh(a.c1, 0.6), 0.95)); g.addColorStop(0.5, rgba(a.c1, 0.85)); g.addColorStop(1, rgba(sh(a.c1, -0.5), 0.92)); c.fillStyle = g; c.fill();
    c.save(); poly(c, bp, true); c.clip();
    if (a.sub === 'bulwark' || a.sub === 'colossus') { c.globalAlpha = 0.45; ell(c, -w * 0.2, -h * 0.4, 2.4 * S, 2 * S, '#e8e0c8', { lw: 0.5 }); ell(c, -w * 0.2 - 1 * S, -h * 0.42, 0.6 * S, 0.7 * S, '#222', { line: false, flat: true }); ell(c, -w * 0.2 + 0.8 * S, -h * 0.42, 0.6 * S, 0.7 * S, '#222', { line: false, flat: true }); c.globalAlpha = 1; }
    if (a.sub === 'colossus') { c.globalAlpha = 0.4; shp(c, [w * 0.1, -h * 0.25, w * 0.6, -h * 0.3, w * 0.55, -h * 0.1, w * 0.1, -h * 0.05], '#5a6a3a'); line(c, [w * 0.5, -h * 0.25, w * 0.9, -h * 0.35], '#444', 2); c.globalAlpha = 1; }
    if (a.sub === 'nucleus') { for (let i = 0; i < 6; i++) { c.strokeStyle = rgba(sh(a.c1, -0.4), 0.7); c.lineWidth = 0.7; c.beginPath(); c.arc(-w * 0.2 + (i % 3) * w * 0.3, -h * 0.75 + Math.floor(i / 3) * h * 0.25, w * 0.22, 0.3, 2.8); c.stroke(); } glowDot(c, 0, -h * 0.35, 5 * S, a.glow, 0.7); }
    else glowDot(c, w * 0.1, -h * 0.35, 3 * S, sh(a.c1, -0.3), 0.6);
    for (let i = 0; i < 4 * S; i++) { const bx = Math.sin(i * 7.3) * w * 0.7, by = -h * (0.2 + (i * 0.37 % 0.7)); c.strokeStyle = rgba('#ffffff', 0.4); c.lineWidth = 0.4; c.beginPath(); c.arc(bx, by, 0.6 + (i % 3) * 0.4, 0, 7); c.stroke(); }
    c.restore();
    poly(c, bp, true); c.strokeStyle = rgba(sh(a.c1, -0.7), 0.9); c.lineWidth = 0.9; c.stroke();
    // shine
    c.fillStyle = rgba('#ffffff', 0.55); c.beginPath(); c.ellipse(-w * 0.4, -h * 0.75, w * 0.22, h * 0.1, -0.5, 0, 7); c.fill();
    // eyes
    const ne = a.sub === 'colossus' ? 5 : a.sub === 'nucleus' ? 3 : 2;
    for (let i = 0; i < ne; i++) { const ex = w * 0.25 + i * w * 0.18 - (ne > 2 ? w * 0.2 : 0), ey = -h * (0.62 + (i % 2) * 0.12); ell(c, ex, ey, 1.4 * Math.sqrt(S), 1.6 * Math.sqrt(S), '#fff8d0', { lw: 0.4 }); ell(c, ex + 0.4, ey, 0.7 * Math.sqrt(S), 0.9 * Math.sqrt(S), '#111', { line: false, flat: true }); }
    if (a.sub === 'spitter') { shp(c, [w * 0.6, -h * 0.5, w * 1.5, -h * 0.65 - (atk ? 2 : 0), w * 1.55, -h * 0.4, w * 0.7, -h * 0.25], sh(a.c1, -0.15), { smooth: true }); ell(c, w * 1.52, -h * 0.52 - (atk ? 1 : 0), 0.9, 1.3, '#1a3a0a', { line: false, flat: true }); if (f === 5) glowDot(c, w * 1.7, -h * 0.55, 3, a.glow, 0.8); }
    if (a.sub === 'colossus' || a.sub === 'bulwark') { const ps = Math.sin(p) * 2; shp(c, [w * 0.7, -h * 0.4, w * 1.2 + ps, -h * 0.6, w * 1.4 + (atk ? 4 : 0), -h * 0.3, w * 0.9, -h * 0.15], rgba(a.c1, 1) && a.c1, { smooth: true, alpha: 0.85 }); }
    // drip
    c.fillStyle = rgba(sh(a.c1, -0.2), 0.8); c.beginPath(); c.ellipse(0, 0, w * 1.1, 1.4 * S, 0, 0, 7); c.fill();
    c.restore();
  }
  function drawJelly(c, a, f) {
    const p = (f % 4) * Math.PI / 2, pul = Math.sin(p) * 0.12;
    c.save(); c.translate(0, -14);
    for (let i = 0; i < 6; i++) { const x = -5 + i * 2; c.strokeStyle = rgba(sh(a.c1, 0.3), 0.7); c.lineWidth = 0.8; c.beginPath(); c.moveTo(x, 0); c.bezierCurveTo(x + Math.sin(p + i) * 2, 4, x - Math.sin(p + i) * 2, 8, x + Math.sin(p + i * 2) * 1.5, 12); c.stroke(); }
    const w = 8 * (1 + pul), h = 7 * (1 - pul);
    const bp = [-w, 0, -w * 0.9, -h * 0.7, 0, -h * 1.1, w * 0.9, -h * 0.7, w, 0, w * 0.5, 1.5, 0, 0.8, -w * 0.5, 1.5];
    poly(c, bp, true); const g = c.createRadialGradient(-2, -5, 0.5, 0, -2, w * 1.2); g.addColorStop(0, rgba('#ffffff', 0.9)); g.addColorStop(0.3, rgba(a.c1, 0.75)); g.addColorStop(1, rgba(sh(a.c1, -0.5), 0.85)); c.fillStyle = g; c.fill(); c.strokeStyle = rgba(sh(a.c1, -0.6), 0.9); c.lineWidth = 0.7; c.stroke();
    for (let i = 0; i < 4; i++) glowDot(c, -4 + i * 2.6, -3 - (i % 2) * 1.5, 1.8, a.glow, 0.9);
    if (f === 5) glowDot(c, 0, -3, 12, a.glow, 0.5);
    c.restore();
  }
  function drawGhost(c, a, f) {
    const p = (f % 4) * Math.PI / 2, atk = f >= 4, fl = Math.sin(p) * 1.2;
    const S = { wisp: 0.8, knight: 1.15, banshee: 1.05, lantern: 1.05, reaper: 1.35, titan: 2.6 }[a.sub] || 1;
    c.save(); c.translate(0, -4 + fl); c.scale(S, S);
    c.shadowColor = a.glow; c.shadowBlur = 6;
    const tail = (col, w = 5, top = -22) => { const g = c.createLinearGradient(0, top, 0, 4); g.addColorStop(0, rgba(col, 0.9)); g.addColorStop(0.7, rgba(col, 0.55)); g.addColorStop(1, rgba(col, 0)); c.fillStyle = g; c.beginPath(); c.moveTo(-w, top + 4); c.bezierCurveTo(-w - 1, top + 14, -w * 0.6 + Math.sin(p) * 2, -2, -2 + Math.sin(p + 1) * 3, 4); c.lineTo(1 + Math.sin(p + 2) * 2, 0); c.lineTo(4 + Math.sin(p) * 3, 3); c.bezierCurveTo(w * 0.6, -4, w + 1, top + 14, w, top + 4); c.closePath(); c.fill(); };
    if (a.sub === 'wisp') {
      tail(a.c1, 4, -14); c.shadowBlur = 10; ell(c, 0, -14, 5, 5.5, a.c1, { alpha: 0.85, line: false });
      c.shadowBlur = 0; ell(c, -1.5, -14.5, 1.2, 1.6, '#062030', { line: false, flat: true }); ell(c, 2, -14.5, 1.2, 1.6, '#062030', { line: false, flat: true }); shp(c, [-1, -11.5, 1, -11.5, 0.6, -10.5, -0.8, -10.5], '#062030', { line: false, flat: true });
      glowDot(c, 0, -14, 9, a.glow, 0.4);
    } else if (a.sub === 'knight' || a.sub === 'titan') {
      tail(a.c1, 6, -20);
      c.globalAlpha = 0.85;
      shp(c, [-5.5, -28, 5.5, -28, 6, -20, 3, -12, -3, -12, -6, -20], a.metal || '#8a9aa0', { hi: true });
      ell(c, -5.5, -27, 3, 2.4, sh(a.metal, -0.2)); ell(c, 5.5, -27, 3, 2.4, a.metal);
      shp(c, [-3.5, -30, -3.6, -35, 0, -37.5, 3.8, -35, 4, -30], sh(a.metal, 0.1), { smooth: true, hi: true }); c.fillStyle = '#04141c'; c.fillRect(-1, -34, 4.6, 1.4); glowDot(c, 2, -33.3, 2, a.glow, 0.9);
      shp(c, [0, -37, -3, -42, -8, -41, -4, -38], a.sub === 'titan' ? '#c0f0ff' : '#5a8aa8', { smooth: true, lw: 0.4 });
      if (a.sub === 'titan') { shp(c, [-3.6, -37, -3, -41, -1.4, -38.5, 0, -42, 1.4, -38.5, 3, -41, 3.6, -37], '#c0e8ff', { lw: 0.4 }); }
      // sword
      c.save(); c.translate(6, -20); c.rotate(atk ? (f === 5 ? 0.4 : -2) : -0.9); shp(c, [0, -0.8, 18, -0.6, 20, 0, 18, 0.6, 0, 0.8], '#c0e8f0', { hi: true, lw: 0.4 }); shp(c, [-0.4, -2.6, 0.4, -2.6, 0.4, 2.6, -0.4, 2.6], '#6a7a8a'); c.restore();
      limb(c, 4, -26, 6, -20, 1.6, 1.4, a.metal);
      c.globalAlpha = 1;
    } else if (a.sub === 'banshee') {
      // flowing hair behind
      shp(c, [-2, -30, -12 + Math.sin(p) * 2, -26, -16 + Math.sin(p + 1) * 3, -16, -8, -20, -3, -22], rgba('#e0f0ff', 1) && '#d0e0ff', { smooth: true, alpha: 0.6, line: false });
      tail(a.c1, 5.5, -24);
      ell(c, 0.5, -29, 3.6, 4.2, '#e8f4ff', { alpha: 0.9, line: false });
      ell(c, 2, -29.5, 0.8, 1, '#102030', { line: false, flat: true }); ell(c, 2.6, -26.6, 0.9, atk ? 1.6 : 0.8, '#102030', { line: false, flat: true });
      limb(c, 2, -22, 8, atk ? -30 : -18, 1, 0.7, '#e0e8ff', { alpha: 0.7, line: false });
      if (atk) glowDot(c, 4, -27, 9, a.glow, 0.5);
    } else if (a.sub === 'lantern' || a.sub === 'reaper') {
      const robe = a.sub === 'reaper' ? '#14141e' : a.c1;
      const g = c.createLinearGradient(0, -32, 0, 4); g.addColorStop(0, robe); g.addColorStop(0.7, rgba(robe, 0.8)); g.addColorStop(1, rgba(robe, 0));
      c.fillStyle = g; c.beginPath(); c.moveTo(-5, -26); c.quadraticCurveTo(-1, -38, 4, -33); c.lineTo(6, -24); c.bezierCurveTo(7, -10, 6, -2, 5 + Math.sin(p) * 2, 4); c.lineTo(1, 0); c.lineTo(-2 + Math.sin(p + 1) * 2, 4); c.lineTo(-5, -1); c.bezierCurveTo(-7, -10, -7, -18, -5, -26); c.fill(); c.strokeStyle = rgba(sh(robe, -0.5), 0.8); c.lineWidth = 0.6; c.stroke();
      c.fillStyle = '#020408'; c.beginPath(); c.ellipse(2, -29.5, 2.6, 3.2, 0.2, 0, 7); c.fill();
      if (a.sub === 'reaper') { ell(c, 2.4, -29.4, 2, 2.6, '#d8d4c8', { lw: 0.4 }); ell(c, 2, -30, 0.6, 0.7, '#000', { line: false, flat: true }); ell(c, 3.6, -30, 0.6, 0.7, '#000', { line: false, flat: true }); glowDot(c, 2, -30, 1.6, a.glow, 1); glowDot(c, 3.6, -30, 1.6, a.glow, 1);
        c.save(); c.translate(5, -20); c.rotate(atk ? (f === 5 ? 0.9 : -1.4) : -0.3); line(c, [0, 10, 0, -18], '#3a2a20', 1.1); c.beginPath(); c.moveTo(0, -18); c.quadraticCurveTo(12, -20, 16, -10); c.quadraticCurveTo(10, -15, 0, -15); c.fillStyle = '#c8d0d8'; c.fill(); c.strokeStyle = '#4a5a6a'; c.lineWidth = 0.5; c.stroke(); glowDot(c, 10, -16, 3, a.glow, 0.5); c.restore(); }
      else { glowDot(c, 2.4, -29.5, 1.2, a.glow, 1); glowDot(c, 3.6, -29.5, 1.2, a.glow, 1); line(c, [6, -22, 7, 2], '#4a3a2a', 0.9); line(c, [6, -22, 12, -24], '#4a3a2a', 0.8); line(c, [12, -24, 12, -20], '#888', 0.4); shp(c, [10.4, -20, 13.6, -20, 13.2, -15, 10.8, -15], '#5a5040', { alpha: 0.9 }); glowDot(c, 12, -17.5, 7 + (atk ? 3 : 0), a.glow, 0.85); }
    }
    c.restore();
  }
  function drawQuad(c, a, f) {
    const p = (f % 4) * Math.PI / 2, atk = f >= 4, walk = !atk;
    c.save();
    if (a.sub === 'raptor') {
      const bob = walk ? -Math.abs(Math.cos(p)) * 1.2 : 0; c.translate(0, bob);
      const leg = (ph, near) => { const col = near ? a.c1 : sh(a.c1, -0.3); const s = walk ? Math.sin(ph) * 0.7 : 0.2; const hx = -2, hy = -14; const kx = hx + Math.cos(Math.PI / 2 - s - 0.6) * 7, ky = hy + Math.sin(Math.PI / 2 - s - 0.6) * 7; const ax = kx - 4 + s * 3, ay = -3; limb(c, hx, hy, kx, ky, 3.4, 2, col); limb(c, kx, ky, ax, ay, 1.8, 1.1, col); shp(c, [ax - 1, -1.5, ax + 4, -0.5, ax + 5, 0.5, ax - 1, 0.5], sh(col, -0.3), { lw: 0.4 }); line(c, [ax + 1, -1, ax + 2, -3], '#e0d8c0', 0.5); };
      leg(p + Math.PI, false);
      shp(c, [-6, -18, -18, -20 + Math.sin(p) * 1.5, -24, -21 + Math.sin(p) * 2.5, -16, -15, -5, -11], sh(a.c1, -0.1), { smooth: true }); // tail
      shp(c, [-8, -17, -2, -21, 6, -20, 9, -17, 6, -12, -2, -10, -7, -12], a.c1, { smooth: true, hi: true });
      for (let i = 0; i < 5; i++) shp(c, [-6 + i * 3, -20, -4.5 + i * 3, -23, -3 + i * 3, -20.5], a.c2, { lw: 0.3 });
      shp(c, [6, -19, 10, -25, 13, -26, 14, -23, 9, -15], a.c1, { smooth: true }); // neck
      const jaw = atk ? (f === 5 ? 2.5 : 1) : 0.4;
      shp(c, [11, -27, 15, -29, 21, -27.5, 22, -26, 16, -25.4], a.c1, { smooth: true, hi: true }); shp(c, [13, -25.4, 21, -25.6 + jaw, 20, -24 + jaw, 14, -23.6], sh(a.c1, -0.2), { smooth: true });
      for (let i = 0; i < 4; i++) line(c, [15 + i * 1.5, -25.6, 15.4 + i * 1.5, -24.8], '#f0e8d0', 0.4);
      c.fillStyle = '#ffd040'; c.beginPath(); c.arc(15, -27.6, 0.8, 0, 7); c.fill(); c.fillStyle = '#000'; c.fillRect(14.8, -28.2, 0.4, 1.2);
      limb(c, 8, -16, 11, -12, 1, 0.8, a.c1);
      leg(p, true);
      // rider (skink)
      if (a.rider) { const r = { kind: 'hum', head: 'lizard', hat: 'feather', body: 'bare', skin: '#3ab8a0', c1: '#2a6a8a', c2: '#d8b040', weapon: 'spear', tail: null, glow: '#ffd040', legs: 'digi' }; c.save(); c.translate(1, -15); c.scale(0.7, 0.7); const rf = atk ? f : 0; drawRiderTop(c, r, rf); c.restore(); }
    } else if (a.sub === 'behemoth' || a.sub === 'dino') {
      const dino = a.sub === 'dino', S = dino ? 1.2 : 1.1;
      c.scale(S, S);
      const leg = (x, ph, near) => { const col = near ? a.c1 : sh(a.c1, -0.35); const s = walk ? Math.sin(ph) * 0.4 : 0; const kx = x + Math.sin(s) * 5, ky = -9; limb(c, x, -18, kx, ky, 4.6, 3.6, col); limb(c, kx, ky, kx + Math.sin(s) * 2, -1, 3.6, 3.4, col); shp(c, [kx - 4, -2.5, kx + 4.6, -2.5, kx + 5, 0.5, kx - 4, 0.5], sh(col, -0.3), { lw: 0.5 }); };
      leg(-14, p + Math.PI, false); leg(10, p, false);
      shp(c, [-18, -26, -32, -22 + Math.sin(p), -36, -16 + Math.sin(p) * 1.5, -24, -14], sh(a.c1, -0.15), { smooth: true }); // tail
      shp(c, [-22, -24, -14, -33, 4, -34, 16, -28, 20, -20, 14, -12, -6, -11, -20, -14], a.c1, { smooth: true, hi: true });
      c.save(); poly(c, [-22, -24, -14, -33, 4, -34, 16, -28, 20, -20, 14, -12, -6, -11, -20, -14], true); c.clip(); c.fillStyle = rgba('#000', 0.18); c.fillRect(-25, -16, 50, 6); for (let i = 0; i < 9; i++) { line(c, [-18 + i * 4.5, -32, -16 + i * 4.5, -14], rgba(sh(a.c1, -0.5), 0.4), 0.6); } c.restore();
      if (!dino) { for (let i = 0; i < 7; i++) shp(c, [-16 + i * 5, -31 - (i % 2), -13.5 + i * 5, -38 - (i % 2) * 2, -11 + i * 5, -31.5], '#2a1a1a', { lw: 0.4 }); line(c, [-12, -25, -4, -20, 4, -26, 10, -21], '#ff8a20', 0.9); glowDot(c, -2, -22, 8, '#ff5a10', 0.35); }
      // head
      if (dino) {
        shp(c, [14, -30, 18, -42, 26, -44, 30, -36, 26, -26], a.c2, { smooth: true, hi: true }); // frill
        for (let i = 0; i < 5; i++) ell(c, 17 + i * 2.6, -41 + Math.abs(i - 2) * 1.6, 1, 1, '#c03a2a', { lw: 0.3 });
        shp(c, [18, -30, 26, -32, 34, -27, 36, -22, 30, -19, 22, -20], a.c1, { smooth: true, hi: true });
        shp(c, [28, -30, 38, -38, 30, -28], '#f0e8d0', { lw: 0.5 }); shp(c, [24, -31, 30, -42, 26, -30.5], '#f0e8d0', { lw: 0.5 }); shp(c, [33, -25, 39, -27, 35, -23], '#f0e8d0', { lw: 0.5 });
        c.fillStyle = '#111'; c.beginPath(); c.arc(27, -27.5, 1, 0, 7); c.fill();
      } else {
        shp(c, [14, -28, 24, -32, 31, -28, 32, -21, 24, -17, 16, -19], a.c1, { smooth: true, hi: true });
        const jaw = atk ? 4 : 0.5; shp(c, [18, -19, 30, -20 + jaw, 29, -16 + jaw, 20, -15], sh(a.c1, -0.25), { smooth: true }); glowDot(c, 30, -20 + jaw / 2, atk ? 9 : 4, '#ff7a10', 0.8);
        shp(c, [20, -30, 18, -40, 14, -44, 19, -41, 24, -31], '#d8cfb0', { smooth: true, lw: 0.5 }); shp(c, [25, -31, 28, -40, 26, -45, 30, -40, 28, -30], '#c8bfa0', { smooth: true, lw: 0.5 });
        glowDot(c, 26, -26, 2.4, '#ffcc30', 1);
      }
      leg(-10, p, true); leg(14, p + Math.PI, true);
      if (a.howdah) {
        shp(c, [-12, -33, 8, -33, 9, -44, -13, -44], '#8a6a3a', { hi: true }); shp(c, [-14, -46, 10, -46, 8, -43, -12, -43], a.c2, { hi: true }); for (let i = 0; i < 4; i++) shp(c, [-11 + i * 5.5, -44, -9 + i * 5.5, -44, -9 + i * 5.5, -34, -11 + i * 5.5, -34], '#5a3a1a', { lw: 0.3 });
        c.save(); c.translate(2, -49); shp(c, [-4, -3, 4, -3, 5, 3, -4, 3], '#d8b040', { hi: true }); shp(c, [4, -1.6, 15 - (f === 5 ? 2 : 0), -1.4, 15 - (f === 5 ? 2 : 0), 1.4, 4, 1.6], '#c8a030', { hi: true }); glowDot(c, 15, 0, 3, '#ffe060', 0.9); c.restore();
        ell(c, -7, -50, 2.4, 2.6, '#3ab8a0', { lw: 0.4 }); shp(c, [-7, -52, -9, -57, -6, -53], '#ff3a3a', { lw: 0.3 });
      }
    }
    c.restore();
  }
  function drawRiderTop(c, a, f) {
    // simplified upper body for riders
    const W = { gx: 6, gy: -26, fx: -2, fy: -24, ang: f === 5 ? 0 : -0.35 };
    shp(c, [-3.5, -16, 3.6, -16, 4.6, -24, 4.4, -29.5, 1.6, -31, -2.6, -31, -4.6, -29, -4.2, -22], a.skin, { smooth: true, hi: true });
    limb(c, 0.6, -30.5, 1, -33, 1.4, 1.3, a.skin); drawHead(c, a, 1, -35.6, f);
    drawWeapon(c, a, 'spear', W, f); const e = ik(2.5, -27.5, W.gx, W.gy, 5.5, 5.5, 1); limb(c, 2.5, -27.5, e[0], e[1], 1.4, 1.2, a.skin); limb(c, e[0], e[1], W.gx, W.gy, 1.2, 1, a.skin);
  }
  function drawTank(c, a, f) {
    const p = f % 4, fire = f === 5; c.save();
    // tracks
    const tr = '#2a2826';
    shp(c, [-30, -4, 28, -4, 32, -9, 32, -14, -32, -14, -34, -9], tr, { hi: true });
    for (let i = 0; i < 8; i++) { ell(c, -26 + i * 7.4, -8.6, 2.8, 2.8, '#4a4844', { lw: 0.5 }); ell(c, -26 + i * 7.4, -8.6, 1, 1, '#222', { line: false, flat: true }); }
    c.strokeStyle = '#151412'; c.lineWidth = 0.8; for (let i = 0; i < 16; i++) { const x = -32 + ((i * 4 + p) % 64); c.beginPath(); c.moveTo(x, -4); c.lineTo(x, -5.5); c.stroke(); c.beginPath(); c.moveTo(x, -13.6); c.lineTo(x, -14.6); c.stroke(); }
    // hull side + top
    shp(c, [-33, -14, 30, -14, 36, -20, 34, -26, -30, -26, -35, -20], a.c1, { hi: true });
    shp(c, [-30, -26, 34, -26, 28, -34, -26, -34], sh(a.c1, 0.18), { hi: true });
    shp(c, [-35, -20, -33, -14, -30, -14, -30, -26], sh(a.c1, -0.3));
    for (let i = 0; i < 9; i++) ell(c, -28 + i * 7, -17, 0.6, 0.6, sh(a.c1, 0.3), { line: false, flat: true });
    // sponson and stowage
    shp(c, [-22, -24, -10, -24, -10, -18, -22, -18], a.c2, { hi: true }); shp(c, [-26, -36, -20, -36, -20, -42, -26, -42], '#3a3430'); shp(c, [-24, -42, -22, -42, -22, -48, -24, -48], '#2a2420');
    // emblem (sun)
    ell(c, 18, -20, 3.4, 3.4, a.c2, { lw: 0.5 }); for (let i = 0; i < 8; i++) { const an = i * Math.PI / 4; line(c, [18 + Math.cos(an) * 3.6, -20 + Math.sin(an) * 3.6, 18 + Math.cos(an) * 5.4, -20 + Math.sin(an) * 5.4], '#c9a43a', 0.8); } ell(c, 18, -20, 2, 2, '#c9a43a', { lw: 0.3 });
    // turret
    const rec = fire ? -4 : 0;
    shp(c, [-12, -34, 14, -34, 18, -39, 14, -46, -10, -46, -14, -40], sh(a.c1, 0.05), { hi: true, smooth: false });
    shp(c, [14 + rec, -42, 44 + rec, -41.4, 44 + rec, -38.6, 14 + rec, -38], a.metal || '#666', { hi: true }); shp(c, [40 + rec, -42.4, 47 + rec, -42.4, 47 + rec, -37.6, 40 + rec, -37.6], '#3a3a36');
    ell(c, -2, -46, 4.4, 1.8, sh(a.c1, -0.2), { lw: 0.5 }); shp(c, [-6, -47, 0, -47, 0, -51, -6, -51], '#3a3a36');
    line(c, [6, -46, 4, -60], '#222', 0.5);
    if (fire) glowDot(c, 50, -40, 12, a.glow || '#fa0', 1);
    c.restore();
  }
  function drawWalker(c, a, f) {
    const p = (f % 4) * Math.PI / 2, atk = f >= 4, walk = !atk; c.save();
    const bob = walk ? -Math.abs(Math.cos(p)) * 1.5 : 0;
    if (a.sub === 'construct') {
      const leg = (ph, near) => { const col = near ? a.c1 : sh(a.c1, -0.3); const s = walk ? Math.sin(ph) * 0.45 : 0.1; const hx = near ? 2 : -2, hy = -30 + bob; const kx = hx + Math.cos(Math.PI / 2 - s - 0.45) * 15, ky = hy + Math.sin(Math.PI / 2 - s - 0.45) * 15; const ax = kx - 6 + s * 6, ay = -2; limb(c, hx, hy, kx, ky, 3.2, 2.4, col); limb(c, kx, ky, ax, ay, 2.4, 1.6, col); shp(c, [ax - 3, -2, ax + 5, -1, ax + 4, 0.6, ax - 3, 0.6], sh(col, -0.2), { lw: 0.5 }); glowDot(c, kx, ky, 2, a.glow, 0.6); };
      leg(p + Math.PI, false);
      c.translate(0, bob);
      shp(c, [-7, -30, 7, -30, 10, -44, 8, -54, -8, -54, -10, -44], a.c1, { smooth: true, hi: true });
      shp(c, [-3, -36, 3, -36, 5, -48, 0, -52, -5, -48], a.c2, { smooth: true }); glowDot(c, 0, -44, 4, a.glow, 0.9);
      shp(c, [-3, -54, 3, -54, 5, -58, 2, -66, -1, -66, -4, -59], a.c1, { smooth: true, hi: true }); shp(c, [0, -66, -3, -74, -10, -76, -4, -64], a.c2, { smooth: true, lw: 0.4 }); c.fillStyle = '#062420'; c.fillRect(0, -61, 5, 1.6); glowDot(c, 3, -60.2, 2.4, a.glow, 1);
      ell(c, -9, -51, 4, 3, sh(a.c1, -0.2)); limb(c, -9, -51, -10, -38, 2, 1.6, sh(a.c1, -0.25));
      c.translate(0, -bob);
      leg(p, true);
      c.translate(0, bob);
      ell(c, 9, -51, 4.4, 3.2, a.c1); c.save(); c.translate(10, -46); c.rotate(atk ? -0.05 : 0.5); shp(c, [-2, -3, 18, -2.4, 22, 0, 18, 2.4, -2, 3], a.c1, { smooth: true, hi: true }); glowDot(c, 22, 0, f === 5 ? 8 : 3, a.glow, 0.9); line(c, [2, 0, 18, 0], a.c2, 0.8); c.restore();
    } else { // stompa
      const leg = (ph, near) => { const col = near ? a.metal : sh(a.metal, -0.3); const s = walk ? Math.sin(ph) * 3 : 0; const x = near ? 5 : -5; shp(c, [x - 4 + s * 0.3, -22 + bob, x + 4 + s * 0.3, -22 + bob, x + 3.5 + s, -6, x - 3.5 + s, -6], col, { hi: true }); shp(c, [x - 6 + s, -6, x + 6 + s, -6, x + 7 + s, 0, x - 7 + s, 0], sh(col, -0.2), { hi: true }); ell(c, x + s * 0.5, -13, 2.4, 2.4, '#3a3a36', { lw: 0.4 }); };
      leg(p + Math.PI, false);
      c.translate(0, bob);
      shp(c, [-16, -20, 16, -20, 20, -38, 14, -58, -2, -66, -16, -58, -20, -38], a.c1, { hi: true });
      c.save(); poly(c, [-16, -20, 16, -20, 20, -38, 14, -58, -2, -66, -16, -58, -20, -38], false); c.clip(); for (let i = 0; i < 6; i++) line(c, [-20, -24 - i * 7, 22, -26 - i * 7], rgba('#000', 0.25), 0.6); for (let i = 0; i < 20; i++) ell(c, -16 + (i % 5) * 8, -24 - Math.floor(i / 5) * 9, 0.6, 0.6, '#c8b090', { line: false, flat: true }); shp(c, [-20, -40, 22, -44, 22, -50, -20, -46], a.c2, { line: false }); c.restore();
      // face
      shp(c, [2, -38, 14, -38, 13, -30, 3, -30], '#2a2a26'); for (let i = 0; i < 5; i++) shp(c, [3 + i * 2, -38, 4.6 + i * 2, -38, 3.8 + i * 2, -35], '#e0d8c0', { lw: 0.3 }); for (let i = 0; i < 5; i++) shp(c, [3 + i * 2, -30, 4.6 + i * 2, -30, 3.8 + i * 2, -33], '#e0d8c0', { lw: 0.3 });
      glowDot(c, 6, -46, 2.6, '#ff3010', 1); glowDot(c, 12, -46, 2.6, '#ff3010', 1);
      shp(c, [-12, -60, -8, -60, -8, -74, -12, -74], '#4a4a44', { hi: true }); shp(c, [-4, -64, -1, -64, -1, -76, -4, -76], '#4a4a44', { hi: true });
      // banner
      line(c, [-14, -58, -16, -86], '#3a2a1a', 1); shp(c, [-16, -86, -4, -84 + Math.sin(p) * 2, -6, -74 + Math.sin(p) * 2, -15, -76], a.c2, { smooth: true }); ell(c, -10, -80, 2, 2, '#f0f0e0', { lw: 0.3 });
      c.translate(0, -bob);
      leg(p, true);
      c.translate(0, bob);
      // arms: big shoota and cannon
      c.save(); c.translate(17, -44); shp(c, [-3, -4, 16, -4, 16, 4, -3, 4], '#5a5a50', { hi: true }); for (let i = 0; i < 3; i++) shp(c, [16, -3 + i * 2.4, 24 - (f === 5 ? 1.5 : 0), -3 + i * 2.4, 24 - (f === 5 ? 1.5 : 0), -1.8 + i * 2.4, 16, -1.8 + i * 2.4], '#2a2a26', { lw: 0.3 }); if (f === 5) glowDot(c, 26, -1, 7, '#ffcc40', 1); c.restore();
      c.save(); c.translate(-18, -30); shp(c, [-4, -4, 4, -4, 8, 4, -4, 6], '#6a6a5a', { hi: true }); shp(c, [6, -2, 20, -3, 20, 3, 6, 2], '#3a3a36', { hi: true }); c.restore();
    }
    c.restore();
  }
  function drawSkimmer(c, a, f) {
    const p = (f % 4) * Math.PI / 2, fire = f === 5; c.save(); c.translate(0, -14 + Math.sin(p) * 1.2);
    glowDot(c, -4, 4, 14, a.glow, 0.35);
    shp(c, [-28, -2, -18, -10, 6, -12, 22, -7, 30, -2, 22, 2, -20, 3], a.c1, { smooth: true, hi: true });
    shp(c, [-18, -10, -6, -18, 10, -16, 18, -9, 6, -11], a.c2, { smooth: true, hi: true });
    shp(c, [-2, -16, 8, -19, 14, -14, 4, -12], '#80c0e0', { smooth: true, alpha: 0.85 }); c.fillStyle = rgba('#fff', 0.6); c.fillRect(2, -17, 4, 0.8);
    shp(c, [-26, -4, -34, -14, -30, -15, -20, -8], a.c2, { lw: 0.5 }); shp(c, [-24, 1, -34, 6, -30, 6, -18, 2], sh(a.c1, -0.3), { lw: 0.5 });
    c.save(); c.translate(10, -6); shp(c, [0, -1.2, 26 - (fire ? 2 : 0), -0.8, 26 - (fire ? 2 : 0), 0.8, 0, 1.2], '#d0d8e0', { hi: true }); glowDot(c, 26, 0, fire ? 9 : 3, a.glow, 1); c.restore();
    for (let i = 0; i < 4; i++) glowDot(c, -20 + i * 12, 2.5, 2.4, a.glow, 0.9);
    line(c, [-16, -6, 18, -5], a.glow, 0.5);
    c.restore();
  }
  function drawSaucer(c, a, f) {
    const p = (f % 4), fire = f === 5; c.save(); c.translate(0, -26 + Math.sin(p * Math.PI / 2) * 1.5);
    glowDot(c, 0, 8, 24, a.glow, 0.25);
    ell(c, 0, 0, 34, 9, a.c1, { lw: 1 });
    shp(c, [-34, 0, 34, 0, 26, 6, -26, 6], sh(a.c1, -0.35), { smooth: true });
    ell(c, 0, -2, 22, 5.5, sh(a.c1, 0.15), { lw: 0.6 });
    c.beginPath(); c.ellipse(0, -5, 12, 9, 0, Math.PI, 0); const g = c.createRadialGradient(-4, -11, 1, 0, -6, 13); g.addColorStop(0, '#e0fff8'); g.addColorStop(0.4, rgba(a.glow, 0.7)); g.addColorStop(1, rgba(sh(a.glow, -0.6), 0.9)); c.fillStyle = g; c.fill(); c.strokeStyle = '#203038'; c.lineWidth = 0.6; c.stroke();
    ell(c, 2, -6, 2.6, 3.6, '#a8b8c0', { lw: 0.3, alpha: 0.7 }); ell(c, 3, -7, 1.2, 0.7, '#0a0a12', { line: false, flat: true });
    for (let i = 0; i < 10; i++) { const an = (i / 10) * Math.PI * 2 + p * 0.3; const x = Math.cos(an) * 30, y = Math.sin(an) * 7.5; if (y > -1) glowDot(c, x, y + 0.5, 2.6, i % 2 ? a.glow : '#ff60c0', 0.95); }
    shp(c, [-6, 6, 6, 6, 4, 10, -4, 10], '#2a3040'); glowDot(c, 0, 10, fire ? 10 : 4, a.glow, 1);
    c.restore();
  }
  function drawDrone(c, a, f) {
    const p = (f % 4) * Math.PI / 2; c.save(); c.translate(0, -18 + Math.sin(p) * 1.5);
    glowDot(c, 0, 6, 6, a.glow, 0.6);
    shp(c, [-7, -1, -10, -6, -6, -4], sh(a.c1, -0.2), { lw: 0.4 }); shp(c, [7, -1, 9, -7, 4, -4], sh(a.c1, -0.1), { lw: 0.4 });
    ell(c, 0, 0, 6.4, 5.6, a.c1, { lw: 0.7 }); shp(c, [-6, 0.5, 6, 0.5, 4.5, 4, -4.5, 4], sh(a.c1, -0.3), { smooth: true, lw: 0.4 });
    ell(c, 3.4, -0.6, 2.4, 2.4, '#101820', { lw: 0.4 }); glowDot(c, 3.8, -0.8, f >= 4 ? 4 : 2.6, a.glow, 1);
    line(c, [-2, -5, -3, -10], '#8090a0', 0.5); glowDot(c, -3, -10, 1.4, '#ff4060', 1);
    c.restore();
  }
  // ---- sprite builder ----
  const cache = new Map();
  const BOX = { hum: [64, 70], blob: [34, 36], jelly: [30, 40], ghost: [50, 56], quad: [90, 70], tank: [100, 76], walker: [70, 96], skimmer: [80, 50], saucer: [84, 56], drone: [30, 40] };
  function spriteFor(def) {
    const key = def.faction + ':' + def.id; if (cache.has(key)) return cache.get(key);
    const a = def.art; const s = (a.scale || 1) * (a.build || 1) * 0.78;
    let [bw, bh] = BOX[a.kind];
    let k = 1; if (a.kind === 'blob') k = { small: 0.85, spitter: 1.1, bulwark: 1.7, nucleus: 1.6, colossus: 3.1 }[a.sub] || 1; if (a.kind === 'ghost') k = { wisp: 0.9, knight: 1.2, banshee: 1.15, lantern: 1.15, reaper: 1.45, titan: 2.7 }[a.sub] || 1;
    if (a.kind === 'quad' && a.sub !== 'raptor') k = 1.5;
    bw *= k; bh *= k;
    const W = Math.ceil(bw * s * RES), H = Math.ceil(bh * s * RES);
    const frames = [];
    for (let f = 0; f < 6; f++) {
      const cv = U.canvas(W, H), c = cv.getContext('2d');
      c.translate(W / 2, H - 4 * s * RES); c.scale(s * RES, s * RES);
      try {
        ({ hum: drawHumanoid, blob: drawBlob, jelly: drawJelly, ghost: drawGhost, quad: drawQuad, tank: drawTank, walker: drawWalker, skimmer: drawSkimmer, saucer: drawSaucer, drone: drawDrone })[a.kind](c, a, f);
      } catch (e) { console.error('art error', def.id, e); }
      frames.push(cv);
    }
    const spr = { frames, w: W / RES, h: H / RES, ox: W / 2 / RES, oy: (H - 4 * s * RES) / RES, s };
    cache.set(key, spr); return spr;
  }
  // ---- emblems ----
  const emblemCache = {};
  function emblem(key, size = 64) {
    const k = key + size; if (emblemCache[k]) return emblemCache[k];
    const F = FACTIONS[key], cv = U.canvas(size, size), c = cv.getContext('2d'); c.translate(size / 2, size / 2); c.scale(size / 64, size / 64);
    const col = F.color, d = sh(col, -0.6);
    c.shadowColor = rgba(col, 0.6); c.shadowBlur = 6;
    switch (F.emblem) {
      case 'sun': ell(c, 0, 0, 12, 12, col, { lw: 2 }); for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6; shp(c, [Math.cos(a - 0.12) * 14, Math.sin(a - 0.12) * 14, Math.cos(a) * (i % 2 ? 24 : 29), Math.sin(a) * (i % 2 ? 24 : 29), Math.cos(a + 0.12) * 14, Math.sin(a + 0.12) * 14], col, { lw: 1.2 }); } shp(c, [-2, -26, 2, -26, 2, 26, -2, 26], '#e0e0e0', { lw: 1 }); shp(c, [-8, 8, 8, 8, 8, 11, -8, 11], '#e0e0e0', { lw: 1 }); break;
      case 'moon': c.beginPath(); c.arc(0, 0, 24, 0.6, Math.PI * 2 - 0.6); c.arc(10, 0, 18, Math.PI * 2 - 0.9, 0.9, true); c.closePath(); c.fillStyle = lg(c, -20, -20, 20, 20, col); c.fill(); c.strokeStyle = d; c.lineWidth = 1.5; c.stroke(); shp(c, [14, -6, 16, -1, 21, 0, 16, 1, 14, 6, 12, 1, 7, 0, 12, -1], '#e8fff8', { lw: 0.8 }); break;
      case 'drop': shp(c, [0, -28, 16, 0, 18, 10, 10, 22, 0, 25, -10, 22, -18, 10, -16, 0], col, { smooth: true, lw: 2 }); ell(c, -6, 4, 4, 6, '#fff', { alpha: 0.5, line: false }); ell(c, 4, 10, 3, 3, '#ffee40', { lw: 1 }); break;
      case 'horns': ell(c, 0, 4, 14, 16, col, { lw: 2 }); shp(c, [-8, -8, -22, -14, -26, -30, -16, -18, -4, -12], '#2a1a1a', { smooth: true, lw: 1.5 }); shp(c, [8, -8, 22, -14, 26, -30, 16, -18, 4, -12], '#2a1a1a', { smooth: true, lw: 1.5 }); glowDot(c, -5, 2, 4, '#ffcc30'); glowDot(c, 5, 2, 4, '#ffcc30'); break;
      case 'eye': shp(c, [-28, 0, -10, -16, 10, -16, 28, 0, 10, 16, -10, 16], col, { smooth: true, lw: 2 }); ell(c, 0, 0, 10, 12, '#ffd040', { lw: 1.5 }); shp(c, [-2, -11, 2, -11, 2, 11, -2, 11], '#111', { smooth: true, line: false }); break;
      case 'cog': for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5; shp(c, [Math.cos(a - 0.2) * 20, Math.sin(a - 0.2) * 20, Math.cos(a - 0.15) * 28, Math.sin(a - 0.15) * 28, Math.cos(a + 0.15) * 28, Math.sin(a + 0.15) * 28, Math.cos(a + 0.2) * 20, Math.sin(a + 0.2) * 20], '#8a7a6a', { lw: 1 }); } ell(c, 0, 0, 21, 21, '#8a7a6a', { lw: 1.5 }); ell(c, 0, 2, 13, 14, col, { lw: 1.5 }); glowDot(c, -5, 0, 4, '#ff3a1a'); glowDot(c, 5, 0, 4, '#ff3a1a'); shp(c, [-7, 8, 7, 8, 5, 12, -5, 12], '#f0f0d0', { lw: 0.8 }); break;
      case 'lantern': line(c, [0, -28, 0, -20], '#8a9aa0', 3); shp(c, [-12, -20, 12, -20, 9, 20, -9, 20], '#2a3a4a', { lw: 2 }); glowDot(c, 0, 0, 16, col); glowDot(c, 0, 0, 6, '#ffffff'); shp(c, [-14, 20, 14, 20, 12, 26, -12, 26], '#4a5a6a', { lw: 1.5 }); break;
      case 'tri': shp(c, [0, -28, 26, 20, -26, 20], col, { lw: 2 }); shp(c, [-10, -2, -2, -6, 6, -2, 2, 6], '#0a0a12', { smooth: true, line: false }); shp(c, [-2, -6, 10, -2, 4, 6], '#0a0a12', { smooth: true, line: false }); glowDot(c, 0, 0, 5, '#40ffd0'); break;
    }
    emblemCache[k] = cv; return cv;
  }
  // ---- structures ----
  function hq(key) {
    const k = 'hq_' + key; if (cache.has(k)) return cache.get(k);
    const F = FACTIONS[key], W = 220, H = 240, cv = U.canvas(W * 2, H * 2), c = cv.getContext('2d'); c.scale(2, 2); c.translate(W / 2, H - 30);
    const col = F.color, c2 = F.color2;
    // base plinth
    shp(c, [-90, 0, 90, 0, 100, -14, 80, -30, -80, -30, -100, -14], '#4a4844', { hi: true }); shp(c, [-100, -14, 100, -14, 90, 0, -90, 0], '#3a3834');
    switch (key) {
      case 'human':
        shp(c, [-60, -30, 60, -30, 60, -110, -60, -110], '#7a7468', { hi: true }); shp(c, [-60, -110, 60, -110, 50, -122, -50, -122], '#5a5448', { hi: true });
        for (let i = 0; i < 5; i++) shp(c, [-50 + i * 24, -40, -38 + i * 24, -40, -38 + i * 24, -80, -44 + i * 24, -88, -50 + i * 24, -80], '#2a2420', { hi: true });
        for (let i = 0; i < 5; i++) glowDot(c, -44 + i * 24, -60, 8, '#ffb040', 0.5);
        shp(c, [-18, -122, 18, -122, 14, -180, 0, -200, -14, -180], '#6a645a', { hi: true }); shp(c, [-70, -110, -54, -110, -58, -160, -62, -172, -66, -160], '#6a645a', { hi: true }); shp(c, [54, -110, 70, -110, 66, -160, 62, -172, 58, -160], '#6a645a', { hi: true });
        c.save(); c.translate(0, -150); c.scale(0.6, 0.6); c.drawImage(emblem('human', 64), -32, -32); c.restore();
        shp(c, [-16, -30, 16, -30, 16, -62, 0, -72, -16, -62], '#3a2a1a', { hi: true });
        shp(c, [-96, -30, -64, -30, -64, -60, -96, -60], '#5a5448', { hi: true }); shp(c, [64, -30, 96, -30, 96, -60, 64, -60], '#5a5448', { hi: true });
        for (let i = 0; i < 4; i++) { shp(c, [-96 + i * 9, -60, -90 + i * 9, -60, -90 + i * 9, -66, -96 + i * 9, -66], '#5a5448'); shp(c, [64 + i * 9, -60, 70 + i * 9, -60, 70 + i * 9, -66, 64 + i * 9, -66], '#5a5448'); }
        line(c, [-80, -66, -80, -110], '#2a2420', 2); shp(c, [-80, -110, -60, -106, -62, -90, -80, -94], '#7a1a1a'); break;
      case 'elf':
        shp(c, [-50, -30, 50, -30, 40, -90, -40, -90], '#e8e4d0', { smooth: false, hi: true });
        shp(c, [-14, -90, 14, -90, 6, -200, 0, -215, -6, -200], '#f0ece0', { hi: true }); shp(c, [-44, -60, -30, -60, -34, -150, -38, -158, -42, -150], '#e8e4d0', { hi: true }); shp(c, [30, -60, 44, -60, 42, -150, 38, -158, 34, -150], '#e8e4d0', { hi: true });
        c.beginPath(); c.moveTo(-80, -30); c.quadraticCurveTo(-90, -120, -38, -150); c.lineWidth = 4; c.strokeStyle = col; c.stroke(); c.beginPath(); c.moveTo(80, -30); c.quadraticCurveTo(90, -120, 38, -150); c.stroke();
        for (const [x, y, r] of [[0, -170, 10], [-38, -120, 7], [38, -120, 7], [0, -60, 14]]) { shp(c, [x, y - r * 1.6, x + r * 0.7, y, x, y + r * 1.6, x - r * 0.7, y], '#80ffe0', { alpha: 0.85, lw: 1 }); glowDot(c, x, y, r * 2.4, '#80ffe0', 0.6); }
        shp(c, [-12, -30, 12, -30, 12, -50, 0, -60, -12, -50], '#1a4a40'); break;
      case 'slime':
        shp(c, [-90, -20, -70, -80, -30, -110, 20, -120, 70, -90, 92, -24], '#4aa83a', { smooth: true, hi: true });
        for (let i = 0; i < 9; i++) { const x = -60 + i * 15, y = -40 - Math.sin(i * 1.3) * 30 - 20; ell(c, x, y, 6 + (i % 3) * 3, 6 + (i % 3) * 3, '#a0f060', { alpha: 0.7 }); ell(c, x - 2, y - 2, 2, 2, '#fff', { alpha: 0.6, line: false }); }
        ell(c, 0, -60, 26, 20, '#1a3a0a', { lw: 2 }); glowDot(c, 0, -60, 30, '#d0ff40', 0.55);
        for (let i = 0; i < 5; i++) { ell(c, -30 + i * 15, -95 + Math.abs(i - 2) * 8, 4, 4.6, '#fff8c0', { lw: 1 }); ell(c, -29 + i * 15, -95 + Math.abs(i - 2) * 8, 2, 2.6, '#111', { line: false, flat: true }); }
        shp(c, [70, -60, 100, -100, 92, -110, 64, -80], '#5ac84a', { smooth: true, alpha: 0.9 }); shp(c, [-70, -60, -104, -94, -96, -104, -64, -82], '#5ac84a', { smooth: true, alpha: 0.9 }); break;
      case 'demon':
        shp(c, [-70, -30, -50, -30, -40, -170, -56, -200, -72, -170], '#1a1012', { hi: true }); shp(c, [50, -30, 70, -30, 72, -170, 56, -200, 40, -170], '#1a1012', { hi: true });
        c.beginPath(); c.moveTo(-50, -30); c.lineTo(-44, -140); c.quadraticCurveTo(0, -190, 44, -140); c.lineTo(50, -30); c.closePath(); const g = c.createRadialGradient(0, -90, 5, 0, -90, 80); g.addColorStop(0, '#fff0a0'); g.addColorStop(0.3, '#ff7a20'); g.addColorStop(0.7, '#a01020'); g.addColorStop(1, '#300008'); c.fillStyle = g; c.fill(); c.strokeStyle = '#000'; c.lineWidth = 2; c.stroke();
        shp(c, [-56, -200, -80, -230, -66, -190], '#d8cfb0', { lw: 1 }); shp(c, [56, -200, 80, -230, 66, -190], '#d8cfb0', { lw: 1 });
        for (let i = 0; i < 6; i++) { line(c, [-60, -40 - i * 22, -52, -50 - i * 22], '#ff6a10', 1.5); line(c, [60, -40 - i * 22, 52, -50 - i * 22], '#ff6a10', 1.5); }
        glowDot(c, 0, -100, 70, '#ff4a10', 0.35); ell(c, -40, -26, 10, 3, '#ff8a20', { alpha: 0.6, line: false }); break;
      case 'reptile':
        for (let i = 0; i < 5; i++) { const w = 90 - i * 16, y = -30 - i * 26; shp(c, [-w, y, w, y, w - 8, y - 26, -w + 8, y - 26], i % 2 ? '#8a7a5a' : '#9a8a6a', { hi: true }); line(c, [-w + 8, y - 13, w - 8, y - 13], rgba('#000', 0.2), 1); }
        shp(c, [-14, -30, 14, -30, 14, -150, -14, -150], '#7a6a4a', { hi: true }); for (let i = 0; i < 10; i++) line(c, [-14, -36 - i * 12, 14, -36 - i * 12], '#5a4a3a', 1);
        shp(c, [-24, -160, 24, -160, 18, -186, -18, -186], '#9a8a6a', { hi: true }); glowDot(c, 0, -200, 26, '#ffd040', 0.8); ell(c, 0, -200, 9, 9, '#fff4a0', { lw: 1 });
        for (let i = 0; i < 3; i++) { ell(c, -60 + i * 60, -70 + (i === 1 ? -60 : 0), 6, 6, '#2aa86a', { lw: 1 }); } break;
      case 'goblin':
        shp(c, [-80, -30, 80, -30, 76, -100, 40, -110, -30, -104, -78, -96], '#6a5a3a', { hi: true });
        c.save(); poly(c, [-80, -30, 80, -30, 76, -100, 40, -110, -30, -104, -78, -96]); c.clip(); for (let i = 0; i < 12; i++) shp(c, [-80 + i * 14, -30, -70 + i * 14, -30, -66 + i * 14, -120, -78 + i * 14, -120], i % 3 === 0 ? '#8a6a3a' : i % 3 === 1 ? '#6a6a5a' : '#7a4a2a', { hi: true }); c.restore();
        for (let i = 0; i < 30; i++) ell(c, -76 + (i % 10) * 16, -40 - Math.floor(i / 10) * 24, 1, 1, '#c8b090', { line: false, flat: true });
        shp(c, [30, -110, 44, -110, 44, -170, 30, -170], '#4a4a44', { hi: true }); shp(c, [-40, -104, -28, -104, -28, -150, -40, -150], '#4a4a44', { hi: true });
        shp(c, [-30, -30, 30, -30, 26, -80, -26, -80], '#2a2a26'); for (let i = 0; i < 6; i++) shp(c, [-26 + i * 9, -80, -18 + i * 9, -80, -22 + i * 9, -66], '#d0c8a0', { lw: 0.6 });
        c.save(); c.translate(-10, -150); c.drawImage(emblem('goblin', 64), -24, -24, 48, 48); c.restore(); line(c, [-60, -96, -64, -170], '#3a2a1a', 3); shp(c, [-64, -170, -30, -164, -34, -140, -62, -144], '#ff3a1a', { smooth: true }); break;
      case 'spirit':
        shp(c, [-70, -30, 70, -30, 70, -100, -70, -100], '#5a6a70', { hi: true }); shp(c, [-80, -100, 80, -100, 0, -150], '#4a5a60', { hi: true });
        for (let i = 0; i < 4; i++) shp(c, [-60 + i * 34, -30, -48 + i * 34, -30, -48 + i * 34, -96, -60 + i * 34, -96], '#7a8a90', { hi: true });
        shp(c, [-16, -30, 16, -30, 16, -70, 0, -80, -16, -70], '#0a1418'); glowDot(c, 0, -55, 30, '#70d8ff', 0.6);
        for (const x of [-88, 88]) { line(c, [x, -30, x, -120], '#3a4a50', 3); glowDot(c, x, -126, 12, '#ffe080', 0.9); }
        c.save(); c.translate(0, -120); c.drawImage(emblem('spirit', 64), -18, -18, 36, 36); c.restore(); break;
      case 'alien':
        c.beginPath(); c.moveTo(-70, -30); c.quadraticCurveTo(-80, -110, -20, -140); c.lineTo(0, -210); c.lineTo(20, -140); c.quadraticCurveTo(80, -110, 70, -30); c.closePath(); c.fillStyle = lg(c, -60, -200, 60, -30, '#4a5468'); c.fill(); c.strokeStyle = '#101420'; c.lineWidth = 2; c.stroke();
        for (let i = 0; i < 6; i++) line(c, [-60 + i * 24, -36, -10 + i * 4, -160], rgba('#b040ff', 0.6), 1.5);
        ell(c, 0, -90, 30, 30, '#20283a', { lw: 2 }); glowDot(c, 0, -90, 34, '#40ffd0', 0.6); glowDot(c, 0, -205, 14, '#b040ff', 0.9);
        for (const x of [-90, 90]) { shp(c, [x - 8, -30, x + 8, -30, x + 4, -80, x - 4, -80], '#4a5468', { hi: true }); glowDot(c, x, -84, 8, '#40ffd0', 0.9); } break;
    }
    const spr = { img: cv, w: W, h: H, ox: W / 2, oy: H - 30 }; cache.set(k, spr); return spr;
  }
  function turret(key) {
    const k = 'tur_' + key; if (cache.has(k)) return cache.get(k);
    const F = FACTIONS[key], W = 60, H = 70, cv = U.canvas(W * 2, H * 2), c = cv.getContext('2d'); c.scale(2, 2); c.translate(W / 2, H - 10);
    shp(c, [-20, 0, 20, 0, 22, -8, 16, -14, -16, -14, -22, -8], '#4a4844', { hi: true });
    shp(c, [-12, -14, 12, -14, 10, -30, -10, -30], sh(F.color2 === '#e8e4d0' ? '#c8c4b0' : F.color2, 0.1), { hi: true });
    shp(c, [-10, -30, 10, -30, 12, -40, -12, -40], sh(F.color, -0.3), { hi: true });
    shp(c, [8, -37, 28, -36, 28, -33, 8, -32], '#3a3a3a', { hi: true }); glowDot(c, 0, -22, 6, F.accent, 0.8);
    const spr = { img: cv, w: W, h: H, ox: W / 2, oy: H - 10 }; cache.set(k, spr); return spr;
  }
  // ---- props ----
  function prop(kind, seed = 1) {
    const k = 'p_' + kind + '_' + (seed % 4); if (cache.has(k)) return cache.get(k);
    const r = U.mulberry(seed * 9973 + kind.length * 31);
    const dims = { crate: [30, 32], barrel: [20, 28], xbarrel: [20, 28], toxbarrel: [20, 28], wreck: [100, 60], deadtree: [60, 90], pine: [60, 100], oak: [80, 100], rock: [50, 40], statue: [40, 80], lamp: [20, 70], pillar: [30, 80], crystal: [40, 60], bones: [40, 20], tomb: [30, 36], obelisk: [30, 90], pipe: [70, 30], banner: [30, 70], vent: [40, 30], icespike: [40, 60], mushroom: [40, 40], arch: [90, 90], cart: [50, 36], fern: [40, 30], skullpile: [36, 26], sandbag: [40, 20], hedgehog: [30, 26], ruin: [70, 60], brazier: [24, 36], palm: [70, 100] }[kind] || [40, 40];
    const [W, H] = dims, cv = U.canvas(W * 2, H * 2), c = cv.getContext('2d'); c.scale(2, 2); c.translate(W / 2, H - 4);
    switch (kind) {
      case 'crate': shp(c, [-12, 0, 8, 0, 8, -18, -12, -18], '#8a6a3a', { hi: true }); shp(c, [-12, -18, 8, -18, 13, -23, -7, -23], '#a08050', { hi: true }); shp(c, [8, 0, 13, -5, 13, -23, 8, -18], '#6a4a2a'); line(c, [-12, 0, 8, -18], '#5a3a1a', 1); line(c, [-12, -18, 8, 0], '#5a3a1a', 1); break;
      case 'barrel': case 'xbarrel': case 'toxbarrel': { const col = kind === 'xbarrel' ? '#a82a1a' : kind === 'toxbarrel' ? '#c8b020' : '#5a6a4a'; shp(c, [-7, 0, 7, 0, 8, -10, 7, -20, -7, -20, -8, -10], col, { smooth: false, hi: true, hz: true }); ell(c, 0, -20, 7, 2.4, sh(col, 0.2), { lw: 0.6 }); line(c, [-8, -6, 8, -6], sh(col, -0.5), 1); line(c, [-8, -14, 8, -14], sh(col, -0.5), 1); if (kind === 'xbarrel') { shp(c, [-3, -12, 0, -16, 3, -12, 0, -8], '#ffd040', { lw: 0.4 }); } if (kind === 'toxbarrel') { ell(c, 0, -10, 3, 3, '#222', { line: false }); glowDot(c, 2, -21, 4, '#a0ff40', 0.7); } break; }
      case 'wreck': shp(c, [-44, -4, 36, -4, 42, -14, 38, -24, -40, -24, -46, -14], '#3a3630', { hi: true }); shp(c, [-36, -24, 30, -24, 24, -32, -30, -32], '#4a4640', { hi: true }); shp(c, [-10, -32, 14, -32, 10, -42, -6, -42], '#3a3630', { hi: true }); shp(c, [12, -38, 36, -48, 37, -46, 13, -36], '#2a2622'); for (let i = 0; i < 6; i++) ell(c, -34 + i * 13, -9, 4, 4, '#2a2826', { lw: 0.5 }); ell(c, -15, -18, 8, 5, '#1a1410', { alpha: 0.7, line: false }); line(c, [-25, -28, -15, -24, -18, -20], '#1a1410', 1.2); break;
      case 'deadtree': { line(c, [0, 0, -2, -40, 2, -70], '#3a2a20', 6); line(c, [-2, -40, -18, -60, -24, -62], '#3a2a20', 3); line(c, [0, -50, 16, -66, 22, -80], '#3a2a20', 3); line(c, [-12, -52, -8, -70], '#3a2a20', 2); line(c, [2, -70, -4, -84], '#3a2a20', 2); line(c, [0, 0, -2, -40, 2, -70], '#5a4a3a', 2); break; }
      case 'pine': { shp(c, [-3, 0, 3, 0, 3, -20, -3, -20], '#4a3020'); for (let i = 0; i < 4; i++) { const y = -14 - i * 18, w = 26 - i * 5; shp(c, [-w, y, 0, y - 28, w, y, w * 0.4, y - 3, 0, y + 1, -w * 0.4, y - 3], i % 2 ? '#2a5a3a' : '#2a6a40', { hi: true, smooth: false }); } break; }
      case 'oak': case 'palm': { shp(c, [-5, 0, 5, 0, 4, -40, -4, -40], '#5a3a20', { hi: true }); if (kind === 'palm') { for (let i = 0; i < 6; i++) { const a = -Math.PI / 2 + (i - 2.5) * 0.55; c.save(); c.translate(0, -42); c.rotate(a + Math.PI / 2); shp(c, [0, 0, 6, -14, 0, -34, -6, -14], '#3a8a3a', { smooth: true }); c.restore(); } } else { for (let i = 0; i < 7; i++) { const x = Math.cos(i * 0.9) * 20 * (0.6 + r() * 0.4), y = -60 + Math.sin(i * 1.7) * 16; ell(c, x, y, 18 + r() * 6, 15 + r() * 4, i % 2 ? '#3a6a2a' : '#4a7a30'); } ell(c, -6, -66, 12, 10, '#5a8a3a', { line: false }); } break; }
      case 'rock': shp(c, [-22, 0, -18, -14, -6, -24, 10, -22, 20, -12, 22, 0], '#6a6660', { smooth: true, hi: true }); line(c, [-6, -24, -2, -10, 10, -6], '#4a4640', 0.8); break;
      case 'statue': shp(c, [-14, 0, 14, 0, 12, -12, -12, -12], '#7a7670', { hi: true }); shp(c, [-6, -12, 6, -12, 7, -46, -7, -46], '#8a8680', { hi: true }); ell(c, 0, -52, 6, 7, '#8a8680'); shp(c, [6, -40, 16, -60, 18, -58, 8, -38], '#8a8680'); shp(c, [-8, -44, -14, -54, -4, -46], '#6a6660'); break;
      case 'lamp': line(c, [0, 0, 0, -56], '#2a2a2a', 2.5); line(c, [0, -56, 6, -60], '#2a2a2a', 2); shp(c, [3, -60, 9, -60, 8, -54, 4, -54], '#3a3a3a'); glowDot(c, 6, -55, 12, '#ffd080', 0.8); break;
      case 'pillar': shp(c, [-10, 0, 10, 0, 8, -6, -8, -6], '#8a8680', { hi: true }); shp(c, [-7, -6, 7, -6, 6, -60, -6, -60], '#9a9690', { hi: true, hz: true }); for (let i = -4; i <= 4; i += 2.6) line(c, [i, -8, i, -58], rgba('#000', 0.15), 0.6); shp(c, [-10, -60, 10, -60, 6, -68, -8, -66], '#8a8680', { hi: true }); break;
      case 'crystal': for (let i = 0; i < 4; i++) { const x = -10 + i * 6, h = 20 + r() * 26; shp(c, [x - 4, 0, x - 5, -h * 0.7, x, -h, x + 5, -h * 0.7, x + 4, 0], i % 2 ? '#80ffe0' : '#60d0ff', { alpha: 0.85, lw: 0.6 }); } glowDot(c, 0, -20, 22, '#80ffe0', 0.35); break;
      case 'bones': ell(c, -6, -4, 5, 4.5, '#e0d8c0'); ell(c, -8, -5, 1.2, 1.4, '#222', { line: false, flat: true }); ell(c, -4.4, -5, 1.2, 1.4, '#222', { line: false, flat: true }); line(c, [2, -2, 16, -5], '#d8d0b8', 2); line(c, [6, -1, 14, 1], '#d8d0b8', 1.6); break;
      case 'skullpile': for (let i = 0; i < 6; i++) { const x = -10 + (i % 3) * 10 + (i > 2 ? 5 : 0), y = i > 2 ? -12 : -4; ell(c, x, y, 5, 4.6, '#e0d8c0'); ell(c, x - 1.6, y - 0.6, 1.1, 1.3, '#222', { line: false, flat: true }); ell(c, x + 1.6, y - 0.6, 1.1, 1.3, '#222', { line: false, flat: true }); } break;
      case 'tomb': shp(c, [-10, 0, 10, 0, 10, -22, 6, -28, -6, -28, -10, -22], '#7a7a78', { hi: true }); line(c, [0, -24, 0, -10], '#4a4a48', 1.4); line(c, [-5, -19, 5, -19], '#4a4a48', 1.4); break;
      case 'obelisk': shp(c, [-10, 0, 10, 0, 6, -74, 0, -84, -6, -74], '#3a3a44', { hi: true }); for (let i = 0; i < 5; i++) glowDot(c, 0, -16 - i * 12, 3, '#70d8ff', 0.8); break;
      case 'pipe': shp(c, [-32, -4, 32, -4, 32, -18, -32, -18], '#6a5a4a', { hi: true, hz: false }); line(c, [-20, -4, -20, -18], '#4a3a2a', 2); line(c, [16, -4, 16, -18], '#4a3a2a', 2); ell(c, 32, -11, 3, 7, '#3a2a1a'); break;
      case 'banner': line(c, [0, 0, 0, -62], '#3a2a1a', 2); shp(c, [0, -62, 16, -60, 14, -36, 8, -40, 0, -36], '#7a1a1a', { hi: true }); break;
      case 'vent': shp(c, [-16, 0, 16, 0, 12, -10, -12, -10], '#3a2a24', { hi: true }); ell(c, 0, -10, 10, 3.5, '#ff6a10', { lw: 0.8 }); glowDot(c, 0, -10, 16, '#ff5a10', 0.6); break;
      case 'icespike': for (let i = 0; i < 3; i++) shp(c, [-10 + i * 8, 0, -6 + i * 8, -30 - r() * 20, -2 + i * 8, 0], '#c0e8ff', { alpha: 0.9, lw: 0.6, hi: true }); break;
      case 'mushroom': for (let i = 0; i < 3; i++) { const x = -10 + i * 10, h = 12 + i * 6 % 14; line(c, [x, 0, x, -h], '#d8d0c0', 3); ell(c, x, -h, 8 - i, 4, i % 2 ? '#8ae84a' : '#c070ff'); glowDot(c, x, -h, 6, '#d0ff40', 0.3); } break;
      case 'arch': shp(c, [-40, 0, -28, 0, -28, -50, -40, -50], '#8a8478', { hi: true }); shp(c, [28, 0, 40, 0, 40, -30, 28, -36], '#8a8478', { hi: true }); c.beginPath(); c.moveTo(-40, -50); c.quadraticCurveTo(0, -90, 34, -60); c.lineTo(28, -50); c.quadraticCurveTo(0, -76, -28, -50); c.closePath(); c.fillStyle = '#7a7468'; c.fill(); c.strokeStyle = '#3a3830'; c.stroke(); break;
      case 'cart': shp(c, [-20, -8, 20, -8, 22, -24, -22, -24], '#6a4a2a', { hi: true }); ell(c, -12, -6, 6, 6, '#4a3a2a'); ell(c, 12, -6, 6, 6, '#4a3a2a'); shp(c, [-18, -24, 18, -24, 14, -30, -14, -30], '#c8a03a', { smooth: true }); break;
      case 'fern': for (let i = 0; i < 7; i++) { const a = -Math.PI / 2 + (i - 3) * 0.4; c.save(); c.rotate(a + Math.PI / 2); shp(c, [0, 0, 4, -10, 0, -22, -4, -10], i % 2 ? '#3a7a3a' : '#2a6a30', { smooth: true, lw: 0.4 }); c.restore(); } break;
      case 'sandbag': for (let i = 0; i < 5; i++) { const x = -16 + i * 8, y = i % 2 ? -10 : -4; ell(c, x, y, 5, 3.4, '#8a7a5a'); } break;
      case 'hedgehog': line(c, [-12, 0, 12, -20], '#4a4a44', 3); line(c, [12, 0, -12, -20], '#4a4a44', 3); line(c, [0, 2, 0, -22], '#3a3a34', 3); break;
      case 'ruin': shp(c, [-30, 0, 30, 0, 30, -24, 18, -40, 10, -30, 0, -50, -12, -34, -30, -44], '#6a645a', { hi: true }); shp(c, [-30, 0, -24, 0, -24, -38, -30, -44], '#4a4440'); for (let i = 0; i < 6; i++) line(c, [-30, -6 - i * 7, 30, -6 - i * 7], rgba('#000', 0.15), 0.6); ell(c, 4, -18, 6, 8, '#1a1612', { line: false, alpha: 0.85 }); break;
      case 'brazier': shp(c, [-8, -14, 8, -14, 5, -20, -5, -20], '#3a3a3a', { hi: true }); line(c, [-5, 0, -2, -14], '#2a2a2a', 1.5); line(c, [5, 0, 2, -14], '#2a2a2a', 1.5); glowDot(c, 0, -24, 12, '#ff8a20', 0.9); break;
    }
    const spr = { img: cv, w: W, h: H, ox: W / 2, oy: H - 4 }; cache.set(k, spr); return spr;
  }
  // ================= PORTRAITS =================
  function portrait(c, spec, W, H, st) {
    const t = st.t || 0, mo = U.clamp(st.mouth || 0, 0, 1), em = st.emotion || 'neutral', blink = st.blink;
    c.save(); c.clearRect(0, 0, W, H); c.scale(W / 100, H / 100);
    // background
    const bg = c.createRadialGradient(50, 40, 5, 50, 50, 75); bg.addColorStop(0, sh(spec.bg, 0.25)); bg.addColorStop(1, sh(spec.bg, -0.5)); c.fillStyle = bg; c.fillRect(0, 0, 100, 100);
    if (em === 'angry') { c.fillStyle = rgba('#ff2a10', 0.12 + Math.sin(t * 6) * 0.05); c.fillRect(0, 0, 100, 100); }
    // scanlines
    c.fillStyle = rgba('#000', 0.12); for (let y = 0; y < 100; y += 2) c.fillRect(0, y, 100, 0.6);
    const breathe = Math.sin(t * 1.6) * 0.6, sway = Math.sin(t * 0.7) * 0.8;
    c.translate(sway * 0.5, breathe);
    const brow = em === 'angry' ? 1 : em === 'worried' ? -1 : em === 'happy' ? -0.3 : 0;
    const smile = em === 'happy' ? 1 : em === 'angry' ? -0.6 : em === 'worried' ? -0.4 : 0.1;
    const eyesHuman = (lx, rx, y, iris, r = 3.4, slit = false) => {
      for (const ex of [lx, rx]) {
        c.save(); c.beginPath(); c.ellipse(ex, y, r * 1.35, r * (blink ? 0.12 : 0.85), 0, 0, 7); c.fillStyle = '#f4ece0'; c.fill(); c.clip();
        if (!blink) { c.fillStyle = iris; c.beginPath(); c.arc(ex + Math.sin(t * 0.5) * 0.6, y, r * 0.75, 0, 7); c.fill(); c.fillStyle = '#080808'; if (slit) c.fillRect(ex - 0.5, y - r * 0.7, 1, r * 1.4); else { c.beginPath(); c.arc(ex + Math.sin(t * 0.5) * 0.6, y, r * 0.35, 0, 7); c.fill(); } c.fillStyle = '#fff'; c.beginPath(); c.arc(ex - 0.8, y - 1, 0.7, 0, 7); c.fill(); }
        c.restore(); c.strokeStyle = rgba('#000', 0.6); c.lineWidth = 0.7; c.beginPath(); c.ellipse(ex, y, r * 1.35, r * (blink ? 0.12 : 0.85), 0, Math.PI, 0); c.stroke();
      }
    };
    const browsF = (lx, rx, y, col, w = 6) => { for (const [ex, sgn] of [[lx, 1], [rx, -1]]) { line(c, [ex - w * sgn * 0.6 + 0 * sgn, y - 1 - brow * 1.6 * -1 * 0, ex + w * sgn * 0.5, y + brow * 1.8 * 1].map((v, i) => i % 2 ? v : v), col, 1.6); } };
    const browsDraw = (lx, rx, y, col) => { line(c, [lx - 5, y - 1 + (brow < 0 ? 1.5 : 0), lx + 4, y + brow * 1.8], col, 1.8); line(c, [rx + 5, y - 1 + (brow < 0 ? 1.5 : 0), rx - 4, y + brow * 1.8], col, 1.8); };
    const mouthDraw = (x, y, w, lip, inner = '#2a0808', teeth = true) => {
      const o = mo * 5; c.beginPath(); c.moveTo(x - w, y - smile * 1.5); c.quadraticCurveTo(x, y - 1.5 + smile * 1.2, x + w, y - smile * 1.5); c.quadraticCurveTo(x, y + o + 1 + smile * 1.5, x - w, y - smile * 1.5); c.fillStyle = inner; c.fill();
      if (teeth && o > 1) { c.fillStyle = '#e8e0d0'; c.fillRect(x - w * 0.6, y - 1 + smile * 0.4, w * 1.2, 1.4); }
      c.strokeStyle = lip; c.lineWidth = 1.2; c.beginPath(); c.moveTo(x - w, y - smile * 1.5); c.quadraticCurveTo(x, y - 1.5 + smile * 1.2, x + w, y - smile * 1.5); c.stroke(); c.lineWidth = 0.9; c.beginPath(); c.moveTo(x - w, y - smile * 1.5); c.quadraticCurveTo(x, y + o + 1 + smile * 1.5, x + w, y - smile * 1.5); c.stroke();
    };
    switch (spec.type) {
      case 'human': {
        shp(c, [0, 100, 6, 78, 26, 70, 42, 68, 58, 68, 74, 70, 94, 78, 100, 100], spec.c1, { smooth: false, hi: true });
        shp(c, [6, 80, 26, 72, 30, 78, 10, 86], spec.c2, { lw: 0.6 }); shp(c, [94, 80, 74, 72, 70, 78, 90, 86], spec.c2, { lw: 0.6 }); for (let i = 0; i < 3; i++) ell(c, 14 + i * 4, 79 - i, 1.4, 1.4, '#e0c060', { lw: 0.3 });
        shp(c, [38, 66, 50, 78, 62, 66, 60, 74, 50, 84, 40, 74], sh(spec.c1, -0.2), { lw: 0.6 });
        shp(c, [42, 58, 58, 58, 58, 72, 50, 76, 42, 72], sh(spec.skin, -0.15));
        shp(c, [30, 30, 33, 14, 50, 9, 67, 14, 70, 30, 69, 46, 62, 58, 50, 64, 38, 58, 31, 46], spec.skin, { smooth: true, lt: 0.25 });
        shp(c, [29, 32, 30, 20, 36, 22, 36, 34], spec.hair, { smooth: true }); shp(c, [71, 32, 70, 20, 64, 22, 64, 34], spec.hair, { smooth: true });
        eyesHuman(41, 59, 36, spec.eye); browsDraw(41, 59, 30, spec.hair);
        line(c, [50, 36, 48, 46, 51, 47], sh(spec.skin, -0.35), 0.9); c.fillStyle = rgba(sh(spec.skin, -0.4), 0.3); c.beginPath(); c.ellipse(36, 46, 4, 2.5, 0, 0, 7); c.ellipse(64, 46, 4, 2.5, 0, 0, 7); c.fill();
        mouthDraw(50, 53, 6, '#8a4a40');
        if (spec.scar) { line(c, [56, 26, 62, 40, 60, 46], '#a05a50', 1.1); }
        // cap
        shp(c, [26, 24, 28, 10, 50, 2, 74, 8, 76, 24, 50, 20], sh(spec.c1, -0.1), { smooth: true, hi: true }); shp(c, [26, 22, 74, 22, 76, 27, 50, 25, 24, 27], '#151515', { smooth: true }); shp(c, [27, 18, 73, 18, 74, 22, 26, 22], spec.c2, { lw: 0.4 });
        c.save(); c.translate(50, 12); c.scale(0.18, 0.18); c.drawImage(emblem('human', 64), -32, -32); c.restore();
        break; }
      case 'elf': {
        shp(c, [22, 30, 14, 60, 12, 100, 30, 100, 34, 50], spec.hair, { smooth: true }); shp(c, [78, 30, 86, 60, 88, 100, 70, 100, 66, 50], spec.hair, { smooth: true });
        shp(c, [0, 100, 10, 80, 30, 72, 50, 70, 70, 72, 90, 80, 100, 100], spec.c1, { hi: true }); shp(c, [30, 74, 50, 70, 70, 74, 66, 86, 50, 90, 34, 86], spec.c2, { lw: 0.6 }); glowDot(c, 50, 80, 6, '#80ffe0', 0.9);
        shp(c, [44, 60, 56, 60, 56, 72, 44, 72], sh(spec.skin, -0.15));
        shp(c, [32, 32, 35, 16, 50, 10, 65, 16, 68, 32, 66, 48, 58, 60, 50, 66, 42, 60, 34, 48], spec.skin, { smooth: true, lt: 0.2 });
        shp(c, [33, 36, 18, 18, 30, 40], spec.skin, { lw: 0.6 }); shp(c, [67, 36, 82, 18, 70, 40], spec.skin, { lw: 0.6 });
        eyesHuman(42, 58, 37, spec.eye, 3, false); browsDraw(42, 58, 31, sh(spec.hair, -0.3));
        line(c, [50, 38, 49, 47, 51, 48], sh(spec.skin, -0.3), 0.8); mouthDraw(50, 54, 4.5, '#a06070');
        shp(c, [30, 26, 34, 10, 50, 2, 66, 10, 70, 26, 62, 18, 50, 16, 38, 18], spec.c1, { smooth: true, hi: true }); shp(c, [50, 4, 46, -10, 60, -14, 54, 4], '#d03050', { smooth: true }); glowDot(c, 50, 14, 4, '#80ffe0', 0.9);
        break; }
      case 'blob': {
        const wob = Math.sin(t * 2) * 2;
        const pts = []; for (let i = 0; i < 14; i++) { const a = i / 14 * Math.PI * 2; const rr = 40 + Math.sin(a * 3 + t * 2) * 3 + (a > Math.PI ? 0 : 6); pts.push(50 + Math.cos(a) * rr * 1.05, 58 + Math.sin(a) * rr * 0.85); }
        poly(c, pts, true); const g = c.createRadialGradient(36, 34, 2, 50, 55, 50); g.addColorStop(0, sh(spec.skin, 0.5)); g.addColorStop(0.5, spec.skin); g.addColorStop(1, sh(spec.skin, -0.6)); c.fillStyle = g; c.fill(); c.strokeStyle = sh(spec.skin, -0.7); c.lineWidth = 1; c.stroke();
        c.save(); poly(c, pts, true); c.clip(); c.globalAlpha = 0.3; ell(c, 30, 70, 8, 7, '#e8e0c8'); ell(c, 70, 76, 5, 5, '#e8e0c8'); c.globalAlpha = 1; for (let i = 0; i < 8; i++) { c.strokeStyle = rgba('#fff', 0.35); c.lineWidth = 0.5; c.beginPath(); c.arc(20 + i * 9, 40 + ((i * 37 + t * 10) % 50), 1.5, 0, 7); c.stroke(); } c.restore();
        ell(c, 32, 30, 10, 5, '#fff', { alpha: 0.4, line: false, rot: -0.4 });
        const eyes = [[36, 44, 7], [62, 40, 8.5], [50, 30, 5], [74, 54, 4], [26, 58, 4]];
        eyes.forEach(([x, y, r], i) => { const bl = blink && i % 2 === 0; c.fillStyle = '#fff8c0'; c.beginPath(); c.ellipse(x, y + wob * 0.3, r, bl ? 0.8 : r * 1.1, 0, 0, 7); c.fill(); c.strokeStyle = '#1a3a0a'; c.lineWidth = 0.8; c.stroke(); if (!bl) { c.fillStyle = spec.eye; c.beginPath(); c.arc(x + Math.sin(t + i) * r * 0.25, y + wob * 0.3, r * 0.55, 0, 7); c.fill(); c.fillStyle = '#000'; c.beginPath(); c.arc(x + Math.sin(t + i) * r * 0.25, y + wob * 0.3, r * 0.28, 0, 7); c.fill(); } });
        const o = 2 + mo * 12; c.fillStyle = '#0e1e06'; c.beginPath(); c.ellipse(50, 68, 14 + mo * 2, o, 0, 0, 7); c.fill(); c.strokeStyle = sh(spec.skin, -0.6); c.stroke();
        c.fillStyle = rgba('#d0ff40', 0.4); c.beginPath(); c.ellipse(50, 68 + o * 0.5, 8, o * 0.3, 0, 0, 7); c.fill();
        break; }
      case 'succubus': {
        shp(c, [24, 20, 10, 50, 8, 100, 30, 100, 32, 40], spec.hair, { smooth: true }); shp(c, [76, 20, 92, 50, 94, 100, 70, 100, 68, 40], spec.hair, { smooth: true });
        shp(c, [8, 100, 16, 80, 34, 72, 50, 74, 66, 72, 84, 80, 92, 100], spec.skin, { hi: true }); shp(c, [20, 92, 34, 80, 50, 86, 66, 80, 80, 92, 80, 100, 20, 100], spec.c1, { smooth: true }); shp(c, [36, 74, 50, 80, 64, 74, 62, 78, 50, 84, 38, 78], spec.c2, { lw: 0.5 }); glowDot(c, 50, 82, 3, '#ff60a0', 1);
        shp(c, [44, 60, 56, 60, 56, 74, 44, 74], sh(spec.skin, -0.12));
        shp(c, [33, 30, 36, 14, 50, 10, 64, 14, 67, 30, 65, 46, 58, 58, 50, 63, 42, 58, 35, 46], spec.skin, { smooth: true, lt: 0.2 });
        shp(c, [36, 20, 50, 12, 66, 20, 64, 28, 54, 18, 40, 26], spec.hair, { smooth: true });
        shp(c, [38, 16, 26, 4, 18, 8, 28, 2, 42, 12], '#2a1218', { smooth: true }); shp(c, [62, 16, 74, 4, 82, 8, 72, 2, 58, 12], '#2a1218', { smooth: true });
        eyesHuman(42, 58, 36, spec.eye, 3.2, true); c.strokeStyle = '#000'; c.lineWidth = 1.2; c.beginPath(); c.moveTo(36, 34); c.lineTo(34, 32); c.moveTo(64, 34); c.lineTo(66, 32); c.stroke(); browsDraw(42, 58, 30, '#1a0a0a');
        line(c, [50, 37, 49, 46, 51, 47], sh(spec.skin, -0.35), 0.8); mouthDraw(50, 53, 5, '#5a0a20', '#2a0410');
        ell(c, 34, 44, 1.2, 1.2, '#c9a43a', { lw: 0.3 }); ell(c, 66, 44, 1.2, 1.2, '#c9a43a', { lw: 0.3 });
        break; }
      case 'lizard': {
        shp(c, [0, 100, 10, 78, 30, 70, 50, 72, 72, 70, 92, 78, 100, 100], spec.c2, { hi: true }); shp(c, [24, 76, 50, 72, 76, 76, 70, 86, 50, 90, 30, 86], spec.c1, { hi: true }); glowDot(c, 50, 82, 4, '#40ffd0', 0.9);
        shp(c, [40, 56, 62, 56, 62, 74, 40, 74], sh(spec.skin, -0.15));
        const jaw = mo * 7;
        shp(c, [28, 40, 30, 22, 46, 14, 62, 16, 76, 26, 92, 36, 94, 44, 78, 46, 60, 48, 40, 52], spec.skin, { smooth: true, lt: 0.25 });
        shp(c, [40, 50, 60, 48, 80, 48, 92, 46 + jaw, 80, 54 + jaw, 60, 58 + jaw * 0.6, 44, 58], sh(spec.skin, -0.12), { smooth: true });
        if (jaw > 1) { shp(c, [62, 48, 90, 46, 90, 46 + jaw * 0.8, 62, 50 + jaw * 0.5], '#5a1010', { line: false }); for (let i = 0; i < 6; i++) shp(c, [64 + i * 4.5, 47.5, 66 + i * 4.5, 47.5, 65 + i * 4.5, 50], '#f0e8d0', { line: false }); }
        c.save(); poly(c, [28, 40, 30, 22, 46, 14, 62, 16, 76, 26, 92, 36, 94, 44, 78, 46, 60, 48, 40, 52], true); c.clip(); c.strokeStyle = rgba(sh(spec.skin, -0.6), 0.35); c.lineWidth = 0.4; for (let y = 10; y < 60; y += 3) for (let x = 20; x < 96; x += 3.4) { c.beginPath(); c.arc(x + (y % 6 ? 1.7 : 0), y, 1.6, 0, Math.PI); c.stroke(); } c.restore();
        eyesHuman(52, 52, 30, spec.eye, 3.6, true); c.fillStyle = '#000'; c.beginPath(); c.arc(86, 38, 0.9, 0, 7); c.fill();
        line(c, [44, 25 + brow * 2, 60, 24 - brow], sh(spec.skin, -0.5), 1.6);
        for (let i = 0; i < 5; i++) shp(c, [26 + i * 4, 30 - i * 3, 14 + i * 2, 18 - i * 5, 28 + i * 5, 26 - i * 3], i % 2 ? '#d8b040' : '#2a6a8a', { lw: 0.5 });
        shp(c, [34, 18, 32, 4, 40, 12, 46, -2, 52, 10, 60, 0, 62, 14, 70, 6, 68, 20], '#ffd040', { hi: true }); glowDot(c, 47, 12, 3, '#40ffd0', 1);
        break; }
      case 'goblin': {
        shp(c, [0, 100, 8, 80, 28, 72, 50, 74, 72, 72, 92, 80, 100, 100], spec.c1, { hi: true }); for (let i = 0; i < 5; i++) ell(c, 14 + i * 18, 84, 1.4, 1.4, '#c8b090', { lw: 0.3 }); shp(c, [64, 76, 84, 70, 92, 66, 90, 80], '#8a8a7a', { lw: 0.5 });
        shp(c, [30, 40, 2, 22, 4, 30, 28, 52], spec.skin, { lw: 0.8 }); shp(c, [70, 40, 98, 22, 96, 30, 72, 52], spec.skin, { lw: 0.8 });
        shp(c, [26, 36, 30, 18, 50, 14, 70, 18, 74, 36, 72, 56, 62, 68, 50, 72, 38, 68, 28, 56], spec.skin, { smooth: true, lt: 0.2 });
        eyesHuman(39, 61, 38, spec.eye, 3.6); browsDraw(39, 61, 32, sh(spec.skin, -0.6));
        shp(c, [46, 38, 54, 38, 58, 50, 50, 54, 42, 50], sh(spec.skin, 0.05), { smooth: true }); ell(c, 47, 51, 1.2, 1, '#1a2a0a', { line: false }); ell(c, 53, 51, 1.2, 1, '#1a2a0a', { line: false });
        const o = mo * 7; c.fillStyle = '#3a0a0a'; c.beginPath(); c.moveTo(34, 58 - smile * 2); c.quadraticCurveTo(50, 62 + smile * 2, 66, 58 - smile * 2); c.quadraticCurveTo(50, 64 + o, 34, 58 - smile * 2); c.fill(); c.strokeStyle = '#1a2a0a'; c.lineWidth = 1; c.stroke();
        for (let i = 0; i < 7; i++) shp(c, [36 + i * 4, 59 - smile, 39 + i * 4, 59 - smile, 37.5 + i * 4, 62.5], '#f0ecd0', { lw: 0.3 }); shp(c, [36, 60, 38, 54, 40, 60], '#f0ecd0', { lw: 0.3 }); shp(c, [60, 60, 62, 54, 64, 60], '#f0ecd0', { lw: 0.3 });
        shp(c, [24, 26, 28, 8, 50, 2, 72, 8, 76, 26, 50, 22], '#5a5a54', { smooth: true, hi: true }); shp(c, [30, 10, 18, -12, 38, 6], '#d0c8a0', { lw: 0.6 }); shp(c, [70, 10, 82, -12, 62, 6], '#d0c8a0', { lw: 0.6 }); shp(c, [46, 4, 50, -10, 54, 4], '#d0c8a0', { lw: 0.6 }); for (let i = 0; i < 6; i++) ell(c, 30 + i * 8, 20, 1, 1, '#c8b090', { line: false });
        break; }
      case 'spirit': {
        const g = c.createRadialGradient(50, 50, 5, 50, 50, 50); g.addColorStop(0, rgba(spec.eye, 0.3)); g.addColorStop(1, rgba(spec.eye, 0)); c.fillStyle = g; c.fillRect(0, 0, 100, 100);
        shp(c, [10, 100, 16, 50, 30, 18, 50, 10, 70, 18, 84, 50, 90, 100], spec.c1, { smooth: true, hi: true });
        c.fillStyle = '#02060a'; c.beginPath(); c.ellipse(50, 50, 20, 26, 0, 0, 7); c.fill();
        const jaw = mo * 6;
        c.globalAlpha = 0.95; shp(c, [36, 40, 38, 28, 50, 24, 62, 28, 64, 40, 62, 52, 56, 58, 44, 58, 38, 52], '#d8e8f0', { smooth: true, lt: 0.2 });
        shp(c, [42, 56 + jaw, 58, 56 + jaw, 56, 64 + jaw, 44, 64 + jaw], '#c8d8e0', { smooth: true }); for (let i = 0; i < 5; i++) line(c, [43 + i * 3.4, 55, 43 + i * 3.4, 58], '#3a4a50', 0.8); for (let i = 0; i < 5; i++) line(c, [44 + i * 3, 56 + jaw, 44 + i * 3, 59 + jaw], '#3a4a50', 0.8);
        c.globalAlpha = 1;
        ell(c, 44, 42, 4.4, 5, '#02060a', { line: false }); ell(c, 56, 42, 4.4, 5, '#02060a', { line: false }); if (!blink) { glowDot(c, 44, 42 + brow, 6, spec.eye, 1); glowDot(c, 56, 42 + brow, 6, spec.eye, 1); }
        shp(c, [48, 48, 52, 48, 50, 52], '#3a4a50', { line: false });
        shp(c, [32, 26, 30, 8, 38, 18, 44, 2, 50, 16, 56, 2, 62, 18, 70, 8, 68, 26, 50, 22], '#a0b0b8', { hi: true }); glowDot(c, 50, 14, 4, spec.eye, 1);
        for (let i = 0; i < 4; i++) { c.strokeStyle = rgba(spec.eye, 0.3); c.lineWidth = 1; c.beginPath(); c.moveTo(20 + i * 20, 100); c.bezierCurveTo(20 + i * 20 + Math.sin(t + i) * 8, 80, 25 + i * 20, 70, 20 + i * 20 + Math.sin(t * 1.3 + i) * 6, 60); c.stroke(); }
        break; }
      case 'alien': {
        shp(c, [0, 100, 12, 80, 34, 74, 50, 74, 66, 74, 88, 80, 100, 100], spec.c1, { hi: true }); shp(c, [26, 84, 34, 66, 50, 62, 66, 66, 74, 84, 50, 90], sh(spec.c1, 0.15), { hi: true }); glowDot(c, 50, 80, 6, spec.c2, 1); line(c, [30, 84, 50, 80, 70, 84], rgba(spec.c2, 0.8), 1);
        shp(c, [45, 60, 55, 60, 54, 72, 46, 72], sh(spec.skin, -0.15));
        shp(c, [22, 34, 26, 10, 50, 2, 74, 10, 78, 34, 70, 50, 58, 62, 50, 66, 42, 62, 30, 50], spec.skin, { smooth: true, lt: 0.3 });
        c.save(); poly(c, [22, 34, 26, 10, 50, 2, 74, 10, 78, 34, 70, 50, 58, 62, 50, 66, 42, 62, 30, 50], true); c.clip(); for (let i = 0; i < 3; i++) { c.strokeStyle = rgba(sh(spec.skin, -0.4), 0.3); c.lineWidth = 0.6; c.beginPath(); c.arc(50, 10 + i * 3, 18 - i * 2, 0.4, Math.PI - 0.4); c.stroke(); } c.restore();
        for (const [ex, sg] of [[38, 1], [62, -1]]) { c.save(); c.translate(ex, 38); c.rotate(0.45 * sg + brow * 0.08 * sg); c.fillStyle = '#05050a'; c.beginPath(); c.ellipse(0, 0, 9, blink ? 0.8 : 5.4, 0, 0, 7); c.fill(); if (!blink) { c.fillStyle = rgba('#ffffff', 0.7); c.beginPath(); c.ellipse(-3, -2, 2.2, 1.1, 0, 0, 7); c.fill(); c.fillStyle = rgba(spec.c2, 0.4); c.beginPath(); c.ellipse(2, 2, 3, 1, 0, 0, 7); c.fill(); } c.restore(); }
        ell(c, 48, 50, 0.6, 0.6, '#3a4048', { line: false }); ell(c, 52, 50, 0.6, 0.6, '#3a4048', { line: false });
        c.fillStyle = '#2a2030'; c.beginPath(); c.ellipse(50, 56, 3, 0.5 + mo * 2.2, 0, 0, 7); c.fill();
        if (st.talking) { c.strokeStyle = rgba(spec.c2, 0.5); c.lineWidth = 0.8; for (let i = 0; i < 3; i++) { c.beginPath(); c.arc(50, 22, 26 + ((t * 20 + i * 8) % 24), Math.PI * 1.15, Math.PI * 1.85); c.stroke(); } }
        break; }
    }
    c.restore();
    // frame vignette
    c.save(); c.scale(W / 100, H / 100); const v = c.createRadialGradient(50, 50, 30, 50, 50, 72); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,0.65)'); c.fillStyle = v; c.fillRect(0, 0, 100, 100);
    if (st.talking) { c.fillStyle = rgba('#ffffff', 0.04 + Math.random() * 0.03); c.fillRect(0, 0, 100, 100); }
    c.restore();
  }
  return { spriteFor, hq, turret, prop, emblem, portrait, glowDot, RES, shp, ell, line, lg };
})();
