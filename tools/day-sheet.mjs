// Tiles the hours and prints how bright and how colourful the middle of each picture is. node tools/day-sheet.mjs dir [cols]
import { execFileSync } from 'node:child_process'; import fs from 'node:fs';
const d = process.argv[2] || 'dev/day', cols = +(process.argv[3] || 4), files = fs.readdirSync(d).filter(f => /^t\d+\.png$/.test(f)).sort(), rows = [];
for (const f of files) { const b = execFileSync('ffmpeg', ['-nostdin', '-loglevel', 'error', '-i', `${d}/${f}`, '-vf', 'crop=iw*0.7:ih*0.5:iw*0.15:ih*0.35,scale=1:1:flags=area', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-']); const [r, g, bl] = b; rows.push(`${f.slice(1, 4)}: light ${Math.round(.2126 * r + .7152 * g + .0722 * bl)} rgb ${r},${g},${bl}`); }
console.log(rows.join('\n')); const n = files.length, W = 480, H = 300;
execFileSync('ffmpeg', ['-nostdin', '-loglevel', 'error', '-y', ...files.flatMap(f => ['-i', `${d}/${f}`]), '-filter_complex', files.map((_, i) => `[${i}]scale=${W}:${H}[v${i}]`).join(';') + ';' + files.map((_, i) => `[v${i}]`).join('') + `xstack=inputs=${n}:layout=${files.map((_, i) => (i % cols) * W + '_' + Math.floor(i / cols) * H).join('|')}`, `${d}/sheet.png`]);
