// ---------- Story cutscenes: still-frame "anime" player (Ken Burns, crossfades, subtitles, narration VO) ----------
// Data first (STORY), then the player (Cutscene). Images: assets/story/<img>.webp, narration: assets/story/vo/<scene>_<frame>_<line>.mp3
'use strict';
// who -> name tag shown under the letterbox. 'n' is the narrator (no tag).
const STORY_CAST = {
  n: { name: '' },
  varn: { name: 'Colonel Ilsa Varn', color: '#c9a43a' }, voss: { name: 'Sergeant Dane Voss', color: '#9aae6a' },
  ferrik: { name: 'Magos Ferrik', color: '#7ae0a0' }, hale: { name: 'Captain Mara Hale', color: '#e08a5a' },
  gutrot: { name: 'Warboss Gutrot Snagga', color: '#9ac83a' }, tzalok: { name: 'Sun-King Tzalok', color: '#e0c040' },
  ylvaine: { name: 'Farseer Ylvaine Duskwhisper', color: '#3ad0b0' }, xhul: { name: 'Emissary Xhul-Vaar', color: '#b040ff' },
  regent: { name: 'The Pale Regent', color: '#70d8ff' }, sythra: { name: 'Sythra, the Velvet Tyrant', color: '#ff4a5a' }
};
// kb (Ken Burns move): in, out, l, r, up, down
const STORY = {
  intro: { title: 'The Ashguard Chronicle', frames: [
    { img: 'i01_veil', kb: 'in', lines: [{ who: 'n', t: 'In the four hundred and twelfth year of the Reclamation, the sky above Kharon\'s Reach tore open.' }, { who: 'n', t: 'The priests named it the Veil Breach. The soldiers called it the Wound.' }] },
    { img: 'i02_dominion', kb: 'r', lines: [{ who: 'n', t: 'For nine thousand years the Solar Dominion has held its stars by numbers, steel and faith in the Undying Sun.' }, { who: 'n', t: 'It does not surrender a world. Not even a dead one.' }] },
    { img: 'i03_horde', kb: 'out', lines: [{ who: 'n', t: 'But the Wound was hungry, and it called. Scrap-hordes and saurian kings. Thinking ooze. The restless dead.' }, { who: 'n', t: 'And behind them all, the burning courts of Vharz.' }] },
    { img: 'i04_kharon', kb: 'l', lines: [{ who: 'n', t: 'Kharon\'s Reach was a graveyard long before the Breach: trenches and bones from a war no one remembers.' }, { who: 'n', t: 'Now the bones have begun to listen.' }] },
    { img: 'i05_landing', kb: 'in', lines: [{ who: 'n', t: 'The Dominion sent the seventy-seventh Ashguard. Forty thousand guardsmen. Three tank companies.' }, { who: 'n', t: 'Not enough. It is never enough.' }] },
    { img: 'i06_varn', kb: 'in', lines: [{ who: 'n', t: 'And it sent Colonel Ilsa Varn, who has never once retreated.' }, { who: 'varn', t: 'Ashguard. We hold this world, or we die on it. There is no third choice.' }] },
    { img: 'i07_trench', kb: 'r', lines: [{ who: 'n', t: 'Every power on Kharon wants the Wound. Some would seal it. Some would burn the world to close it.' }, { who: 'n', t: 'Some would feed it until it swallows the stars.' }] },
    { img: 'i08_banner', kb: 'up', lines: [{ who: 'n', t: 'None of them will ask the Ashguard\'s permission.' }, { who: 'varn', t: 'Fix bayonets.' }] }
  ] },
  m1: { frames: [
    { img: 'i05_landing', kb: 'out', lines: [{ who: 'n', t: 'Day one. The landers come down through ash and static onto the old Kharon line.' }] },
    { img: 'm1_gutrot', kb: 'in', lines: [{ who: 'n', t: 'Warboss Gutrot Snagga got here first. He does not know why he came. He knows the humans have shiny things.' }, { who: 'gutrot', t: 'Oi! More humies! Dat\'s more stuff to krump!' }] },
    { img: 'i06_varn', kb: 'in', lines: [{ who: 'varn', t: 'All companies. The fire step ahead is ours by right. Take it back.' }] },
    { img: 'm1_charge', kb: 'up', lines: [{ who: 'n', t: 'The reclamation begins the way it always does. Uphill, and under fire.' }] }
  ] },
  m2: { frames: [
    { img: 'm2_vesh', kb: 'r', lines: [{ who: 'n', t: 'Vesh. A hive-city of three million, burning from the canal outward.' }] },
    { img: 'm2_tzalok', kb: 'in', lines: [{ who: 'n', t: 'Sun-King Tzalok has come for the temple under the Grand Bridge. His charts call the Breach the Wound in Heaven.' }, { who: 'tzalok', t: 'It will be burned shut with solar fire. Warm-bloods standing near it are a regrettable detail.' }] },
    { img: 'i06_varn', kb: 'l', lines: [{ who: 'varn', t: 'The evacuation needs five minutes. That is what we will give them.' }] }
  ] },
  m3: { frames: [
    { img: 'c_hale', kb: 'in', lines: [{ who: 'n', t: 'Port Saltmarsh. Two crippled Bastion tanks, and every shell the regiment has left.' }, { who: 'hale', t: 'Engines are running rough, Colonel. But they are running.' }] },
    { img: 'm1_gutrot', kb: 'out', lines: [{ who: 'n', t: 'Gutrot wants the tanks. Gutrot always wants the tanks.' }] },
    { img: 'c_voss', kb: 'r', lines: [{ who: 'voss', t: 'Stay on those hulls, lads. A tank without infantry is a coffin.' }] }
  ] },
  m4: { frames: [
    { img: 'm4_shrine', kb: 'up', lines: [{ who: 'n', t: 'In the Verdant Shrine, the Sylvaris raise a spire of moonlight into the Breach.' }] },
    { img: 'm4_ylvaine', kb: 'in', lines: [{ who: 'ylvaine', t: 'My ancestors sealed this wound once. I will seal it again. Stand aside, child of the Sun.' }] },
    { img: 'c_ferrik', kb: 'in', lines: [{ who: 'ferrik', t: 'Her beacon reads as an amplifier, Colonel. It will tear the Veil wider. Probably.' }] },
    { img: 'i06_varn', kb: 'out', lines: [{ who: 'varn', t: 'Probably is not a word I stake a world on. Bring that spire down.' }] }
  ] },
  m5: { frames: [
    { img: 'm5_foundry', kb: 'in', lines: [{ who: 'n', t: 'The Ashfall Foundry: the only forge on Kharon able to arm the regiment, swallowed whole by something that thinks in bubbles.' }] },
    { img: 'c_ferrik', kb: 'l', lines: [{ who: 'ferrik', t: 'The Nucleus is not an enemy, Colonel. It is an appetite with a vocabulary.' }] },
    { img: 'c_voss', kb: 'in', lines: [{ who: 'voss', t: 'Then we burn the vocabulary out of it, sir.' }] }
  ] },
  m6: { frames: [
    { img: 'm6_canyon', kb: 'in', lines: [{ who: 'n', t: 'Redwall Canyon. Captain Hale\'s company went in three days ago. One vox burst came out.' }] },
    { img: 'm6_hale', kb: 'in', lines: [{ who: 'hale', t: 'North Saddle... surrounded... still here...' }] },
    { img: 'i06_varn', kb: 'r', lines: [{ who: 'varn', t: 'We do not leave our own in the dust. Mount up.' }] }
  ] },
  m7: { frames: [
    { img: 'm7_relay', kb: 'up', lines: [{ who: 'n', t: 'Every vox channel off-world went silent in a single night. The Zh\'kari had taken the Frozen Relay.' }] },
    { img: 'm7_xhul', kb: 'in', lines: [{ who: 'xhul', t: 'Your species was not invited. Please leave the instrument.' }] },
    { img: 'c_hale', kb: 'out', lines: [{ who: 'hale', t: 'I saw what answered the last time they called, Colonel. Don\'t let anything answer.' }] }
  ] },
  m8: { frames: [
    { img: 'i04_kharon', kb: 'r', lines: [{ who: 'n', t: 'The reply came from Ur-Khet, the necropolis, where the Pale Regent keeps his court of the dead.' }] },
    { img: 'm8_regent', kb: 'in', lines: [{ who: 'n', t: 'He was Lord-Governor Aurek Casimir once. He signed Ilsa Varn\'s commission. He was the first to crack the Veil.' }, { who: 'regent', t: 'Go home, child. There is nothing here but regret.' }] },
    { img: 'i06_varn', kb: 'in', lines: [{ who: 'varn', t: 'Then you know why I cannot.' }] }
  ] },
  m9: { frames: [
    { img: 'm8_regent', kb: 'out', lines: [{ who: 'n', t: 'The Regent confessed. The Zh\'kari gave him the words. He spoke them at Hallowmount to save his dying world.' }, { who: 'regent', t: 'Something came through first. It has held the wound open ever since. It feeds on every death on Kharon.' }] },
    { img: 'c_ferrik', kb: 'in', lines: [{ who: 'ferrik', t: 'Every battle widens the Breach, Colonel. Every one. Including ours.' }] },
    { img: 'm9_citadel', kb: 'r', lines: [{ who: 'varn', t: 'Then we have been feeding her for a year. Breach those walls. It ends at the source.' }] },
    { img: 'm9_sythra', kb: 'in', lines: [{ who: 'sythra', t: 'Come in, little colonel. I have kept the fires lit.' }] }
  ] },
  m10: { frames: [
    { img: 'm10_night', kb: 'r', lines: [{ who: 'n', t: 'Sythra knows what Ferrik carries. Her whole legion falls on the Kharon line in one night, where it all began.' }] },
    { img: 'c_voss', kb: 'in', lines: [{ who: 'voss', t: 'They are on the wire, Colonel. All of them.' }] },
    { img: 'i06_varn', kb: 'in', lines: [{ who: 'varn', t: 'Good. Then everything can die here. Not one step back.' }] }
  ] },
  m11: { frames: [
    { img: 'm11_vesh', kb: 'l', lines: [{ who: 'n', t: 'Vesh is a corpse now. The Zh\'kari pick over its bones for the thing Ferrik needs: the resonance of the canal.' }] },
    { img: 'c_ferrik', kb: 'in', lines: [{ who: 'ferrik', t: 'Six districts on both banks, Colonel. Give me that, and I can give you the Breach.' }] },
    { img: 'm7_xhul', kb: 'out', lines: [{ who: 'xhul', t: 'You broke our instrument. We will take yours.' }] }
  ] },
  m12: { frames: [
    { img: 'm12_march', kb: 'r', lines: [{ who: 'n', t: 'What remains of the seventy-seventh marches into the Wound. Eleven hundred souls, out of forty thousand.' }] },
    { img: 'm12_tyrant', kb: 'up', lines: [{ who: 'sythra', t: 'You came all this way to give me the last of them. Ilsa, you shouldn\'t have.' }] },
    { img: 'i06_varn', kb: 'in', lines: [{ who: 'varn', t: 'For every soldier we buried on this world. Forward, Ashguard.' }] }
  ] },
  ending: { title: 'Epilogue', frames: [
    { img: 'e1_fall', kb: 'in', lines: [{ who: 'n', t: 'The Velvet Tyrant fell screaming into her own spire, and the Hellspire broke.' }] },
    { img: 'e2_close', kb: 'up', lines: [{ who: 'n', t: 'Ferrik spoke the Regent\'s words backwards, and the Wound in Heaven sewed itself shut with a sound like a cathedral bell.' }] },
    { img: 'e3_dawn', kb: 'r', lines: [{ who: 'n', t: 'Dawn came to Kharon\'s Reach for the first time in a year. The Ashguard counted their dead. It took nine days.' }] },
    { img: 'e4_varn', kb: 'in', lines: [{ who: 'varn', t: 'Mark the graves. Every one of them. They held.' }] },
    { img: 'm4_shrine', kb: 'out', lines: [{ who: 'n', t: 'Far away, under the trees, a Farseer watched the sky and did not smile.' }, { who: 'ylvaine', t: 'It holds. For now.' }] }
  ] }
};

