// Headless test driver. Launches its own Chrome with a throwaway profile; safe to run many at once.
//   node tools/shot.mjs <page.html|url> <out.png> [--w=1280 --h=800 --dpr=1 --wait=2500 --mobile --throttle=4 --eval="js" --script=flow.mjs]
// --eval runs after --wait and prints its (awaited) JSON result; the screenshot is taken afterwards.
// A local page is served over http from the folder you run this in, the way a website serves it. Any request to another host is listed as OUTSIDE.
// --script: a module whose default export is async ({evaluate, until, reload, shot, wait, key, mouse, touch, log}) => {}
// --nodraw: everything runs as usual, only nothing is painted. For computers without a graphics card, which manage one or two pictures a second.
import { spawn } from 'node:child_process';
import fs from 'node:fs'; import http from 'node:http'; import os from 'node:os'; import path from 'node:path'; import { pathToFileURL } from 'node:url';
const args = process.argv.slice(2), pos = args.filter(a => !a.startsWith('--'));
const opt = Object.fromEntries(args.filter(a => a.startsWith('--')).map(a => { const i = a.indexOf('='); return i < 0 ? [a.slice(2), true] : [a.slice(2, i), a.slice(i + 1)]; }));
const [target, out = 'shot.png'] = pos;
const root = process.cwd(), kinds = { html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', mjs: 'text/javascript; charset=utf-8', css: 'text/css; charset=utf-8', svg: 'image/svg+xml', png: 'image/png', jpg: 'image/jpeg', woff2: 'font/woff2', webmanifest: 'application/manifest+json', txt: 'text/plain; charset=utf-8' };
const server = http.createServer((q, r) => { const f = path.join(root, decodeURIComponent(q.url.split('?')[0])); fs.readFile(f.startsWith(root + path.sep) ? f : '', (e, b) => { r.writeHead(e ? 404 : 200, { 'Content-Type': kinds[f.split('.').pop()] || 'application/octet-stream', 'Cache-Control': 'no-store' }); r.end(e ? '' : b); }); });
await new Promise(r => server.listen(0, '127.0.0.1', r)); const home = `http://127.0.0.1:${server.address().port}/`;
const url = /^(https?|file|data):/.test(target) ? target : home + path.relative(root, path.resolve(target.split('?')[0])).split(path.sep).join('/') + (target.includes('?') ? '?' + target.split('?')[1] : '');
const W = +(opt.w || (opt.mobile ? 390 : 1280)), H = +(opt.h || (opt.mobile ? 844 : 800)), DPR = +(opt.dpr || (opt.mobile ? 2 : 1));
const prof = fs.mkdtempSync(path.join(os.tmpdir(), 'sns-chrome-'));
const chrome = spawn(process.env.CHROME || { darwin: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', win32: 'C:/Program Files/Google/Chrome/Application/chrome.exe' }[process.platform] || 'google-chrome', ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${prof}`, ...(process.platform === 'darwin' ? ['--use-angle=metal'] : ['--enable-unsafe-swiftshader' /* draw without a graphics card if there is none */]), '--ignore-gpu-blocklist', '--hide-scrollbars', '--mute-audio', '--autoplay-policy=no-user-gesture-required', '--allow-file-access-from-files', '--no-first-run', '--no-default-browser-check', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', `--window-size=${W},${H}`, 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
const done = code => { try { chrome.kill('SIGKILL'); } catch {} setTimeout(() => { try { fs.rmSync(prof, { recursive: true, force: true }); } catch {} process.exit(code); }, 250); };
const guard = setTimeout(() => { console.log('TIMEOUT'); done(2); }, +(opt.timeout || 110000));
const ws = await new Promise((res, rej) => { let b = ''; chrome.stderr.on('data', d => { b += d; const m = b.match(/ws:\/\/\S+/); if (m) res(m[0]); }); chrome.on('exit', () => rej(new Error('chrome exited: ' + b))); });
const sock = new WebSocket(ws); await new Promise(r => sock.onopen = r);
let id = 0; const wait4 = new Map(), subs = [];
sock.onmessage = e => { const m = JSON.parse(e.data); if (m.id && wait4.has(m.id)) { const [a, b] = wait4.get(m.id); wait4.delete(m.id); m.error ? b(new Error(JSON.stringify(m.error))) : a(m.result); } else subs.forEach(f => f(m)); };
let sessionId; const send = (method, params = {}) => new Promise((a, b) => { const i = ++id; wait4.set(i, [a, b]); sock.send(JSON.stringify({ id: i, method, params, sessionId })); });
const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
sessionId = (await send('Target.attachToTarget', { targetId, flatten: true })).sessionId;
const outside = new Set(); subs.push(m => { if (m.method === 'Network.requestWillBeSent' && /^(https?|wss?):/.test(m.params.request.url) && !m.params.request.url.startsWith(home)) outside.add(new URL(m.params.request.url).host); });
const logs = []; subs.push(m => {
  if (m.method === 'Runtime.consoleAPICalled') logs.push(`[${m.params.type}] ` + m.params.args.map(a => a.value ?? a.description ?? a.type).join(' '));
  if (m.method === 'Runtime.exceptionThrown') { const d = m.params.exceptionDetails; logs.push(`[EXCEPTION] ${d.exception?.description || d.text} @${d.url}:${d.lineNumber + 1}`); }
  if (m.method === 'Log.entryAdded' && !/GL Driver Message \(OpenGL, Performance/.test(m.params.entry.text) /* the graphics driver's own speed notes, seen without a graphics card */) logs.push(`[${m.params.entry.level}] ${m.params.entry.text} ${m.params.entry.url || ''}`);
});
await send('Page.enable'); await send('Runtime.enable'); await send('Log.enable'); await send('Network.enable');
await send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: DPR, mobile: !!opt.mobile });
if (opt.throttle) await send('Emulation.setCPUThrottlingRate', { rate: +opt.throttle });
if (opt.mobile) await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
const wait = ms => new Promise(r => setTimeout(r, ms));
if (opt.seed) await send('Page.addScriptToEvaluateOnNewDocument', { source: `try { localStorage.setItem('salt-and-solder.save', ${JSON.stringify(JSON.stringify({ ...JSON.parse(fs.readFileSync(opt.seed, 'utf8')), at: Date.now() - 1000 * (opt.away || 0) }))}) } catch {}` }); // start from a saved game, left --away seconds ago
if (opt.rafdelay) await send('Page.addScriptToEvaluateOnNewDocument', { source: `(() => { const raf = window.requestAnimationFrame.bind(window), t0 = performance.now(), d = ${+opt.rafdelay}; window.requestAnimationFrame = f => { const w = d - (performance.now() - t0); return w > 0 ? setTimeout(() => raf(f), w) : raf(f); }; })()` }); // a page opened in the background draws nothing at first
if (opt.nodraw) await send('Page.addScriptToEvaluateOnNewDocument', { source: `for (const k of ['drawArrays', 'drawElements', 'drawRangeElements', 'drawArraysInstanced', 'drawElementsInstanced']) for (const c of ['WebGLRenderingContext', 'WebGL2RenderingContext']) if (globalThis[c]?.prototype[k]) globalThis[c].prototype[k] = () => {};` });
const evaluate = async js => { const r = await send('Runtime.evaluate', { expression: js, awaitPromise: true, returnByValue: true, userGesture: true, replMode: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text); return r.result.value; };
const until = async (js, ms = 30000) => { for (const t0 = Date.now(); Date.now() - t0 < ms; await wait(80)) { try { const v = await evaluate(js); if (v) return v; } catch { /* the page is changing */ } } throw new Error(`waited ${ms / 1000} s for ${js}`); };
const ready = `!window.oldPage && document.readyState === 'complete' && !/Loading/.test(document.querySelector('#play')?.textContent)`, reload = async (first = '') => { await evaluate(`window.oldPage = 1; ${first}; location.reload()`); await until(ready); }; // Play says Loading until the harbour is up
const shot = async f => { const { data } = await send('Page.captureScreenshot', /\.jpe?g$/.test(f) ? { format: 'jpeg', quality: 91 } : { format: 'png' }); fs.mkdirSync(path.dirname(path.resolve(f)), { recursive: true }); fs.writeFileSync(f, Buffer.from(data, 'base64')); return f; };
const key = async (k, ms = 60) => { const map = { ArrowUp: 38, ArrowDown: 40, ArrowLeft: 37, ArrowRight: 39, Escape: 27, Enter: 13, ' ': 32 }; const p = { key: k, code: k.length === 1 && /[a-z]/i.test(k) ? 'Key' + k.toUpperCase() : k === ' ' ? 'Space' : k, windowsVirtualKeyCode: map[k] || k.toUpperCase().charCodeAt(0) }; await send('Input.dispatchKeyEvent', { type: 'keyDown', ...p }); await wait(ms); await send('Input.dispatchKeyEvent', { type: 'keyUp', ...p }); };
const mouse = (type, x, y) => send('Input.dispatchMouseEvent', { type: { down: 'mousePressed', up: 'mouseReleased', move: 'mouseMoved' }[type], x, y, button: type === 'move' ? 'none' : 'left', buttons: type === 'up' ? 0 : 1, clickCount: type === 'move' ? 0 : 1 });
const touch = (type, pts = []) => send('Input.dispatchTouchEvent', { type: { start: 'touchStart', move: 'touchMove', end: 'touchEnd' }[type], touchPoints: pts.map(([x, y]) => ({ x, y })) });
const size = (w, h) => send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: DPR, mobile: !!opt.mobile });
let code = 0;
try {
  const loaded = new Promise(r => subs.push(m => m.method === 'Page.loadEventFired' && r()));
  await send('Page.navigate', { url }); await Promise.race([loaded, wait(20000)]); await wait(+(opt.wait || 2500)); if (opt.script) await until(ready);
  if (opt.script) await (await import(pathToFileURL(path.resolve(opt.script)).href)).default({ size, evaluate, until, reload, shot, wait, key, mouse, touch, log: (...a) => console.log(...a) });
  if (opt.eval) console.log('EVAL', JSON.stringify(await evaluate(opt.eval), null, 1));
  if (!opt.script || pos[1]) console.log('SHOT', await shot(out));
} catch (e) { console.log('FAILED', e.message); code = 1; }
console.log(logs.length ? 'CONSOLE\n' + [...new Set(logs)].slice(0, 40).join('\n') : 'CONSOLE clean');
if (outside.size) console.log('OUTSIDE ' + [...outside].join(' ')); clearTimeout(guard); done(code);
