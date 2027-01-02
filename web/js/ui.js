/* Salt & Solder: title, HUD, ledger, wardrobe, post and cards. Reads sim.state, listens to sim events, writes the DOM only when a value changes.
   Contract: SS.createUI({sim, audio, project, portrait, settings, hooks}) -> { ready, update, float, toast, postcard, offline, finale, pointer, pause, openLedger, openJoy, started, busy } */
(function () {
  const SS = globalThis.SS = globalThis.SS || {}, D = SS.data;
  const icon = (name, cls = '') => `<span class="ic ${cls}" aria-hidden="true">${SS.icons.svg(name)}</span>`;
  const make = html => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; };
  const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const fmt = n => SS.fmt(Math.max(0, n || 0));
  const mmss = s => { s = Math.max(0, Math.ceil(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
  const words = s => { const m = Math.max(1, Math.round(s / 60)), h = Math.floor(m / 60), r = m % 60, one = (n, w) => n + ' ' + w + (n === 1 ? '' : 's'); return h ? one(h, 'hour') + (r ? ' ' + one(r, 'minute') : '') : one(m, 'minute'); };
  const coins = n => fmt(n) + (Math.floor(n) === 1 ? ' coin' : ' coins');
  const C = SS.palette || {};

  // ---------- drawings used only here ----------
  const scallops = (y, w, n, h, f, x0 = 0) => { let d = `M${x0} ${y}`; for (let i = 0; i < n; i++) d += `a${w / 2} ${w / 2.1} 0 0 1 ${w} 0`; return `<path d="${d}V${h}H${x0}z" fill="${f}"/>`; };
  const STAMP = { // painted harbour stamps, one per letter writer
    ferry: ['#f58a70', '<circle cx="54" cy="34" r="12" fill="#fff4de"/><path d="M36 46h6v-9h-6z" fill="#22375a"/><rect x="24" y="46" width="30" height="12" rx="3" fill="#fff4de"/><path d="M29 50h5v4h-5zM38 50h5v4h-5z" fill="#22375a"/><path d="M17 58h50l-7 15H24z" fill="#dc4430"/>'],
    loaf: ['#9fdabf', '<path d="M32 24c-5 5 4 7 0 13M44 22c-5 5 4 7 0 13M55 25c-4 5 3 7 0 12" fill="none" stroke="#fffdf7" stroke-width="4" stroke-linecap="round"/><path d="M18 62c-4-14 8-20 24-20s28 6 24 20c-1 4-4 5-8 5H26c-4 0-7-1-8-5z" fill="#cf9660"/><path d="M29 48l5 9M41 46l4 9M52 47l4 9" stroke="#fff4de" stroke-width="4" stroke-linecap="round"/>'],
    quills: ['#93cfe4', '<path d="M22 70C24 44 34 24 60 16c4 24-10 40-32 46z" fill="#fffdf7"/><path d="M62 70C60 46 50 30 26 22c-3 22 9 36 30 42z" fill="#dc4430"/><path d="M20 74 46 38M64 74 39 42" stroke="#22375a" stroke-width="3.5" stroke-linecap="round"/>'],
    chart: ['#4fb5b0', '<circle cx="42" cy="44" r="25" fill="#fff4de"/><path d="M42 16l6 22 22 6-22 6-6 22-6-22-22-6 22-6z" fill="#22375a"/><path d="M42 16l6 22-6 6zM42 72l-6-22 6-6zM70 44l-22 6-6-6zM14 44l22-6 6 6z" fill="#dc4430"/><circle cx="42" cy="44" r="4" fill="#fffdf7"/>'],
    light: ['#22375a', '<path d="M36 30 8 18v26zM48 30l28-12v26z" fill="#f5b935"/><path d="M34 26l8-9 8 9z" fill="#dc4430"/><rect x="36" y="25" width="12" height="11" fill="#fff4de"/><path d="M35 38h14l4 36H31z" fill="#dc4430"/><path d="M34 48h16l1.2 11H32.8z" fill="#fff4de"/><rect x="32" y="35" width="20" height="5" rx="2.5" fill="#fffdf7"/>'],
  };
  const stampOf = from => /odile/i.test(from) ? 'ferry' : /bracken/i.test(from) ? 'loaf' : /quill/i.test(from) ? 'quills' : /hesper/i.test(from) ? 'chart' : 'light';
  const stamp = from => {
    const [ground, art] = STAMP[stampOf(from)]; let teeth = '';
    for (let x = 6; x <= 78; x += 9) teeth += `<circle cx="${x}" cy="0" r="3.2"/><circle cx="${x}" cy="104" r="3.2"/>`; for (let y = 7; y <= 97; y += 9) teeth += `<circle cx="0" cy="${y}" r="3.2"/><circle cx="84" cy="${y}" r="3.2"/>`;
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 84 104" aria-hidden="true"><rect y="2" width="84" height="102" fill="#d8c39a"/><rect width="84" height="102" fill="#fffdf7"/><svg x="8" y="8" width="68" height="88" viewBox="8 8 68 88"><rect x="8" y="8" width="68" height="88" fill="${ground}"/>${art}${scallops(78, 17, 5, 96, '#17808c', 4)}${scallops(87, 17, 6, 96, '#0d5566', -4)}</svg><g fill="#fff4de">${teeth}</g></svg>`;
  };
  const POSTMARK = `<svg viewBox="0 0 168 84" aria-hidden="true"><g fill="none" stroke="#22375a" stroke-width="3" stroke-linecap="round"><circle cx="42" cy="42" r="38"/><circle cx="42" cy="42" r="29"/><circle cx="42" cy="27" r="4"/><path d="M42 31v27M34 37h16M27 46c1 8 7 12 15 12s14-4 15-12"/>${[18, 34, 50, 66].map(y => `<path d="M84 ${y}q8-7 16 0t16 0 16 0 16 0 16 0"/>`).join('')}</g></svg>`;
  const PIN = '<svg viewBox="0 0 34 44" aria-hidden="true"><path d="M17 24v18" stroke="#7d8794" stroke-width="3" stroke-linecap="round"/><circle cx="17" cy="16" r="14" fill="#a83122"/><circle cx="17" cy="13" r="13" fill="#dc4430"/><circle cx="13" cy="9" r="4" fill="#f58a70"/></svg>';
  const FLAGS = `<svg class="flags" viewBox="0 0 220 22" preserveAspectRatio="none" aria-hidden="true">${Array.from({ length: 10 }, (_, i) => `<path d="M${i * 22 + 2} 0h18l-9 ${i % 2 ? 18 : 20}z" fill="${['#dc4430', '#fffdf7', '#4fb5b0', '#f58a70', '#9fdabf'][i % 5]}"/>`).join('')}</svg>`;
  const ARROW = '<svg viewBox="0 0 14 12" aria-hidden="true"><path d="M1 6h10M7 1.5 11.5 6 7 10.5" fill="none" stroke="#17808c" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  const NIGHT = `<svg class="art" viewBox="0 0 560 226" aria-hidden="true"><rect width="560" height="226" fill="#22375a"/>
    <g fill="#fff4de"><circle cx="60" cy="34" r="2.5"/><circle cx="128" cy="62" r="2"/><circle cx="196" cy="26" r="2.5"/><circle cx="420" cy="28" r="2.5"/><circle cx="486" cy="58" r="2"/><circle cx="530" cy="24" r="2.5"/><circle cx="24" cy="80" r="2"/></g>
    <g class="beam"><path d="M300 74 -60-6v134zM300 74 660-6v134z" fill="#f5b935"/><path d="M300 74-60 24v82zM300 74 660 24v82z" fill="#ffe3a0"/></g>
    <path d="M0 226v-66c40-26 84-30 124-8 30-14 62-10 84 10v64z" fill="#1a2b48"/>
    <g fill="#f5b935">${[[28, 158], [50, 148], [72, 166], [94, 152], [118, 164], [142, 158], [164, 170], [186, 166]].map(([x, y]) => `<rect x="${x}" y="${y}" width="8" height="10" rx="1.5"/>`).join('')}</g>
    <path d="M246 206c10-22 96-24 108 0v20H246z" fill="#5d6874"/>
    <path d="M284 88h32l12 106h-56z" fill="#dc4430"/><path d="M281 114h38l3 26h-44zM275 166h50l3 28h-56z" fill="#fffdf7"/><rect x="274" y="82" width="52" height="10" rx="4" fill="#fff4de"/><rect x="284" y="58" width="32" height="26" fill="#ffe3a0"/><path d="M278 60l22-24 22 24z" fill="#dc4430"/><circle cx="300" cy="34" r="4" fill="#fff4de"/>
    <g transform="translate(436 156) scale(.9)"><path d="M26-6h9v18h-9z" fill="#dc4430"/><rect x="6" y="10" width="38" height="16" rx="3" fill="#cf9660"/><path d="M12 15h6v6h-6zM24 15h6v6h-6zM35 15h5v6h-5z" fill="#f5b935"/><path d="M-6 26h64l-9 20H4z" fill="#dc4430"/></g>
    ${scallops(204, 40, 15, 226, '#17808c', -10)}${scallops(216, 40, 15, 226, '#0d5566', -28)}</svg>`;

  SS.createUI = function ({ sim, audio, project, portrait = () => {}, settings = {}, hooks = {} }) {
    const root = document.getElementById('ui'), title = document.getElementById('title');
    const calm = globalThis.matchMedia ? matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
    const sfx = n => { try { audio && audio.sfx && audio.sfx(n); } catch (e) { /* sound is optional */ } };
    const hook = (n, ...a) => { if (hooks[n]) hooks[n](...a); };
    const later = []; const after = (secs, fn) => { const o = { t: secs, fn }; later.push(o); return o; }; const forget = o => { const i = later.indexOf(o); if (i >= 0) later.splice(i, 1); };
    const pop = (node, k = 1.12, ms = 280) => { if (!calm.matches && node.animate) node.animate([{ transform: 'scale(1)' }, { transform: `scale(${k})`, offset: .32 }, { transform: 'scale(.97)', offset: .7 }, { transform: 'scale(1)' }], { duration: ms, easing: 'ease-out' }); };
    const text = (node, s) => { if (node._t !== s) node.textContent = node._t = s; };
    const flag = (node, cls, on) => { on = !!on; const k = '_' + cls; if (node[k] !== on) { node[k] = on; node.classList.toggle(cls, on); } };
    const show = (node, on) => { on = !!on; if (node._on !== on) { node._on = on; node.hidden = !on; } };
    const S = () => sim.state;
    let keys = false; addEventListener('keydown', () => { keys = true; }, true); addEventListener('pointerdown', () => { keys = false; }, true);
    const focus = n => { if (n && keys) n.focus({ preventScroll: true }); };
    for (const k of ['coin', 'glad']) root.style.setProperty('--' + k, `url("${SS.icons.url(k)}")`);

    // ---------- HUD ----------
    const hud = make(`<div class="hud out" hidden>
      <div class="purse"><div class="board coins" role="group" aria-label="Coins">${icon('coin')}<b>0</b></div>
        <div class="rep" role="group" aria-label="Reputation"><span class="star" aria-hidden="true"><svg viewBox="0 0 34 34"><g stroke-width="5" stroke-linejoin="round"><path d="M17 6.5l3.6 7.6 8.4 1.1-6.2 5.8 1.6 8.3-7.4-4-7.4 4 1.6-8.3-6.2-5.8 8.4-1.1z" fill="#0a4553" stroke="#0a4553"/><path d="M17 4.5l3.6 7.6 8.4 1.1-6.2 5.8 1.6 8.3-7.4-4-7.4 4 1.6-8.3-6.2-5.8 8.4-1.1z" fill="#9fdabf" stroke="#9fdabf"/></g></svg><b>1</b></span><span class="bar"><i></i></span></div><button class="joy" type="button" data-act="joy" hidden>${icon('glad')}<b></b></button></div>
      <div class="btns"><button class="hud-btn" type="button" data-act="outfits" title="Outfits (O)" aria-expanded="false">${icon('outfit')}<span class="word">Outfits</span><span class="badge" hidden>0</span></button><button class="hud-btn" type="button" data-act="ledger" title="Upgrades (U)" aria-expanded="false">${icon('ledger')}<span class="word">Upgrades</span><span class="badge" hidden>0</span></button><button class="hud-btn stop" type="button" data-act="pause" title="Pause (P)" aria-label="Pause and settings">${icon('pause')}<span class="word">Pause</span></button></div>
      <div class="board goal" hidden>${icon('star')}${icon('tick', 'tick')}<span class="txt"></span><b></b><span class="go">${ARROW}</span></div>
      <div class="board ferry" hidden>${icon('ferry')}<span><span class="txt"></span><span class="bar"><i></i></span></span><span class="won">${icon('coin')}<span></span></span>${FLAGS}</div>
      <div class="boosts"></div>
      <div class="toasts" role="status" aria-live="polite"></div>
      <div class="board carry none"><span class="kinds" style="display:contents"></span><span class="of"></span></div>
    </div>`);
    const floats = make('<div class="floats" aria-hidden="true"></div>'), pointer = make(`<div class="pointer" aria-hidden="true" hidden><div class="turn">${icon('arrow')}</div></div>`);
    root.append(floats, pointer, hud);
    const q = (s, r = hud) => r.querySelector(s);
    const el = { coins: q('.coins'), num: q('.coins b'), rep: q('.rep'), star: q('.rep .star'), lvl: q('.rep .star b'), xp: q('.rep .bar i'), goal: q('.goal'), goalIc: q('.goal .ic'), goalTx: q('.goal .txt'), goalN: q('.goal b'), ferry: q('.ferry'), ferryTx: q('.ferry .txt'), ferryBar: q('.ferry .bar'), ferryFill: q('.ferry .bar i'), ferryWon: q('.ferry .won > span:last-child'), boosts: q('.boosts'), toasts: q('.toasts'), carry: q('.carry'), kinds: q('.kinds'), of: q('.carry .of'), joy: q('.joy'), joyIc: q('.joy .ic'), joyTx: q('.joy b'), outfits: q('[data-act=outfits]'), book: q('[data-act=ledger]'), pause: q('[data-act=pause]') };

    // money
    let shown = S().money, target = shown, popT = 0;
    const money = dt => {
      const m = S().money; popT -= dt;
      if (m !== target) { if (m > target && popT <= 0) { popT = .16; pop(el.coins, 1.09, 240); } target = m; }
      if (shown !== target) { const d = target - shown; shown = Math.abs(d) < 1 || calm.matches ? target : shown + d * (1 - Math.exp(-dt * 10)); }
      text(el.num, fmt(d3(shown)));
    };
    const d3 = v => Math.floor(v + 1e-6);

    // reputation
    let xpK = -1;
    const reputation = () => { const r = S().rep, k = r.need > 0 && isFinite(r.need) ? Math.min(1, r.xp / r.need) : 1; text(el.lvl, String(r.level)); if (k !== xpK) { xpK = k; el.xp.style.transform = `translateX(${((k - 1) * 100).toFixed(1)}%)`; el.rep.title = `Reputation ${r.level}`; } };

    // how customers feel about the shop: a face and a score beside the star, once the first of them has had their say
    const MOODS = D.MOODS.map(m => m.id), feeling = pc => D.MOODS.find(m => pc >= m.from * 100), percent = () => Math.round(S().joy.score); let joyPc = -1, joyMood = '';
    const joy = () => {
      const on = S().joy.n > 0, pc = on ? percent() : -1; if (pc === joyPc) return; joyPc = pc; show(el.joy, on); if (!on) return; const m = feeling(pc);
      if (m.id !== joyMood) { joyMood = m.id; el.joyIc.innerHTML = SS.icons.svg(m.id); for (const k of MOODS) flag(el.joy, k, k === m.id); } text(el.joyTx, pc + '%'); el.joy.setAttribute('aria-label', `Happy customers: ${pc}%, ${m.name.toLowerCase()}`);
    };

    // goal line
    const STEP = { pickup: 'salvage', drop: 'bench', stock: 'radio', serve: 'till', cash: 'coin' }, MILE = { serve: 'bag', stock: 'shelf', upgrade: 'ledger', ferry: 'ferry', outfit: 'outfit', glad: 'glad' };
    const LEADS = { ms_outfit: 'pim', ms_upgrade: 'more', ms_glad: 'joy' }; // goals that open a page when tapped
    const padIcon = id => { const u = D.UNLOCKS.find(u => u.id === id), s = D.STATIONS[id]; return !u ? 'star' : u.kind === 'hire' && S().built[id] ? 'recall' : u.kind !== 'station' ? u.kind : s.item || (s.type === 'dock' ? 'tide' : 'quickTill'); }; // same picture as the pad on the deck
    const goalIcon = g => { if (g.icon) return g.icon; const own = D.GOALS.find(x => x.id === g.id); if (own) return own.type === 'build' ? padIcon(own.what) : STEP[own.type] || 'star'; const [, a, b] = /^([a-z]+)_(.+)$/.exec(g.id || '') || []; return a === 'pad' ? padIcon(b) : a === 'ms' ? MILE[b] || 'star' : 'star'; };
    let goalId = null, goalHold = 0;
    const goal = dt => {
      if (goalHold > 0 && (goalHold -= dt) > 0) return;
      const g = S().goal, id = g ? g.id + '|' + g.text : null;
      if (id !== goalId) {
        goalId = id; flag(el.goal, 'done', false); show(el.goal, !!g); goalTap(g && LEADS[g.id]); if (!g) return;
        el.goalIc.innerHTML = SS.icons.svg(goalIcon(g)); text(el.goalTx, g.text); if (!calm.matches && el.goal.animate) el.goal.animate([{ opacity: 0, transform: 'translateY(-10px) scale(.96)' }, { opacity: 1, transform: 'none' }], { duration: 240, easing: 'cubic-bezier(.2,.9,.3,1.2)' });
      }
      if (g) { const n = g.target > 1 && g.have < g.target; show(el.goalN, n); if (n) text(el.goalN, fmt(g.have) + '/' + fmt(g.target)); }
    };

    const goalTap = to => { to = to || ''; if (el.goal._to === to) return; el.goal._to = to; flag(el.goal, 'tap', to); if (to) { el.goal.setAttribute('role', 'button'); el.goal.tabIndex = 0; } else { el.goal.removeAttribute('role'); el.goal.removeAttribute('tabindex'); } };

    // ferry plate
    let ferryMax = 1, ferryBar = -1, bonusT = 0;
    const ferry = dt => {
      if (bonusT > 0) { if ((bonusT -= dt) > 0) return; flag(el.ferry, 'bonus', false); }
      const f = S().ferry; let s = '', bar = false;
      if (f.phase === 'docked') { s = `Ferry: ${f.served} of ${f.total} served`; bar = true; if (f.left > ferryMax) ferryMax = f.left; const k = Math.max(0, Math.round(f.left / ferryMax * 200) / 200); if (k !== ferryBar) { ferryBar = k; el.ferryFill.style.transform = `translateX(${((k - 1) * 100).toFixed(1)}%)`; } flag(el.ferry, 'late', f.left < 12); }
      else { ferryMax = 1; if (f.phase === 'arriving') s = 'Ferry coming in'; else if (f.phase === 'leaving') s = 'Ferry casting off'; else if (f.eta > 0 && f.eta <= 60) s = 'Ferry in ' + mmss(f.eta); }
      if (!s) return show(el.ferry, false);
      const fresh = !el.ferry._on; show(el.ferry, true); show(el.ferryBar, bar); text(el.ferryTx, s); if (fresh) pop(el.ferry);
    };

    // boosts
    const RING = 2 * Math.PI * 21, boosts = {};
    for (const k of ['pay', 'feet', 'bench']) { const n = make(`<div class="board boost" role="img" aria-label="${D.BOOSTS[k].name}" title="${D.BOOSTS[k].name}: ${D.BOOSTS[k].desc.toLowerCase()}" hidden><svg class="ring" viewBox="0 0 50 50" aria-hidden="true"><circle cx="25" cy="25" r="21"/><circle class="left" cx="25" cy="25" r="21" stroke-dasharray="${RING.toFixed(1)}" stroke-dashoffset="0"/></svg>${icon(k)}</div>`); el.boosts.append(n); boosts[k] = { n, arc: n.querySelector('.left'), v: -1 }; }
    const boost = () => { const b = S().boosts; flag(hud, 'boosted', b.pay > 0 || b.feet > 0 || b.bench > 0); for (const k in boosts) { const o = boosts[k], left = b[k] || 0, v = Math.ceil(left * 5); if (v === o.v) continue; o.v = v; if (v > 0 && !o.n._on) { show(o.n, true); pop(o.n, 1.25, 340); } else show(o.n, v > 0); o.arc.style.strokeDashoffset = (RING * (1 - Math.min(1, left / D.BOOSTS[k].secs))).toFixed(1); flag(o.n, 'late', left < 8); } };

    // what Pim carries
    const kinds = {}; for (const k of ['salvage', ...D.PRODUCTS]) { const n = make(`<span class="kind" hidden>${icon(k)}<span></span></span>`); el.kinds.append(n); kinds[k] = { n, t: n.lastElementChild, c: 0, was: -1 }; }
    let fullT = 0, carried = 0;
    const carry = dt => {
      const p = S().player, list = p.carry, n = list.length; if (fullT > 0 && (fullT -= dt) <= 0) flag(el.carry, 'full', false);
      flag(el.carry, 'none', !n); if (!n) { carried = 0; return; }
      let sorts = 0; for (const k in kinds) kinds[k].c = 0; for (let i = 0; i < n; i++) if (kinds[list[i]]) kinds[list[i]].c++;
      for (const k in kinds) { const o = kinds[k]; if (o.c) sorts++; if (o.c === o.was) continue; o.was = o.c; show(o.n, o.c > 0); flag(o.n, 'one', o.c === 1); if (o.c) text(o.t, String(o.c)); } flag(el.carry, 'many', sorts > 3);
      if (n > carried && carried) pop(el.of, 1.1, 180); carried = n; text(el.of, fullT > 0 ? 'Stack full' : `${n} of ${p.cap}`);
    };

    // ---------- toasts ----------
    const toasts = [];
    const drop = o => { const i = toasts.indexOf(o); if (i < 0) return; toasts.splice(i, 1); o.n.classList.add('bye'); setTimeout(() => o.n.remove(), calm.matches ? 0 : 210); };
    const toast = (msg, ic, chat) => { // chat: only small talk, which makes way for news
      const twin = toasts.find(o => o.msg === msg); if (twin) { twin.t = 3.4; return; }
      for (const o of toasts.slice()) if (o.chat) drop(o); while (toasts.length >= 2) { const o = toasts.shift(); o.n.remove(); }
      const o = { msg, chat, t: 3.2 + Math.min(2, msg.length / 40), n: make(`<div class="toast">${ic ? icon(ic) : ''}<span>${esc(msg)}</span></div>`) }; toasts.push(o); el.toasts.append(o.n);
    };

    // somebody who leaves fed up or cross says why, once a minute at most, and only while nothing else is being said
    const MOAN = { shelf: 'They waited too long for the %s.', gone: 'The %s had run out.', none: 'No %s on the shelf.', line: 'The line was too slow.', left: 'They gave up waiting in line.' };
    const goods = (s, item) => s.replace('%s', item ? D.ITEMS[item].plural : 'goods'); let moan = null, moanAt = -99;
    const grumbles = dt => { if (!moan || open || book) return; if ((moan.t -= dt) <= 0) moan = null; else if (!toasts.length) { moanAt = S().time; toast(moan.msg, moan.ic, true); moan = null; } };

    // ---------- rising labels ----------
    const pool = Array.from({ length: 24 }, () => { const n = make('<div class="float"><span></span></div>'); floats.append(n); return { n, s: n.firstElementChild, x: 0, y: 0, z: 0, t: 0, a: null, cls: '' }; }); let next = 0;
    const RISE = [{ opacity: 0, transform: 'translate(-50%, 6px) scale(.5)' }, { opacity: 1, transform: 'translate(-50%, -14px) scale(1.18)', offset: .16 }, { opacity: 1, transform: 'translate(-50%, -20px) scale(1)', offset: .3 }, { opacity: 1, transform: 'translate(-50%, -44px) scale(1)', offset: .74 }, { opacity: 0, transform: 'translate(-50%, -58px) scale(.92)' }], STILL = [{ opacity: 1, transform: 'translate(-50%, -26px)' }, { opacity: 1, transform: 'translate(-50%, -26px)', offset: .8 }, { opacity: 0, transform: 'translate(-50%, -26px)' }];
    const float = (msg, x, y, z, cls = '') => {
      if (!ui.started) return; const o = pool[next]; next = (next + 1) % pool.length; o.x = x; o.y = y; o.z = z; o.t = 1.15;
      o.s.textContent = msg; if (o.cls !== cls) { o.cls = cls; o.n.className = 'float ' + cls; }
      if (o.a) o.a.cancel(); o.a = o.s.animate ? o.s.animate(calm.matches ? STILL : RISE, { duration: 1150, easing: 'ease-out', fill: 'both' }) : null; follow(o);
    };
    const follow = o => { const p = project ? project(o.x, o.y, o.z) : null; if (p && p.on !== false) { o.n.style.transform = `translate3d(${p.x.toFixed(1)}px,${p.y.toFixed(1)}px,0)`; if (!o.vis) { o.vis = true; o.n.style.visibility = 'visible'; } } else if (o.vis) { o.vis = false; o.n.style.visibility = 'hidden'; } };
    const labels = dt => { for (const o of pool) { if (o.t <= 0) continue; if ((o.t -= dt) <= 0) { o.vis = false; o.n.style.visibility = 'hidden'; } else follow(o); } };

    // ---------- speech bubbles: what a bird who is kept waiting has to say ----------
    const chat = [0, 1].map(() => { const n = make('<div class="say"><span></span></div>'); floats.append(n); return { n, s: n.firstElementChild, t: 0, x: 0, y: 0, z: 0, half: 0, a: null }; }); let turnOf = 0;
    const say = (msg, x, y, z) => {
      if (!ui.started) return; const o = chat[turnOf = 1 - turnOf]; o.x = x; o.y = y; o.z = z; o.t = 2.1; o.s.textContent = msg; o.half = o.s.offsetWidth / 2; if (o.a) o.a.cancel();
      o.a = o.s.animate ? o.s.animate(calm.matches ? [{ opacity: 1 }, { opacity: 1, offset: .85 }, { opacity: 0 }] : [{ opacity: 0, transform: 'translate(-50%, -84%) scale(.4)' }, { opacity: 1, transform: 'translate(-50%, -100%) scale(1.08)', offset: .09 }, { opacity: 1, transform: 'translate(-50%, -100%) scale(1)', offset: .15 }, { opacity: 1, transform: 'translate(-50%, -100%) scale(1)', offset: .88 }, { opacity: 0, transform: 'translate(-50%, -106%) scale(.96)' }], { duration: 2100, easing: 'ease-out', fill: 'both' }) : null; speak(o);
    };
    const speak = o => { const p = project ? project(o.x, o.y, o.z) : null, W = root.clientWidth, on = !!p && p.on !== false && p.x > 6 && p.x < W - 6; if (on) { const x = Math.max(o.half + 8, Math.min(W - o.half - 8, p.x)); o.n.style.transform = `translate3d(${x.toFixed(1)}px,${p.y.toFixed(1)}px,0)`; o.s.style.setProperty('--tail', Math.max(-o.half + 16, Math.min(o.half - 16, p.x - x)).toFixed(1) + 'px'); } o.n.style.visibility = on ? 'visible' : 'hidden'; };
    const chatter = dt => { for (const o of chat) if (o.t > 0) { if ((o.t -= dt) <= 0) o.n.style.visibility = 'hidden'; else speak(o); } };

    // ---------- arrow to an off-screen goal ----------
    let hudH = 120, px = null, py = 0, pa = 0; const turn = pointer.firstElementChild, purse = q('.purse');
    const measure = () => { if (!hud.hidden) hudH = Math.max(...[purse, el.goal, el.ferry].map(n => n.offsetTop + n.offsetHeight)); }; // layout only, so running animations do not matter
    if (globalThis.ResizeObserver) { const ro = new ResizeObserver(measure); for (const n of [el.goal, el.ferry, purse, root]) ro.observe(n); }
    const point = p => {
      if (!p || book) { if (px !== null) { px = null; pointer.hidden = true; } return; }
      const W = root.clientWidth, H = root.clientHeight; let x = Math.max(38, Math.min(W - 38, p.x)), y = Math.max(hudH + 44, Math.min(H - 44, p.y)); if (carried && y > H - 116 && Math.abs(x - W / 2) < 150) y = H - 116;
      if (px === null) pointer.hidden = false; else if (Math.abs(px - x) < .5 && Math.abs(py - y) < .5 && Math.abs(pa - p.angle) < .01) return;
      px = x; py = y; pa = p.angle; pointer.style.transform = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0)`; turn.style.transform = `rotate(${p.angle.toFixed(3)}rad)`;
    };

    // ---------- ledger ----------
    const TABS = [['pim', 'Pim', 'pim', 'Wardrobe'], ['shop', 'Shop', 'shop', 'Upgrades'], ['crew', 'Crew', 'crew', 'The crew'], ['post', 'Letters', 'letters', 'Letters']];
    const ids = Object.keys(D.UPGRADES), rows = {}; let book = null, tab = 'shop', page = 'shop', bookT = 0, letterKey = '', opener = null; // page: the last one that was not Pim's
    const needs = id => { const n = D.UPGRADES[id].needs, u = n && D.UNLOCKS.find(u => u.id === n); return u ? u.name + ' first' : 'Not yet'; };
    const makeRow = id => {
      const u = D.UPGRADES[id], n = make(`<div class="up"><span class="tile">${icon(id)}</span><div class="what"><div class="name"><b>${u.name}</b><span class="pips" role="img">${'<i></i>'.repeat(u.max)}</span></div><div class="desc">${u.desc}</div><div class="to"><span></span>${ARROW}<em></em></div>${D.GEAR[id] ? '<div class="gear"></div>' : ''}</div>
        <div class="side"><button class="buy" type="button"><span class="price">${icon('coin')}<span></span></span><small></small></button><span class="note"></span></div></div>`);
      const r = { n, key: '', lv: -1, buy: n.querySelector('.buy'), price: n.querySelector('.price > span:last-child'), short: n.querySelector('small'), note: n.querySelector('.note'), pips: n.querySelector('.pips'), now: n.querySelector('.to > span'), arrow: n.querySelector('.to svg'), next: n.querySelector('.to em'), gear: n.querySelector('.gear') };
      holdable(r.buy, () => { if (!sim.buyUpgrade(id)) return false; sfx('tap'); refresh(); return true; }); return rows[id] = r;
    };
    function holdable(b, act) { // tap once, or hold to keep buying
      let t = 0, held = false, x = 0, y = 0; const stop = () => { clearTimeout(t); t = 0; b.classList.remove('hold'); };
      b.addEventListener('pointerdown', e => { if (e.button) return; stop(); held = false; x = e.clientX; y = e.clientY; let gap = 190; const again = () => { held = true; if (!act()) return stop(); b.classList.add('hold'); gap = Math.max(65, gap * .87); t = setTimeout(again, gap); }; t = setTimeout(again, 380); });
      b.addEventListener('pointermove', e => { if (t && Math.hypot(e.clientX - x, e.clientY - y) > 14) stop(); });
      for (const k of ['pointerup', 'pointercancel', 'pointerleave', 'blur']) b.addEventListener(k, stop);
      b.addEventListener('click', () => { if (held) { held = false; return; } if (!act()) no(b); });
    }
    const no = n => { if (!calm.matches && n.animate) n.animate([{ transform: 'translateX(0)' }, { transform: 'translateX(-5px)' }, { transform: 'translateX(5px)' }, { transform: 'translateX(-3px)' }, { transform: 'translateX(0)' }], { duration: 220 }); };
    const gearLine = (id, level) => { const g = D.GEAR[id], i = D.gear(id, level), more = g.names[i + 1]; return more ? `${g.names[i]} now. ${more} from level ${g.from[i + 1]}.` : `${g.names[i]}, as good as they get.`; }; // Pim's own two upgrades can be seen on Pim
    const drawRow = (id, i, cash) => {
      const r = rows[id] || makeRow(id), top = i.level >= i.max, state = top ? 'max' : !i.open ? 'locked' : i.affordable ? 'go' : 'short', gap = state === 'short' ? fmt(Math.ceil(i.cost - cash)) : '', key = state + '|' + i.level + '|' + i.cost + '|' + gap;
      if (key === r.key) return; r.key = key; flag(r.n, 'max', top); flag(r.n, 'locked', state === 'locked');
      text(r.price, fmt(i.cost)); text(r.short, gap + ' to go'); r.buy.setAttribute('aria-disabled', String(state !== 'go')); r.buy.setAttribute('aria-label', `${D.UPGRADES[id].name}, ${fmt(i.cost)} coins${gap ? ', ' + gap + ' to go' : ''}`);
      if (state === 'locked') r.note.innerHTML = icon('lock') + `<span>${esc(needs(id))}</span>`; if (top) r.note.innerHTML = icon('tick') + '<span>Finished</span>';
      text(r.now, String(i.now ?? '')); text(r.next, top ? '' : String(i.next ?? '')); r.arrow.style.display = top || !i.next ? 'none' : '';
      if (r.lv !== i.level) { const grew = r.lv >= 0 && i.level > r.lv; r.lv = i.level; if (r.gear) text(r.gear, gearLine(id, i.level)); r.pips.setAttribute('aria-label', `Level ${i.level} of ${i.max}`); [...r.pips.children].forEach((p, k) => p.classList.toggle('on', k < i.level)); if (grew) { pop(r.pips.children[i.level - 1], 1.9, 320); pop(r.n.querySelector('.tile'), 1.12); } }
    };
    // One row for everybody who has been hired: how long they are staying, and a button for another shift.
    const crewIds = D.UNLOCKS.filter(u => u.kind === 'hire').map(u => u.id), mates = {};
    const makeMate = id => {
      const w = D.CREW[id], till = D.UNLOCKS.find(u => u.id === id).role === 'tiller', n = make(`<div class="up mate"><span class="tile">${icon('crew')}</span><div class="what"><div class="name"><b>${w.name}</b><span class="job">${till ? 'Minds a till' : 'Hauls goods'}</span></div><div class="desc"></div><div class="left" aria-hidden="true"><i></i><i></i></div></div>
        <div class="side"><button class="buy" type="button"><span class="price">${icon('coin')}<span></span></span><small></small></button><span class="note"></span></div></div>`);
      const r = { n, key: '', buy: q('.buy', n), price: q('.price > span:last-child', n), what: q('small', n), note: q('.note', n), desc: q('.desc', n), bars: n.querySelectorAll('.left i') };
      r.note.innerHTML = icon('tick') + '<span>Booked</span>'; r.buy.addEventListener('click', () => { if (!sim.buyShift(id)) return no(r.buy); sfx('tap'); pop(q('.tile', n), 1.14); refresh(); }); return mates[id] = r;
    };
    const drawMate = (id, i, cash) => {
      const r = mates[id] || makeMate(id), secs = Math.ceil(i.left), state = i.full ? 'max' : i.affordable ? 'go' : 'short', key = [secs, state, i.cost, i.len].join('|'); if (key === r.key) return; r.key = key;
      flag(r.n, 'max', i.full); flag(r.n, 'home', !i.on); flag(r.n, 'late', i.on && secs <= 60); text(r.desc, i.on ? `Goes home in ${mmss(secs)}` : 'Has gone home'); text(r.price, fmt(i.cost));
      text(r.what, state === 'short' ? fmt(Math.ceil(i.cost - cash)) + ' to go' : i.on ? '+' + Math.round(i.len / 60) + ' min' : 'Call back'); r.buy.setAttribute('aria-disabled', String(state === 'short'));
      r.buy.setAttribute('aria-label', `${i.on ? 'Another shift for' : 'Call back'} ${i.name}, ${Math.round(i.len / 60)} minutes for ${fmt(i.cost)} coins`); r.bars.forEach((b, k) => { b.style.setProperty('--k', (Math.max(0, Math.min(1, i.left / i.len - k)) * 100).toFixed(1) + '%'); });
    };
    // Pim's wardrobe, the first page. The stage shows what Pim wears, or an outfit being tried on. The pictures come from the view, see portrait() there.
    const GOOD = { speed: 'feet', tide: 'tide', carry: 'pack', crew: 'crewBoots', boost: 'bottle', help: 'bench', tips: 'pay', patience: 'clock' }, STROLL = .5; // a picture for what an outfit is good for; how fast Pim turns
    const fits = {}; let closet = null, tried = null, turned = .5, whirl = STROLL, drag = null, booted = -1, stageKey = '', sitter = null;
    const pimIn = outfit => { const up = S().up; return { ...D.PLAYER, tint: 0, role: 'player', outfit, boots: D.gear('boots', up.boots || 0), pack: D.gear('pack', up.pack || 0) }; };
    const makeCloset = () => {
      const n = make(`<div class="closet"><div class="show"><div class="stage"><canvas class="pic" role="img"></canvas></div>
        <div class="about"><div aria-live="polite"><h3></h3><p class="desc"></p><p class="good"></p></div><button class="buy act" type="button"></button></div></div>
        <div class="rack"><div class="fits" role="group" aria-label="Outfits to try on">${D.OUTFITS.map(o => `<button class="fit" type="button" data-fit="${o.id}"><canvas class="pic" width="${o.id === 'keeper' ? 328 : 144}" height="144"></canvas><span class="cap"></span></button>`).join('')}</div>
        <p class="keep">Every outfit you own keeps helping, whichever one Pim wears.</p></div><div class="gears"></div></div>`);
      const cv = q('.stage canvas', n), c = closet = { n, cv, stage: q('.stage', n), gears: q('.gears', n), name: q('h3', n), desc: q('.desc', n), good: q('.good', n), act: q('.act', n), key: '' };
      for (const b of n.querySelectorAll('.fit')) fits[b.dataset.fit] = { b, cv: q('canvas', b), cap: q('.cap', b), key: '' };
      c.act.addEventListener('click', () => {
        const id = tried || S().outfit, i = sim.outfitInfo(id); if (i.worn) return; if (!(i.owned ? sim.wear(id) : sim.buyOutfit(id))) return no(c.act);
        tried = null; if (i.owned) sfx('tap'); else cheer(c.stage); pop(c.stage, i.owned ? 1.025 : 1.05, 340); refresh();
      });
      cv.addEventListener('pointerdown', e => { if (e.button) return; drag = { id: e.pointerId, x: e.clientX, by: 0 }; try { cv.setPointerCapture(e.pointerId); } catch { /* already gone */ } });
      cv.addEventListener('pointermove', e => { if (drag && e.pointerId === drag.id) { drag.by += (e.clientX - drag.x) * .0125; drag.x = e.clientX; } });
      for (const k of ['pointerup', 'pointercancel', 'lostpointercapture']) cv.addEventListener(k, () => { drag = null; });
      return c;
    };
    const cheer = box => { // paper confetti over the stage
      if (calm.matches || !box.animate) return; const hues = ['#dc4430', '#f5b935', '#4fb5b0', '#f58a70', '#fffdf7', '#9fdabf'];
      for (let i = 0; i < 26; i++) { const b = document.createElement('i'), a = Math.random() * Math.PI * 2, r = 50 + Math.random() * 80, x = Math.cos(a) * r, y = Math.sin(a) * r * .8 - 34, t = Math.random() * 540; b.className = 'bit'; b.style.background = hues[i % hues.length]; box.append(b);
        b.animate([{ transform: 'translate(0, 0) rotate(0) scale(.4)' }, { transform: `translate(${x}px, ${y}px) rotate(${t}deg) scale(1)`, offset: .4, easing: 'ease-in' }, { transform: `translate(${x * 1.15}px, ${y + 96}px) rotate(${t * 1.7}deg) scale(.9)`, opacity: 0 }], { duration: 900 + Math.random() * 500, easing: 'cubic-bezier(.1,.7,.3,1)' }).onfinish = () => b.remove(); }
    };
    const crisp = cv => { const r = Math.min(2, globalThis.devicePixelRatio || 1), w = Math.round(cv.clientWidth * r), h = Math.round(cv.clientHeight * r); if (w && h && (cv.width !== w || cv.height !== h)) { cv.width = w; cv.height = h; stageKey = ''; } };
    const FIT = { worn: icon('tick') + '<span>On</span>', owned: '<span>Yours</span>', gift: '<span>A gift</span>', locked: icon('lock') + '<span>Locked</span>' }, ACT = { worn: icon('tick') + '<span>Wearing it</span>', wear: '<span>Wear</span>', locked: icon('lock') + '<span>Opens when the light is on</span>' };
    const priced = n => `<span class="price">${icon('coin')}<span>${fmt(n)}</span></span>`;
    const drawCloset = cash => {
      const st = S(), c = closet, id = tried || st.outfit, o = D.OUTFITS.find(o => o.id === id), boots = D.gear('boots', st.up.boots || 0);
      for (const o of D.OUTFITS) {
        const i = sim.outfitInfo(o.id), f = fits[o.id], is = i.worn ? 'worn' : i.owned ? 'owned' : !i.open ? 'locked' : !i.cost ? 'gift' : i.affordable ? 'go' : 'short', on = o.id === id, key = is + on; if (key === f.key) continue; f.key = key;
        f.b.className = 'fit ' + is; f.b.setAttribute('aria-pressed', String(on)); f.cap.innerHTML = FIT[is] || priced(o.cost);
        f.b.setAttribute('aria-label', `${o.name}, ${is === 'worn' ? 'Pim is wearing it' : is === 'owned' ? 'yours' : is === 'locked' ? 'opens when the light is on' : is === 'gift' ? 'a gift' : fmt(o.cost) + ' coins'}`);
      }
      if (boots !== booted) { booted = boots; for (const o of D.OUTFITS) portrait(fits[o.id].cv, { ...pimIn(o.id), pack: 0 }, { turn: .5, zoom: 1.5 }); } // the small pictures leave out the pack and stay until Pim gets other boots
      const i = sim.outfitInfo(id), is = i.worn ? 'worn' : i.owned || (i.affordable && !i.cost) ? 'wear' : !i.open ? 'locked' : i.affordable ? 'go' : 'short', gap = is === 'short' ? fmt(Math.ceil(i.cost - cash)) : '', key = [id, is, gap].join('|'); crisp(c.cv); if (key === c.key) return; c.key = key;
      text(c.name, o.name); text(c.desc, o.desc); c.good.innerHTML = icon(o.perk ? GOOD[o.perk.id] : 'heart') + `<span>${esc(o.note)}</span>`; c.cv.dataset.outfit = id; c.cv.setAttribute('aria-label', `Pim in ${/gear$/.test(o.name) ? o.name : `the ${o.name.toLowerCase()} outfit`}`);
      c.act.className = 'buy act ' + is; c.act.innerHTML = is === 'go' ? '<span>Buy</span>' + priced(o.cost) : is === 'short' ? priced(o.cost) + `<small>${gap} to go</small>` : ACT[is]; c.act.setAttribute('aria-disabled', String(is !== 'go' && is !== 'wear'));
      c.act.setAttribute('aria-label', is === 'worn' ? `Wearing it: ${o.name}` : is === 'wear' ? `Wear ${o.name}` : is === 'locked' ? `${o.name} opens when the light is on` : `Buy ${o.name}, ${fmt(o.cost)} coins${gap ? `, ${gap} to go` : ''}`);
    };
    // Pim turns slowly on the stage, follows a finger, and stands still for people who prefer that.
    const pose = dt => {
      if (!book || tab !== 'pim' || open || !closet.cv.width) return; const id = closet.cv.dataset.outfit, slow = calm.matches ? 0 : STROLL;
      if (drag) { const v = drag.by / Math.max(dt, .008); whirl += (Math.max(-9, Math.min(9, v)) - whirl) * .35; turned += drag.by; drag.by = 0; } else { whirl = calm.matches ? 0 : whirl + (slow - whirl) * Math.min(1, dt * 1.7); turned += whirl * dt; }
      const cv = closet.cv, up = S().up, key = [id, up.boots, up.pack].join(); if (key !== stageKey) { stageKey = key; sitter = pimIn(id); } else if (calm.matches && sitter.at === turned) return; sitter.at = turned;
      portrait(cv, sitter, { turn: turned, zoom: Math.min(1.25, 1.5 * cv.width / cv.height), live: !calm.matches }); // a full pack has to fit as well
    };
    const letters = () => { const st = S(), L = Object.keys(D.POSTCARDS).filter(k => k === 'finale' ? st.lit : +k <= st.rep.level); return L.sort((a, b) => (b === 'finale' ? 99 : +b) - (a === 'finale' ? 99 : +a)); };
    const drawLetters = () => {
      const L = letters(), key = L.join(); if (key === letterKey) return; letterKey = key; const list = q('.list', book);
      list.replaceChildren(L.length ? make(`<div class="letters">${L.map(k => { const p = D.POSTCARDS[k]; return `<button class="letter" type="button" data-letter="${k}"><span class="mini">${stamp(p.from)}</span><b>${esc(p.from)}</b><span>${esc(p.text)}</span></button>`; }).join('')}</div>`) : make('<p class="empty">No post yet. Keep the birds happy and word will get round.</p>'));
    };
    const count = (b, n, name, what) => { if (n === b._n) return; const dot = q('.badge', b); show(dot, n > 0); text(dot, String(n)); if (n > (b._n || 0)) pop(dot, 1.4, 320); b._n = n; b.setAttribute('aria-label', `${name}: ${n ? `${n} thing${n === 1 ? '' : 's'} you can afford` : what}`); };
    const refresh = () => {
      const st = S(), sum = { pim: 0, shop: 0, crew: 0 }; for (const o of D.OUTFITS) if (sim.outfitInfo(o.id).affordable) sum.pim++; if (book && tab === 'pim') drawCloset(st.money);
      for (const id of ids) { const i = sim.upgradeInfo(id), who = D.UPGRADES[id].who; if (i.affordable) sum[who]++; if (book && who === tab) drawRow(id, i, st.money); }
      for (const id of crewIds) { const i = sim.shiftInfo(id); if (!i) continue; if (!i.on && i.affordable) sum.crew++; if (book && tab === 'crew') drawMate(id, i, st.money); }
      count(el.outfits, sum.pim, 'Outfits', 'what Pim wears'); count(el.book, sum.shop + sum.crew, 'Upgrades', 'shop, crew and letters');
      if (book) { text(q('.have b', book), fmt(st.money)); for (const k in sum) { const b = q(`[data-tab=${k}] .badge`, book); show(b, sum[k] > 0); text(b, String(sum[k])); } if (tab === 'post') drawLetters(); }
    };
    const pickTab = k => {
      tab = k; if (k !== 'pim') page = k; tried = null; letterKey = ''; const [, , , head] = TABS.find(t => t[0] === k), list = q('.list', book), mine = ids.filter(id => D.UPGRADES[id].who === k).map(id => (rows[id] || makeRow(id)).n); text(q('h2', book), head); book.setAttribute('aria-label', head); list.setAttribute('aria-label', head);
      for (const b of book.querySelectorAll('.tab')) b.setAttribute('aria-selected', String(b.dataset.tab === k)); el.outfits.setAttribute('aria-expanded', String(k === 'pim')); el.book.setAttribute('aria-expanded', String(k !== 'pim'));
      if (k === 'pim') { const c = closet || makeCloset(); c.gears.replaceChildren(...mine); list.replaceChildren(c.n); whirl = STROLL; turned = .5; } else if (k !== 'post') list.replaceChildren(...(k === 'crew' ? crewIds.filter(id => sim.shiftInfo(id)).map(id => (mates[id] || makeMate(id)).n) : []), ...mine);
      list.scrollTop = 0; refresh();
    };
    let veil = null;
    const openLedger = (k = page) => { // a card in the middle of the screen; the shop waits while you read it
      if (book || open || !ui.started) return; sfx('open'); opener = document.activeElement; veil = make('<div class="veil"></div>'); veil.addEventListener('click', () => closeLedger()); root.insertBefore(veil, hud); hold(true);
      book = make(`<aside class="ledger" role="dialog" aria-modal="true" aria-label="Ledger"><div class="panel-head"><h2></h2><div class="have" aria-hidden="true">${icon('coin')}<b></b></div><button class="x" type="button" data-act="shut" aria-label="Close">${icon('close')}</button></div>
        <div class="tabs" role="tablist" aria-label="Ledger pages">${TABS.map(([k, n, i]) => `<button class="tab" type="button" role="tab" data-tab="${k}" aria-selected="false">${icon(i)}<span>${n}</span>${k === 'post' ? '' : '<span class="badge" hidden></span>'}</button>`).join('')}</div><div class="list" role="tabpanel"></div></aside>`);
      book.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.act === 'shut') closeLedger(); else if (b.dataset.tab) { if (b.dataset.tab !== tab) sfx('tap'); pickTab(b.dataset.tab); } else if (b.dataset.fit) { sfx('tap'); tried = b.dataset.fit; refresh(); } else if (b.dataset.letter) { sfx('open'); card(postNode(D.POSTCARDS[b.dataset.letter], true)); } });
      book.addEventListener('keydown', e => { const by = { ArrowLeft: -1, ArrowRight: 1 }[e.key], t = by && e.target.closest('.tab'); if (!t) return; e.preventDefault(); const all = [...t.parentNode.children], to = all[(all.indexOf(t) + by + all.length) % all.length]; to.click(); to.focus(); });
      root.append(book); hud.classList.add('open'); pickTab(k); focus(q('.tab[aria-selected=true]', book));
    };
    const closeLedger = () => { if (!book) return; const b = book, v = veil; book = veil = null; sfx('close'); b.classList.add('bye'); v.classList.add('bye'); away(); setTimeout(() => { b.remove(); v.remove(); }, calm.matches ? 0 : 200); if (opener && opener !== document.body && opener.isConnected) focus(opener); if (!open) hold(false); };
    const away = () => { hud.classList.remove('open'); for (const b of [el.outfits, el.book]) b.setAttribute('aria-expanded', 'false'); drag = null; };
    const toPage = k => { if (!book) openLedger(k); else if ((tab === 'pim') === (k === 'pim')) closeLedger(); else { sfx('tap'); pickTab(k); } }; // Outfits and Upgrades: open that page, turn to it, or close it

    // ---------- cards: one at a time over a scrim; the game holds still ----------
    let open = null, held = false; const queue = [];
    const hold = on => { if (on !== held) { held = on; hook('pause', on); } };
    const card = (node, o = {}) => { // o: {done, cls}
      const back = document.activeElement, scrim = make(`<div class="scrim ${o.cls || ''}"></div>`); scrim.append(node); root.append(scrim); open = { scrim, node, done: o.done, back }; behind(true); hold(true);
      const b = node.querySelector('.btn-red'); focus(b); return open;
    };
    const behind = on => { hud.inert = on; if (book) book.inert = on; }; // nothing under a card can be reached with the keyboard
    const shut = (quick) => { if (!open) return; const o = open; open = null; behind(false); o.scrim.classList.add('bye'); setTimeout(() => o.scrim.remove(), calm.matches ? 0 : quick || 200); if (o.back && o.back.isConnected && o.back !== document.body) focus(o.back); if (o.done) o.done(); if (!open && !book) hold(false); };
    const line = (wait, build) => queue.push({ t: wait, build });
    const serve = dt => { if (open || !queue.length) return; const o = queue[0]; if ((o.t -= dt) > 0) return; queue.shift(); o.build(); };

    const postNode = (p, again) => {
      const n = make(`<div class="post${p.coins > 0 && !again ? ' gift' : ''}" role="dialog" aria-modal="true" aria-label="Postcard from ${esc(p.from)}"><div class="postcard">
          <div class="pc-msg"><p>${esc(p.text)}</p><p class="pc-from">${esc(p.from)}<svg viewBox="0 0 130 10" aria-hidden="true"><path d="M2 6c22-7 38 4 60 0s40-4 66-1" fill="none" stroke="#dc4430" stroke-width="3" stroke-linecap="round"/></svg></p></div>
          <div class="pc-side"><div class="pc-stamp">${stamp(p.from)}</div><div class="pc-mark">${POSTMARK}</div><div class="pc-addr"><span>Pim</span><span>Salt &amp; Solder</span><span>End of the pier</span></div></div>
          ${p.coins > 0 && !again ? `<div class="pc-gift">${icon('coin')}<b>${fmt(p.coins)}</b> taped to the back</div>` : ''}<div class="pc-pin">${PIN}</div></div>
        <button class="btn btn-red" type="button">${again ? 'Back to the letters' : 'Pin it up'}</button></div>`);
      n.querySelector('.btn').addEventListener('click', () => {
        if (n._going) return; n._going = true; sfx(again ? 'close' : 'tap'); if (again) return shut(); const c = n.querySelector('.postcard'); c.classList.add('pinned'); if (calm.matches || !c.animate) return shut();
        const a = c.getBoundingClientRect(), b = el.book.getBoundingClientRect(), dx = b.left + b.width / 2 - a.left - a.width / 2, dy = b.top + b.height / 2 - a.top - a.height / 2; n.querySelector('.btn').style.visibility = 'hidden';
        c.animate([{ transform: 'rotate(-1.2deg)' }, { transform: 'rotate(-1.2deg) scale(1.02)', offset: .42 }, { transform: `translate(${dx}px,${dy}px) rotate(14deg) scale(.06)` }], { duration: 640, easing: 'cubic-bezier(.5,0,.6,1)', fill: 'forwards' }).onfinish = () => { pop(el.book, 1.22, 340); shut(120); };
      });
      return n;
    };
    const postcard = (p, wait = 0) => { if (!p) return; line(wait, () => { sfx('postcard'); card(postNode(p)); }); };
    const offline = r => { if (!r || !(r.coins > 0)) return; line(.35, () => {
      const hands = S().staff.filter(c => c.role === 'hand').length, on = S().staff.filter(c => !c.off), who = on.length ? on.slice(0, 2).map(c => c.name).join(' and ') : 'The crew';
      const n = make(`<div class="board card" role="dialog" aria-modal="true" aria-label="While you were out"><h2>While you were out</h2><p>${esc(hands > 2 ? 'The whole crew' : who)} kept the shop going for ${words(r.seconds)}.</p><div class="haul">${icon('coin')}<span>${fmt(r.coins)}</span></div><button class="btn btn-red" type="button">Lovely</button></div>`);
      n.querySelector('.btn').addEventListener('click', () => { sfx('coin'); shut(); }); card(n); }); };
    let finaleAt = null, finaleDone = false;
    const finale = () => { if (finaleAt) forget(finaleAt); finaleAt = null; if (finaleDone) return; finaleDone = true; line(0, () => {
      const s = S(), n = make(`<div class="board card finale" role="dialog" aria-modal="true" aria-label="The light is on">${NIGHT}<h2>The light is on</h2><p>After eleven dark winters, every boat in the bay can find its way home. You did that, one mended radio at a time.</p>
        <div class="tally"><div><b>${fmt(s.served)}</b><span>birds served</span></div><div><b>${fmt(s.earned)}</b><span>coins earned</span></div><div><b>${mins(s.time)}</b><span>on the pier</span></div></div><button class="btn btn-red" type="button">Keep the shop open</button></div>`);
      n.querySelector('.btn').addEventListener('click', () => { sfx('tap'); shut(); }); card(n, { done: () => postcard(D.POSTCARDS.finale, .7) }); }); };
    const mins = t => { const m = Math.max(1, Math.round(t / 60)); return m < 180 ? m + ' min' : +(m / 60).toFixed(1) + ' h'; };

    // ---------- happy customers: the score, what it does, who said what ----------
    const advice = () => { // what would have helped whoever was let down last
      const st = S(), bad = st.joy.last.filter(r => r.mood !== 'glad'), r = bad.find(r => r.mood !== 'fine') || bad[0], can = id => { const i = sim.upgradeInfo(id); return i.open && i.level < i.max; };
      if (!r) return ['heart', st.joy.last.length ? 'Everybody left glad lately. Keep the shelves full and they will be back.' : 'Full shelves and a short line keep everybody glad.'];
      if (r.why === 'line' || r.why === 'left') {
        for (const u of D.UNLOCKS) { if (u.role !== 'tiller' || !st.built[u.till]) continue; const who = D.CREW[u.id].name, i = sim.shiftInfo(u.id); if (!i) return ['till', `Stand behind the till when a line forms, or hire ${who} to do it.`]; if (!i.on) return ['recall', `${who} has gone home. Call them back under Crew and the line will move again.`]; }
        return can('quickTill') ? ['quickTill', 'Nimble tills make the line move faster. Look under Crew.'] : can('lemonade') ? ['lemonade', 'Free lemonade keeps everybody patient. Look under Shop.'] : ['till', 'Your tills are as quick as they get. It was just a busy moment.'];
      }
      const at = type => Object.keys(D.STATIONS).find(k => D.STATIONS[k].type === type && D.STATIONS[k].item === r.item), shelf = st.stations[at('display')], bench = st.stations[at('bench')]; if (!shelf || !bench) return ['shelf', 'Keep every shelf stocked, so that nobody has to wait.'];
      const word = D.UNLOCKS.find(u => u.id === shelf.id).name.split(' ')[0].toLowerCase(), i = D.ITEMS[r.item];
      return shelf.stock > 0 ? [r.item, `The ${word} shelf is stocked again. Keep it that way and nobody has to wait.`] : bench.out > 1 ? [r.item, `${bench.out} ${i.plural} are ready at the ${word} bench. Carry them to the shelf.`] : bench.out ? [r.item, `A ${i.name.toLowerCase()} is ready at the ${word} bench. Carry it to the shelf.`]
        : bench.in ? ['bench', `Stand beside the ${word} bench. The mending goes faster with Pim there.`] : ['salvage', `The ${word} bench has nothing left to mend. Bring it some salvage.`];
    };
    const joyPanel = () => {
      if (open || !ui.started) return; sfx('open'); const st = S(), J = st.joy, pc = percent(), m = feeling(pc), low = J.n > 8 && J.score < 50, does = `Glad customers tip ${st.outfits.royal ? 'two fifths' : 'a fifth'} more and count double for your star.`;
      const body = !J.n ? `<div class="nobody">${icon('fine')}<p>Nobody has had their say yet. Sell something, and you can read here how it went.</p></div>` : `<div class="score">${icon(m.id)}<b>${pc}%</b><span>${m.name}</span></div>
        <p class="does">${low ? 'Word gets around: fewer birds come by until this is back above 50%. ' + does : does + ' Below 50%, fewer birds come by.'}</p>
        <div class="share" aria-hidden="true">${D.MOODS.map(m => J[m.id] ? `<i class="${m.id}" style="flex-grow:${J[m.id]}"></i>` : '').join('')}</div>
        <ul class="heads" aria-label="How customers left">${D.MOODS.map(m => `<li>${icon(m.id)}<b>${fmt(J[m.id])}</b><span>${m.name}</span></li>`).join('')}</ul>`, [ic, hint] = advice();
      const n = make(`<div class="board card moods" role="dialog" aria-modal="true" aria-label="Happy customers"><h2>Happy customers</h2><div class="read"><div>${body}</div>
        ${J.n ? `<div><p class="advice">${icon(ic)}<span>${esc(hint)}</span></p>${J.last.length ? `<h3>The last ${J.last.length > 1 ? words5[J.last.length] : 'one'}</h3><ul class="last">${J.last.map(r => `<li><span class="bust"><canvas class="pic" width="112" height="112"></canvas>${icon(r.mood)}</span><span><b>\u201c${esc(goods(D.SAYS[r.why], r.item))}\u201d</b><span>${esc(r.species.charAt(0).toUpperCase() + r.species.slice(1))}, ${D.MOODS.find(m => m.id === r.mood).name.toLowerCase()}</span></span></li>`).join('')}</ul>` : ''}</div>` : ''}</div><button class="btn btn-red" type="button">Back to the shop</button></div>`);
      n.querySelectorAll('.bust canvas').forEach((cv, k) => { const r = J.last[k]; portrait(cv, { species: r.species, acc: r.acc, tint: r.tint }, { turn: .45, frame: 'head', mood: r.mood }); });
      q('.btn', n).addEventListener('click', () => { sfx('close'); shut(); }); card(n, { cls: 'whole' });
    };
    const words5 = ['', '', 'two', 'three', 'four', 'five'];

    // ---------- start over, always in two steps ----------
    const wireAgain = (box, done) => { const ask = q('[data-act=ask]', box), sure = q('.sure', box), flip = on => { ask.hidden = on; sure.hidden = !on; }; flip(false);
      box.onclick = e => { const a = e.target.closest('button')?.dataset.act; if (!a) return; sfx('tap'); if (a === 'ask') { flip(true); focus(q('[data-act=keep]', box)); } if (a === 'keep') flip(false); if (a === 'wipe') { flip(false); settings.hasSave = false; hook('reset'); wiped(); done(); } }; };
    const wiped = () => { closeQuiet(); queue.length = 0; later.length = 0; goalId = null; goalHold = 0; bonusT = 0; flag(el.goal, 'done', false); flag(el.ferry, 'bonus', false); finaleDone = false; finaleAt = null; shown = target = S().money; moan = null; moanAt = -99; page = 'shop'; for (const k in rows) rows[k].key = ''; for (const id in mates) mates[id].key = ''; while (toasts.length) toasts.pop().n.remove(); };
    const closeQuiet = () => { if (book) { book.remove(); veil.remove(); book = veil = null; away(); } };
    const SMALL = '<p class="small"><a href="support.html">Help</a><a href="privacy.html">Privacy</a><a href="terms.html">Terms</a></p>';
    const AGAIN = '<div class="again"><button class="quiet" type="button" data-act="ask">Start over</button><div class="sure" hidden><p>Lose this shop and begin again?</p><button class="btn btn-small" type="button" data-act="keep">Keep it</button><button class="btn btn-small btn-ink" type="button" data-act="wipe">Start over</button></div></div>';

    // Swap the contents of the same paused dialog. Files can be cancelled without
    // resuming play, and Return or Escape always takes the safe way out.
    function shopBackups(settingsCard) {
      const backup = SS.save.backup;
      const n = make(`<div class="board card backups" role="dialog" aria-modal="true" aria-label="Shop backups">
        <h2>Shop backups</h2>
        <section class="cloud-copy">
          <div><h3>Automatic iCloud backup</h3><button type="button" role="switch" aria-label="Automatic iCloud backup" aria-checked="false" data-do="auto" disabled>Off</button></div>
          <p class="cloud-info">Checking iCloud…</p>
          <button class="btn btn-small" type="button" data-do="cloud" hidden>Restore from iCloud</button>
        </section>
        <section><h3>Backup files</h3><p>Keep a copy in Files or iCloud Drive.</p>
          <div class="backup-actions"><button class="btn btn-small btn-ink" type="button" data-do="export">Back up</button><button class="btn btn-small" type="button" data-do="open">Restore</button></div>
        </section>
        <button class="quiet" type="button" data-do="previous" hidden>Undo last restore</button>
        <p class="backup-note" role="status"></p>
        <button class="btn btn-red" type="button" data-do="back">Back</button>
      </div>`);
      const swap = (node, button) => {
        open.node = node; open.scrim.replaceChildren(node); open.scrim.scrollTop = 0;
        focus(q(button, node));
      };
      const note = q('.backup-note', n), toggle = q('[data-do=auto]', n), cloud = q('[data-do=cloud]', n);
      const when = at => new Date(at).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
      let status, busy = false;
      const refresh = async () => {
        q('[data-do=previous]', n).hidden = !backup.canUndo;
        try { status = await backup.cloud(); }
        catch { status = { available: false, enabled: false }; }
        toggle.disabled = !status.available && !status.enabled;
        toggle.setAttribute('aria-checked', String(status.enabled));
        text(toggle, status.enabled ? 'On' : 'Off');
        const found = status.available && status.at;
        cloud.hidden = !status.available;
        text(cloud, found ? 'Restore from iCloud' : 'Check iCloud again');
        const detail = status.message || (!status.available ? 'iCloud is unavailable on this device.' :
          !found ? 'No backup visible yet. If you played elsewhere, allow time for iCloud to sync.' :
          status.enabled ? 'iCloud updates as you play. Syncing can take a while.' : 'Turn on to back up this shop as you play.');
        text(q('.cloud-info', n), detail + (found ? ' Latest copy from ' + when(status.at) + '.' : ''));
      };
      const perform = async action => {
        if (busy) return;
        busy = true; text(note, '');
        const buttons = [...n.querySelectorAll('button:enabled')];
        for (const b of buttons) b.disabled = true;
        try { if (action) await action(); }
        catch (error) { text(note, error.message || String(error)); }
        finally {
          if (open?.node === n) await refresh();
          for (const b of buttons) if (b !== toggle) b.disabled = false;
          if (status) toggle.disabled = !status.available && !status.enabled;
          busy = false;
        }
      };
      const confirm = (title, info, label, action) => {
        const ask = make(`<div class="board card backup-ask" role="alertdialog" aria-modal="true" aria-labelledby="backup-heading" aria-describedby="backup-question">
          <h2 id="backup-heading"></h2><p id="backup-question"></p>
          <div class="backup-actions"><button type="button" class="btn btn-small btn-red">Cancel</button><button type="button" class="btn btn-small btn-ink"></button></div></div>`);
        text(q('h2', ask), title); text(q('p', ask), info); text(q('.btn-ink', ask), label);
        q('.btn-red', ask).onclick = () => swap(n, '.btn-red');
        q('.btn-ink', ask).onclick = () => { swap(n, '.btn-red'); perform(action); };
        swap(ask, '.btn-red');
      };
      n.onclick = e => {
        const what = e.target.closest('button')?.dataset.do;
        if (busy || !what) return;
        sfx('tap');
        if (what === 'back') return swap(settingsCard, '.backup-link');
        if (what === 'cloud' && !status?.at) return perform(); // read the latest local iCloud view without writing
        if (what === 'auto') {
          if (status.enabled) return perform(() => backup.setAuto(false));
          const expected = status.at;
          const turnOn = () => backup.setAuto(true, expected);
          if (!expected) return confirm('Back up this shop?',
            'Turning on automatic backup could replace a shop still syncing from another device. If you played elsewhere, cancel and check iCloud again first.', 'Turn on', turnOn);
          return confirm('Replace iCloud backup?', 'This shop will replace the copy from ' +
            when(expected) + '. To keep that copy, restore it first.', 'Replace', turnOn);
        }
        if (what === 'export') return perform(async () => {
          if (await backup.export()) text(note, 'Backup saved to Files.');
        });
        perform(async () => {
          const file = await backup.open(what === 'cloud' ? 'cloud' : what === 'previous');
          if (!file) return;
          const info = 'The shop from ' + when(file.at) + ' has ' + coins(file.sim.money) +
            '. It will replace this shop. You can undo this restore.' + (status?.enabled ? ' Automatic backup will turn off.' : '');
          confirm('Restore this shop?', info, 'Restore', async () => {
            await backup.restore(file); hook('restore', file); wiped();
            text(note, 'Shop restored. Choose Back, then Resume to play.');
          });
        });
      };
      swap(n, '.btn-red'); refresh();
    }

    // ---------- pause and settings ----------
    const pausePanel = () => {
      if (open || !ui.started) return; sfx('open'); const pc = v => Math.round((v ?? 0) * 100);
      const slide = (k, n, i) => `<label class="row">${icon(i)}<span>${n}</span><output>${pc(settings[k])}</output><input type="range" min="0" max="100" step="5" value="${pc(settings[k])}" data-set="${k}" aria-label="${n} volume" style="--v:${pc(settings[k])}%"></label>`;
      const n = make(`<div class="board card settings" role="dialog" aria-modal="true" aria-label="Paused"><div class="halt"><h2>Paused</h2><button class="btn btn-red btn-big" type="button" data-act="shut">${icon('play')}Resume</button><p class="hint-keys">Press <kbd>P</kbd> or <kbd>Esc</kbd> to pause and to resume</p></div>
        <div class="set">${slide('music', 'Music', 'music')}${slide('sfx', 'Sounds', 'sound')}<div class="row">${icon('beacon')}<span>Picture</span><div class="pick" role="group" aria-label="Picture quality"><button type="button" data-q="high">High</button><button type="button" data-q="low">Low</button></div></div></div>
        ${settings.kept === false ? '<p class="kept">This browser will not let the game save. Keep this page open.</p>' : ''}<div class="feet">${AGAIN}${SMALL}</div></div>`);
      if (SS.save.backup) {
        const b = make(`<button type="button" class="backup-link">${icon('ledger')}Shop backups ${ARROW}</button>`);
        q('.set', n).append(b); b.onclick = () => shopBackups(n);
      }
      const mark = () => n.querySelectorAll('[data-q]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.q === (settings.quality || 'high')))); mark();
      n.addEventListener('input', e => { const k = e.target.dataset.set; if (!k) return; const v = +e.target.value; e.target.style.setProperty('--v', v + '%'); e.target.closest('.row').querySelector('output').textContent = v; settings[k] = v / 100; hook('settings', { [k]: v / 100 }); });
      n.addEventListener('change', e => { if (e.target.dataset.set === 'sfx') sfx('tap'); });
      n.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.act === 'shut') { sfx('close'); shut(); } if (b.dataset.q && b.dataset.q !== settings.quality) { sfx('tap'); settings.quality = b.dataset.q; mark(); hook('settings', { quality: b.dataset.q }); } });
      // Keep an unsaved shop open when the browser blocks storage.
      if (settings.kept === false) for (const a of n.querySelectorAll('.small a')) { a.target = '_blank'; a.rel = 'noopener'; }
      wireAgain(q('.again', n), () => shut()); card(n, { cls: 'dark' });
    };
    const closeBlur = e => { if (e.detail) e.currentTarget.blur(); };
    for (const [n, act] of [[el.outfits, () => toPage('pim')], [el.book, () => toPage(page)], [el.pause, () => pausePanel()], [el.joy, () => joyPanel()]]) n.addEventListener('click', e => { closeBlur(e); act(); });
    const lead = () => { const to = el.goal._to; if (!to || goalHold > 0 || book || open) return; if (to === 'joy') joyPanel(); else openLedger(to === 'more' ? page : to); }; // a goal that is about a page opens it
    el.goal.addEventListener('click', e => { closeBlur(e); lead(); }); el.goal.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); lead(); } });
    addEventListener('keydown', e => {
      if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
      if (!ui.started) { if ((e.key === 'Enter' || e.key === ' ') && !e.target.closest?.('button, a') && play && !play.disabled) { e.preventDefault(); begin(); } return; }
      const k = String(e.key).toLowerCase(), press = () => { const b = open.node.querySelector('.btn-red'); if (b) b.click(); };
      if (e.key === 'Enter' && open && !e.target.closest?.('button, input, a')) { e.preventDefault(); press(); }
      else if (k === 'escape') { if (open) press(); else if (book) closeLedger(); else pausePanel(); }
      else if (k === 'p') { if (!open) pausePanel(); else if (open.node.classList.contains('settings')) press(); }
      else if (open) return; else if (k === 'l' || k === 'u') toPage(page); else if (k === 'o') toPage('pim');
    });
    for (const [t, k] of [['contextmenu', 0], ['selectstart', 0], ['gesturestart', 0], ['dblclick', 0]]) document.addEventListener(t, e => { if (!/^(INPUT|TEXTAREA)$/.test(e.target.tagName)) e.preventDefault(); });
    document.addEventListener('touchmove', e => { if (e.touches.length > 1 && e.cancelable) e.preventDefault(); }, { passive: false }); // no pinch zoom on iOS

    // ---------- title ----------
    const play = document.getElementById('play'), again = title && title.querySelector('.again');
    const begin = () => {
      if (ui.started || play.disabled) return; ui.started = true; title.classList.add('off'); sfx('tap'); hud.hidden = false; shown = target = S().money; ui.update(0); requestAnimationFrame(() => requestAnimationFrame(() => { hud.classList.remove('out'); measure(); })); setTimeout(() => { title.hidden = true; }, calm.matches ? 0 : 620);
      play.blur(); hook('start');
    };
    if (play) play.addEventListener('click', begin);
    if (again) wireAgain(again, () => ui.ready());

    // ---------- simulation events ----------
    const on = {
      goal(e) { const g = S().goal; if (goalHold > 0 && !e.coins) return; if (!el.goal._on && !g) return; goalId = null; goalHold = e.coins ? 1.9 : 1.05; show(el.goal, true); text(el.goalTx, e.coins ? `${e.text}: ${coins(e.coins)}` : e.text || 'Done'); flag(el.goal, 'done', true); pop(el.goal, 1.08, 340); },
      level(e) { pop(el.star, 1.5, 460); pop(el.rep, 1.06, 340); const p = D.POSTCARDS[e.level]; toast(p ? `Reputation ${e.level}. There is post for you.` : `Reputation ${e.level}. The hill sent ${coins(e.coins || 0)}.`, 'star'); if (p) postcard({ from: p.from, text: p.text, coins: e.coins }, 1.5); },
      ferry(e) { if (e.phase === 'bonus') { bonusT = 4.6; show(el.ferry, true); flag(el.ferry, 'bonus', true); text(el.ferryTx, 'Full boat served'); el.ferryWon.textContent = '+' + fmt(e.coins); pop(el.ferry, 1.16, 420); } else if (e.phase === 'docked') { ferryMax = 1; pop(el.ferry, 1.1, 320); } },
      boost(e) { if (e.on) { const b = D.BOOSTS[e.kind]; toast(`${b.name}: ${b.desc.charAt(0).toLowerCase() + b.desc.slice(1)}`, e.kind); } },
      bottle(e) { if (e.phase === 'spawn') toast('A bottle has washed in. Fetch it.', 'bottle'); else if (e.kind === 'coins') toast(`${D.BOOSTS.coins.name}: ${coins(e.coins || 0)}`, 'coins'); },
      hire(e) { const m = Math.round(e.secs / 60); toast(e.more ? `${e.name} is staying ${m} minutes longer` : e.back ? `${e.name} is back for ${m} minutes` : e.role === 'tiller' ? `${e.name} minds the till for ${m} minutes` : `${e.name} hauls for you for ${m} minutes`, 'crew'); },
      shift(e) { toast(e.phase === 'soon' ? `${e.name} goes home in ${Math.round(e.left)} seconds` : `${e.name} has gone home. Stand on the pad to call them back.`, 'recall'); },
      zone(e) { toast(`${(D.ZONES[e.zone] || {}).name || 'The new deck'} is open`, 'zone'); },
      built(e) { if (e.kind === 'tube') toast('Takings now travel by tube', 'tube'); },
      full() { fullT = 1.5; flag(el.carry, 'full', true); text(el.of, 'Stack full'); if (!calm.matches) { el.carry.classList.remove('shake'); requestAnimationFrame(() => el.carry.classList.add('shake')); after(.45, () => el.carry.classList.remove('shake')); } },
      upgrade() { refresh(); }, outfit() { refresh(); },
      rate(e) {
        const st = S(), who = st.joy.last[0]; joy(); if (st.joy.n === 1) { pop(el.joy, 1.3, 460); return toast(st.served > 3 ? 'Customers now tell you how they feel. The face beside the star shows it.' : `Your first customer left ${{ glad: 'glad', fine: 'content', fed: 'fed up', cross: 'cross' }[e.mood]}. The face beside the star shows how they all feel.`, e.mood); }
        pop(el.joy, 1.09, 240); if ((e.mood === 'fed' || e.mood === 'cross') && st.time - moanAt >= 60) moan = { msg: `The ${who ? who.species : 'customer'} left ${e.mood === 'fed' ? 'fed up' : 'cross'}. ${goods(MOAN[e.why], e.item)}`, ic: e.mood, t: 6 };
      },
      night(e) { if (e.on) toast('Night falls. Fewer customers until morning.', 'moon'); else toast('Morning. The first customers are on their way.', 'sun'); },
      finale() { if (!finaleDone) finaleAt = after(13, finale); }, // the lead calls ui.finale() once the beam is sweeping; this is only a safety net
    };
    for (const k in on) sim.on(k, e => { if (ui.started) on[k](e || {}); });

    const ui = {
      started: false,
      get busy() { return !!open; },           // a card is up and the game should hold still
      get ledger() { return !!book; },
      ready() { if (!play || ui.started) return; const s = !!settings.hasSave; play.disabled = false; text(play, s ? 'Carry on' : 'Play'); if (again) again.hidden = !s; },
      update(dt) {
        if (!ui.started) return; for (let i = later.length - 1; i >= 0; i--) if ((later[i].t -= dt) <= 0) { const o = later.splice(i, 1)[0]; o.fn(); }
        money(dt); reputation(); joy(); goal(dt); ferry(dt); boost(); carry(dt); labels(dt); chatter(dt); serve(dt); grumbles(dt); pose(dt);
        for (let i = toasts.length - 1; i >= 0; i--) if ((toasts[i].t -= dt) <= 0) drop(toasts[i]);
        if ((bookT -= dt) <= 0) { bookT = .22; refresh(); }
      },
      float, say, toast, postcard: p => postcard(p), offline, finale, pointer: point,
      openLedger: k => { if (!book) openLedger(k); else if (k) pickTab(k); }, closeLedger, openJoy: joyPanel, pause: pausePanel, close: () => { if (open) shut(); },
      // the back button on Android: closes what is open, then pauses. false: nothing left to close, so the app may step aside
      back() { if (!ui.started) return false; if (open) { if (open.node.classList.contains('settings')) return false; const b = open.node.querySelector('.btn-red'); if (b) b.click(); else shut(); return true; } if (book) closeLedger(); else pausePanel(); return true; },
    };
    return ui;
  };
})();
