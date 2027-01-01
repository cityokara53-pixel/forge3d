#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
for f in lights.dat lights.dat.json bake.dat Harun.glb; do
  if [[ -e "$f" ]]; then echo "Move existing $f aside before rebuilding." >&2; exit 1; fi
done
node make.mjs
node ../bench/frames.cjs Evening.rlx lights.dat film 24
python3 extend.py
