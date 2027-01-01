#!/usr/bin/env bash
set -eo pipefail
export OMP_NUM_THREADS=4
./portrait 5120 0 143 2> frames.log | ffmpeg -nostdin -v error -f rawvideo -pixel_format rgb24 -video_size 5120x2880 -framerate 24 -i pipe:0 -vf "scale=3840:2160:out_color_matrix=bt709:out_range=tv:flags=lanczos,format=yuv420p" -c:v libx264 -threads 4 -preset veryfast -crf 14 -pix_fmt yuv420p -colorspace bt709 -color_primaries bt709 -color_trc bt709 -movflags +faststart -an -metadata title='Last Light | Forge3D V3 and Realix' -y Last-Light-4K.mp4
