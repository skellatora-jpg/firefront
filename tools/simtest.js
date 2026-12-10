// Headless sim test: node tools/simtest.js [maps|match|matrix|campaign|all] [args]
'use strict';
const fs = require('fs'), vm = require('vm'), path = require('path');
const root = path.join(__dirname, '..');
function load() {
  const ctx = vm.createContext({ console, Math, setTimeout: () => 0, performance: { now: () => Date.now() } });
  const files = ['util', 'factions', 'world', 'maps', 'physics', 'units', 'ai', 'script', 'game', 'campaign'].filter(f => fs.existsSync(path.join(root, 'js', f + '.js')));
  let src = 'var Audio = { play() {}, setListener() {} }; var FPS = { active: false, exit() {}, controlUnit() {} };\n';
  for (const f of files) src += fs.readFileSync(path.join(root, 'js', f + '.js'), 'utf8').replace(/^'use strict';/m, '') + '\n';
  src += '\nthis.API = { U, FACTIONS, FACTION_KEYS, MAPS, Game, World, T, TP, CELL, unitDef, RESEARCH, ABILITIES, CAMPAIGN: typeof CAMPAIGN !== "undefined" ? CAMPAIGN : [], CampaignState: typeof CampaignState !== "undefined" ? CampaignState : null, missionOpt: typeof missionOpt !== "undefined" ? missionOpt : null };';
  vm.runInContext(src, ctx, { filename: 'sim.js' });
  return ctx.API;
}
const A = load();
const ui = () => ({ toast() { }, react() { }, endScreen() { }, dialogue() { }, dirty: false });
function checkNaN(g) {
  for (const u of g.units) if (u.alive && !(Number.isFinite(u.x) && Number.isFinite(u.y) && Number.isFinite(u.hp) && Number.isFinite(u.ang) && Number.isFinite(u.aim))) return `NaN unit ${u.def.id} x=${u.x} y=${u.y} hp=${u.hp} ang=${u.ang}`;
  for (const s of g.sides) if (!Number.isFinite(s.req) || !Number.isFinite(s.tickets)) return 'NaN side';
  for (const p of g.projs) if (!Number.isFinite(p.x + p.y + p.h)) return 'NaN proj ' + p.type;
  return null;
}
function run(opt, maxT = 1500, hook) {
  const g = new A.Game({ headless: true, ...opt }, null, ui());
  const dt = 0.05; let n = 0; const ev = {};
  while (!g.over && g.time < maxT) {
    g.step(dt); n++;
    for (const e of g.rfx) ev[e.type] = (ev[e.type] || 0) + 1; g.rfx.length = 0; g.camRequests.length = 0;
    if (n % 100 === 0) { const e = checkNaN(g); if (e) throw new Error(e + ' t=' + g.time.toFixed(1)); }
    if (hook) hook(g, n);
  }
  return { g, ev };
}
function mapsCheck() {
  let ok = true;
  for (const m of A.MAPS) {
    const W = new A.World(m); const bad = [];
    for (const o of m.objectives) { if (!W.walkAt(o.x, o.y, 0)) bad.push('unwalkable ' + o.name); for (const h of [[m.hq[0].x + 130, m.hq[0].y], [m.hq[1].x - 130, m.hq[1].y]]) { const p = W.findPath(h[0], h[1], o.x, o.y, { direct: false }); const e = p[p.length - 1]; if (Math.hypot(e[0] - o.x, e[1] - o.y) > 30) bad.push('unreachable ' + o.name); } }
    for (const L of m.lanes) for (const p of L.pts) if (!W.walkAt(p[0], p[1], 0)) bad.push('lane pt blocked ' + L.id + ' ' + p);
    let rot = 0, bl = 0; for (const f of m.features) if (f.k === 'building') { bl++; if (f.rot) rot++; let floor = 0; const b = W.rectBounds(f); for (let y = b[1]; y < b[3]; y += 12) for (let x = b[0]; x < b[2]; x += 12) if (W.inRect(f, x, y) && W.type(x, y) === A.T.FLOOR) floor++; if (!f.ruined && floor < 4) bad.push('no interior ' + (f.name || f.x)); else { // door reachability
        let fx = null; for (let y = b[1]; y < b[3] && !fx; y += 12) for (let x = b[0]; x < b[2]; x += 12) if (W.inRect(f, x, y) && W.type(x, y) === A.T.FLOOR) { fx = [x, y]; break; } if (fx) { const p = W.findPath(m.hq[0].x + 130, m.hq[0].y, fx[0], fx[1], { direct: false }); const e = p[p.length - 1]; if (Math.hypot(e[0] - fx[0], e[1] - fx[1]) > 30) bad.push('sealed ' + (f.name || Math.round(f.x) + ',' + Math.round(f.y))); } } }
    console.log(m.id.padEnd(9), 'objs', m.objectives.length, 'feats', m.features.length, 'buildings', bl, 'rotated', rot, 'props', m.props.length, bad.length ? 'PROBLEMS: ' + bad.join('; ') : 'ok'); if (bad.length) ok = false;
  }
  return ok;
}
function match(f0, f1, map, diff = 'normal', maxT = 1500, verbose) {
  const { g, ev } = run({ map, aivai: true, sides: [{ faction: f0, ai: true, diff }, { faction: f1, ai: true, diff }] }, maxT);
  if (verbose) console.log(`${f0} vs ${f1} on ${map}: winner=${g.over ? g.winner : 'TIMEOUT'} (${g.overReason}) t=${g.time.toFixed(0)} tickets=${g.sides[0].tickets.toFixed(0)}/${g.sides[1].tickets.toFixed(0)} kills=${g.sides[0].kills}/${g.sides[1].kills} front=${g.front.toFixed(2)} esc=${g.escalation}`, JSON.stringify(ev));
  return g;
}
function matrix(rounds = 1, maps) {
  const F = A.FACTION_KEYS; const wins = {}, games = {}, times = []; let timeouts = 0, errs = 0; const sideWins = [0, 0]; const mapList = maps || A.MAPS.map(m => m.id); let k = 0;
  for (const f of F) { wins[f] = 0; games[f] = 0; }
  const pair = {};
  for (let r = 0; r < rounds; r++) for (let i = 0; i < F.length; i++) for (let j = 0; j < F.length; j++) { if (i === j) continue; const map = mapList[(k++) % mapList.length];
    try { const g = match(F[i], F[j], map); games[F[i]]++; games[F[j]]++; if (!g.over) { timeouts++; continue; } times.push(g.time); const w = g.winner === 0 ? F[i] : F[j]; wins[w]++; sideWins[g.winner]++; pair[F[i] + '>' + F[j]] = g.winner === 0 ? 'W' : 'L'; }
    catch (e) { errs++; console.log('ERROR', F[i], F[j], map, e.stack.split('\n').slice(0, 4).join(' | ')); } }
  times.sort((a, b) => a - b);
  console.log('faction   win%  (wins/games)'); for (const f of F) console.log(f.padEnd(9), (100 * wins[f] / Math.max(1, games[f])).toFixed(0).padStart(3) + '%', `(${wins[f]}/${games[f]})`);
  console.log('side wins (left/right):', sideWins.join('/'), 'timeouts:', timeouts, 'errors:', errs, 'match length s min/median/max:', times.length ? [times[0], times[times.length >> 1], times[times.length - 1]].map(t => t.toFixed(0)).join('/') : '-');
  return { wins, games, timeouts, errs };
}
function campaign(verbose) {
  let ok = true;
  for (const m of A.CAMPAIGN) {
    const res = [];
    for (const mode of ['win', 'lose']) {
      try {
        const opt = A.missionOpt(m, { playerAI: true, playerDiff: mode === 'win' ? 'brutal' : 'easy' });
        if (mode === 'win') { opt.sides[0].incMul = 2.2; opt.sides[0].done = { t2: true, t3: true, weap: true, arm: true, eco: true }; } else { opt.sides[0].incMul = 0.15; opt.sides[1].incMul = 3; opt.sides[1].done = { t2: true, t3: true, weap: true, arm: true }; opt.sabotage = true; }
        const { g } = run(opt, 2400, mode === 'lose' ? (g, n) => { if (n % 200 === 0) for (const u of g.units) if (u.side === 0 && u.alive && Math.random() < 0.25) g.kill(u, null); if (n % 400 === 0 && g.hq[0].alive && !g.hq[0].invuln) g.damage(g.hq[0], 900, 'ap', { side: 1, x: 0, y: 0 }); } : null);
        const s = g.script; res.push(`${mode}: ${g.over ? (g.winner === 0 ? 'VICTORY' : 'DEFEAT') : 'TIMEOUT'} t=${g.time.toFixed(0)} "${g.overReason || ''}" obj=[${s ? s.objectives.map(o => o.id + ':' + o.state).join(',') : ''}]`);
        if (mode === 'win' && !(g.over && g.winner === 0)) ok = false; if (mode === 'lose' && !(g.over && g.winner === 1)) ok = false;
      } catch (e) { ok = false; res.push(mode + ': ERROR ' + e.stack.split('\n').slice(0, 3).join(' | ')); }
    }
    console.log(m.id.padEnd(4), m.title.padEnd(34), res.join('  ||  '));
  }
  return ok;
}
const cmd = process.argv[2] || 'all';
if (cmd === 'maps' || cmd === 'all') mapsCheck();
if (cmd === 'match') match(process.argv[3] || 'human', process.argv[4] || 'goblin', process.argv[5] || 'kharon', process.argv[6] || 'normal', 1500, true);
if (cmd === 'matrix' || cmd === 'all') matrix(+(process.argv[3] || 1), process.argv[4] ? process.argv[4].split(',') : null);
if (cmd === 'campaign' || cmd === 'all') campaign();
module.exports = { A, run, match };
