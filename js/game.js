// ---------- Game (v2 sim): lanes, economy, combat resolution, events, missions ----------
'use strict';
const DIFF = { easy: { hp: 0.8, dmg: 0.8, inc: 0.8 }, normal: { hp: 1, dmg: 1, inc: 1 }, hard: { hp: 1.1, dmg: 1.1, inc: 1.2 }, brutal: { hp: 1.25, dmg: 1.2, inc: 1.45 } };
const SIDE_COL = ['#4aa8ff', '#ff4a3a', '#c8c8c8'];
const PROP_COVER = { wreck: 2, rock: 2, statue: 2, pillar: 2, tomb: 2, obelisk: 2, ruin: 2, arch: 2, sandbag: 2, crate: 1, barrel: 1, xbarrel: 1, toxbarrel: 1, cart: 1, hedgehog: 1, skullpile: 1, pine: 1, oak: 1, palm: 1, deadtree: 1, icespike: 1, crystal: 1, pipe: 1, vent: 1 };
const PROP_SOLID = { wreck: 26, rock: 20, statue: 14, pillar: 11, tomb: 14, obelisk: 12, ruin: 20, crate: 11, cart: 15, pine: 8, oak: 10, palm: 7, deadtree: 7, icespike: 10, crystal: 10, pipe: 12, vent: 11, barrel: 7, xbarrel: 7, toxbarrel: 7, hedgehog: 10, lamp: 4, brazier: 7, banner: 4, sandbag: 12, skullpile: 9 };
const _snd = (n, x, y, v) => { if (typeof Audio !== 'undefined' && Audio.play) Audio.play(n, x, y, v); };
const _fpsExit = (r) => { if (typeof FPS !== 'undefined' && FPS.active && FPS.exit) FPS.exit(r); };

