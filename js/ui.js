// ---------- UI v2: menus, HUD, portraits, codex, input, main loop (3D renderer: R3D) ----------
'use strict';
const $ = s => document.querySelector(s);
const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html !== undefined) e.innerHTML = html; return e; };
const PXM = 1 / 16;
const EMO = { objTaken: 1, kills: 1, winning: 1, victory: 1, spawnHero: 1, objLost: -1, losses: -1, enemyHeavy: -1, losing: -1, defeat: -1, hqHit: -1 };
const TIPS = ['Fire from the side or rear ignores cover. Flank stance squads swing wide to find it.', 'Captured points move your spawn line forward on that lane.', 'Open roads are negative cover: squads caught on them take extra damage.', 'Pinned squads cannot advance. Grenades and blast weapons flush units out of cover.', 'Veteran squads earn ranks that improve accuracy, health and morale.', 'Double-click any of your soldiers to fight as them in first person.', 'High ground gives extra range and accuracy.', 'Vehicles have thinner armour on the sides and rear.', 'Battles escalate over time: income rises and heavier units arrive.'];

const UI = {
  game: null, bg: null, powerArm: -1, keys: {}, last: 0, lane: -1, stance: 'assault', thumbs: {}, toastQ: [], dirty: true,
  init() {
    { const em = document.getElementById('embers'); if (em) for (let i = 0; i < 46; i++) { const e = document.createElement('i'); e.style.left = (8 + Math.random() * 84) + '%'; e.style.setProperty('--dx', ((Math.random() - 0.5) * 120) + 'px'); e.style.animationDuration = (2.6 + Math.random() * 3.4) + 's'; e.style.animationDelay = (-Math.random() * 6) + 's'; const s = 2 + Math.random() * 3; e.style.width = e.style.height = s + 'px'; em.appendChild(e); } }
    this.settings = Object.assign({ quality: 'medium', sens: 1, edge: false, voice: true, director: true, numkeys: 'buy', rim: true }, U.store.get('settings3d', {})); if (R3D.setRim) R3D.setRim(this.settings.rim);
    this.canvas = $('#game'); R3D.quality = this.settings.quality; R3D.init(this.canvas, $('#ov'));
    addEventListener('resize', () => { R3D.resize(); for (const p of this.portraits || []) if (p) p.mv.resize(); if (this.codexMV) this.codexMV.resize(); });
    this.bindInput(); this.buildMenus(); this.thumbMV = new R3D.ModelViewer(R3D, $('#thumb'), { mode: 'full', spin: 0, yaw: 0.5 });
    document.body.classList.add('menu'); this.startBackground();
    requestAnimationFrame(t => this.loop(t));
    const unlock = () => { try { Audio.init(); } catch (e) { } document.removeEventListener('pointerdown', unlock); }; document.addEventListener('pointerdown', unlock);
  },
  saveSettings() { U.store.set('settings3d', this.settings); },
  // ---------- loop ----------
  loop(t) {
    const dt = Math.min(0.1, (t - this.last) / 1000 || 0.016); this.last = t; const g = this.game || this.bg;
    try {
      if (g && !this.loading) {
        this.cameraInput(dt); g.update(dt); this.director(dt); R3D.frame(dt); this.drawOverlay(dt);
        if (this.game) this.updateHUD(dt); else if (this.bg) { R3D.cam.yaw += dt * 0.03; }
        try { Audio.setListener(R3D.cam.x / PXM, R3D.cam.z / PXM, R3D.cam.dist * 2.4 / PXM, 1); if (Audio.Music && Audio.Music.setIntensity && this.game) Audio.Music.setIntensity(Math.min(1, (g.hot || []).filter(h => g.time - h.t < 5).length / 30)); if (!g.paused && !g.over) Audio.ambient(g, dt); if (typeof VoiceLines !== 'undefined') VoiceLines.tick(g, dt); } catch (e) { }
      } else if (this.loading) R3D.frame(dt);
      if (this.codexMV && $('#scr-codex').classList.contains('on')) this.codexMV.frame(dt);
      for (const p of this.portraits || []) if (p) this.portraitFrame(p, dt);
      if (this.dlg) this.dialogueFrame(dt);
      this.thumbStep();
    } catch (e) { if (!this._err || this._err < 5) { this._err = (this._err || 0) + 1; console.error(e); } }
    requestAnimationFrame(tt => this.loop(tt));
  },
  // ---------- background battle behind the menus ----------
  startBackground() {
    const fs = U.pick(FACTION_KEYS), fe = U.pick(FACTION_KEYS.filter(f => f !== fs)); const map = U.pick(MAPS);
    try { this.bg = new Game({ map: map.id, sides: [{ faction: fs, ai: true, diff: 'normal' }, { faction: fe, ai: true, diff: 'normal' }], aivai: true, bg: true, settings: {} }, null, this.stubUI()); } catch (e) { console.error(e); this.bg = null; return; }
    try { if (!this.game) Audio.Music.start({ style: 'menu' }); } catch (e) { }
    R3D.setGame(this.bg); R3D.assets.preloadGame(this.bg); R3D.cam.dist = 52; R3D.cam.pitch = 0.62; const o = this.bg.objectives && this.bg.objectives[Math.floor(this.bg.objectives.length / 2)]; if (o) R3D.camFocus(o.x, o.y, true); this.dirT = 0;
  },
  stubUI() { return { toast() { }, react() { }, dialogue() { }, dirty: false, endScreen: () => setTimeout(() => { if (!this.game) this.startBackground(); }, 2500) }; },
  // ---------- menus ----------
  show(id) { document.querySelectorAll('.screen').forEach(s => s.classList.toggle('on', s.id === id)); document.body.classList.toggle('menu', !!id && id !== ''); },
  click() { try { Audio.play('click'); } catch (e) { } },
  buildMenus() {
    $('#btn-campaign').onclick = () => { this.click(); const go = () => { this.buildCampaign(); this.show('scr-campaign'); }; if (typeof Cutscene !== 'undefined' && !Cutscene.seen('intro')) Cutscene.play('intro').then(go, go); else go(); };
    if ($('#btn-intro')) $('#btn-intro').onclick = () => { this.click(); if (typeof Cutscene !== 'undefined') Cutscene.play('intro'); };
    $('#btn-skirmish').onclick = () => { this.click(); this.buildSkirmish(); this.show('scr-skirmish'); };
    $('#btn-codex').onclick = () => { this.click(); this.buildCodex(); this.show('scr-codex'); };
    $('#btn-settings').onclick = () => { this.click(); this.buildSettings('scr-main'); this.show('scr-settings'); };
    $('#btn-help').onclick = () => { this.click(); this.show('scr-help'); };
    document.querySelectorAll('.back').forEach(b => b.onclick = () => { this.click(); if (this.game && this.settingsFrom === 'pause' && b.closest('#scr-settings')) { this.show(''); $('#pause').classList.add('on'); return; } this.show('scr-main'); });
    $('#pz-resume').onclick = () => this.setPause(false); $('#pz-quit').onclick = () => this.quit(); $('#pz-settings').onclick = () => { $('#pause').classList.remove('on'); this.buildSettings('pause'); this.show('scr-settings'); };
  },
  // unit thumbnails rendered from the real models
  thumb(key, img) { if (this.thumbs[key]) { if (img) img.src = this.thumbs[key]; return; } (this.thumbQ = this.thumbQ || []).push([key, img]); },
  thumbStep() {
    if (!this.thumbQ || !this.thumbQ.length || this.thumbBusy) return; const [key, img] = this.thumbQ[0]; if (this.thumbs[key]) { this.thumbQ.shift(); if (img) img.src = this.thumbs[key]; return; }
    const A = R3D.assets; const f = A.unitFile(key); if (!f) { this.thumbQ.shift(); return; } this.thumbBusy = true;
    A.load(f).then(() => { const mv = this.thumbMV; mv.show(key, 'aim'); const done = () => { if (!mv.obj) { setTimeout(done, 30); return; } mv.mixer.update(0.4); mv.frame(0); this.thumbs[key] = $('#thumb').toDataURL('image/png'); for (const q of this.thumbQ) if (q[0] === key && q[1]) q[1].src = this.thumbs[key]; this.thumbQ = this.thumbQ.filter(q => q[0] !== key); this.thumbBusy = false; }; done(); });
  },
  heroKey(f) { const F = FACTIONS[f]; const man = R3D.assets.man.units; const pick = F.units.find(u => u.hero && !u.vehicle && !u.fly && man[f + '_' + u.id]) || F.units.find(u => !u.vehicle && !u.static && man[f + '_' + u.id]) || F.units[0]; return f + '_' + pick.id; },
  factionCard(k, sel, onClick) { const F = FACTIONS[k]; const c = el('div', 'fc' + (sel ? ' on' : ''), `${EMBLEMS.img(k, 'femb')}<b>${F.short}</b><small>${F.name}</small>`); c.style.setProperty('--fc', F.color); const im = el('img'); c.appendChild(im); this.thumb(this.heroKey(k), im); c.onclick = onClick; return c; },
  mapThumb(m, cv) {
    try { const w = new World(m); const c = cv.getContext('2d'); cv.width = w.W; cv.height = w.H; const id = c.createImageData(w.W, w.H); const pal = { 0: [74, 70, 56], 1: [150, 146, 136], 2: [40, 70, 96], 3: [70, 96, 110], 4: [44, 36, 26], 5: [120, 104, 70], 6: [90, 80, 70], 7: [104, 100, 92], 8: [96, 90, 80], 9: [220, 90, 30], 10: [120, 116, 104], 11: [56, 84, 44], 12: [52, 46, 40], 13: [130, 100, 60], 14: [170, 200, 230], 15: [70, 58, 44], 16: [10, 6, 14] };
      for (let i = 0; i < w.t.length; i++) { const p = pal[w.t[i]] || [80, 80, 80]; const e = w.elev ? w.elev[i] * 14 : 0; id.data.set([p[0] + e, p[1] + e, p[2] + e, 255], i * 4); } c.putImageData(id, 0, 0);
      const sx = w.W / w.pw, sy = w.H / w.ph; for (const o of m.objectives || []) { c.fillStyle = '#ffd040'; c.fillRect(o.x * sx - 1.5, o.y * sy - 1.5, 3, 3); } for (const [i, h] of (m.hq || []).entries()) { c.fillStyle = i ? '#ff5a4a' : '#4aa8ff'; c.fillRect(h.x * sx - 2.5, h.y * sy - 2.5, 5, 5); } } catch (e) { }
  },
  buildSkirmish() {
    const s = this.sk = this.sk || Object.assign({ you: 'human', enemy: 'demon', mode: 'pvai', diff: 'normal', tix: '1000', map: MAPS[0].id }, U.store.get('skirmish', {})); if (!MAPS.find(m => m.id === s.map)) s.map = MAPS[0].id;
    const draw = () => {
      $('#sk-youlabel').textContent = s.mode === 'aivai' ? 'Left army' : 'Your faction';
      const you = $('#sk-you'), en = $('#sk-enemy'); you.innerHTML = ''; en.innerHTML = '';
      for (const k of FACTION_KEYS) { you.appendChild(this.factionCard(k, s.you === k, () => { s.you = k; this.click(); draw(); })); en.appendChild(this.factionCard(k, s.enemy === k, () => { s.enemy = k; this.click(); draw(); })); }
      for (const [id, key] of [['#sk-mode', 'mode'], ['#sk-diff', 'diff'], ['#sk-tix', 'tix']]) $(id).querySelectorAll('button').forEach(b => { b.classList.toggle('on', b.dataset.v === s[key]); b.onclick = () => { s[key] = b.dataset.v; this.click(); draw(); }; });
      const mg = $('#sk-maps'); if (!mg.children.length) for (const m of MAPS) { const c = el('div', 'mc'); c.dataset.id = m.id; const cv = el('canvas'); c.appendChild(cv); c.appendChild(el('b', '', m.name)); c.appendChild(el('small', '', (m.theme || m.biome) + (m.light && m.light.tod ? ' · ' + m.light.tod : ''))); this.mapThumb(m, cv); c.onclick = () => { s.map = m.id; this.click(); draw(); }; mg.appendChild(c); }
      mg.querySelectorAll('.mc').forEach(c => c.classList.toggle('on', c.dataset.id === s.map)); const m = MAPS.find(x => x.id === s.map); $('#sk-mapinfo').innerHTML = `<b>${m.name}</b><br>${m.desc || ''}`;
      $('#sk-sum').textContent = `${FACTIONS[s.you].short} vs ${FACTIONS[s.enemy].short} · ${m.name} · ${s.mode === 'aivai' ? 'spectating' : s.diff}`; U.store.set('skirmish', s);
    };
    draw();
    $('#sk-random').onclick = () => { s.you = U.pick(FACTION_KEYS); s.enemy = U.pick(FACTION_KEYS.filter(f => f !== s.you)); s.map = U.pick(MAPS).id; this.click(); draw(); };
    $('#sk-start').onclick = () => { this.click(); this.startGame({ map: s.map, aivai: s.mode === 'aivai', tickets: +s.tix, sides: [{ faction: s.you, ai: s.mode === 'aivai', diff: s.diff }, { faction: s.enemy, ai: true, diff: s.diff }] }); };
  },
  campaignProgress() { try { if (typeof CampaignState !== 'undefined' && CampaignState.load) { const st = CampaignState.load(); return st && st.done ? st : null; } } catch (e) { } return null; },
  buildCampaign() {
    const list = $('#cp-list'); list.innerHTML = ''; const st = this.campaignProgress(); const reached = U.store.get('campaign', 0);
    const done = i => st ? !!st.done[CAMPAIGN[i].id] : i < reached; const open = i => i === 0 || done(i - 1) || (st ? false : i <= reached);
    CAMPAIGN.forEach((m, i) => { const ok = open(i); const c = el('div', 'ms' + (ok ? '' : ' lock') + (done(i) ? ' done' : ''), `<b>${/^[IVXLC]+\. /.test(m.title) ? m.title : (i + 1) + '. ' + m.title}</b><small>${MAPS.find(x => x.id === m.map)?.name || m.map} · vs ${FACTIONS[m.enemy]?.short || m.enemy}${m.type ? ' · ' + m.type : ''}</small>`); if (ok) c.onclick = () => { this.click(); list.querySelectorAll('.ms').forEach(x => x.classList.remove('on')); c.classList.add('on'); this.briefing(i); }; list.appendChild(c); });
    let first = 0; for (let i = 0; i < CAMPAIGN.length; i++) if (open(i) && !done(i)) { first = i; break; } list.children[first] && list.children[first].click(); $('#cp-sum').textContent = `${CAMPAIGN.filter((m, i) => done(i)).length} / ${CAMPAIGN.length} chapters complete`;
  },
  briefing(i) {
    const m = CAMPAIGN[i]; const brief = Array.isArray(m.brief) ? m.brief : [m.brief || '']; const objs = m.objectives || (m.obj ? [{ text: m.obj }] : []);
    $('#cp-brief').innerHTML = `<h2>${m.title}</h2>${brief.map(p => `<p>${p}</p>`).join('')}<h3>Objectives</h3>${objs.map(o => `<div class="ob${o.optional ? ' opt' : ''}">${o.optional ? 'Optional: ' : ''}${o.text}</div>`).join('')}${m.rewardText ? `<p><b>Reward:</b> ${m.rewardText}</p>` : ''}<div class="seg" style="margin-top:12px"><button class="big" id="cp-go">Deploy</button></div>`;
    if (m.speech && this.settings.voice) { try { Voice.cancel(); Voice.say(Array.isArray(m.speech) ? m.speech[0] : m.speech, FACTIONS.human.leader.voice); } catch (e) { } }
    const deploy = () => this.startGame({ map: m.map, mission: m, sides: [{ faction: 'human', ai: false }, { faction: m.enemy, ai: true, diff: m.diff || 'normal' }] });
    const CS = typeof Cutscene !== 'undefined' ? Cutscene : null;
    $('#cp-go').onclick = () => { this.click(); try { Voice.cancel(); } catch (e) { } if (CS && CS.has(m.id) && !CS.seen(m.id)) CS.play(m.id, { title: m.title }).then(deploy, deploy); else deploy(); };
    if (CS && CS.has(m.id)) { const seg = $('#cp-go').parentNode; const b = el('button', 'brief-cs', '&#9654; Cutscene'); b.onclick = () => { this.click(); try { Voice.cancel(); } catch (e) { } CS.play(m.id, { title: m.title }); }; seg.appendChild(b);
      if (m.rewards && m.rewards.ending && CS.seen('ending')) { const e2 = el('button', 'brief-cs', '&#9654; Epilogue'); e2.onclick = () => { this.click(); CS.play('ending'); }; seg.appendChild(e2); } }
  },
  buildCodex(fac) {
    fac = fac || this.cxFac || 'human'; this.cxFac = fac; const F = FACTIONS[fac]; const tabs = $('#cx-tabs'); tabs.innerHTML = '';
    for (const k of FACTION_KEYS) { const b = el('button', k === fac ? 'on' : '', EMBLEMS.img(k, 'temb') + FACTIONS[k].short); b.style.setProperty('--fc', FACTIONS[k].color); b.onclick = () => { this.click(); this.buildCodex(k); }; tabs.appendChild(b); }
    if (!this.codexMV) this.codexMV = new R3D.ModelViewer(R3D, $('#cx-canvas'), { mode: 'full', spin: 0.45 }); setTimeout(() => this.codexMV.resize(), 30);
    const cv = $('#cx-canvas'); cv.onpointerdown = e => { const mv = this.codexMV; mv.drag = true; const x0 = e.clientX, y0 = mv.yaw; const mm = ev => { mv.yaw = y0 + (ev.clientX - x0) * 0.01; }; const up = () => { mv.drag = false; removeEventListener('pointermove', mm); removeEventListener('pointerup', up); }; addEventListener('pointermove', mm); addEventListener('pointerup', up); };
    const list = $('#cx-list'); list.innerHTML = ''; const fe = el('div', 'ul on', `<b>${F.name}</b><small>Faction</small>`); fe.onclick = () => { list.querySelectorAll('.ul').forEach(x => x.classList.remove('on')); fe.classList.add('on'); this.codexFaction(fac); }; list.appendChild(fe);
    for (const u of F.units) { const r = el('div', 'ul', `<span>${u.name}</span><small>T${u.tier} · ${u.cost}</small>`); r.onclick = () => { this.click(); list.querySelectorAll('.ul').forEach(x => x.classList.remove('on')); r.classList.add('on'); this.codexUnit(fac, u); }; list.appendChild(r); }
    this.codexFaction(fac);
  },
  codexFaction(fac) {
    const F = FACTIONS[fac]; this.codexMV.setRim(F.color); this.codexMV.show(this.heroKey(fac), 'idle'); this.codexClips();
    $('#cx-info').innerHTML = `${EMBLEMS.img(fac, 'cemb')}<h2>${F.name}</h2><p><i>${F.tagline}</i></p>${F.lore.map(p => `<p>${p}</p>`).join('')}<h3>Traits</h3><ul>${F.traits.map(t => `<li>${t}</li>`).join('')}</ul><h3>Commander</h3><p><b>${F.leader.name}</b>, ${F.leader.title}</p><h3>Powers</h3>${F.powers.map(p => `<p><b>${p.name}</b> (${p.cost} CP): ${p.desc}</p>`).join('')}`;
  },
  codexUnit(fac, u) {
    this.codexMV.setRim(FACTIONS[fac].color); this.codexMV.show(fac + '_' + u.id, 'idle'); this.codexClips(); const ab = typeof abilitiesFor === 'function' ? abilitiesFor(u) : []; const P = typeof PROJ !== 'undefined' ? PROJ[u.proj] : null;
    $('#cx-info').innerHTML = `<h2>${u.name}</h2><p><i>${u.role || ''}</i></p>${u.lore ? `<p>${u.lore}</p>` : ''}<table><tr><td>Tier <b>${u.tier}</b></td><td>Cost <b>${u.cost}</b></td><td>Squad <b>${u.squad}</b></td></tr><tr><td>Health <b>${Math.round(u.hp)}</b></td><td>Armour <b>${(typeof ARMOR_NAMES !== 'undefined' && ARMOR_NAMES[u.armor]) || u.armor}</b></td><td>Speed <b>${u.speed}</b></td></tr><tr><td>Damage <b>${+(+u.dmg).toFixed(1)}</b> ${u.dtype}</td><td>Range <b>${u.range}</b></td><td>Rate <b>${u.rof}s</b></td></tr></table>${u.trait ? `<p><b>Trait:</b> ${u.trait}</p>` : ''}${ab && ab.length ? `<h3>Abilities</h3>${ab.map(id => (typeof ABILITIES !== 'undefined' && ABILITIES[id]) || (typeof id === 'object' ? id : null)).filter(Boolean).map(a => `<p><b>${a.name}</b>: ${a.desc || ''}</p>`).join('')}` : ''}${u.strong ? `<p><b>Strong against:</b> ${u.strong}</p>` : ''}${u.weak ? `<p><b>Weak against:</b> ${u.weak}</p>` : ''}`;
  },
  codexClips() { const box = $('#cx-clips'); box.innerHTML = ''; const fill = () => { const cl = this.codexMV.clips(); if (!cl.length) { setTimeout(fill, 150); return; } box.innerHTML = ''; for (const c of cl) { const b = el('button', '', c); b.onclick = () => this.codexMV.play(c); box.appendChild(b); } }; fill(); },
  buildSettings(from) {
    this.settingsFrom = from; const S = this.settings, A = Audio.settings || {}; const b = $('#st-body'); b.innerHTML = '';
    const row = (label, ctl) => { const r = el('div', 'srow', `<span>${label}</span>`); r.appendChild(ctl); b.appendChild(r); };
    const seg = (opts, cur, fn) => { const s = el('div', 'seg'); for (const [v, t] of opts) { const bt = el('button', v === cur ? 'on' : '', t); bt.onclick = () => { s.querySelectorAll('button').forEach(x => x.classList.remove('on')); bt.classList.add('on'); fn(v); }; s.appendChild(bt); } return s; };
    const range = (v, fn, min = 0, max = 1, st = 0.05) => { const i = el('input'); i.type = 'range'; i.min = min; i.max = max; i.step = st; i.value = v; i.oninput = () => fn(+i.value); return i; };
    row('Graphics quality', seg([['low', 'Low'], ['medium', 'Medium'], ['high', 'High']], S.quality, v => { S.quality = v; R3D.setQuality(v); this.saveSettings(); }));
    row('Master volume', range(A.master ?? 0.7, v => { A.master = v; Audio.save(); })); row('Effects', range(A.sfx ?? 0.8, v => { A.sfx = v; Audio.save(); })); row('Music', range(A.music ?? 0.45, v => { A.music = v; Audio.save(); }));
    row('Commander voices', seg([[true, 'On'], [false, 'Off']], S.voice, v => { S.voice = v; A.voice = v; Audio.save(); this.saveSettings(); }));
    row('Mouse sensitivity (first person)', range(S.sens, v => { S.sens = v; this.saveSettings(); }, 0.3, 2.5, 0.1));
    row('Edge scrolling', seg([[true, 'On'], [false, 'Off']], S.edge, v => { S.edge = v; this.saveSettings(); }));
    row('Team outline', seg([[true, 'On'], [false, 'Off']], S.rim, v => { S.rim = v; this.saveSettings(); if (R3D.setRim) R3D.setRim(v); }));
    row('Number keys', seg([['buy', 'Deploy units'], ['groups', 'Control groups']], S.numkeys, v => { S.numkeys = v; this.saveSettings(); }));
    row('AI vs AI camera director', seg([[true, 'On'], [false, 'Off']], S.director, v => { S.director = v; this.saveSettings(); }));
  },
  // ---------- starting / ending ----------
  startGame(opt) {
    try { Voice.cancel(); } catch (e) { } if (R3D.fp && R3D.fp.active) R3D.fp.exit(); this.bg = null; opt.settings = this.settings; this.show(''); this.loading = true; $('#loading').classList.add('on'); $('#ld-bar').style.width = '0%';
    $('#ld-title').textContent = opt.mission ? opt.mission.title : `${FACTIONS[opt.sides[0].faction].short} vs ${FACTIONS[opt.sides[1].faction].short} · ${MAPS.find(m => m.id === opt.map)?.name}`; $('#ld-tip').textContent = U.pick(TIPS); $('#ld-emb').innerHTML = EMBLEMS.img(opt.sides[0].faction, 'lemb') + '<span>VS</span>' + EMBLEMS.img(opt.sides[1].faction, 'lemb');
    setTimeout(() => {
      let g; try { g = new Game(opt, null, this); } catch (e) { console.error(e); this.loading = false; $('#loading').classList.remove('on'); this.toast('Could not start the battle: ' + e.message, 'bad'); this.show('scr-main'); return; }
      this.game = g; window.G = g; R3D.setGame(g); this.lane = -1; this.stance = 'assault'; this.powerArm = -1; g.selected = null; this.grpSig = null; this.nudges = 0; this.nudgeT = -99; this.lastBuyT = 0; if ($('#cgroups')) $('#cgroups').innerHTML = '';
      R3D.assets.preloadGame(g, p => { $('#ld-bar').style.width = Math.round(p * 100) + '%'; }).then(() => {
        try { const fs = g.sides.map(S => S.faction); Audio.Voice.preload(fs.flatMap(f => ['leader_' + f].concat(Object.keys(VOICELINES).filter(k => k.startsWith(f + '_'))))); } catch (e) { } this.loading = false; $('#loading').classList.remove('on'); $('#hud').classList.add('on'); document.body.classList.remove('menu'); $('#end').classList.remove('on'); this.buildHUD();
        const h = g.hq[opt.aivai ? 0 : 0]; R3D.cam.dist = 44; R3D.cam.pitch = 0.9; R3D.cam.yaw = 0; R3D.camFocus(h.x + 380, h.y, true);
        try { Audio.Music.start(FACTIONS[g.sides[0].faction].music); } catch (e) { }
        setTimeout(() => { this.react(0, 'start'); if (opt.aivai) setTimeout(() => this.react(1, 'start'), 4000); }, 700);
        this.toast(opt.aivai ? 'AI vs AI. The camera follows the fighting (C toggles). Double-click any soldier to possess them.' : 'Pick a lane and stance, then deploy squads from the cards below. Double-click a soldier to possess them.');
      });
    }, 60);
  },
  quit() { if (R3D.fp && R3D.fp.active) R3D.fp.exit(); this.game = null; try { Audio.Music.stop(); Voice.cancel(); } catch (e) { } $('#hud').classList.remove('on'); $('#end').classList.remove('on'); $('#pause').classList.remove('on'); this.portraits = []; this.show('scr-main'); this.startBackground(); },
  setPause(v) { const g = this.game; if (!g) return; g.paused = v; $('#pause').classList.toggle('on', v); if (v && R3D.fp && R3D.fp.active && document.pointerLockElement) document.exitPointerLock(); },
  endScreen(g) {
    if (g !== this.game) return; if (R3D.fp && R3D.fp.active) R3D.fp.exit(); const win = g.opt.aivai ? null : g.winner === 0; try { Audio.Music.stop(); Audio.Music.stinger(win !== false); } catch (e) { } const W = FACTIONS[g.sides[g.winner] ? g.sides[g.winner].faction : 'human'];
    if (g.mission && win) { const p = U.store.get('campaign', 0); U.store.set('campaign', Math.max(p, (g.mission.index ?? CAMPAIGN.indexOf(g.mission)) + 1)); try { if (typeof CampaignState !== 'undefined') CampaignState.complete(g.mission.id, { time: g.time, kills: g.sides[0].kills }); } catch (e) { } }
    const stats = [0, 1].map(i => { const S = g.sides[i], F = FACTIONS[S.faction]; return `<div class="stat" style="--fc:${F.color}">${EMBLEMS.img(S.faction, 'semb')}<h3>${F.name}</h3><p>Kills <b>${S.kills}</b></p><p>Losses <b>${S.losses}</b></p><p>Requisition spent <b>${Math.round(S.spent)}</b></p><p>Resolve left <b>${Math.max(0, Math.round(S.tickets))}</b></p></div>`; }).join('');
    const idx = g.mission ? (g.mission.index ?? CAMPAIGN.indexOf(g.mission)) : -1; const rw = g.mission && win && typeof CampaignState !== 'undefined' && CampaignState.rewardsFor ? CampaignState.rewardsFor(g.mission.id) : null;
    $('#end').innerHTML = `<div class="endbox"><h1 class="${win === false ? 'def' : 'vic'}">${win === null ? W.short + ' win' : win ? 'Victory' : 'Defeat'}</h1><p>${g.overReason || ''} · ${U.fmtTime(g.time)}</p>${g.mission && win ? `<p class="epi">${g.mission.epilogue || (idx + 1 < CAMPAIGN.length ? 'The next chapter of the Ashguard Chronicle is unlocked.' : 'The Breach is sealed. Kharon\'s Reach endures, and the 77th will be remembered.')}</p>` : ''}${rw && rw.text ? `<p class="epi">Reward: ${rw.text}</p>` : ''}<div class="stats">${stats}</div><div class="row">${g.mission && win && idx + 1 < CAMPAIGN.length ? '<button id="end-next" class="big">Next chapter</button>' : ''}<button id="end-again">${g.mission && !win ? 'Retry' : 'Play again'}</button><button id="end-menu">Main menu</button></div></div>`;
    const fin = g.mission && win && g.mission.rewards && g.mission.rewards.ending && typeof Cutscene !== 'undefined' && Cutscene.has('ending');
    if (fin) setTimeout(() => { if (this.game !== g) return; Cutscene.play('ending').then(() => $('#end').classList.add('on'), () => $('#end').classList.add('on')); }, 2600);
    else setTimeout(() => $('#end').classList.add('on'), 2200);
    $('#end-again').onclick = () => { const o = g.opt; this.startGame({ map: o.map, sides: o.sides, aivai: o.aivai, tickets: o.tickets, mission: o.mission }); };
    if ($('#end-next')) $('#end-next').onclick = () => { this.quit(); this.buildCampaign(); this.show('scr-campaign'); };
    $('#end-menu').onclick = () => this.quit();
  },
  // ---------- HUD ----------
  buildHUD() {
    const g = this.game, me = g.sides[0]; const F = FACTIONS[me.faction]; const pv = !g.opt.aivai;
    this.portraits = []; this.porMV = this.porMV || [];   // viewers are reused: a disposed canvas can't get a fresh WebGL context
    [0, 1].forEach(i => { const S = g.sides[i], FF = FACTIONS[S.faction]; const box = $(i ? '#pr' : '#pl'); box.style.setProperty('--fc', FF.color); box.querySelector('.pname').textContent = FF.leader.name; const mv = this.porMV[i] || (this.porMV[i] = new R3D.ModelViewer(R3D, $('#por' + i), { mode: 'bust', rim: FF.color })); mv.setRim(FF.color); mv.key = null; mv.show(this.heroKey(S.faction), 'idle'); this.portraits[i] = { side: i, mv, box, bub: box.querySelector('.bub'), bubT: 0, F: FF }; });
    $('#tke0').innerHTML = EMBLEMS.img(g.sides[0].faction, 'hemb'); $('#tke1').innerHTML = EMBLEMS.img(g.sides[1].faction, 'hemb'); $('#tk0').style.setProperty('--fc', FACTIONS[g.sides[0].faction].color); $('#tk1').style.setProperty('--fc', FACTIONS[g.sides[1].faction].color);
    const lanes = $('#lanes'); lanes.innerHTML = ''; const L = g.lanes || []; this.laneEls = L.map((l, i) => { const d = el('div', 'ln', `<i></i><s></s><em>${l.name || ['North', 'Centre', 'South'][i]}</em>`); lanes.appendChild(d); for (const oid of (l.objs || [])) { const o = g.objectives[oid]; if (!o) continue; const m = el('u'); m.dataset.o = oid; d.appendChild(m); } return d; });
    const ls = $('#lane-sel'); ls.innerHTML = ''; [[-1, 'Auto'], ...L.map((l, i) => [i, l.name || ['North', 'Centre', 'South'][i]])].forEach(([v, t]) => { const b = el('button', v === this.lane ? 'on' : '', t); b.onclick = () => { this.lane = v; ls.querySelectorAll('button').forEach(x => x.classList.remove('on')); b.classList.add('on'); this.click(); }; ls.appendChild(b); });
    const ss = $('#stance-sel'); ss.innerHTML = ''; const ST = typeof STANCES !== 'undefined' ? STANCES : { assault: { name: 'Assault' }, hold: { name: 'Hold' }, flank: { name: 'Flank' }, harass: { name: 'Harass' } }; for (const k in ST) { const b = el('button', k === this.stance ? 'on' : '', ST[k].name); b.onmouseenter = e => this.tip(`<b>${ST[k].name}</b><br>${ST[k].desc || ''}`, b); b.onmouseleave = () => this.tip(null); b.onclick = () => { this.stance = k; ss.querySelectorAll('button').forEach(x => x.classList.remove('on')); b.classList.add('on'); this.click(); }; ss.appendChild(b); }
    $('#orders').style.display = pv ? '' : 'none';
    const cards = $('#cards'); cards.innerHTML = ''; this.cardEls = [];
    if (pv) F.units.forEach((u, i) => { const c = el('div', 'card', `<span class="k">${i < 9 ? i + 1 : ''}</span><span class="c">${u.cost}</span><span class="t">T${u.tier}</span><span class="n">${u.name}</span>`); const im = el('img'); c.prepend(im); this.thumb(me.faction + '_' + u.id, im); c.onclick = () => this.buy(u); c.onmouseenter = () => this.tip(this.unitTip(u), c); c.onmouseleave = () => this.tip(null); cards.appendChild(c); this.cardEls.push([c, u]); });
    const rs = $('#research'); rs.innerHTML = ''; this.resEls = []; if (pv) for (const r of RESEARCH) { const b = el('button', '', `${r.name}<i></i>`); b.onclick = () => { if (g.startResearch(0, r.id)) this.click(); }; b.onmouseenter = () => this.tip(`<b>${r.name}</b> <small>${r.cost} req · ${r.time}s</small><br>${r.desc}`, b); b.onmouseleave = () => this.tip(null); rs.appendChild(b); this.resEls.push([b, r]); }
    const pw = $('#powers'); pw.innerHTML = ''; this.powEls = []; if (pv) F.powers.forEach((p, i) => { const b = el('button', '', `${'QE'[i]} · ${p.name}<i></i>`); b.onclick = () => { this.powerArm = this.powerArm === i ? -1 : i; this.click(); }; b.onmouseenter = () => this.tip(`<b>${p.name}</b> <small>${p.cost} CP · ${p.cd}s cooldown</small><br>${p.desc}`, b); b.onmouseleave = () => this.tip(null); pw.appendChild(b); this.powEls.push([b, p, i]); });
    const sp = $('#speed'); sp.innerHTML = ''; for (const v of [0.5, 1, 2, 4]) { const b = el('button', v === 1 ? 'on' : '', v + '×'); b.dataset.v = v; b.onclick = () => { g.speed = v; this.setPause(false); }; sp.appendChild(b); }
    $('#objectives').innerHTML = ''; $('#sel').innerHTML = ''; this.objSig = ''; R3D.onSimEvent = e => this.onSimEvent(e); R3D.fp.onExit = r => { document.body.classList.remove('fp'); $('#fpshud').classList.remove('on'); if (r) this.toast(r); };
  },
  unitTip(u) { const P = typeof PROJ !== 'undefined' ? PROJ[u.proj] : null; return `<b>${u.name}</b> <small>T${u.tier} · ${u.cost} req${u.pop ? ' · ' + u.pop + ' pop' : ''}</small><br>${u.role || ''}<br><small>${u.squad} × ${u.hp} hp · ${(typeof ARMOR_NAMES !== 'undefined' && ARMOR_NAMES[u.armor]) || u.armor} · ${u.dmg} ${u.dtype} · range ${u.range}</small>${u.trait ? `<br><small>${u.trait}</small>` : ''}`; },
  buy(u) {
    const g = this.game; if (!g || g.opt.aivai) return; const opt = { lane: this.lane >= 0 ? this.lane : undefined, stance: this.stance };
    const ok = g.buy(0, u, opt); if (ok) { this.click(); this.lastBuyT = g.time; } else { const why = g.canBuy ? g.canBuy(0, u).reason : g.sides[0].lastFail; this.toast({ req: 'Not enough requisition.', locked: 'Research the next tier first.', pop: 'Population cap reached.', cap: 'Squad limit reached.', hero: 'That hero is already on the field.' }[why] || 'Cannot deploy that now.', 'bad'); }
  },
  tip(html, anchor) { const t = $('#tip'); if (!html) { t.style.display = 'none'; return; } t.innerHTML = html; t.style.display = 'block'; const r = anchor.getBoundingClientRect(); const tw = t.offsetWidth, th = t.offsetHeight; t.style.left = Math.max(6, Math.min(innerWidth - tw - 6, r.left + r.width / 2 - tw / 2)) + 'px'; t.style.top = Math.max(6, r.top - th - 8) + 'px'; },
  updateHUD(dt) {
    const g = this.game, me = g.sides[0]; this.hudT = (this.hudT || 0) - dt; const fp = R3D.fp && R3D.fp.active;
    if (fp) this.fpHUD(dt);
    if (this.hudT > 0) return; this.hudT = 0.15;
    // nudge a player who is banking requisition instead of deploying (max 3 times a battle)
    if (!g.opt.aivai && !g.over && !fp && me.ai === false && (this.nudges || 0) < 3) { const F = FACTIONS[me.faction]; const cheap = Math.min(...F.units.filter(u => u.tier <= 1).map(u => u.cost));
      if (me.req >= cheap * 3 && me.pop + 1 <= me.popCap && g.time > 20 && g.time - (this.lastBuyT || 0) > 30 && g.time - (this.nudgeT || -99) > 60) { this.nudgeT = g.time; this.nudges = (this.nudges || 0) + 1; this.toast(`${Math.round(me.req)} requisition unspent. Deploy squads with keys 1-8 or the cards below: reserves win no ground.`); } }
    for (const i of [0, 1]) { const S = g.sides[i]; const k = Math.max(0, S.tickets / S.maxTickets); const b = $('#tk' + i); b.querySelector('i').style.transform = `scaleX(${k})`; b.querySelector('b').textContent = Math.max(0, Math.round(S.tickets)); }
    $('#clock').innerHTML = `${U.fmtTime(g.time)}${g.escalation ? `<b>ESCALATION ${'I'.repeat(g.escalation)}</b>` : ''}`;
    (g.lanes || []).forEach((l, i) => { const d = this.laneEls[i]; if (!d) return; const f = l.front !== undefined ? l.front : 0.5; d.querySelector('i').style.width = (f * 100) + '%'; d.querySelector('s').style.left = (f * 100) + '%'; d.querySelectorAll('u').forEach(m => { const o = g.objectives[+m.dataset.o]; if (!o) return; const t = this.laneT(l, o); m.style.left = (t * 100) + '%'; m.className = o.owner === 0 ? 's0' : o.owner === 1 ? 's1' : ''; }); });
    if (!g.opt.aivai) {
      $('#res').innerHTML = `<div><small>Requisition</small><b>${Math.floor(me.req)}</b> <small>+${(me.income || 0).toFixed(1)}/s${me.upkeep ? ' · upkeep ' + Math.round(me.upkeep * 100) + '%' : ''}</small></div><div><small>Command</small><b>${Math.floor(me.cp)}</b></div>${me.popCap ? `<div><small>Pop</small><b>${me.pop}/${me.popCap}</b></div>` : ''}`;
      for (const [c, u] of this.cardEls) { const can = g.canBuy ? g.canBuy(0, u) : { ok: me.req >= u.cost && g.unlocked(0, u) }; c.classList.toggle('lock', !g.unlocked(0, u)); c.classList.toggle('no', !can.ok && g.unlocked(0, u)); }
      for (const [b, r] of this.resEls) { const done = me.done[r.id]; const cur = me.researching && me.researching.id === r.id; b.classList.toggle('done', !!done); b.disabled = !!done || (!!me.researching && !cur) || (r.req && !me.done[r.req]) || me.req < r.cost && !cur; b.querySelector('i').style.width = cur ? (100 * (1 - me.researching.t / me.researching.max)) + '%' : done ? '100%' : '0'; }
      for (const [b, p, i] of this.powEls) { const cd = me.pcd[i] || 0; b.disabled = cd > 0 || me.cp < p.cost; b.classList.toggle('arm', this.powerArm === i); b.querySelector('i').style.width = cd > 0 ? (100 * (1 - cd / p.cd)) + '%' : '100%'; }
    } else { $('#res').innerHTML = [0, 1].map(i => `<div><small>${FACTIONS[g.sides[i].faction].short}</small><b>${Math.floor(g.sides[i].req)}</b></div>`).join(''); }
    // mission objectives
    const sc = g.script; const objs = sc && sc.objectives ? sc.objectives.filter(o => o.state !== 'hidden') : null; const sig = objs ? objs.map(o => o.id + o.state + (o.progress || '')).join('|') : (g.missionText || '');
    if (sig !== this.objSig) { this.objSig = sig; $('#objectives').innerHTML = objs && objs.length ? '<h4>Objectives</h4>' + objs.map(o => `<div class="o ${o.optional ? 'opt' : ''} ${o.state}">${o.text}${o.progress ? `<small>${o.progress}</small>` : ''}</div>`).join('') : g.missionText ? `<div class="o">${g.missionText}</div>` : ''; }
    this.updateSel(); this.drawGroups(); this.drawMinimap();
    $('#speed').querySelectorAll('button').forEach(b => b.classList.toggle('on', +b.dataset.v === g.speed && !g.paused));
  },
  laneT(l, o) { const P = l.pts; if (!P || P.length < 2) return 0.5; let best = 0, bd = 1e18, acc = 0, tot = 0; for (let i = 0; i < P.length - 1; i++) tot += Math.hypot(P[i + 1][0] - P[i][0], P[i + 1][1] - P[i][1]); for (let i = 0; i < P.length - 1; i++) { const [ax, ay] = P[i], [bx, by] = P[i + 1]; const L = Math.hypot(bx - ax, by - ay) || 1; let t = ((o.x - ax) * (bx - ax) + (o.y - ay) * (by - ay)) / (L * L); t = Math.max(0, Math.min(1, t)); const d = Math.hypot(o.x - ax - (bx - ax) * t, o.y - ay - (by - ay) * t); if (d < bd) { bd = d; best = (acc + t * L) / tot; } acc += L; } return best; },
  updateSel() {
    const g = this.game, box = $('#sel'); const multi = this.mySel();
    if (multi.length > 1) {
      if (!multi.includes(g.selected)) { g.selected = multi[0]; }
      const sig = 'M' + multi.map(s => s.id + ':' + s.units.filter(u => u.alive).length + ':' + (s.order && s.order.manual ? s.order.type : '-')).join(','); if (sig === this.selSig) return; this.selSig = sig;
      const men = multi.reduce((a, s) => a + s.units.filter(u => u.alive).length, 0); const man = multi.filter(s => s.manualT > g.time).length;
      box.innerHTML = `<h4><span>${multi.length} squads</span><small>${men} units</small></h4><small>${man ? man + ' under your command' : 'commander control'} · right-click to move / attack</small><div class="row sel-chips">${multi.map(s => `<button data-one="${s.id}" title="${s.def.name}">${s.def.name.split(' ').slice(-1)[0]} <b>${s.units.filter(u => u.alive).length}</b></button>`).join('')}</div><div class="row"><button data-am="1">Attack-move (B)</button><button data-auto="1">Auto (G)</button><button data-rt="1">Retreat (R)</button></div>`;
      box.querySelectorAll('[data-one]').forEach(b => b.onclick = () => { const s = multi.find(x => x.id === +b.dataset.one); if (s) { this.setSel([s]); R3D.camFocus(...s.center()); } this.click(); });
      box.querySelector('[data-am]').onclick = () => { this.amoveArm = true; this.click(); };
      box.querySelector('[data-auto]').onclick = () => { for (const s of multi) g.releaseSquad(s); this.selSig = ''; this.click(); };
      box.querySelector('[data-rt]').onclick = () => { for (const s of multi) g.retreatSquad(s); this.selSig = ''; this.click(); };
      return;
    }
    const sq = g.selected; if (!sq || !sq.alive) { if (box.innerHTML) box.innerHTML = ''; g.selected = multi[0] || null; this.selSig = ''; return; }
    const d = sq.def, alive = sq.units.filter(u => u.alive); const hp = alive.reduce((a, u) => a + u.hp, 0) / Math.max(1, sq.units.length * alive[0]?.maxHp || 1); const mine = sq.side === 0 && !g.opt.aivai; const ST = typeof STANCES !== 'undefined' ? STANCES : {};
    const manual = mine && sq.manualT > g.time; const sig = [manual, sq.order && sq.order.type, sq.id, alive.length, Math.round(hp * 20), sq.state, sq.stance, sq.lane, sq.rank, Math.round(sq.morale / 10), sq.pin].join(','); if (sig === this.selSig) return; this.selSig = sig;
    box.innerHTML = `<h4><span>${d.name}</span><small>${typeof RANKS !== 'undefined' ? RANKS[sq.rank || 0] : ''}</small></h4><small>${FACTIONS[d.faction].short} · ${alive.length}/${sq.units.length} alive · ${sq.state || ''}${sq.pin ? ' · ' + ['', 'suppressed', 'PINNED'][sq.pin] : ''}${sq.broken ? ' · BROKEN' : ''}</small><div class="hpb"><i style="width:${Math.round(hp * 100)}%"></i></div><small>Morale ${Math.round(sq.morale ?? 100)} · Kills ${sq.kills || 0}${sq.lane !== undefined ? ' · ' + ((g.lanes && g.lanes[sq.lane] && g.lanes[sq.lane].name) || 'Lane ' + (sq.lane + 1)) : ''}</small>${mine ? `<div class="row">${Object.keys(ST).map(k => `<button data-st="${k}" class="${sq.stance === k ? 'on' : ''}">${ST[k].name}</button>`).join('')}</div><div class="row">${(g.lanes || []).map((l, i) => `<button data-ln="${i}" class="${sq.lane === i ? 'on' : ''}">${l.name || 'Lane ' + (i + 1)}</button>`).join('')}<button data-rt="1">Retreat</button></div>${manual ? `<div class="row"><small style="color:#ffd040">UNDER YOUR COMMAND · ${({ move: 'moving', amove: 'attack-moving', attack: 'attacking', defend: 'holding position' })[sq.order && sq.order.type] || 'awaiting orders'}</small><button data-auto="1">Auto (G)</button></div>` : ''}` : ''}<div class="row"><button data-ps="1">Possess (F)</button></div>`;
    box.querySelectorAll('[data-st]').forEach(b => b.onclick = () => { g.orderSquad ? g.orderSquad(sq, { stance: b.dataset.st }) : (sq.stance = b.dataset.st); this.selSig = ''; this.click(); });
    box.querySelectorAll('[data-ln]').forEach(b => b.onclick = () => { g.orderSquad ? g.orderSquad(sq, { lane: +b.dataset.ln }) : (sq.lane = +b.dataset.ln); this.selSig = ''; this.click(); });
    box.querySelectorAll('[data-rt]').forEach(b => b.onclick = () => { if (g.retreatSquad) g.retreatSquad(sq); this.click(); });
    box.querySelectorAll('[data-auto]').forEach(b => b.onclick = () => { g.releaseSquad(sq); this.selSig = ''; this.click(); });
    box.querySelector('[data-ps]').onclick = () => { const u = (g.selUnit && g.selUnit.alive) ? g.selUnit : alive[0]; if (u) this.possess(u); };
  },
  drawMinimap() {
    const g = this.game, cv = $('#minimap'), c = cv.getContext('2d'), W = g.world; const sx = cv.width / W.pw, sy = cv.height / W.ph;
    if (!this.mmBase || this.mmRev !== (W.rev || 0) || this.mmGame !== g) { this.mmGame = g; this.mmRev = W.rev || 0; const b = this.mmBase = document.createElement('canvas'); b.width = W.W; b.height = W.H; const bc = b.getContext('2d'); const id = bc.createImageData(W.W, W.H); const pal = { 0: [64, 62, 50], 1: [150, 146, 136], 2: [40, 70, 96], 3: [60, 86, 100], 4: [34, 28, 20], 5: [110, 96, 64], 6: [80, 72, 64], 7: [96, 92, 84], 8: [86, 80, 70], 9: [220, 90, 30], 10: [110, 106, 96], 11: [50, 76, 40], 12: [44, 40, 34], 13: [130, 100, 60], 14: [170, 200, 230], 15: [60, 50, 38], 16: [8, 4, 12] }; for (let i = 0; i < W.t.length; i++) { const p = pal[W.t[i]] || [70, 70, 70]; const e = W.elev ? W.elev[i] * 12 : 0; id.data.set([p[0] + e, p[1] + e, p[2] + e, 255], i * 4); } bc.putImageData(id, 0, 0); }
    c.imageSmoothingEnabled = true; c.drawImage(this.mmBase, 0, 0, cv.width, cv.height);
    for (const o of g.objectives) { c.fillStyle = o.owner === 0 ? '#4aa8ff' : o.owner === 1 ? '#ff5a4a' : '#ddd'; c.beginPath(); c.arc(o.x * sx, o.y * sy, 4, 0, 7); c.fill(); c.strokeStyle = '#000'; c.stroke(); }
    for (const s of g.structs) if (s.alive) { c.fillStyle = s.side === 0 ? '#4aa8ff' : s.side === 1 ? '#ff5a4a' : '#aaa'; const r = s.kind === 'hq' ? 4 : 2.5; c.fillRect(s.x * sx - r, s.y * sy - r, r * 2, r * 2); }
    for (const u of g.units) if (u.alive) { c.fillStyle = u.side === 0 ? '#9ad0ff' : u.side === 1 ? '#ffa090' : '#e0e0c0'; c.fillRect(u.x * sx - 1, u.y * sy - 1, u.def.vehicle ? 3 : 2, u.def.vehicle ? 3 : 2); }
    // camera footprint
    const pts = [[0, 0], [R3D.vw, 0], [R3D.vw, R3D.vh], [0, R3D.vh]].map(([x, y]) => R3D.screenToWorld(x, Math.max(y, R3D.vh * 0.08))); c.strokeStyle = 'rgba(255,255,255,.8)'; c.lineWidth = 1; c.beginPath(); pts.forEach(([x, y], i) => i ? c.lineTo(x * sx, y * sy) : c.moveTo(x * sx, y * sy)); c.closePath(); c.stroke();
  },
  // ---------- 2D overlay: health bars, floating text, power cursor ----------
  drawOverlay(dt) {
    const c = R3D.octx; if (!c) return; const d = R3D.odpr || 1; c.setTransform(d, 0, 0, d, 0, 0); c.clearRect(0, 0, R3D.vw, R3D.vh); const g = this.game || this.bg; if (!g || !R3D.units) return; if (!this.game) return; const o = {}; const fp = R3D.fp && R3D.fp.active;
    const sel = g.selected; c.font = '600 11px Bahnschrift, Oswald, sans-serif'; c.textAlign = 'center';
    if (!fp) for (const sq of g.squads) { if (!sq.alive) continue; const isSel = sq === sel || (g.selection && g.selection.includes(sq)); const vis = isSel || sq.units.some(u => u.alive && (u.hitT > 0 || u.hp < u.maxHp * 0.999)) || R3D.cam.dist < 30; if (!vis) continue;
      for (const u of sq.units) { if (!u.alive) continue; const v = R3D.units.view(u); if (!v || v.hidden || !v.vis) continue; R3D.projectY(u.x, u.y, v.root.position.y + v.h + 0.45 + (u.def.fly ? (v.info && v.info.hover || 0) : 0), o); if (!o.vis) continue; const w = u.def.vehicle ? 34 : 20; const k = u.hp / u.maxHp; c.fillStyle = 'rgba(0,0,0,.6)'; c.fillRect(o.x - w / 2 - 1, o.y - 1, w + 2, 5); c.fillStyle = u.side === 0 ? (k > 0.5 ? '#6ad06a' : k > 0.25 ? '#e0c040' : '#e05a3a') : (k > 0.5 ? '#ff7060' : '#c03020'); c.fillRect(o.x - w / 2, o.y, w * k, 3); if (u.shield > 0) { c.fillStyle = '#7ac0ff'; c.fillRect(o.x - w / 2, o.y - 3, w * u.shield / (u.maxShield || 1), 2); } }
      if (isSel || (sq.rank > 0 && R3D.cam.dist < 40)) { const L = sq.units.find(u => u.alive); const v = L && R3D.units.view(L); if (v) { R3D.projectY(L.x, L.y, v.root.position.y + v.h + 1.1 + (L.def.fly ? (v.info && v.info.hover || 0) : 0), o); if (o.vis) { c.fillStyle = '#ffd040'; c.fillText((sq.rank ? '★'.repeat(sq.rank) + ' ' : '') + (sq === sel ? sq.def.name : '') + (sq.pin === 2 ? ' · PINNED' : sq.broken ? ' · BROKEN' : ''), o.x, o.y); } } } }
    for (const s of g.structs) { if (!s.alive || s.hp >= s.maxHp) continue; R3D.project(s.x, s.y, s.kind === 'hq' ? 10 : 4.5, o); if (!o.vis) continue; const w = s.kind === 'hq' ? 90 : 46; c.fillStyle = 'rgba(0,0,0,.6)'; c.fillRect(o.x - w / 2 - 1, o.y - 1, w + 2, 6); c.fillStyle = s.side === 0 ? '#4aa8ff' : '#ff5a4a'; c.fillRect(o.x - w / 2, o.y, w * s.hp / s.maxHp, 4); }
    c.font = '700 13px Bahnschrift, Oswald, sans-serif'; for (const t of R3D.fx.texts) { R3D.project(t.x, t.y, 2.2 + t.t * 1.4, o); if (!o.vis) continue; c.globalAlpha = Math.min(1, (t.life - t.t) * 2); c.fillStyle = '#000'; c.fillText(t.s, o.x + 1, o.y + 1); c.fillStyle = t.col; c.fillText(t.s, o.x, o.y); } c.globalAlpha = 1;
    if (!fp) for (const ob of g.objectives) { R3D.project(ob.x, ob.y, 7.4, o); if (!o.vis) continue; c.font = '600 12px Bahnschrift, Oswald, sans-serif'; c.fillStyle = 'rgba(0,0,0,.65)'; const tw = c.measureText(ob.name || '').width + 10; c.fillRect(o.x - tw / 2, o.y - 13, tw, 17); c.fillStyle = ob.owner === 0 ? '#9ad0ff' : ob.owner === 1 ? '#ffa090' : '#eee'; c.fillText(ob.name || '', o.x, o.y); }
    if (this.powerArm >= 0 && this.mouse && this.game) { const p = FACTIONS[g.sides[0].faction].powers[this.powerArm]; const [wx, wy] = R3D.screenToWorld(this.mouse.x, this.mouse.y); c.strokeStyle = '#ffd040'; c.lineWidth = 2; c.beginPath(); for (let i = 0; i <= 40; i++) { const a = i / 40 * Math.PI * 2; R3D.project(wx + Math.cos(a) * p.radius, wy + Math.sin(a) * p.radius, 0.2, o); i ? c.lineTo(o.x, o.y) : c.moveTo(o.x, o.y); } c.stroke(); }
    if (!fp && g.selection) { c.lineWidth = 1.5; c.setLineDash([6, 5]); const a = {}, b = {}; for (const sq of g.selection) { const o2 = sq.order; if (!sq.alive || sq.side !== 0 || !o2 || !o2.manual || o2.type === 'defend') continue; const [cx, cy] = sq.center(); const tx = o2.target ? (o2.target.units ? o2.target.center()[0] : o2.target.x) : o2.x, ty = o2.target ? (o2.target.units ? o2.target.center()[1] : o2.target.y) : o2.y; R3D.project(cx, cy, 0.3, a); R3D.project(tx, ty, 0.3, b); if (!a.vis || !b.vis) continue; c.strokeStyle = o2.type === 'attack' ? 'rgba(255,80,60,.8)' : o2.type === 'amove' ? 'rgba(255,150,60,.8)' : 'rgba(255,224,96,.75)'; c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); c.stroke(); c.beginPath(); c.arc(b.x, b.y, 4, 0, 7); c.stroke(); } c.setLineDash([]); }
    if (!fp && g.groups) { const tag = new Map(); for (const n in g.groups) for (const sq of g.groups[n]) if (sq.alive) tag.set(sq, (tag.get(sq) || '') + n); c.font = '700 10px Bahnschrift, Oswald, sans-serif'; for (const [sq, t] of tag) { const L = sq.units.find(u => u.alive); const v = L && R3D.units.view(L); if (!v || !v.vis) continue; R3D.projectY(L.x, L.y, v.root.position.y + v.h + 1.1 + (L.def.fly ? (v.info && v.info.hover || 0) : 0), o); if (!o.vis) continue; const w = c.measureText(t).width + 6; c.fillStyle = 'rgba(0,0,0,.7)'; c.fillRect(o.x - w / 2, o.y - 30, w, 12); c.fillStyle = '#ffd040'; c.fillText(t, o.x, o.y - 20.5); } c.font = '600 11px Bahnschrift, Oswald, sans-serif'; }
    if (this.amoveArm && this.mouse) { c.strokeStyle = '#ff9040'; c.lineWidth = 2; const m = this.mouse; c.beginPath(); c.arc(m.x, m.y, 12, 0, 7); c.moveTo(m.x - 18, m.y); c.lineTo(m.x + 18, m.y); c.moveTo(m.x, m.y - 18); c.lineTo(m.x, m.y + 18); c.stroke(); c.fillStyle = '#ff9040'; c.fillText('ATTACK-MOVE', m.x, m.y + 32); }
    if (this.dragBox) { const b = this.dragBox; c.fillStyle = 'rgba(255,208,64,.08)'; c.fillRect(Math.min(b.x0, b.x1), Math.min(b.y0, b.y1), Math.abs(b.x1 - b.x0), Math.abs(b.y1 - b.y0)); c.lineWidth = 1.5; c.strokeStyle = '#ffd040'; c.strokeRect(Math.min(b.x0, b.x1), Math.min(b.y0, b.y1), Math.abs(b.x1 - b.x0), Math.abs(b.y1 - b.y0)); }
  },
  // ---------- portraits, dialogue, reactions ----------
  portraitFrame(p, dt) { p.mv.frame(dt); if (p.bubT > 0) { p.bubT -= dt; if (p.bubT <= 0) { p.bub.classList.remove('on'); p.box.classList.remove('talking'); } } },
  react(side, key) {
    const g = this.game; if (!g) return; const P = this.portraits && this.portraits[side]; if (!P) return; const lines = P.F.lines[key]; if (!lines) return; const now = performance.now(); if (P.lastKey === key && now - P.lastT < 9000 && key !== 'victory' && key !== 'defeat') return; P.lastKey = key; P.lastT = now;
    const text = U.pick(lines); P.bub.textContent = text; P.bub.classList.add('on'); P.box.classList.add('talking'); P.bubT = 3 + text.length * 0.055; P.mv.talk(P.bubT, EMO[key] || 0);
    const anim = (EMO[key] || 0) > 0 ? 'attack' : (EMO[key] || 0) < 0 ? 'hit' : null; if (anim && P.mv.clips().includes(anim)) { P.mv.play(anim); }
    const speak = this.settings.voice && (side === 0 || g.opt.aivai); if (speak) try { Voice.say(text, P.F.leader.voice, null, null, key === 'victory' || key === 'defeat' ? 5 : key === 'hqHit' ? 3 : 1); } catch (e) { }
  },
  dialogue(d) { this.onSimEvent(Object.assign({ type: 'dialogue' }, d)); },
  onSimEvent(e) {
    if (e.type === 'dialogue') { (this.dlgQ = this.dlgQ || []).push(e); if (!this.dlg) this.nextDialogue(); }
    else if (e.type === 'capture' && this.game) { const o = e.obj; this.toast(`${FACTIONS[this.game.sides[e.side].faction].short} captured ${o && o.name || 'a point'}`, e.side === 0 && !this.game.opt.aivai ? 'good' : this.game.opt.aivai ? '' : 'bad'); }
    else if (e.type === 'objective') { if (e.state === 'done') this.toast('Objective complete: ' + e.text, 'good'); else if (e.state === 'failed') this.toast('Objective failed: ' + e.text, 'bad'); else if (e.state === 'active') this.toast('New objective: ' + e.text, 'event'); try { Audio.play(e.state === 'failed' ? 'alarm' : 'supply'); } catch (er) { } }
    else if (e.type === 'phase' && e.name) this.toast(e.name, 'event');
    else if (e.type === 'escalation') this.toast(`Escalation ${'I'.repeat(e.level)}: both armies commit heavier forces.`, 'event');
    else if (e.type === 'levelup' && e.squad && e.squad.side === 0 && this.game && !this.game.opt.aivai) this.toast(`${e.squad.def.name} promoted to ${typeof RANKS !== 'undefined' ? RANKS[e.rank] : 'veteran'}`, 'good');
    else if (e.type === 'music' && e.cue) { try { Audio.Music.cue && Audio.Music.cue(e.cue); } catch (er) { } }
  },
  nextDialogue() {
    const d = (this.dlgQ || []).shift(); if (!d) { this.dlg = null; $('#dialogue').classList.remove('on'); return; } this.dlg = d; d.t = 0; d.dur = d.dur || Math.max(3.5, d.text.length * 0.06 + 1.5);
    const fac = d.portrait || d.faction || 'human'; const F = FACTIONS[fac] || FACTIONS.human; $('#dlg-name').textContent = d.name || d.speaker || F.leader.name; $('#dlg-name').style.color = F.color; $('#dlg-text').textContent = d.text; $('#dialogue').classList.add('on');
    if (!this.dlgMV) this.dlgMV = new R3D.ModelViewer(R3D, $('#dlgpor'), { mode: 'bust' }); this.dlgMV.setRim(F.color); const key = d.unit && R3D.assets.unitFile(d.unit) ? d.unit : this.heroKey(fac); this.dlgMV.show(key, 'idle'); this.dlgMV.talk(d.dur);
    if (this.settings.voice) try { Voice.say(d.text, d.voice || F.leader.voice, null, null, 4); } catch (e) { }
  },
  dialogueFrame(dt) { const d = this.dlg; d.t += dt; if (this.dlgMV) this.dlgMV.frame(dt); if (d.t > d.dur) this.nextDialogue(); },
  toast(msg, kind) { const box = $('#toasts'); const t = el('div', 'toast ' + (kind || ''), msg); box.appendChild(t); while (box.children.length > 4) box.firstChild.remove(); setTimeout(() => { t.style.transition = 'opacity .5s'; t.style.opacity = 0; setTimeout(() => t.remove(), 520); }, 4200); },
  // ---------- first person ----------
  possess(u) {
    const g = this.game; if (!g || !u || !u.alive) return; if (u.side !== 0 && !g.opt.aivai) { this.toast('You can only possess your own soldiers.', 'bad'); return; } if (u.def.static) { this.toast('That unit cannot be possessed.', 'bad'); return; }
    R3D.fp.sens = 0.0024 * this.settings.sens; R3D.fp.enter(u); document.body.classList.add('fp'); $('#fpshud').classList.add('on'); this.tip(null); this.powerArm = -1; try { this.canvas.requestPointerLock(); } catch (e) { }
    this.toast(`You are ${u.def.name}. Click to fire, F or Esc to leave.`);
  },
  fpHUD(dt) {
    const fp = R3D.fp, u = fp.unit; if (!u) return; const ab = u.abilities || []; const sig = [Math.round(u.hp), Math.round((u.cd || 0) * 10), ab.map(a => a.ready ? 1 : 0).join('')].join(',');
    if (sig !== this.fpSig) { this.fpSig = sig; $('#fp-info').innerHTML = `<b>${u.def.name}</b> <small>${typeof RANKS !== 'undefined' && u.squad ? RANKS[u.squad.rank || 0] : ''}</small><div class="hpb"><i style="width:${100 * u.hp / u.maxHp}%"></i></div><div class="cdb"><i style="width:${100 * (1 - Math.max(0, u.cd) / (u.def.rof || 1))}%"></i></div><small>${u.def.dmg} ${u.def.dtype} · range ${u.def.range}</small>`; $('#fp-abil').innerHTML = ab.map((a, i) => `<div class="${a.ready ? 'rdy' : ''}"><kbd>${i + 1}</kbd>${a.name}${a.ready ? '' : ' ' + Math.ceil(a.cd) + 's'}</div>`).join(''); }
    $('#xhair').classList.toggle('hit', !!fp.target); $('#fp-hurt').style.opacity = fp.hurt; $('#fp-hint').style.opacity = document.pointerLockElement ? 0.5 : 1;
  },
  // ---------- camera ----------
  cameraInput(dt) {
    if (R3D.fp && R3D.fp.active) return; const k = this.keys; const sp = R3D.cam.dist * 1.1 * dt; let dx = 0, dz = 0;
    if (k.w || k.arrowup) dz -= sp; if (k.s || k.arrowdown) dz += sp; if (k.a || k.arrowleft) dx -= sp; if (k.d || k.arrowright) dx += sp;
    if (this.settings.edge && this.mouse && document.hasFocus() && this.game) { const m = 6; if (this.mouse.x < m) dx -= sp; if (this.mouse.x > innerWidth - m) dx += sp; if (this.mouse.y < m) dz -= sp; if (this.mouse.y > innerHeight - m) dz += sp; }
    if (k.z) R3D.camRotate(dt * 1.4, 0); if (k.x) R3D.camRotate(-dt * 1.4, 0);
    if (dx || dz) { R3D.camPan(dx, dz); this.manualT = 6; }
  },
  director(dt) {
    const g = this.game || this.bg; if (!g || (R3D.fp && R3D.fp.active)) return; this.manualT = Math.max(0, (this.manualT || 0) - dt);
    if (g.camRequests && g.camRequests.length) { const r = g.camRequests[0]; if (!r._t) { r._t = 0; R3D.camFocus(r.x, r.y); if (r.zoom) R3D.cam.dist = Math.max(14, Math.min(90, 46 / r.zoom)); } r._t += dt; if (r._t > (r.dur || 2) + (r.hold || 1.5)) g.camRequests.shift(); return; }
    const auto = !this.game || (this.game.opt.aivai && this.settings.director && !this.noDirector); if (!auto || this.manualT > 0) return;
    this.dirT = (this.dirT || 0) - dt; if (this.dirT > 0) return; this.dirT = 4 + Math.random() * 3;
    const hot = (g.hot || []).filter(h => g.time - h.t < 6); let best = null, bs = -1; for (const h of hot) { let s = 0; for (const o of hot) if (Math.hypot(o.x - h.x, o.y - h.y) < 300) s += o.w || 1; if (s > bs) { bs = s; best = h; } }
    if (best) R3D.camFocus(best.x, best.y); else { const us = g.units.filter(u => u.alive); if (us.length) { const u = U.pick(us); R3D.camFocus(u.x, u.y); } }
  },
  // ---------- selection & manual command ----------
  mySel() { const g = this.game; if (!g) return []; g.selection = (g.selection || []).filter(s => s.alive && s.units.some(u => u.alive)); return g.selection.filter(s => s.side === 0 && !g.opt.aivai); },
  setSel(list, add) {
    const g = this.game; if (!g) return; let L = add ? (g.selection || []).slice() : []; for (const s of list) if (!L.includes(s)) L.push(s);
    g.selection = L; g.selected = L[0] || null; g.selUnit = g.selected ? g.selected.units.find(u => u.alive) : null; this.selSig = '';
  },
  boxSelect(b, add) {
    const g = this.game, o = {}; const x0 = Math.min(b.x0, b.x1), x1 = Math.max(b.x0, b.x1), y0 = Math.min(b.y0, b.y1), y1 = Math.max(b.y0, b.y1); const hit = [];
    for (const sq of g.squads) { if (!sq.alive || sq.side !== 0) continue; for (const u of sq.units) { if (!u.alive) continue; const v = R3D.units.view(u); R3D.project(u.x, u.y, (v ? v.root.position.y + v.h * 0.5 : 1), o); if (o.vis && o.x >= x0 && o.x <= x1 && o.y >= y0 && o.y <= y1) { hit.push(sq); break; } } }
    if (hit.length) { this.setSel(hit, add); this.click(); if (typeof VoiceLines !== 'undefined' && VoiceLines.select) try { VoiceLines.select(g, hit[0]); } catch (er) { } } else if (!add) this.setSel([]);
  },
  structAt(wx, wy) { const g = this.game; let best = null, bd = 1e9; for (const s of g.structs) { if (!s.alive) continue; const d = U.dist(wx, wy, s.x, s.y); if (d < s.r + 18 && d < bd) { bd = d; best = s; } } return best; },
  command(sx, sy, amove) {
    const g = this.game, sel = this.mySel(); if (!sel.length) return false; const [wx, wy] = R3D.screenToWorld(sx, sy);
    const u = R3D.unitAt(sx, sy); const st = !u && this.structAt(wx, wy);
    const tgt = u && u.side !== 0 && u.squad ? u.squad : st && st.side !== 0 && st.side !== 2 ? st : null;
    if (tgt) { g.commandAttack(sel, tgt); const p = tgt.units ? tgt.center() : [tgt.x, tgt.y]; R3D.fx.ring(p[0], p[1], tgt.isStruct ? tgt.r : 30, 8, 0xff4030, 0.6); this.toast(sel.length > 1 ? `${sel.length} squads attacking` : `Attacking ${tgt.def ? tgt.def.name : 'target'}`); }
    else { g.commandMove(sel, wx, wy, amove); for (const s of sel) R3D.fx.ring(s.order.x, s.order.y, 4, 24, amove ? 0xff9040 : 0xffe060, 0.5); }
    if (typeof VoiceLines !== 'undefined') VoiceLines.order(g, sel[0]); this.selSig = ''; this.click(); return true;
  },
  setGroup(n, add) {
    const g = this.game, sel = this.mySel(); if (!g) return; g.groups = g.groups || {};
    if (!sel.length) { if (!add) { delete g.groups[n]; this.toast(`Group ${n} cleared`); } this.drawGroups(); return; }
    const cur = add ? (g.groups[n] || []).filter(s => s.alive) : []; for (const s of sel) if (!cur.includes(s)) cur.push(s);
    g.groups[n] = cur; this.toast(`Group ${n}: ${cur.length} squad${cur.length > 1 ? 's' : ''}`); this.click(); this.drawGroups();
  },
  recallGroup(n) {
    const g = this.game; const L = g && g.groups && (g.groups[n] || []).filter(s => s.alive && s.units.some(u => u.alive)); if (!L || !L.length) return;
    g.groups[n] = L; const now = performance.now();
    if (this.lastGroup && this.lastGroup.n === n && now - this.lastGroup.t < 450) { let x = 0, y = 0; for (const s of L) { const c = s.center(); x += c[0]; y += c[1]; } R3D.camFocus(x / L.length, y / L.length); this.manualT = 6; }
    this.lastGroup = { n, t: now }; this.setSel(L); this.click(); this.drawGroups();
  },
  drawGroups() {
    const g = this.game, el = $('#cgroups'); if (!el || !g) return; const G = g.groups || {}; const sel = g.selection || [];
    const sig = Object.keys(G).map(n => n + ':' + G[n].filter(s => s.alive).length + (G[n].length && G[n].every(s => sel.includes(s)) ? '*' : '')).join(',');
    if (sig === this.grpSig) return; this.grpSig = sig;
    el.innerHTML = Object.keys(G).filter(n => G[n].some(s => s.alive)).map(n => { const L = G[n].filter(s => s.alive); const men = L.reduce((a, s) => a + s.units.filter(u => u.alive).length, 0); return `<button data-grp="${n}" class="${L.every(s => sel.includes(s)) ? 'on' : ''}" title="${L.map(s => s.def.name).join(', ')}"><b>${n}</b>${men}</button>`; }).join('');
    el.querySelectorAll('[data-grp]').forEach(b => b.onclick = () => this.recallGroup(+b.dataset.grp));
  },
  // ---------- input ----------
  bindInput() {
    const cv = this.canvas; const fpA = () => R3D.fp && R3D.fp.active;
    addEventListener('keydown', e => {
      const k = e.key.toLowerCase(); if (e.target && e.target.tagName === 'INPUT') return; this.keys[k] = true; const g = this.game;
      if (k === 'escape') { const scr = [...document.querySelectorAll('.screen.on')].find(x => x.id !== 'scr-main' && x.querySelector('.back')); if (scr && !document.body.classList.contains('cs-active')) { scr.querySelector('.back').click(); e.preventDefault(); return; } }
      if (fpA()) { R3D.fp.keys[k] = true; if (k === 'f' || k === 'escape') { R3D.fp.exit(); e.preventDefault(); } else if (k >= '1' && k <= '3') R3D.fp.ability(+k - 1); else if (k === ' ') e.preventDefault(); return; }
      if (!g) return; const pv = !g.opt.aivai;
      const dg = /^(Digit|Numpad)([1-9])$/.exec(e.code || ''); const num = dg ? +dg[2] : 0;
      if (num && pv) {
        const mod = e.ctrlKey || e.metaKey, rts = this.settings.numkeys === 'groups';
        if (mod) { this.setGroup(num, e.shiftKey); e.preventDefault(); }
        else if (rts ? !e.altKey : e.shiftKey) { this.recallGroup(num); e.preventDefault(); }
        else { const u = FACTIONS[g.sides[0].faction].units[num - 1]; if (u) this.buy(u); if (e.altKey) e.preventDefault(); }
      }
      if ((k === 'q' || k === 'e') && pv) this.powerArm = this.powerArm === 'qe'.indexOf(k) ? -1 : 'qe'.indexOf(k);
      if (k === 'f') { const u = g.selUnit && g.selUnit.alive ? g.selUnit : g.selected && g.selected.units.find(x => x.alive); if (u) this.possess(u); }
      if (k === 'r' && pv && g.retreatSquad) { const L = this.mySel(); for (const s of L) g.retreatSquad(s); }
      if (k === 'a' && (e.ctrlKey || e.metaKey) && pv) { this.setSel(g.squads.filter(s => s.alive && s.side === 0)); e.preventDefault(); }
      if (k === 'g' && pv) { const L = this.mySel(); for (const s of L) g.releaseSquad(s); if (L.length) this.toast('Squads returned to commander control'); this.selSig = ''; }
      if (k === 'b' && pv) { this.amoveArm = !this.amoveArm && this.mySel().length > 0; }
      if (k === 'h') { const h = g.hq[0]; R3D.camFocus(h.x + 200, h.y); this.manualT = 6; }
      if (k === ' ') { this.setPause(!g.paused); e.preventDefault(); }
      if (k === 'tab') { const s = [0.5, 1, 2, 4]; g.speed = s[(s.indexOf(g.speed) + 1) % s.length]; e.preventDefault(); }
      if (k === 'escape') { if (this.powerArm >= 0) this.powerArm = -1; else if (this.amoveArm) this.amoveArm = false; else if (g.selected) this.setSel([]); else this.setPause(!g.paused); }
      if (k === 'c' && g.opt.aivai) { this.noDirector = !this.noDirector; this.toast('Camera director ' + (this.noDirector ? 'off' : 'on')); }
    });
    addEventListener('keyup', e => { const k = e.key.toLowerCase(); this.keys[k] = false; if (R3D.fp) R3D.fp.keys[k] = false; });
    addEventListener('blur', () => { this.keys = {}; if (R3D.fp) { R3D.fp.keys = {}; R3D.fp.fire = false; } });
    addEventListener('mousemove', e => { this.mouse = { x: e.clientX, y: e.clientY }; if (fpA()) { if (document.pointerLockElement) R3D.fp.onMouseMove(e.movementX, e.movementY); return; } const d = this.drag; if (!d) return; const mx = e.clientX - d.x, my = e.clientY - d.y; if (d.box) { if (Math.abs(mx) + Math.abs(my) > 6) d.moved = true; if (d.moved) this.dragBox = { x0: d.x, y0: d.y, x1: e.clientX, y1: e.clientY }; return; } if (d.rot) { R3D.camRotate(-mx * 0.006, my * 0.004); d.x = e.clientX; d.y = e.clientY; this.manualT = 6; } else if (d.pan) { if (Math.abs(mx) + Math.abs(my) > 4) d.moved = true; if (d.moved) { const s = R3D.cam.dist * 0.0021; R3D.camPan(-mx * s, -my * s * 1.3); d.x = e.clientX; d.y = e.clientY; this.manualT = 6; } } });
    cv.addEventListener('contextmenu', e => e.preventDefault());
    cv.addEventListener('mousedown', e => {
      const g = this.game; if (fpA()) { if (!document.pointerLockElement) { try { cv.requestPointerLock(); } catch (er) { } } if (e.button === 0) R3D.fp.fire = true; if (e.button === 2) R3D.fp.ability(0); return; } if (!g) return;
      if (e.button === 1) { this.drag = { x: e.clientX, y: e.clientY, rot: true }; e.preventDefault(); return; }
      if (e.button === 2) { this.drag = { x: e.clientX, y: e.clientY, rot: true, rclick: true, sx: e.clientX, sy: e.clientY }; return; }
      if (e.button === 0) {
        const [wx, wy] = R3D.screenToWorld(e.clientX, e.clientY);
        if (this.powerArm >= 0) { if (g.usePower(0, this.powerArm, wx, wy)) { this.powerArm = -1; } else try { Audio.play('hover'); } catch (er) { } return; }
        const u = R3D.unitAt(e.clientX, e.clientY);
        if (this.amoveArm) { this.amoveArm = false; this.command(e.clientX, e.clientY, true); return; }
        if (u) { const now = performance.now(); if (this.lastClick && this.lastClick.u === u && now - this.lastClick.t < 400) { this.possess(u); this.lastClick = null; return; } this.lastClick = { u, t: now };
          if (e.shiftKey && u.side === 0 && g.selection && g.selection.includes(u.squad)) this.setSel(g.selection.filter(s => s !== u.squad)); else this.setSel([u.squad], e.shiftKey && u.side === 0 && (g.selected ? g.selected.side === 0 : true)); g.selUnit = u; this.click(); return; }
        if (g.opt.aivai) { this.setSel([]); this.drag = { x: e.clientX, y: e.clientY, pan: true }; return; }
        this.drag = { x: e.clientX, y: e.clientY, box: true, shift: e.shiftKey };
      }
    });
    addEventListener('mouseup', e => {
      if (fpA()) { if (e.button === 0) R3D.fp.fire = false; return; } const d = this.drag; this.drag = null; const g = this.game; if (!g || !d) return;
      if (d.box) { const b = this.dragBox; this.dragBox = null; if (b && d.moved) this.boxSelect(b, d.shift); else if (!d.shift) this.setSel([]); return; }
      if (d.rclick && Math.hypot(e.clientX - d.sx, e.clientY - d.sy) < 5 && !g.opt.aivai) { this.amoveArm = false; this.command(e.clientX, e.clientY, e.ctrlKey || e.altKey); }
    });
    cv.addEventListener('wheel', e => { if (fpA()) return; R3D.camZoom(e.deltaY > 0 ? 1.12 : 0.89); this.manualT = 4; e.preventDefault(); }, { passive: false });
    $('#minimap').addEventListener('mousedown', e => { const g = this.game; if (!g) return; const r = e.target.getBoundingClientRect(); const mm = ev => { R3D.camFocus((ev.clientX - r.left) / r.width * g.world.pw, (ev.clientY - r.top) / r.height * g.world.ph, true); this.manualT = 6; }; mm(e); const mv = ev => mm(ev); const up = () => { removeEventListener('mousemove', mv); removeEventListener('mouseup', up); }; addEventListener('mousemove', mv); addEventListener('mouseup', up); });
    document.addEventListener('pointerlockchange', () => { });
  }
};
const Voice = Audio.Voice;
window.addEventListener('load', () => UI.init());
