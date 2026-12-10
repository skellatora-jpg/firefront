// ---------- Unit voice lines (barks) + bark director ----------
// Each unit: v = speech voice { g: 'm'|'f', pitch 0..2, rate }, and short lines for
// deploy (bought/arrived), attack (order given / engaging), losses (squad badly hurt), kill (enemy squad member down), death (unit falls).
'use strict';
const VOICELINES = {
  // ----- Solar Dominion: gruff, clipped soldiers -----
  human_guard: { v: { g: 'm', pitch: 0.8, rate: 1.05 }, deploy: ['Ashguard, reporting!', 'Line squad ready, sir.', 'Rifles charged. Where do you want us?'], attack: ['Fire by ranks!', 'Lasguns up! Open fire!', 'For the Undying Sun!'], losses: ['We are taking casualties!', 'Medic! Medic!', 'Hold the line, damn it!'], kill: ['Got one!', 'Target down!', 'Keep it up, lads!'], death: ['Argh!', 'Sun preserve me...', 'Man down!'] },
  human_lancer: { v: { g: 'm', pitch: 0.75, rate: 1.0 }, deploy: ['Lancers, krak loaded.', 'Point us at something big.'], attack: ['Missile away!', 'Brace for backblast!', 'Lock and fire!'], losses: ['Lost the loader!', 'They are on the launcher!'], kill: ['Direct hit!', 'Scratch one!'], death: ['Launcher down...', 'Gah!'] },
  human_storm: { v: { g: 'm', pitch: 0.7, rate: 1.1 }, deploy: ['Stormtroopers deployed.', 'Carapace sealed. Ready.'], attack: ['Hellguns, suppress and advance!', 'Move and fire. No mercy.', 'Clear them out.'], losses: ['Trooper down, keep moving!', 'Close ranks!'], kill: ['Hostile neutralised.', 'Clean kill.'], death: ['Armour breached...', 'Ugh!'] },
  human_pyre: { v: { g: 'm', pitch: 0.6, rate: 0.95 }, deploy: ['Pyre Sappers. Tanks full.', 'Who ordered the bonfire?'], attack: ['Burn them out!', 'Light it up!', 'Purge with flame!'], losses: ['Tank is leaking!', 'They are picking us off!'], kill: ['Toasted.', 'Ashes to ashes.'], death: ['My tank... no!', 'Burning!'] },
  human_commissar: { v: { g: 'm', pitch: 0.6, rate: 0.9 }, deploy: ['Commissar Valen. Cowardice ends today.', 'I am here. Stand up straight.'], attack: ['Forward, or face my pistol!', 'No retreat! Advance!', 'In the Sun\'s name, charge!'], losses: ['Stand firm! I see you running!', 'Courage, guardsmen!'], kill: ['Executed.', 'Judgement delivered.'], death: ['The Sun... endures...', 'Hold... the line...'] },
  human_bastion: { v: { g: 'm', pitch: 0.65, rate: 0.95 }, deploy: ['Bastion rolling out.', 'Sixty tonnes of faith. Ready.'], attack: ['Main gun, fire!', 'Load high explosive!', 'Target acquired. Firing.'], losses: ['Hull breach!', 'Engine is on fire!'], kill: ['Target destroyed.', 'Flattened them.'], death: ['Bail out! Bail out!', 'We are brewing up!'] },
  human_grenadier: { v: { g: 'm', pitch: 0.85, rate: 1.1 }, deploy: ['Grenadiers. Satchels full.', 'Who needs a trench cleared?'], attack: ['Frag out!', 'Fire in the hole!', 'Lob it over!'], losses: ['They are flanking us!', 'Running low, sir!'], kill: ['That cleared the trench.', 'Splash one!'], death: ['Grenade! Ugh...', 'Augh!'] },
  human_vulture: { v: { g: 'f', pitch: 1.0, rate: 1.15 }, deploy: ['Vulture on station.', 'Gunship airborne. Give me targets.'], attack: ['Strafing run!', 'Guns guns guns!', 'Rolling in hot!'], losses: ['Taking fire! Taking fire!', 'Engine two is hit!'], kill: ['Splash one, Vulture.', 'Good hits!'], death: ['Mayday, mayday!', 'Going down!'] },
  // ----- Sylvaris Ascendancy: calm, measured -----
  elf_dawn: { v: { g: 'f', pitch: 1.2, rate: 0.95 }, deploy: ['The Dawn Guard answers.', 'We stand with the light.'], attack: ['Loose the discs.', 'Strike swiftly.', 'With grace, now.'], losses: ['Our numbers thin.', 'Mourn later. Fight now.'], kill: ['One less shadow.', 'As foreseen.'], death: ['The stars... call...', 'Ah...'] },
  elf_thorn: { v: { g: 'f', pitch: 1.1, rate: 0.9 }, deploy: ['Rangers. Unseen, as ever.', 'Our arrows are patient.'], attack: ['Draw. Loose.', 'I have the mark.', 'Silently.'], losses: ['They have found our blind.', 'Fall back to the treeline.'], kill: ['Through the eye.', 'A clean shot.'], death: ['Seen... at last...', 'My bow...'] },
  elf_wraithd: { v: { g: 'f', pitch: 1.3, rate: 1.05 }, deploy: ['The blades dance.', 'Wraithdancers, ready.'], attack: ['Dance with us.', 'Blades, now!', 'Too slow!'], losses: ['The dance falters.', 'Sisters, regroup!'], kill: ['Graceless.', 'Cut down.'], death: ['The dance... ends...', 'Hhh...'] },
  elf_starseer: { v: { g: 'f', pitch: 1.35, rate: 0.85 }, deploy: ['I have seen this battle already.', 'The Starseer walks.'], attack: ['Storm of the heavens!', 'Let the sky judge them.'], losses: ['The threads unravel.', 'This was not foreseen.'], kill: ['Their thread is cut.', 'Fate is kept.'], death: ['The stars go dark...', 'I see... nothing...'] },
  elf_skimmer: { v: { g: 'm', pitch: 1.05, rate: 0.95 }, deploy: ['Moonlance aloft.', 'Skimmer ready. The lance is bright.'], attack: ['Lance charged. Fire.', 'Engaging armour.'], losses: ['Grav-field failing.', 'Hull scored!'], kill: ['Pierced.', 'Their engine burns.'], death: ['We fall to earth...', 'Lost the field!'] },
  elf_sentinel: { v: { g: 'm', pitch: 0.55, rate: 0.7 }, deploy: ['I wake again.', 'The dead hero stands.'], attack: ['Remember me.', 'Wraith-cannon. Burn.'], losses: ['My shell cracks.', 'The soul-stone dims.'], kill: ['Another for the dead.', 'Silence them.'], death: ['Return me... to sleep...', 'At last... rest...'] },
  // ----- Gelid Congress: gurgling extremes -----
  slime_blobling: { v: { g: 'm', pitch: 2.0, rate: 1.5 }, deploy: ['Blub blub!', 'We are many!', 'Squish squish!'], attack: ['Absorb!', 'Engulf them!', 'Bounce bounce!'], losses: ['Pop! Pop!', 'Fewer of us!'], kill: ['Tasty!', 'Absorbed!'], death: ['Pop!', 'Blurgh!', 'Splat!'] },
  slime_spitter: { v: { g: 'm', pitch: 1.8, rate: 1.2 }, deploy: ['Gurgle. Ready to spit.', 'Glands full.'], attack: ['Hhhhk, ptoo!', 'Melt them!', 'Spit!'], losses: ['We are drying out!', 'Leaking!'], kill: ['Dissolved.', 'Melty!'], death: ['Hssss...', 'Blorp!'] },
  slime_bulwark: { v: { g: 'm', pitch: 0.1, rate: 0.6 }, deploy: ['We... are... the wall.', 'Bulwark... oozes... forward.'], attack: ['Crush... and... absorb.', 'Engulf.'], losses: ['We... split...', 'Mass... lost.'], kill: ['Digested.', 'Mmmm... metal.'], death: ['We... divide...', 'Glorrrp...'] },
  slime_jelly: { v: { g: 'f', pitch: 1.9, rate: 0.8 }, deploy: ['Bzzzt. We drift.', 'The jellies are charged.'], attack: ['Shock! Shock!', 'Crackle and pop!'], losses: ['Our charge fades!', 'Popping!'], kill: ['Fried!', 'Zapped!'], death: ['Fzzzt...', 'Plip.'] },
  slime_nucleusmind: { v: { g: 'm', pitch: 0.05, rate: 0.55 }, deploy: ['The Ancient... thinks.', 'We remember... everything.'], attack: ['Their minds... are soft.', 'Think... them... apart.'], losses: ['Cells... dying...', 'The Congress... bleeds.'], kill: ['Their thoughts... are ours.', 'Absorbed... into memory.'], death: ['The mind... dissolves...', 'Forgetting... all...'] },
  slime_colossus: { v: { g: 'm', pitch: 0.0, rate: 0.5 }, deploy: ['AMALGAM... RISES.', 'WE ARE... THE FLOOD.'], attack: ['CRUSH.', 'DROWN... THEM.'], losses: ['MASS... SHEDDING.', 'WE... THIN.'], kill: ['CONSUMED.', 'MORE... MASS.'], death: ['WE... BURST...', 'GLORRRRP.'] },
  // ----- Infernal Court: deep, slow menace (imps cackle) -----
  demon_imp: { v: { g: 'm', pitch: 1.9, rate: 1.45 }, deploy: ['Hee hee! Fire time!', 'Imps! Imps! Imps!'], attack: ['Burn burn burn!', 'Get them, hee hee!', 'Toast them!'], losses: ['Ow! Ow! Ow!', 'Not fair!'], kill: ['Crispy!', 'Hee hee hee!'], death: ['Eeeek!', 'Back to the pit!'] },
  demon_succubus: { v: { g: 'f', pitch: 0.9, rate: 0.9 }, deploy: ['Did you miss us, darling?', 'Mmm. Fresh hearts.'], attack: ['Come closer, sweet thing.', 'Kneel for me.', 'Let me hold you.'], losses: ['How rude.', 'You will pay for that.'], kill: ['Such a waste. Delicious.', 'Sweet dreams.'], death: ['Remember... me...', 'Ah... cruel...'] },
  demon_pyrefiend: { v: { g: 'm', pitch: 0.35, rate: 0.85 }, deploy: ['The pyre hungers.', 'Molten and ready.'], attack: ['Burn to ash!', 'Taste the inferno!'], losses: ['Our flames gutter!', 'Embers, rally!'], kill: ['Cinders.', 'Fuel for the fire.'], death: ['I... cool...', 'Hsssss...'] },
  demon_brute: { v: { g: 'm', pitch: 0.1, rate: 0.75 }, deploy: ['BRUTES. SMASH.', 'Point. We break.'], attack: ['CHARGE!', 'Smash them flat!', 'RAAAGH!'], losses: ['They sting us!', 'Brute down. Angry now!'], kill: ['Squish.', 'Broken!'], death: ['URGH!', 'Back... to... fire...'] },
  demon_archfiend: { v: { g: 'm', pitch: 0.05, rate: 0.75 }, deploy: ['Malgareth has come.', 'Kneel, mortals, or burn.'], attack: ['Your souls are mine!', 'Burn in my shadow!', 'Feed the blade!'], losses: ['Insolent worms!', 'You dare wound me?'], kill: ['Another soul for the Court.', 'Pathetic.'], death: ['I will return... I always return...', 'This flesh... fails...'] },
  demon_behemoth: { v: { g: 'm', pitch: 0.0, rate: 0.55 }, deploy: ['GRRRRROOOAR.', 'The furnace walks.'], attack: ['BURRRN.', 'FIRE... EVERYTHING.'], losses: ['RRRAAGH!', 'Furnace... cracks.'], kill: ['ASH.', 'Grrrr... good.'], death: ['GROOOAAARGH!', 'The fire... escapes...'] },
  // ----- Scaled Throne: hissing cadence -----
  reptile_skink: { v: { g: 'm', pitch: 1.6, rate: 1.35 }, deploy: ['Ssskinks ready!', 'Quick quick, we go!'], attack: ['Dartsss! Now!', 'Ssstrike!', 'Poison them!'], losses: ['Ssscatter!', 'Too many falling!'], kill: ['Ssslept forever.', 'Hah! Poisoned!'], death: ['Ssss... ah...', 'Kkkh!'] },
  reptile_scaleguard: { v: { g: 'm', pitch: 0.45, rate: 0.85 }, deploy: ['Ssscale Guard. Ssshields up.', 'The Throne commandsss.'], attack: ['Ssspearsss forward!', 'Hold and ssstrike!'], losses: ['Close the ssshields!', 'The wall bendsss.'], kill: ['Ssslain.', 'For Tzal.'], death: ['The sssun... sets...', 'Hhhsss...'] },
  reptile_raptor: { v: { g: 'm', pitch: 0.9, rate: 1.3 }, deploy: ['The hunt beginsss.', 'Ssstalkers. Hungry.'], attack: ['Run them down!', 'Ssslash!', 'Tear!'], losses: ['The pack thinsss!', 'Ssscatter and circle!'], kill: ['Prey.', 'Ssshredded!'], death: ['Rrraak!', 'Ssss...'] },
  reptile_basilisk: { v: { g: 'm', pitch: 0.55, rate: 0.9 }, deploy: ['Ssslingsss ready.', 'Ssstones for the enemy.'], attack: ['Loosse the ssstone!', 'Petrify them!'], losses: ['They reach usss!', 'Crew down!'], kill: ['Turned to ssstone.', 'Crushed.'], death: ['Ssstone... cold...', 'Hhk!'] },
  reptile_sunpriest: { v: { g: 'm', pitch: 0.7, rate: 0.8 }, deploy: ['Xoatl walksss in the light.', 'The sssun ssseesss you.'], attack: ['Burn in sssunfire!', 'Ssscorching light!'], losses: ['My children bleed!', 'Ssshelter in the light!'], kill: ['Cleansssed.', 'The sssun takesss you.'], death: ['The light... fadesss...', 'Tzal... forgive...'] },
  reptile_thunderhorn: { v: { g: 'm', pitch: 0.1, rate: 0.7 }, deploy: ['THUNDERHORN. ARRIVESSS.', 'The ground ssshakes for me.'], attack: ['Sssiege cannon. FIRE.', 'Ssstampede!'], losses: ['Armour cracksss!', 'RRRAAGH!'], kill: ['Ssshattered.', 'Trampled.'], death: ['The horn... fallsss...', 'GRRHHHSSS!'] },
  reptile_drake: { v: { g: 'm', pitch: 1.0, rate: 1.15 }, deploy: ['Drakesss take wing!', 'Sssky-guard ready.'], attack: ['Dive! Dive!', 'Ssspears down!'], losses: ['Wingsss torn!', 'The sssky turnsss on usss!'], kill: ['Ssskewered!', 'From above!'], death: ['Falling! Ssss!', 'Kraaah!'] },
  // ----- Rustgut Scrap-Horde: high and fast -----
  goblin_grot: { v: { g: 'm', pitch: 2.0, rate: 1.55 }, deploy: ['Oi! We\'s here!', 'Grots ready! Probably!', 'Wot we shootin\'?'], attack: ['Shoot \'em! Shoot \'em!', 'Waaagh! Sort of!', 'Get \'em, ladz!'], losses: ['Run away! Run away!', 'Dis is a bad idea!'], kill: ['I got one! I got one!', 'Hehehe!'], death: ['Aaaa!', 'Not me boots!'] },
  goblin_boomstick: { v: { g: 'm', pitch: 1.6, rate: 1.4 }, deploy: ['Boomstick Boyz! Loaded!', 'Wanna see it go boom?'], attack: ['Up close an\' personal!', 'BOOM!', 'Blast \'em!'], losses: ['Oi, dat hurt!', 'Where\'d everyone go?'], kill: ['Boom! Hahaha!', 'Dat\'s a mess!'], death: ['Me stick!', 'Waaargh...'] },
  goblin_rokkit: { v: { g: 'm', pitch: 1.75, rate: 1.45 }, deploy: ['Rokkit Loonz! Mostly aimed!', 'Who wants a rokkit?'], attack: ['Rokkit away! I fink!', 'Point da pointy end!', 'Fire! Wait, wrong way!'], losses: ['We\'s runnin\' outta loonz!', 'Ow ow ow!'], kill: ['It went where I pointed!', 'Kaboom!'], death: ['It went da wrong way!', 'Wheeee... urk!'] },
  goblin_sneaky: { v: { g: 'm', pitch: 1.9, rate: 1.2 }, deploy: ['Shhh. We\'s sneaky.', 'Nobody sees us. Hehe.'], attack: ['Stab stab stab!', 'Surprise!', 'Got ya!'], losses: ['We been spotted!', 'Leg it!'], kill: ['Didn\'t see me, did ya?', 'Shhh. Dead now.'], death: ['Ow! Not so sneaky...', 'Eek!'] },
  goblin_boss: { v: { g: 'm', pitch: 1.2, rate: 1.15 }, deploy: ['Da Boss is ere! Look busy!', 'Who wants a krumpin\'?'], attack: ['WAAAGH! Get stuck in!', 'Chop \'em up, ladz!', 'Follow da Boss!'], losses: ['Stop dyin\', ya gitz!', 'Oi! Get back ere!'], kill: ['Dat\'s how a boss does it!', 'Krumped!'], death: ['Ya... got... lucky...', 'Da Boss... is... down...'] },
  goblin_stompa: { v: { g: 'm', pitch: 1.4, rate: 1.25 }, deploy: ['Stompa is go! STOMP STOMP!', 'Biggest gun! Biggest walker!'], attack: ['Junk cannon! FIRE!', 'Stomp \'em flat!'], losses: ['Bits are fallin\' off!', 'Fix it! Hit it wiv a wrench!'], kill: ['Stomped!', 'Hahaha! Squashed!'], death: ['She\'s gonna blow!', 'Abandon da Stompa!'] },
  goblin_stikk: { v: { g: 'm', pitch: 2.0, rate: 1.6 }, deploy: ['Stikkbombs! Lotsa stikkbombs!', 'We got bombs! Hehe!'], attack: ['Chuck it! Chuck it!', 'Bomb\'s away!', 'Pull da pin! Which end?'], losses: ['Who dropped dat?!', 'Too many booms!'], kill: ['Ka-blammo!', 'Dat one landed!'], death: ['Uh oh. Wrong end.', 'Boom... ow.'] },
  goblin_kopta: { v: { g: 'm', pitch: 1.8, rate: 1.5 }, deploy: ['Deffkopta! Up, up!', 'Wheee! Flyin\'!'], attack: ['Rokkits from above!', 'Dakka dakka!'], losses: ['We\'s on fire! Again!', 'Da spinny bit is wobbly!'], kill: ['Got \'im from da sky!', 'Wheee! Boom!'], death: ['Goin\' down!', 'Spinny bit broke!'] },
  // ----- Veiled Host: eerie, slow, echoing -----
  spirit_wisp: { v: { g: 'f', pitch: 1.8, rate: 0.7 }, deploy: ['We drift... we remember...', 'Cold... so cold...'], attack: ['Join us...', 'Feel the frost...'], losses: ['We fade...', 'Lost... again...'], kill: ['One more... for the dark.', 'Rest... with us.'], death: ['Gone...', 'Ahhhh...'] },
  spirit_revenant: { v: { g: 'm', pitch: 0.4, rate: 0.7 }, deploy: ['Our oath... holds.', 'The knights ride... once more.'], attack: ['For the dead king!', 'March... through them.'], losses: ['The oath... weakens.', 'Brothers... fall again.'], kill: ['Sworn... and slain.', 'Justice... of the grave.'], death: ['Oath... fulfilled...', 'Rust... to dust...'] },
  spirit_banshee: { v: { g: 'f', pitch: 2.0, rate: 0.75 }, deploy: ['We sing... for the dying.', 'Listen... to our song.'], attack: ['Wail! Wail!', 'Hear us... and despair!'], losses: ['Our choir... thins.', 'Silenced...'], kill: ['Their song... ends.', 'Mourned.'], death: ['Our song... fades...', 'Aaaaahhh...'] },
  spirit_lantern: { v: { g: 'm', pitch: 0.7, rate: 0.7 }, deploy: ['We carry... the light of the lost.', 'Lanterns... lit.'], attack: ['Into the lantern... with you.', 'Your soul... burns bright.'], losses: ['The light... flickers.', 'Our flames... gutter.'], kill: ['Another light... for the lantern.', 'Collected.'], death: ['The lantern... goes out...', 'Darkness...'] },
  spirit_reaper: { v: { g: 'm', pitch: 0.1, rate: 0.6 }, deploy: ['Your time... has come.', 'The harvest... begins.'], attack: ['Reap.', 'None escape... the scythe.'], losses: ['Death... cannot die.', 'Interesting...'], kill: ['Harvested.', 'Your hour... struck.'], death: ['I will... wait...', 'Even death... rests...'] },
  spirit_hollow: { v: { g: 'm', pitch: 0.0, rate: 0.5 }, deploy: ['WE ARE... THOUSANDS.', 'THE HOLLOW... WAKES.'], attack: ['BURN... WITH SOULFIRE.', 'JOIN... THE CHORUS.'], losses: ['VOICES... ESCAPING.', 'WE... UNRAVEL.'], kill: ['ONE MORE... VOICE.', 'ABSORBED.'], death: ['FREE... AT LAST...', 'WE... SCATTER...'] },
  // ----- Zh'kari Collective: odd, flat, clinical -----
  alien_drone: { v: { g: 'f', pitch: 2.0, rate: 1.6 }, deploy: ['Unit online.', 'Drone swarm deployed.'], attack: ['Target lock.', 'Engaging. Engaging.'], losses: ['Swarm integrity low.', 'Units offline.'], kill: ['Target terminated.', 'Organic removed.'], death: ['Error.', 'Signal lost.'] },
  alien_infil: { v: { g: 'f', pitch: 1.6, rate: 0.85 }, deploy: ['We were always here.', 'Phase-cloak active.'], attack: ['Specimens located.', 'Commence extraction.'], losses: ['Cloak compromised.', 'Withdraw. Recalibrate.'], kill: ['Specimen expired.', 'Noted.'], death: ['Report... to... the Overmind...', 'Unexpected.'] },
  alien_adept: { v: { g: 'm', pitch: 1.5, rate: 0.75 }, deploy: ['We hear your thoughts.', 'Adepts, attuned.'], attack: ['Think... of pain.', 'Collapse their minds.'], losses: ['The link... frays.', 'Our shields fail.'], kill: ['Mind extinguished.', 'Quiet now.'], death: ['The voices... stop...', 'Disconnected.'] },
  alien_exo: { v: { g: 'm', pitch: 0.4, rate: 0.8 }, deploy: ['Exo-shell sealed. Click-click.', 'Hive-trooper ready.'], attack: ['Plasma discharge.', 'Advance. Do not stop.'], losses: ['Shell fracture.', 'Shields depleted.'], kill: ['Crushed. Click.', 'Target melted.'], death: ['Hive... remembers...', 'Click... click...'] },
  alien_overseer: { v: { g: 'm', pitch: 1.3, rate: 0.7 }, deploy: ['Overseer Qel observes.', 'The experiment proceeds.'], attack: ['Fascinating. Destroy them.', 'Apply pressure.'], losses: ['Losses exceed projections.', 'Adjusting parameters.'], kill: ['Hypothesis confirmed.', 'As calculated.'], death: ['The Overmind... will learn...', 'Data... incomplete...'] },
  alien_saucer: { v: { g: 'f', pitch: 1.7, rate: 0.8 }, deploy: ['Saucer descending.', 'Death ray primed.'], attack: ['Sweeping.', 'Commence burn.'], losses: ['Shield harmonics failing.', 'Hull breach.'], kill: ['Sector cleansed.', 'Vaporised.'], death: ['Gravity... uncompensated...', 'Crashing.'] }
};
// bark director: rate-limited, prefers the player's side and units near the camera
const VoiceLines = (() => {
  const GAP = 4.5, SAME = 14, P = { deploy: 1, order: 1, attack: 0.45, losses: 0.8, kill: 0.3, death: 0.22 };
  let lastT = -1e9, pollT = 0; const lastKey = {}, prevState = new WeakMap(), hurt = new WeakSet();
  const live = g => typeof UI !== 'undefined' && g && g === UI.game && !g.over;
  const on = () => typeof Audio !== 'undefined' && Audio.settings.voice !== false && !(typeof UI !== 'undefined' && UI.settings && UI.settings.voice === false);
  function near(x, y) { const c = typeof R3D !== 'undefined' && R3D.cam; if (!c) return true; const px = 1 / 16, d = Math.hypot(x - c.x / px, y - c.z / px); return d < c.dist * 1.6 / px + 220; }
  function bark(g, sq, kind, x, y, force) {
    if (!live(g) || !sq || !sq.def || !on()) return false; const d = sq.def, key = d.faction + '_' + d.id, L = VOICELINES[key]; if (!L) return false;
    const lines = L[kind === 'order' ? 'attack' : kind]; if (!lines || !lines.length) return false;
    const mine = sq.side === 0 || g.opt.aivai; if (sq.side > 1 || !mine) return false; // only the player's own faction speaks
    if (x === undefined) { const u = sq.leader; if (!u) return false; x = u.x; y = u.y; }
    const now = performance.now() / 1000; if (!force && now - lastT < GAP) return false;
    if (!force) { if (!mine && Math.random() > 0.35) return false; if (Math.random() > P[kind]) return false; if (!near(x, y)) return false; }
    const k = key + kind; if (lastKey[k] && now - lastKey[k] < SAME && !force) return false;
    if (Audio.Voice.busy) return false;
    const text = U.pick(lines); if (!Audio.Voice.bark(text, L.v)) return false;
    lastT = now; lastKey[k] = now; try { g.fx.text(x, y, '"' + text + '"', FACTIONS[d.faction].color); } catch (e) { }
    return true;
  }
  // hooks called from game.js / ui.js
  function deploy(g, sq) { if (sq.scripted) return; bark(g, sq, 'deploy', undefined, undefined, sq.side === 0 && !g.opt.aivai && performance.now() / 1000 - lastT > 1.5); }
  function order(g, sq) { bark(g, sq, 'order', undefined, undefined, performance.now() / 1000 - lastT > 1.5); }
  function death(g, u, src) {
    if (!live(g)) return; const sq = u.squad;
    if (src && src.squad && src.side !== u.side && Math.random() < 0.5) { if (bark(g, src.squad, 'kill', src.x, src.y)) return; }
    if (sq && sq.alive && !hurt.has(sq) && sq.def.squad > 1 && sq.units.filter(q => q.alive).length <= sq.def.squad / 2) { hurt.add(sq); if (bark(g, sq, 'losses')) return; }
    if (sq) bark(g, sq, 'death', u.x, u.y);
  }
  // poll: squads that just started engaging, single-model units badly hurt
  function tick(g, dt) {
    if (!live(g)) return; pollT -= dt; if (pollT > 0) return; pollT = 0.5;
    for (const sq of g.squads) {
      if (!sq.alive || sq.side > 1) continue; const was = prevState.get(sq); prevState.set(sq, sq.state);
      if (sq.state === 'engage' && was && was !== 'engage') bark(g, sq, 'attack');
      if (sq.def.squad === 1 && !hurt.has(sq)) { const u = sq.leader; if (u && u.hp < u.maxHp * 0.35) { hurt.add(sq); bark(g, sq, 'losses'); } }
    }
  }
  return { bark, deploy, order, death, tick, lines: VOICELINES };
})();
