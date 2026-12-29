// Draws every icon file from tools/icon.html. Run: node tools/shot.mjs "tools/icon.html?quiet" --script=tools/make-icons.mjs
import fs from 'node:fs'; import path from 'node:path'; import zlib from 'node:zlib';
// A PNG without a transparency channel, which is what the App Store asks for.
const solid = (rgba, size) => {
  const rows = Buffer.alloc(size * (size * 3 + 1)), chunk = (name, d) => { const b = Buffer.alloc(d.length + 12); b.writeUInt32BE(d.length); b.write(name, 4); d.copy(b, 8); b.writeUInt32BE(zlib.crc32(b.subarray(4, d.length + 8)), d.length + 8); return b; };
  for (let y = 0, o = 0; y < size; y++) { rows[o++] = y ? 2 : 0; for (let x = 0; x < size; x++) for (let k = 0; k < 3; k++) { const i = (y * size + x) * 4 + k; rows[o++] = rgba[i] - (y ? rgba[i - size * 4] : 0); } } // each row as the difference to the one above
  const head = Buffer.alloc(13); head.writeUInt32BE(size, 0); head.writeUInt32BE(size, 4); head[8] = 8; head[9] = 2;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', zlib.deflateSync(rows, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
};
export default async ({ evaluate, wait, log }) => {
  await wait(300); const put = (file, b) => { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, b); log(file, Math.round(b.length / 1024) + ' KB'); };
  const make = async (file, size, layers = 'all', o = {}) => put(file, Buffer.from((await evaluate(`icon(${size}, '${layers}', ${JSON.stringify(o)}).toDataURL('image/png')`)).split(',')[1], 'base64'));
  const flat = async size => solid(Buffer.from(await evaluate(`(() => { const d = icon(${size}).getContext('2d').getImageData(0, 0, ${size}, ${size}).data; let s = ''; for (let i = 0; i < d.length; i += 32768) s += String.fromCharCode(...d.subarray(i, i + 32768)); return btoa(s); })()`), 'base64'), size);
  const appIcon = await flat(1024);
  put('store/app-store/icon-1024.png', appIcon); put('ios/SaltAndSolder/Assets.xcassets/AppIcon.appiconset/icon.png', appIcon);
  await make('store/google-play/icon-512.png', 512);
  const res = 'android/app/src/main/res', fit = { fit: 2 / 3 }; await make(`${res}/drawable-xxxhdpi/icon_back.png`, 432, 'back', fit); await make(`${res}/drawable-xxxhdpi/icon_front.png`, 432, 'front', fit); await make(`${res}/mipmap-xxxhdpi/ic_launcher.png`, 192, 'all', { round: .2 });
  await make('web/icons/icon-512.png', 512); await make('web/icons/icon-192.png', 192); await make('web/icons/apple-touch-icon.png', 180); put('web/icons/favicon.svg', Buffer.from(await evaluate(`SS.icons.svg('pim')`)));
};