const Cutscene = (() => {
  const IMG = 'assets/story/', VO = 'assets/story/vo/';
  const KB = { in: ['scale(1.02) translate(0,0)', 'scale(1.14) translate(-1%,-1%)'], out: ['scale(1.16) translate(1%,1%)', 'scale(1.03) translate(0,0)'],
    l: ['scale(1.12) translate(3%,0)', 'scale(1.12) translate(-3%,0)'], r: ['scale(1.12) translate(-3%,0)', 'scale(1.12) translate(3%,0)'],
    up: ['scale(1.12) translate(0,3%)', 'scale(1.12) translate(0,-2.5%)'], down: ['scale(1.12) translate(0,-2.5%)', 'scale(1.12) translate(0,3%)'] };
  let root = null, cur = null; // cur = running playback state
  const store = () => (typeof U !== 'undefined' && U.store) ? U.store : { get: (k, d) => d, set: () => { } };
  function seen(id) { return !!(store().get('story_seen', {}) || {})[id]; }
  function markSeen(id) { const s = store().get('story_seen', {}) || {}; s[id] = 1; store().set('story_seen', s); }
  function has(id) { return !!STORY[id]; }
  function vol() { try { const s = Audio.settings; return s.voice === false ? 0 : Math.max(0, Math.min(1, (s.voiceVol ?? 1) * (s.master ?? 0.7) * 1.25)); } catch (e) { return 0.8; } }
  function build() {
    if (root) return root;
    root = document.createElement('div'); root.id = 'cs'; root.className = 'cs-root';
    root.innerHTML = '<div class="cs-stage"><div class="cs-img"></div><div class="cs-img"></div><div class="cs-grade"></div></div>' +
      '<div class="cs-bar cs-top"></div><div class="cs-bar cs-bot"></div>' +
      '<div class="cs-title"><small></small><b></b></div>' +
      '<div class="cs-sub"><div class="cs-name"></div><div class="cs-text"></div></div>' +
      '<button class="cs-skip" type="button">Skip <span>&#9656;</span></button>' +
      '<div class="cs-hold"><i></i></div><div class="cs-hint">Click: next line &middot; Hold, Space or Esc: skip</div><div class="cs-fade"></div>';
    document.body.appendChild(root); return root;
  }
  const wait = (ms, st) => new Promise(res => { const t = setTimeout(res, ms); st.timers.push(t); st.wakers.push(res); });
  function preload(sc, id) {
    const imgs = [...new Set(sc.frames.map(f => f.img))].map(n => new Promise(res => { const i = new Image(); i.onload = i.onerror = () => res(); i.src = IMG + n + '.webp'; }));
    return Promise.race([Promise.all(imgs), new Promise(r => setTimeout(r, 2500))]);
  }
  function showFrame(st, f, i) {
    const layers = root.querySelectorAll('.cs-img'); const el = layers[i % 2], old = layers[(i + 1) % 2];
    el.style.backgroundImage = `url("${IMG}${f.img}.webp")`;
    const est = f.lines.reduce((a, l) => a + 1.6 + l.t.length * 0.06, 2) * 1000;
    try { if (el._kb) el._kb.cancel(); const k = KB[f.kb] || KB.in; el._kb = el.animate([{ transform: k[0] }, { transform: k[1] }], { duration: est + 2500, easing: 'linear', fill: 'forwards' }); } catch (e) { }
    el.classList.add('on'); old.classList.remove('on');
  }
  function sub(who, text) {
    const c = STORY_CAST[who] || { name: who }; const s = root.querySelector('.cs-sub');
    s.classList.remove('on'); void s.offsetWidth;
    root.querySelector('.cs-name').textContent = c.name || ''; root.querySelector('.cs-name').style.color = c.color || '';
    s.classList.toggle('narr', !c.name); root.querySelector('.cs-text').textContent = text; s.classList.add('on');
  }
  // play one line: VO if available, else timed by text length; resolves early on skip/advance
  function line(st, id, fi, li, L) {
    return new Promise(res => {
      if (st.done) return res(); let fin = false; const minMs = 1400 + L.t.length * 52; const t0 = performance.now();
      const end = () => { if (fin) return; fin = true; clearTimeout(tm); if (a) { a.onended = a.onerror = null; try { a.pause(); } catch (e) { } } st.adv = null; res(); };
      st.adv = end; sub(L.who, L.t);
      let a = null, tm = setTimeout(end, minMs + 600); const v = vol();
      if (v > 0) {
        a = new window.Audio(`${VO}${id}_${fi}_${li}.mp3`); a.volume = v; st.audio = a;
        a.onloadedmetadata = () => { if (fin) return; clearTimeout(tm); tm = setTimeout(end, Math.max(minMs * 0.6, a.duration * 1000 + 450) + 4000); };
        a.onended = () => { const left = Math.max(0, minMs * 0.55 - (performance.now() - t0)); clearTimeout(tm); tm = setTimeout(end, 380 + left); };
        a.onerror = () => { }; const p = a.play(); if (p && p.catch) p.catch(() => { });
      }
    });
  }
  function onKey(e) {
    if (!cur) return; const k = e.key;
    if (k === 'Escape' || k === ' ' || k === 'Spacebar') { e.preventDefault(); e.stopPropagation(); skip(); }
    else if (k === 'Enter' || k === 'ArrowRight') { e.preventDefault(); e.stopPropagation(); if (cur.adv) cur.adv(); }
    else e.stopPropagation();
  }
  function bindInput(st) {
    const hold = root.querySelector('.cs-hold'); let ht = null, downAt = 0;
    const down = e => { if (e.target.closest('.cs-skip')) return; if (e.button !== undefined && e.button !== 0) return; downAt = performance.now(); hold.classList.add('on'); ht = setTimeout(() => { hold.classList.remove('on'); skip(); }, 850); };
    const up = e => { if (!downAt) return; const dt = performance.now() - downAt; downAt = 0; clearTimeout(ht); hold.classList.remove('on'); if (dt < 350 && cur && cur.adv) cur.adv(); };
    root.onpointerdown = down; root.onpointerup = up; root.onpointerleave = () => { downAt = 0; clearTimeout(ht); hold.classList.remove('on'); };
    root.querySelector('.cs-skip').onclick = e => { e.stopPropagation(); skip(); };
    window.addEventListener('keydown', onKey, true);
  }
  function skip() { const st = cur; if (!st || st.done) return; st.done = true; st.skipped = true; if (st.adv) st.adv(); st.wakers.forEach(w => w()); }
  // play(id, {title}) -> Promise<{skipped}>; marks the scene as seen
  async function play(id, o = {}) {
    const sc = STORY[id]; if (!sc) return { skipped: false, missing: true };
    if (cur) skip();
    build(); const st = cur = { id, done: false, skipped: false, timers: [], wakers: [], adv: null, audio: null };
    try { Voice.cancel(); } catch (e) { } try { Audio.init && Audio.init(); } catch (e) { } try { Audio.Music.cue('calm'); } catch (e) { }
    root.querySelectorAll('.cs-img').forEach(e => { e.classList.remove('on'); e.style.backgroundImage = ''; });
    root.querySelector('.cs-sub').classList.remove('on');
    const ttl = o.title || sc.title || ''; const sm = o.kicker || (id === 'intro' ? 'FireFront' : id === 'ending' ? 'The Ashguard Chronicle' : 'The Ashguard Chronicle');
    root.querySelector('.cs-title b').textContent = ttl; root.querySelector('.cs-title small').textContent = ttl ? sm : '';
    root.classList.add('on', 'black'); document.body.classList.add('cs-active'); bindInput(st);
    await preload(sc, id); if (!st.done) await wait(250, st);
    root.classList.remove('black');
    if (ttl && !st.done) { root.classList.add('titled'); await wait(2000, st); root.classList.remove('titled'); if (!st.done) await wait(500, st); }
    for (let fi = 0; fi < sc.frames.length && !st.done; fi++) {
      const f = sc.frames[fi]; showFrame(st, f, fi); await wait(fi === 0 ? 600 : 750, st);
      for (let li = 0; li < f.lines.length && !st.done; li++) await line(st, id, fi, li, f.lines[li]);
      if (!st.done) { root.querySelector('.cs-sub').classList.remove('on'); await wait(350, st); }
    }
    // outro: fade to black, then hide
    st.timers.forEach(clearTimeout); if (st.audio) { try { st.audio.pause(); } catch (e) { } }
    root.querySelector('.cs-sub').classList.remove('on'); root.classList.add('black');
    await new Promise(r => setTimeout(r, st.skipped ? 260 : 900));
    window.removeEventListener('keydown', onKey, true); root.onpointerdown = root.onpointerup = root.onpointerleave = null;
    if (cur === st) { cur = null; root.classList.remove('on', 'black', 'titled'); document.body.classList.remove('cs-active'); }
    markSeen(id); return { skipped: st.skipped };
  }
  return { play, has, seen, markSeen, skip, get playing() { return !!cur; }, data: STORY };
})();
