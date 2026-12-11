// collect every voiced line: [text, speakerKey, faction]
const fs = require('fs'), R = '/home/user/ironveil/js/';
global.window = global; const src = ['util.js', 'factions.js', 'voicelines.js'].map(f => fs.readFileSync(R + f, 'utf8')).join('\n');
eval(src + ';global.FACTIONS=FACTIONS;global.VOICELINES=VOICELINES;');
const out = new Map(); const add = (t, sp, fac, cat) => { if (typeof t !== 'string' || !t.trim()) return; const k = sp + '|' + t; if (!out.has(k)) out.set(k, { text: t, speaker: sp, faction: fac, cat }); };
for (const k in VOICELINES) { const L = VOICELINES[k]; const fac = k.split('_')[0]; for (const cat in L) if (Array.isArray(L[cat])) L[cat].forEach(t => add(t, k, fac, cat)); }
for (const f in FACTIONS) { const L = FACTIONS[f].lines || {}; for (const cat in L) L[cat].forEach(t => add(t, 'leader_' + f, f, cat)); }
const camp = fs.readFileSync(R + 'campaign.js', 'utf8'); for (const m of camp.matchAll(/speech: *(\[[^\]]*\]|'(?:[^'\\]|\\.)*')/g)) { const v = eval(m[1]); (Array.isArray(v) ? v : [v]).forEach(t => add(t, 'leader_human', 'human', 'brief')); }
const arr = [...out.values()]; fs.writeFileSync(__dirname + '/lines.json', JSON.stringify(arr, null, 0));
const by = {}; for (const a of arr) by[a.speaker] = (by[a.speaker] || 0) + 1; console.log(arr.length, 'lines,', Object.keys(by).length, 'speakers'); console.log(Object.entries(by).map(e => e.join(':')).join(' '));
