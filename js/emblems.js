// Faction emblems as SVG (used in menus, HUD, codex, loading and end screens)
'use strict';
const EMBLEMS = (() => {
  const W = (id, c1, c2, body) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 220" class="emblem"><defs>
<linearGradient id="m_${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff8e0"/><stop offset=".35" stop-color="${c1}"/><stop offset="1" stop-color="${c2}"/></linearGradient>
<linearGradient id="b_${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2a2622"/><stop offset="1" stop-color="#0c0b0a"/></linearGradient>
<filter id="g_${id}" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="3" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs>
<path d="M100 6 L186 34 V112 C186 162 146 196 100 214 C54 196 14 162 14 112 V34 Z" fill="url(#b_${id})" stroke="url(#m_${id})" stroke-width="7"/>
<path d="M100 20 L172 44 V112 C172 154 139 183 100 199 C61 183 28 154 28 112 V44 Z" fill="none" stroke="${c2}" stroke-width="2" opacity=".7"/>
<g fill="url(#m_${id})" stroke="#140c06" stroke-width="2" stroke-linejoin="round" filter="url(#g_${id})">${body}</g></svg>`;
  const rays = (cx, cy, n, r0, r1, w) => { let s = ''; for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2 - Math.PI / 2, b = w / r0; s += `M${cx + Math.cos(a - b) * r0} ${cy + Math.sin(a - b) * r0} L${cx + Math.cos(a) * r1} ${cy + Math.sin(a) * r1} L${cx + Math.cos(a + b) * r0} ${cy + Math.sin(a + b) * r0} Z `; } return s; };
  const hex = (cx, cy, r) => { let s = ''; for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2 + Math.PI / 6; s += (i ? 'L' : 'M') + (cx + Math.cos(a) * r) + ' ' + (cy + Math.sin(a) * r) + ' '; } return s + 'Z'; };
  const cog = (cx, cy, r0, r1, n) => { let s = ''; for (let i = 0; i < n * 2; i++) { const a0 = i / (n * 2) * Math.PI * 2, a1 = (i + 1) / (n * 2) * Math.PI * 2; const r = i % 2 ? r0 : r1; s += (i ? 'L' : 'M') + (cx + Math.cos(a0) * r) + ' ' + (cy + Math.sin(a0) * r) + ' L' + (cx + Math.cos(a1) * r) + ' ' + (cy + Math.sin(a1) * r) + ' '; } return s + 'Z'; };
  const E = {
    // Solar Dominion: winged sun over an upright sword
    human: W('human', '#e8b84a', '#7a4a10', `<path d="${rays(100, 92, 16, 30, 54, 7)}"/><circle cx="100" cy="92" r="27"/><circle cx="100" cy="92" r="15" fill="#1a1208"/><circle cx="100" cy="92" r="9"/>
<path d="M70 104 C52 96 38 84 30 66 C44 76 56 80 66 82 C52 72 44 60 42 46 C54 60 66 68 76 72 Z"/><path d="M130 104 C148 96 162 84 170 66 C156 76 144 80 134 82 C148 72 156 60 158 46 C146 60 134 68 124 72 Z"/>
<path d="M94 116 H106 L104 176 L100 190 L96 176 Z"/><path d="M80 118 H120 V126 H80 Z"/>`),
    // Sylvaris Ascendancy: crescent moon cradling a crystal spire and leaves
    elf: W('elf', '#9ff0d8', '#1c6a5a', `<path d="M100 36 C62 40 40 72 44 108 C48 146 80 172 116 168 C88 160 68 136 66 106 C64 76 80 50 100 36 Z"/>
<path d="M112 46 L124 104 L112 150 L100 104 Z"/><path d="M112 58 L118 104 L112 136 L106 104 Z" fill="#0c2a24" stroke="none"/>
<path d="M126 120 C146 108 160 112 168 100 C164 124 146 134 126 128 Z"/><path d="M126 140 C146 136 156 146 164 140 C156 160 140 160 124 148 Z"/><circle cx="112" cy="34" r="5"/>`),
    // Gelid Congress: droplet with a floating eye and ripple rings
    slime: W('slime', '#c8ff70', '#3a7a10', `<path d="M100 34 C120 66 146 90 146 124 C146 152 126 172 100 172 C74 172 54 152 54 124 C54 90 80 66 100 34 Z"/>
<ellipse cx="100" cy="124" rx="28" ry="20" fill="#0e1a06"/><ellipse cx="100" cy="124" rx="12" ry="18"/><ellipse cx="100" cy="124" rx="4" ry="13" fill="#0e1a06" stroke="none"/>
<path d="M44 184 C70 176 130 176 156 184" fill="none" stroke="url(#m_slime)" stroke-width="5"/><path d="M60 194 C80 188 120 188 140 194" fill="none" stroke-width="4"/><circle cx="82" cy="92" r="6" stroke="none" opacity=".85"/>`),
    // Infernal Court of Vharz: horned crowned skull over an inverted star
    demon: W('demon', '#ff8a5a', '#6a0c0c', `<path d="M64 84 C40 76 30 52 36 30 C44 50 56 58 72 62 Z"/><path d="M136 84 C160 76 170 52 164 30 C156 50 144 58 128 62 Z"/>
<path d="M100 56 C126 56 142 74 142 98 C142 114 134 124 126 128 V146 H74 V128 C66 124 58 114 58 98 C58 74 74 56 100 56 Z"/>
<path d="M80 92 L94 100 L82 110 Z M120 92 L106 100 L118 110 Z" fill="#ff3010" stroke="#1a0404"/><path d="M96 114 L100 124 L104 114 Z" fill="#1a0404"/>
<path d="M78 146 V156 M88 146 V158 M100 146 V158 M112 146 V158 M122 146 V156" stroke="#1a0404" stroke-width="3"/><path d="M84 52 L90 38 L100 48 L110 38 L116 52 Z"/>
<path d="M100 196 L84 162 M100 196 L116 162 M66 168 H134" fill="none" stroke="url(#m_demon)" stroke-width="5" stroke-linecap="round"/>`),
    // Scaled Throne of Tzal: serpent coiled around a slit-pupil sun-stone
    reptile: W('reptile', '#ffd060', '#3a5a10', `<path d="${cog(100, 104, 48, 56, 14)}"/><circle cx="100" cy="104" r="40" fill="#1a1a08"/>
<path d="M100 72 C122 82 132 92 132 104 C132 116 122 126 100 136 C78 126 68 116 68 104 C68 92 78 82 100 72 Z"/><path d="M100 78 C106 90 106 118 100 130 C94 118 94 90 100 78 Z" fill="#0c0c04"/>
<path d="M40 150 C60 176 140 176 160 150 C150 168 120 184 92 182 C70 180 56 172 50 160" fill="none" stroke="url(#m_reptile)" stroke-width="9" stroke-linecap="round"/><path d="M160 150 L170 140 L166 156 Z"/>`),
    // Rustgut Scrap-Horde: grinning cog with crossed wrench and cleaver
    goblin: W('goblin', '#e0a040', '#5a3a10', `<path d="M48 160 L148 52 L158 62 L58 170 Z"/><circle cx="153" cy="46" r="14"/><circle cx="153" cy="46" r="7" fill="#1a1006"/>
<path d="M152 160 L60 64 L50 54 L66 42 L80 62 L158 150 Z"/>
<path d="${cog(100, 108, 34, 44, 10)}"/><circle cx="100" cy="108" r="26" fill="#1a1006"/>
<path d="M82 100 L92 96 L90 106 Z M118 100 L108 96 L110 106 Z" fill="#ff4020" stroke="none"/><path d="M80 114 L120 114 L114 124 L108 118 L104 126 L100 118 L96 126 L92 118 L86 124 Z" stroke="none"/>`),
    // Veiled Host: hooded veil with a soul lantern
    spirit: W('spirit', '#c8f4ff', '#2a5a8a', `<path d="M100 36 C134 36 150 66 150 100 C150 136 160 158 170 178 C150 170 140 176 128 168 C118 178 108 172 100 180 C92 172 82 178 72 168 C60 176 50 170 30 178 C40 158 50 136 50 100 C50 66 66 36 100 36 Z"/>
<path d="M100 60 C120 60 130 80 130 102 C130 124 116 140 100 140 C84 140 70 124 70 102 C70 80 80 60 100 60 Z" fill="#06101a"/>
<circle cx="88" cy="100" r="6" stroke="none"/><circle cx="112" cy="100" r="6" stroke="none"/><path d="M92 196 H108 V206 H92 Z"/><path d="M100 152 C108 160 110 172 100 186 C90 172 92 160 100 152 Z"/>`),
    // Zh'kari Collective: hive hexagon with a tri-eye
    alien: W('alien', '#70ffe0', '#106a6a', `<path d="${hex(100, 104, 62)}"/><path d="${hex(100, 104, 48)}" fill="#041a1a"/>
<path d="${hex(100, 104, 26)}"/><path d="${hex(100, 104, 14)}" fill="#041a1a"/><circle cx="100" cy="104" r="6"/>
<circle cx="100" cy="70" r="8"/><circle cx="71" cy="121" r="8"/><circle cx="129" cy="121" r="8"/><path d="M100 30 V44 M36 140 L48 132 M164 140 L152 132" stroke="url(#m_alien)" stroke-width="5" stroke-linecap="round"/>`)
  };
  const cache = {};
  return {
    svg(f) { return E[f] || E.human; },
    url(f) { return cache[f] || (cache[f] = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(E[f] || E.human)); },
    img(f, cls) { return `<img class="${cls || 'emb'}" src="${this.url(f)}" alt="">`; }
  };
})();
