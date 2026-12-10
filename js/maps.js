// ---------- Maps (v2): lanes, forward points, elevation, garrisons, dressing ----------
'use strict';
const MAPS = (() => {
  const MW = 3600, MH = 1536, CY = MH / 2, CX = MW / 2, N = 300, S = MH - 300;
  const mx = x => MW - x, my = y => MH - y;
  function mirrorF(f) {
    const g = JSON.parse(JSON.stringify(f));
    if (g.pts) for (let i = 0; i < g.pts.length; i += 2) g.pts[i] = mx(g.pts[i]);
    if (g.poly) for (let i = 0; i < g.poly.length; i += 2) g.poly[i] = mx(g.poly[i]);
    if (g.x !== undefined && g.r) g.x = mx(g.x);
    if (g.rot) g.rot = -g.rot;
    if (g.k === 'building') { g.x = MW - g.x - g.w; if (g.doors) g.doors = g.doors.map(([s, t, w]) => [s === 'e' ? 'w' : s === 'w' ? 'e' : s, (s === 'n' || s === 's') ? 1 - t : t, w]); }
    if (g.rect) g.rect[0] = MW - g.rect[0] - g.rect[2];
    if (g.ford) g.ford = g.ford.map(([x, y, r]) => [mx(x), y, r]);
    return g;
  }
  function mirrorV(f) {
    const g = JSON.parse(JSON.stringify(f));
    if (g.pts) for (let i = 1; i < g.pts.length; i += 2) g.pts[i] = my(g.pts[i]);
    if (g.y !== undefined && g.r) g.y = my(g.y);
    if (g.rot) g.rot = -g.rot;
    if (g.poly) for (let i = 1; i < g.poly.length; i += 2) g.poly[i] = my(g.poly[i]);
    if (g.k === 'building') { g.y = MH - g.y - g.h; if (g.doors) g.doors = g.doors.map(([s, t, w]) => [s === 'n' ? 's' : s === 's' ? 'n' : s, (s === 'e' || s === 'w') ? 1 - t : t, w]); }
    if (g.rect) g.rect[1] = MH - g.rect[1] - g.rect[3];
    if (g.ford) g.ford = g.ford.map(([x, y, r]) => [x, my(y), r]);
    return g;
  }
  const sym = arr => arr.concat(arr.map(mirrorF));
  const symV = arr => arr.concat(arr.map(mirrorV));
  const quad = arr => sym(symV(arr));
  const symP = arr => arr.concat(arr.map(p => ({ ...p, x: mx(p.x), seed: (p.seed || 1) + 7 })));
  const symPV = arr => arr.concat(arr.map(p => ({ ...p, y: my(p.y), seed: (p.seed || 1) + 3 })));
  const quadP = arr => symP(symPV(arr));
  const scatter = (rng, k, n, x0, y0, x1, y1, extra = {}) => { const o = []; for (let i = 0; i < n; i++) o.push({ k, x: x0 + rng() * (x1 - x0), y: y0 + rng() * (y1 - y0), seed: Math.floor(rng() * 100), ...extra }); return o; };
  const zig = (x, y0, y1, amp, seg, slant = 0) => { const p = []; const n = Math.ceil((y1 - y0) / seg); for (let i = 0; i <= n; i++) p.push(x + (i % 2 ? amp : -amp) + slant * Math.sin(i / n * Math.PI * 2), y0 + i * (y1 - y0) / n); return p; };
  // break up straight, grid-aligned authoring: curve long polylines and turn free-standing buildings to odd angles
  const AMP = { road: 22, trench: 12, wire: 16, sandbag: 9, wall: 0 };
  const organic = (feats, rng, maxRot = 0.5) => feats.map(f => {
    if (f.k === 'building' && f.rot === undefined && maxRot) { const g = { ...f }; let a = (rng() - 0.5) * 2 * maxRot; if (Math.abs(a) < 0.1) a = a < 0 ? -0.14 : 0.14; g.rot = +a.toFixed(3); const cx = g.x + g.w / 2, cy = g.y + g.h / 2; g.w = Math.max(g.w, 136); g.h = Math.max(g.h, 136); g.x = cx - g.w / 2; g.y = cy - g.h / 2; return g; }
    if (f.pts && AMP[f.k] && !f.straight) { const amp = AMP[f.k], src = f.pts, out = [src[0], src[1]];
      for (let i = 0; i < src.length - 2; i += 2) { const ax = src[i], ay = src[i + 1], bx = src[i + 2], by = src[i + 3]; const d = Math.hypot(bx - ax, by - ay); const n = Math.floor(d / 150); const nx = -(by - ay) / (d || 1), ny = (bx - ax) / (d || 1); const ph = rng() * 6.28, sg = rng() < 0.5 ? -1 : 1;
        for (let k = 1; k <= n; k++) { const t = k / (n + 1); const off = Math.sin(t * Math.PI * (1 + (n > 3 ? 1 : 0)) + (n > 3 ? ph : 0)) * amp * sg; out.push(+(ax + (bx - ax) * t + nx * off).toFixed(1), +(ay + (by - ay) * t + ny * off).toFixed(1)); }
        out.push(bx, by); }
      return { ...f, pts: out }; }
    return f; });
  const bld = (x, y, w, h, doors, o = {}) => ({ k: 'building', x, y, w, h, doors, ...o });
  const dec = (rng, k, n, x0, y0, x1, y1, r0 = 20, r1 = 60) => { const o = []; for (let i = 0; i < n; i++) o.push({ k, x: x0 + rng() * (x1 - x0), y: y0 + rng() * (y1 - y0), r: r0 + rng() * (r1 - r0), rot: rng() * 6.28 }); return o; };
  const base = { w: MW, h: MH, hq: [{ x: 210, y: CY }, { x: MW - 210, y: CY }] };
  const stdLanes = (ny = N, sy = S, names = ['North', 'Centre', 'South']) => [
    { id: 'north', name: names[0], pts: [[340, CY - 120], [640, ny], [CX, ny], [MW - 640, ny], [MW - 340, CY - 120]] },
    { id: 'mid', name: names[1], pts: [[340, CY], [CX, CY], [MW - 340, CY]] },
    { id: 'south', name: names[2], pts: [[340, CY + 120], [640, sy], [CX, sy], [MW - 640, sy], [MW - 340, CY + 120]] }];
  // standard 7-point layout: outer lanes W/E (spawn points), centre lane W, C, E
  const stdObjs = (n, o = {}) => { const wx = o.wx || 1050, ny = o.ny || N, sy = o.sy || S, cwx = o.cwx || 1180; return [
    { x: wx, y: ny, name: n[0], lane: 0, spawn: true }, { x: mx(wx), y: ny, name: n[1], lane: 0, spawn: true },
    { x: cwx, y: CY, name: n[2], lane: 1, spawn: true }, { x: CX, y: o.cy || CY, name: n[3], lane: 1, income: 2 }, { x: mx(cwx), y: CY, name: n[4], lane: 1, spawn: true },
    { x: wx, y: sy, name: n[5], lane: 2, spawn: true }, { x: mx(wx), y: sy, name: n[6], lane: 2, spawn: true }]; };
  const L = [];

  // ===== 1. Kharon Trenchline =====
  { const r = U.mulberry(11);
    const half = [
      { k: 'road', pts: [0, CY, 760, CY], w: 44 },
      { k: 'hill', x: 520, y: 250, r: 230, h: 2 }, { k: 'hill', x: 520, y: MH - 250, r: 230, h: 2 }, { k: 'hill', x: 1500, y: 160, r: 170, h: 1 },
      // support trench, front trench, communication saps
      { k: 'trench', pts: zig(760, 140, MH - 140, 26, 120, 60), w: 30, straight: true },
      { k: 'trench', pts: zig(1120, 110, MH - 110, 36, 104, -70), w: 34, straight: true },
      { k: 'trench', pts: [760, 300, 940, 330, 1120, 300], w: 24 }, { k: 'trench', pts: [760, CY, 1120, CY], w: 24 }, { k: 'trench', pts: [760, S, 940, S - 30, 1120, S], w: 24 },
      { k: 'trench', pts: [1120, 520, 1330, 560], w: 24 }, { k: 'trench', pts: [1120, MH - 520, 1330, MH - 560], w: 24 },
      { k: 'wire', pts: [1270, 120, 1300, 420, 1260, 700], w: 22 }, { k: 'wire', pts: [1260, 840, 1300, 1120, 1270, 1420], w: 22 },
      { k: 'sandbag', pts: [1170, 250, 1185, 350], w: 20 }, { k: 'sandbag', pts: [1170, S - 50, 1185, S + 50], w: 20 }, { k: 'sandbag', pts: [1190, CY - 70, 1205, CY + 70], w: 20 },
      bld(880, 196, 150, 110, [['e', 0.5], ['s', 0.4]], { name: 'Command Dugout' }), bld(880, MH - 306, 150, 110, [['e', 0.5], ['n', 0.6]], { name: 'Aid Post' }),
      bld(590, CY - 190, 120, 100, [['e', 0.5], ['s', 0.5]]), bld(590, CY + 90, 120, 100, [['e', 0.5], ['n', 0.5]]),
    ];
    const ROT = 0.5; const feats = [...sym(organic(half, r, ROT)),
      ...Array.from({ length: 34 }, () => ({ k: 'crater', x: 1340 + r() * 920, y: 80 + r() * 1380, r: 22 + r() * 44 })),
      ...Array.from({ length: 12 }, () => ({ k: 'mud', x: 1340 + r() * 920, y: 100 + r() * 1340, r: 50 + r() * 70 })),
      { k: 'crater', x: CX, y: CY, r: 120 }, { k: 'rubble', x: CX, y: CY, r: 40 },
      bld(1700, 190, 200, 150, [['w', 0.5], ['e', 0.5], ['s', 0.5]], { ruined: true, name: 'Ruined Farm', rot: 0.38 }), { k: 'wall', pts: [1600, 400, 1700, 440, 1770, 420], w: 16 }, { k: 'wall', pts: [1850, 400, 1930, 350, 1990, 360], w: 16 }, bld(1930, 150, 136, 136, [['w', 0.5], ['s', 0.5]], { ruined: true, name: 'Barn', rot: -0.6 }),
      { k: 'brush', x: CX - 90, y: S + 20, r: 110 }, { k: 'brush', x: CX + 110, y: S - 30, r: 100 }, { k: 'shallow', x: CX, y: S + 150, r: 70 },
    ];
    const props = [...symP([{ k: 'wreck', x: 1440, y: 980, seed: 2 }, { k: 'hedgehog', x: 1330, y: 640 }, { k: 'hedgehog', x: 1340, y: 900 }, { k: 'hedgehog', x: 1350, y: 250 }, { k: 'hedgehog', x: 1350, y: S + 40 }, { k: 'crate', x: 800, y: 700 }, { k: 'crate', x: 820, y: 850 }, { k: 'xbarrel', x: 1060, y: 420 }, { k: 'xbarrel', x: 1050, y: MH - 430 }, { k: 'banner', x: 560, y: 640 }, { k: 'lamp', x: 520, y: 520 }, { k: 'lamp', x: 520, y: MH - 520 }, { k: 'sandbag', x: 1010, y: 620 }, { k: 'sandbag', x: 1010, y: 920 }, { k: 'barrel', x: 860, y: 330 }, { k: 'cart', x: 700, y: 820 }]),
      ...scatter(r, 'bones', 16, 1340, 100, 2260, 1440), ...scatter(r, 'deadtree', 9, 1620, 1050, 1980, 1440), ...scatter(r, 'deadtree', 7, 1340, 100, 2260, 900), { k: 'wreck', x: CX + 30, y: 560, seed: 3 }, { k: 'cart', x: 1760, y: 420 }, { k: 'crate', x: 1850, y: 260 }];
    L.push({ ...base, id: 'kharon', name: 'Kharon Trenchline', biome: 'mud', theme: 'trenches', seed: 11, desc: 'Two trench systems face each other across a no man\'s land of craters, mud and wire. Ridges behind each line give the guns a view; the Great Crater in the middle is the only cover between them.',
      features: feats, props, lanes: stdLanes(N, S, ['Farm Road', 'The Crater', 'Shattered Wood']),
      objectives: stdObjs(['Bunker Ridge', 'Iron Ridge', 'Fire Step', 'The Great Crater', 'Gallows Step', 'Southern Sap', 'Gallows Sap'], { wx: 1100, cwx: 1150 }).concat([{ x: 1800, y: 270, name: 'Ruined Farm', lane: 0, income: 1.5 }, { x: CX, y: S, name: 'Shattered Wood', lane: 2, income: 1.5 }]),
      decals: [...dec(r, 'scorch', 40, 1300, 60, 2300, 1480), ...dec(r, 'puddle', 26, 700, 60, 2900, 1480, 30, 90), ...dec(r, 'tracks', 10, 100, 600, 800, 940, 60, 120)],
      light: { tod: 'storm', sun: [215, 28], sunCol: '#b8c0c8', ambCol: '#4a5560', fogCol: '#59626a', fogNear: 40, fogFar: 190, sky: 'overcast' },
      events: [{ fn: 'artillery', start: 70, every: 65 }, { fn: 'gas', start: 150, every: 120 }, { fn: 'supply', start: 100, every: 110 }], ambient: [{ k: 'distantArty', every: 9 }, { k: 'flyby', every: 50 }, { k: 'lightning', every: 22 }], weather: 'rain' });
  }
  // ===== 2. Ruins of Vesh =====
  { const r = U.mulberry(22); const feats = []; const ROT = 0.13;
    feats.push({ k: 'bridge', pts: [1690, N, 1910, N], w: 76, stone: true }, { k: 'bridge', pts: [1690, CY, 1910, CY], w: 120, stone: true }, { k: 'bridge', pts: [1690, S, 1910, S], w: 76, stone: true });
    feats.push({ k: 'river', pts: [CX, -20, CX - 10, 500, CX + 10, 1000, CX, 1560], w: 118 });
    const half = [];
    half.push({ k: 'road', pts: [0, CY, 1700, CY], w: 76 }, { k: 'road', pts: [640, 0, 640, MH], w: 56 }, { k: 'road', pts: [1240, 0, 1240, MH], w: 56 }, { k: 'road', pts: [640, N, 1700, N], w: 56 }, { k: 'road', pts: [640, S, 1700, S], w: 56 }, { k: 'road', pts: [1640, 60, 1640, MH - 60], w: 40 }, { k: 'road', pts: [330, CY - 60, 640, 250, 980, 250], w: 44 }, { k: 'road', pts: [330, CY + 60, 640, MH - 250, 980, MH - 250], w: 44 });
    half.push({ k: 'plateau', rect: [700, 60, 500, 170], h: 1 }); // raised transit embankment north
    const blocks = [[700, 370, 230, 150, 'Hab 4'], [700, 560, 230, 130, 'Chapel'], [700, 850, 230, 130], [700, 1020, 230, 150, 'Depot'], [1300, 370, 250, 150, 'Manufactorum'], [1300, 1016, 250, 150, 'Foundry Hall'], [960, 380, 220, 130], [960, 1026, 220, 130], [1300, 560, 180, 130, 'Customs House'], [1300, 846, 180, 130],
      [400, 80, 180, 150], [400, MH - 230, 180, 150], [700, 60, 220, 150], [1300, 50, 240, 160], [700, MH - 210, 220, 150], [1300, MH - 210, 240, 160], [980, 60, 200, 150], [980, MH - 210, 200, 150]];
    blocks.forEach(([x, y, w, h, name], i) => half.push(bld(x, y, w, h, [['n', 0.5], ['s', 0.5], ['e', 0.35], ['w', 0.65]], { ruined: i % 4 === 2, tall: i % 2 === 0, name, id: 'b' + i })));
    half.push({ k: 'rubble', x: 1150, y: 620, r: 44 }, { k: 'rubble', x: 1560, y: 640, r: 34 }, { k: 'rubble', x: 1180, y: 900, r: 40 }, { k: 'rubble', x: 880, y: 300, r: 30 }, { k: 'rubble', x: 1500, y: S, r: 30 },
      { k: 'sandbag', pts: [1600, CY - 90, 1630, CY - 30], w: 20 }, { k: 'sandbag', pts: [1600, CY + 90, 1630, CY + 30], w: 20 }, { k: 'sandbag', pts: [1560, N - 50, 1570, N + 50], w: 20 }, { k: 'sandbag', pts: [1560, S - 50, 1570, S + 50], w: 20 }, { k: 'crater', x: 1080, y: CY, r: 46 }, { k: 'crater', x: 860, y: S + 10, r: 36 });
    feats.push(...sym(organic(half, r, ROT)));
    const props = [...symP([{ k: 'statue', x: 1150, y: CY - 70 }, { k: 'statue', x: 1150, y: CY + 70 }, { k: 'lamp', x: 620, y: 640 }, { k: 'lamp', x: 620, y: 900 }, { k: 'lamp', x: 1220, y: 640 }, { k: 'lamp', x: 1220, y: 900 }, { k: 'wreck', x: 1100, y: N + 6, seed: 1 }, { k: 'wreck', x: 940, y: S - 4, seed: 4 }, { k: 'xbarrel', x: 1250, y: 820 }, { k: 'xbarrel', x: 1240, y: 700 }, { k: 'crate', x: 1600, y: S - 70 }, { k: 'crate', x: 1590, y: N + 70 }, { k: 'cart', x: 900, y: CY + 60 }, { k: 'banner', x: 1660, y: 650 }, { k: 'ruin', x: 520, y: 640 }, { k: 'pillar', x: 1660, y: 890 }, { k: 'hedgehog', x: 1500, y: CY - 30 }, { k: 'hedgehog', x: 1500, y: CY + 30 }, { k: 'barrel', x: 990, y: 540 }, { k: 'toxbarrel', x: 1560, y: 1000 }, { k: 'pipe', x: 1660, y: 480 }, { k: 'pipe', x: 1660, y: 1060 }]),
      ...scatter(r, 'crate', 12, 400, 100, 3200, 1400), ...scatter(r, 'bones', 8, 400, 100, 3200, 1400), ...scatter(r, 'lamp', 6, 600, 250, 3000, 1300)];
    L.push({ ...base, id: 'vesh', name: 'Ruins of Vesh', biome: 'city', theme: 'hive', seed: 22, desc: 'A burning hive-city cut in two by the Grand Canal. Three bridges are the only crossings; every block on either bank can be garrisoned, and the gutted ones can come down on whoever is inside.',
      features: feats, props, lanes: stdLanes(N, S, ['Transit Way', 'Grand Bridge', 'Dockside']),
      objectives: stdObjs(['Manufactorum', 'Chapel Square', 'Statue Plaza', 'Grand Bridge', 'Victory Plaza', 'Rail Depot', 'Hab Block 9'], { wx: 1240, cwx: 1150 }).concat([{ x: CX, y: N, name: 'North Span', lane: 0, income: 1.5 }, { x: CX, y: S, name: 'South Span', lane: 2, income: 1.5 }]),
      decals: [...dec(r, 'scorch', 36, 500, 60, 3100, 1480), ...dec(r, 'crack', 30, 500, 60, 3100, 1480, 30, 80), ...dec(r, 'rubble', 30, 500, 60, 3100, 1480, 20, 50), ...dec(r, 'tracks', 8, 300, 700, 3300, 840, 60, 100)],
      light: { tod: 'night', sun: [140, 22], sunCol: '#ff9a5a', ambCol: '#2a2f48', fogCol: '#3a2a2a', fogNear: 35, fogFar: 170, sky: 'firelit' },
      events: [{ fn: 'collapse', start: 110, every: 100 }, { fn: 'supply', start: 60, every: 80 }, { fn: 'artillery', start: 200, every: 150 }], ambient: [{ k: 'embers', every: 1 }, { k: 'flyby', every: 40 }, { k: 'distantArty', every: 14 }], weather: 'ash' });
  }
  // ===== 3. Verdant Shrine =====
  { const r = U.mulberry(33); const feats = []; const ROT = 0.6;
    feats.push({ k: 'bridge', pts: [1770, CY + 30, 1960, CY], w: 66, stone: true });
    feats.push({ k: 'river', pts: [1560, -40, 1660, 300, 1920, 560, 1840, 980, 2040, 1270, 2040, 1580], w: 92, banks: 10, ford: [[1700, 330, 64], [2020, 1250, 64]] });
    const half = [];
    half.push({ k: 'road', pts: [0, CY, 700, CY, 1300, CY + 20, 1770, CY + 30], w: 36 });
    half.push({ k: 'hill', x: 1000, y: 330, r: 260, h: 2 }, { k: 'hill', x: 640, y: 1160, r: 200, h: 1 }, { k: 'hill', x: 1380, y: CY, r: 150, h: 1 });
    for (let i = 0; i < 11; i++) half.push({ k: 'brush', x: 480 + r() * 1040, y: 100 + r() * 1340, r: 60 + r() * 70 });
    // Shrine of Dusk: horseshoe wall open toward the river, on the hill
    half.push({ k: 'wall', pts: [880, 250, 940, 200, 1060, 200, 1120, 250], w: 18 }, { k: 'wall', pts: [880, 330, 880, 410, 940, 450], w: 18 }, { k: 'wall', pts: [1120, 330, 1120, 410, 1060, 450], w: 18 }, { k: 'floor', rect: [930, 250, 140, 150] });
    // Shrine of Dawn: sunken court with colonnade
    half.push({ k: 'wall', pts: [900, S - 90, 1100, S - 90], w: 16 }, { k: 'wall', pts: [900, S + 90, 980, S + 90], w: 16 }, { k: 'wall', pts: [1040, S + 90, 1100, S + 90], w: 16 }, { k: 'floor', rect: [920, S - 70, 160, 140] }, { k: 'rubble', x: 1140, y: S, r: 34 });
    half.push({ k: 'rock', x: 620, y: 520, r: 46 }, { k: 'rock', x: 660, y: 980, r: 50 }, { k: 'rock', x: 1420, y: 520, r: 40 }, { k: 'rock', x: 1500, y: 1040, r: 44 }, { k: 'sandbag', pts: [1260, CY - 60, 1280, CY + 80], w: 18 }, { k: 'shallow', x: 1300, y: 1380, r: 70 });
    feats.push(...sym(organic(half, r, ROT)).filter(f => !(f.k === 'road' && f.pts[0] > 1800) && !(f.k === 'brush' && Math.abs(f.x - 1850) < 260)));
    feats.push({ k: 'road', pts: [MW, CY, MW - 700, CY, MW - 1300, CY - 10, 1960, CY], w: 36 });
    feats.push({ k: 'hill', x: 1860, y: 190, r: 150, h: 1 });
    const props = [...symP([{ k: 'pillar', x: 940, y: 280 }, { k: 'pillar', x: 1060, y: 280 }, { k: 'pillar', x: 940, y: 400 }, { k: 'pillar', x: 1060, y: 400 }, { k: 'statue', x: 1000, y: 240 }, { k: 'crystal', x: 1000, y: S }, { k: 'pillar', x: 930, y: S - 60 }, { k: 'pillar', x: 1070, y: S - 60 }, { k: 'arch', x: 1180, y: CY + 4 }, { k: 'statue', x: 1380, y: CY - 60 }, { k: 'brazier', x: 880, y: CY - 40 }, { k: 'brazier', x: 880, y: CY + 40 }, { k: 'ruin', x: 1240, y: 300 }, { k: 'tomb', x: 760, y: 700 }, { k: 'rock', x: 1560, y: 760, seed: 5 }]),
      ...scatter(r, 'oak', 30, 300, 60, 1450, 1480), ...scatter(r, 'oak', 30, 2150, 60, 3300, 1480), ...scatter(r, 'pine', 16, 300, 60, 3300, 1480), ...scatter(r, 'fern', 50, 300, 60, 3300, 1480), ...scatter(r, 'mushroom', 14, 300, 60, 3300, 1480), { k: 'crystal', x: 1860, y: 180 }, { k: 'crystal', x: 2020, y: 1420 }, { k: 'obelisk', x: 1860, y: 240 }];
    L.push({ ...base, id: 'shrine', name: 'Verdant Shrine', biome: 'forest', theme: 'grove', seed: 33, desc: 'Sylvaris shrines stand on wooded hills either side of a winding river. One stone bridge and two fords cross it. The undergrowth hides whoever holds still, and storms gather over the standing stones.',
      features: feats, props: props.filter(p => !(Math.abs(p.x - 1850) < 150 && Math.abs(p.y - 780) < 300)), lanes: [
        { id: 'north', name: 'Dusk Ford', pts: [[340, CY - 120], [640, 330], [1700, 330], [2600, 330], [MW - 340, CY - 120]] }, { id: 'mid', name: 'Moonbridge', pts: [[340, CY], [1300, CY + 20], [1865, CY + 15], [2300, CY], [MW - 340, CY]] }, { id: 'south', name: 'Dawn Ford', pts: [[340, CY + 120], [640, S], [2020, 1250], [2600, S], [MW - 340, CY + 120]] }],
      objectives: [{ x: 1000, y: 330, name: 'Shrine of Dusk', lane: 0, spawn: true }, { x: 2600, y: 330, name: 'Shrine of Stars', lane: 0, spawn: true }, { x: 1300, y: CY + 20, name: 'Wayfarer\'s Arch', lane: 1, spawn: true }, { x: 1866, y: CY + 14, name: 'Moonbridge', lane: 1, income: 2 }, { x: 2300, y: CY - 10, name: 'Pilgrim\'s Rest', lane: 1, spawn: true }, { x: 1000, y: S, name: 'Shrine of Dawn', lane: 2, spawn: true }, { x: 2600, y: S, name: 'Shrine of Tides', lane: 2, spawn: true }, { x: 1860, y: 200, name: 'Standing Stones', lane: 0, income: 1.5 }],
      decals: [...dec(r, 'leaves', 50, 300, 60, 3300, 1480, 30, 90), ...dec(r, 'moss', 30, 300, 60, 3300, 1480, 30, 70), ...dec(r, 'rune', 6, 900, 200, 2700, 1300, 30, 50)],
      light: { tod: 'dawn', sun: [80, 24], sunCol: '#ffd9a0', ambCol: '#4a6a58', fogCol: '#8fb8a0', fogNear: 45, fogFar: 200, sky: 'misty' },
      events: [{ fn: 'lightning', start: 50, every: 30 }, { fn: 'flood', start: 180, every: 160 }, { fn: 'supply', start: 120, every: 120 }], ambient: [{ k: 'birds', every: 18 }, { k: 'lightning', every: 26 }], weather: 'fireflies' });
  }
  // ===== 4. Ashfall Foundry =====
  { const r = U.mulberry(44); const feats = []; const ROT = 0.3;
    const brX = [1000, 1420, CX, mx(1420), mx(1000)];
    for (const x of brX) feats.push({ k: 'bridge', pts: [x, 470, x, 590], w: 64 }, { k: 'bridge', pts: [x, MH - 590, x, MH - 470], w: 64 });
    feats.push({ k: 'lava', pts: [760, 530, 1300, 520, CX, 545, 2300, 520, 2840, 530], w: 62 }, { k: 'lava', pts: [760, MH - 530, 1300, MH - 520, CX, MH - 545, 2300, MH - 520, 2840, MH - 530], w: 62 });
    feats.push({ k: 'lava', x: CX, y: CY, r: 70 });
    const half = [{ k: 'road', pts: [0, CY, 1660, CY], w: 60 }, { k: 'road', pts: [560, N, 1720, N], w: 44 }, { k: 'road', pts: [560, S, 1720, S], w: 44 },
      bld(1140, 110, 300, 160, [['w', 0.5], ['e', 0.5], ['s', 0.3], ['s', 0.75]], { tall: true, name: 'Smelter Hall' }), bld(1140, MH - 270, 300, 160, [['w', 0.5], ['e', 0.5], ['n', 0.3], ['n', 0.75]], { tall: true, name: 'Rolling Mill' }),
      bld(1240, 670, 190, 200, [['w', 0.5], ['e', 0.5], ['n', 0.5], ['s', 0.5]], { name: 'Control Block' }), bld(720, 640, 130, 110, [['e', 0.5], ['s', 0.5]]), bld(720, 790, 130, 110, [['e', 0.5], ['n', 0.5]]),
      { k: 'plateau', rect: [1500, 80, 220, 330], h: 1 }, { k: 'plateau', rect: [1500, MH - 410, 220, 330], h: 1 }, { k: 'hill', x: 880, y: 250, r: 150, h: 2 }, { k: 'hill', x: 880, y: MH - 250, r: 150, h: 2 },
      { k: 'sandbag', pts: [940, 650, 940, 886], w: 20 }, { k: 'sandbag', pts: [1560, 660, 1590, 730], w: 20 }, { k: 'sandbag', pts: [1560, 876, 1590, 806], w: 20 }, { k: 'rubble', x: 800, y: 380, r: 40 }, { k: 'rubble', x: 820, y: 1160, r: 40 }, { k: 'rubble', x: 1640, y: 280, r: 36 }, { k: 'rubble', x: 1640, y: MH - 280, r: 36 },
      { k: 'wall', pts: [1500, 420, 1620, 420], w: 16 }, { k: 'wall', pts: [1500, MH - 420, 1620, MH - 420], w: 16 }, { k: 'crater', x: 1080, y: CY + 20, r: 40 }];
    feats.push(...sym(organic(half, r, ROT)));
    const props = [...symP([{ k: 'pipe', x: 900, y: 440 }, { k: 'pipe', x: 900, y: 1100 }, { k: 'pipe', x: 1300, y: 430 }, { k: 'pipe', x: 1300, y: 1110 }, { k: 'vent', x: 1560, y: 440 }, { k: 'vent', x: 1560, y: 1100 }, { k: 'vent', x: 1100, y: CY - 130 }, { k: 'toxbarrel', x: 1160, y: 640 }, { k: 'xbarrel', x: 1180, y: 900 }, { k: 'xbarrel', x: 1480, y: 320 }, { k: 'xbarrel', x: 1480, y: MH - 320 }, { k: 'toxbarrel', x: 1700, y: 700 }, { k: 'wreck', x: 1600, y: S + 60 }, { k: 'brazier', x: 600, y: 640 }, { k: 'brazier', x: 600, y: 900 }, { k: 'crate', x: 1000, y: 200 }, { k: 'crate', x: 1030, y: 230 }, { k: 'crate', x: 1000, y: MH - 200 }, { k: 'cart', x: 1480, y: CY + 60 }, { k: 'hedgehog', x: 1700, y: CY - 90 }, { k: 'hedgehog', x: 1700, y: CY + 90 }, { k: 'lamp', x: 1100, y: N + 60 }, { k: 'lamp', x: 1100, y: S - 60 }]),
      ...scatter(r, 'rock', 10, 400, 80, 3200, 1450), ...scatter(r, 'vent', 6, 800, 640, 2800, 900), ...scatter(r, 'barrel', 10, 700, 100, 2900, 1440)];
    L.push({ ...base, id: 'foundry', name: 'Ashfall Foundry', biome: 'foundry', theme: 'foundry', seed: 44, desc: 'Two rivers of molten metal split the works into three lanes joined by ten narrow bridges. The mill halls can be held like forts, the slag heaps overlook the bridges, and the forges erupt without warning.',
      features: feats, props, lanes: stdLanes(N, S, ['Smelter Row', 'Furnace Way', 'Mill Row']).map(l => l.id === 'mid' ? { ...l, pts: [[340, CY], [1560, CY], [CX, CY - 130], [MW - 1560, CY], [MW - 340, CY]] } : l),
      objectives: stdObjs(['Smelter Hall', 'Crucible', 'Control Block', 'Core Furnace', 'Pump House', 'Rolling Mill', 'Slag Works'], { wx: 1290, cwx: 1335, cy: CY - 130 }).concat([{ x: CX, y: N, name: 'Gantry North', lane: 0, income: 1.5 }, { x: CX, y: S, name: 'Gantry South', lane: 2, income: 1.5 }]),
      decals: [...dec(r, 'scorch', 40, 500, 60, 3100, 1480), ...dec(r, 'oil', 30, 500, 60, 3100, 1480, 30, 70), ...dec(r, 'grate', 14, 700, 200, 2900, 1300, 30, 40)],
      light: { tod: 'night', sun: [200, 18], sunCol: '#ff8a4a', ambCol: '#3a2620', fogCol: '#3a201a', fogNear: 30, fogFar: 160, sky: 'smog' },
      events: [{ fn: 'eruption', start: 60, every: 55 }, { fn: 'supply', start: 130, every: 120 }], ambient: [{ k: 'embers', every: 1 }, { k: 'steam', every: 6 }], weather: 'embers' });
  }
  // ===== 5. Frozen Relay =====
  { const r = U.mulberry(55); const feats = []; const ROT = 0.6;
    feats.push({ k: 'ice', x: CX, y: CY, r: 330 }, { k: 'ice', x: 1620, y: 560, r: 170 }, { k: 'ice', x: 1980, y: 980, r: 170 });
    feats.push(bld(1700, 670, 200, 196, [['w', 0.5], ['e', 0.5], ['n', 0.5], ['s', 0.5]], { tall: true, col: '#6a7078', name: 'Relay Station' }));
    const half = [{ k: 'road', pts: [0, CY, 1380, CY], w: 40 },
      // rock passes: north and south lanes squeeze through gaps in ridges
      { k: 'rock', x: 1240, y: 110, r: 80 }, { k: 'rock', x: 1260, y: 500, r: 96 }, { k: 'rock', x: 1240, y: 590, r: 60 }, { k: 'rock', x: 1260, y: MH - 500, r: 96 }, { k: 'rock', x: 1240, y: MH - 590, r: 60 }, { k: 'rock', x: 1240, y: MH - 110, r: 80 }, { k: 'rock', x: 900, y: 560, r: 50 }, { k: 'rock', x: 900, y: MH - 560, r: 50 }, { k: 'rock', x: 1520, y: 150, r: 60 }, { k: 'rock', x: 1520, y: MH - 150, r: 60 },
      { k: 'hill', x: 1240, y: 300, r: 260, h: 2 }, { k: 'hill', x: 1240, y: MH - 300, r: 260, h: 2 }, { k: 'hill', x: 620, y: CY, r: 220, h: 1 },
      { k: 'trench', pts: zig(720, 180, MH - 180, 20, 130, 70), w: 30, straight: true }, { k: 'sandbag', pts: [1080, 620, 1100, 720], w: 20 }, { k: 'sandbag', pts: [1080, 816, 1100, 916], w: 20 }, { k: 'sandbag', pts: [1400, N - 60, 1410, N + 60], w: 20 }, { k: 'sandbag', pts: [1400, S - 60, 1410, S + 60], w: 20 },
      bld(960, 130, 170, 120, [['s', 0.5], ['e', 0.5]], { col: '#6a7078', name: 'Listening Post' }), bld(960, MH - 250, 170, 120, [['n', 0.5], ['e', 0.5]], { col: '#6a7078', name: 'Generator Shed' }), bld(1120, 700, 130, 136, [['e', 0.5], ['w', 0.5]], { col: '#6a7078', name: 'Checkpoint' }),
      { k: 'crater', x: 1420, y: 700, r: 34 }, { k: 'crater', x: 1460, y: 860, r: 30 }];
    feats.push(...sym(organic(half, r, ROT)));
    const props = [...symP([{ k: 'pine', x: 500, y: 200 }, { k: 'pine', x: 560, y: 1300 }, { k: 'icespike', x: 1470, y: 500 }, { k: 'icespike', x: 1470, y: 1040 }, { k: 'crate', x: 1050, y: 270 }, { k: 'crate', x: 1050, y: MH - 280 }, { k: 'lamp', x: 1150, y: 660 }, { k: 'lamp', x: 1150, y: 880 }, { k: 'wreck', x: 1380, y: 790, seed: 2 }, { k: 'hedgehog', x: 1330, y: N }, { k: 'hedgehog', x: 1330, y: S }, { k: 'barrel', x: 1140, y: 300 }, { k: 'xbarrel', x: 1160, y: MH - 310 }, { k: 'banner', x: 700, y: CY - 60 }, { k: 'pipe', x: 1600, y: 660 }]), ...scatter(r, 'pine', 26, 300, 60, 3300, 1480).filter(p => Math.abs(p.x - CX) > 450), ...scatter(r, 'icespike', 10, 1300, 200, 2300, 1300).filter(p => U.dist(p.x, p.y, CX, CY) > 150), ...scatter(r, 'rock', 8, 400, 80, 3200, 1450)];
    L.push({ ...base, id: 'relay', name: 'Frozen Relay', biome: 'snow', theme: 'tundra', seed: 55, desc: 'A vox-relay stands on a frozen lake. The flanking lanes squeeze through rock passes under high ridges; the lake itself is open, fast and deadly. Blizzards blind the guns and the ice can give way.',
      features: feats, props, lanes: stdLanes(N, S, ['North Pass', 'The Lake', 'South Pass']),
      objectives: stdObjs(['Listening Post', 'Glacier Gate', 'West Checkpoint', 'The Relay', 'East Checkpoint', 'Generator Shed', 'Frost Hollow'], { wx: 1050, cwx: 1185 }).concat([{ x: CX, y: 210, name: 'North Shore', lane: 0, income: 1.5 }, { x: CX, y: MH - 210, name: 'South Shore', lane: 2, income: 1.5 }]),
      decals: [...dec(r, 'crack', 30, 1400, 400, 2200, 1140, 40, 110), ...dec(r, 'scorch', 16, 500, 60, 3100, 1480), ...dec(r, 'tracks', 12, 300, 600, 3300, 940, 60, 120)],
      light: { tod: 'day', sun: [160, 20], sunCol: '#e8f0ff', ambCol: '#7a90a8', fogCol: '#c8d8e8', fogNear: 50, fogFar: 210, sky: 'pale' },
      events: [{ fn: 'blizzard', start: 90, every: 110 }, { fn: 'icebreak', start: 200, every: 140 }, { fn: 'supply', start: 140, every: 120 }], ambient: [{ k: 'wind', every: 8 }, { k: 'flyby', every: 60 }], weather: 'snow' });
  }
  // ===== 6. Necropolis of Ur-Khet =====
  { const r = U.mulberry(66); const feats = []; const ROT = 0.5; const wc = '#a89070';
    // stepped pyramid mound in the centre with a walled precinct and four gates
    feats.push({ k: 'plateau', rect: [1570, 538, 460, 460], h: 1, rot: 0.785 }, { k: 'plateau', rect: [1655, 623, 290, 290], h: 2, rot: 0.785 }, { k: 'plateau', rect: [1730, 698, 140, 140], h: 3, rot: 0.785 }, { k: 'floor', rect: [1500, 468, 600, 600], rot: 0.785 });
    // diamond wall: vertices W (1360,768) N (1800,328) E S, each vertex is a gate
    const q = [{ k: 'wall', pts: [1420, 708, 1740, 388], w: 24, col: wc }];
    feats.push(...quad(q));
    const half = [{ k: 'road', pts: [0, CY, 1380, CY], w: 50 }, { k: 'road', pts: [600, N, 1800, N], w: 34 }, { k: 'road', pts: [600, S, 1800, S], w: 34 },
      { k: 'brush', x: 880, y: 470, r: 80 }, { k: 'brush', x: 880, y: MH - 470, r: 80 }, { k: 'shallow', x: 640, y: 420, r: 70 }, { k: 'hill', x: 1180, y: 160, r: 190, h: 1 }, { k: 'hill', x: 1180, y: MH - 160, r: 190, h: 1 }, { k: 'hill', x: 520, y: 1180, r: 180, h: 2 },
      bld(1050, 210, 190, 140, [['e', 0.5], ['s', 0.5], ['w', 0.5]], { col: wc, ruined: true, name: 'Tomb of Kings' }), bld(1050, MH - 350, 190, 140, [['e', 0.5], ['n', 0.5], ['w', 0.5]], { col: wc, name: 'Embalmers\' Hall' }),
      bld(1100, 690, 150, 156, [['e', 0.5], ['w', 0.5]], { col: wc, name: 'Gatehouse' }),
      { k: 'wall', pts: [760, 560, 900, 560], w: 16, col: wc }, { k: 'wall', pts: [760, MH - 560, 900, MH - 560], w: 16, col: wc }, { k: 'wall', pts: [1250, 540, 1330, 620], w: 16, col: wc }, { k: 'wall', pts: [1250, MH - 540, 1330, MH - 620], w: 16, col: wc },
      { k: 'rubble', x: 1300, y: N + 60, r: 36 }, { k: 'rubble', x: 1300, y: S - 60, r: 36 }, { k: 'sandbag', pts: [1380, CY - 70, 1400, CY + 70], w: 18 }, { k: 'crater', x: 960, y: CY + 70, r: 36 }];
    feats.push(...sym(organic(half, r, ROT)));
    const props = [...symP([{ k: 'obelisk', x: 1400, y: 640 }, { k: 'obelisk', x: 1400, y: 896 }, { k: 'palm', x: 640, y: 340 }, { k: 'palm', x: 700, y: 450 }, { k: 'palm', x: 580, y: 470 }, { k: 'statue', x: 1560, y: 600 }, { k: 'statue', x: 1560, y: 936 }, { k: 'brazier', x: 1420, y: CY - 50 }, { k: 'brazier', x: 1420, y: CY + 50 }, { k: 'pillar', x: 1600, y: CY - 90 }, { k: 'pillar', x: 1600, y: CY + 90 }, { k: 'arch', x: 1290, y: CY }, { k: 'cart', x: 900, y: CY - 70 }, { k: 'skullpile', x: 1280, y: 400 }, { k: 'skullpile', x: 1280, y: MH - 400 }]), ...scatter(r, 'tomb', 40, 1440, 410, 2160, 1126).filter(p => Math.abs(p.x - CX) + Math.abs(p.y - CY) < 400 && U.dist(p.x, p.y, CX, CY) > 250 && Math.abs(p.y - CY) > 50 && Math.abs(p.x - CX) > 50), ...scatter(r, 'skullpile', 8, 500, 100, 3100, 1440), ...scatter(r, 'tomb', 16, 700, 100, 2900, 1440), ...scatter(r, 'palm', 10, 300, 80, 3300, 1450), ...scatter(r, 'rock', 8, 300, 80, 3300, 1450), { k: 'obelisk', x: CX, y: CY - 30 }];
    L.push({ ...base, id: 'necro', name: 'Necropolis of Ur-Khet', biome: 'desert', theme: 'necropolis', seed: 66, desc: 'A sand-blasted city of the dead. A stepped burial mound rises inside a walled precinct with four gates; whoever stands on top sees everything. Sandstorms roll in, and the old guardians do not like visitors.',
      features: feats, props, lanes: stdLanes(N, S, ['Kings\' Road', 'Processional Way', 'Embalmers\' Road']),
      objectives: stdObjs(['Tomb of Kings', 'Sun Gate', 'West Gatehouse', 'The Sepulchre', 'East Gatehouse', 'Embalmers\' Hall', 'Oasis Shrine'], { wx: 1145, cwx: 1175 }).concat([{ x: CX, y: N, name: 'North Gate', lane: 0, income: 1.5 }, { x: CX, y: S, name: 'South Gate', lane: 2, income: 1.5 }]),
      decals: [...dec(r, 'sandrift', 40, 300, 60, 3300, 1480, 40, 120), ...dec(r, 'rune', 12, 1480, 450, 2120, 1086, 30, 50), ...dec(r, 'crack', 20, 500, 60, 3100, 1480, 30, 70)],
      light: { tod: 'dusk', sun: [285, 14], sunCol: '#ffb070', ambCol: '#6a5068', fogCol: '#c89a70', fogNear: 45, fogFar: 200, sky: 'dust' },
      events: [{ fn: 'sandstorm', start: 100, every: 130 }, { fn: 'guardians', start: 150, every: 150 }, { fn: 'supply', start: 80, every: 120 }], ambient: [{ k: 'wind', every: 7 }, { k: 'birds', every: 30 }], weather: 'dust' });
  }
  // ===== 7. The Veil Breach =====
  { const r = U.mulberry(77); const feats = []; const ROT = 0.6; const wc = '#5a4a5e';
    feats.push({ k: 'bridge', pts: [1680, N + 60, 1920, N + 60], w: 76, stone: true }, { k: 'bridge', pts: [1680, S - 60, 1920, S - 60], w: 76, stone: true }, { k: 'bridge', pts: [1680, CY, 1920, CY], w: 66, stone: true });
    feats.push({ k: 'void', pts: [CX, -40, 1760, 300, 1840, 600, 1780, 900, 1830, 1200, CX, 1580], w: 136 });
    const half = [{ k: 'road', pts: [0, CY, 900, CY], w: 46 }, { k: 'hill', x: 1300, y: 220, r: 200, h: 2 }, { k: 'hill', x: 1300, y: MH - 220, r: 200, h: 2 }, { k: 'hill', x: 1560, y: CY, r: 130, h: 1 },
      { k: 'rock', x: 1300, y: 130, r: 60 }, { k: 'rock', x: 1300, y: MH - 130, r: 60 }, { k: 'rock', x: 1080, y: 540, r: 46 }, { k: 'rock', x: 1080, y: MH - 540, r: 46 }, { k: 'rubble', x: 1100, y: CY, r: 50 },
      { k: 'trench', pts: zig(900, 180, MH - 180, 24, 140, -60), w: 30, straight: true }, { k: 'trench', pts: [900, N + 60, 1240, N + 60], w: 22 }, { k: 'trench', pts: [900, S - 60, 1240, S - 60], w: 22 },
      bld(1330, 520, 200, 150, [['e', 0.5], ['w', 0.5], ['s', 0.5]], { ruined: true, col: wc, name: 'Shattered Chapel' }), bld(1330, MH - 670, 200, 150, [['e', 0.5], ['w', 0.5], ['n', 0.5]], { col: wc, name: 'Ossuary' }), bld(660, 240, 150, 120, [['e', 0.5], ['s', 0.5]], { col: wc }), bld(660, MH - 360, 150, 120, [['e', 0.5], ['n', 0.5]], { col: wc }),
      { k: 'lava', pts: [560, 80, 640, 200], w: 30 }, { k: 'lava', pts: [1500, 60, 1600, 160], w: 26 }, { k: 'wall', pts: [1600, N - 40, 1600, N + 10], w: 16, col: wc }, { k: 'wall', pts: [1600, S + 40, 1600, S - 10], w: 16, col: wc }, { k: 'sandbag', pts: [1610, CY - 80, 1630, CY - 30], w: 18 }, { k: 'sandbag', pts: [1610, CY + 80, 1630, CY + 30], w: 18 }, { k: 'crater', x: 1200, y: CY - 130, r: 40 }, { k: 'crater', x: 1220, y: CY + 150, r: 44 }];
    feats.push(...sym(organic(half, r, ROT)));
    const props = [...symP([{ k: 'crystal', x: 1600, y: 250 }, { k: 'crystal', x: 1620, y: 1290 }, { k: 'obelisk', x: 1250, y: CY }, { k: 'skullpile', x: 1500, y: 470 }, { k: 'brazier', x: 1650, y: 690 }, { k: 'brazier', x: 1650, y: 850 }, { k: 'statue', x: 1560, y: CY - 100 }, { k: 'pillar', x: 1300, y: 300 }, { k: 'pillar', x: 1300, y: MH - 300 }, { k: 'tomb', x: 1450, y: 760 }, { k: 'arch', x: 1640, y: N + 60 }, { k: 'arch', x: 1640, y: S - 60 }, { k: 'banner', x: 860, y: CY - 50 }, { k: 'hedgehog', x: 1000, y: CY - 30 }, { k: 'hedgehog', x: 1000, y: CY + 30 }]), ...scatter(r, 'crystal', 14, 1500, 60, 2100, 1480), ...scatter(r, 'bones', 16, 600, 60, 3000, 1480), ...scatter(r, 'deadtree', 10, 400, 60, 3200, 1480), ...scatter(r, 'skullpile', 6, 600, 60, 3000, 1480)];
    L.push({ ...base, id: 'breach', name: 'The Veil Breach', biome: 'breach', theme: 'breach', seed: 77, desc: 'The wound in reality itself. A chasm of raw void splits the field, crossed by three spans of fused bone. Ruined chapels cling to the heights on either side, and things crawl out of the rift.',
      features: feats, props: props.filter(p => Math.abs(p.x - CX) > 90 || [N + 60, S - 60, CY].some(y => Math.abs(p.y - y) < 20) === false && false || Math.abs(p.x - CX) > 90), lanes: stdLanes(N + 60, S - 60, ['Screaming Span', 'Heartspan', 'Pyre Span']),
      objectives: stdObjs(['Shattered Spire', 'Screaming Gate', 'Shattered Chapel', 'Heart of the Breach', 'Chapel of Ash', 'Bone Altar', 'Pyre of Kings'], { wx: 1060, ny: N + 60, sy: S - 60, cwx: 1250 }),
      decals: [...dec(r, 'rune', 24, 600, 60, 3000, 1480, 30, 70), ...dec(r, 'crack', 40, 1300, 60, 2300, 1480, 40, 120), ...dec(r, 'scorch', 20, 500, 60, 3100, 1480)],
      light: { tod: 'night', sun: [20, 30], sunCol: '#c080ff', ambCol: '#3a2848', fogCol: '#2a1838', fogNear: 30, fogFar: 170, sky: 'rift' },
      events: [{ fn: 'rift', start: 90, every: 90 }, { fn: 'artillery', start: 140, every: 120 }, { fn: 'lightning', start: 60, every: 45 }], ambient: [{ k: 'embers', every: 1 }, { k: 'riftpulse', every: 10 }], weather: 'embers' });
  }
  // ===== 8. Port Saltmarsh (new) =====
  { const r = U.mulberry(88); const feats = []; const ROT = 0.22;
    // sea along the south edge with three piers; dry dock in the centre crossed by a gantry
    feats.push({ k: 'bridge', pts: [CX, 610, CX, 930], w: 70 }, { k: 'bridge', pts: [1560, CY, 2040, CY], w: 56 });
    feats.push({ k: 'river', pts: [1660, CY, 1940, CY], w: 300 });
    feats.push({ k: 'river', pts: [-20, MH - 40, MW + 20, MH - 40], w: 150 });
    const half = [{ k: 'road', pts: [0, CY, 1500, CY], w: 60 }, { k: 'road', pts: [560, S + 60, 1800, S + 60], w: 70 }, { k: 'road', pts: [560, N, 1800, N], w: 44 }, { k: 'road', pts: [1500, N, 1500, S + 60], w: 44 },
      { k: 'bridge', pts: [900, S + 90, 900, MH - 10], w: 60 }, { k: 'bridge', pts: [1420, S + 90, 1420, MH - 10], w: 60 },
      // container stacks (solid) forming a maze on the quay
      { k: 'wall', rect: [960, S - 70, 140, 50], rot: 0.35 }, { k: 'wall', rect: [1180, S - 40, 50, 120], rot: -0.3 }, { k: 'wall', rect: [1290, S - 90, 150, 50], rot: -0.2 }, { k: 'wall', rect: [1560, S - 30, 60, 130], rot: 0.5 }, { k: 'wall', rect: [760, S - 20, 60, 110], rot: 0.25 },
      // warehouses
      bld(700, 560, 260, 150, [['e', 0.5], ['s', 0.5], ['n', 0.3]], { tall: true, name: 'Warehouse 3' }), bld(700, 826, 260, 150, [['e', 0.5], ['n', 0.5], ['s', 0.7]], { name: 'Warehouse 4' }), bld(1080, 620, 200, 130, [['w', 0.5], ['e', 0.5], ['s', 0.5]], { name: 'Harbour Office' }), bld(1080, 800, 200, 130, [['w', 0.5], ['e', 0.5], ['n', 0.5]], { ruined: true }),
      // rail yard north: sidings, wrecked rolling stock, signal box
      bld(1040, 120, 150, 110, [['s', 0.5], ['e', 0.5]], { name: 'Signal Box' }), bld(1340, 380, 180, 120, [['w', 0.5], ['n', 0.5], ['e', 0.5]], { name: 'Engine Shed', tall: true }),
      { k: 'wall', rect: [760, 190, 200, 40], rot: 0.18 }, { k: 'wall', rect: [1260, 180, 180, 40], rot: -0.25 }, { k: 'wall', rect: [860, 380, 160, 40], rot: 0.4 }, { k: 'plateau', rect: [640, 60, 1000, 90], h: 1 },
      { k: 'sandbag', pts: [1400, CY - 80, 1420, CY + 80], w: 20 }, { k: 'sandbag', pts: [1620, N - 60, 1640, N + 60], w: 20 }, { k: 'rubble', x: 1340, y: 720, r: 40 }, { k: 'crater', x: 1200, y: N + 30, r: 40 }, { k: 'mud', x: 620, y: S - 60, r: 80 }];
    feats.push(...sym(organic(half, r, ROT)));
    const props = [...symP([{ k: 'crate', x: 1000, y: S + 20 }, { k: 'crate', x: 1030, y: S + 44 }, { k: 'crate', x: 1320, y: S + 10 }, { k: 'crate', x: 1480, y: S - 60 }, { k: 'barrel', x: 880, y: S + 40 }, { k: 'xbarrel', x: 1250, y: S + 110 }, { k: 'xbarrel', x: 1640, y: S + 20 }, { k: 'toxbarrel', x: 1010, y: 760 }, { k: 'lamp', x: 900, y: S + 120 }, { k: 'lamp', x: 1420, y: S + 120 }, { k: 'lamp', x: 1500, y: CY - 50 }, { k: 'wreck', x: 1120, y: N + 4, seed: 3 }, { k: 'wreck', x: 1480, y: N - 60, seed: 5 }, { k: 'pipe', x: 1540, y: 640 }, { k: 'pipe', x: 1540, y: 900 }, { k: 'cart', x: 980, y: CY + 4 }, { k: 'hedgehog', x: 1330, y: CY - 40 }, { k: 'hedgehog', x: 1330, y: CY + 40 }, { k: 'banner', x: 640, y: CY - 60 }, { k: 'crate', x: 1100, y: 280 }, { k: 'barrel', x: 1400, y: 540 }]), ...scatter(r, 'crate', 18, 600, 100, 3000, 1300), ...scatter(r, 'barrel', 10, 600, 100, 3000, 1300), ...scatter(r, 'bones', 4, 600, 100, 3000, 1300)];
    L.push({ ...base, id: 'harbor', name: 'Port Saltmarsh', biome: 'city', theme: 'harbor', seed: 88, desc: 'A drowned freight port. The south lane runs along an open quay between container stacks and the sea; the north lane crosses a rail yard under an embankment; the centre funnels over a single gantry across the flooded dry dock.',
      features: feats, props: props.filter(p => !(Math.abs(p.x - CX) < 160 && Math.abs(p.y - CY) < 170)), lanes: stdLanes(N, S + 60, ['Rail Yard', 'Dry Dock', 'The Quay']),
      objectives: stdObjs(['Signal Box', 'Coal Stage', 'Harbour Office', 'Dock Gantry', 'Pilot House', 'Pier Three', 'Pier Nine'], { wx: 1130, sy: S + 60, cwx: 1330 }).concat([{ x: CX, y: N, name: 'Turntable', lane: 0, income: 1.5 }, { x: CX, y: S + 60, name: 'Fish Market', lane: 2, income: 1.5 }]),
      decals: [...dec(r, 'puddle', 40, 500, 60, 3100, 1400, 30, 90), ...dec(r, 'oil', 24, 500, 60, 3100, 1400, 30, 70), ...dec(r, 'tracks', 16, 600, 200, 3000, 420, 80, 140), ...dec(r, 'scorch', 16, 500, 60, 3100, 1400)],
      light: { tod: 'day', sun: [120, 34], sunCol: '#d8dde0', ambCol: '#5a6670', fogCol: '#8a98a0', fogNear: 45, fogFar: 200, sky: 'overcast' },
      events: [{ fn: 'supply', start: 50, every: 70 }, { fn: 'artillery', start: 120, every: 110 }, { fn: 'flood', start: 200, every: 170 }], ambient: [{ k: 'birds', every: 14 }, { k: 'flyby', every: 45 }, { k: 'foghorn', every: 60 }], weather: 'rain' });
  }
  // ===== 9. Redwall Canyon (new) =====
  { const r = U.mulberry(99); const feats = []; const ROT = 0.6;
    // two mesas split the map into three canyons; gullies cut through them; a ravine with one natural arch crosses the centre
    feats.push({ k: 'bridge', pts: [1700, CY, 1900, CY], w: 80, stone: true });
    feats.push({ k: 'void', pts: [CX, 560, CX - 20, 700, CX + 20, 840, CX, 980], w: 110 });
    const mesa = (x0, x1, y, hw) => { const tilt = ((x0 * 7 + y) % 5 - 2) * 0.06; return [{ k: 'rock', rect: [x0, y - hw, x1 - x0, hw * 2], rot: tilt }, { k: 'rock', x: x0 + 20, y: y + hw * 0.4, r: hw * 0.9 }, { k: 'rock', x: x1 - 20, y: y - hw * 0.4, r: hw * 0.9 }, { k: 'plateau', rect: [x0 - 50, y - hw - 50, x1 - x0 + 100, hw * 2 + 100], h: 2, rot: tilt }]; };
    const half = [{ k: 'road', pts: [0, CY, 1700, CY], w: 40 },
      ...mesa(640, 1000, 530, 60), ...mesa(1100, 1500, 530, 60), ...mesa(640, 1000, MH - 530, 60), ...mesa(1100, 1500, MH - 530, 60), ...mesa(1590, 1700, 530, 44), ...mesa(1590, 1700, MH - 530, 44),
      { k: 'rock', x: 900, y: 90, r: 70 }, { k: 'rock', x: 1400, y: 60, r: 80 }, { k: 'rock', x: 900, y: MH - 90, r: 70 }, { k: 'rock', x: 1400, y: MH - 60, r: 80 }, { k: 'rock', x: 1260, y: CY - 90, r: 40 }, { k: 'rock', x: 1260, y: CY + 90, r: 40 }, { k: 'rock', x: 820, y: CY, r: 44 },
      { k: 'hill', x: 1300, y: 250, r: 190, h: 1 }, { k: 'hill', x: 1300, y: MH - 250, r: 190, h: 1 }, { k: 'hill', x: 1500, y: CY, r: 170, h: 1 }, { k: 'plateau', rect: [1560, 160, 180, 200], h: 2 }, { k: 'plateau', rect: [1560, MH - 360, 180, 200], h: 2 },
      bld(1150, 200, 160, 120, [['s', 0.5], ['e', 0.5]], { col: '#a8825e', name: 'Miners\' Lodge' }), bld(1150, MH - 320, 160, 120, [['n', 0.5], ['e', 0.5]], { col: '#a8825e', name: 'Assay Office', ruined: true }), bld(980, 700, 140, 136, [['e', 0.5], ['w', 0.5]], { col: '#a8825e', name: 'Toll House' }),
      { k: 'sandbag', pts: [1400, CY - 60, 1420, CY + 60], w: 18 }, { k: 'sandbag', pts: [1040, N - 50, 1050, N + 50], w: 18 }, { k: 'sandbag', pts: [1040, S - 50, 1050, S + 50], w: 18 }, { k: 'brush', x: 760, y: 280, r: 60 }, { k: 'brush', x: 760, y: MH - 280, r: 60 }, { k: 'rubble', x: 1050, y: 530, r: 44 }, { k: 'rubble', x: 1050, y: MH - 530, r: 44 }, { k: 'rubble', x: 1545, y: 530, r: 40 }, { k: 'rubble', x: 1545, y: MH - 530, r: 40 },
      { k: 'crater', x: 1560, y: CY - 60, r: 34 }, { k: 'shallow', x: 700, y: S + 120, r: 60 }];
    feats.push(...sym(organic(half, r, ROT)));
    feats.push({ k: 'rock', x: CX, y: 80, r: 90 }, { k: 'rock', x: CX, y: MH - 80, r: 90 }, { k: 'hill', x: CX, y: N, r: 150, h: 1 }, { k: 'hill', x: CX, y: S, r: 150, h: 1 });
    const props = [...symP([{ k: 'rock', x: 1000, y: 330, seed: 2 }, { k: 'rock', x: 1420, y: 360, seed: 4 }, { k: 'rock', x: 1000, y: MH - 330, seed: 6 }, { k: 'rock', x: 1440, y: MH - 380, seed: 8 }, { k: 'cart', x: 1100, y: CY + 60 }, { k: 'crate', x: 1320, y: 330 }, { k: 'crate', x: 1320, y: MH - 330 }, { k: 'xbarrel', x: 1130, y: 680 }, { k: 'barrel', x: 1130, y: 856 }, { k: 'deadtree', x: 880, y: 300 }, { k: 'deadtree', x: 1480, y: MH - 250 }, { k: 'skullpile', x: 1640, y: CY - 70 }, { k: 'banner', x: 640, y: CY - 60 }, { k: 'lamp', x: 1140, y: N + 50 }, { k: 'hedgehog', x: 1620, y: CY - 26 }, { k: 'hedgehog', x: 1620, y: CY + 26 }, { k: 'arch', x: 1050, y: 530 }, { k: 'arch', x: 1050, y: MH - 530 }, { k: 'wreck', x: 1480, y: N + 10, seed: 2 }]), ...scatter(r, 'rock', 22, 300, 80, 3300, 1450), ...scatter(r, 'deadtree', 12, 300, 80, 3300, 1450), ...scatter(r, 'bones', 10, 300, 80, 3300, 1450), ...scatter(r, 'palm', 4, 620, 1300, 800, 1420)];
    L.push({ ...base, id: 'canyon', name: 'Redwall Canyon', biome: 'desert', theme: 'canyon', seed: 99, desc: 'Three canyons run between sheer mesas. Narrow gullies cut through the rock from lane to lane, perfect for a flanking squad, and ledges above the lanes give riflemen a long view. One natural arch crosses the central ravine.',
      features: feats, props, lanes: stdLanes(N, S, ['High Canyon', 'The Arch', 'Low Canyon']),
      objectives: stdObjs(['Miners\' Lodge', 'Vulture Roost', 'Toll House', 'The Arch', 'Hangman\'s Rock', 'Assay Office', 'Dry Wells'], { wx: 1230, cwx: 1050 }).concat([{ x: CX, y: N, name: 'North Saddle', lane: 0, income: 1.5 }, { x: CX, y: S, name: 'South Saddle', lane: 2, income: 1.5 }]),
      decals: [...dec(r, 'sandrift', 40, 300, 60, 3300, 1480, 40, 120), ...dec(r, 'crack', 30, 300, 60, 3300, 1480, 40, 100), ...dec(r, 'tracks', 10, 300, 700, 3300, 840, 60, 120)],
      light: { tod: 'day', sun: [200, 62], sunCol: '#fff0d0', ambCol: '#9a7a60', fogCol: '#e0b890', fogNear: 60, fogFar: 230, sky: 'clear' },
      events: [{ fn: 'sandstorm', start: 110, every: 120 }, { fn: 'supply', start: 70, every: 90 }, { fn: 'artillery', start: 180, every: 140 }], ambient: [{ k: 'birds', every: 20 }, { k: 'wind', every: 9 }, { k: 'rockfall', every: 40 }], weather: 'dust' });
  }
  // ===== 10. Hallowmount Citadel (new) =====
  { const r = U.mulberry(101); const feats = []; const ROT = 0.4; const wc = '#70747c';
    // each side holds a curtain wall with three gates; the ruined keep stands on a hill in the middle
    feats.push({ k: 'hill', x: CX, y: CY, r: 380, h: 2 }, { k: 'plateau', rect: [1650, 618, 300, 300], h: 3, rot: 0.785 }, { k: 'floor', rect: [1660, 628, 280, 280], rot: 0.785 });
    feats.push(...quad([{ k: 'wall', pts: [1640, 708, 1740, 608], w: 22, col: wc }]), { k: 'rubble', x: 1690, y: 660, r: 30 }, { k: 'rubble', x: 1910, y: 880, r: 34 });
    const half = [{ k: 'road', pts: [0, CY, 1640, CY], w: 46 }, { k: 'road', pts: [600, N, 1800, N], w: 34 }, { k: 'road', pts: [600, S, 1800, S], w: 34 },
      // curtain wall at x=980 with gates at the three lanes (gaps of 100px), towers as buildings
      { k: 'wall', pts: [1060, 30, 1010, 150, 980, N - 56], w: 26, col: wc }, { k: 'wall', pts: [980, N + 56, 1000, 480, 1050, 620, 1030, CY - 60], w: 26, col: wc }, { k: 'wall', pts: [1030, CY + 60, 1050, MH - 620, 1000, MH - 480, 980, S - 56], w: 26, col: wc }, { k: 'wall', pts: [980, S + 56, 1010, MH - 150, 1060, MH - 30], w: 26, col: wc },
      { k: 'plateau', poly: [860, 40, 1040, 40, 960, N, 1020, CY, 960, S, 1040, MH - 40, 860, MH - 40, 830, CY], h: 1 },
      bld(820, N + 70, 130, 120, [['e', 0.5, 40], ['w', 0.5], ['n', 0.5]], { col: wc, tall: true, name: 'North Tower' }), bld(820, S - 190, 130, 120, [['e', 0.5, 40], ['w', 0.5], ['s', 0.5]], { col: wc, tall: true, name: 'South Tower' }), bld(800, CY - 200, 140, 110, [['w', 0.5], ['s', 0.5], ['e', 0.5, 40]], { col: wc, tall: true, name: 'Gate Tower' }), bld(800, CY + 90, 140, 110, [['w', 0.5], ['n', 0.5], ['e', 0.5, 40]], { col: wc, name: 'Barbican' }),
      { k: 'trench', pts: zig(1130, 120, MH - 120, 22, 120, 50), w: 28, straight: true }, { k: 'wire', pts: [1230, 140, 1250, 620], w: 20 }, { k: 'wire', pts: [1230, MH - 140, 1250, MH - 620], w: 20 },
      bld(1330, 190, 170, 130, [['w', 0.5], ['s', 0.5], ['e', 0.5]], { col: wc, ruined: true, name: 'Chapel of Saint Orrin' }), bld(1330, MH - 320, 170, 130, [['w', 0.5], ['n', 0.5], ['e', 0.5]], { col: wc, name: 'Granary' }),
      { k: 'rock', x: 1560, y: 150, r: 60 }, { k: 'rock', x: 1560, y: MH - 150, r: 60 }, { k: 'rock', x: 1420, y: 560, r: 40 }, { k: 'rock', x: 1420, y: MH - 560, r: 40 }, { k: 'sandbag', pts: [1440, CY - 70, 1460, CY + 70], w: 18 }, { k: 'crater', x: 1300, y: CY - 70, r: 36 }, { k: 'crater', x: 1340, y: CY + 90, r: 40 }, { k: 'crater', x: 1200, y: N + 80, r: 30 }, { k: 'brush', x: 640, y: 240, r: 70 }, { k: 'brush', x: 640, y: MH - 240, r: 70 }];
    feats.push(...sym(organic(half, r, ROT)));
    const props = [...symP([{ k: 'banner', x: 1010, y: N - 60 }, { k: 'banner', x: 1010, y: CY - 66 }, { k: 'banner', x: 1010, y: S + 60 }, { k: 'brazier', x: 940, y: CY - 40 }, { k: 'brazier', x: 940, y: CY + 40 }, { k: 'statue', x: 1560, y: CY - 90 }, { k: 'statue', x: 1560, y: CY + 90 }, { k: 'pine', x: 620, y: 520 }, { k: 'pine', x: 660, y: 1000 }, { k: 'cart', x: 1080, y: CY + 60 }, { k: 'crate', x: 900, y: 560 }, { k: 'crate', x: 900, y: 980 }, { k: 'barrel', x: 870, y: 600 }, { k: 'xbarrel', x: 1090, y: N + 60 }, { k: 'xbarrel', x: 1090, y: S - 60 }, { k: 'hedgehog', x: 1260, y: CY - 30 }, { k: 'hedgehog', x: 1260, y: CY + 30 }, { k: 'tomb', x: 1420, y: 360 }, { k: 'tomb', x: 1460, y: 380 }, { k: 'ruin', x: 1560, y: 420 }, { k: 'lamp', x: 1040, y: CY + 80 }, { k: 'wreck', x: 1280, y: S + 30, seed: 3 }]), ...scatter(r, 'pine', 24, 300, 60, 3300, 1480).filter(p => Math.abs(p.x - CX) > 500 && Math.abs(Math.abs(p.x - CX) - 820) > 120), ...scatter(r, 'rock', 10, 300, 60, 3300, 1480), ...scatter(r, 'bones', 8, 1100, 60, 2500, 1480), { k: 'statue', x: CX, y: CY - 60 }, { k: 'pillar', x: CX - 90, y: CY + 80 }, { k: 'pillar', x: CX + 90, y: CY + 80 }, { k: 'brazier', x: CX, y: CY + 100 }];
    L.push({ ...base, id: 'citadel', name: 'Hallowmount Citadel', biome: 'snow', theme: 'citadel', seed: 101, desc: 'Two curtain walls face each other across a killing ground, each pierced by three gates and overlooked by garrisoned towers. Between them, on the hill, stands the ruined keep. Take a gate and the wall behind it is yours.',
      features: feats, props, lanes: stdLanes(N, S, ['Chapel Gate', 'King\'s Gate', 'Granary Gate']),
      objectives: stdObjs(['Chapel Gate', 'Widow\'s Gate', 'King\'s Gate', 'The Keep', 'Traitor\'s Gate', 'Granary Gate', 'Postern Gate'], { wx: 1060, cwx: 1060 }).concat([{ x: 1415, y: 255, name: 'Chapel of Saint Orrin', lane: 0, income: 1.2 }, { x: mx(1415), y: MH - 255, name: 'East Granary', lane: 2, income: 1.2 }]),
      decals: [...dec(r, 'scorch', 30, 1000, 60, 2600, 1480), ...dec(r, 'crack', 24, 1500, 500, 2100, 1040, 30, 80), ...dec(r, 'tracks', 10, 300, 700, 3300, 840, 60, 120), ...dec(r, 'blood', 10, 1100, 100, 2500, 1440, 20, 40)],
      light: { tod: 'dusk', sun: [250, 12], sunCol: '#ffb890', ambCol: '#566078', fogCol: '#8a90a8', fogNear: 45, fogFar: 200, sky: 'cold' },
      events: [{ fn: 'blizzard', start: 120, every: 130 }, { fn: 'artillery', start: 90, every: 80 }, { fn: 'supply', start: 150, every: 120 }], ambient: [{ k: 'wind', every: 8 }, { k: 'distantArty', every: 16 }, { k: 'bells', every: 70 }], weather: 'snow' });
  }
  for (const m of L) { m.objectives.forEach(o => { if (o.income === undefined) o.income = 1; }); }
  return L;
})();
