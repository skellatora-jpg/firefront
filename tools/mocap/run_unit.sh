#!/bin/bash
# run_unit.sh key [sheet]  : build rig, retarget clips, optional contact sheet (needs gen_units.py configs and REGEN scratch dir)
K=$1; M=$(dirname $(readlink -f $0)); R=${REGEN:-/tmp/claude-0/s/570087963266/scratchpad/regen}
L=$R/b/log_$K.txt
blender -b --python $M/build_meshy.py -- $M/units/$K.json > $L 2>&1
grep -q "Error\|Traceback" $L && { echo "$K BUILD FAIL"; grep -A3 Traceback $L | head; exit 1; }
blender -b --python $M/retarget.py -- $M/units/${K}_rt.json >> $L 2>&1
grep -q "Traceback" $L && { echo "$K RT FAIL"; grep -A6 Traceback $L | tail -6; exit 1; }
grep -E "^tris|tail verts|wing|lefthand" $L | cut -c1-120 | sed "s/^/$K: /"
if [ -n "$2" ]; then $R/sh.sh $R/b/out/$K.blend $R/b/sh_$K.png "idle:1:front,idle:1:side,walk:8:three,walk:20:side,aim:4:three,attack:${3:-14}:three,attack:${4:-24}:side,run:5:side" 8; fi
echo "$K OK"
