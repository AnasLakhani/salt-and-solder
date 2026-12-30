// Makes every store screenshot, Google's banner and the picture that links to the site show. node tools/make-store.mjs [phone|iphone|iphone-medium|ipad|tablet|banner ...] [--jobs=5] [--frames] [--only=shop,crew]
// Photograph the game (tools/store-shots.mjs), then add captions (tools/store-frame.html). --frames only rebuilds captions.
// Google Play wants tablet shots to fill the screen with no extra text. Capture these directly as JPEGs.
import { spawn } from 'node:child_process'; import fs from 'node:fs'; import path from 'node:path';
const args = process.argv.slice(2), flag = k => args.find(a => a.startsWith('--' + k))?.split('=')[1] ?? args.includes('--' + k), jobs = +(flag('jobs') || 5), raw = 'dev/store/raw';
// w, h are the finished dimensions. Framed shots use iw, ih for the game inside the picture.
const sizes = {
  phone: { dir: 'store/google-play/phone', w: 1080, h: 1920, iw: 960, ih: 1548, dpr: 2.4, mobile: true, u: 1, size: 80 },
  tablet: { dir: 'store/google-play/tablet', w: 2560, h: 1440, dpr: 2, mobile: true, unframed: true },
  iphone: { dir: 'store/app-store/iphone-6.9', w: 1320, h: 2868, iw: 1176, ih: 2364, dpr: 3, mobile: true, u: 1.24, size: 88 },
  'iphone-medium': { dir: 'store/app-store/iphone-medium', w: 1206, h: 2622, iw: 1074, ih: 2160, dpr: 3, mobile: true, u: 1.13, size: 88 },
  ipad: { dir: 'store/app-store/ipad-13', w: 2064, h: 2752, iw: 1864, ih: 2312, dpr: 2, mobile: true, u: 1.6, size: 67 },
};
const captions = [
  ['shop', 'sea', 'Mend what the tide brings in', 'Run a little repair shop on the pier'],
  ['joy', 'red', 'Keep them smiling', 'Glad customers tip, cross ones go home'],
  ['outfits', 'sun', 'Dress up for the job', 'Nine outfits, and each new one helps'],
  ['shelves', 'mint', 'Keep the shelves full', 'Some want one, some want three'],
  ['ferry', 'navy', 'Meet the ferry', 'When it docks, everybody shops'],
  ['crew', 'sun', 'Hire a crew', 'They work in shifts, so call them back'],
  ['decks', 'sea', 'Open three decks', 'From radios and lamps to robots'],
  ['light', 'dusk', 'Relight the lighthouse', 'The last big job on the pier'],
];
const only = flag('only') ? flag('only').split(',') : null, named = args.some(a => sizes[a] || a === 'banner'), want = Object.entries(sizes).filter(([k]) => !named || args.includes(k)), run = (cmd, env) => new Promise(done => { const p = spawn(process.execPath, cmd, { env: { ...process.env, ...env } }); let s = ''; for (const k of ['stdout', 'stderr']) p[k].on('data', d => { s += d; }); p.on('close', c => done({ ok: !c && /CONSOLE clean/.test(s), s })); });
const all = async (list, f) => { const q = [...list]; await Promise.all(Array.from({ length: jobs }, async () => { for (let t; (t = q.shift());) await f(t); })); };
const list = want.flatMap(([k, z]) => captions.map((c, i) => ({ k, z, i, c }))).filter(t => (!only || only.includes(t.c[0])) && !(args.includes('--frames') && t.z.unframed)); let bad = 0; const t0 = Date.now();
if (!args.includes('--frames')) await all(list, async t => {
  const { k, z, c, i } = t, dpr = z.dpr, ext = z.unframed ? 'jpg' : 'png';
  const r = await run(['tools/shot.mjs', 'web/index.html', '--script=tools/store-shots.mjs', `--w=${Math.round((z.iw ?? z.w) / dpr)}`, `--h=${Math.round((z.ih ?? z.h) / dpr)}`, `--dpr=${dpr}`, '--timeout=80000', ...(z.mobile ? ['--mobile'] : [])], { SCENE: c[0], TAG: k + '-', OUT: raw, EXT: ext });
  if (!r.ok || /"said":0/.test(r.s)) { t.failed = true; bad++; console.log('FAIL', k, c[0], r.s.trim().slice(0, 300)); return; }
  if (z.unframed) {
    fs.mkdirSync(z.dir, { recursive: true });
    fs.copyFileSync(`${raw}/${k}-${c[0]}.jpg`, `${z.dir}/${i + 1}-${c[0]}.jpg`);
  }
});
console.log(`photographed in ${((Date.now() - t0) / 1000).toFixed(0)} s`);
await all(list.filter(t => !t.z.unframed && !t.failed), async ({ k, z, i, c }) => { const o = { u: z.u, top: z.h - z.ih, x: (z.w - z.iw) / 2, iw: z.iw, ih: z.ih, gap: z.w * .13, size: z.size, tone: c[1], title: c[2], sub: c[3], pattern: true, img: `../${raw}/${k}-${c[0]}.png` }, out = `${z.dir}/${i + 1}-${c[0]}.jpg`; fs.mkdirSync(path.dirname(out), { recursive: true });
  const r = await run(['tools/shot.mjs', 'tools/store-frame.html?' + encodeURIComponent(JSON.stringify(o)), out, `--w=${z.w}`, `--h=${z.h}`, '--dpr=1', '--wait=900', '--eval=await document.fonts.ready; [document.querySelector("h1").getBoundingClientRect().height / parseFloat(getComputedStyle(document.querySelector("h1")).lineHeight), document.querySelector("img").naturalWidth, document.fonts.check("20px \'Alfa Slab One\'")]']); const e = r.s.match(/EVAL \[\s*([\d.]+),\s*(\d+),\s*(\w+)/); if (!r.ok || !e || +e[2] !== z.iw || e[1] > 2.1 || e[3] !== 'true') { bad++; console.log('FAIL', out, r.s.trim().slice(0, 300)); } });
const banners = !only && !args.includes('--frames') && (!named || args.includes('banner')) ? [[1024, 500, 'store/google-play/feature-graphic.jpg'], [1200, 630, 'web/thumb.jpg']] : [];
await all(banners, async ([w, h, to]) => { const r = await run(['tools/shot.mjs', 'web/index.html', '--script=tools/store-shots.mjs', `--w=${w}`, `--h=${h}`, '--dpr=1', '--timeout=80000'], { SCENE: 'banner', TAG: w + '-', EXT: 'jpg', OUT: raw }); if (r.ok) fs.copyFileSync(`${raw}/${w}-banner.jpg`, to); else { bad++; console.log('FAIL', to, r.s.trim().slice(0, 300)); } });
console.log(`${list.length + banners.length - bad} of ${list.length + banners.length} pictures done in ${((Date.now() - t0) / 1000).toFixed(0)} s`); process.exit(bad ? 1 : 0);
