// Writes every spoken line to a WAV file and, when whisper-cli and a model are around, prints what a speech recogniser makes of it.
//   node tools/voice-check.mjs [outDir] [--model=path/to/ggml-*.bin] [--pitch=1,.85,1.2]
import fs from 'node:fs'; import path from 'node:path'; import { spawnSync } from 'node:child_process';
import '../web/js/voice.js';
const args = process.argv.slice(2), dir = args.find(a => !a.startsWith('--')) || 'dev/voice', opt = k => (args.find(a => a.startsWith('--' + k + '=')) || '').slice(k.length + 3); fs.mkdirSync(dir, { recursive: true });
const wav = (d, rate) => { const b = Buffer.alloc(44 + d.length * 2); b.write('RIFF', 0); b.writeUInt32LE(36 + d.length * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(rate, 24); b.writeUInt32LE(rate * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(d.length * 2, 40); d.forEach((x, i) => b.writeInt16LE(Math.round(Math.max(-1, Math.min(1, x)) * 32000), 44 + i * 2)); return b; };
const files = [], t0 = performance.now(); let secs = 0;
for (const p of (opt('pitch') || '1').split(',').map(Number)) for (const name in SS.voice.LINES) {
  const { rate, data } = SS.voice.say(name, 32000), quiet = Math.round(rate * .5), n = Math.floor(data.length / p), d = new Float32Array(n + quiet * 2); // the game changes the pitch by playing faster or slower
  for (let i = 0; i < n; i++) { const x = i * p, k = x | 0; d[quiet + i] = data[k] + ((data[k + 1] || 0) - data[k]) * (x - k); } secs += data.length / rate;
  const f = path.join(dir, `${name}-${p}.wav`); fs.writeFileSync(f, wav(d, rate)); files.push([name, p, f]);
}
console.log(`${files.length} lines, ${secs.toFixed(1)} s of speech, made in ${(performance.now() - t0).toFixed(0)} ms with the files`);
if (opt('model')) for (const [name, p, f] of files) {
  const w = f.replace('.wav', '-16k.wav'); spawnSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', f, '-ar', '16000', '-ac', '1', w]);
  const r = spawnSync('whisper-cli', ['-m', opt('model'), '-l', 'en', '-nt', '-np', '-t', '4', '-f', w], { encoding: 'utf8' }); console.log(name.padEnd(8), String(p).padEnd(5), JSON.stringify(SS.voice.LINES[name].text).padEnd(20), 'heard as', JSON.stringify((r.stdout || '').trim() || (r.stderr || '').slice(-160)));
}
