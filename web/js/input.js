/* Salt & Solder: walking. Arrow keys, WASD and a floating wooden thumb-stick, all feeding one vector.
   SS.createInput(el) -> { get() -> {x, y} (right and down positive, length 0..1), enabled, active, touch, reset(), destroy() } */
(function () {
  const SS = globalThis.SS = globalThis.SS || {};
  const R = 56, DEAD = 0.13, FULL = 0.82; // stick radius in px; dead zone and full-speed point as a share of it
  const KEYS = { ArrowLeft: 'l', ArrowRight: 'r', ArrowUp: 'u', ArrowDown: 'd', KeyA: 'l', KeyD: 'r', KeyW: 'u', KeyS: 'd' };
  const STICK = `<svg class="stick-base" viewBox="0 0 152 158" width="152" height="158" aria-hidden="true">
      <circle cx="76" cy="82" r="75" fill="#b98552"/><circle cx="76" cy="79" r="75" fill="#efcf9f"/><circle cx="76" cy="76" r="75" fill="#fffdf7"/>
      <circle cx="76" cy="76" r="61" fill="#94603e"/><circle cx="76" cy="79" r="58" fill="#cf9660"/>
      <path d="M22 62h108M18 82h116M24 102h104" stroke="#b98552" stroke-width="3"/>
      <g fill="#17808c"><path d="M76 5l8 8H68zM76 147l8-8H68zM5 76l8-8v16zM147 76l-8-8v16z" stroke="#17808c" stroke-width="2.500" stroke-linejoin="round"/></g></svg>
    <svg class="stick-knob" viewBox="0 0 72 80" width="72" height="80" aria-hidden="true">
      <circle cx="36" cy="43" r="36" fill="#0d5566"/><circle cx="36" cy="36" r="36" fill="#17808c"/><circle cx="36" cy="36" r="23" fill="#4fb5b0"/><circle cx="36" cy="38.500" r="21" fill="#17808c"/></svg>`.replace(/\.500/g, '.5');

  SS.createInput = function (el) {
    el = el || document.body;
    const held = new Set(), out = { x: 0, y: 0 }, off = [];
    const on = (t, type, fn, o) => { t.addEventListener(type, fn, o); off.push(() => t.removeEventListener(type, fn, o)); };
    let enabled = true, pid = null, ox = 0, oy = 0, vx = 0, vy = 0, touch = false;

    const stick = document.createElement('div');
    stick.className = 'stick'; stick.setAttribute('aria-hidden', 'true'); stick.innerHTML = STICK;
    (document.getElementById('ui') || document.body).prepend(stick);
    const knob = stick.lastElementChild;
    const place = (kx, ky) => { stick.style.transform = `translate3d(${ox.toFixed(1)}px,${oy.toFixed(1)}px,0)`; knob.style.transform = `translate3d(${kx.toFixed(1)}px,${ky.toFixed(1)}px,0)`; };

    const release = () => {
      if (pid === null) return;
      const id = pid; pid = null; vx = vy = 0;
      stick.classList.remove('on'); knob.style.transform = 'translate3d(0,0,0)';
      try { el.releasePointerCapture(id); } catch (e) { /* already gone */ }
    };
    const down = e => {
      if (!enabled || (e.pointerType === 'mouse' && e.button !== 0)) return;
      if (pid !== null) { if (!e.isPrimary || e.pointerId === pid) return; release(); } // a fresh primary pointer means the old one was lost
      pid = e.pointerId; ox = e.clientX; oy = e.clientY; vx = vy = 0; touch = e.pointerType !== 'mouse';
      try { el.setPointerCapture(pid); } catch (err) { /* synthetic pointer */ }
      place(0, 0); stick.classList.add('on');
      const a = document.activeElement; if (a && a !== document.body && a.blur) a.blur(); // so Space never presses a HUD button mid-walk
    };
    const move = e => {
      if (e.pointerId !== pid) return;
      if (e.pointerType === 'mouse' && e.buttons === 0) return release();
      let dx = e.clientX - ox, dy = e.clientY - oy, d = Math.hypot(dx, dy);
      if (d > R) { ox += dx * (1 - R / d); oy += dy * (1 - R / d); dx *= R / d; dy *= R / d; d = R; } // the disc follows a long drag
      place(dx, dy);
      const t = d / R, m = t < DEAD ? 0 : Math.min(1, (t - DEAD) / (FULL - DEAD));
      vx = d ? dx / d * m : 0; vy = d ? dy / d * m : 0;
    };
    const up = e => { if (e.pointerId === pid) release(); };

    el.style.touchAction = 'none';
    on(el, 'pointerdown', down); on(el, 'pointermove', move); on(el, 'pointerup', up); on(el, 'pointercancel', up); on(el, 'lostpointercapture', up);
    on(window, 'pointerup', up); on(window, 'pointercancel', up);
    on(el, 'touchstart', e => { if (e.target === el && e.cancelable) e.preventDefault(); }, { passive: false }); // stops the iOS magnifier and double-tap zoom
    on(el, 'dragstart', e => e.preventDefault());

    const typing = t => !!t && t.nodeType === 1 && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));
    on(window, 'keydown', e => {
      const k = KEYS[e.code] || KEYS[e.key];
      if (!k || e.ctrlKey || e.metaKey || e.altKey || typing(e.target)) return;
      held.add(e.code || e.key); touch = false;
      if (enabled && /^Arrow/.test(e.key)) e.preventDefault();
    });
    on(window, 'keyup', e => { if (e.key === 'Meta') held.clear(); else held.delete(e.code || e.key); }); // macOS swallows keyups while Cmd is down
    const clear = () => { held.clear(); release(); };
    on(window, 'blur', clear); on(window, 'pagehide', clear); on(document, 'visibilitychange', () => { if (document.hidden) clear(); });

    return {
      get() {
        out.x = out.y = 0; if (!enabled) return out;
        let x = 0, y = 0;
        if (held.size) { let l = 0, r = 0, u = 0, d = 0; for (const c of held) { const k = KEYS[c]; if (k === 'l') l = 1; else if (k === 'r') r = 1; else if (k === 'u') u = 1; else d = 1; } x = r - l; y = d - u; if (x && y) { x *= Math.SQRT1_2; y *= Math.SQRT1_2; } }
        x += vx; y += vy; const m = Math.hypot(x, y); if (m > 1) { x /= m; y /= m; }
        out.x = x; out.y = y; return out;
      },
      get enabled() { return enabled; }, set enabled(v) { enabled = !!v; if (!enabled) release(); },
      get active() { return pid !== null; },
      get touch() { return touch; },
      reset: clear,
      destroy() { clear(); off.forEach(f => f()); stick.remove(); },
    };
  };
})();
