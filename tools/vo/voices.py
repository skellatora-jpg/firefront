# Voice casting for every speaker: a Qwen3-TTS VoiceDesign description (who is speaking) + per-category
# delivery (how this line is performed) + per-faction ffmpeg post chain. Used by gen.py.
# Keep every voice LOUD, energetic and intelligible -- the FX only colour the voice, they must not bury it.

# ---- delivery per line category (unit barks + leader/campaign lines) ----
CAT = {
    # unit barks
    'deploy':  'Speaking loudly and confidently, full of energy, announcing arrival on the battlefield.',
    'attack':  'Shouting loudly and forcefully, an urgent, aggressive battle cry in the heat of combat.',
    'losses':  'Panicked, desperate yelling under heavy fire, breathless and urgent.',
    'kill':    'A savage, triumphant shout of victory, exultant and loud.',
    'death':   'A short, pained, agonised dying cry, gasping, full of anguish.',
    # leader lines
    'start':   'A commanding, rousing shout to the troops before battle, powerful and loud.',
    'objTaken': 'Firm, satisfied and proud, projecting loudly over the battlefield.',
    'objLost': 'Angry and urgent, shouting orders to retake the ground.',
    'losses_l': 'Alarmed, furious shouting as troops fall.',
    'kills':   'Grim, triumphant and loud, savouring the kill.',
    'enemyHeavy': 'An alarmed, urgent warning shout.',
    'hqHit':   'Frantic, urgent alarm, shouting for everyone to defend.',
    'power':   'A powerful, commanding shout calling down a devastating strike.',
    'winning': 'Triumphant, rousing and fierce, urging the troops forward.',
    'losing':  'Strained, desperate and urgent.',
    'victory': 'Exultant, booming victory proclamation.',
    'defeat':  'Bitter, broken and furious in defeat.',
    'spawnHero': 'Proud, booming announcement.',
    'taunt':   'Mocking, contemptuous and menacing taunt, sneering and loud.',
    'ref':     'Speaking loudly, forcefully and with lots of energy and emotion, projecting over the noise of battle.',
    'brief':   'A grim, determined briefing to the soldiers, firm and clear, with steel in the voice.',
}
# faction-level delivery tweaks appended after the category text (keeps factions distinct)
FAC_STYLE = {
    'human':   'Clear British-army diction.',
    'elf':     'Crisp, precise, noble articulation; proud and haughty.',
    'slime':   'Wet, gurgling, bubbling throat sounds between words, but every word is clearly understood.',
    'demon':   'Menacing and sinister, relishing cruelty.',
    'reptile': 'Reptilian, with a sharp hissing edge on every s sound, aggressive and loud, never quiet; the words stay clear.',
    'goblin':  'Loud, manic and cackling with glee, raspy and nasal, fast and rough, never quiet or gentle.',
    'spirit':  'Haunting, otherworldly and mournful, yet loud, projected and clearly spoken, not whispered.',
    'alien':   'Cold, clipped and clinical, precise and synthetic-sounding, emotionally detached but loud and crisp.',
}
# category overrides per faction (aliens stay cold even when shouting, spirits stay eerie)
FAC_CAT = {
    'alien': {'attack': 'Commanding, clipped and forceful, loud and precise.', 'kill': 'Coldly satisfied, crisp and loud.',
              'losses': 'Clipped, tense and urgent, a controlled alarm.', 'death': 'A distorted, strained cry of pain, cut off abruptly.'},
    'spirit': {'attack': 'A loud, haunting, wailing battle cry.', 'kill': 'A chilling, satisfied, echoing proclamation.',
               'death': 'A long, fading, anguished wail.'},
}

