# Voice lines

All unit barks, leader lines and campaign briefings are pre-rendered with
[Kokoro-82M](https://huggingface.co/hexgrad/Kokoro-82M) (Apache-2.0) via `kokoro-onnx`,
then run through a per-faction ffmpeg effect chain (radio for the Dominion, echo for spirits,
pitch-down + grit for demons, vocoder for aliens, ...). Browser speech is only a fallback.

    python3 -m venv venv && . venv/bin/activate && pip install kokoro-onnx soundfile
    # model files: kokoro-v1.0.onnx + voices-v1.0.bin from github.com/thewh1teagle/kokoro-onnx releases, into ./m/
    node extract.js                 # -> lines.json (writes next to the scratch copy; edit paths as needed)
    for i in 0 1 2; do python gen.py $i 3 & done; wait
    python3 build_manifest.py man.json   # -> js/vo_manifest.js

`gen.py` skips files that already exist, so edited/new lines only render the difference.