class Game {
  constructor(opt, canvas, ui) {
    this.opt = opt; this.canvas = canvas || null; this.legacy2d = !!(opt.legacy2d && canvas && canvas.getContext); this.ctx = this.legacy2d ? canvas.getContext('2d') : null;
    this.ui = ui || { toast() { }, react() { }, endScreen() { }, dirty: false }; this.settings = opt.settings || {};
    this.map = MAPS.find(m => m.id === opt.map) || MAPS[0]; this.mission = opt.mission || null;
    for (const f of this.map.features) if (f.k === 'building') { if (f.ruinedInit === undefined) f.ruinedInit = !!f.ruined; f.ruined = f.ruinedInit; }
    this.world = new World(this.map); if (this.legacy2d) this.world.paint();
    this.time = 0; this.over = false; this.winner = -1; this.speed = 1; this.paused = false; this.pathBudget = 12;
    this.units = []; this.squads = []; this.projs = []; this.structs = []; this.hazards = []; this.warnings = []; this.pickups = []; this.smokes = [];
    this.rfx = []; this.camRequests = []; this.escalation = 0; this.front = 0.5;
    this.fx = new Effects(); this.phys = new PhysWorld(this); this.weatherFx = { blizzard: 0, sandstorm: 0, flood: 0 };
    this.world.onDecal = d => this.emit({ type: 'decal', k: d.k, x: d.x, y: d.y, r: d.r, a: d.a, col: d.col });
    this.squadCap = opt.squadCap || 22; this.hot = []; this.shake = 0; this.flashT = 0; this.reactT = [{}, {}];
    const M = this.mission || {};
    const tickets = M.tickets || opt.tickets || 1000;
    this.sides = opt.sides.map((s, i) => ({ faction: s.faction, ai: !!s.ai, diff: s.diff || 'normal', req: (i === 0 && M.startReq) || (i === 1 && M.enemyReq) || opt.startReq || 650, cp: 20, done: { ...(s.done || {}) }, researching: null, pcd: [0, 0], tickets, maxTickets: tickets, kills: 0, losses: 0, spent: 0, peak: 0, pop: 0, popCap: 40, income: 0, upkeep: 0, lastFail: '', incMul: s.incMul || 1 }));
    this.sides[2] = { faction: M.neutral || 'spirit', ai: true, diff: 'normal', req: 0, cp: 0, done: {}, pcd: [0, 0], tickets: 1e9, neutral: true, pop: 0, popCap: 999 };
    // buildings
    this.buildings = this.map.features.filter(f => f.k === 'building').map((f, i) => { f.bid = i; f.maxHp = Math.round(500 + f.w * f.h / 40); f.hp = f.ruined ? f.maxHp * 0.5 : f.maxHp; f.garrison = []; f.collapsed = false; f.rot = f.rot || 0; return f; });
    // lanes
    const lanesDef = this.map.lanes || [{ id: 'mid', name: 'Centre', pts: [[this.map.hq[0].x + 130, this.map.hq[0].y], [this.map.hq[1].x - 130, this.map.hq[1].y]] }];
    this.lanes = lanesDef.map((l, i) => { const seg = []; let len = 0; for (let k = 0; k < l.pts.length - 1; k++) { const d = U.dist(l.pts[k][0], l.pts[k][1], l.pts[k + 1][0], l.pts[k + 1][1]); seg.push(d); len += d; } return { id: l.id, index: i, name: l.name, pts: l.pts, seg, len, front: 0.5, power: [0, 0], objs: [], spawn: [l.pts[0], l.pts[l.pts.length - 1]], threatHQ: [false, false] }; });
    // HQs & turrets (one turret guarding each lane mouth)
    const F0 = i => FACTIONS[this.sides[i].faction];
    this.hq = [0, 1].map(i => this.addStruct({ kind: 'hq', side: i, x: this.map.hq[i].x, y: this.map.hq[i].y, r: 62, hp: (M.hqHp && M.hqHp[i]) || 7000, gun: { range: 420, dmg: 36, rof: 1.0, dtype: 'ap', proj: this.lineProj(i), snd: this.lineSnd(i), acc: 0.8 }, name: F0(i).hq }));
    for (const i of [0, 1]) this.lanes.forEach((L, li) => { const t = i ? 1 - 0.13 : 0.13; let [tx, ty] = this.lanePoint(L, t); ty += (li - 1) * 40; [tx, ty] = this.world.nearestWalkable(tx, ty, 0, 6); this.addStruct({ kind: 'turret', side: i, x: tx, y: ty, r: 24, hp: 2000, lane: li, gun: { range: 350, dmg: 17, rof: 0.45, dtype: 'small', proj: this.lineProj(i), snd: this.lineSnd(i), acc: 0.7 }, name: 'Defence Turret' }); });
    if (M.targets) for (const t of M.targets) this.addStruct({ kind: 'target', side: t.side, x: t.x, y: t.y, r: t.r || 40, hp: t.hp || 3000, name: t.name, gun: t.gun, scale: 0.7, missionTarget: true, tag: t.tag });
    this.objectives = this.map.objectives.map((o, i) => ({ ...o, id: i, owner: -1, prog: 0, r: 95, flash: 0, heldT: 0, income: o.income || 1, lane: o.lane === undefined ? this.nearestLane(o.x, o.y) : o.lane, mission: M.holdObj === i }));
    this.objs = this.objectives;
    for (const o of this.objectives) { const L = this.lanes[o.lane] || this.lanes[0]; o.lt = this.laneT(L, o.x, o.y); L.objs.push(o.id); }
    for (const L of this.lanes) L.objs.sort((a, b) => this.objectives[a].lt - this.objectives[b].lt);
    // props
    const destrK = ['crate', 'barrel', 'xbarrel', 'toxbarrel', 'cart', 'lamp', 'banner', 'tomb', 'crystal', 'deadtree', 'hedgehog', 'brazier', 'skullpile', 'vent', 'pillar', 'statue', 'pine', 'palm', 'sandbag', 'icespike', 'mushroom', 'fern'];
    this.propGrid = new Map();
    this.props = this.map.props.map((p, i) => { const ex = { xbarrel: 'fire', toxbarrel: 'tox' }[p.k]; const destr = destrK.includes(p.k); const tough = ['statue', 'pillar', 'pine', 'palm', 'sandbag', 'tomb'].includes(p.k);
      const q = { ...p, id: i, spr: { w: 30, h: 30 }, hp: destr ? (tough ? 220 : 60) : 1e9, destructible: destr, explosive: ex, cover: PROP_COVER[p.k] || 0, rad: PROP_SOLID[p.k] || 0, debrisCol: p.k === 'crystal' ? '#a0e0ff' : ['pine', 'palm', 'deadtree', 'oak'].includes(p.k) ? '#4a3a22' : '#6a5a48', shake: 0 };
      const cx = Math.floor(p.x / CELL), cy = Math.floor(p.y / CELL); if (this.world.inb(cx, cy)) { const ci = cy * this.world.W + cx; q.ci = ci; if (q.cover && !TP[this.world.t[ci]][2]) this.world.pcov[ci] = Math.max(this.world.pcov[ci], q.cover); if (q.rad) this.propGrid.set(ci, q); }
      return q; });
    this.events = (this.map.events || []).filter(e => !(M.noEvents && M.noEvents.includes(e.fn))).map(e => ({ ...e, next: e.start })); this.mapEvents = this.events;
    this.cmd = [0, 1].map(i => new Commander(this, i, this.sides[i].ai, this.sides[i].diff)); this.cmd[2] = null;
    this.cam = { x: this.map.hq[0].x + 500, y: this.world.ph / 2, zoom: 1.3, tx: null, ty: null }; this.director = !!opt.aivai; this.dirT = 0;
    this.grid = new Map(); this.GS = 96; this.threatT = 0; this.auraT = 0; this.objT = 0; this.secT = 0;
    this.weather = this.makeWeather(M.weather || this.map.weather);
    this.selected = null; this.selUnit = null; this.script = null; this.missionText = '';
    if (this.legacy2d && typeof Sprites !== 'undefined') { for (const k of [0, 1]) Sprites.preload(FACTIONS[this.sides[k].faction].units); }
    // starting forces: one T1 squad per lane
    if (!M.noStartForces) for (const i of [0, 1]) { const t1 = F0(i).units.filter(u => u.tier === 1); this.lanes.forEach((L, li) => { if (M.startSquads !== undefined && li >= M.startSquads[i]) return; this.spawnSquad(i, t1[li % t1.length], true, undefined, undefined, { lane: li, stance: 'assault' }); }); }
    if (typeof MissionScript !== 'undefined' && M.script) this.script = new MissionScript(this, M);
    if (M.setup) M.setup(this);
    this.music = F0(opt.aivai ? 1 : 0).music;
    this.updateLanes(); this.recount();
  }
  emit(e) { if (this.rfx.length >= 400) this.rfx.splice(0, 100); this.rfx.push(e); return e; }
  lineProj(i) { return FACTIONS[this.sides[i].faction].units.find(u => !u.static && u.range > 100 && !PROJ[u.proj].inst)?.proj || 'tracer'; }
  lineSnd(i) { return FACTIONS[this.sides[i].faction].units.find(u => u.range > 100)?.snd || 'las'; }
  addStruct(s) { s.isStruct = true; s.alive = true; s.maxHp = s.hp; s.cd = 0; s.z = 0; s.fx = {}; s.def = { armor: 'heavy', name: s.name, size: s.r }; s.hitT = 0; s.aim = s.side === 1 ? Math.PI : 0; s.mh = s.kind === 'hq' ? 70 : 34; s.id = _uid++; this.structs.push(s); return s; }
  diffMul(side, kind) { const S = this.sides[side]; if (!S || S.neutral) return 1; if (!S.ai) return 1; return (DIFF[S.diff] || DIFF.normal)[kind] || 1; }
  unlocked(side, d) { const S = this.sides[side]; if (this.mission && side === 0 && this.mission.locked && this.mission.locked.includes(d.id)) return false; return d.tier === 1 || (d.tier === 2 && S.done.t2) || (d.tier === 3 && S.done.t3); }
  // ---------- lanes ----------
  lanePoint(L, t) { let d = U.clamp(t, 0, 1) * L.len; for (let k = 0; k < L.seg.length; k++) { if (d <= L.seg[k] || k === L.seg.length - 1) { const f = L.seg[k] ? Math.min(1, d / L.seg[k]) : 0; return [U.lerp(L.pts[k][0], L.pts[k + 1][0], f), U.lerp(L.pts[k][1], L.pts[k + 1][1], f)]; } d -= L.seg[k]; } return L.pts[L.pts.length - 1].slice(); }
  laneT(L, x, y) { let best = 1e9, bt = 0, acc = 0; for (let k = 0; k < L.seg.length; k++) { const a = L.pts[k], b = L.pts[k + 1]; const dx = b[0] - a[0], dy = b[1] - a[1]; const l2 = dx * dx + dy * dy || 1; const f = U.clamp(((x - a[0]) * dx + (y - a[1]) * dy) / l2, 0, 1); const d = Math.hypot(x - (a[0] + dx * f), y - (a[1] + dy * f)); if (d < best) { best = d; bt = (acc + f * L.seg[k]) / L.len; } acc += L.seg[k]; } this._laneD = best; return bt; }
  nearestLane(x, y) { let bi = 0, bd = 1e9; this.lanes.forEach((L, i) => { this.laneT(L, x, y); if (this._laneD < bd) { bd = this._laneD; bi = i; } }); return bi; }
  updateLanes() {
    for (const L of this.lanes) { L.power[0] = L.power[1] = 0; L._f = [null, null]; L.threatHQ = [false, false]; }
    for (const sq of this.squads) { if (!sq.alive || sq.side > 1) continue; const [x, y] = sq.center(); let li = sq.lane; if (li < 0 || li >= this.lanes.length) li = this.nearestLane(x, y); const L = this.lanes[li]; L.power[sq.side] += sq.power(); const t = this.laneT(L, x, y); if (this._laneD > 420) continue; if (sq.side === 0) { if (L._f[0] === null || t > L._f[0]) L._f[0] = t; if (t > 0.86) L.threatHQ[1] = true; } else { if (L._f[1] === null || t < L._f[1]) L._f[1] = t; if (t < 0.14) L.threatHQ[0] = true; } }
    let sum = 0;
    for (const L of this.lanes) {
      let o0 = 0.06, o1 = 0.94; for (const id of L.objs) { const o = this.objectives[id]; if (o.owner === 0) o0 = Math.max(o0, o.lt); } for (const id of L.objs.slice().reverse()) { const o = this.objectives[id]; if (o.owner === 1) o1 = Math.min(o1, o.lt); }
      const f0 = L._f[0] === null ? o0 : Math.max(L._f[0], o0 * 0.6), f1 = L._f[1] === null ? o1 : Math.min(L._f[1], 1 - (1 - o1) * 0.6);
      const tgt = U.clamp((f0 + f1) / 2, 0.02, 0.98); L.front += (tgt - L.front) * 0.35; sum += L.front;
      for (const side of [0, 1]) L.spawn[side] = this.spawnPoint(side, L.index, true, true);
    }
    this.front = sum / this.lanes.length;
  }
  // ---------- spawning / economy ----------
  spawnPoint(side, lane, forward = false, peek = false) {
    const h = this.hq[side];
    if (lane === undefined || lane < 0 || !this.lanes[lane]) return this.world.nearestWalkable(h.x + (side ? -110 : 110), h.y + U.rand(-120, 120), 0, 6);
    const L = this.lanes[lane];
    if (forward) { let best = null; for (const id of L.objs) { const o = this.objectives[id]; if (!o.spawn || o.owner !== side || o.contested || o.heldT < 15) continue; if (!best || (side === 0 ? o.x > best.x : o.x < best.x)) best = o; }
      if (best && !this.queryEnemies(side, best.x, best.y, 240).length) return this.world.nearestWalkable(best.x + (side ? 50 : -50) + (peek ? 0 : U.rand(-20, 20)), best.y + (peek ? 0 : U.rand(-40, 40)), 0, 6); }
    const p = L.pts[side ? L.pts.length - 1 : 0]; return this.world.nearestWalkable(p[0] + (peek ? 0 : U.rand(-20, 20)), p[1] + (peek ? 0 : U.rand(-30, 30)), 0, 6);
  }
  spawnSquad(side, def, free, x, y, opt = {}) {
    if (x === undefined) [x, y] = this.spawnPoint(side, opt.lane, opt.forward !== false && !free);
    const sq = new Squad(this, side, def, x, y, opt); this.squads.push(sq); for (const u of sq.units) this.units.push(u);
    if (side < 2 && sq.lane < 0 && this.lanes.length) sq.lane = this.nearestLane(x, y);
    if (!free) { _snd('spawn', x, y, 0.5); this.fx.ring(x, y, 6, 50, SIDE_COL[side], 0.5); }
    this.emit({ type: 'spawn', squad: sq, x, y, side });
    if (def.hero && !free) this.react(side, 'spawnHero');
    if (!free && typeof VoiceLines !== 'undefined') VoiceLines.deploy(this, sq);
    return sq;
  }
  recount() { for (const i of [0, 1]) { let p = 0; for (const s of this.squads) if (s.side === i && s.alive && !s.scripted) p += s.def.pop || 1; this.sides[i].pop = p; let own = 0; for (const o of this.objectives) if (o.owner === i) own++; this.sides[i].popCap = (this.mission && this.mission.popCap && this.mission.popCap[i]) || (36 + own * 3 + (this.sides[i].done.log ? 8 : 0) + (i === 0 ? (this.opt.campaignPop || 0) : 0)); } }
  canBuy(side, def) {
    const S = this.sides[side]; if (this.over) return { ok: false, reason: 'over' };
    if (!this.unlocked(side, def)) return { ok: false, reason: 'locked' };
    if (S.req < def.cost) return { ok: false, reason: 'req' };
    if (S.pop + (def.pop || 1) > S.popCap) return { ok: false, reason: 'pop' };
    if (this.squads.filter(s => s.side === side && s.alive).length >= this.squadCap) return { ok: false, reason: 'cap' };
    if (def.hero && this.squads.some(s => s.side === side && s.alive && s.def === def)) return { ok: false, reason: 'hero' };
    return { ok: true, reason: '' };
  }
  buy(side, def, opt = {}) {
    const S = this.sides[side]; const c = this.canBuy(side, def);
    if (!c.ok) { S.lastFail = c.reason; if (!S.ai) { if (c.reason === 'pop') this.ui.toast('Population limit reached. Capture more points.'); else if (c.reason === 'cap') this.ui.toast('Squad limit reached.'); else if (c.reason === 'hero') this.ui.toast('That hero is already on the field.'); } return false; }
    S.req -= def.cost; S.spent += def.cost; S.pop += def.pop || 1; S.lastFail = '';
    let lane = opt.lane; if (lane === undefined || lane === null || lane === 'auto' || lane < 0) lane = this.cmd[side].pickLaneStance(def).lane;
    const stance = opt.stance || (def.role === 'flank' ? 'flank' : def.static ? 'hold' : 'assault');
    return this.spawnSquad(side, def, false, undefined, undefined, { lane, stance, forward: opt.forward, rank: side === 0 && this.mission && this.mission.vet ? this.mission.vet : 0 });
  }
  startResearch(side, id) {
    const S = this.sides[side], R = RESEARCH.find(r => r.id === id); if (!R || S.done[id] || S.researching || S.req < R.cost || (R.req && !S.done[R.req])) return false;
    S.req -= R.cost; S.researching = { id, t: R.time, max: R.time }; if (!S.ai) _snd('research'); return true;
  }
  orderSquad(sq, o = {}) { if (!sq || !sq.alive) return false; if (o.lane !== undefined && o.lane >= 0 && o.lane < this.lanes.length) sq.lane = o.lane; if (o.stance && STANCES[o.stance]) sq.stance = o.stance; sq.manualT = 0; sq.order = null; sq.focus = null; sq.waitT = 0; sq.path = null; this.cmd[sq.side] && this.cmd[sq.side].assign(); return true; }
  moveSquad(sq, x, y) { return this.commandMove([sq], x, y); }
  // manual (RTS-style) control: squads stay under player command until released
  commandMove(list, x, y, amove) {
    list = list.filter(s => s && s.alive); if (!list.length) return false;
    let cx = 0, cy = 0; for (const s of list) { const c = s.center(); cx += c[0]; cy += c[1]; } cx /= list.length; cy /= list.length;
    const a = Math.atan2(y - cy, x - cx), fx = Math.cos(a), fy = Math.sin(a), lx = -fy, ly = fx;
    const n = list.length, cols = Math.min(n, Math.max(1, Math.ceil(Math.sqrt(n * 2)))), gap = 64;
    const byLat = list.slice().sort((p, q) => { const P = p.center(), Q = q.center(); return ((P[0] - cx) * lx + (P[1] - cy) * ly) - ((Q[0] - cx) * lx + (Q[1] - cy) * ly); });
    const rows = Math.ceil(n / cols);
    // fill rows front-to-back, keeping each squad's left/right order
    const order = byLat.map((s, i) => ({ s, i })); order.sort((p, q) => (p.s.def.range < 45 ? 0 : 1) - (q.s.def.range < 45 ? 0 : 1) || p.i - q.i);
    order.forEach(({ s }, k) => {
      const r = Math.floor(k / cols), inRow = Math.min(cols, n - r * cols), c = k % cols; const lat = (c - (inRow - 1) / 2) * gap, fw = -r * gap * 0.9 + (rows - 1) * gap * 0.45;
      let tx = x + lx * lat + fx * fw, ty = y + ly * lat + fy * fw; [tx, ty] = this.world.nearestWalkable(tx, ty, s.leader.mode, 6);
      s.order = { type: amove ? 'amove' : 'move', x: tx, y: ty, face: a, force: !amove, manual: true }; s.manualT = Infinity; s.path = null; s.rally = null; s.focus = null; s.waitT = 0;
      if (s.state === 'retreat' || s.state === 'reinforce' || s.state === 'idle' || s.state === 'hold') s.state = 'move';
    });
    return true;
  }
  commandAttack(list, target) {
    list = list.filter(s => s && s.alive); if (!list.length || !target) return false;
    for (const s of list) { s.order = { type: 'attack', target, manual: true, x: target.x !== undefined ? target.x : target.center()[0], y: target.y !== undefined ? target.y : target.center()[1] }; s.manualT = Infinity; s.path = null; s.rally = null; s.focus = target; s.targetSquad = target.units ? target : null; if (s.state === 'retreat' || s.state === 'reinforce') s.state = 'move'; }
    return true;
  }
  releaseSquad(sq) { if (!sq || !sq.alive) return false; sq.manualT = 0; sq.order = null; sq.focus = null; sq.path = null; sq.waitT = 0; this.cmd[sq.side] && this.cmd[sq.side].assign(); return true; }
  retreatSquad(sq) { if (!sq || !sq.alive) return false; const [x, y] = sq.center(); sq.rally = this.rallyPoint(sq.side, x, y); sq.retreatT = this.time; sq.state = 'retreat'; sq.manualT = 0; sq.focus = null; return true; }
  rallyPoint(side, x, y) {
    if (side > 1) return [x, y]; const h = this.hq[side]; let best = [h.x + (side ? -150 : 150), h.y], bd = U.dist(x, y, best[0], best[1]);
    for (const o of this.objectives) if (o.owner === side && o.spawn && !o.contested) { const behind = side === 0 ? o.x < x + 60 : o.x > x - 60; if (!behind) continue; const d = U.dist(x, y, o.x, o.y); if (d < bd) { bd = d; best = [o.x + (side ? 40 : -40), o.y]; } }
    return best;
  }
  reinforceCost(sq) { const S = this.sides[sq.side]; return sq.def.cost / sq.def.squad * (S && S.done.log ? 0.25 : 0.5); }
  canReinforce(sq) { const S = this.sides[sq.side]; return !!S && !S.neutral && S.req >= this.reinforceCost(sq); }
  reinforceTick() {
    for (const sq of this.squads) {
      if (!sq.alive || sq.side > 1 || sq.noReinforce) continue; const S = this.sides[sq.side]; const [x, y] = sq.center();
      const h = this.hq[sq.side]; let near = h.alive && U.dist(x, y, h.x, h.y) < 300; if (!near) for (const o of this.objectives) if (o.owner === sq.side && o.spawn && !o.contested && U.dist(x, y, o.x, o.y) < 180) { near = true; break; }
      if (!near || this.time - (sq.lastHitT || -9) < 4) { sq.reinfT = 0; continue; }
      for (const u of sq.units) if (u.alive && u.hp < u.maxHp) u.hp = Math.min(u.maxHp, u.hp + u.maxHp * (u.def.vehicle ? 0.02 : 0.05));
      if (sq.count() >= sq.full) continue;
      sq.reinfT += S.done.log ? 2 : 1; const need = 2 + sq.def.cost / sq.def.squad / 25; const cost = this.reinforceCost(sq);
      if (sq.reinfT >= need && S.req >= cost) { sq.reinfT = 0; S.req -= cost; const L = sq.leader; const [ux, uy] = this.world.nearestWalkable(L.x + U.rand(-16, 16), L.y + U.rand(-16, 16), L.mode, 4); const nu = new Unit(this, sq, sq.def, ux, uy); sq.units = sq.units.filter(u => u.alive); sq.units.push(nu); this.units.push(nu); sq.morale = Math.min(100, sq.morale + 15); this.emit({ type: 'reinforce', unit: nu, x: ux, y: uy }); }
    }
  }
  // ---------- spatial ----------
  rebuildGrid() { this.grid.clear(); for (const u of this.units) { if (!u.alive) continue; const k = ((u.x / this.GS) | 0) + ((u.y / this.GS) | 0) * 1000; let b = this.grid.get(k); if (!b) this.grid.set(k, b = []); b.push(u); } }
  queryAll(x, y, r) { const out = []; const x0 = ((x - r) / this.GS) | 0, x1 = ((x + r) / this.GS) | 0, y0 = ((y - r) / this.GS) | 0, y1 = ((y + r) / this.GS) | 0; const r2 = r * r; for (let gy = y0; gy <= y1; gy++) for (let gx = x0; gx <= x1; gx++) { const b = this.grid.get(gx + gy * 1000); if (b) for (const u of b) { const dx = u.x - x, dy = u.y - y; if (dx * dx + dy * dy <= r2) out.push(u); } } return out; }
  queryEnemies(side, x, y, r) { return this.queryAll(x, y, r).filter(u => u.side !== side && u.alive); }
  friendsNear(side, x, y, r) { for (const u of this.queryAll(x, y, r)) if (u.side === side && u.alive) return true; return false; }
  squadsNear(x, y, r) { const set = new Set(); for (const u of this.queryAll(x, y, r)) set.add(u.squad); return [...set]; }
  unitAt(x, y, r = 30) { let best = null, bd = r; for (const u of this.queryAll(x, y, r)) { if (!u.alive) continue; const d = U.dist(x, y, u.x, u.y) - u.r * 0.5; if (d < bd) { bd = d; best = u; } } return best; }
  buildingAt(x, y) { const W = this.world; for (const b of this.buildings) if (!b.collapsed && W.inRect(b, x, y)) return b; return null; }
  coverOf(t, fx, fy) {
    const d = t.def; if (d.vehicle || d.fly || t.airborne || t.leap || t.fx.flush > 0) return { v: 0, kind: 'none', dir: null };
    const c = this.world.coverFrom(t.x, t.y, fx, fy); if (c.v > 0 && t.moving && t.gait === 'run') c.v *= 0.4;
    if (this.smokes.length) for (const s of this.smokes) if (U.dist(t.x, t.y, s.x, s.y) < s.r) { if (c.v < 0.4) { c.v = 0.4; c.kind = 'light'; } break; }
    return c;
  }
  // ---------- combat resolution ----------
  damage(t, amt, dtype, src, opt) {
    if (!t || !t.alive || t.fake || this.over && t.isStruct) return;
    if (src && src.side === t.side && src !== t && !(src.fx && src.fx.charmed > 0)) { if (opt && opt.ff && !t.isStruct) amt *= 0.3; else return; }
    if (t.isStruct) {
      const a = amt * DMG[dtype].heavy * 0.85 * (t.invuln ? 0 : 1); t.hp -= a; t.hitT = 0.12; this.hotspot(t.x, t.y, a * 0.05);
      if (t.kind === 'hq') { const now = this.time; if (!t.lastWarn || now - t.lastWarn > 25) { t.lastWarn = now; this.react(t.side, 'hqHit'); if (!this.sides[t.side].ai) _snd('alarm'); } if (t.hp < t.maxHp * 0.5 && !t.reserves && t.hp > 0) this.lastReserves(t); }
      if (Math.random() < 0.3) this.emit({ type: 'impact', x: t.x + U.rand(-t.r, t.r) * 0.5, y: t.y + U.rand(-t.r, t.r) * 0.5, h: U.rand(10, 50), dtype, target: 'wall' });
      if (t.hp <= 0) this.destroyStruct(t, src); return;
    }
    const d = t.def, sq = t.squad; let m = DMG[dtype][d.armor]; let facing; let flanked = false; let cov = null;
    const hasPos = src && src.x !== undefined;
    if (hasPos) {
      const toSrc = Math.atan2(src.y - t.y, src.x - t.x), dist = U.dist(src.x, src.y, t.x, t.y);
      if ((d.vehicle || d.walker) && !d.fly) { const off = Math.abs(U.angDiff(t.ang, toSrc)); facing = off < 0.95 ? 'front' : off > 2.2 ? 'rear' : 'side'; m *= facing === 'front' ? 0.82 : facing === 'rear' ? 1.4 : 1; }
      else if (!d.fly) {
        cov = this.coverOf(t, src.x, src.y); m *= 1 - cov.v * 0.55 * (1 - (IGNORE_COVER[dtype] || 0));
        if (dist > 60 && !d.fearless && (sq.state === 'engage' || sq.state === 'hold') && Math.abs(U.angDiff(sq.facing, toSrc)) > 2.0) { flanked = true; m *= 1.25; t.flankedT = 1.5; if (!sq.flankT || this.time - sq.flankT > 8) { sq.flankT = this.time; this.emit({ type: 'state', squad: sq, state: 'flanked', x: t.x, y: t.y }); } }
      }
    }
    if (t.fx.veil > 0) m *= 0.6; if (t.fx.corroded > 0) m *= 1.25; if (t.fx.brace > 0) m *= 0.5;
    let a = amt * m; let tk = d.vehicle || d.walker || d.armor === 'heavy' ? 'metal' : d.armor === 'ethereal' ? 'ecto' : 'flesh';
    if (t.shield > 0) { const s = Math.min(t.shield, a); t.shield -= s; a -= s; if (s > 0) { tk = 'shield'; if (Math.random() < 0.4) this.fx.ring(t.x, t.y, t.r, t.r + 6, '#80d0ff', 0.2); } }
    t.hp -= a; t.lastHit = this.time; t.hitT = 0.1; t.lastDtype = dtype; if (hasPos) t.lastFrom = [src.x, src.y];
    t.supp = Math.min(150, t.supp + a * (d.vehicle ? 0.15 : 0.7) * (flanked ? 1.5 : 1) * (cov && cov.v > 0 ? 1 - cov.v * 0.5 : 1));
    if (src && src.def && !src.isStruct) { const sd = src.def; if (sd.poison) { t.fx.poison = 4; t.fx.poisonDmg = sd.poison; t.fx.poisonSrc = src; } if (sd.corrode) t.fx.corroded = 5; }
    if (a > 3 && Math.random() < 0.5) {
      this.emit({ type: 'impact', x: t.x, y: t.y, h: (t.z || 0) + d.size * 1.3, dtype, target: tk, facing, unit: t });
      if (tk === 'flesh' && d.faction !== 'spirit') { const col = FACTIONS[d.faction].blood; this.fx.part('blood', t.x, t.y, U.rand(-50, 50), U.rand(-50, 50), 0.6, 2, col, false, 12, U.rand(60, 160)); if (Math.random() < 0.25) this.world.decal('blood', t.x + U.rand(-6, 6), t.y + U.rand(-6, 6), 6, 0.45, col); }
      else if (tk === 'metal') this.fx.part('spark', t.x, t.y, U.rand(-80, 80), U.rand(-80, 80), 0.3, 2, '#ffd080', true, d.size * 1.3, 80);
    }
    sq.morale -= a / t.maxHp * 7 * (flanked ? 1.4 : 1); sq.lastHitT = this.time;
    if (hasPos && (dtype === 'ap' || dtype === 'melee' || dtype === 'plasma') && a > 12) { const dx = t.x - src.x, dy = t.y - src.y, dd = Math.hypot(dx, dy) || 1; Physics.impulse(t, dx / dd * a * 3, dy / dd * a * 3, 0); }
    this.hotspot(t.x, t.y, a * 0.02);
    if (t.hp <= 0) this.kill(t, src);
  }
  splash(x, y, r, dmg, dtype, src, exclude, suppress, ff) {
    const side = src ? src.side : -1;
    for (const u of this.queryAll(x, y, r)) { if (u === exclude || !u.alive) continue; const own = side >= 0 && u.side === side; if (own && !ff) continue; const f = 1 - U.dist(x, y, u.x, u.y) / (r + u.r) * 0.6; this.damage(u, dmg * f * (own ? 0.35 : 1), dtype, src, own ? { ff: true } : null); if (suppress && !own) u.supp += suppress; }
    for (const s of this.structs) if (s.alive && s.side !== side && U.dist(x, y, s.x, s.y) < r + s.r) this.damage(s, dmg * 0.6, dtype, src);
    if (dtype === 'blast' || dtype === 'plasma' || dtype === 'fire' && r > 40) { Physics.blast(this, x, y, r * 1.4, dmg * 9, src); if (r >= 40 && dtype !== 'fire') for (const b of this.buildings) if (!b.collapsed && this.world.inRect(b, x, y, r * 0.6)) this.damageBuilding(b, dmg * 0.5); }
  }
  damageBuilding(b, dmg) { if (b.collapsed) return; b.hp -= dmg; if (b.hp <= 0) this.collapse(b); }
  collapse(b) {
    if (b.collapsed) return; b.collapsed = true; b.hp = 0; const W = this.world; const cx = b.x + b.w / 2, cy = b.y + b.h / 2;
    _snd('collapse', cx, cy, 1);
    for (const u of this.queryAll(cx, cy, Math.max(b.w, b.h) * 0.75)) if (W.inRect(b, u.x, u.y, 10) && !u.def.fly) { this.damage(u, 90, 'blast', null); u.garrison = null; }
    W.collapseBuilding(b);
    const rp = () => { const lx = (Math.random() - 0.5) * b.w, ly = (Math.random() - 0.5) * b.h, c = Math.cos(b.rot || 0), s = Math.sin(b.rot || 0); return [cx + lx * c - ly * s, cy + lx * s + ly * c]; };
    for (let i = 0; i < 20; i++) { const [qx, qy] = rp(); this.fx.part('smoke', qx, qy, U.rand(-30, 30), U.rand(-30, 30), U.rand(1.5, 3), U.rand(10, 22), '#8a8478', false, 10, 30); this.phys.debris(qx, qy, U.rand(-150, 150), U.rand(-150, 150), U.rand(150, 400), W.biome.wall, U.rand(3, 7)); }
    b.ruined = true; this.shake = Math.max(this.shake, 10); this.emit({ type: 'collapse', building: b, x: b.x, y: b.y, w: b.w, h: b.h, rot: b.rot || 0 });
  }
  explode(x, y, r, dmg, dtype, src, col, quiet, ff) {
    col = col || (dtype === 'acid' ? '#80ff40' : dtype === 'plasma' ? '#40ffd0' : dtype === 'soul' ? '#a0f0ff' : '#ffaa40');
    this.fx.explosion(x, y, r * 0.8, col); this.emit({ type: 'explosion', x, y, r, dtype, col });
    this.splash(x, y, r, dmg, dtype, src || { side: -1, x, y }, null, 30, ff);
    this.world.decal(dtype === 'acid' ? 'goo' : 'scorch', x, y, r * 0.6, 0.55, '#3a5a10'); if (r > 50) this.world.decal('crack', x, y, r * 0.5, 0.4);
    const t = this.world.type(x, y); if (t === T.GROUND || t === T.MUD) { for (let i = 0; i < r / 8; i++) this.phys.debris(x, y, U.rand(-200, 200), U.rand(-200, 200), U.rand(200, 450), this.world.biome.earth, U.rand(1.5, 4)); }
    if (!quiet) _snd(r > 80 ? 'bigexplosion' : 'explosion', x, y, Math.min(1, r / 60));
    this.shake = Math.max(this.shake, Math.min(12, r / 8) * (U.dist(x, y, this.cam.x, this.cam.y) < 900 ? 1 : 0.2)); this.hotspot(x, y, r * 0.2);
  }
  kill(u, src) {
    if (!u.alive) return; u.alive = false; u.hp = 0; const sq = u.squad, d = u.def, S = this.sides[u.side];
    if (u.possessed) _fpsExit('Your host has fallen. Returning to command view.');
    sq.morale -= 55 / d.squad; for (const o of this.squadsNear(u.x, u.y, 200)) if (o !== sq && o.side === u.side) o.morale -= 3;
    if (S) { S.losses++; if (!S.neutral && !sq.scripted) S.tickets -= Math.max(1, d.cost / d.squad * 0.05) * (d.hero ? 3 : 1); }
    if (src && src.squad && src.side !== u.side) { src.squad.addXp(d.cost / d.squad * (1 + sq.rank * 0.3)); src.squad.kills++; const SS = this.sides[src.side]; SS.kills++; SS.cp = Math.min(100, SS.cp + d.cost / d.squad * 0.025); }
    else if (src && src.side >= 0 && src.side < 2 && src.side !== u.side) this.sides[src.side].kills++;
    let imp = [0, 0, 0]; if (u.lastFrom) { const dx = u.x - u.lastFrom[0], dy = u.y - u.lastFrom[1], dd = Math.hypot(dx, dy) || 1; const p = { blast: 420, ap: 220, plasma: 260, melee: 160, fire: 60, acid: 40, small: 90, psychic: 120, soul: 30 }[u.lastDtype] || 80; const m = Physics.mass(d); imp = [dx / dd * p * m * 0.6, dy / dd * p * m * 0.6, (u.lastDtype === 'blast' ? 380 : 90) * m * 0.6]; }
    const m = Physics.mass(d); let kind = d.vehicle || d.walker ? 'wreck' : d.faction === 'spirit' || d.faction === 'slime' ? 'dissolve' : d.fly ? 'fall' : 'ragdoll';
    if (kind === 'ragdoll' && u.lastDtype === 'blast' && Math.random() < 0.35) { kind = 'gib'; for (let i = 0; i < 5; i++) this.phys.gib(u.x, u.y, FACTIONS[d.faction].blood, U.rand(-160, 160), U.rand(-160, 160)); }
    else this.phys.corpse(u, imp);
    this.emit({ type: 'death', unit: u, x: u.x, y: u.y, ix: imp[0] / m + (u.kvx || 0), iy: imp[1] / m + (u.kvy || 0), iz: imp[2] / m, kind, dtype: u.lastDtype || 'small' });
    if (d.faction === 'slime') this.world.decal('goo', u.x, u.y, u.r * 2, 0.5, FACTIONS.slime.blood); else if (d.faction !== 'spirit' && !d.vehicle) this.world.decal('blood', u.x, u.y, u.r * 1.6, 0.5, FACTIONS[d.faction].blood);
    if (d.vehicle || d.walker) { this.explode(u.x, u.y, d.size * 2.4, 40, 'blast', u); _snd('die_vehicle', u.x, u.y, 0.9); for (let i = 0; i < 8; i++) this.phys.debris(u.x, u.y, U.rand(-260, 260), U.rand(-260, 260), U.rand(200, 520), '#2a2a2a', U.rand(2, 6)); }
    else _snd('die_' + d.faction, u.x, u.y, 0.45);
    if (d.faction === 'spirit') for (let i = 0; i < 6; i++) this.fx.part('ecto', u.x + U.rand(-6, 6), u.y + U.rand(-6, 6), U.rand(-20, 20), U.rand(-20, 20), 1.2, 4, '#a0f0ff', true, U.rand(4, 30), 30);
    if (d.deathBlast) this.explode(u.x, u.y, 70, d.deathBlast, d.faction === 'slime' ? 'acid' : 'blast', u);
    if (d.split && sq.side !== 2) { const sd = unitDef(d.faction, d.split.id); if (sd) { const ns = this.spawnSquad(u.side, sd, true, u.x, u.y, { count: d.split.n, lane: sq.lane, stance: sq.stance, scripted: sq.scripted }); ns.order = sq.order; this.fx.ring(u.x, u.y, 4, 40, FACTIONS.slime.color, 0.4); _snd('splat', u.x, u.y, 0.6); } }
    if (!sq.alive) { this.react(u.side, 'losses'); if (src && src.side >= 0 && src.side !== u.side && src.side < 2) this.react(src.side, 'kills'); if (this.script) this.script.onSquadDead(sq); }
    if (d.hero && src && src.side >= 0 && src.side < 2) this.react(src.side, 'kills', true);
    if (typeof VoiceLines !== 'undefined') VoiceLines.death(this, u, src);
  }
  destroyStruct(s, src) {
    s.alive = false; s.hp = 0; this.explode(s.x, s.y, s.kind === 'hq' ? 160 : 70, 80, 'blast', s); _snd('collapse', s.x, s.y, 1);
    for (let i = 0; i < (s.kind === 'hq' ? 40 : 14); i++) this.phys.debris(s.x + U.rand(-s.r, s.r), s.y + U.rand(-s.r, s.r), U.rand(-300, 300), U.rand(-300, 300), U.rand(250, 650), U.shade(this.world.biome.wall, U.rand(-0.3, 0.2)), U.rand(3, 8));
    this.world.decal('scorch', s.x, s.y, s.r * 2, 0.8); this.emit({ type: 'structdown', struct: s, x: s.x, y: s.y, kind: s.kind });
    if (this.script) this.script.onStructDead(s);
    if (s.kind === 'hq' && !(this.mission && this.mission.hqNoEnd && this.mission.hqNoEnd[s.side])) this.end(s.side === 0 ? 1 : 0, `${s.name} destroyed`);
    if (s.missionTarget) { this.ui.toast(`${s.name} destroyed!`); if (this.mission && this.mission.onTarget) this.mission.onTarget(this, s); }
    if (s.kind === 'turret') this.react(s.side, 'objLost');
  }
  lastReserves(hq) {
    hq.reserves = true; const side = hq.side, S = this.sides[side]; if (!S || S.neutral) return; S.cp = Math.min(100, S.cp + 30);
    const t1 = FACTIONS[S.faction].units.filter(u => u.tier === 1); for (let k = 0; k < 2; k++) { const sq = this.spawnSquad(side, t1[k % t1.length], true, hq.x + (side ? -120 : 120), hq.y + (k ? 70 : -70), { stance: 'hold', lane: 1, rank: 1 }); sq.order = { type: 'defend', x: hq.x + (side ? -140 : 140), y: hq.y + (k ? 60 : -60) }; sq.scripted = true; sq.noRetreat = true; }
    if (!S.ai) this.ui.toast('The HQ garrison joins the fight!'); this.emit({ type: 'text', x: hq.x, y: hq.y, s: 'LAST RESERVES', col: SIDE_COL[side] });
  }
  hotspot(x, y, w) { if (this.hot.length > 60) this.hot.shift(); this.hot.push({ x, y, w, t: this.time }); }
  // ---------- powers ----------
  usePower(side, i, x, y) {
    const S = this.sides[side], F = FACTIONS[S.faction], P = F.powers[i]; if (!P || S.cp < P.cost || S.pcd[i] > 0 || this.over) return false;
    S.cp -= P.cost; S.pcd[i] = P.cd; _snd('power', x, y, 0.8); this.react(side, 'power');
    const R = P.radius, en = () => this.queryAll(x, y, R).filter(u => u.side !== side), fr = () => this.queryAll(x, y, R).filter(u => u.side === side);
    const later = (t, fn) => this.warnings.push({ x, y, r: R, t, max: t, col: F.color, fn, side, id: P.id });
    const src = { side, x, y, def: null, squad: null };
    this.emit({ type: 'power', side, id: P.id, x, y, r: R });
    const strike = (id, sx, sy, r) => this.emit({ type: 'strike', id, x: sx, y: sy, r });
    switch (P.id) {
      case 'orbital': later(1.6, () => { strike('orbital', x, y, R); this.fx.beam(x, y, x, y, '#ffe0a0', 26, 0.6, 900, 0); this.explode(x, y, R, 300, 'plasma', src, '#ffe0a0'); _snd('lance', x, y, 1); }); break;
      case 'sunfire': later(1.3, () => { strike('sunfire', x, y, R); this.fx.beam(x, y, x, y, '#ffe060', 34, 0.7, 900, 0); this.explode(x, y, R, 340, 'fire', src, '#ffd040'); }); break;
      case 'rally': case 'frenzy': for (const u of fr()) { u.fx[P.id === 'rally' ? 'rally' : 'frenzy'] = 12; u.squad.morale = 100; u.squad.broken = false; u.supp = 0; } this.fx.ring(x, y, 10, R, F.color, 0.8); break;
      case 'veil': for (const u of fr()) u.fx.veil = 15; this.hazards.push({ kind: 'mist', x, y, r: R, t: 15, max: 15, side, col: '#c0f0e8' }); break;
      case 'roar': for (const u of fr()) u.fx.frenzy = 10; for (const u of en()) { u.supp += 90; u.squad.morale -= 20; } this.fx.ring(x, y, 10, R, '#ffa040', 0.6); _snd('roar', x, y, 1); break;
      case 'dread': for (const u of en()) { u.supp += 110; u.squad.morale -= 45; } this.fx.ring(x, y, 10, R, '#e0d0ff', 0.9); _snd('wail', x, y, 1); break;
      case 'starfall': for (let k = 0; k < 7; k++) { const a = Math.random() * 7, rr = Math.random() * R; this.warnings.push({ x: x + Math.cos(a) * rr, y: y + Math.sin(a) * rr, r: 50, t: 0.8 + k * 0.3, max: 0.8 + k * 0.3, col: '#80ffe0', side, id: 'starfall', fn: (w) => { strike('starfall', w.x, w.y, 55); this.fx.beam(w.x - 200, w.y, w.x, w.y, '#c0fff0', 6, 0.25, 700, 0); this.explode(w.x, w.y, 55, 100, 'blast', src, '#80ffe0'); } }); } break;
      case 'brimstone': for (let k = 0; k < 10; k++) { const a = Math.random() * 7, rr = Math.random() * R; this.warnings.push({ x: x + Math.cos(a) * rr, y: y + Math.sin(a) * rr, r: 45, t: 0.6 + k * 0.25, max: 0.6 + k * 0.25, col: '#ff6020', side, id: 'brimstone', fn: (w) => { strike('brimstone', w.x, w.y, 48); this.explode(w.x, w.y, 48, 70, 'fire', src, '#ff7a20'); } }); } break;
      case 'scrapbomb': { const off = Math.random() < 0.3 ? [U.rand(-160, 160), U.rand(-160, 160)] : [0, 0]; this.warnings.push({ x: x + off[0], y: y + off[1], r: R, t: 2, max: 2, col: '#ffcc40', side, id: 'scrapbomb', fn: (w) => { strike('scrapbomb', w.x, w.y, R); this.explode(w.x, w.y, R, 220, 'blast', src); if (off[0]) this.fx.text(w.x, w.y, 'OOPS', '#ffcc40'); } }); break; }
      case 'surge': this.hazards.push({ kind: 'acid', x, y, r: R, t: 10, max: 10, side, dps: 26, dtype: 'acid', col: '#80ff40', slow: true }); _snd('acid', x, y, 1); break;
      case 'gravity': this.hazards.push({ kind: 'gravity', x, y, r: R, t: 8, max: 8, side, dps: 22, dtype: 'psychic', col: '#40ffd0' }); break;
      case 'harvest': { let tot = 0; for (const u of en()) { const before = u.hp; this.damage(u, 75, 'soul', src); tot += Math.max(0, before - Math.max(0, u.hp)); this.fx.beam(u.x, u.y, x, y, '#a0f0ff', 2, 0.4, 14, 20); } const f = fr(); for (const u of f) u.hp = Math.min(u.maxHp, u.hp + tot / Math.max(1, f.length)); this.fx.ring(x, y, R, 8, '#a0f0ff', 0.8); _snd('soul', x, y, 1); break; }
      case 'abduct': { const t = en().filter(u => !u.def.hero).sort((a, b) => b.def.cost - a.def.cost)[0]; this.fx.beam(x, y, x, y, '#a0ffe0', 30, 1.2, 600, 0); if (t) { if (t.def.vehicle || t.def.walker) this.damage(t, 420, 'plasma', src); else { this.fx.ring(t.x, t.y, 20, 4, '#a0ffe0', 0.6); t.alive = false; t.hp = 0; t.squad.morale -= 30; this.sides[t.side].tickets -= 4; this.fx.text(t.x, t.y, 'ABDUCTED', '#a0ffe0'); this.emit({ type: 'death', unit: t, x: t.x, y: t.y, ix: 0, iy: 0, iz: 600, kind: 'abduct', dtype: 'plasma' }); if (t.possessed) _fpsExit('Your host was abducted!'); if (!t.squad.alive && this.script) this.script.onSquadDead(t.squad); } } _snd('teleport', x, y, 1); break; }
      case 'mitosis': for (const sq of this.squads) if (sq.side === side && sq.alive) { const L = sq.leader; for (const u of sq.units) if (u.alive) u.hp = Math.min(u.maxHp, u.hp + u.maxHp * 0.4); const n = Math.min(2, Math.ceil(sq.def.squad * 1.5) - sq.count()); for (let k = 0; k < n; k++) { const nu = new Unit(this, sq, sq.def, L.x + U.rand(-10, 10), L.y + U.rand(-10, 10)); sq.units.push(nu); this.units.push(nu); } this.fx.ring(L.x, L.y, 4, 30, FACTIONS.slime.color, 0.5); } break;
      case 'hellgate': { this.fx.ring(x, y, 4, 80, '#ff3020', 1); this.world.decal('scorch', x, y, 60, 0.8); for (const id of ['imp', 'imp', 'brute']) { const d = unitDef('demon', id); if (S.faction !== 'demon') continue; const sq = this.spawnSquad(side, d, true, x + U.rand(-30, 30), y + U.rand(-30, 30), { stance: 'assault' }); sq.order = { type: 'attack', x, y }; } _snd('fireball', x, y, 1); break; }
    }
    return true;
  }
  // ---------- unit abilities ----------
  useAbility(o, i, tx, ty) {
    if (!o || this.over) return false; const sq = o.units ? o : o.squad; const a = sq && sq.abil[i]; if (!a || a.cd > 0) return false;
    const u = o.units ? sq.leader : o; if (!u || !u.alive) return false; const A = ABILITIES[a.id]; const d = sq.def; const units = sq.units.filter(q => q.alive);
    if (tx === undefined) { const t = u.target && u.target.alive ? u.target : null; tx = t ? t.x : u.x + Math.cos(u.aim) * Math.min(A.range || 120, 160); ty = t ? t.y : u.y + Math.sin(u.aim) * Math.min(A.range || 120, 160); }
    if (A.range) { const dd = U.dist(u.x, u.y, tx, ty); if (dd > A.range) { tx = u.x + (tx - u.x) / dd * A.range; ty = u.y + (ty - u.y) / dd * A.range; } }
    const mul = u.dmgMul(); const side = sq.side; const [ox, oy, oh] = Combat.origin(u);
    const lob = (proj, dd, dmg, thrower = u) => { const [sx, sy, sh] = Combat.origin(thrower); thrower.atkT = 0.42; thrower.atkSeq++; thrower.aim = Math.atan2(ty - thrower.y, tx - thrower.x); const p = Combat.mk(thrower, sx, sy, sh, tx, ty, 0, null, dd, PROJ[proj], dmg); this.projs.push(p); return p; };
    switch (a.id) {
      case 'grenade': lob('grenade', { dtype: 'blast', aoe: 46, proj: 'grenade', suppress: 45, flush: true }, 55 * mul); _snd('stone', u.x, u.y, 0.5); break;
      case 'incendiary': lob(d.faction === 'demon' ? 'fireball' : 'grenade', { dtype: 'fire', aoe: 42, proj: 'fireball', burn: true }, 30 * mul); break;
      case 'smoke': lob('grenade', { dtype: 'blast', aoe: 0, proj: 'grenade', smoke: true }, 0); break;
      case 'barrage': for (const q of units) { q.fx.barrage = 5; q.cd = Math.min(q.cd, 0.3); } break;
      case 'overcharge': for (const q of units) q.fx.overcharge = 6; break;
      case 'sprint': for (const q of units) { q.fx.sprint = 5; q.supp = 0; } break;
      case 'brace': for (const q of units) q.fx.brace = 6; break;
      case 'snipe': { const q = u; q.snipeNext = true; q.cd = Math.min(q.cd, 0.25); let best = null, bv = 0; for (const e of this.queryEnemies(side, q.x, q.y, q.range())) { const v = e.def.cost / e.def.squad * (e.def.hero ? 2 : 1); if (v > bv && q.canSee(e)) { bv = v; best = e; } } if (best) q.target = best; break; }
      case 'leap': for (const q of units) { if (q.possessed && q !== u) continue; const [lx, ly] = this.world.nearestWalkable(tx + U.rand(-24, 24), ty + U.rand(-24, 24), q.mode, 4); const dd = U.dist(q.x, q.y, lx, ly); q.leap = { sx: q.x, sy: q.y, tx: lx, ty: ly, t: 0, dur: U.clamp(dd / 420, 0.3, 0.7), h: 30 + dd * 0.22 }; q.upath = null; } _snd('roar', u.x, u.y, 0.4); break;
      case 'warcry': for (const q of this.queryAll(u.x, u.y, 220)) if (q.side === side) { q.fx.rally = 8; q.supp = 0; q.squad.morale = Math.min(100, q.squad.morale + 30); q.squad.broken = false; } this.fx.ring(u.x, u.y, 10, 220, FACTIONS[d.faction].color, 0.7); _snd('roar', u.x, u.y, 0.8); break;
      case 'mend': for (const q of this.queryAll(u.x, u.y, 180)) if (q.side === side && !q.def.vehicle) q.hp = Math.min(q.maxHp, q.hp + q.maxHp * 0.33); this.fx.ring(u.x, u.y, 10, 180, '#80ff90', 0.7); _snd('research', u.x, u.y, 0.5); break;
      case 'cleave': u.atkT = 0.42; u.atkSeq++; this.splash(u.x, u.y, 62, d.dmg * 1.6 * mul, d.dtype, u, null, 30); this.fx.ring(u.x, u.y, 8, 62, '#ffffff', 0.25); break;
      case 'stomp': u.atkT = 0.42; u.atkSeq++; this.fx.ring(u.x, u.y, 10, 90, '#c8b090', 0.4); this.splash(u.x, u.y, 88, Math.max(40, d.dmg * 1.2) * mul, 'blast', u, null, 50); this.world.decal('crack', u.x, u.y, 50, 0.5); this.shake = Math.max(this.shake, 6); _snd('smash', u.x, u.y, 0.9); break;
      case 'bombrun': { const a0 = Math.atan2(ty - u.y, tx - u.x); for (let k = 0; k < 4; k++) { const bx = tx + Math.cos(a0) * (k - 1.5) * 44, by = ty + Math.sin(a0) * (k - 1.5) * 44; const p = Combat.mk(u, u.x, u.y, u.z || 40, bx, by, 0, null, { dtype: 'blast', aoe: 50, proj: 'bomb', suppress: 40 }, PROJ.bomb, 80 * mul); p.dur = 0.55 + k * 0.14; this.projs.push(p); } _snd('whistle', u.x, u.y, 0.6); break; }
      case 'mindshock': this.fx.ring(tx, ty, 6, 74, '#d080ff', 0.5); this.fx.beam(ox, oy, tx, ty, '#d080ff', 3, 0.2, oh, 10); u.atkT = 0.42; u.atkSeq++; for (const e of this.queryEnemies(side, tx, ty, 74)) { if (!e.def.vehicle && !e.def.walker) e.stunT = Math.max(e.stunT || 0, 1.5); e.supp += 70; this.damage(e, 25 * mul, 'psychic', u); } _snd('psy', tx, ty, 0.8); break;
      default: return false;
    }
    a.cd = A.cd * (side < 2 && this.sides[side].ai && this.sides[side].diff === 'brutal' ? 0.8 : 1);
    this.emit({ type: 'ability', unit: u, squad: sq, id: a.id, x: u.x, y: u.y, tx, ty });
    return true;
  }
  leapLand(u) { const d = u.def; this.fx.ring(u.x, u.y, 4, 40, '#c8b090', 0.3); this.emit({ type: 'impact', x: u.x, y: u.y, h: 0, dtype: 'melee', target: 'ground', land: true });
    for (const e of this.queryEnemies(u.side, u.x, u.y, 40)) { if (e.def.fly) continue; this.damage(e, d.dmg * 0.8 * u.dmgMul(), d.dtype, u); if (e.alive && !e.def.vehicle && !e.def.walker) { e.stunT = Math.max(e.stunT || 0, 0.7); e.supp += 35; Physics.impulse(e, (e.x - u.x) * 4, (e.y - u.y) * 4, 0); } } u.cd = Math.min(u.cd, 0.2); u.tgtT = 0; }
  // free-aim shot for a possessed unit: hits the enemy nearest the aim line, else fires at the point
  fireAt(u, tx, ty) {
    if (!u || !u.alive || u.cd > 0) return false; const d = u.def; const a = Math.atan2(ty - u.y, tx - u.x); const rng = u.range() * 1.1 + 20; let best = null, bs = 1e9;
    for (const e of this.queryEnemies(u.side, u.x, u.y, rng)) { const off = Math.abs(U.angDiff(a, Math.atan2(e.y - u.y, e.x - u.x))); const dist = U.dist(u.x, u.y, e.x, e.y); const lim = Math.max(0.07, Math.atan2(e.r + 6, dist)) * (d.range < 45 ? 6 : 1.5); if (off < lim && (d.range < 45 || u.canSee(e)) && off * dist + dist * 0.05 < bs) { bs = off * dist + dist * 0.05; best = e; } }
    if (!best) for (const s of this.structs) if (s.alive && s.side !== u.side && U.dist(u.x, u.y, s.x, s.y) < rng + s.r && Math.abs(U.angDiff(a, Math.atan2(s.y - u.y, s.x - u.x))) < 0.2) best = s;
    if (best) { u.target = best; u.fire(best, d); return true; }
    if (d.range < 45 || PROJ[d.proj].inst && PROJ[d.proj].inst !== 'beam') { u.cd = d.rof; u.atkT = 0.42; u.atkSeq++; u.aim = a; this.emit({ type: d.range < 45 ? 'melee' : 'shot', unit: u, weapon: d.proj, dtype: d.dtype, inst: PROJ[d.proj].inst, x: u.x, y: u.y, h: u.mh, tx: u.x + Math.cos(a) * d.range, ty: u.y + Math.sin(a) * d.range, th: u.mh, hit: false }); return true; }
    const dist = Math.min(rng, Math.max(40, U.dist(u.x, u.y, tx, ty))); const fake = { x: u.x + Math.cos(a) * dist, y: u.y + Math.sin(a) * dist, z: 0, isStruct: true, alive: true, fake: true, r: 0, cover: 0, def: { size: 5 } };
    u.cd = d.rof; u.atkT = 0.42; u.atkSeq++; u.aim = a; u.revealT = 2.5; Combat.fire(u, fake, d); for (const p of this.projs) if (p.tgt === fake) p.tgt = null; return true;
  }
  // ---------- map events ----------
  runEvent(fn, arg = {}) {
    const W = this.world, mx = W.pw / 2, my = W.ph / 2;
    const say = s => this.ui.toast(s, 'event');
    this.emit({ type: 'mapevent', id: fn });
    switch (fn) {
      case 'artillery': { say('⚠ Artillery barrage incoming!'); _snd('whistle'); const cx = arg.x !== undefined ? arg.x : U.rand(mx - 700, mx + 700), cy = arg.y !== undefined ? arg.y : U.rand(250, W.ph - 250); const n = arg.n || 9, sp = arg.spread || 300; for (let i = 0; i < n; i++) { const x = cx + U.rand(-sp, sp), y = cy + U.rand(-sp * 0.75, sp * 0.75), t = 1.4 + i * 0.35; this.warnings.push({ x, y, r: 60, t, max: t, col: '#ff4020', side: -1, id: 'artillery', fn: w => { this.emit({ type: 'strike', id: 'artillery', x: w.x, y: w.y, r: 62 }); this.explode(w.x, w.y, 62, 120, 'blast', null); } }); } break; }
      case 'gas': { say('☣ Toxic gas drifts across the field.'); const y = U.rand(300, W.ph - 300); this.hazards.push({ kind: 'gas', x: mx - 800, y, vx: 26, r: 170, t: 45, max: 45, side: -1, dps: 10, dtype: 'acid', col: '#a8c040' }); break; }
      case 'collapse': { const bs = this.buildings.filter(b => !b.collapsed && (b.ruined || b.hp < b.maxHp)); const b = bs.length ? U.pick(bs) : null; if (!b) break; say('🏚 A building is collapsing!'); this.collapse(b); break; }
      case 'supply': { const [x, y] = W.nearestWalkable(arg.x !== undefined ? arg.x : U.rand(mx - 300, mx + 300), arg.y !== undefined ? arg.y : U.rand(200, W.ph - 200), 0, 6); this.pickups.push({ x, y, t: 60, v: arg.v || 250 }); say('📦 A supply drop has landed in no man\'s land!'); _snd('supply'); this.emit({ type: 'supplydrop', x, y }); break; }
      case 'lightning': { for (let k = 0; k < 3; k++) { const c = U.pick(this.units.filter(u => u.alive)); if (!c) break; const x = c.x + U.rand(-20, 20), y = c.y + U.rand(-20, 20); this.warnings.push({ x, y, r: 36, t: 0.5 + k * 0.4, max: 0.5 + k * 0.4, col: '#c0e8ff', side: -1, id: 'lightning', fn: w => { this.emit({ type: 'strike', id: 'lightning', x: w.x, y: w.y, r: 40 }); this.fx.lightning(w.x, w.y, w.x, w.y, '#e0f0ff', 700, 0); this.flashT = 0.15; this.splash(w.x, w.y, 40, 90, 'plasma', null); this.world.decal('scorch', w.x, w.y, 20, 0.6); _snd('thunder', w.x, w.y, 1); } }); } break; }
      case 'flood': say('🌊 The water rises! The banks turn to mire.'); this.weatherFx.flood = 25; break;
      case 'eruption': { say('🌋 The forges erupt!'); const lv = this.map.features.filter(f => f.k === 'lava' && f.pts); for (let k = 0; k < 7; k++) { const f = U.pick(lv); if (!f) break; const i = Math.floor(Math.random() * (f.pts.length / 2 - 1)) * 2, t = Math.random(); const lx = U.lerp(f.pts[i], f.pts[i + 2], t), ly = U.lerp(f.pts[i + 1], f.pts[i + 3], t); const x = lx + U.rand(-180, 180), y = ly + U.rand(-140, 140); this.warnings.push({ x, y, r: 55, t: 1 + k * 0.3, max: 1 + k * 0.3, col: '#ff6020', side: -1, id: 'eruption', fn: w => { this.emit({ type: 'strike', id: 'eruption', x: w.x, y: w.y, r: 55, fx: lx, fy: ly }); this.explode(w.x, w.y, 55, 95, 'fire', null, '#ff7a20'); } }); } break; }
      case 'blizzard': say('❄ A blizzard rolls in. Visibility drops.'); this.weatherFx.blizzard = 28; break;
      case 'sandstorm': say('🌪 Sandstorm! Accuracy reduced.'); this.weatherFx.sandstorm = 28; break;
      case 'icebreak': { let x, y, tries = 0; do { x = U.rand(mx - 300, mx + 300); y = U.rand(my - 370, my + 370); } while (W.type(x, y) !== T.ICE && tries++ < 20); if (W.type(x, y) !== T.ICE) break; say('🧊 The ice cracks open!'); this.warnings.push({ x, y, r: 100, t: 2.5, max: 2.5, col: '#a0d0ff', side: -1, id: 'icebreak', fn: w => { const r = 90; W.forCells((px, py) => U.dist(px, py, w.x, w.y) < r && W.type(px, py) === T.ICE, T.WATER, [w.x - r, w.y - r, w.x + r, w.y + r]); this.emit({ type: 'tile', rect: [Math.floor((w.x - r) / CELL), Math.floor((w.y - r) / CELL), Math.floor((w.x + r) / CELL), Math.floor((w.y + r) / CELL)] }); for (const u of this.queryAll(w.x, w.y, r)) if (!u.def.fly && !u.def.phase && W.type(u.x, u.y) === T.WATER) { u.lastDtype = 'acid'; this.kill(u, null); } _snd('collapse', w.x, w.y, 1); for (let i = 0; i < 14; i++) this.phys.debris(w.x + U.rand(-r, r) * 0.7, w.y + U.rand(-r, r) * 0.7, U.rand(-100, 100), U.rand(-100, 100), U.rand(100, 300), '#e0f0ff', U.rand(3, 7)); } }); break; }
      case 'guardians': case 'rift': {
        const [x, y] = [arg.x !== undefined ? arg.x : mx, arg.y !== undefined ? arg.y : my]; say(fn === 'rift' ? '🌀 The Veil tears! Things crawl out of the rift!' : '💀 The tomb guardians awaken!');
        const defs = fn === 'rift' ? [unitDef('demon', 'imp'), unitDef('demon', 'brute'), unitDef('spirit', 'wisp')] : [unitDef('spirit', 'revenant'), unitDef('spirit', 'revenant'), unitDef('spirit', 'banshee')];
        if (this.squads.filter(s => s.side === 2 && s.alive).length > 5) break;
        for (const d of defs) { const [sx, sy] = W.nearestWalkable(x + U.rand(-80, 80), y + U.rand(-80, 80), 0, 6); const sq = this.spawnSquad(2, d, true, sx, sy); sq.order = { type: 'defend', x: sx, y: sy }; }
        this.fx.ring(x, y, 10, 160, fn === 'rift' ? '#c040ff' : '#a0f0ff', 1.2); _snd('teleport', x, y, 1); break; }
    }
  }
  setWeather(kind) { this.weather = this.makeWeather(kind); this.emit({ type: 'weather', kind }); }
  gasCloud(x, y, r, t, side) { this.hazards.push({ kind: 'gas', x, y, r, t, max: t, side, dps: 10, dtype: 'acid', col: '#a8c040' }); }
  // ---------- main update ----------
  update(rdt) {
    if (this.paused || this.over && this.overT > 6) return;
    const dt = Math.min(0.05, rdt) * this.speed; const steps = this.speed > 2 ? 2 : 1; const h = dt / steps;
    for (let s = 0; s < steps; s++) this.step(h);
  }
  step(dt) {
    this.time += dt; if (this.over) this.overT = (this.overT || 0) + dt;
    this.pathBudget = 14;
    this.rebuildGrid();
    this.secT -= dt; const sec = this.secT <= 0; if (sec) this.secT += 1;
    const M = this.mission || {};
    if (sec) { this.recount(); this.updateLanes(); this.reinforceTick(); this.updateEscalation(); for (const b of this.buildings) b.garrison.length = 0; for (const sq of this.squads) if (sq.alive) { const L = sq.leader; if (L.garrison && !L.garrison.garrison.includes(sq)) L.garrison.garrison.push(sq); } }
    const owned = [0, 0], inc = [0, 0]; for (const o of this.objectives) if (o.owner === 0 || o.owner === 1) { owned[o.owner]++; inc[o.owner] += o.income; }
    for (const i of [0, 1]) {
      const S = this.sides[i];
      S.pcd[0] = Math.max(0, S.pcd[0] - dt); S.pcd[1] = Math.max(0, S.pcd[1] - dt);
      if (S.researching) { S.researching.t -= dt; if (S.researching.t <= 0) { const id = S.researching.id; S.done[id] = true; S.researching = null; this.onResearch(i, id); if (!S.ai) { this.ui.toast(`Research complete: ${RESEARCH.find(r => r.id === id).name}`); _snd('research'); } this.ui.dirty = true; } }
      if (sec && !this.over) {
        const o = i ? 0 : 1; const esc = [1, 1.25, 1.5, 1.8][this.escalation];
        S.upkeep = U.clamp((S.pop - 16) * 0.012, 0, 0.35);
        const under = Math.max(0, owned[o] - owned[i]) * 1.0;
        S.income = (6 + inc[i] * 2.2 * (S.done.eco ? 1.25 : 1) + under) * this.diffMul(i, 'inc') * (1 - S.upkeep) * esc * S.incMul * (M.incMul ? M.incMul[i] : 1);
        S.req += S.income; S.cp = Math.min(100, S.cp + 0.5 + owned[i] * 0.16);
        if (owned[i] > owned[o] && !M.noBleed) this.sides[o].tickets -= (owned[i] - owned[o]) * 0.15;
        if (this.escalation && !M.noEscalation) S.tickets -= [0, 0.5, 1.2, 3][this.escalation];
      }
      this.cmd[i].update(dt);
    }
    if (sec && !M.noTickets) for (const i of [0, 1]) if (this.sides[i].tickets <= 0 && !this.over) this.end(i ? 0 : 1, 'Resolve broken');
    // squads
    for (const sq of this.squads) {
      if (!sq.alive) continue;
      sq.thinkT -= dt; if (sq.thinkT <= 0) { sq.thinkT = 0.45 + Math.random() * 0.2; if (sq.side === 2) this.neutralThink(sq); SquadAI.think(sq); }
      SquadAI.move(sq, dt);
      if (sq.def.summon && (sq.summonT -= dt) <= 0) { sq.summonT = sq.def.summon.cd; const L = sq.leader; const d = unitDef(sq.def.faction, sq.def.summon.id); if (L && d && this.squads.filter(s => s.side === sq.side && s.alive).length < this.squadCap + 4) { const ns = this.spawnSquad(sq.side, d, true, L.x, L.y, { count: sq.def.summon.n, lane: sq.lane, stance: 'assault', scripted: sq.scripted }); ns.order = sq.order; ns.noReinforce = true; this.fx.ring(L.x, L.y, 4, 40, FACTIONS[sq.def.faction].color, 0.5); } }
    }
    this.auraT -= dt; if (this.auraT <= 0) { this.auraT = 0.5; this.applyAuras(0.5); }
    // units
    for (const u of this.units) { if (!u.alive) continue; u.update(dt); if (u.alive) { this.phys.unitStep(u, dt); if (u.mode === 0 && this.propGrid.size) this.propPush(u, dt); } }
    // structs
    for (const s of this.structs) { if (!s.alive) continue; s.hitT -= dt; s.cd -= dt; if (s.gun && s.cd <= 0) { let t = null, bd = 1e9; for (const e of this.queryEnemies(s.side, s.x, s.y, s.gun.range)) { if (e.stealthed || e.fx.veil > 0) continue; const d = U.dist(s.x, s.y, e.x, e.y); if (d < bd) { bd = d; t = e; } } if (t) { s.cd = s.gun.rof; this.structFire(s, t); } else s.cd = 0.25; } }
    this.updateProjs(dt);
    this.objT -= dt; if (this.objT <= 0) { this.objT = 0.25; this.updateObjectives(0.25); }
    // hazards, warnings, pickups
    for (const hz of this.hazards) { hz.t -= dt; if (hz.vx) hz.x += hz.vx * dt; if (hz.dps) for (const u of this.queryAll(hz.x, hz.y, hz.r)) { if (u.side === hz.side || u.def.vehicle && hz.kind === 'gas' || u.def.fly && (hz.kind === 'fire' || hz.kind === 'acid')) continue; this.damage(u, hz.dps * dt, hz.dtype, hz.side >= 0 ? { side: hz.side, def: null, squad: null } : null); if (hz.slow) u.fx.slow = 0.5; if (hz.kind === 'gravity') { const dx = hz.x - u.x, dy = hz.y - u.y, d = Math.hypot(dx, dy) || 1; u.kvx = (u.kvx || 0) + dx / d * 260 * dt; u.kvy = (u.kvy || 0) + dy / d * 260 * dt; } }
      if (Math.random() < dt * 6) this.fx.part(hz.kind === 'fire' ? 'fire' : hz.kind === 'gas' || hz.kind === 'mist' || hz.kind === 'smoke' ? 'smoke' : 'goo', hz.x + U.rand(-hz.r, hz.r) * 0.7, hz.y + U.rand(-hz.r, hz.r) * 0.7, U.rand(-10, 10), U.rand(-10, 10), 2, U.rand(16, 30), hz.col, hz.kind === 'gravity' || hz.kind === 'fire', 6, 12); }
    if (this.hazards.some(h => h.t <= 0)) { this.hazards = this.hazards.filter(h => h.t > 0); this.smokes = this.hazards.filter(h => h.kind === 'smoke'); }
    for (const w of this.warnings) { w.t -= dt; if (w.t <= 0 && w.fn) { const f = w.fn; w.fn = null; f(w); } }
    this.warnings = this.warnings.filter(w => w.t > 0 || w.fn);
    for (const p of this.pickups) { p.t -= dt; const near = this.queryAll(p.x, p.y, 34).filter(u => u.side < 2); if (near.length) { const s = near[0].side; this.sides[s].req += p.v; this.fx.text(p.x, p.y, `+${p.v} SUPPLIES`, '#ffd040'); _snd('supply', p.x, p.y, 0.8); p.t = 0; this.emit({ type: 'pickup', x: p.x, y: p.y, side: s }); if (!this.sides[s].ai) this.ui.toast('Supplies recovered! +' + p.v); } }
    this.pickups = this.pickups.filter(p => p.t > 0);
    for (const k in this.weatherFx) this.weatherFx[k] = Math.max(0, this.weatherFx[k] - dt);
    if (this.weatherFx.flood > 0) for (const u of this.units) if (u.alive && !u.def.fly) { const t = this.world.type(u.x, u.y); if (t === T.SHALLOW || t === T.MUD || t === T.BRIDGE) u.fx.slow = 0.3; }
    if (!this.over) for (const e of this.events) if (this.time >= e.next) { e.next = this.time + e.every * U.rand(0.85, 1.15); this.runEvent(e.fn); }
    if (this.script && !this.over) this.script.update(dt);
    if (M.update && !this.over) M.update(this, dt);
    this.threatT -= dt; if (this.threatT <= 0) { this.threatT = 1; this.updateThreat(); }
    if (Math.random() < 0.05) { this.units = this.units.filter(u => u.alive); this.squads = this.squads.filter(s => s.alive); }
    this.fx.update(dt); this.phys.update(dt); if (this.legacy2d) this.weatherStep(dt);
    for (const p of this.props) if (p.shake > 0) p.shake -= dt;
    this.shake = Math.max(0, this.shake - dt * 18); this.flashT -= dt;
    if (sec && Math.floor(this.time) % 25 === 0 && this.time > 20) for (const i of [0, 1]) { const o = i ? 0 : 1; const r = this.sides[i].tickets / this.sides[i].maxTickets - this.sides[o].tickets / this.sides[o].maxTickets + (i === 0 ? this.front - 0.5 : 0.5 - this.front) * 0.6; if (r > 0.18) this.react(i, 'winning'); else if (r < -0.18) this.react(i, 'losing'); else if (Math.random() < 0.3) this.react(i, 'taunt'); }
    if (sec) this.checkHeavy();
  }
  onResearch(i, id) {
    if (id === 'arm') for (const u of this.units) if (u.side === i && u.alive) u.hp = u.maxHp;
    if (id === 'fort') { for (const s of this.structs) if (s.side === i && s.alive && s.kind !== 'target') { s.maxHp *= 1.4; s.hp *= 1.4; if (s.gun) s.gun = { ...s.gun, dmg: s.gun.dmg * 1.3 }; } for (const o of this.objectives) if (o.owner === i) this.fortify(o); }
  }
  fortify(o) { if (o.turret && o.turret.alive) return; const side = o.owner; const [tx, ty] = this.world.nearestWalkable(o.x + (side ? 60 : -60), o.y - 50, 0, 5); o.turret = this.addStruct({ kind: 'turret', side, x: tx, y: ty, r: 20, hp: 900, lane: o.lane, outpost: true, gun: { range: 300, dmg: 14, rof: 0.5, dtype: 'small', proj: this.lineProj(side), snd: this.lineSnd(side), acc: 0.7 }, name: 'Outpost Turret' }); this.emit({ type: 'structup', struct: o.turret, x: tx, y: ty }); }
  updateEscalation() {
    const M = this.mission || {}; if (M.noEscalation || this.over) return; const t = this.time * (this.opt.escalationRate || 1);
    const lv = t > 900 ? 3 : t > 660 ? 2 : t > 420 ? 1 : 0;
    if (lv !== this.escalation) { this.escalation = lv; this.emit({ type: 'escalation', level: lv }); this.ui.toast(['', '⚔ Attrition: both armies begin to bleed resolve. Income rises.', '⚔ Total war: resolve is draining fast. Push now!', '☠ Sudden death: the headquarters are failing.'][lv], 'event'); }
    if (lv === 3) for (const h of this.hq) if (h.alive && !h.invuln) { h.hp -= h.maxHp * 0.004; if (h.hp <= 0) { const o = this.hq[h.side ? 0 : 1]; if (o.alive && o.hp / o.maxHp < h.hp / h.maxHp) continue; this.destroyStruct(h, null); } }
  }
  propPush(u, dt) {
    const W = this.world, cx = Math.floor(u.x / CELL), cy = Math.floor(u.y / CELL);
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const p = this.propGrid.get((cy + dy) * W.W + cx + dx); if (!p || p.hp <= 0) continue; const ox = u.x - p.x, oy = u.y - p.y, od = Math.hypot(ox, oy) || 0.01, min = p.rad + u.r * 0.6; if (od >= min) continue;
      if (u.def.vehicle && p.destructible && p.hp < 1e8) { Physics.hitProp(this, p, 400, u); continue; }
      const k = (min - od); const nx = ox / od, ny = oy / od; const sgn = u.id & 1 ? 1 : -1; let px = u.x + nx * k + -ny * sgn * k * 0.5, py = u.y + ny * k + nx * sgn * k * 0.5; if (W.walkAt(px, py, 0)) { u.x = px; u.y = py; } }
  }
  checkHeavy() { for (const i of [0, 1]) { const fresh = this.squads.find(s => s.side !== i && s.side < 2 && s.alive && s.def.tier === 3 && !(s.seenBy && s.seenBy[i])); if (fresh) { fresh.seenBy = fresh.seenBy || {}; fresh.seenBy[i] = true; this.react(i, 'enemyHeavy'); } } }
  neutralThink(sq) { if (!sq.order) sq.order = { type: 'defend', x: sq.anchor[0], y: sq.anchor[1] }; if (!sq.stance) sq.stance = 'hold'; }
  applyAuras(dt) {
    for (const sq of this.squads) { sq.auraDmg = 0; sq.auraFearless = false; }
    for (const sq of this.squads) {
      if (!sq.alive) continue; const d = sq.def; if (!d.aura && !d.heal && !d.fearAura) continue; const [x, y] = sq.center();
      if (d.aura) for (const o of this.squadsNear(x, y, d.aura.r)) if (o.side === sq.side) { o.auraDmg = Math.max(o.auraDmg, d.aura.dmg || 0); if (d.aura.morale) { o.auraFearless = true; o.morale = Math.min(100, o.morale + 4 * dt); } }
      if (d.heal) for (const u of this.queryAll(x, y, d.heal.r)) if (u.side === sq.side && u.hp < u.maxHp && !u.def.vehicle) { u.hp = Math.min(u.maxHp, u.hp + d.heal.hp * dt); if (Math.random() < 0.1) this.fx.part('ecto', u.x, u.y, 0, 0, 0.8, 3, FACTIONS[d.faction].accent || '#80ff80', true, 14, 20); }
      if (d.fearAura) for (const o of this.squadsNear(x, y, d.fearAura.r)) if (o.side !== sq.side && !o.def.fearless) o.morale -= d.fearAura.v * dt;
    }
  }
  structFire(s, t) {
    const P = PROJ[s.gun.proj]; s.aim = Math.atan2(t.y - s.y, t.x - s.x); const [sx, sy, sh] = Combat.origin(s); const th = Combat.aimH(t);
    _snd(s.gun.snd, s.x, s.y, 0.5); this.fx.flash(sx, sy, 6, P.col || '#ffcc66', sh);
    const fake = { x: s.x, y: s.y, side: s.side, def: s.gun, squad: null, isStruct: true, face: 1, r: 0, aim: s.aim, mh: s.mh, struct: s };
    this.emit({ type: 'shot', unit: s, weapon: s.gun.proj, dtype: s.gun.dtype, inst: P.inst, x: sx, y: sy, h: sh, tx: t.x, ty: t.y, th, hit: true });
    if (P.inst) { this.fx.beam(sx, sy, t.x, t.y, P.col || '#fff', P.w || 2, 0.12, sh, th); this.damage(t, s.gun.dmg, s.gun.dtype, fake); return; }
    const hit = Math.random() < s.gun.acc; const tx = t.x + (hit ? 0 : U.rand(-30, 30)), ty = t.y + (hit ? 0 : U.rand(-30, 30));
    this.projs.push(Combat.mk(fake, sx, sy, sh, tx, ty, hit ? th : 0, hit ? t : null, s.gun, P, s.gun.dmg));
  }
  updateProjs(dt) {
    const W = this.world;
    for (const p of this.projs) {
      p.t += dt; const k = Math.min(1, p.t / p.dur);
      if (p.tgt && p.tgt.alive && !p.arc) { p.tx = p.tgt.x; p.ty = p.tgt.y; }
      const px = p.x, py = p.y; p.x = U.lerp(p.sx, p.tx, k); p.y = U.lerp(p.sy, p.ty, k); p.arcH = p.arc ? Math.sin(k * Math.PI) * p.arc : 0; p.h = U.lerp(p.sh, p.th, p.P.drop ? k * k : k) + p.arcH; if (p.x !== px || p.y !== py) p.rot = Math.atan2(p.y - py, p.x - px);
      if (p.P.trail === 'smoke' && Math.random() < 0.5) this.fx.part('smoke', p.x, p.y, U.rand(-8, 8), U.rand(-8, 8), 0.7, 3, '#bbb', false, p.h, 4);
      if (p.P.trail === 'fire' && Math.random() < 0.6) this.fx.part('fire', p.x, p.y, U.rand(-15, 15), U.rand(-15, 15), 0.3, 5, '#ff8a20', true, p.h, 5);
      // walls stop direct fire (garrisoned shooters and targets shoot through their own walls)
      if (!p.arc && !p.P.drop && !(p.src.def && p.src.def.fly) && k > 0.1 && k < 0.95 && TP[W.type(p.x, p.y)][3] && !(p.tgt && p.tgt.isStruct) && !(p.src.isStruct)) {
        const ds = Math.hypot(p.x - p.sx, p.y - p.sy), de = Math.hypot(p.x - p.tx, p.y - p.ty);
        if (!((p.src.garrison && ds < 75) || (p.tgt && p.tgt.garrison && de < 75))) { this.emit({ type: 'impact', x: p.x, y: p.y, h: p.h, dtype: p.d.dtype, weapon: p.type, target: 'wall' }); if (p.d.aoe) this.explode(p.x, p.y, p.d.aoe, p.dmg * 0.7, p.d.dtype, p.src, null, true); p.dead = true; continue; }
      }
      if (k >= 1) {
        p.dead = true; const d = p.d;
        if (p.tgt && p.tgt.alive) this.damage(p.tgt, p.dmg, d.dtype, p.src);
        else if (!d.aoe && !d.smoke) { this.emit({ type: 'impact', x: p.x, y: p.y, h: 0, dtype: d.dtype, weapon: p.type, target: 'ground' }); if (p.src && p.src.side !== undefined) for (const e of this.queryAll(p.x, p.y, 34)) if (e.side !== p.src.side) e.supp = Math.min(150, e.supp + (d.suppress || 4)); }
        if (d.smoke) { this.hazards.push({ kind: 'smoke', x: p.x, y: p.y, r: 85, t: 10, max: 10, side: p.side, col: '#c8c8c8' }); this.smokes = this.hazards.filter(h => h.kind === 'smoke'); this.emit({ type: 'smoke', x: p.x, y: p.y, r: 85, dur: 10 }); }
        if (d.aoe) {
          const col = d.dtype === 'acid' ? '#80ff40' : d.dtype === 'plasma' ? '#40ffd0' : d.dtype === 'psychic' ? '#d080ff' : '#ffaa40';
          this.fx.explosion(p.x, p.y, Math.min(60, d.aoe * 0.7), col); this.emit({ type: 'explosion', x: p.x, y: p.y, r: d.aoe, dtype: d.dtype, col, weapon: p.type });
          _snd(d.dtype === 'acid' ? 'splat' : p.P.spin ? 'grenade' : 'explosion', p.x, p.y, Math.min(0.8, d.aoe / 60)); this.world.decal(d.dtype === 'acid' ? 'goo' : 'scorch', p.x, p.y, d.aoe * 0.5, 0.45, '#5a8a20');
          const ff = d.aoe >= 30 && (d.dtype === 'blast' || d.dtype === 'fire') && p.src && p.src.squad;
          this.splash(p.x, p.y, d.aoe, p.dmg * 0.7, d.dtype, p.src, p.tgt, d.suppress, ff);
          if (d.flush) for (const e of this.queryAll(p.x, p.y, d.aoe + 20)) if (e.side !== p.side) e.fx.flush = 3;
          if (d.burn) this.hazards.push({ kind: 'fire', x: p.x, y: p.y, r: 58, t: 7, max: 7, side: p.side, dps: 14, dtype: 'fire', col: '#ff8a20' });
        }
        if (p.tgt && p.tgt.isStruct) _snd('hitmetal', p.x, p.y, 0.3); else if (p.tgt) _snd(p.tgt.def && (p.tgt.def.vehicle || p.tgt.def.armor === 'heavy') ? 'hitmetal' : 'hitflesh', p.x, p.y, 0.15);
        if (!p.tgt || d.aoe) { const cx = Math.floor(p.x / CELL), cy = Math.floor(p.y / CELL); const pr = this.propGrid.get(cy * W.W + cx); if (pr && pr.destructible && pr.hp > 0) Physics.hitProp(this, pr, p.dmg * 0.5, p.src); }
      }
    }
    this.projs = this.projs.filter(p => !p.dead);
  }
  updateObjectives(dt) {
    for (const o of this.objectives) {
      let n0 = 0, n1 = 0, n2 = 0; for (const u of this.queryAll(o.x, o.y, o.r)) { if (u.def.fly && u.def.vehicle) continue; if (u.side === 0) n0++; else if (u.side === 1) n1++; else n2++; }
      o.contested = n0 > 0 && n1 > 0; if (o.owner >= 0 && !o.contested) o.heldT += dt; o.flash = Math.max(0, o.flash - dt);
      if (o.locked) continue;
      const net = n2 ? 0 : n0 - n1; if (!net) continue;
      o.prog = U.clamp(o.prog + Math.sign(net) * dt * 0.11 * Math.min(3, Math.abs(net)) ** 0.6, -1, 1);
      if (o.owner !== -1 && Math.sign(o.prog) !== (o.owner === 0 ? 1 : -1) && o.prog !== 0) { const lost = o.owner; o.owner = -1; o.heldT = 0; this.sides[lost].cp = Math.min(100, this.sides[lost].cp + 8); this.react(lost, 'objLost'); this.emit({ type: 'lost', obj: o, side: lost, x: o.x, y: o.y }); if (!this.sides[lost].ai) { _snd('lost'); this.ui.toast(`${o.name} lost!`); } this.ui.dirty = true; }
      if (Math.abs(o.prog) >= 1 && o.owner === -1) { o.owner = o.prog > 0 ? 0 : 1; o.flash = 1; o.heldT = 0; this.react(o.owner, 'objTaken'); _snd('capture', o.x, o.y, 0.8); this.fx.ring(o.x, o.y, 10, o.r * 1.3, SIDE_COL[o.owner], 0.8); this.emit({ type: 'capture', obj: o, side: o.owner, x: o.x, y: o.y }); if (!this.sides[o.owner].ai) this.ui.toast(`${o.name} captured!`); this.ui.dirty = true; for (const s of this.squadsNear(o.x, o.y, o.r)) if (s.side === o.owner) s.addXp(20); if (this.sides[o.owner].done.fort) this.fortify(o); }
    }
  }
  updateThreat() {
    const W = this.world, TW = W.TW, TH = W.TH, Q = CELL * 4;
    for (const s of [0, 1, 2]) W.threat[s].fill(0);
    for (const u of this.units) {
      if (!u.alive) continue; const d = u.def; const dps = d.dmg / d.rof * (d.squad > 1 ? 1 : 1.5); const rr = Math.ceil((d.range + 40) / Q); const cx = (u.x / Q) | 0, cy = (u.y / Q) | 0;
      for (let y = Math.max(0, cy - rr); y <= Math.min(TH - 1, cy + rr); y++) for (let x = Math.max(0, cx - rr); x <= Math.min(TW - 1, cx + rr); x++) { if ((x - cx) ** 2 + (y - cy) ** 2 > rr * rr) continue; for (const s of [0, 1, 2]) if (s !== u.side) W.threat[s][y * TW + x] += dps * 0.05; }
    }
    for (const st of this.structs) { if (!st.alive || !st.gun) continue; const rr = Math.ceil(st.gun.range / Q), cx = (st.x / Q) | 0, cy = (st.y / Q) | 0; for (let y = Math.max(0, cy - rr); y <= Math.min(TH - 1, cy + rr); y++) for (let x = Math.max(0, cx - rr); x <= Math.min(TW - 1, cx + rr); x++) { if ((x - cx) ** 2 + (y - cy) ** 2 > rr * rr) continue; for (const s of [0, 1]) if (s !== st.side) W.threat[s][y * TW + x] += 1.2; } }
  }
  react(side, key, force) {
    if (!(side >= 0 && side <= 1) || !this.ui) return; const now = this.time; const last = this.reactT[side][key] || -99; const gap = { kills: 14, losses: 16, objTaken: 6, objLost: 6, power: 10, hqHit: 25, winning: 40, losing: 40, taunt: 30, enemyHeavy: 30, spawnHero: 10 }[key] || 15;
    if (!force && now - last < gap) return; this.reactT[side][key] = now; this.ui.react(side, key);
  }
  end(winner, reason) { if (this.over) return; this.over = true; this.winner = winner; this.overReason = reason; this.overT = 0; if (winner === 0 && this.script) for (const o of this.script.objectives) if (o.state === 'active' && !o.optional) this.script.setObjective(o.id, 'done'); this.emit({ type: 'gameover', winner, reason }); for (const i of [0, 1]) this.react(i, i === winner ? 'victory' : 'defeat', true); _fpsExit(); if (typeof setTimeout !== 'undefined' && this.ui.endScreen && !this.opt.headless) setTimeout(() => this.ui.endScreen(this), 3500); }
  // ---------- weather ----------
  makeWeather(kind) { const n = this.legacy2d ? ({ rain: 260, snow: 220, ash: 140, embers: 90, fireflies: 50, dust: 160 }[kind] || 0) : 0; const P = []; for (let i = 0; i < n; i++) P.push({ x: Math.random(), y: Math.random(), s: Math.random(), p: Math.random() * 7 }); return { kind, P }; }
  weatherStep(dt) { const w = this.weather; const k = w.kind; const wind = (this.weatherFx.blizzard || this.weatherFx.sandstorm) ? 3 : 1; for (const p of w.P) { if (k === 'rain') { p.y += dt * (1.6 + p.s); p.x += dt * 0.15; } else if (k === 'snow') { p.y += dt * (0.08 + p.s * 0.06) * wind; p.x += dt * (Math.sin(this.time + p.p) * 0.02 + 0.03 * wind); } else if (k === 'ash' || k === 'dust') { p.y += dt * 0.03; p.x += dt * (0.04 + p.s * 0.05) * wind; } else if (k === 'embers') { p.y -= dt * (0.05 + p.s * 0.06); p.x += Math.sin(this.time * 2 + p.p) * dt * 0.02; } else if (k === 'fireflies') { p.x += Math.sin(this.time * 0.7 + p.p) * dt * 0.01; p.y += Math.cos(this.time * 0.9 + p.p) * dt * 0.01; } p.x = (p.x + 1) % 1; p.y = (p.y + 1) % 1; } }
  // ---------- camera ----------
  updateCamera(rdt, input) {
    if (!this.canvas || !this.legacy2d) return; const c = this.cam, cw = this.canvas.width, ch = this.canvas.height;
    if (this.director && !(typeof FPS !== 'undefined' && FPS.active)) {
      this.dirT -= rdt; if (this.dirT <= 0) { this.dirT = 5; let best = null, bs = 0; for (const h of this.hot) { if (this.time - h.t > 8) continue; let s = 0; for (const o of this.hot) if (this.time - o.t < 8 && U.dist(h.x, h.y, o.x, o.y) < 300) s += o.w; if (s > bs) { bs = s; best = h; } } if (best) { c.tx = best.x; c.ty = best.y; c.tz = 1.5; } }
      if (c.tx !== null && !input.manual) { c.x += (c.tx - c.x) * Math.min(1, rdt * 0.8); c.y += (c.ty - c.y) * Math.min(1, rdt * 0.8); c.zoom += ((c.tz || 1) - c.zoom) * Math.min(1, rdt * 0.5); }
    }
    const vw = cw / c.zoom / 2, vh = ch / c.zoom / 2; c.x = U.clamp(c.x, Math.min(vw, this.world.pw / 2), Math.max(this.world.pw - vw, this.world.pw / 2)); c.y = U.clamp(c.y, Math.min(vh - 60, this.world.ph / 2), Math.max(this.world.ph - vh + 140, this.world.ph / 2));
    if (typeof Audio !== 'undefined' && Audio.setListener) Audio.setListener(c.x, c.y, cw / c.zoom, c.zoom);
  }
  screenToWorld(sx, sy) { const c = this.cam; return [(sx - this.canvas.width / 2) / c.zoom + c.x, (sy - this.canvas.height / 2) / c.zoom + c.y]; }
  // ---------- render ----------
  render() {
    const c = this.ctx, cw = this.canvas.width, ch = this.canvas.height; const cam = this.cam;
    if (FPS.active) { FPS.render(c, cw, ch); this.renderWeatherScreen(c, cw, ch, true); return; }
    c.setTransform(1, 0, 0, 1, 0, 0); c.fillStyle = '#0a0a0c'; c.fillRect(0, 0, cw, ch);
    const sx = this.shake ? U.rand(-this.shake, this.shake) : 0, sy = this.shake ? U.rand(-this.shake, this.shake) : 0;
    c.setTransform(cam.zoom, 0, 0, cam.zoom, cw / 2 - cam.x * cam.zoom + sx, ch / 2 - cam.y * cam.zoom + sy);
    const vx0 = cam.x - cw / 2 / cam.zoom - 80, vy0 = cam.y - ch / 2 / cam.zoom - 120, vx1 = cam.x + cw / 2 / cam.zoom + 80, vy1 = cam.y + ch / 2 / cam.zoom + 160;
    const inView = (x, y) => x > vx0 && x < vx1 && y > vy0 && y < vy1;
    // ground
    const gx0 = Math.max(0, vx0), gy0 = Math.max(0, vy0), gx1 = Math.min(this.world.pw, vx1), gy1 = Math.min(this.world.ph, vy1);
    c.imageSmoothingEnabled = true; c.drawImage(this.world.ground, gx0, gy0, gx1 - gx0, gy1 - gy0, gx0, gy0, gx1 - gx0, gy1 - gy0);
    this.renderOverlays(c);
    // objectives (ground layer)
    for (const o of this.objectives) this.drawObjective(c, o);
    for (const p of this.pickups) { const b = Math.sin(this.time * 4) * 2; c.fillStyle = 'rgba(0,0,0,0.3)'; c.beginPath(); c.ellipse(p.x, p.y + 2, 14, 6, 0, 0, 7); c.fill(); c.fillStyle = '#8a6a30'; c.fillRect(p.x - 10, p.y - 18 + b, 20, 16); c.strokeStyle = '#ffd040'; c.lineWidth = 2; c.strokeRect(p.x - 10, p.y - 18 + b, 20, 16); Art.glowDot(c, p.x, p.y - 26 + b, 6, '#ffd040', 0.8); }
    // hazards ground glow
    for (const hz of this.hazards) { const a = Math.min(1, hz.t / 2) * 0.35; const g = c.createRadialGradient(hz.x, hz.y, 0, hz.x, hz.y, hz.r); g.addColorStop(0, U.rgba(hz.col, a)); g.addColorStop(1, U.rgba(hz.col, 0)); c.fillStyle = g; c.beginPath(); c.ellipse(hz.x, hz.y, hz.r, hz.r * 0.7, 0, 0, 7); c.fill(); if (hz.kind === 'gravity') { c.strokeStyle = U.rgba(hz.col, 0.5); c.lineWidth = 2; for (let i = 0; i < 3; i++) { const rr = hz.r * ((1 - ((this.time * 0.6 + i / 3) % 1))); c.beginPath(); c.ellipse(hz.x, hz.y, rr, rr * 0.6, 0, 0, 7); c.stroke(); } } }
    // warnings
    for (const w of this.warnings) { const t = 1 - w.t / w.max; c.strokeStyle = U.rgba(w.col, 0.4 + t * 0.5); c.lineWidth = 2; c.setLineDash([8, 6]); c.beginPath(); c.ellipse(w.x, w.y, w.r, w.r * 0.6, 0, 0, 7); c.stroke(); c.setLineDash([]); c.fillStyle = U.rgba(w.col, t * 0.25); c.beginPath(); c.ellipse(w.x, w.y, w.r * t, w.r * 0.6 * t, 0, 0, 7); c.fill(); }
    // flat physics bodies (resting corpses, debris)
    this.phys.draw(c, 'flat');
    this.fx.drawUnder(c);
    // selection rings
    if (this.selected && this.selected.alive) { for (const u of this.selected.units) if (u.alive) { c.strokeStyle = '#ffe060'; c.lineWidth = 1.5; c.beginPath(); c.ellipse(u.x, u.y, u.r + 4, (u.r + 4) * 0.5, 0, 0, 7); c.stroke(); } if (this.selected.order) { const [x, y] = this.selected.center(); c.strokeStyle = 'rgba(255,224,96,0.35)'; c.setLineDash([4, 6]); c.beginPath(); c.moveTo(x, y); c.lineTo(this.selected.order.x, this.selected.order.y); c.stroke(); c.setLineDash([]); } }
    // y-sorted
    const L = [];
    for (const u of this.units) if (u.alive && inView(u.x, u.y)) L.push({ y: u.y + (u.z || 0) * 0.01 + (u.def.fly ? 30 : 0), u });
    for (const p of this.props) if ((p.hp > 0 || !p.destructible) && inView(p.x, p.y)) L.push({ y: p.y, p });
    for (const s of this.structs) if (s.alive && inView(s.x, s.y)) L.push({ y: s.y, s });
    for (const b of this.phys.bodies) if (!b.rest && b.z >= 2 && b.kind === 'corpse' && inView(b.x, b.y)) L.push({ y: b.y, b });
    L.sort((a, b) => a.y - b.y);
    // shadows pass
    for (const e of L) if (e.u) { const u = e.u, S = u.spr; const rr = Math.max(u.r, S.w * 0.22); c.fillStyle = 'rgba(0,0,0,0.32)'; c.beginPath(); c.ellipse(u.x + 3, u.y + 1, rr, rr * 0.38, 0, 0, 7); c.fill(); if (!u.def.fly || u.def.vehicle) { c.strokeStyle = U.rgba(SIDE_COL[u.side], 0.55); c.lineWidth = 1.2; c.beginPath(); c.ellipse(u.x, u.y, rr * 0.85, rr * 0.32, 0, 0, 7); c.stroke(); } }
    for (const e of L) {
      if (e.u) this.drawUnit(c, e.u);
      else if (e.p) { const p = e.p, s = p.spr; const jx = p.shake > 0 ? U.rand(-2, 2) : 0; c.drawImage(s.img, p.x - s.ox + jx, p.y - s.oy, s.w, s.h); }
      else if (e.s) this.drawStruct(c, e.s);
      else if (e.b) { c.globalAlpha = 1; this.phys.drawCorpse(c, e.b); }
    }
    this.phys.draw(c, 'air');
    // projectiles
    this.drawProjs(c);
    this.fx.drawOver(c, this.time);
    // hp bars & labels
    if (cam.zoom > 0.7) for (const e of L) if (e.u) { const u = e.u; if (u.hp < u.maxHp || u.squad === this.selected) { const w = Math.max(14, u.spr.w * 0.35), top = u.y - (u.kz || 0) - u.spr.oy * u.spr.s * 0.95 - 6; c.fillStyle = 'rgba(0,0,0,0.6)'; c.fillRect(u.x - w / 2 - 1, top - 1, w + 2, 4); c.fillStyle = u.side === 2 ? '#c0c0c0' : u.side === 0 ? '#60d070' : '#e05040'; c.fillRect(u.x - w / 2, top, w * U.clamp(u.hp / u.maxHp, 0, 1), 2); if (u.maxShield) { c.fillStyle = '#60c0ff'; c.fillRect(u.x - w / 2, top - 2, w * u.shield / u.maxShield, 1.5); } } if (u.squad.broken && u === u.squad.leader) { c.fillStyle = '#ff6040'; c.font = 'bold 9px Oswald,sans-serif'; c.textAlign = 'center'; c.fillText('BROKEN', u.x, u.y - u.spr.h - 6); } }
    for (const s of this.structs) if (s.alive) { const w = s.kind === 'hq' ? 120 : 44; const top = s.y - s.spr.oy - 10; c.fillStyle = 'rgba(0,0,0,0.6)'; c.fillRect(s.x - w / 2 - 1, top - 1, w + 2, 6); c.fillStyle = SIDE_COL[s.side]; c.fillRect(s.x - w / 2, top, w * s.hp / s.maxHp, 4); }
    // lighting & weather
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.fillStyle = this.world.biome.tint; c.fillRect(0, 0, cw, ch);
    this.renderWeatherScreen(c, cw, ch, false);
    const vg = c.createRadialGradient(cw / 2, ch / 2, Math.min(cw, ch) * 0.45, cw / 2, ch / 2, Math.max(cw, ch) * 0.75); vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.45)'); c.fillStyle = vg; c.fillRect(0, 0, cw, ch);
    if (this.flashT > 0) { c.fillStyle = `rgba(220,235,255,${this.flashT * 2})`; c.fillRect(0, 0, cw, ch); }
  }
  renderOverlays(c) {
    const t = this.time;
    for (const f of this.world.overlays) {
      c.save(); c.globalCompositeOperation = 'lighter'; c.lineCap = 'round'; c.lineJoin = 'round';
      this.world.strokePts(c, f.pts);
      if (f.k === 'lava') { c.strokeStyle = `rgba(255,${120 + Math.sin(t * 2) * 30 | 0},30,${0.18 + Math.sin(t * 1.3) * 0.06})`; c.lineWidth = f.w * 0.8; c.stroke(); c.setLineDash([30, 50]); c.lineDashOffset = -t * 20; c.strokeStyle = 'rgba(255,220,100,0.25)'; c.lineWidth = f.w * 0.15; c.stroke(); }
      else if (f.k === 'river') { c.setLineDash([12, 40]); c.lineDashOffset = -t * 30; c.strokeStyle = 'rgba(200,230,255,0.08)'; c.lineWidth = f.w * 0.6; c.stroke(); }
      else if (f.k === 'void') { c.strokeStyle = `rgba(160,60,255,${0.1 + Math.sin(t) * 0.05})`; c.lineWidth = f.w * 0.7; c.stroke(); }
      c.restore();
    }
    if (this.weatherFx.flood > 0) { c.save(); c.globalAlpha = Math.min(1, this.weatherFx.flood / 3) * 0.3; for (const f of this.map.features) if (f.k === 'river') { this.world.strokePts(c, f.pts); c.strokeStyle = this.world.biome.water; c.lineWidth = f.w + 70; c.lineCap = 'round'; c.stroke(); } c.restore(); }
  }
  drawObjective(c, o) {
    const col = o.owner === -1 ? '#d8d8d8' : SIDE_COL[o.owner]; const pcol = o.prog > 0 ? SIDE_COL[0] : SIDE_COL[1];
    c.fillStyle = U.rgba(col, 0.08 + o.flash * 0.2); c.beginPath(); c.ellipse(o.x, o.y, o.r, o.r * 0.62, 0, 0, 7); c.fill();
    c.strokeStyle = U.rgba(col, 0.5); c.lineWidth = 2; c.setLineDash([10, 8]); c.lineDashOffset = -this.time * 8; c.beginPath(); c.ellipse(o.x, o.y, o.r, o.r * 0.62, 0, 0, 7); c.stroke(); c.setLineDash([]);
    if (o.prog) { c.strokeStyle = pcol; c.lineWidth = 4; c.beginPath(); c.ellipse(o.x, o.y, o.r, o.r * 0.62, 0, -Math.PI / 2, -Math.PI / 2 + Math.abs(o.prog) * Math.PI * 2); c.stroke(); }
    // flag pole
    c.fillStyle = '#2a2a2a'; c.fillRect(o.x - 1.5, o.y - 62, 3, 62); const wave = Math.sin(this.time * 4 + o.id) * 3;
    c.fillStyle = col; c.beginPath(); c.moveTo(o.x + 1.5, o.y - 62); c.quadraticCurveTo(o.x + 14, o.y - 60 + wave, o.x + 28, o.y - 56); c.lineTo(o.x + 28, o.y - 42); c.quadraticCurveTo(o.x + 14, o.y - 46 + wave, o.x + 1.5, o.y - 48); c.fill();
    if (o.owner >= 0) { const em = Art.emblem(this.sides[o.owner].faction, 32); c.drawImage(em, o.x + 7, o.y - 59, 14, 14); }
    c.font = 'bold 12px Oswald,sans-serif'; c.textAlign = 'center'; c.fillStyle = 'rgba(0,0,0,0.6)'; c.fillText(o.name.toUpperCase(), o.x + 1, o.y + o.r * 0.62 + 15); c.fillStyle = o.contested ? '#ffd040' : '#e8e2d0'; c.fillText(o.name.toUpperCase() + (o.contested ? ' ⚔' : ''), o.x, o.y + o.r * 0.62 + 14);
  }
  drawUnit(c, u) {
    const S = u.spr; const z = (u.kz || 0) + (u.def.fly ? Math.sin(this.time * 2.4 + u.id) * 2 : 0); // sprite already includes hover height
    let alpha = 1; if (u.stealthed) alpha = u.side === this.viewSide() ? 0.45 : 0.18; if (u.fx.veil > 0) alpha *= 0.7;
    if (u.def.faction === 'spirit') alpha *= 0.88 + Math.sin(this.time * 3 + u.id) * 0.08;
    Sprites.draw(c, S, u.frame(), u.x, u.y - z, u.face, alpha);
    if (u.hitT > 0) { c.save(); c.globalCompositeOperation = 'lighter'; c.globalAlpha = u.hitT * 4 * alpha; Sprites.draw(c, S, u.frame(), u.x, u.y - z, u.face, 1); c.restore(); }
    if (u.fx.charmed > 0) { c.fillStyle = '#ff60a0'; c.font = '10px sans-serif'; c.textAlign = 'center'; c.fillText('♥', u.x, u.y - S.h * 0.9 - z); }
    if (u.fx.rally > 0 || u.fx.frenzy > 0) Art.glowDot(c, u.x, u.y - S.h * 0.5 - z, u.r * 1.5, u.fx.frenzy > 0 ? '#ff6020' : '#ffd040', 0.25);
    if (u.fx.poison > 0) Art.glowDot(c, u.x, u.y - S.h * 0.4 - z, u.r, '#80ff40', 0.2);
    if (u.def.shield && u.shield > 0 && u.lastHit && this.time - u.lastHit < 0.5) { c.strokeStyle = U.rgba('#80d0ff', 0.5); c.lineWidth = 1.5; c.beginPath(); c.ellipse(u.x, u.y - S.h * 0.4 - z, S.w * 0.35, S.h * 0.5, 0, 0, 7); c.stroke(); }
    if (u.squad.rank > 0 && u === u.squad.leader && this.cam.zoom > 0.8) { c.fillStyle = '#ffd040'; c.font = 'bold 8px sans-serif'; c.textAlign = 'center'; c.fillText('★'.repeat(u.squad.rank), u.x, u.y + 10); }
  }
  viewSide() { return this.opt.aivai ? -1 : 0; }
  drawStruct(c, s) {
    const sp = s.spr, k = s.scale || 1; c.fillStyle = 'rgba(0,0,0,0.35)'; c.beginPath(); c.ellipse(s.x + 6, s.y + 2, s.r * 1.2, s.r * 0.45, 0, 0, 7); c.fill();
    c.drawImage(sp.img, s.x - sp.ox * k, s.y - sp.oy * k, sp.w * k, sp.h * k);
    if (s.hitT > 0) { c.save(); c.globalCompositeOperation = 'lighter'; c.globalAlpha = s.hitT * 2; c.drawImage(sp.img, s.x - sp.ox * k, s.y - sp.oy * k, sp.w * k, sp.h * k); c.restore(); }
    if (s.hp / s.maxHp < 0.5 && Math.random() < 0.3) this.fx.part('smoke', s.x + U.rand(-s.r, s.r) * 0.5, s.y - U.rand(20, 60), U.rand(-5, 5), -20, 2, 10, '#333');
    if (s.hp / s.maxHp < 0.25 && Math.random() < 0.3) this.fx.part('fire', s.x + U.rand(-s.r, s.r) * 0.5, s.y - U.rand(20, 50), 0, -30, 0.5, 6, '#ff8a20', true);
  }
  drawProjs(c) {
    c.save(); c.globalCompositeOperation = 'lighter'; c.lineCap = 'round';
    for (const p of this.projs) {
      const P = p.P, x = p.x, y = p.y - (p.arcH || 0);
      if (P.arc) { c.fillStyle = 'rgba(0,0,0,0.25)'; c.globalCompositeOperation = 'source-over'; c.beginPath(); c.ellipse(p.x, p.y + 6, P.size, P.size * 0.4, 0, 0, 7); c.fill(); c.globalCompositeOperation = 'lighter'; }
      if (P.len) { const a = p.rot, L = P.len; c.strokeStyle = U.rgba(P.col, 0.45); c.lineWidth = P.w * 2.4; c.beginPath(); c.moveTo(x - Math.cos(a) * L, y - Math.sin(a) * L); c.lineTo(x, y); c.stroke(); c.strokeStyle = '#ffffff'; c.lineWidth = P.w * 0.6; c.beginPath(); c.moveTo(x - Math.cos(a) * L * 0.5, y - Math.sin(a) * L * 0.5); c.lineTo(x, y); c.stroke(); }
      else if (P.rock) { c.globalCompositeOperation = 'source-over'; c.fillStyle = P.col; c.beginPath(); c.arc(x, y, P.size, 0, 7); c.fill(); c.globalCompositeOperation = 'lighter'; }
      else if (P.disc) { c.save(); c.translate(x, y); c.rotate(this.time * 30); c.strokeStyle = P.col; c.lineWidth = 1.5; c.beginPath(); for (let i = 0; i < 3; i++) { const a = i * 2.09; c.moveTo(0, 0); c.lineTo(Math.cos(a) * 5, Math.sin(a) * 5); } c.stroke(); c.restore(); }
      else { const r = (P.size || 3) * 2.2; const g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, '#ffffff'); g.addColorStop(0.3, P.col); g.addColorStop(1, U.rgba(P.col, 0)); c.fillStyle = g; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); }
    }
    c.restore();
  }
  renderWeatherScreen(c, cw, ch, fps) {
    const w = this.weather, k = w.kind; c.save();
    for (const p of w.P) { const x = p.x * cw, y = p.y * ch;
      if (k === 'rain') { c.strokeStyle = 'rgba(180,200,230,0.35)'; c.lineWidth = 1; c.beginPath(); c.moveTo(x, y); c.lineTo(x - 3, y - 14 - p.s * 6); c.stroke(); }
      else if (k === 'snow') { c.fillStyle = 'rgba(255,255,255,0.8)'; c.beginPath(); c.arc(x, y, 1 + p.s * 2, 0, 7); c.fill(); }
      else if (k === 'ash') { c.fillStyle = 'rgba(120,120,120,0.5)'; c.fillRect(x, y, 2, 2); }
      else if (k === 'dust') { c.fillStyle = 'rgba(200,170,120,0.35)'; c.fillRect(x, y, 2 + p.s * 2, 1); }
      else if (k === 'embers') { Art.glowDot(c, x, y, 2 + p.s * 2, '#ff8a30', 0.6 + Math.sin(this.time * 5 + p.p) * 0.3); }
      else if (k === 'fireflies') { Art.glowDot(c, x, y, 3, '#d0ff80', 0.4 + Math.sin(this.time * 3 + p.p) * 0.4); }
    }
    if (this.weatherFx.blizzard > 0) { const a = Math.min(1, this.weatherFx.blizzard / 3, (28 - this.weatherFx.blizzard) / 3 + 0.01) * 0.45; c.fillStyle = `rgba(230,240,255,${a})`; c.fillRect(0, 0, cw, ch); }
    if (this.weatherFx.sandstorm > 0) { const a = Math.min(1, this.weatherFx.sandstorm / 3, (28 - this.weatherFx.sandstorm) / 3 + 0.01) * 0.45; c.fillStyle = `rgba(190,140,70,${a})`; c.fillRect(0, 0, cw, ch); }
    c.restore();
  }
}
