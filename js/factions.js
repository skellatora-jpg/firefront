// ---------- Factions, units, lore, voice lines ----------
'use strict';
// damage type vs armor multipliers
const DMG = {
  small: { light: 1.0, medium: 0.6, heavy: 0.15, ethereal: 0.55 },
  ap: { light: 0.55, medium: 1.0, heavy: 1.5, ethereal: 0.5 },
  blast: { light: 1.3, medium: 0.85, heavy: 0.6, ethereal: 0.5 },
  fire: { light: 1.4, medium: 0.8, heavy: 0.45, ethereal: 0.9 },
  acid: { light: 0.9, medium: 1.15, heavy: 1.1, ethereal: 0.4 },
  psychic: { light: 1.0, medium: 1.0, heavy: 0.8, ethereal: 1.6 },
  melee: { light: 1.15, medium: 1.0, heavy: 0.6, ethereal: 0.65 },
  soul: { light: 1.1, medium: 0.9, heavy: 0.5, ethereal: 1.4 },
  plasma: { light: 0.9, medium: 1.3, heavy: 1.1, ethereal: 0.8 },
};
const IGNORE_COVER = { fire: 1, psychic: 1, soul: 1, blast: 0.5 };
const ARMOR_NAMES = { light: 'Light infantry', medium: 'Elite / armoured', heavy: 'Vehicle / monster', ethereal: 'Ethereal' };

