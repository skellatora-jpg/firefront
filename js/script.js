// ---------- Mission scripting: data-driven triggers, conditions, actions, phased objectives ----------
'use strict';
const SPEAKERS = {
  varn: { name: 'Colonel Ilsa Varn', portrait: 'human' }, voss: { name: 'Sergeant Dane Voss', portrait: 'human', variant: 'sergeant' }, magos: { name: 'Magos Ferrik', portrait: 'human', variant: 'tech' },
  pilot: { name: 'Vulture Two-One', portrait: 'human', variant: 'pilot' }, hale: { name: 'Captain Mara Hale', portrait: 'human', variant: 'captain' }
};
class MissionScript {
  constructor(g, M) {
    this.g = g; this.M = M; const S = M.script || {};
    this.vars = { ...(S.vars || {}) }; this.timers = {}; this.queue = []; this.tags = {}; this.structTags = {}; this.dialogue = []; this.phase = ''; this.evalT = 0; this.held = {}; this.sayT = 0;
    this.objectives = (M.objectives || []).map(o => ({ id: o.id, text: o.text, optional: !!o.optional, state: o.hidden ? 'hidden' : 'active', progress: '', track: o.track || null }));
    this.triggers = (S.triggers || []).map((t, i) => ({ id: t.id || 't' + i, when: t.when ? (Array.isArray(t.when) ? t.when : [t.when]) : [], do: t.do || [], on: t.on !== false, repeat: !!t.repeat, every: t.every || 1, next: 0, fired: 0 }));
    for (const s of g.structs) if (s.tag) (this.structTags[s.tag] = this.structTags[s.tag] || []).push(s);
    this.run(S.start || []);
  }
  // ----- helpers -----
  obj(ref) { const g = this.g; if (typeof ref === 'number') return g.objectives[ref]; return g.objectives.find(o => o.name === ref) || null; }
  pos(a) { if (a.at) return a.at; if (a.atObj !== undefined) { const o = this.obj(a.atObj); return [o.x + (a.dx || 0), o.y + (a.dy || 0)]; } if (a.atHq !== undefined) { const h = this.g.hq[a.atHq]; return [h.x + (a.atHq ? -140 : 140) + (a.dx || 0), h.y + (a.dy || 0)]; } if (a.edge) { const W = this.g.world; const y = a.y !== undefined ? a.y : W.ph / 2; return a.edge === 'e' ? [W.pw - 60, y] : a.edge === 'w' ? [60, y] : a.edge === 'n' ? [a.x, 60] : [a.x, W.ph - 60]; } return [a.x, a.y]; }
  tagged(tag) { return (this.tags[tag] || []).filter(s => s.alive); }
  speaker(who) { const g = this.g; if (SPEAKERS[who]) return SPEAKERS[who]; if (who === 'enemy') { const f = g.sides[1].faction; return { name: FACTIONS[f].leader.name, portrait: f, enemy: true }; } if (FACTIONS[who]) return { name: FACTIONS[who].leader.name, portrait: who, enemy: true }; return { name: who, portrait: 'human' }; }
  setObjective(id, state, text) { const o = this.objectives.find(q => q.id === id); if (!o) return; if (text) o.text = text; if (state && o.state !== state) { o.state = state; this.g.emit({ type: 'objective', id, text: o.text, state, optional: o.optional }); if (state === 'done') this.g.ui.toast((o.optional ? 'Bonus objective complete: ' : 'Objective complete: ') + o.text, 'objective'); if (state === 'failed') this.g.ui.toast('Objective failed: ' + o.text, 'objective'); if (state === 'active') this.g.ui.toast('New objective: ' + o.text, 'objective'); this.g.ui.dirty = true; } }
  onSquadDead(sq) { if (sq.tag) this.vars['dead:' + sq.tag] = (this.vars['dead:' + sq.tag] || 0) + 1; }
  onStructDead(s) { if (s.tag) this.vars['sdead:' + s.tag] = (this.vars['sdead:' + s.tag] || 0) + 1; }
  // ----- conditions -----
  test(c) {
    const g = this.g, V = this.vars;
    switch (c.c) {
      case 'time': return g.time >= c.t;
      case 'timer': return this.timers[c.id] !== undefined && g.time - this.timers[c.id] >= c.t;
      case 'area': { const [x, y] = this.pos(c); let n = 0; for (const u of g.queryAll(x, y, c.r || 120)) { if (c.side !== undefined && u.side !== c.side) continue; if (c.tag && u.squad.tag !== c.tag) continue; if (c.notTag && u.squad.tag === c.notTag) continue; if (c.kind === 'vehicle' && !u.def.vehicle) continue; if (c.kind === 'hero' && !u.def.hero) continue; if (c.kind === 'infantry' && (u.def.vehicle || u.def.fly)) continue; n++; } return c.max !== undefined ? n <= c.max : n >= (c.min || 1); }
      case 'dead': return this.tags[c.tag] !== undefined && this.tagged(c.tag).length === 0;
      case 'alive': return this.tagged(c.tag).length >= (c.min || 1);
      case 'structDead': { const l = this.structTags[c.tag] || []; return l.length > 0 && l.filter(s => s.alive).length <= (c.left || 0); }
      case 'structHp': { const l = (this.structTags[c.tag] || []).filter(s => s.alive); if (c.hq !== undefined) { const h = g.hq[c.hq]; return h.hp / h.maxHp < c.below; } return l.length > 0 && l.every(s => s.hp / s.maxHp < c.below); }
      case 'tagHp': { const l = this.tagged(c.tag); if (!l.length) return false; let h = 0; for (const s of l) h += s.hpFrac(); return h / l.length < c.below; }
      case 'own': { const o = this.obj(c.obj); return !!o && o.owner === (c.side === undefined ? 0 : c.side); }
      case 'notOwn': { const o = this.obj(c.obj); return !!o && o.owner !== (c.side === undefined ? 0 : c.side); }
      case 'ownCount': { let n = 0; for (const o of g.objectives) if (o.owner === (c.side || 0)) n++; return c.max !== undefined ? n <= c.max : n >= c.min; }
      case 'held': { const o = this.obj(c.obj); return (this.held[o.id + ':' + (c.side || 0)] || 0) >= c.t; }
      case 'tickets': return g.sides[c.side].tickets / g.sides[c.side].maxTickets < c.below;
      case 'var': { const v = V[c.id] || 0; switch (c.op || '>=') { case '>=': return v >= c.v; case '<=': return v <= c.v; case '==': return v === c.v; case '!=': return v !== c.v; case '>': return v > c.v; case '<': return v < c.v; } return false; }
      case 'squads': { let n = 0; for (const s of g.squads) if (s.alive && s.side === c.side && (!c.tag || s.tag === c.tag)) n++; return c.max !== undefined ? n <= c.max : n >= c.min; }
      case 'kills': return g.sides[c.side || 0].kills >= c.min;
      case 'objective': { const o = this.objectives.find(q => q.id === c.id); return !!o && o.state === c.state; }
      case 'phase': return this.phase === c.name;
      case 'not': return !this.test(c.of);
      case 'any': return c.of.some(q => this.test(q));
      case 'all': return c.of.every(q => this.test(q));
      case 'chance': return Math.random() < c.p;
    }
    return false;
  }
  // ----- actions -----
  run(list) { for (const a of list) { if (this.g.over && a.a !== 'say') break; this.act(a); } }
  act(a) {
    const g = this.g, V = this.vars;
    switch (a.a) {
      case 'spawn': {
        const side = a.side === undefined ? 1 : a.side; const fac = a.faction || g.sides[side].faction; const [x, y] = this.pos(a); const out = [];
        (a.units || []).forEach((id, i) => { const d = unitDef(fac, id); if (!d) return; const [sx, sy] = g.world.nearestWalkable(x + ((i % 3) - 1) * 46 + U.rand(-10, 10), y + (Math.floor(i / 3) - 0.5) * 50 + U.rand(-10, 10), d.fly ? 1 : 0, 8);
          const sq = g.spawnSquad(side, d, true, sx, sy, { tag: a.tag, stance: a.stance || (a.order && a.order.type === 'defend' ? 'hold' : 'assault'), lane: a.lane, rank: a.rank || 0, count: a.count, scripted: a.scripted !== false });
          if (a.noRetreat !== false) sq.noRetreat = true; if (a.noReinforce !== false) sq.noReinforce = true;
          if (a.hp) for (const u of sq.units) { u.maxHp *= a.hp; u.hp = u.maxHp; } if (a.hurt) for (const u of sq.units) u.hp = u.maxHp * a.hurt; if (a.boss) { sq.boss = true; sq.bossName = a.boss; }
          this.order(sq, a.order || { type: 'lane' }); if (a.tag) (this.tags[a.tag] = this.tags[a.tag] || []).push(sq); out.push(sq); });
        if (a.fx !== false && out.length) g.fx.ring(x, y, 6, 70, SIDE_COL[side] || '#fff', 0.6); return out; }
      case 'order': for (const sq of this.tagged(a.tag)) this.order(sq, a.order); break;
      case 'say': { const sp = this.speaker(a.who || 'varn'); const d = { speaker: a.who || 'varn', name: sp.name, portrait: sp.portrait, variant: sp.variant, enemy: !!sp.enemy, text: a.text, dur: a.dur || Math.max(3.5, a.text.length * 0.065), t: g.time }; this.dialogue.push(d); if (this.dialogue.length > 40) this.dialogue.shift(); g.emit({ type: 'dialogue', ...d }); if (g.ui.dialogue) g.ui.dialogue(d); break; }
      case 'objective': this.setObjective(a.id, a.state, a.text); break;
      case 'progress': { const o = this.objectives.find(q => q.id === a.id); if (o) o.progress = a.text; break; }
      case 'enable': { const ids = [].concat(a.id); for (const t of this.triggers) if (ids.includes(t.id)) { t.on = true; t.next = 0; } break; }
      case 'disable': { const ids = [].concat(a.id); for (const t of this.triggers) if (ids.includes(t.id)) t.on = false; break; }
      case 'cam': { const [x, y] = this.pos(a); g.camRequests.push({ x, y, zoom: a.zoom || 1, dur: a.dur || 2, hold: a.hold || 2 }); break; }
      case 'event': g.runEvent(a.fn, a); break;
      case 'give': { const S = g.sides[a.side || 0]; if (a.req) S.req += a.req; if (a.cp) S.cp = Math.min(100, S.cp + a.cp); if (a.tickets) S.tickets += a.tickets; break; }
      case 'reveal': { const [x, y] = this.pos(a); g.emit({ type: 'reveal', x, y, r: a.r || 200, dur: a.dur || 8 }); break; }
      case 'set': V[a.id] = a.v; break;
      case 'add': V[a.id] = (V[a.id] || 0) + (a.v === undefined ? 1 : a.v); break;
      case 'timer': this.timers[a.id] = g.time; break;
      case 'stopTimer': delete this.timers[a.id]; break;
      case 'phase': this.phase = a.name; g.emit({ type: 'phase', name: a.name, title: a.title || a.name }); break;
      case 'win': for (const o of this.objectives) if (o.state === 'active' && !o.optional) this.setObjective(o.id, 'done'); g.end(0, a.reason || 'Mission accomplished'); break;
      case 'lose': g.end(1, a.reason || 'Mission failed'); break;
      case 'weather': g.setWeather(a.kind); break;
      case 'storm': g.weatherFx[a.kind] = a.t || 30; break;
      case 'music': g.emit({ type: 'music', cue: a.cue }); break;
      case 'toast': g.ui.toast(a.text, a.kind || 'event'); break;
      case 'delay': this.queue.push({ t: g.time + a.t, do: a.do }); break;
      case 'struct': { const [x, y] = g.world.nearestWalkable(...this.pos(a), 0, 6); const s = g.addStruct({ kind: a.kind || 'target', side: a.side === undefined ? 1 : a.side, x, y, r: a.r || 34, hp: a.hp || 2500, name: a.name || 'Objective', gun: a.gun, missionTarget: a.kind === undefined || a.kind === 'target', tag: a.tag, scale: a.scale || 0.7, model: a.model, invuln: !!a.invuln }); if (a.tag) (this.structTags[a.tag] = this.structTags[a.tag] || []).push(s); g.emit({ type: 'structup', struct: s, x, y }); return s; }
      case 'invuln': { const l = a.hq !== undefined ? [g.hq[a.hq]] : (this.structTags[a.tag] || []); for (const s of l) s.invuln = a.v !== false; break; }
      case 'damageStruct': { const l = a.hq !== undefined ? [g.hq[a.hq]] : (this.structTags[a.tag] || []); for (const s of l) if (s.alive) { s.hp -= s.maxHp * a.frac; if (s.hp <= 0) g.destroyStruct(s, null); } break; }
      case 'own': { const o = this.obj(a.obj); if (o) { o.owner = a.side; o.prog = a.side === 0 ? 1 : a.side === 1 ? -1 : 0; o.heldT = 30; } break; }
      case 'lock': { const o = this.obj(a.obj); if (o) o.locked = a.v !== false; break; }
      case 'mark': { const o = this.obj(a.obj); if (o) o.mission = a.v !== false; break; }
      case 'heal': for (const sq of this.tagged(a.tag)) for (const u of sq.units) if (u.alive) { if (a.boost) u.maxHp *= a.boost; u.hp = Math.max(u.hp, u.maxHp * (a.frac || 1)); if (sq.morale !== undefined) sq.morale = Math.max(sq.morale, 80); } break;
      case 'kill': for (const sq of this.tagged(a.tag)) for (const u of sq.units) if (u.alive) g.kill(u, null); break;
      case 'research': g.sides[a.side || 0].done[a.id] = true; g.onResearch(a.side || 0, a.id); break;
      case 'collapse': { const b = g.buildings.find(q => q.name === a.name && !q.collapsed); if (b) g.collapse(b); break; }
      case 'doctrine': if (g.cmd[a.side]) g.cmd[a.side].doctrine = a.v; break;
      case 'convert': for (const sq of this.tagged(a.tag)) { /* neutral survivors join the player */ sq.side = a.side; for (const u of sq.units) u.side = a.side; sq.scripted = !!a.scripted; this.order(sq, a.order || { type: 'lane' }); } break;
    }
  }
  order(sq, o) {
    const g = this.g; sq.route = null;
    switch (o.type) {
      case 'lane': sq.scripted = false; sq.order = null; if (o.lane !== undefined) sq.lane = o.lane; if (o.stance) sq.stance = o.stance; break;
      case 'hq': { const h = g.hq[sq.side === 0 ? 1 : 0]; sq.order = { type: 'attack', x: h.x + (h.side ? -150 : 150), y: h.y + U.rand(-80, 80) }; break; }
      case 'path': sq.route = { pts: o.pts.slice(), i: 0, then: o.then || null, escort: o.escort || 0, escortN: o.escortN || 1 }; sq.order = { type: 'move', x: o.pts[0][0], y: o.pts[0][1] }; break;
      case 'follow': sq.follow = o.tag; sq.order = { type: 'escort', x: sq.anchor[0], y: sq.anchor[1] }; break;
      default: { const [x, y] = this.pos(o); sq.order = { type: o.type, x: x + U.rand(-20, 20), y: y + U.rand(-20, 20), face: o.face }; if (o.type === 'defend') sq.stance = 'hold'; }
    }
  }
  fmt(s) { s = Math.max(0, Math.ceil(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); }
  // ----- per-frame -----
  update(dt) {
    const g = this.g;
    if (this.queue.length) { const due = this.queue.filter(q => g.time >= q.t); if (due.length) { this.queue = this.queue.filter(q => g.time < q.t); for (const q of due) this.run(q.do); } }
    this.evalT -= dt; if (this.evalT > 0) return; const step = 0.25 - this.evalT; this.evalT = 0.25;
    for (const o of g.objectives) if (o.owner === 0 || o.owner === 1) { const k = o.id + ':' + o.owner; this.held[k] = (this.held[k] || 0) + step; }
    // scripted routes (convoys, patrols) and followers
    for (const sq of g.squads) { if (!sq.alive) continue;
      if (sq.route) { const r = sq.route, p = r.pts[r.i]; const [cx, cy] = sq.center(); if (r.escort) { let ok = false, nE = 0; for (const u of g.queryAll(cx, cy, r.escort)) if (u.side === sq.side && u.alive && u.squad.tag !== sq.tag && ++nE >= r.escortN) { ok = true; break; } sq.order = ok ? { type: 'move', x: p[0], y: p[1] } : { type: 'move', x: cx, y: cy }; r.waiting = !ok; } if (U.dist(cx, cy, p[0], p[1]) < 90) { r.i++; if (r.i >= r.pts.length) { sq.route = null; if (r.then) this.order(sq, r.then); } else sq.order = { type: 'move', x: r.pts[r.i][0], y: r.pts[r.i][1] }; } }
      if (sq.follow) { const l = this.tagged(sq.follow); if (l.length) { const [x, y] = l[0].center(); sq.order = { type: 'escort', x: x + (sq.id % 3 - 1) * 60, y: y + ((sq.id >> 2) % 3 - 1) * 60 }; } else { sq.follow = null; sq.scripted = false; sq.order = null; } } }
    for (const t of this.triggers) {
      if (!t.on || g.time < t.next || g.over) continue;
      let ok = true; for (const c of t.when) if (!this.test(c)) { ok = false; break; }
      if (!ok) continue; t.fired++; if (t.repeat) t.next = g.time + t.every; else t.on = false;
      this.run(t.do);
    }
    // objective progress strings
    for (const o of this.objectives) { const k = o.track; if (!k || o.state !== 'active') continue;
      if (k.c === 'timer') o.progress = this.timers[k.id] !== undefined ? this.fmt(k.t - (g.time - this.timers[k.id])) : '';
      else if (k.c === 'held') { const ob = this.obj(k.obj); o.progress = Math.floor(this.held[ob.id + ':0'] || 0) + ' / ' + k.t + ' s'; }
      else if (k.c === 'var') o.progress = (this.vars[k.id] || 0) + ' / ' + k.v;
      else if (k.c === 'structs') { const l = this.structTags[k.tag] || []; o.progress = l.filter(s => !s.alive).length + ' / ' + l.length; }
      else if (k.c === 'tagHp') { const l = this.tagged(k.tag); let h = 0; for (const s of l) h += s.hpFrac(); o.progress = l.length ? Math.round(100 * h / l.length) + '%' : ''; }
      else if (k.c === 'alive') o.progress = this.tagged(k.tag).length + ' left';
      else if (k.c === 'ownCount') { let n = 0; for (const q of g.objectives) if (q.owner === 0) n++; o.progress = n + ' / ' + k.min; } }
    const cur = this.objectives.find(o => o.state === 'active' && !o.optional); g.missionText = cur ? cur.text + (cur.progress ? ' (' + cur.progress + ')' : '') : '';
  }
}
