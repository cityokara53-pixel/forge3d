#!/usr/bin/env bash
set -eo pipefail
OMP_NUM_THREADS=4 ./portrait 5120 95 95 | ffmpeg -v error -f rawvideo -pixel_format rgb24 -video_size 5120x2880 -i pipe:0 -vf 'scale=3840:2160:flags=lanczos' -frames:v 1 -y Last-Light-4K.png