const FACTIONS = {
  human: {
    key: 'human', name: 'The Solar Dominion', short: 'Humans', unitWord: 'Ashguard', color: '#c9a43a', color2: '#5a6b3a', accent: '#ff5a2a', blood: '#7a0c0c',
    hq: 'Bastion Cathedral', emblem: 'sun',
    tagline: 'Faith, flak-plate and a billion las-rifles.',
    traits: ['Disciplined: good morale; cover saves them more often', 'Combined arms: strong at every range, best at none', 'Commissar aura stops squads breaking'],
    lore: [
      'For nine thousand years the Solar Dominion has held its stars by numbers, steel and an unbending faith in the Undying Sun. Its regiments are raised from sooty hive worlds and frozen agri-moons. They are drilled until they fear their officers more than any xenos.',
      'When the Veil Breach tore open above the frontier world of Kharon\'s Reach, every hungry power in the galaxy came through it. The Dominion sent the 77th Ashguard: forty thousand guardsmen, three tank companies and Colonel Ilsa Varn. She has never retreated, and she is not about to start.',
      'Humans win by holding ground. Dig in behind trenches and sandbags, let the las-lines grind the enemy down, then push forward with Bastion tanks and the hellguns of the Stormtroopers.'
    ],
    leader: { name: 'Colonel Ilsa Varn', title: 'Commander, 77th Ashguard', portrait: { type: 'human', skin: '#d9a888', hair: '#3a2a20', eye: '#6aa0c8', c1: '#4a5530', c2: '#c9a43a', bg: '#2a2414', scar: true, hat: 'cap' }, voice: { pitch: 0.95, rate: 1.0, g: 'f' } },
    music: { style: 'human', root: 45, scale: 'minor', bpm: 84 },
    powers: [
      { id: 'orbital', name: 'Orbital Lance', cost: 60, cd: 70, radius: 110, desc: 'A lance-strike from the frigate Ardent Pyre lands after 2.5s and hits everything in the area very hard.' },
      { id: 'rally', name: 'Vox Rally', cost: 35, cd: 45, radius: 260, desc: 'Restores morale, clears suppression and gives friendly squads in the area +30% speed and damage for 12s.' }
    ],
    lines: {
      start: ['Ashguard, fix bayonets. We hold this world or we die on it.', 'All companies, advance by sections. The Sun watches us.', 'Kharon\'s Reach belongs to the Dominion. Remind them.'],
      objTaken: ['Position secured. Dig in.', 'Objective taken. Raise the banner.', 'Good work, sergeant. Hold that ground.'],
      objLost: ['We have lost the position! Retake it!', 'Objective overrun. Regroup and counter-attack.', 'That ground was paid for in blood. Take it back!'],
      losses: ['Medic! We are losing men out there!', 'Squad down. Close the gaps!', 'Hold the line, damn you, hold!'],
      kills: ['Enemy squad destroyed. Keep firing.', 'That is how the Ashguard fights.', 'Target eliminated. Next!'],
      enemyHeavy: ['Heavy contact! Lancers to the front!', 'Monster on the field. Bring up the anti-tank teams.'],
      hqHit: ['The Cathedral is under attack! All units fall back!', 'They are at the gates! Defend the Bastion!'],
      power: ['Ardent Pyre, fire on my mark.', 'Orbital support inbound. Keep your heads down.', 'All units, rally to me!'],
      winning: ['They are breaking! Push forward!', 'Victory is close. Do not let up.'],
      losing: ['We are being pushed back. Hold!', 'Command, we need reinforcements now!'],
      victory: ['The field is ours. Glory to the Undying Sun.', 'Victory. Count the dead later. Tonight, we hold.'],
      defeat: ['Fall back. Fall back to the ships.', 'Tell the Dominion we did not run.'],
      spawnHero: ['Commissar Valen is on the field.', 'Bastion tank deployed. Roll out.'],
      taunt: ['Is that all you have?', 'The Dominion does not bargain.']
    },
    units: [
      { id: 'guard', name: 'Ashguard Line Squad', tier: 1, cost: 110, squad: 8, hp: 55, armor: 'light', speed: 42, range: 210, dmg: 8, rof: 1.1, dtype: 'small', proj: 'las', snd: 'las', acc: 0.65, role: 'line', morale: 70, size: 7,
        desc: 'Conscripts with las-rifles. Cheap and numerous. They are at their best behind cover in a firing line.', strong: 'Light infantry, holding cover', weak: 'Vehicles, flamers, close assault',
        art: { kind: 'hum', head: 'human', hat: 'helmet', body: 'coat', skin: '#d9a888', c1: '#5a6b3a', c2: '#6b5a40', metal: '#7d7d7d', weapon: 'lasrifle', pack: true, glow: '#ff6a2a' } },
      { id: 'lancer', name: 'Grenadier Lancers', tier: 1, cost: 160, squad: 4, hp: 60, armor: 'light', speed: 38, range: 280, dmg: 55, rof: 4.2, dtype: 'ap', proj: 'rocket', snd: 'rocket', acc: 0.7, aoe: 22, role: 'line', morale: 65, size: 7, static: true,
        desc: 'Two-man teams carrying krak-missile launchers. They have to stop to fire. They are the Dominion\'s answer to armour and monsters.', strong: 'Vehicles, monsters, elites', weak: 'Swarms of light infantry',
        art: { kind: 'hum', head: 'human', hat: 'helmet', body: 'coat', skin: '#c99878', c1: '#4f5e33', c2: '#6b5a40', metal: '#6a6a6a', weapon: 'launcher', pack: true, glow: '#ffaa44' } },
      { id: 'storm', name: 'Stormtroopers', tier: 2, cost: 260, squad: 6, hp: 90, armor: 'medium', speed: 46, range: 230, dmg: 13, rof: 0.75, dtype: 'small', proj: 'hellgun', snd: 'hellgun', acc: 0.8, role: 'assault', morale: 90, size: 7,
        desc: 'Elite troops in carapace armour with hellguns. They keep firing on the move and do not break.', strong: 'Infantry of all kinds', weak: 'Heavy armour, anti-tank fire',
        art: { kind: 'hum', head: 'human', hat: 'visor', body: 'armor', skin: '#c99878', c1: '#2e3540', c2: '#1d2128', metal: '#9aa0a8', weapon: 'hellgun', pack: true, glow: '#ff3a1a', bulk: 1.1 } },
      { id: 'pyre', name: 'Pyre Sappers', tier: 2, cost: 220, squad: 5, hp: 75, armor: 'medium', speed: 44, range: 95, dmg: 6, rof: 0.25, dtype: 'fire', proj: 'flame', snd: 'flame', acc: 0.95, role: 'assault', morale: 80, size: 7,
        desc: 'Gas-masked sappers with promethium flamers. Flame ignores cover and clears trenches. It is horrifying.', strong: 'Entrenched infantry, swarms, slimes', weak: 'Range, vehicles',
        art: { kind: 'hum', head: 'human', hat: 'gasmask', body: 'coat', skin: '#c99878', c1: '#6b4a2a', c2: '#3a3a3a', metal: '#8a6a3a', weapon: 'flamer', pack: 'tank', glow: '#ff8a2a' } },
      { id: 'commissar', name: 'Commissar Valen', tier: 2, cost: 240, squad: 1, hp: 380, armor: 'medium', speed: 44, range: 160, dmg: 22, rof: 0.9, dtype: 'ap', proj: 'bolt', snd: 'autocannon', acc: 0.85, role: 'hero', morale: 100, size: 9, hero: true, aura: { morale: 1, dmg: 0.15, r: 220 },
        desc: 'Political officer, executioner and inspiration. Nearby squads never break and hit 15% harder.', strong: 'Inspiring nearby troops, duels', weak: 'Being alone',
        art: { kind: 'hum', head: 'human', hat: 'cap', body: 'coat', skin: '#d9a888', c1: '#1a1a1e', c2: '#7a1a1a', metal: '#c9a43a', weapon: 'pistolsword', cape: '#5a0a0a', glow: '#ffcc44', bulk: 1.05, scale: 1.15 } },
      { id: 'bastion', name: 'Bastion Battle Tank', tier: 3, cost: 520, squad: 1, hp: 1500, armor: 'heavy', speed: 34, range: 320, dmg: 95, rof: 3.4, dtype: 'blast', proj: 'shell', snd: 'shell', acc: 0.75, aoe: 55, role: 'heavy', morale: 100, size: 26, vehicle: true, fearless: true,
        desc: 'Sixty tonnes of slab armour with a battle cannon. It flattens wire, ignores small arms and levels squads.', strong: 'Everything at range', weak: 'Anti-tank weapons, close melee',
        art: { kind: 'tank', c1: '#5a6b3a', c2: '#3e4a28', metal: '#6a6a60', glow: '#ff7a2a', turret: 'cannon' } },
      { id: 'grenadier', name: 'Grenadier Section', tier: 1, cost: 150, squad: 4, hp: 55, armor: 'light', speed: 44, range: 210, dmg: 30, rof: 2.6, dtype: 'blast', proj: 'grenade', snd: 'stone', acc: 0.7, aoe: 38, minRange: 50, role: 'line', morale: 70, size: 7,
        desc: 'Ashguard veterans carrying satchels of frag grenades. They lob them in high arcs over walls and into trenches, and dug-in squads hate them.', strong: 'Entrenched infantry, clusters', weak: 'Armour, enemies up close',
        art: { kind: 'hum', head: 'human', hat: 'helmet', body: 'coat', skin: '#c99878', c1: '#4f5f34', c2: '#6b5a40', metal: '#7d7d7d', weapon: 'grenade', pack: true, glow: '#ff6a2a' } },
      { id: 'vulture', name: 'Vulture Gunship', tier: 3, cost: 480, squad: 1, hp: 950, armor: 'heavy', speed: 72, range: 300, dmg: 20, rof: 0.22, dtype: 'ap', proj: 'tracer', snd: 'autocannon', acc: 0.65, suppress: 6, role: 'heavy', morale: 100, size: 22, fly: true, vehicle: true, fearless: true,
        desc: 'A twin-engined VTOL gunship. Its chin-mounted twin autocannon rakes enemy lines from the air, ignoring trenches, walls and rivers.', strong: 'Infantry, flanking, crossing terrain', weak: 'Anti-air beams, plasma, rockets',
        art: { kind: 'gunship', sub: 'vulture', c1: '#4a5530', c2: '#c9a43a', glow: '#ffcc66' } }
    ]
  },
  elf: {
    key: 'elf', name: 'The Sylvaris Ascendancy', short: 'Elves', unitWord: 'Sylvaris', color: '#3ad0b0', color2: '#e8e4d0', accent: '#a0f0ff', blood: '#6a1a3a',
    hq: 'Moonspire Sanctum', emblem: 'moon',
    tagline: 'A dying empire that does not forgive.',
    traits: ['Fast and precise: the best accuracy and speed in the game', 'Fragile: every loss hurts', 'Psychic Starseers hit through any cover'],
    lore: [
      'Long before humanity crawled from its first sea, the Sylvaris walked between stars on paths of light. Their pride broke the old empire, and what remains are scattered craftworld-forests drifting through the void, tended by a race that ages in centuries.',
      'The Sylvaris know what lies beyond the Veil Breach, because their ancestors sealed it once. Farseer Ylvaine Duskwhisper has come to seal it again and has foreseen that humans will get in the way. She regrets this, briefly.',
      'Elves fight like a blade: they strike from range with energy longbows, flank fast, and vanish before the enemy can answer. They cannot afford a war of attrition.'
    ],
    leader: { name: 'Farseer Ylvaine Duskwhisper', title: 'Seer of the Moonspire', portrait: { type: 'elf', skin: '#f0dcc8', hair: '#e8e8f0', eye: '#4af0d0', c1: '#2a8a78', c2: '#e8e4d0', bg: '#0e2422', hat: 'crest' }, voice: { pitch: 1.25, rate: 0.92, g: 'f' } },
    music: { style: 'elf', root: 50, scale: 'lydian', bpm: 72 },
    powers: [
      { id: 'starfall', name: 'Starfall', cost: 55, cd: 60, radius: 150, desc: 'Twelve shards of starlight fall over the area. Each hits everything it lands on with psychic damage.' },
      { id: 'veil', name: 'Veil of Mists', cost: 35, cd: 50, radius: 200, desc: 'Friendly units in the area take 50% less damage and are hidden from enemies for 10s.' }
    ],
    lines: {
      start: ['The threads converge here. Let it be done swiftly.', 'Move as the wind moves. Strike, and be gone.', 'Mon-keigh. Always the mon-keigh.'],
      objTaken: ['The waystone is ours.', 'As foreseen.', 'Hold it. Lightly.'],
      objLost: ['A thread unravels. Recover it.', 'They take what they cannot understand.', 'Unacceptable. Reclaim the stone.'],
      losses: ['Another soul lost. We cannot spare them.', 'Our dead are too precious for this.', 'Withdraw the wounded, quickly.'],
      kills: ['They fall like leaves.', 'Clumsy creatures.', 'Elegant.'],
      enemyHeavy: ['A lumbering beast approaches. Moonlances, attend.', 'Their great engine comes. Strike its joints.'],
      hqHit: ['They defile the Sanctum! Return, all of you!', 'The spire is threatened!'],
      power: ['The stars answer.', 'Veil them from sight.', 'Behold, and despair.'],
      winning: ['The skein bends to our will.', 'Their end is woven.'],
      losing: ['The futures darken.', 'This was not foreseen.'],
      victory: ['It is finished. The Veil holds a little longer.', 'Victory, as it was always going to be.'],
      defeat: ['Retreat to the webway. This path is closed.', 'Even foresight has limits.'],
      spawnHero: ['The Starseer walks among us.', 'The Sentinel awakens.'],
      taunt: ['You are a brief candle.', 'How quaint.']
    },
    units: [
      { id: 'dawn', name: 'Dawn Guardians', tier: 1, cost: 120, squad: 6, hp: 50, armor: 'light', speed: 54, range: 200, dmg: 5, rof: 0.35, dtype: 'small', proj: 'shuriken', snd: 'shuriken', acc: 0.75, role: 'line', morale: 65, size: 6,
        desc: 'Citizen-soldiers with shuriken catapults that spit monomolecular discs. They are fast and accurate but fragile.', strong: 'Light infantry, mobility', weak: 'Armour, sustained firefights',
        art: { kind: 'hum', head: 'elf', hat: 'elfhelm', body: 'light', skin: '#f0dcc8', c1: '#2a8a78', c2: '#e8e4d0', metal: '#d0d8e0', weapon: 'shurikencat', glow: '#80ffe0', build: 0.95 } },
      { id: 'thorn', name: 'Thornblade Rangers', tier: 1, cost: 150, squad: 4, hp: 45, armor: 'light', speed: 50, range: 360, dmg: 26, rof: 2.4, dtype: 'ap', proj: 'arrow', snd: 'bow', acc: 0.9, role: 'line', morale: 60, size: 6, stealth: true,
        desc: 'Cloaked snipers with energy longbows. They stay hidden until they loose, and they outrange nearly everything.', strong: 'Picking off elites and heroes from long range', weak: 'Rushes, melee',
        art: { kind: 'hum', head: 'elf', hat: 'hood', body: 'robe', skin: '#f0dcc8', c1: '#2f4a3a', c2: '#7a6a4a', metal: '#c0c8d0', weapon: 'longbow', cape: '#2a3a2e', glow: '#a0ff80', legs: 'normal' } },
      { id: 'wraithd', name: 'Wraithdancers', tier: 2, cost: 230, squad: 5, hp: 80, armor: 'medium', speed: 78, range: 24, dmg: 16, rof: 0.5, dtype: 'melee', proj: 'melee', snd: 'blade', acc: 0.9, role: 'flank', morale: 85, size: 6, charge: true,
        desc: 'Temple warriors with paired power-blades. They are frighteningly fast, made for flanking and cutting down gunlines.', strong: 'Ranged infantry, flanking', weak: 'Heavy armour, flamers',
        art: { kind: 'hum', head: 'elf', hat: 'crest', body: 'armor', skin: '#f0dcc8', c1: '#8a2a5a', c2: '#e8e4d0', metal: '#e0e0f0', weapon: 'twinblades', glow: '#ff80c0', cape: '#5a1a3a', build: 1 } },
      { id: 'starseer', name: 'Starseer', tier: 2, cost: 260, squad: 1, hp: 300, armor: 'medium', speed: 50, range: 240, dmg: 20, rof: 1.4, dtype: 'psychic', proj: 'zap', snd: 'zap', acc: 1, role: 'hero', morale: 100, size: 8, hero: true, heal: { hp: 6, r: 180 }, chain: 3,
        desc: 'A psyker robed in runes. Her lightning chains between three targets and ignores cover, and she heals nearby Sylvaris.', strong: 'Groups, spirits, support', weak: 'Snipers, focused fire',
        art: { kind: 'hum', head: 'elf', hat: 'crest', body: 'robe', skin: '#f0dcc8', c1: '#e8e4d0', c2: '#2a8a78', metal: '#ffe0a0', weapon: 'staff', glow: '#80f0ff', cape: '#1a5a50', legs: 'robe', scale: 1.1 } },
      { id: 'skimmer', name: 'Moonlance Skimmer', tier: 3, cost: 420, squad: 1, hp: 800, armor: 'heavy', speed: 70, range: 300, dmg: 70, rof: 2.6, dtype: 'ap', proj: 'lance', snd: 'lance', acc: 0.85, role: 'flank', morale: 100, size: 20, vehicle: true, fly: true, fearless: true,
        desc: 'An anti-grav tank with a bright-lance. It hovers over every obstacle and hunts enemy armour.', strong: 'Vehicles, monsters, mobility', weak: 'Massed small arms over time',
        art: { kind: 'skimmer', c1: '#2a8a78', c2: '#e8e4d0', metal: '#c0d0d8', glow: '#80ffe0' } },
      { id: 'sentinel', name: 'Wraithbone Sentinel', tier: 3, cost: 480, squad: 1, hp: 1300, armor: 'heavy', speed: 32, range: 250, dmg: 34, rof: 1.0, dtype: 'psychic', proj: 'psy', snd: 'psy', acc: 0.85, aoe: 30, role: 'heavy', morale: 100, size: 22, fearless: true, walker: true,
        desc: 'A towering construct carrying the soul of a dead hero. It is slow, nearly unstoppable, and fires a wraith-cannon.', strong: 'Everything, especially spirits', weak: 'Massed anti-tank',
        art: { kind: 'walker', sub: 'construct', c1: '#e8e4d0', c2: '#2a8a78', metal: '#d0d8e0', glow: '#80ffe0' } }
    ]
  },
  slime: {
    key: 'slime', name: 'The Gelid Congress', short: 'Slimes', unitWord: 'Oozes', color: '#7ad83a', color2: '#2a6a2a', accent: '#d0ff40', blood: '#5aa82a',
    hq: 'Spawning Pit', emblem: 'drop',
    tagline: 'We are many. We are one. We are hungry.',
    traits: ['Mindless: never break or retreat', 'Mitosis: big slimes split into smaller ones when they die', 'Regenerating; acid eats through armour'],
    lore: [
      'No one knows where the Gelid Congress began. It might have been a lab-vat on a forgotten forge-world, or something far older dripping from the stars. Each slime is a cell, and together they make a mind. The mind speaks in a thousand bubbling voices and wants one thing: to absorb.',
      'The Congress smelled the Breach the way a sponge smells water. Through it came a tide of ooze that has already digested three human outposts and a Sylvaris shrine. The Nucleus, the oldest and largest mass, steers the tide.',
      'Slimes are relentless. They never retreat, they regenerate, and when a large one dies it splits into smaller ones. Fire hurts them badly. Everything else just makes more of them.'
    ],
    leader: { name: 'The Nucleus', title: 'Voice of the Congress', portrait: { type: 'blob', skin: '#7ad83a', eye: '#ffee40', c1: '#2a6a2a', bg: '#0e1e0a' }, voice: { pitch: 0.1, rate: 0.75, g: 'm' } },
    music: { style: 'slime', root: 38, scale: 'whole', bpm: 96 },
    powers: [
      { id: 'surge', name: 'Primordial Surge', cost: 45, cd: 55, radius: 140, desc: 'Floods the area with living ooze for 12s. It dissolves enemies and heals slimes.' },
      { id: 'mitosis', name: 'Mass Mitosis', cost: 60, cd: 80, radius: 999, desc: 'Every slime heals 40%, and each squad buds off a new Blobling.' }
    ],
    lines: {
      start: ['Hungry. We are so hungry.', 'Consume. Divide. Consume.', 'The Congress is in session. You are on the menu.'],
      objTaken: ['This place tastes of victory.', 'Absorbed.', 'Ours now. Everything will be ours.'],
      objLost: ['They scrape us away. We will flow back.', 'Lost. Temporary.', 'Return. Engulf.'],
      losses: ['We split. We are more.', 'Pain is only division.', 'Cells lost. Cells regrown.'],
      kills: ['Delicious.', 'Dissolving nicely.', 'More. MORE.'],
      enemyHeavy: ['A metal shell. We will seep inside.', 'Big food approaches.'],
      hqHit: ['The pit! They poke the pit!', 'Defend the spawning mass!'],
      power: ['Divide!', 'Rise from the ooze!', 'Feel the tide.'],
      winning: ['They are nearly digested.', 'Soon, all is Congress.'],
      losing: ['The mass thins.', 'We must... spread.'],
      victory: ['Absorbed. All absorbed.', 'The Congress grows.'],
      defeat: ['We seep away. We will return.', 'Dormant... for now.'],
      spawnHero: ['The Colossus rises.', 'The Mind-Jelly floats.'],
      taunt: ['You are mostly water. Like us.', 'Join us.']
    },
    units: [
      { id: 'blobling', name: 'Blobling Swarm', tier: 1, cost: 90, squad: 8, hp: 35, armor: 'light', speed: 56, range: 22, dmg: 6, rof: 0.6, dtype: 'acid', proj: 'melee', snd: 'splat', acc: 0.9, role: 'assault', morale: 100, size: 5, fearless: true, regen: 1,
        desc: 'Small bouncing acid-slimes. They pour forward in endless waves and wear down armour.', strong: 'Swamping lines, cheap numbers', weak: 'Flame, blast weapons',
        art: { kind: 'blob', sub: 'small', c1: '#8ae84a', glow: '#d0ff40' } },
      { id: 'spitter', name: 'Acid Spitters', tier: 1, cost: 140, squad: 5, hp: 60, armor: 'light', speed: 40, range: 240, dmg: 14, rof: 2.0, dtype: 'acid', proj: 'glob', snd: 'acid', acc: 0.75, aoe: 26, role: 'line', morale: 100, size: 7, fearless: true, regen: 1.5, corrode: true,
        desc: 'Swollen slimes that lob arcing globs of corrosive goo. Targets they hit take 25% more damage.', strong: 'Clustered and armoured targets', weak: 'Fast flankers',
        art: { kind: 'blob', sub: 'spitter', c1: '#5ac84a', glow: '#e0ff60' } },
      { id: 'bulwark', name: 'Bulwark Ooze', tier: 2, cost: 240, squad: 3, hp: 320, armor: 'medium', speed: 34, range: 26, dmg: 18, rof: 1.0, dtype: 'acid', proj: 'melee', snd: 'splat', acc: 0.9, role: 'assault', morale: 100, size: 11, fearless: true, regen: 6, split: { id: 'blobling', n: 2 },
        desc: 'A wall of jelly that soaks up fire and regenerates fast. When one dies it splits into two Bloblings.', strong: 'Absorbing damage, holding points', weak: 'Flame, slow speed',
        art: { kind: 'blob', sub: 'bulwark', c1: '#4aa83a', glow: '#b0ff40' } },
      { id: 'jelly', name: 'Shock Jellies', tier: 2, cost: 220, squad: 4, hp: 70, armor: 'light', speed: 56, range: 160, dmg: 11, rof: 1.0, dtype: 'psychic', proj: 'zap', snd: 'zap', acc: 0.9, role: 'flank', morale: 100, size: 7, fearless: true, fly: true, chain: 2,
        desc: 'Floating jellyfish that crackle with bioelectric psychic charge. They drift over walls and their shocks arc to a second target.', strong: 'Infantry in cover, spirits', weak: 'Small arms (low HP)',
        art: { kind: 'jelly', c1: '#c070ff', glow: '#f0b0ff' } },
      { id: 'nucleusmind', name: 'Mind-Jelly Ancient', tier: 2, cost: 250, squad: 1, hp: 420, armor: 'medium', speed: 36, range: 200, dmg: 18, rof: 1.2, dtype: 'psychic', proj: 'psy', snd: 'psy', acc: 1, role: 'hero', morale: 100, size: 11, hero: true, fearless: true, heal: { hp: 9, r: 200 }, regen: 4, summon: { id: 'blobling', n: 3, cd: 18 },
        desc: 'An ancient, brain-like mass. It heals nearby slimes and spawns new Bloblings every 18 seconds.', strong: 'Sustaining the tide', weak: 'Focused anti-armour fire',
        art: { kind: 'blob', sub: 'nucleus', c1: '#d070c0', glow: '#ffb0f0' } },
      { id: 'colossus', name: 'Amalgam Colossus', tier: 3, cost: 500, squad: 1, hp: 1900, armor: 'heavy', speed: 30, range: 34, dmg: 70, rof: 1.4, dtype: 'acid', proj: 'melee', snd: 'smash', acc: 0.95, aoe: 40, role: 'heavy', morale: 100, size: 30, fearless: true, regen: 10, split: { id: 'bulwark', n: 3 },
        desc: 'A mountain of ooze full of half-digested tanks. When it dies it bursts into three Bulwark Oozes.', strong: 'Crushing everything in reach', weak: 'Kiting, sustained flame',
        art: { kind: 'blob', sub: 'colossus', c1: '#3a9a2a', glow: '#c0ff40' } }
    ]
  },
  demon: {
    key: 'demon', name: 'The Infernal Court of Vharz', short: 'Demons', unitWord: 'Daemons', color: '#d8283a', color2: '#2a0a12', accent: '#ffa020', blood: '#2a0000',
    hq: 'Brimstone Gate', emblem: 'horns',
    tagline: 'Every sin has a face. Every face has teeth.',
    traits: ['Brutal melee: charging horrors, savage up close', 'Succubi charm enemies so they stop fighting', 'Fire everywhere: immolation and brimstone'],
    lore: [
      'Behind the Veil lies Vharz, a realm of burning silk and screaming marble ruled by the Infernal Court. Its nobles are demons of appetite: lust, wrath and pride made flesh. They have waited ten thousand years for the Breach to open again.',
      'Sythra, the Velvet Tyrant, Queen of Succubi, leads the vanguard. She is charming, cruel and endlessly amused, and she treats the war as a banquet. Her brute legions and imp swarms follow her for the plunder and for fear of her.',
      'Demons hit hard and fast. Imps harass, succubi charm and dismember, Horned Brutes smash through lines, and the Brimstone Behemoth leaves only ash behind. They despise caution, and they despise holy fire most of all.'
    ],
    leader: { name: 'Sythra, the Velvet Tyrant', title: 'Queen of the Succubi', portrait: { type: 'succubus', skin: '#c84a5a', hair: '#1a0a1a', eye: '#ffcc30', c1: '#3a0a1a', c2: '#c9a43a', bg: '#2a0610', hat: 'horns' }, voice: { pitch: 0.75, rate: 0.95, g: 'f' } },
    music: { style: 'demon', root: 40, scale: 'phryg', bpm: 92 },
    powers: [
      { id: 'hellgate', name: 'Hellgate', cost: 50, cd: 60, radius: 60, desc: 'Tears open a rift that releases a pack of 6 Imps at the target.' },
      { id: 'brimstone', name: 'Brimstone Rain', cost: 55, cd: 60, radius: 160, desc: 'Burning sulphur rains over a wide area for 6s, burning everything.' }
    ],
    lines: {
      start: ['Ohh, fresh souls. I do love a frontier.', 'My darlings, go play. Break everything.', 'Kneel, and it will hurt less. Probably.'],
      objTaken: ['Mine. As everything shall be.', 'Mark it with brimstone.', 'Delightful.'],
      objLost: ['They dare take what is mine?', 'Retrieve it, or I will retrieve your hearts.', 'How tedious.'],
      losses: ['Weaklings. I will forge more.', 'Do not die, pets. It bores me.', 'Such fragile toys.'],
      kills: ['Scream for me.', 'Exquisite.', 'Another soul for the Court.'],
      enemyHeavy: ['A metal beetle. How cute. Break it.', 'Something big to play with!'],
      hqHit: ['They knock upon my Gate. Let us answer.', 'Protect the Gate, wretches!'],
      power: ['Open, Gate!', 'Burn, sweetlings, burn.', 'Rain upon them, sweet sulphur.'],
      winning: ['They are crumbling. Delicious.', 'Taste their despair.'],
      losing: ['This is... not amusing.', 'You will regret this, mortals.'],
      victory: ['Kneel. Forever.', 'The Court feasts tonight.'],
      defeat: ['This is not over, little mortals.', 'Vharz is patient. I am not.'],
      spawnHero: ['Malgareth walks!', 'The Behemoth is hungry.'],
      taunt: ['Come closer, darling.', 'I can smell your fear. It is lovely.']
    },
    units: [
      { id: 'imp', name: 'Imp Swarm', tier: 1, cost: 100, squad: 7, hp: 32, armor: 'light', speed: 64, range: 150, dmg: 6, rof: 0.9, dtype: 'fire', proj: 'firebolt', snd: 'firebolt', acc: 0.65, role: 'flank', morale: 55, size: 5, fly: true,
        desc: 'Cackling winged imps that pelt the enemy with fire. They fly over walls but die easily.', strong: 'Harassment, infantry in cover', weak: 'Anything that shoots back',
        art: { kind: 'hum', head: 'imp', hat: 'horns', body: 'bare', skin: '#d84a2a', c1: '#a02a1a', c2: '#5a1a0a', metal: '#3a2a2a', weapon: 'claws', wings: 'bat', tail: '#a02a1a', glow: '#ffaa30', build: 0.62, legs: 'digi' } },
      { id: 'succubus', name: 'Succubi', tier: 1, cost: 170, squad: 4, hp: 80, armor: 'light', speed: 66, range: 30, dmg: 13, rof: 0.6, dtype: 'melee', proj: 'melee', snd: 'whip', acc: 0.9, role: 'flank', morale: 75, size: 6, charge: true, charm: 0.18,
        desc: 'Lethal temptresses with barbed whips. Each strike may charm the victim, who stops fighting for a moment.', strong: 'Gunlines, heroes, crowd control', weak: 'Flamers, focused fire',
        art: { kind: 'hum', head: 'succubus', hat: 'horns', body: 'light', skin: '#c84a5a', c1: '#1a0a1a', c2: '#7a1a3a', metal: '#c9a43a', weapon: 'whip', wings: 'bat', tail: '#a83a4a', glow: '#ff60a0', hair: '#1a0a1a', build: 1, slim: true } },
      { id: 'pyrefiend', name: 'Pyre Fiends', tier: 2, cost: 230, squad: 4, hp: 110, armor: 'medium', speed: 40, range: 210, dmg: 20, rof: 1.8, dtype: 'fire', proj: 'fireball', snd: 'fireball', acc: 0.75, aoe: 30, role: 'line', morale: 85, size: 8,
        desc: 'Molten-skinned demons that hurl blazing fireballs. The flames splash over an area and ignore cover.', strong: 'Clustered and entrenched infantry', weak: 'Vehicles, long-range snipers',
        art: { kind: 'hum', head: 'demon', hat: 'horns', body: 'bare', skin: '#3a1a1a', c1: '#ff6a1a', c2: '#2a0a0a', metal: '#5a3a2a', weapon: 'fireball', glow: '#ffaa30', tail: '#2a0a0a', legs: 'digi', bulk: 1.1, magma: true } },
      { id: 'brute', name: 'Horned Brutes', tier: 2, cost: 270, squad: 3, hp: 320, armor: 'medium', speed: 50, range: 30, dmg: 38, rof: 1.3, dtype: 'melee', proj: 'melee', snd: 'smash', acc: 0.85, aoe: 20, role: 'assault', morale: 95, size: 11, charge: true,
        desc: 'Hulking horned demons carrying cleavers the size of doors. Their charge scatters infantry.', strong: 'Infantry, smashing lines', weak: 'Anti-tank weapons, kiting',
        art: { kind: 'hum', head: 'demon', hat: 'bighorns', body: 'bare', skin: '#9a2a2a', c1: '#3a1a1a', c2: '#5a3a1a', metal: '#5a5a5a', weapon: 'cleaver', glow: '#ff7a20', tail: '#7a1a1a', legs: 'digi', bulk: 1.45, scale: 1.35 } },
      { id: 'archfiend', name: 'Archfiend Malgareth', tier: 2, cost: 280, squad: 1, hp: 520, armor: 'medium', speed: 46, range: 34, dmg: 40, rof: 1.0, dtype: 'fire', proj: 'melee', snd: 'smash', acc: 0.95, aoe: 30, role: 'hero', morale: 100, size: 12, hero: true, fearless: true, summon: { id: 'imp', n: 3, cd: 20 }, lifesteal: 0.35, aura: { dmg: 0.15, r: 200 },
        desc: 'Winged general of the Court with a burning greatsword. He summons imps, heals by killing and drives demons on.', strong: 'Duels, sustaining assaults', weak: 'Massed anti-armour',
        art: { kind: 'hum', head: 'demon', hat: 'bighorns', body: 'armor', skin: '#7a1a2a', c1: '#1a1a1a', c2: '#c9a43a', metal: '#2a2a2a', weapon: 'flamesword', wings: 'bat', tail: '#5a1a1a', glow: '#ff8a20', legs: 'digi', bulk: 1.3, scale: 1.45, cape: '#3a0a0a' } },
      { id: 'behemoth', name: 'Brimstone Behemoth', tier: 3, cost: 520, squad: 1, hp: 1700, armor: 'heavy', speed: 38, range: 150, dmg: 9, rof: 0.18, dtype: 'fire', proj: 'flame', snd: 'flame', acc: 0.95, role: 'heavy', morale: 100, size: 28, fearless: true, deathBlast: 90,
        desc: 'A quadrupedal furnace-beast that breathes torrents of hellfire. When it dies, it explodes.', strong: 'Infantry blobs, trenches', weak: 'Long-range anti-tank',
        art: { kind: 'quad', sub: 'behemoth', c1: '#5a1a1a', c2: '#1a0a0a', glow: '#ff7a20', metal: '#3a3a3a' } }
    ]
  },
  reptile: {
    key: 'reptile', name: 'The Scaled Throne of Tzal', short: 'Reptiles', unitWord: 'Saurians', color: '#2aa86a', color2: '#d8b040', accent: '#ffd040', blood: '#3a5a1a',
    hq: 'Sun Ziggurat', emblem: 'eye',
    tagline: 'Older than mammals. Colder than stone.',
    traits: ['Cold-blooded: tough, regenerating scales', 'Poison darts eat away at victims over time', 'Saurian Stalkers: the fastest flankers'],
    lore: [
      'The Scaled Throne was ancient when the Sylvaris were young. Its warm jungle worlds are ruled by priest-kings who read the movements of the sun and keep plans that run for millennia. To the Saurians, warm-blooded races are a passing infestation.',
      'Sun-King Tzalok has come to Kharon\'s Reach because his star-charts called the Breach "the Wound in Heaven", a thing to be burned shut with solar fire. Anyone standing near it when he arrives is a regrettable detail.',
      'Reptiles are tough and patient. Skinks poison from the jungle, Scale Guard hold the line with shields, Saurian Stalkers tear into flanks, and the Thunderhorn Saurox crushes all.'
    ],
    leader: { name: 'Sun-King Tzalok', title: 'Priest-Monarch of Tzal', portrait: { type: 'lizard', skin: '#3aa86a', eye: '#ffd040', c1: '#d8b040', c2: '#2a6a8a', bg: '#0a1e14', hat: 'crown' }, voice: { pitch: 0.5, rate: 0.85, g: 'm' } },
    music: { style: 'reptile', root: 43, scale: 'mpenta', bpm: 100 },
    powers: [
      { id: 'roar', name: 'Primal Roar', cost: 40, cd: 50, radius: 200, desc: 'A deafening bellow. Enemy squads in the area lose most of their morale and are suppressed.' },
      { id: 'sunfire', name: 'Solar Judgement', cost: 60, cd: 70, radius: 90, desc: 'A sustained beam of sunlight burns the target area for 5s.' }
    ],
    lines: {
      start: ['The stars align. Warm-bloods, your time is ended.', 'Spawn of Tzal, advance in the sun\'s path.', 'Cold patience. Then, the strike.'],
      objTaken: ['The sacred site is reclaimed.', 'As the stars decreed.', 'Hold, Scale Guard.'],
      objLost: ['They desecrate the site!', 'Retake it. The sun demands it.', 'An insult. Punish them.'],
      losses: ['Spawn are lost. The pools will make more.', 'Our scales are cracked.', 'Steady. Cold.'],
      kills: ['Prey.', 'The weak are culled.', 'Feed the sun.'],
      enemyHeavy: ['Large prey. The Saurox will answer.', 'A beast of metal. Poison will not suffice.'],
      hqHit: ['The Ziggurat! Defend the sun-temple!', 'They climb the steps! Throw them down!'],
      power: ['ROAR, children of Tzal!', 'Sun, judge them.', 'Burn in the light.'],
      winning: ['They flee like rodents.', 'The cycle completes.'],
      losing: ['The sun dims.', 'Unforeseen. Adapt.'],
      victory: ['The Wound will be sealed. Their bones will warm in the sun.', 'Victory belongs to the Throne.'],
      defeat: ['We shall retreat. A thousand years is nothing to us.', 'Cold... so cold.'],
      spawnHero: ['The Sun-Priest leads.', 'Thunderhorn, crush them.'],
      taunt: ['Your species is a blink.', 'Hiss.']
    },
    units: [
      { id: 'skink', name: 'Skink Skirmishers', tier: 1, cost: 110, squad: 7, hp: 40, armor: 'light', speed: 58, range: 190, dmg: 4, rof: 0.9, dtype: 'small', proj: 'dart', snd: 'dart', acc: 0.75, role: 'line', morale: 55, size: 5, poison: 3,
        desc: 'Small, nimble lizardfolk with blowpipes. Their poisoned darts keep hurting long after they hit.', strong: 'Light infantry, attrition', weak: 'Armour, melee',
        art: { kind: 'hum', head: 'lizard', hat: 'feather', body: 'bare', skin: '#3ab8a0', c1: '#2a6a8a', c2: '#d8b040', metal: '#8a6a3a', weapon: 'blowpipe', tail: '#2a9a80', glow: '#a0ff40', build: 0.8, legs: 'digi' } },
      { id: 'scaleguard', name: 'Scale Guard', tier: 1, cost: 170, squad: 5, hp: 120, armor: 'medium', speed: 38, range: 26, dmg: 14, rof: 1.0, dtype: 'melee', proj: 'melee', snd: 'claw', acc: 0.9, role: 'assault', morale: 90, size: 7, regen: 2,
        desc: 'Heavy saurian warriors with obsidian spears and sun-shields. They are slow, armoured and regenerate.', strong: 'Holding points, absorbing fire', weak: 'Anti-armour, artillery',
        art: { kind: 'hum', head: 'lizard', hat: 'none', body: 'scale', skin: '#2a8a5a', c1: '#d8b040', c2: '#2a6a8a', metal: '#3a3a3a', weapon: 'spear', shield: '#d8b040', tail: '#2a7a4a', glow: '#ffd040', bulk: 1.25, legs: 'digi', scale: 1.15 } },
      { id: 'raptor', name: 'Saurian Stalkers', tier: 2, cost: 250, squad: 4, hp: 140, armor: 'medium', speed: 92, range: 28, dmg: 20, rof: 0.8, dtype: 'melee', proj: 'melee', snd: 'claw', acc: 0.85, role: 'flank', morale: 80, size: 7, charge: true,
        desc: 'Lean, crested saurian hunters who sprint on clawed digitigrade legs with a curved blade in each hand. They are the fastest infantry on any field and shred ranged squads from the side.', strong: 'Flanking gunlines and artillery', weak: 'Fortified melee, flamers',
        art: { kind: 'hum', head: 'lizard', hat: 'feather', body: 'light', skin: '#4a9a4a', c1: '#2a5a3a', c2: '#d8b040', metal: '#c8c0a8', weapon: 'twinblades', tail: '#3a8a3a', glow: '#ffd040', legs: 'digi', slim: true, build: 1.05 } },
      { id: 'basilisk', name: 'Basilisk Slingers', tier: 2, cost: 230, squad: 3, hp: 130, armor: 'medium', speed: 36, range: 320, dmg: 40, rof: 3.4, dtype: 'blast', proj: 'stone', snd: 'stone', acc: 0.65, aoe: 40, role: 'line', morale: 80, size: 8, static: true, minRange: 90,
        desc: 'Saurian crews with petrifying stone slings. Their arcing boulders hit hard over long range.', strong: 'Clusters, artillery duels', weak: 'Units in close, fast flankers',
        art: { kind: 'hum', head: 'lizard', hat: 'none', body: 'scale', skin: '#5a8a6a', c1: '#8a6a3a', c2: '#2a6a8a', metal: '#6a5a4a', weapon: 'sling', tail: '#4a7a5a', glow: '#c0ff80', legs: 'digi', bulk: 1.2 } },
      { id: 'sunpriest', name: 'Sun-Priest Xoatl', tier: 2, cost: 260, squad: 1, hp: 360, armor: 'medium', speed: 44, range: 250, dmg: 26, rof: 1.3, dtype: 'fire', proj: 'sunbeam', snd: 'sunbeam', acc: 1, role: 'hero', morale: 100, size: 9, hero: true, heal: { hp: 5, r: 180 }, aura: { morale: 1, r: 200 },
        desc: 'A golden-crested priest who calls down beams of sunfire. He blesses nearby saurians with healing warmth.', strong: 'Burning infantry, support', weak: 'Snipers, assassins',
        art: { kind: 'hum', head: 'lizard', hat: 'crown', body: 'robe', skin: '#3aa86a', c1: '#d8b040', c2: '#e8e0c0', metal: '#ffd040', weapon: 'staff', tail: '#2a8a5a', glow: '#ffe060', cape: '#c8902a', legs: 'robe', scale: 1.15 } },
      { id: 'thunderhorn', name: 'Thunderhorn Saurox', tier: 3, cost: 540, squad: 1, hp: 2000, armor: 'heavy', speed: 32, range: 260, dmg: 60, rof: 2.4, dtype: 'blast', proj: 'shell', snd: 'shell', acc: 0.8, aoe: 45, role: 'heavy', morale: 100, size: 18, fearless: true, regen: 5,
        desc: 'A towering, horn-crowned saurian champion in gold-plated scale armour who carries a solar siege-cannon on his shoulder. He is armoured, regenerating and terrifying.', strong: 'Everything at mid range', weak: 'Massed anti-tank',
        art: { kind: 'hum', head: 'lizard', hat: 'crown', body: 'heavy', skin: '#3a6a4a', c1: '#d8b040', c2: '#5a3a1a', metal: '#d8b040', weapon: 'launcher', tail: '#2a5a3a', glow: '#ffd040', legs: 'digi', bulk: 1.6, scale: 2.3, cape: '#8a2a1a' } },
      { id: 'drake', name: 'Drake Wing-Warriors', tier: 2, cost: 260, squad: 4, hp: 110, armor: 'medium', speed: 88, range: 30, dmg: 18, rof: 0.9, dtype: 'melee', proj: 'melee', snd: 'claw', acc: 0.85, role: 'flank', morale: 85, size: 7, fly: true, charge: true,
        desc: 'Winged saurian warriors of the Sun-King\'s sky-guard. They glide over walls and rivers and dive on artillery and backlines with long spears.', strong: 'Artillery, backlines, crossing terrain', weak: 'Massed small-arms, anti-air beams',
        art: { kind: 'hum', head: 'lizard', hat: 'feather', body: 'light', skin: '#3a8a6a', c1: '#a04a2a', c2: '#d8b040', metal: '#c8b070', weapon: 'spear', wings: 'bat', tail: '#2a7a5a', glow: '#ffd040', legs: 'digi', build: 0.78, scale: 1.3 } }
    ]
  },
  goblin: {
    key: 'goblin', name: 'The Rustgut Scrap-Horde', short: 'Goblins', unitWord: 'Gobbos', color: '#9ac83a', color2: '#8a5a2a', accent: '#ff3a1a', blood: '#3a5a1a',
    hq: 'Scrap Fort', emblem: 'cog',
    tagline: 'More dakka. More gobbos. Less thinking.',
    traits: ['Horde: the cheapest units, in huge numbers', 'Unreliable: wild aim, and rockets sometimes misfire', 'Low morale; they break easily unless the Boss is near'],
    lore: [
      'The goblins of the Rustgut clans breed in junkyards, worship anything that goes bang, and build machines that work out of pure belief. Every goblin is sure he is the greatest warrior alive, right up until something shoots back.',
      'Warboss Gutrot Snagga heard there was a big glowy hole in the sky with fighting on the other side. That was all he needed. His Horde rode through on a fleet of welded-together asteroid-hulks and landed in the middle of everything.',
      'Goblins win by drowning the enemy in bodies and bullets. They are terrible shots, their rockets explode at random, and they run when things go badly. There are just so many of them.'
    ],
    leader: { name: 'Warboss Gutrot Snagga', title: 'Biggest Boss of the Rustguts', portrait: { type: 'goblin', skin: '#7ab83a', eye: '#ff3a1a', c1: '#5a4a3a', c2: '#ff3a1a', bg: '#1e1a0a', hat: 'boss' }, voice: { pitch: 1.9, rate: 1.25, g: 'm' } },
    music: { style: 'goblin', root: 47, scale: 'dorian', bpm: 112 },
    powers: [
      { id: 'scrapbomb', name: 'Big Scrap Bomba', cost: 50, cd: 55, radius: 130, desc: 'A rickety missile slams down near the target. It scatters a bit, but it blows up a lot.' },
      { id: 'frenzy', name: 'Krump Rush', cost: 35, cd: 45, radius: 250, desc: 'Goblins in the area go berserk: +50% speed, +40% damage and no fear for 10s.' }
    ],
    lines: {
      start: ['RIGHT LADZ! Let\'s go krump sumfin!', 'Oi! Get movin\' or I\'ll eat ya!', 'Dis is gonna be da best fight EVER!'],
      objTaken: ['Dat\'s OURS now! Ha!', 'Put a flag on it! A big un!', 'We is winnin\'! Probly!'],
      objLost: ['OI! Dat was ours!', 'Who let \'em take it?! Go get it back!', 'Grrr! Krump \'em!'],
      losses: ['Dere\'s always more gobbos!', 'Dat\'s fine. Dey was da stupid ones.', 'Stop dyin\', ya gits!'],
      kills: ['HAHAHA! Got \'em!', 'More dakka! MORE!', 'Dat\'s how we do it!'],
      enemyHeavy: ['Big shooty fing! Get da rokkits!', 'Oooh, shiny. I want it!'],
      hqHit: ['Dey\'s krumpin\' da fort! Get back here!', 'OI! Not da fort! I just painted it!'],
      power: ['FIRE DA BOMBA!', 'KRUMP RUSH!', 'Duck, ladz!'],
      winning: ['We is da best!', 'Dey\'s runnin\'! Chase \'em!'],
      losing: ['Dis is NOT fun anymore.', 'Uh, maybe we should, uh, go fast da other way?'],
      victory: ['WE WON! Free loot for everyone! Not really.', 'Gutrot is da BIGGEST!'],
      defeat: ['RUN AWAY! I mean, tactical... runnin\'.', 'Dis ain\'t over! I\'ll get bigger!'],
      spawnHero: ['Da Boss is here! Look busy!', 'STOMPA STOMPA STOMPA!'],
      taunt: ['Ya look krumpable!', 'Me gun is bigger!']
    },
    units: [
      { id: 'grot', name: 'Grot Mob', tier: 1, cost: 80, squad: 10, hp: 30, armor: 'light', speed: 46, range: 170, dmg: 5, rof: 1.0, dtype: 'small', proj: 'scrap', snd: 'grotgun', acc: 0.45, role: 'line', morale: 40, size: 5,
        desc: 'Ten screaming runts with scrap pistols. They are terrible shots, but there are plenty of them.', strong: 'Being cheap, soaking fire', weak: 'Everything',
        art: { kind: 'hum', head: 'goblin', hat: 'none', body: 'light', skin: '#8ac83a', c1: '#6a5a3a', c2: '#8a3a2a', metal: '#6a5a4a', weapon: 'pistol', build: 0.66, glow: '#ffaa30' } },
      { id: 'boomstick', name: 'Boomstick Boyz', tier: 1, cost: 140, squad: 6, hp: 60, armor: 'light', speed: 48, range: 110, dmg: 4, rof: 1.3, pellets: 5, dtype: 'small', proj: 'pellets', snd: 'shotgun', acc: 0.6, role: 'assault', morale: 55, size: 6, charge: true,
        desc: 'Bigger goblins with scrap shotguns. They charge in and blast at point-blank range.', strong: 'Close-range brawls, clearing trenches', weak: 'Range, armour',
        art: { kind: 'hum', head: 'goblin', hat: 'mohawk', body: 'light', skin: '#7ab83a', c1: '#5a4a3a', c2: '#ff3a1a', metal: '#5a5a5a', weapon: 'shotgun', build: 0.85, glow: '#ffaa30', hair: '#ff3a1a' } },
      { id: 'rokkit', name: 'Rokkit Loonz', tier: 2, cost: 200, squad: 5, hp: 55, armor: 'light', speed: 44, range: 280, dmg: 50, rof: 3.4, dtype: 'ap', proj: 'rocket', snd: 'rocket', acc: 0.55, aoe: 26, role: 'line', morale: 50, size: 6, misfire: 0.15,
        desc: 'Lunatics with homemade rocket launchers. Good against armour, when the rocket goes where it is pointed.', strong: 'Vehicles, monsters', weak: 'Infantry rushes, their own rockets',
        art: { kind: 'hum', head: 'goblin', hat: 'goggles', body: 'light', skin: '#8ac83a', c1: '#5a4a3a', c2: '#c8a03a', metal: '#7a6a5a', weapon: 'rokkit', build: 0.8, pack: true, glow: '#ffaa30' } },
      { id: 'sneaky', name: 'Sneaky Gitz', tier: 2, cost: 190, squad: 5, hp: 50, armor: 'light', speed: 66, range: 22, dmg: 22, rof: 0.9, dtype: 'melee', proj: 'melee', snd: 'blade', acc: 0.9, role: 'flank', morale: 50, size: 5, stealth: true, charge: true,
        desc: 'Camouflaged knife-goblins who creep up on enemy gunlines. They are invisible until they strike.', strong: 'Assassinating ranged squads and heroes', weak: 'Being seen',
        art: { kind: 'hum', head: 'goblin', hat: 'hood', body: 'light', skin: '#6aa83a', c1: '#3a3a2a', c2: '#2a2a1a', metal: '#9a9a9a', weapon: 'knives', build: 0.7, cape: '#3a4a2a', glow: '#ff3a1a' } },
      { id: 'boss', name: 'Boss Gutrot', tier: 2, cost: 230, squad: 1, hp: 460, armor: 'medium', speed: 48, range: 30, dmg: 46, rof: 1.2, dtype: 'melee', proj: 'melee', snd: 'smash', acc: 0.85, aoe: 22, role: 'hero', morale: 100, size: 11, hero: true, aura: { morale: 1, dmg: 0.2, r: 230 }, charge: true,
        desc: 'The biggest goblin, with a mechanical claw-choppa. Nearby goblins stop running away and hit 20% harder.', strong: 'Melee, keeping the horde brave', weak: 'Kiting, anti-armour',
        art: { kind: 'hum', head: 'goblin', hat: 'boss', body: 'heavy', skin: '#6aa83a', c1: '#4a4a4a', c2: '#ff3a1a', metal: '#7a7a6a', weapon: 'choppa', build: 1.25, bulk: 1.4, glow: '#ff3a1a', banner: '#ff3a1a' } },
      { id: 'stompa', name: 'Junk Stompa', tier: 3, cost: 480, squad: 1, hp: 1500, armor: 'heavy', speed: 30, range: 220, dmg: 14, rof: 0.22, dtype: 'small', proj: 'tracer', snd: 'grotgun', acc: 0.5, role: 'heavy', morale: 100, size: 26, fearless: true, walker: true, deathBlast: 80, alt: { dmg: 80, rof: 4, dtype: 'blast', proj: 'shell', snd: 'junkcannon', aoe: 50 },
        desc: 'A towering scrap-walker with a big-shoota and a junk cannon. When it dies, it explodes.', strong: 'Infantry and vehicles', weak: 'Its own reliability, anti-tank',
        art: { kind: 'walker', sub: 'stompa', c1: '#8a6a3a', c2: '#ff3a1a', metal: '#6a6a5a', glow: '#ffaa30' } },
      { id: 'stikk', name: 'Stikkbomb Boyz', tier: 1, cost: 130, squad: 5, hp: 45, armor: 'light', speed: 50, range: 190, dmg: 30, rof: 2.8, dtype: 'blast', proj: 'stikkbomb', snd: 'stone', acc: 0.55, aoe: 40, minRange: 40, misfire: 0.07, role: 'line', morale: 55, size: 5,
        desc: 'Grots with armfuls of stick grenades and no sense of self-preservation. Most of the bombs land on the enemy, and a few land on them.', strong: 'Clumped infantry, trenches', weak: 'Armour, their own fuses',
        art: { kind: 'hum', head: 'goblin', hat: 'none', body: 'light', skin: '#7ab83a', c1: '#5a4a2a', c2: '#a04a2a', metal: '#6a5a4a', weapon: 'stikkbomb', build: 0.66, glow: '#ffaa30' } },
      { id: 'kopta', name: 'Deffkopta', tier: 2, cost: 300, squad: 2, hp: 320, armor: 'medium', speed: 98, range: 230, dmg: 42, rof: 2.2, dtype: 'blast', proj: 'rocket', snd: 'rocket', acc: 0.55, aoe: 34, role: 'flank', morale: 80, size: 14, fly: true, vehicle: true,
        desc: 'Rattling one-goblin scrap-copters with rokkits strapped under the skids. They are fast, loud and barely airworthy, and they love hunting artillery.', strong: 'Artillery, isolated squads', weak: 'Anything that shoots back hard',
        art: { kind: 'gunship', sub: 'kopta', scale: 1.25, c1: '#6a5a3a', c2: '#c83a2a', glow: '#ffaa30' } }
    ]
  },
  spirit: {
    key: 'spirit', name: 'The Veiled Host', short: 'Spirits', unitWord: 'Shades', color: '#70d8ff', color2: '#1a2a3a', accent: '#c0f8ff', blood: '#a0e0ff',
    hq: 'Pale Mausoleum', emblem: 'lantern',
    tagline: 'The dead do not rest. The dead march.',
    traits: ['Ethereal: resist physical damage and phase through walls', 'Fearless; they drain enemy morale', 'Weak to psychic and soul damage'],
    lore: [
      'When a world dies, its ghosts sometimes linger. Where the Veil is thin they gather into a Host: a silent tide of the restless dead led by a ruler who remembers being a king.',
      'Kharon\'s Reach is a graveyard world, the site of a war nobody remembers, and the opening of the Breach woke every soul buried in it. The Pale Regent rose first. He has decided that the living are trespassing on his kingdom.',
      'Spirits are hard to pin down. Bullets pass through them and they glide through walls, and their wails break the bravest regiments. Psychic power and holy fire tear them apart.'
    ],
    leader: { name: 'The Pale Regent', title: 'King Beneath the Veil', portrait: { type: 'spirit', skin: '#c0f0ff', eye: '#70e8ff', c1: '#2a3a5a', c2: '#c0c8d0', bg: '#060e18', hat: 'crown' }, voice: { pitch: 0.55, rate: 0.78, g: 'm' } },
    music: { style: 'spirit', root: 42, scale: 'harm', bpm: 60 },
    powers: [
      { id: 'harvest', name: 'Soul Harvest', cost: 50, cd: 55, radius: 150, desc: 'Drains life from every enemy in the area for 4s and heals nearby spirits by the amount drained.' },
      { id: 'dread', name: 'Dread Wail', cost: 35, cd: 45, radius: 240, desc: 'A scream from beyond. Enemy squads are heavily suppressed and lose morale.' }
    ],
    lines: {
      start: ['The living trespass. Correct them.', 'Rise. Rise, and remember your hatred.', 'This world is a tomb. Fill it.'],
      objTaken: ['The ground remembers us.', 'Another grave reclaimed.', 'Silence falls here.'],
      objLost: ['The warm ones defile the grave.', 'Return. Haunt it.', 'They will not keep it.'],
      losses: ['Unbound, they will return.', 'Fading. Not ending.', 'The Veil calls them back.'],
      kills: ['Join us.', 'Your breath is ours now.', 'Another for the Host.'],
      enemyHeavy: ['Iron and fire. It changes nothing.', 'A great engine. It will rust.'],
      hqHit: ['They profane the Mausoleum!', 'Defend the resting place!'],
      power: ['Your souls are forfeit.', 'Hear the dead scream.', 'Wither.'],
      winning: ['Soon there will be only silence.', 'Their warmth fades.'],
      losing: ['The Veil weakens.', 'Too much light.'],
      victory: ['Rest now. Forever.', 'The kingdom of silence grows.'],
      defeat: ['We return to the dark. We are patient.', 'The grave remembers.'],
      spawnHero: ['The Reaper walks.', 'The Hollow Colossus rises from the barrow.'],
      taunt: ['You will die. We will wait.', 'Your heartbeat is so loud.']
    },
    units: [
      { id: 'wisp', name: 'Grave Wisps', tier: 1, cost: 100, squad: 6, hp: 40, armor: 'ethereal', speed: 60, range: 170, dmg: 7, rof: 1.0, dtype: 'soul', proj: 'soul', snd: 'soul', acc: 0.8, role: 'flank', morale: 100, size: 5, fearless: true, phase: true, fly: true,
        desc: 'Lost souls that drift through walls and hurl bolts of soul-frost.', strong: 'Harassment, ignoring terrain', weak: 'Psychic weapons, focused fire',
        art: { kind: 'ghost', sub: 'wisp', c1: '#70d8ff', glow: '#c0f8ff' } },
      { id: 'revenant', name: 'Revenant Knights', tier: 1, cost: 180, squad: 4, hp: 130, armor: 'ethereal', speed: 44, range: 26, dmg: 18, rof: 1.0, dtype: 'soul', proj: 'melee', snd: 'blade', acc: 0.9, role: 'assault', morale: 100, size: 8, fearless: true, phase: true,
        desc: 'Spectral knights in rusted plate, still loyal to a dead oath. They march through walls straight into enemy lines.', strong: 'Engaging gunlines, holding points', weak: 'Psychic, soul and fire damage',
        art: { kind: 'ghost', sub: 'knight', c1: '#80b0c8', glow: '#a0f0ff', metal: '#8a9aa0' } },
      { id: 'banshee', name: 'Banshee Choir', tier: 2, cost: 220, squad: 4, hp: 80, armor: 'ethereal', speed: 52, range: 170, dmg: 9, rof: 1.6, dtype: 'psychic', proj: 'wail', snd: 'wail', acc: 1, aoe: 60, role: 'line', morale: 100, size: 7, fearless: true, phase: true, fly: true, suppress: 30,
        desc: 'Screaming spirits whose wails hit everyone in a wide area. They suppress targets and break morale.', strong: 'Breaking clustered squads', weak: 'Fragile, psychic damage',
        art: { kind: 'ghost', sub: 'banshee', c1: '#c0a0ff', glow: '#e0d0ff' } },
      { id: 'lantern', name: 'Lanternbearers', tier: 2, cost: 200, squad: 3, hp: 110, armor: 'ethereal', speed: 46, range: 190, dmg: 10, rof: 1.2, dtype: 'soul', proj: 'soul', snd: 'soul', acc: 0.85, role: 'support', morale: 100, size: 8, fearless: true, phase: true, heal: { hp: 5, r: 170 },
        desc: 'Hooded shades with lanterns full of captured souls. Their light mends nearby spirits.', strong: 'Sustaining the Host', weak: 'Psychic, assassination',
        art: { kind: 'ghost', sub: 'lantern', c1: '#5a7a9a', glow: '#ffe080' } },
      { id: 'reaper', name: 'The Soul Reaper', tier: 2, cost: 270, squad: 1, hp: 420, armor: 'ethereal', speed: 54, range: 34, dmg: 44, rof: 1.1, dtype: 'soul', proj: 'melee', snd: 'scythe', acc: 0.95, aoe: 30, role: 'hero', morale: 100, size: 11, hero: true, fearless: true, phase: true, fearAura: { r: 200, v: 6 }, lifesteal: 0.4,
        desc: 'Death with a scythe. Enemies near the Reaper lose courage, and its sweeping blade heals it.', strong: 'Breaking morale, duels', weak: 'Psychic burst damage',
        art: { kind: 'ghost', sub: 'reaper', c1: '#1a1a2a', glow: '#70e8ff' } },
      { id: 'hollow', name: 'Hollow Colossus', tier: 3, cost: 500, squad: 1, hp: 1500, armor: 'ethereal', speed: 32, range: 230, dmg: 50, rof: 1.8, dtype: 'soul', proj: 'soulbeam', snd: 'deathray', acc: 0.9, aoe: 40, role: 'heavy', morale: 100, size: 30, fearless: true, phase: true, fearAura: { r: 260, v: 8 },
        desc: 'A gigantic spectral warrior stitched from a thousand souls. It walks through fortresses and burns squads with soul-fire.', strong: 'Everything physical', weak: 'Psychic weapons, holy fire',
        art: { kind: 'ghost', sub: 'titan', c1: '#4a6a8a', glow: '#80f0ff', metal: '#6a7a8a' } }
    ]
  },
  alien: {
    key: 'alien', name: 'The Zh\'kari Collective', short: 'Aliens', unitWord: 'Zh\'kari', color: '#b040ff', color2: '#20283a', accent: '#40ffd0', blood: '#30d0a0',
    hq: 'Hive Spire', emblem: 'tri',
    tagline: 'We have studied you. You are inefficient.',
    traits: ['Advanced technology: shields, plasma, teleportation', 'Drones and saucers fly over terrain', 'Expensive, but every unit is very capable'],
    lore: [
      'The Zh\'kari are an ancient telepathic species that ended individuality millennia ago. Their Collective spreads across a thousand systems, joined by the psychic song of the Overmind. They abduct, study, catalogue and harvest everything they find.',
      'The Collective did not stumble on the Veil Breach. Its records suggest it may have opened it, as an experiment in harvesting the energies of the realm beyond. The Emissary Xhul-Vaar is here to collect results. The other species fighting over Kharon\'s Reach are test subjects.',
      'Aliens field fewer units than anyone else, but each one is precise. Shielded heavies, teleporting infiltrators, psionic adepts and saucer gunships with death rays. Massed fire breaks their shields, and then they break.'
    ],
    leader: { name: 'Emissary Xhul-Vaar', title: 'Voice of the Overmind', portrait: { type: 'alien', skin: '#a8b8c0', eye: '#101018', c1: '#20283a', c2: '#b040ff', bg: '#0a0a1a', hat: 'none' }, voice: { pitch: 1.5, rate: 0.85, g: 'f' } },
    music: { style: 'alien', root: 48, scale: 'whole', bpm: 120 },
    powers: [
      { id: 'abduct', name: 'Abduction Beam', cost: 55, cd: 60, radius: 70, desc: 'A tractor beam from orbit lifts enemies in a small area and wears them down for 5s, ignoring their armour.' },
      { id: 'gravity', name: 'Gravity Well', cost: 40, cd: 50, radius: 170, desc: 'Creates a singularity for 7s. Enemies inside are pulled inward, heavily slowed and take damage.' }
    ],
    lines: {
      start: ['Experiment commencing. Subjects, begin.', 'The Overmind observes. Perform adequately.', 'Specimens detected. Initiate harvest.'],
      objTaken: ['Node acquired.', 'Efficient.', 'Point secured. Logging.'],
      objLost: ['Node lost. Recalculating.', 'Primitive interference detected.', 'Reclaim the node.'],
      losses: ['Unit lost. Acceptable variance.', 'Shields failing. Reallocate.', 'Inefficient.'],
      kills: ['Specimen terminated.', 'Data collected.', 'Predictable.'],
      enemyHeavy: ['Large primitive engine. Fascinating.', 'Heavy target. Assigning gunships.'],
      hqHit: ['The Spire is under assault. Return.', 'Hive integrity compromised.'],
      power: ['Beam engaged.', 'Gravity is a suggestion.', 'Observe.'],
      winning: ['Results: favourable.', 'The hypothesis is confirmed.'],
      losing: ['Anomalous resistance.', 'Recalibrate. Recalibrate.'],
      victory: ['Experiment concluded. Harvest begins.', 'Superior outcome achieved.'],
      defeat: ['Data incomplete. Withdrawing.', 'This outcome will be studied.'],
      spawnHero: ['The Overseer manifests.', 'Gunship deployed.'],
      taunt: ['You are a statistic.', 'We have catalogued you.']
    },
    units: [
      { id: 'drone', name: 'Seeker Drones', tier: 1, cost: 120, squad: 5, hp: 50, armor: 'light', speed: 58, range: 200, dmg: 6, rof: 0.6, dtype: 'small', proj: 'laser', snd: 'laser', acc: 0.85, role: 'flank', morale: 100, size: 6, fearless: true, fly: true,
        desc: 'Hovering robotic drones with precise lasers. They ignore terrain and never panic.', strong: 'Light infantry, flanking', weak: 'Blast, flak, armour',
        art: { kind: 'drone', c1: '#4a5a6a', glow: '#40ffd0' } },
      { id: 'infil', name: 'Grey Infiltrators', tier: 1, cost: 160, squad: 4, hp: 55, armor: 'light', speed: 50, range: 180, dmg: 12, rof: 1.1, dtype: 'plasma', proj: 'plasma', snd: 'plasma', acc: 0.8, role: 'flank', morale: 70, size: 6, stealth: true, teleport: 9,
        desc: 'Grey-skinned operatives with plasma pistols and stealth fields. They teleport to flank the enemy.', strong: 'Ambush, armoured infantry', weak: 'Detection, sustained fire',
        art: { kind: 'hum', head: 'grey', hat: 'none', body: 'light', skin: '#a8b8c0', c1: '#20283a', c2: '#b040ff', metal: '#8090a0', weapon: 'plasmapistol', glow: '#40ffd0', build: 0.85, slim: true } },
      { id: 'adept', name: 'Psionic Adepts', tier: 2, cost: 230, squad: 4, hp: 70, armor: 'medium', speed: 44, range: 220, dmg: 16, rof: 1.5, dtype: 'psychic', proj: 'psy', snd: 'psy', acc: 0.95, aoe: 25, role: 'line', morale: 90, size: 6, shield: 60, suppress: 15,
        desc: 'Telepaths that release crushing psychic waves. They wear personal shields and their attacks ignore cover.', strong: 'Entrenched infantry, spirits', weak: 'Melee rushes',
        art: { kind: 'hum', head: 'grey', hat: 'psyhalo', body: 'robe', skin: '#b8b0d0', c1: '#3a2a5a', c2: '#b040ff', metal: '#c0a0ff', weapon: 'none', glow: '#d080ff', legs: 'robe', slim: true } },
      { id: 'exo', name: 'Exo-Troopers', tier: 2, cost: 290, squad: 3, hp: 180, armor: 'medium', speed: 38, range: 250, dmg: 32, rof: 1.6, dtype: 'plasma', proj: 'plasma', snd: 'plasma', acc: 0.8, aoe: 18, role: 'assault', morale: 100, size: 9, shield: 120, fearless: true,
        desc: 'Insectoid warriors in shielded exo-armour with plasma cannons. They are slow and very hard to kill.', strong: 'Armoured units, holding lines', weak: 'Melee swarms, AP weapons',
        art: { kind: 'hum', head: 'xeno', hat: 'none', body: 'heavy', skin: '#4a3a5a', c1: '#20283a', c2: '#b040ff', metal: '#5a6a80', weapon: 'plasmacannon', glow: '#40ffd0', bulk: 1.35, scale: 1.25, pack: true } },
      { id: 'overseer', name: 'Overseer Qel', tier: 2, cost: 270, squad: 1, hp: 340, armor: 'medium', speed: 46, range: 230, dmg: 28, rof: 1.2, dtype: 'psychic', proj: 'psy', snd: 'psy', acc: 1, aoe: 30, role: 'hero', morale: 100, size: 9, hero: true, shield: 200, aura: { dmg: 0.15, r: 220 }, teleport: 12,
        desc: 'A floating alien commander with a vast skull. It shields itself, teleports and coordinates the Collective.', strong: 'Psychic devastation, buffing allies', weak: 'Melee assassins',
        art: { kind: 'hum', head: 'grey', hat: 'psyhalo', body: 'robe', skin: '#c0b8d8', c1: '#20283a', c2: '#40ffd0', metal: '#c0a0ff', weapon: 'staff', glow: '#40ffd0', legs: 'robe', scale: 1.2, bighead: true, cape: '#3a2a5a' } },
      { id: 'saucer', name: 'Saucer Gunship', tier: 3, cost: 520, squad: 1, hp: 1100, armor: 'heavy', speed: 50, range: 260, dmg: 30, rof: 0.5, dtype: 'plasma', proj: 'deathray', snd: 'deathray', acc: 0.95, role: 'heavy', morale: 100, size: 26, fearless: true, fly: true, vehicle: true, shield: 300,
        desc: 'A shielded flying saucer that fires a death ray in long sweeping bursts. It hovers over every obstacle.', strong: 'Everything, mobility', weak: 'AP weapons, flak',
        art: { kind: 'saucer', c1: '#8090a0', c2: '#20283a', glow: '#40ffd0' } }
    ]
  }
};
const FACTION_KEYS = Object.keys(FACTIONS);
// index units
const UNIT_INDEX = {};
for (const k of FACTION_KEYS) for (const u of FACTIONS[k].units) { u.faction = k; UNIT_INDEX[k + ':' + u.id] = u; }
function unitDef(f, id) { return UNIT_INDEX[f + ':' + id]; }
const RESEARCH = [
  { id: 't2', name: 'Tier II Doctrine', cost: 380, time: 30, desc: 'Unlocks Tier II units and heroes.' },
  { id: 't3', name: 'Tier III Doctrine', cost: 650, time: 45, req: 't2', desc: 'Unlocks Tier III war engines.' },
  { id: 'weap', name: 'Weapon Refits', cost: 320, time: 35, req: 't2', desc: '+15% damage for all units.' },
  { id: 'arm', name: 'Reinforced Armour', cost: 320, time: 35, req: 't2', desc: '+15% health for newly deployed units; existing units heal fully.' },
  { id: 'eco', name: 'Logistics Network', cost: 260, time: 25, desc: '+25% income from objectives.' }
];