# ---- who is speaking (voice design prompt) ----
SPK = {
 # Solar Dominion -- gruff, shouted soldiers
 'human_guard':     'A gruff, hoarse male infantry sergeant in his forties with a gravelly, battle-worn voice.',
 'human_lancer':    'A tough male rocket-team soldier in his thirties with a rough, gritty voice.',
 'human_storm':     'A hard, disciplined male stormtrooper in his thirties with a deep, clipped, steely voice.',
 'human_pyre':      'A deep, smoky, rasping male flamethrower trooper in his fifties, a hoarse voice wrecked by fumes.',
 'human_commissar': 'A stern, fanatical male political officer in his fifties with a deep, cutting, authoritative baritone.',
 'human_bastion':   'A deep-voiced, gruff male tank commander in his forties, barking through the noise of the engine.',
 'human_grenadier': 'A rowdy, rough-voiced young male soldier in his twenties, brash and cocky.',
 'human_vulture':   'A tough, confident female gunship pilot in her thirties with a sharp, commanding voice.',
 'leader_human':    'A hardened female army colonel in her forties with a commanding, slightly husky, authoritative voice.',
 # Sylvaris -- crisp, proud elves
 'elf_dawn':        'A proud young female elven warrior with a clear, bright, ringing voice.',
 'elf_thorn':       'A cool, confident female elven ranger with a low, smooth, precise voice.',
 'elf_wraithd':     'A fierce, agile female elven blade-dancer with a sharp, bright, intense voice.',
 'elf_starseer':    'An ancient, regal female elven seer with a resonant, commanding, otherworldly voice.',
 'elf_skimmer':     'A proud male elven pilot with a crisp, clear tenor voice.',
 'elf_sentinel':    'A towering, ancient male elven construct with a deep, hollow, resonant, booming voice.',
 'leader_elf':      'A haughty, regal female elven farseer with a clear, resonant, imperious voice.',
 # Gelid Congress -- slimes
 'slime_blobling':  'A tiny, squeaky, high-pitched blob creature with a bubbly, gurgling, excited little voice.',
 'slime_spitter':   'A wet, gurgling, raspy creature with a throaty, phlegmy, mid-pitched voice.',
 'slime_bulwark':   'A huge, slow ooze creature with an extremely deep, thick, gurgling, rumbling voice.',
 'slime_jelly':     'A crackling, electric, high-pitched female jelly creature with a fizzing, bubbly voice.',
 'slime_nucleusmind': 'An ancient, vast, deep and resonant slime intelligence with a slow, booming, gurgling voice.',
 'slime_colossus':  'A colossal ooze titan with an enormous, deep, roaring, gurgling bass voice.',
 'leader_slime':    'An ancient, vast slime mind speaking with a deep, resonant, booming, gurgling voice.',
 # Infernal Court -- deep growls (imps cackle)
 'demon_imp':       'A small, shrill, cackling male imp with a high, scratchy, mischievous voice.',
 'demon_succubus':  'A seductive, dangerous female demon with a low, smoky, sultry voice.',
 'demon_pyrefiend': 'A burning male demon with a deep, crackling, growling, gravelly voice.',
 'demon_brute':     'A massive, brutish male demon with an extremely deep, guttural, growling roar of a voice.',
 'demon_archfiend': 'A towering demon lord with a very deep, booming, growling, menacing bass voice.',
 'demon_behemoth':  'A gigantic furnace beast with an extremely deep, rumbling, roaring, monstrous voice.',
 'leader_demon':    'A cruel, regal demon queen with a low, sultry, velvety but menacing voice.',
 # Scaled Throne -- hissing reptiles
 'reptile_skink':   'A small, quick, aggressive male lizard-man with a high, sharp, hissing, raspy voice.',
 'reptile_scaleguard': 'A big male lizard-man warrior with a deep, harsh, hissing, rasping voice.',
 'reptile_raptor':  'A feral male raptor rider with a snarling, raspy, hissing, predatory voice.',
 'reptile_basilisk': 'A gruff male lizard-man artilleryman with a deep, hissing, gravelly voice.',
 'reptile_sunpriest': 'A fanatical old male lizard-man sun-priest with a resonant, deep, hissing, zealous voice.',
 'reptile_thunderhorn': 'A gigantic male reptilian beast-rider with an extremely deep, roaring, hissing voice.',
 'reptile_drake':   'A fierce male winged lizard-man with a sharp, raspy, hissing, aggressive voice.',
 'leader_reptile':  'A huge, ancient male lizard-king with a deep, commanding, hissing, imperious voice.',
 # Rustgut Scrap-Horde -- loud manic goblins
 'goblin_grot':     'A tiny, scrawny male goblin with a very high, screechy, nasal, cackling voice.',
 'goblin_boomstick': 'A rowdy male goblin with a raspy, high, nasal, cackling voice.',
 'goblin_rokkit':   'A crazed male goblin with a shrill, raspy, cackling voice.',
 'goblin_sneaky':   'A sly male goblin with a scratchy, high, sniggering, wheezy voice.',
 'goblin_boss':     'A big, brutish male goblin warboss with a loud, rough, gravelly, bellowing voice.',
 'goblin_stompa':   'A deranged male goblin pilot with a raspy, high, cackling, nasal voice.',
 'goblin_stikk':    'A hyperactive male goblin with a squeaky, screechy, giggling voice.',
 'goblin_kopta':    'A thrill-crazy male goblin pilot with a high, raspy, whooping voice.',
 'leader_goblin':   'A huge, brutish male goblin warboss with a loud, rough, gravelly, bellowing, cackling voice.',
 # Veiled Host -- ethereal spirits
 'spirit_wisp':     'A ghostly young female spirit with a soft, airy, ethereal but clear voice.',
 'spirit_revenant': 'A ghostly undead male knight with a deep, hollow, solemn voice.',
 'spirit_banshee':  'A shrieking female banshee with a high, piercing, wailing voice.',
 'spirit_lantern':  'A ghostly male lantern-bearer with a hollow, mournful, low voice.',
 'spirit_reaper':   'A grim reaper with a very deep, slow, cold, sepulchral voice.',
 'spirit_hollow':   'A mass of tormented souls with a deep, booming, resonant voice.',
 'leader_spirit':   'An ancient undead king with a deep, cold, hollow, regal voice.',
 # Zh'kari Collective -- cold aliens
 'alien_drone':     'A small robotic alien drone with a high, flat, chirpy, mechanical female voice.',
 'alien_infil':     'A cold, calculating female alien infiltrator with a smooth, quiet-toned but crisp, clinical voice.',
 'alien_adept':     'A psychic male alien with a calm, eerie, precise, resonant voice.',
 'alien_exo':       'A heavily armoured male alien trooper with a deep, flat, clipped, mechanical voice.',
 'alien_overseer':  'A detached, superior male alien scientist with a precise, cold, clinical voice.',
 'alien_saucer':    'A cold female alien pilot with a flat, precise, clinical voice.',
 'leader_alien':    'A cold, imperious female alien emissary with a smooth, precise, clinical voice.',
}

