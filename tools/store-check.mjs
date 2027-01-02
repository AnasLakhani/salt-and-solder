// Checks the store listing against each store's limits: text lengths, picture sizes, transparency. node tools/store-check.mjs
import fs from 'node:fs'; import path from 'node:path';
let bad = 0; const say = (ok, what) => { if (!ok) bad++; console.log((ok ? 'ok   ' : 'FAIL ') + what); };
const text = (f, max, extra) => { const t = fs.readFileSync(f, 'utf8').trim(), n = [...t].length; say(n > 0 && n <= max && (!extra || extra(t)), `${f}: ${n} of ${max} characters`); };
const size = f => { const b = fs.readFileSync(f); if (b[0] === 0x89) return { type: 'png', w: b.readUInt32BE(16), h: b.readUInt32BE(20), alpha: b[25] === 6 || b[25] === 4, kb: b.length / 1024 }; for (let i = 2; i < b.length;) { const m = b[i + 1], l = b.readUInt16BE(i + 2); if (m >= 0xc0 && m <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(m)) return { type: 'jpg', h: b.readUInt16BE(i + 5), w: b.readUInt16BE(i + 7), alpha: false, kb: b.length / 1024 }; i += 2 + l; } };
const pic = (f, w, h, maxKb, noAlpha) => { const s = size(f); say(s && s.w === w && s.h === h && s.kb <= maxKb && !(noAlpha && s.alpha), `${f}: ${s.w}×${s.h} ${s.type}, ${Math.round(s.kb)} KB${s.alpha ? ', with transparency channel' : ''}`); };
const G = 'store/google-play', A = 'store/app-store', shots = (d, w, h, lo, hi) => { const l = fs.existsSync(d) ? fs.readdirSync(d).filter(f => /\.(jpg|png)$/.test(f)) : []; say(l.length >= lo && l.length <= hi, `${d}: ${l.length} pictures`); for (const f of l) pic(path.join(d, f), w, h, 8192, true); };
text(`${G}/title.txt`, 30); text(`${G}/short-description.txt`, 80); text(`${G}/full-description.txt`, 4000); text(`${G}/release-notes.txt`, 500);
text(`${A}/name.txt`, 30); text(`${A}/subtitle.txt`, 30); text(`${A}/promotional-text.txt`, 170); text(`${A}/description.txt`, 4000); text(`${A}/keywords.txt`, 100, t => !/, /.test(t)); text(`${A}/whats-new.txt`, 4000); text(`${A}/review-notes.txt`, 4000);
pic(`${G}/icon-512.png`, 512, 512, 1024); pic(`${G}/feature-graphic.jpg`, 1024, 500, 15360, true); shots(`${G}/phone`, 1080, 1920, 2, 8); shots(`${G}/tablet`, 2560, 1440, 4, 8);
pic(`${A}/icon-1024.png`, 1024, 1024, 8192, true);
say(fs.readFileSync(`${A}/icon-1024.png`).equals(fs.readFileSync('ios/SaltAndSolder/Assets.xcassets/AppIcon.appiconset/icon.png')), 'App Store icon matches the iOS app icon');
shots(`${A}/iphone-6.9`, 1320, 2868, 1, 10); shots(`${A}/iphone-medium`, 1206, 2622, 1, 10); shots(`${A}/ipad-13`, 2064, 2752, 1, 10);
console.log(bad ? `${bad} problems` : 'the listing fits both stores'); process.exit(bad ? 1 : 0);
