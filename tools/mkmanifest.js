// merges the model manifests into assets/models/manifest.js (global MODEL_MANIFEST)
const fs = require('fs'), d = __dirname + '/../assets/models/'; const rd = f => { try { return JSON.parse(fs.readFileSync(d + f, 'utf8')); } catch (e) { return {}; } };
const u = rd('manifest_units.json'), e = rd('manifest_env.json'); const have = f => f && fs.existsSync(d + f);
const M = { units: {}, props: {}, structs: {}, kit: e.kit || {}, misc: {}, decor: {} };
for (const k in (u.units || u)) { const v = (u.units || u)[k]; if (v && have(v.file)) M.units[k] = v; }
for (const k in (e.props || {})) { const v = e.props[k]; const files = (v.files || [v.file]).filter(have); if (files.length) M.props[k] = Object.assign({}, v, { files }); }
for (const k in (e.structs || {})) if (have(e.structs[k].file)) M.structs[k] = e.structs[k];
for (const k in (e.decor || {})) if (have(e.decor[k].file)) M.decor[k] = e.decor[k];
for (const f of ['debris.glb', 'supply.glb', 'flag.glb']) if (have(f)) M.misc[f] = 1;
fs.writeFileSync(d + 'manifest.js', 'const MODEL_MANIFEST = ' + JSON.stringify(M) + ';\n'); console.log('units', Object.keys(M.units).length, 'props', Object.keys(M.props).length, 'structs', Object.keys(M.structs).length, 'kit', Object.keys(M.kit).length, 'decor', Object.keys(M.decor).length);
