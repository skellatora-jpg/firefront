# Voice lines

All unit barks, leader lines and campaign briefings are pre-rendered offline (browser speech is only a fallback).
Pipeline (all models permissively licensed, all voices synthetic -- no real person's recording is used):

1. **Voice design** -- `refs.py`: [Qwen3-TTS-12Hz-1.7B-VoiceDesign](https://huggingface.co/Qwen/Qwen3-TTS-12Hz-1.7B-VoiceDesign)
   (Apache-2.0) invents one ~9 s reference voice per speaker from a text description in `voices.py`
   (`SPK`: "gruff hoarse sergeant", "screechy cackling goblin", "deep hissing lizard-man", ...), speaking that
   unit's own lines with an energetic delivery.
2. **Performance** -- `gen.py`: [Chatterbox](https://github.com/resemble-ai/chatterbox) (Resemble AI, MIT) clones the
   reference and renders every line with an emotion-exaggeration value per line category (`voices.EXAG`: attacks
   and deaths pushed hard, briefings calmer; aliens/spirits scaled down, goblins/reptiles up). Chatterbox embeds its
   imperceptible Perth watermark.
3. **Post** -- `post.py`: per-faction ffmpeg chain (`voices.FX`: rubberband pitch/formant, sibilance boost and soft
   clipping for reptiles, grit for goblins, growl for demons, chorus/echo for spirits, phase vocoder for aliens),
   silence trim, compression, `loudnorm` to -15 LUFS for every faction, limiter, mono 24 kHz 48 kbps mp3 in
   `assets/vo/<speaker>/<md5(speaker|text)[:10]>.mp3`.
4. `build_manifest.py man.json` -> `js/vo_manifest.js` (same key format as before; `js/voicelines.js` unchanged).
5. `eval.py` -- listening proxies: pyin pitch spread, LUFS, duration, faster-whisper transcript similarity.

Setup (CPU is fine; ~16 GB RAM for the 1.7B voice-design model, ~4 GB for Chatterbox; use fewer threads than
cores if anything else is running -- oversubscribed torch threads are ~5x slower):

    uv venv -p 3.12 qw && . qw/bin/activate && uv pip install qwen-tts soundfile        # stage 1
    uv venv -p 3.11 cb && . cb/bin/activate && uv pip install chatterbox-tts==0.1.7 "setuptools<70" \
        faster-whisper pyloudnorm                                                       # stages 2 + eval
    node extract.js                                  # -> lines.json (text, speaker, faction, category)
    python refs.py --threads 3                       # (qw)  -> _cache/refs/<speaker>.wav   (optional, see below)
    for i in 0 1; do python gen.py $i 2 --threads 2 & done; wait     # (cb)  -> _cache/raw/<speaker>/<hash>.wav
    python3 post.py                                  # -> assets/vo/*.mp3 + man.json
    python3 build_manifest.py man.json               # -> js/vo_manifest.js
    python eval.py ../../assets/vo new.jsonl && python eval.py --summary new.jsonl     # (cb)

Intermediate audio goes to `_cache/` (override with `VO_RAW` / `VO_REFS`); `gen.py` falls back to the shipped
references in `refs/*.mp3` when `_cache/refs` is empty, so re-rendering lines does not need the 1.7B model.
`gen.py`/`refs.py` skip outputs that exist (edited/new lines only render the difference). Retakes: `retake.py pick`
lists lines the ASR could not understand (screams/hisses excluded), `gen.py --keys list.txt --take 1` re-renders
them with another seed into a separate `VO_RAW`, `retake.py merge` keeps whichever take scores better. `gen_qwen_lines.py` renders lines directly with VoiceDesign (best acting, but ~4x
slower on CPU) -- an alternative to stage 2 on a GPU box. The designed references used for the shipped lines are
kept in `refs/` (mp3).
