#!/usr/bin/env bash
# Видеоряд из реальных кадров CDP и их интервалов. Не добавляет слайды,
# постановочные экраны, озвучку или переходы. Нужны локальные FFmpeg и ffprobe.
set -euo pipefail
dir=$1
test -s "$dir/frames/timeline.txt"
duration=$(node -e 'const r=JSON.parse(require("node:fs").readFileSync(process.argv[1])); if(r.errors.length||!r.video?.frames||r.video.timestampFallbacks||!r.artifacts?.backup)process.exit(1);const t=r.video.elapsedMs/1000;if(!(t>0&&Number.isFinite(t)))process.exit(1);console.log(t.toFixed(6));' -- "$dir/stability-f-route.json")
# concat повторяет последнюю фотографию-маркер. Некоторые версии ffmpeg
# экстраполируют ещё один интервал. Длительность берём из реальной записи.

out=$dir/RUSOCENKA-STABILITY-TOUR.mp4
ffmpeg -nostdin -v error -f concat -safe 1 -i "$dir/frames/timeline.txt" -an -vf fps=12 -t "$duration" -c:v libx264 -pix_fmt yuv420p -crf 20 -threads 2 -movflags +faststart -n "$out"
ffmpeg -nostdin -v error -xerror -threads 2 -i "$out" -f null -
ffprobe -v error -show_entries stream=codec_name,width,height,avg_frame_rate,nb_frames,duration -of json "$out" > "$dir/video.json"
node --input-type=module - "$dir" "$out" <<'JS'
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const [dir,file]=process.argv.slice(2);
const {video}=JSON.parse(readFileSync(dir+'/stability-f-route.json'));
const [stream]=JSON.parse(readFileSync(dir+'/video.json')).streams;
assert.equal(stream.width,1440);assert.equal(stream.height,900);assert.equal(stream.codec_name,'h264');
assert.ok(Math.abs(Number(stream.duration)-video.elapsedMs/1000)<0.45);
const sha=createHash('sha256').update(readFileSync(file)).digest('hex');
writeFileSync(dir+'/video.sha256',sha+'  RUSOCENKA-STABILITY-TOUR.mp4\n');
console.log(stream,sha);
JS