# ---- post FX per faction (ffmpeg -af). Applied after the TTS; loudnorm + trim are added by gen.py ----
# rubberband pitch with formant preservation where we only want a darker/brighter colour without chipmunking.
COMP = 'acompressor=threshold=0.08:ratio=4:attack=4:release=80:makeup=2'
FX = {
    'human':   'highpass=f=120,lowpass=f=7000,' + COMP + ',aecho=0.8:0.5:35:0.12',
    'elf':     'highpass=f=100,' + COMP + ',aecho=0.8:0.6:60|120:0.18|0.1',
    'slime':   'highpass=f=60,vibrato=f=7:d=0.15,' + COMP + ',aecho=0.7:0.5:25:0.25',
    'demon':   'rubberband=pitch=0.8:formant=preserved,highpass=f=50,asoftclip=type=tanh:threshold=0.6,' + COMP + ',aecho=0.8:0.6:45|90:0.25|0.12',
    # reptiles: lower and harsher, then boost the 4-8 kHz sibilance band so every "sss" hisses
    'reptile': 'rubberband=pitch=0.9:formant=preserved,highpass=f=70,equalizer=f=6000:t=q:w=1.2:g=6,equalizer=f=250:t=q:w=1:g=2,asoftclip=type=tanh:threshold=0.7,' + COMP + ',aecho=0.8:0.4:30:0.1',
    # goblins: brighter and grittier, mild distortion, punchy compression
    'goblin':  'highpass=f=150,equalizer=f=2500:t=q:w=1:g=4,acrusher=bits=12:mix=0.12:mode=log,asoftclip=type=tanh:threshold=0.6,' + COMP,
    'spirit':  'highpass=f=150,' + COMP + ',chorus=0.7:0.8:40|55:0.3|0.25:0.3|0.4:2|2.5,aecho=0.8:0.7:120|240:0.3|0.18',
    # aliens: half dry voice (keeps the intonation), half phase-vocoder robot + a short metallic comb
    'alien':   "highpass=f=120,asplit[d][r];[r]afftfilt=real='hypot(re,im)*cos(0.6*b)':imag='hypot(re,im)*sin(0.6*b)':win_size=256:overlap=0.75,aecho=0.6:0.5:7:0.5[rr];[d][rr]amix=inputs=2:weights=0.7 0.55:normalize=0," + COMP + ',aecho=0.6:0.5:18:0.25',
}
# extra per-speaker pitch (rubberband, formant-preserved unless noted) on top of the faction FX: giant monsters deeper
SPK_PITCH = {
    'demon_brute': 0.88, 'demon_archfiend': 0.88, 'demon_behemoth': 0.84, 'demon_pyrefiend': 0.9, 'slime_colossus': 0.84, 'slime_bulwark': 0.88,
    'slime_nucleusmind': 0.88, 'leader_slime': 0.88, 'reptile_thunderhorn': 0.86, 'reptile_scaleguard': 0.88, 'reptile_basilisk': 0.9,
    'reptile_sunpriest': 0.9, 'leader_reptile': 0.88, 'goblin_boss': 0.9, 'leader_goblin': 0.9, 'spirit_hollow': 0.82, 'spirit_reaper': 0.85,
    'spirit_revenant': 0.9, 'elf_sentinel': 0.88, 'alien_exo': 0.88, 'human_bastion': 0.93, 'human_pyre': 0.93, 'human_commissar': 0.95,
}