// ---------- v2: abilities, population, ranks ----------
const RESEARCH_V2 = [
  { id: 'fort', name: 'Fortified Lines', cost: 280, time: 30, desc: 'Turrets and HQ gain +40% health and hit harder. Captured points spawn a defence turret.' },
  { id: 'log', name: 'Field Hospitals', cost: 240, time: 25, req: 't2', desc: 'Squads reinforce twice as fast and at half cost. +8 population.' }
];
for (const r of RESEARCH_V2) if (!RESEARCH.some(o => o.id === r.id)) RESEARCH.push(r);
const RANKS = ['Recruit', 'Veteran', 'Elite', 'Legend'];
const STANCES = {
  assault: { name: 'Assault', desc: 'Push up the lane and take the next enemy point. Uses cover on the way and closes to fight.' },
  hold: { name: 'Hold', desc: 'Dig in at the most forward friendly point of the lane, garrison buildings and never chase.' },
  flank: { name: 'Flank', desc: 'Swing wide around the enemy line to hit it from the side or rear, where cover does not help.' },
  harass: { name: 'Harass', desc: 'Raid weakly held points and support squads behind the line. Breaks off when outmatched.' }
};
const ABILITIES = {
  grenade: { name: 'Frag Grenade', cd: 16, range: 170, kind: 'point', desc: 'Throw a grenade. Ignores most cover and flushes the enemy out of it.' },
  barrage: { name: 'Rapid Barrage', cd: 24, range: 0, kind: 'self', desc: 'Throw or fire three times as fast for 5 seconds.' },
  smoke: { name: 'Smoke Screen', cd: 28, range: 150, kind: 'point', desc: 'Smoke blocks aimed fire through it for 10 seconds.' },
  snipe: { name: 'Marked Shot', cd: 20, range: 0, kind: 'target', desc: 'One carefully aimed shot for triple damage at the most valuable target in range.' },
  sprint: { name: 'Sprint', cd: 20, range: 0, kind: 'self', desc: 'Move 60% faster for 5 seconds and shrug off suppression.' },
  leap: { name: 'Pounce', cd: 15, range: 230, kind: 'point', desc: 'Leap onto a distant enemy, knocking down whatever is under the landing.' },
  brace: { name: 'Brace', cd: 26, range: 0, kind: 'self', desc: 'Lock shields or harden up: take half damage for 6 seconds.' },
  warcry: { name: 'War Cry', cd: 40, range: 0, kind: 'self', desc: 'Nearby allies recover morale and fight harder for 8 seconds.' },
  mend: { name: 'Mending Pulse', cd: 36, range: 0, kind: 'self', desc: 'Heal nearby allies for a third of their health.' },
  cleave: { name: 'Whirlwind', cd: 18, range: 0, kind: 'self', desc: 'A sweeping strike that hits everything around the hero.' },
  overcharge: { name: 'Overcharge', cd: 38, range: 0, kind: 'self', desc: 'Main weapon fires nearly twice as fast for 6 seconds.' },
  stomp: { name: 'Ground Slam', cd: 22, range: 0, kind: 'self', desc: 'Smash the ground: damages and throws nearby enemies.' },
  bombrun: { name: 'Bombing Run', cd: 26, range: 260, kind: 'point', desc: 'Drop a stick of bombs along the line of flight.' },
  incendiary: { name: 'Scorched Earth', cd: 24, range: 180, kind: 'point', desc: 'Set the ground alight for 7 seconds. Fire ignores cover.' },
  mindshock: { name: 'Mind Shock', cd: 26, range: 220, kind: 'point', desc: 'A psychic blast that stuns and suppresses everything in the area.' }
};
function abilitiesFor(d) {
  const melee = d.range < 45, arcW = ['grenade', 'stikkbomb', 'stone', 'glob', 'fireball'].includes(d.proj);
  if (d.vehicle && d.fly) return ['bombrun'];
  if (d.vehicle || d.walker || d.size >= 18) return [melee ? 'stomp' : 'overcharge'];
  if (d.hero) return [d.heal ? 'mend' : 'warcry', melee ? 'cleave' : (d.dtype === 'psychic' ? 'mindshock' : 'snipe')];
  if (melee) return [d.charge ? 'leap' : (d.hp >= 100 ? 'brace' : 'sprint')];
  if (arcW) return ['barrage'];
  if (d.static || d.range >= 280) return ['snipe'];
  if (d.stealth) return ['smoke'];
  if (d.dtype === 'fire') return ['incendiary'];
  if (d.dtype === 'psychic') return ['mindshock'];
  if (d.fly) return ['sprint'];
  return ['grenade'];
}
for (const k of FACTION_KEYS) for (const u of FACTIONS[k].units) { u.pop = u.pop || (u.hero ? 3 : Math.max(1, Math.round(u.cost / 70))); u.abilities = u.abilities || abilitiesFor(u); }
// ---------- balance pass (tools/simtest.js matrix): per-faction scale on unit hp and damage ----------
const BALANCE = { human: 1.05, elf: 1.07, slime: 1.03, demon: 0.95, reptile: 1.3, goblin: 1.05, spirit: 0.76, alien: 1.08 };
for (const k of FACTION_KEYS) { const m = BALANCE[k] || 1; if (m !== 1) for (const u of FACTIONS[k].units) { u.hp = Math.round(u.hp * m); if (u.dmg) u.dmg = +(u.dmg * m).toFixed(2); if (u.mdmg) u.mdmg = +(u.mdmg * m).toFixed(2); } }
