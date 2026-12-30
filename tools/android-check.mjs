// Plays the finished Android app on a simulated phone of its own, and throws the phone away afterwards. node tools/android-check.mjs [--android=36]
// It needs JDK 17 and the Android SDK, and a phone from there to play on: sdkmanager emulator "system-images;android-36;google_apis;x86_64" (arm64-v8a on an Apple Silicon Mac).
// The web tests already play the whole game. This looks at what only the app does: hand the page its files, fill the screen, keep the shop safe outside the page, answer the back button and send links to the browser.
import { execFile, execFileSync, spawn } from 'node:child_process'; import fs from 'node:fs'; import net from 'node:net'; import os from 'node:os'; import path from 'node:path';

process.chdir(path.join(import.meta.dirname, '..')); // always this project's own folders, wherever the command is typed
const APP = 'io.github.anaslakhani.saltandsolder', arg = (k, d) => process.argv.find(a => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d, stop = why => { console.log(why); process.exit(1); };
const level = arg('android', '36'), abi = process.arch === 'arm64' ? 'arm64-v8a' : 'x86_64', out = 'dev/android'; fs.rmSync(out, { recursive: true, force: true }); fs.mkdirSync(out, { recursive: true });
const sdk = [process.env.ANDROID_HOME, process.env.ANDROID_SDK_ROOT, `${os.homedir()}/Library/Android/sdk`, `${os.homedir()}/Android/Sdk`].find(p => p && fs.existsSync(p)) || stop('The Android SDK is missing. Set ANDROID_HOME.');
const image = `system-images/android-${level}/google_apis/${abi}/`; if (!fs.existsSync(`${sdk}/${image}`) || !fs.existsSync(`${sdk}/emulator`)) stop(`There is no phone to play on. Get one with: sdkmanager emulator "system-images;android-${level};google_apis;${abi}"`);
// Build first, so that it never plays yesterday's app. When nothing has changed, this takes seconds.
const win = process.platform === 'win32'; try { execFileSync(win ? 'gradlew.bat' : './gradlew', ['assembleRelease', '-q'], { cwd: 'android', stdio: 'inherit', shell: win, env: { ...process.env, ANDROID_HOME: sdk } }); } catch { stop('The app does not build, so there is nothing to play.'); }
const apks = 'android/app/build/outputs/apk/release', built = `${apks}/${JSON.parse(fs.readFileSync(`${apks}/output-metadata.json`, 'utf8')).elements[0].outputFile}`;

const wait = ms => new Promise(r => setTimeout(r, ms)), home = fs.mkdtempSync(path.join(os.tmpdir(), 'salt-and-solder-')), t0 = Date.now(), at = () => `${((Date.now() - t0) / 1000).toFixed(0).padStart(4)} s`;
const run = (cmd, args, opt = {}) => new Promise((yes, no) => execFile(cmd, args, { maxBuffer: 1 << 28, timeout: 120000, ...opt }, (e, so, se) => (e ? no(new Error(`${path.basename(cmd)} ${args.join(' ')}: ${String(se || so || e.message).trim().split('\n').slice(-3).join(' ')}`)) : yes(so))));
const until = async (what, f, secs = 60) => { let last = ''; for (const t = Date.now(); Date.now() - t < secs * 1000; await wait(250)) { try { const v = await f(); if (v) return v; last = ''; } catch (e) { last = `: ${e.message}`; } } throw new Error(`waited ${secs} s for ${what}${last}`); };
let good = 0, bad = 0; const say = s => console.log(`${at()}       ${s}`), check = (what, ok, more = '') => { ok ? good++ : bad++; console.log(`${at()}  ${ok ? 'PASS' : 'FAIL'} ${what}${more === '' ? '' : `  ${more}`}`); }, soon = (what, f, secs = 30) => until(what, f, secs).then(v => check(what, true, typeof v === 'string' ? v : ''), e => check(what, false, e.message.replace(/^waited (\d+ s) for .*?(: |$)/, 'not within $1$2')));

// ---- the phone: a new one every time, on a port nobody uses, so it never touches a phone or emulator of yours

const free = n => new Promise(r => { const s = net.createServer().once('error', () => r(false)).once('listening', () => s.close(() => r(true))).listen(n, '127.0.0.1'); });
let port = 5600; while (!(await free(port)) || !(await free(port + 1))) if ((port += 2) > 5680) stop('No free port for the phone.');
const adb = (...a) => run(`${sdk}/platform-tools/adb`, ['-s', `emulator-${port}`, ...a]), sh = async cmd => (await adb('shell', cmd)).replace(/\r/g, '');
fs.mkdirSync(`${home}/phone.avd`); fs.writeFileSync(`${home}/phone.ini`, `avd.ini.encoding=UTF-8\npath=${home}/phone.avd\ntarget=android-${level}\n`);
fs.writeFileSync(`${home}/phone.avd/config.ini`, Object.entries({ 'avd.ini.encoding': 'UTF-8', 'abi.type': abi, 'hw.cpu.arch': abi === 'x86_64' ? 'x86_64' : 'arm64', 'hw.cpu.ncore': 4, 'hw.ramSize': 3072, 'image.sysdir.1': image, 'tag.id': 'google_apis', 'hw.gpu.enabled': 'yes', 'hw.keyboard': 'yes', 'hw.lcd.width': 540, 'hw.lcd.height': 960, 'hw.lcd.density': 240, 'disk.dataPartition.size': '4G' }).map(p => p.join('=')).join('\n') + '\n');
const words = fs.openSync(`${out}/phone.txt`, 'w'), phone = spawn(`${sdk}/emulator/emulator`, ['-avd', 'phone', '-port', String(port), '-no-window', '-no-audio', '-no-boot-anim', '-no-snapshot', '-no-metrics', '-gpu', process.env.CI ? 'swiftshader_indirect' : 'auto'], { env: { ...process.env, ANDROID_AVD_HOME: home }, stdio: ['ignore', words, words] });
let gone = false; phone.on('exit', () => { gone = true; }).on('error', () => { gone = true; });
const away = async () => { if (!gone) { await adb('emu', 'kill').catch(() => {}); for (let i = 0; i < 40 && !gone; i++) await wait(250); if (!gone) phone.kill('SIGKILL'); } fs.rmSync(home, { recursive: true, force: true }); };
for (const s of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(s, () => away().then(() => process.exit(1)));

// ---- the page inside the app: ask it things, and touch it with a real finger

let page; const slips = new Set();
const connect = async () => { page?.close(); page = null; const pid = (await sh(`pidof ${APP}`)).trim(); if (!pid) throw new Error('the app is not running');
  const door = (await adb('forward', 'tcp:0', `localabstract:webview_devtools_remote_${pid}`)).trim(), t = (await (await fetch(`http://127.0.0.1:${door}/json`, { signal: AbortSignal.timeout(10000) })).json()).find(p => p.type === 'page'), ws = new WebSocket(t.webSocketDebuggerUrl), asked = new Map(); let id = 0;
  await new Promise((yes, no) => { ws.onopen = yes; ws.onerror = () => no(new Error('the page does not answer')); setTimeout(no, 10000, new Error('the page does not answer')); });
  ws.onclose = () => { for (const [, no] of asked.values()) no(new Error('the page went away')); asked.clear(); };
  const slip = s => { if (!/\/icons\/favicon/.test(s)) slips.add(s); }; // the app leaves out the website's own icons on purpose
  ws.onmessage = m => { const d = JSON.parse(m.data), a = asked.get(d.id), p = d.params; if (a) { asked.delete(d.id); d.error ? a[1](new Error(d.error.message)) : a[0](d.result); }
    if (d.method === 'Runtime.exceptionThrown') slip(p.exceptionDetails.exception?.description || p.exceptionDetails.text); if (d.method === 'Log.entryAdded' && p.entry.level === 'error') slip(`${p.entry.text} ${p.entry.url || ''}`); if (d.method === 'Runtime.consoleAPICalled' && p.type === 'error') slip(p.args.map(x => x.value ?? x.description).join(' ')); };
  const send = (method, params = {}) => new Promise((yes, no) => { if (ws.readyState !== 1) return no(new Error('the page went away')); const n = ++id, late = setTimeout(() => { asked.delete(n); no(new Error('the page gives no answer')); }, 15000), end = f => v => { clearTimeout(late); f(v); }; asked.set(n, [end(yes), end(no)]); ws.send(JSON.stringify({ id: n, method, params })); }); // never wait for ever: Android can freeze an app in the background
  for (const what of ['Runtime', 'Log', 'Page']) await send(`${what}.enable`); await send('Page.addScriptToEvaluateOnNewDocument', { source: paint(false) }); page = { send, close: () => ws.close(), gone: () => ws.readyState !== 1 }; await js(paint(false)); };
const js = async s => { if (!page || page.gone()) await connect(); const r = await page.send('Runtime.evaluate', { expression: s, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description?.split('\n')[0] || r.exceptionDetails.text); return r.result.value; };
// A phone without a graphics card paints three pictures a second, and everything else waits for them. So the game runs in full but paints only while a picture is taken.
const paint = on => `for (const c of ['WebGLRenderingContext', 'WebGL2RenderingContext']) { const p = globalThis[c]?.prototype; if (p) for (const k of ['drawArrays', 'drawElements', 'drawRangeElements', 'drawArraysInstanced', 'drawElementsInstanced']) if (p[k]) { p.real ??= {}; p.real[k] ??= p[k]; p[k] = ${on} ? p.real[k] : () => {}; } }`;
const front = async () => { const w = (await sh('dumpsys window | grep mCurrentFocus')).trim(); return w.match(/ ([\w.]+)\/[\w.]+\}/)?.[1] || w; }, elsewhere = async () => { const f = await front(); return f !== APP && !/null|=/.test(f) && f; };
const inFront = () => until('the app to be in front', async () => { const f = await front(); if (f !== APP) throw new Error(`that is ${f}`); return true; });
// The first time a new screen appears, a slow computer paints it for many seconds. A key pressed meanwhile is thrown away, or Android ends the app because it gives no answer. A person waits until the picture is there, so this does too: five pictures in a row, none of them slow.
const calm = async () => { const t = Date.now(); await until('the page to be painted', () => js(`document.fonts.ready.then(() => new Promise(yes => { let last = performance.now(), n = 0; const next = () => requestAnimationFrame(() => { const now = performance.now(); n = now - last < 700 ? n + 1 : 0; last = now; n < 5 ? next() : yes(true); }); next(); }))`), 90); const took = Date.now() - t; if (took > 4000) say(`(painting took ${(took / 1000).toFixed(0)} s)`); };
const back = async () => { await inFront(); await calm(); await sh('input keyevent 4'); };
const spot = how => js(`(() => { const e = ${how}; if (!e || e.disabled) return null; e.scrollIntoView({ block: 'nearest' }); const r = e.getBoundingClientRect(), x = r.x + r.width / 2, y = r.y + r.height / 2, top = document.elementFromPoint(x, y); return r.width && top && (e.contains(top) || top.contains(e)) ? [x, y].map(n => Math.round(n * devicePixelRatio)).join(' ') : null; })()`);
const tap = async (what, how, result, f) => { await inFront(); await until(`${what} to be on the screen`, () => spot(how)); await calm(); // like a person: when nothing happens and it is still there, tap again
  for (let n = 1; ; n++) { const p = await spot(how).catch(() => null); if (p && (await front()) === APP) await sh(`input tap ${p}`); try { const v = await until(result, f, 15); check(result, true, [typeof v === 'string' ? v : '', n > 1 ? `at the ${n === 2 ? 'second' : 'third'} go` : ''].filter(Boolean).join(', ')); return; } catch (e) { if (n > 2) throw new Error(`${result}: not after ${n} taps`); } } };
const start = async () => { await sh(`am start -W -a android.intent.action.MAIN -c android.intent.category.LAUNCHER -n ${APP}/.MainActivity`); await until('the page', () => connect().then(() => true)); }, button = () => js(`document.querySelector('#play')?.textContent`);
const shelf = async () => { const t = (await sh(`cat /data/data/${APP}/shared_prefs/shop.xml`)).match(/name="save">([^<]*)</)?.[1]; return t ? JSON.parse(t.replace(/&(quot|apos|lt|gt|amp|#(\d+));/g, (_, n, c) => (c ? String.fromCharCode(c) : { quot: '"', apos: "'", lt: '<', gt: '>', amp: '&' }[n]))) : null; };
const drawn = async () => { const b = await run(`${sdk}/platform-tools/adb`, ['-s', `emulator-${port}`, 'exec-out', 'screencap'], { encoding: 'buffer' }), w = b.readUInt32LE(0), h = b.readUInt32LE(4), from = b.length - w * h * 4, seen = new Set(); let dark = 0, all = 0; // only the middle, where there is no menu
  for (let y = h >> 2; y < h - (h >> 2); y += 3) for (let x = w >> 3; x < w - (w >> 3); x += 3) { const i = from + (y * w + x) * 4; all++; seen.add((b[i] >> 4) * 256 + (b[i + 1] >> 4) * 16 + (b[i + 2] >> 4)); if (b[i] + b[i + 1] + b[i + 2] < 24) dark++; }
  const what = `${seen.size} colours, ${Math.round(dark / all * 100)}% black`; if (seen.size > 60 && dark / all < .2) return what; throw new Error(what); };

// ---- the story

try {
  await until('the phone to start', async () => (gone ? Promise.reject(new Error('it stopped')) : (await sh('getprop sys.boot_completed')).trim() === '1'), 240);
  await adb('root').catch(() => {}); await until('the phone to answer', async () => (await sh('id')).includes('uid=0'));
  // No first-time hints and no "is not responding" boxes in front of the game. Android still arranges itself just after it starts, so ask until it keeps them.
  const wish = [['secure', 'immersive_mode_confirmations', 'confirmed'], ['global', 'hide_error_dialogs', '1'], ['global', 'window_animation_scale', '0'], ['global', 'transition_animation_scale', '0']];
  await until('the settings to stay', async () => { for (const w of wish) await sh(`settings put ${w.join(' ')}`); await wait(2000); for (const [where, name, v] of wish) if ((await sh(`settings get ${where} ${name}`)).trim() !== v) throw new Error(`${name} changed back`); return true; }); await sh('svc power stayon true; wm dismiss-keyguard');
  say(`Android ${(await sh('getprop ro.build.version.release')).trim()} is up, with web view ${(await sh('dumpsys webviewupdate')).match(/Current WebView package.*?, ([\d.]+)\)/)?.[1]}`);

  let apk = built; if (built.includes('unsigned')) { // a phone takes only signed apps, so sign a copy with a key that is thrown away as well
    apk = `${home}/app.apk`; const key = `${home}/key.jks`, tools = fs.readdirSync(`${sdk}/build-tools`).filter(v => /^[\d.]+$/.test(v)).sort((a, b) => a.localeCompare(b, 'en', { numeric: true })).pop();
    await run('keytool', ['-genkeypair', '-keystore', key, '-storepass', 'only for this test', '-alias', 'test', '-dname', 'CN=test', '-keyalg', 'RSA', '-keysize', '2048', '-validity', '2']); await run(`${sdk}/build-tools/${tools}/apksigner`, ['sign', '--ks', key, '--ks-pass', 'pass:only for this test', '--out', apk, built]); }
  await adb('install', apk); check('asks for no permissions', !/requested permissions:/.test(await sh(`dumpsys package ${APP}`)));

  await start(); await until('the title to say Play', async () => (await button()) === 'Play', 120); check('opens on its own files', (await js('location.href')) === 'https://appassets.androidplatform.net/index.html');
  const size = (await sh('wm size')).match(/(\d+)x(\d+)/).slice(1).map(Number), wide = await js('[innerWidth * devicePixelRatio, innerHeight * devicePixelRatio].map(Math.round)'); check('fills the whole screen', wide.every((n, i) => Math.abs(n - size[i]) < 3), `${wide.join(' x ')} of ${size.join(' x ')}`);
  await soon(`without the phone's own bars`, async () => { const b = [...(await sh('dumpsys window | grep "InsetsSource "')).matchAll(/type=(?:ITYPE_)?(?:STATUS_BAR|NAVIGATION_BAR|statusBars|navigationBars) .*visible=(\w+)/g)].map(m => m[1]); return b.length > 0 && b.every(v => v === 'false'); });
  await tap('Play', `document.querySelector('#play')`, 'a tap on Play starts the game', () => js('SS.game.sim.state.time > .5'));
  await js(paint(true)); await soon('the harbour is drawn', drawn, 60); await js(paint(false));
  await soon('sound is on', () => js(`SS.game.audio.stats().state === 'running'`)); await js('window.same = 1; SS.game.sim.pay(777)');

  await sh('cmd window user-rotation lock 1'); await soon('turning the phone turns the game', () => js('innerWidth > innerHeight && window.same === 1')); await sh('cmd window user-rotation lock 0'); await soon('and it turns back', () => js('innerWidth < innerHeight && window.same === 1'));

  await tap('Outfits', `document.querySelector('[data-act=outfits]')`, 'a tap on Outfits opens the wardrobe', () => js(`!!document.querySelector('.ledger .stage canvas')`)); await js(paint(true)); // the picture of Pim is copied out of the 3D one, which not every phone does the same way
  await soon('and Pim stands in it', () => js(`(() => { const c = document.querySelector('.stage canvas'), seen = new Set(); if (c.dataset.drawn !== '1') return false; const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; for (let i = 0; i < d.length; i += 148) seen.add((d[i] >> 4) * 256 + (d[i + 1] >> 4) * 16 + (d[i + 2] >> 4)); return seen.size > 40 && seen.size + ' colours'; })()`), 60); await js(paint(false));
  await back(); await soon('back closes it', () => js(`!document.querySelector('.ledger')`));

  await sh('input keyevent 3'); await soon('the home button leaves the app', elsewhere); await start(); await soon('back from the home screen, the shop is paused', () => js(`!document.hidden && window.same === 1 && !!document.querySelector('.settings')`)); const still = await js('SS.game.sim.state.time');
  await tap('Resume', `[...document.querySelectorAll('.settings button')].find(b => /Resume/.test(b.textContent))`, 'and Resume carries on', () => js(`!document.querySelector('.settings') && SS.game.sim.state.time > ${still}`));

  await back(); await soon('back pauses the game', () => js(`!!document.querySelector('.settings')`)); const coins = await js('SS.game.sim.state.money');
  await back(); await soon('back again leaves the app', elsewhere); await soon('away, it is silent', () => js(`document.hidden && SS.game.audio.stats().state !== 'running'`));
  await soon('the app keeps its own copy of the shop', async () => (await shelf())?.sim.money === coins && `${coins} coins`); await start(); await soon('coming back finds the same game', () => js(`window.same === 1 && !document.hidden && SS.game.sim.state.money === ${coins}`));

  await tap('Privacy', `document.querySelector('.settings a[href="privacy.html"]')`, 'the privacy page opens in the app', () => js(`location.pathname === '/privacy.html' && document.readyState === 'complete'`));
  await tap('the link to GitHub', `document.querySelector('main a[href^="https://github.com/"]')`, 'a link to the web opens the browser', async () => { const f = await elsewhere(); return /chrome|browser/i.test(f) && f; });
  await start(); check('and not the app', (await js('location.pathname')) === '/privacy.html'); await back(); await soon('back returns to the game', async () => (await js('location.pathname')) === '/index.html' && (await button()) === 'Carry on', 90);

  await tap('Help', `document.querySelector('#title a[href="support.html"]')`, 'Help opens locally with an email link', () => js(`location.pathname === '/support.html' && !!document.querySelector('a[href^="mailto:"]')`));
  await back(); await soon('back from Help keeps the shop', async () => (await js('location.pathname')) === '/index.html' && (await button()) === 'Carry on', 90);

  // Android ends the page's own process when it needs the memory. The app has to open the shop again, unless that happens within ten seconds of opening.
  await wait(11000); const inner = (await sh('ps -A -o PID,NAME')).split('\n').filter(l => /webview.*sandboxed_process/.test(l)).map(l => l.trim().split(/\s+/)[0]); const old = page; await sh(`kill -9 ${inner.join(' ')}`); await until('the page to go', () => old.gone());
  await soon('comes back when Android takes the page away', async () => (await button()) === 'Carry on', 90);

  // The web view's own storage is lost: the app's copy has to bring the shop back.
  await sh(`am force-stop ${APP}`); await sh(`rm -rf /data/data/${APP}/app_webview /data/data/${APP}/cache`); await start(); await until('the title', async () => /Play|Carry on/.test(await button()), 120); const left = await js('SS.game.sim.state.money'); check('the shop survives when the web view forgets it', (await button()) === 'Carry on' && left === coins, `${left} coins`);
  check('nothing went wrong inside the page', !slips.size, [...slips].slice(0, 3).join(' | ')); const crash = (await adb('logcat', '-d', '-b', 'crash')).split('\n').filter(l => l.includes(APP)); check('the app never crashed', !crash.length, crash[0] || '');
} catch (e) { bad++; console.log(`${at()}  FAIL ${e.message}`); }
if (bad) { console.log(`On the screen: ${await front().catch(e => e.message)}\nIn the page: ${await js(`location.pathname + ' ' + document.body.innerText.replace(/\\s+/g, ' ').slice(0, 300)`).catch(e => e.message)}`);
  await adb('logcat', '-d', '-b', 'events').then(s => console.log(`What Android noted:\n${s.split('\n').filter(l => /am_(anr|crash|kill|proc_died|proc_start)|wm_(finish|destroy)_activity/.test(l) && /saltandsolder|webview/.test(l)).slice(-12).join('\n').slice(0, 3000)}`), () => {}); await run(`${sdk}/platform-tools/adb`, ['-s', `emulator-${port}`, 'exec-out', 'screencap', '-p'], { encoding: 'buffer' }).then(b => fs.writeFileSync(`${out}/screen.png`, b), () => {}); await adb('logcat', '-d').then(s => fs.writeFileSync(`${out}/log.txt`, s), () => {}); if (slips.size) console.log(`From inside the page:\n${[...slips].slice(0, 8).join('\n')}`); if (gone) console.log(fs.readFileSync(`${out}/phone.txt`, 'utf8').split('\n').slice(-12).join('\n')); }
page?.close(); await away(); console.log(`${good} of ${good + bad} passed on Android ${level} in ${at().trim()}${bad ? `. The last screen and the phone's own log are in ${out}/` : ''}`); process.exit(bad ? 1 : 0);