# voice register per speaker (from the game's v.pitch 0..2): pinned in the prompt so shouting stays in register
LOW = {'human_pyre', 'human_commissar', 'human_bastion', 'human_storm', 'demon_pyrefiend', 'demon_brute', 'demon_archfiend', 'demon_behemoth',
       'slime_bulwark', 'slime_nucleusmind', 'slime_colossus', 'leader_slime', 'reptile_scaleguard', 'reptile_basilisk', 'reptile_sunpriest',
       'reptile_thunderhorn', 'leader_reptile', 'goblin_boss', 'leader_goblin', 'spirit_revenant', 'spirit_lantern', 'spirit_reaper',
       'spirit_hollow', 'leader_spirit', 'elf_sentinel', 'alien_exo'}
HIGH = {'goblin_grot', 'goblin_stikk', 'goblin_rokkit', 'goblin_sneaky', 'goblin_kopta', 'demon_imp', 'slime_blobling', 'reptile_skink',
        'spirit_banshee', 'alien_drone', 'slime_jelly'}


def instruct(speaker, faction, cat):
    if speaker.startswith('leader_') and cat == 'losses':
        cat = 'losses_l'
    c = FAC_CAT.get(faction, {}).get(cat) or CAT.get(cat, CAT['deploy'])
    reg = ('Pitch: very low and deep, staying low even when shouting.' if speaker in LOW else
           'Pitch: high.' if speaker in HIGH else 'Pitch: natural, not shrill, even when shouting.')
    return f"{SPK[speaker]} {reg} {c} {FAC_STYLE[faction]}"


def tts_text(text):
    """What the TTS reads (the manifest key keeps the original text). Tames spelled-out hisses/growls."""
    import re
    t = text
    # hissed spellings are for the reader; the hiss itself comes from the reference voice + sibilance FX.
    # 'Ssstrike' -> 'Strike', 'usss' -> 'us' (words that are only a hiss, e.g. 'Ssss...', keep it)
    def fix(m):
        w = m.group(0)
        if re.fullmatch(r'[HhSsKkRrGg]+', w): return w            # pure hiss/growl words stay as written
        return re.sub(r'[Ss][sS]{2,}', lambda k: k.group(0)[0], w)   # runs of 3+ s -> one
    t = re.sub(r"[A-Za-z]+", fix, t)
    t = t.strip(' ,')
    if not any(c in t for c in '.!?'):
        t += '.'
    return t


# ---- Chatterbox emotion exaggeration per category (0.5 = neutral, >1 = shouted/intense) ----
EXAG = {'deploy': 0.8, 'attack': 1.2, 'losses': 1.05, 'kill': 1.05, 'death': 1.25,
        'start': 0.9, 'power': 1.0, 'objLost': 1.0, 'hqHit': 1.05, 'enemyHeavy': 1.0, 'winning': 0.95, 'victory': 1.05,
        'taunt': 0.9, 'losing': 0.9, 'defeat': 0.85, 'kills': 0.85, 'objTaken': 0.75, 'spawnHero': 0.9, 'losses_l': 1.0, 'brief': 0.65}
FAC_EXAG = {'alien': 0.6, 'spirit': 0.8, 'elf': 0.9, 'human': 1.0, 'demon': 1.0, 'slime': 1.0, 'reptile': 1.1, 'goblin': 1.15}


def exaggeration(speaker, faction, cat):
    if speaker.startswith('leader_') and cat == 'losses':
        cat = 'losses_l'
    return round(min(1.5, max(0.35, EXAG.get(cat, 0.8) * FAC_EXAG[faction])), 3)
