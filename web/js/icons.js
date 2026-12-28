/* Salt & Solder: painted icons. Flat shapes cut from plywood: one main colour, a darker lower lip, a few small parts.
   SS.icons.svg(name) -> a standalone 64x64 svg string, safe to put in HTML or to rasterise into a canvas. */
(function () {
  const SS = globalThis.SS = globalThis.SS || {};
  const C = Object.assign({
    seaDeep: '#0d5566', sea: '#17808c', seaLight: '#4fb5b0', foam: '#eaf6ee', plank: '#e3b27a', plankMid: '#cf9660', plankDark: '#94603e', bark: '#6b442f',
    red: '#dc4430', yellow: '#f5b935', navy: '#22375a', cream: '#fff4de', coral: '#f58a70', mint: '#9fdabf', sky: '#93cfe4', white: '#fffdf7', ink: '#16323d', brass: '#d9a441', rock: '#7d8794', moss: '#7fa867',
  }, SS.palette);

  // --- tiny shape kit
  const n = v => +v.toFixed(2);
  const r = (x, y, w, h, q, f, e = '') => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${q}" fill="${f}" ${e}/>`;
  const c = (x, y, q, f, e = '') => `<circle cx="${x}" cy="${y}" r="${q}" fill="${f}" ${e}/>`;
  const el = (x, y, a, b, f, e = '') => `<ellipse cx="${x}" cy="${y}" rx="${a}" ry="${b}" fill="${f}" ${e}/>`;
  const p = (d, f, e = '') => `<path d="${d}" fill="${f}" ${e}/>`;
  const s = (d, f, w, e = '') => `<path d="${d}" fill="none" stroke="${f}" stroke-width="${w}" ${e.includes('linecap') ? '' : 'stroke-linecap="round" '}stroke-linejoin="round" ${e}/>`; // never set an attribute twice: icons are also loaded as images, which must be valid XML
  const g = (t, ...b) => `<g transform="${t}">${b.join('')}</g>`;
  const SH = 'fill-opacity=".22"';
  // box with a plywood lip of thickness t along its lower edge
  const box = (x, y, w, h, q, f, t = 4) => r(x, y, w, h, q, f) + p(`M${x} ${y + h - q - t}v${t}a${q} ${q} 0 0 0 ${q} ${q}h${w - 2 * q}a${q} ${q} 0 0 0 ${q} ${-q}v${-t}a${q} ${q} 0 0 1 ${-q} ${q}h${-(w - 2 * q)}a${q} ${q} 0 0 1 ${-q} ${-q}z`, C.ink, SH);
  // any outline as a slab: dark copy below, clean copy above. j = corner rounding
  const ply = (d, f, t = 4, j = 0) => { const k = j ? `stroke-width="${j}" stroke-linejoin="round"` : ''; return p(d, f, j ? `${k} stroke="${f}" fill-rule="evenodd"` : 'fill-rule="evenodd"') + `<g opacity=".22">${p(d, C.ink, j ? `${k} stroke="${C.ink}" fill-rule="evenodd"` : 'fill-rule="evenodd"')}</g>` + p(d, f, `transform="translate(0 ${-t})" fill-rule="evenodd" ${j ? `${k} stroke="${f}"` : ''}`); };
  const disc = (x, y, q, f, t = 4) => c(x, y, q, f) + c(x, y, q, C.ink, SH) + c(x, y - t, q, f);
  const spark = (x, y, R, f) => { const q = R * .24; return p(`M${n(x)} ${n(y - R)}Q${n(x + q)} ${n(y - q)} ${n(x + R)} ${n(y)}Q${n(x + q)} ${n(y + q)} ${n(x)} ${n(y + R)}Q${n(x - q)} ${n(y + q)} ${n(x - R)} ${n(y)}Q${n(x - q)} ${n(y - q)} ${n(x)} ${n(y - R)}z`, f, `stroke="${f}" stroke-width="2" stroke-linejoin="round"`); };
  const cog = (x, y, k, R, q, hole) => { let d = ''; for (let i = 0; i < k; i++) { const a = i / k * Math.PI * 2, w = Math.PI / k; [[q, -w * .66], [R, -w * .44], [R, w * .44], [q, w * .66]].forEach(([m, o], j) => { d += (i || j ? 'L' : 'M') + n(x + Math.sin(a + o) * m) + ' ' + n(y - Math.cos(a + o) * m); }); } return d + 'z' + (hole ? `M${x + hole} ${y}a${hole} ${hole} 0 1 0 ${-2 * hole} 0a${hole} ${hole} 0 1 0 ${2 * hole} 0z` : ''); };
  const starD = (x, y, R, q) => { let d = ''; for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5, m = i % 2 ? q : R; d += (i ? 'L' : 'M') + n(x + Math.sin(a) * m) + ' ' + n(y - Math.cos(a) * m); } return d + 'z'; };
  const waves = (y, x0, k, w, f, bottom = 60) => { let d = `M${x0} ${y}`; for (let i = 0; i < k; i++) d += `a${w / 2} ${w / 2.2} 0 0 1 ${w} 0`; return p(d + `V${bottom - 5}a5 5 0 0 1-5 5H${x0 + 5}a5 5 0 0 1-5-5z`, f); };
  const coin = (x, y, R) => { const k = R / 27; return c(x, y + 4 * k, R, C.brass) + c(x, y, R, C.yellow) + c(x, y, n(R * .74), C.brass, 'fill-opacity=".45"') + g(`translate(${x} ${y}) scale(${n(k)})`, `<circle cx="0" cy="-11.5" r="3.6" fill="none" stroke="${C.plankDark}" stroke-width="4"/>`, s('M0-7V12M-7-3H7M-12.500 3C-11.500 9-6 12.500 0 12.500S11.500 9 12.500 3', C.plankDark, 4.6)); };
  const boot = (f, band) => p('M17 9a4 4 0 0 1 4-4h13a4 4 0 0 1 4 4v23c0 4 3 5.500 8 6.500 8 1.500 12 6 12 13.500v2H17z', f) + r(15, 5, 25, 9, 4, band) + r(14, 50, 46, 9, 4.500, C.ink);
  const crate = (x, y, w, f, b) => box(x, y, w, w, 4, f, 4) + r(x, y + w * .38, w, w * .2, 0, b);
  const bird = (body, cap, apron) => p('M32 6C45 6 51 17 51 32v22a5 5 0 0 1-5 5H18a5 5 0 0 1-5-5V32C13 17 19 6 32 6z', body) + el(32, 27, 12.500, 11, C.cream) + p('M13 41h38v13a5 5 0 0 1-5 5H18a5 5 0 0 1-5-5z', apron) + c(26, 24, 2.800, C.ink) + c(38, 24, 2.800, C.ink) + p('M26.500 29.500h11l-5.500 7z', C.coral, `stroke="${C.coral}" stroke-width="2.500" stroke-linejoin="round"`) + (cap ? p('M16 17C17 8 24 4 32 4s15 4 16 13z', cap) + r(13, 14, 38, 6, 3, cap) + r(13, 17, 38, 3, 1.500, C.ink, SH) : '');
  const till = () => r(27, 18, 7, 12, 0, C.seaDeep) + box(20, 7, 26, 15, 4, C.ink, 0) + r(24, 11, 18, 7, 2, C.mint) + p('M14 26h38l6 18H8z', C.seaLight, `stroke="${C.seaLight}" stroke-width="5" stroke-linejoin="round"`) + [18, 27.500, 37, 46.500].map((x, i) => c(x, 32, 3, i === 3 ? C.red : C.cream)).join('') + [16, 27, 37.500, 48].map(x => c(x, 40, 3, C.cream)).join('') + box(5, 44, 54, 15, 5, C.sea, 4) + r(25, 48, 14, 4, 2, C.cream);

  const I = {
    // things you carry
    salvage: () => s('M44 26V13a6 6 0 0 1 12 0v3', C.coral, 6) + p(cog(23, 21, 8, 19, 13.5, 5), C.rock, `fill-rule="evenodd" stroke="${C.rock}" stroke-width="3" stroke-linejoin="round"`) + p('M7 32l9-5 8 6 9-8 8 7 8-6 8 5v22a5 5 0 0 1-5 5H12a5 5 0 0 1-5-5z', C.plankMid, `stroke="${C.plankMid}" stroke-width="3" stroke-linejoin="round"`) + r(6, 44, 52, 4.5, 0, C.plankDark) + p('M5.5 52v2a6 6 0 0 0 6 6h41a6 6 0 0 0 6-6v-2a5 5 0 0 1-5 4H11a5 5 0 0 1-5.500-4z', C.ink, SH) + s('M45 29c-6 5 3 8-1 13s2 7 0 11', C.moss, 6.500),
    radio: () => s('M45 18 55 6', C.ink, 4) + c(55, 6, 4, C.coral) + s('M16 18v-3a4 4 0 0 1 4-4h13a4 4 0 0 1 4 4v3', C.ink, 4.500) + box(4, 17, 56, 41, 10, C.red, 5) + r(10, 23, 44, 24, 6, C.cream) + c(23, 35, 9, C.ink) + c(23, 35, 3.500, C.coral) + r(37, 27.500, 13, 5.500, 2.700, C.sea) + c(40, 40, 3.200, C.ink) + c(48, 40, 3.200, C.ink),
    lamp: () => s('M16 32C10 0 54 0 48 32', C.navy, 4.500) + r(25, 7, 14, 10, 3, C.sea) + p('M20 21h24c8 8 8 19 1 27H19c-7-8-7-19 1-27z', C.yellow) + p('M32 25c8 8 7.500 18 0 18s-8-10 0-18z', C.red) + r(16, 15, 32, 9, 4.500, C.sea) + box(13, 45, 38, 14, 5.500, C.sea, 4),
    camera: () => s('M20 15C20 5 44 5 44 15', C.bark, 4.500) + box(7, 13, 50, 45, 8, C.navy, 5) + r(7, 24, 50, 5, 0, C.coral) + c(32, 37, 15, C.cream) + c(32, 37, 11, C.ink) + c(32, 37, 6.500, C.seaLight) + c(29.500, 34.500, 2.400, C.white) + c(48, 18.500, 3, C.red),
    gram: () => s('M57 50h5v-6', C.ink, 4) + p('M17 45C28 33 33 20 33 5l26 26C45 31 33 36 26 46z', C.coral, `stroke="${C.coral}" stroke-width="3" stroke-linejoin="round"`) + el(46, 18, 18, 9, C.red, 'transform="rotate(45 46 18)"') + el(47, 17, 9, 4.200, C.bark, 'transform="rotate(45 47 17)"') + el(28, 43, 20, 4.500, C.ink) + box(4, 43, 52, 16, 5, C.plankDark, 4),
    telly: () => s('M32 15 20 5M32 15 44 5', C.ink, 4.500) + r(13, 50, 9, 10, 3.500, C.bark) + r(42, 50, 9, 10, 3.500, C.bark) + box(4, 13, 56, 42, 11, C.seaLight, 5) + r(10, 19, 33, 27, 8, C.ink) + p('M14 39c5-9 9-9 12-4s7 3 13-6v7a6 6 0 0 1-6 6H20a6 6 0 0 1-6-3z', C.sky) + c(21, 27, 3.500, C.coral) + c(51.500, 26, 3.700, C.red) + c(51.500, 37, 3.700, C.cream),
    robot: () => s('M50 43h6', C.brass, 4.500) + c(58, 38.500, 4, C.brass) + c(58, 47.500, 4, C.brass) + s('M31 10V6', C.ink, 4) + c(31, 5.500, 3.800, C.red) + r(4, 35, 8, 16, 4, C.rock) + r(15, 52, 12, 8, 3.500, C.navy) + r(35, 52, 12, 8, 3.500, C.navy) + box(13, 10, 36, 23, 8, C.sky, 3) + c(23.500, 20.500, 5, C.ink) + c(38.500, 20.500, 5, C.ink) + c(24.800, 19.200, 1.700, C.white) + c(39.800, 19.200, 1.700, C.white) + box(11, 34, 40, 22, 7, C.red, 4) + r(18, 39, 26, 8, 4, C.cream) + c(24, 43, 2.300, C.sea) + c(31, 43, 2.300, C.ink) + c(38, 43, 2.300, C.sea),
    bag: () => s('M22 22C22 4 42 4 42 22', C.bark, 5) + box(10, 19, 44, 40, 7, C.coral, 5) + r(10, 30, 44, 11, 0, C.cream) + p('M32 40.500c-5-3-7-5-7-7.500 0-3.500 5-4.500 7-1 2-3.500 7-2.500 7 1 0 2.500-2 4.500-7 7.500z', C.red),
    coin: () => coin(32, 30, 27),

    // moods, state, buttons
    heart: () => ply('M32 58C11 44 5 35 5 24 5 14 12 9 19 9c6 0 11 3 13 9 2-6 7-9 13-9 7 0 14 5 14 15 0 11-6 20-27 34z', C.red, 4) + el(18, 18, 5, 3.600, C.coral, 'transform="rotate(-35 18 18)"'),
    sad: () => disc(32, 34, 26, C.sky) + c(23, 26, 3.800, C.ink) + c(41, 26, 3.800, C.ink) + s('M22 43c5-7 15-7 20 0', C.ink, 5) + p('M46 31c5 6 5 11 0 11s-5-5 0-11z', C.sea, `stroke="${C.sea}" stroke-width="2" stroke-linejoin="round"`),
    // how a customer feels, happiest first
    glad: () => disc(32, 34, 27, '#5dbb87') + s('M17 27c2-5 9-5 11 0M36 27c2-5 9-5 11 0', C.ink, 4.500) + p('M17 36h30c0 10-6 16-15 16s-15-6-15-16z', C.ink) + p('M22 36h20v2.500a2.500 2.500 0 0 1-2.500 2.500h-15A2.500 2.500 0 0 1 22 38.500z', C.white),
    fine: () => disc(32, 34, 27, C.yellow) + c(22.500, 26, 4, C.ink) + c(41.500, 26, 4, C.ink) + s('M20 38c5 8 19 8 24 0', C.ink, 4.500),
    fed: () => disc(32, 34, 27, '#f2944c') + c(22.500, 28, 4, C.ink) + c(41.500, 28, 4, C.ink) + s('M16 19.500h11M37 19.500h11', C.ink, 4) + s('M21 43h22', C.ink, 4.500),
    cross: () => disc(32, 34, 27, C.red) + c(22.500, 30, 4, C.ink) + c(41.500, 30, 4, C.ink) + s('M14 18l13 6.500M50 18l-13 6.500', C.ink, 4.500) + s('M20 47c5-9 19-9 24 0', C.ink, 4.500),
    clock: () => disc(32, 34, 27, C.sea) + c(32, 30, 20, C.cream) + s('M32 18v12l8 6', C.ink, 5.500) + c(32, 30, 3.600, C.red),
    ferry: () => r(35, 7, 11, 18, 2.500, C.navy) + r(35, 12, 11, 5, 0, C.coral) + r(11, 23, 40, 18, 4.500, C.plank) + [17, 28, 39].map(x => r(x, 28, 7, 6.500, 2, C.navy)).join('') + p('M4 37h56l-8 17a5 5 0 0 1-4.500 3h-31A5 5 0 0 1 12 54z', C.red, `stroke="${C.red}" stroke-width="3" stroke-linejoin="round"`) + p('M8 47h48l-4 7a5 5 0 0 1-4.500 3h-31A5 5 0 0 1 12 54z', C.ink, SH),
    star: () => ply(starD(32, 36, 25, 12.500), C.sea, 4, 7),
    gear: () => ply(cog(32, 34, 8, 25, 17.500, 9), C.ink, 4, 4),
    pause: () => box(12, 9, 15, 46, 5, C.ink, 0) + box(37, 9, 15, 46, 5, C.ink, 0),
    close: () => s('M15 15 49 49M49 15 15 49', C.ink, 12),
    arrow: () => ply('M6 28h24V14L57 35 30 56V42H6z', C.red, 4, 5),
    play: () => p('M18 12 52 32 18 52z', C.white, `stroke="${C.white}" stroke-width="8" stroke-linejoin="round"`),
    tick: () => s('M12 34 26 48 52 17', C.sea, 11),
    lock: () => s('M20 30v-9a12 12 0 0 1 24 0v9', C.ink, 6.500) + box(10, 27, 44, 32, 8, C.rock, 5) + c(32, 39, 5, C.ink) + r(29.500, 39, 5, 11, 2.500, C.ink),
    reset: () => s('M50 22A21 21 0 1 0 53 36', C.ink, 7.500) + p('M54 8v18H36z', C.ink, `stroke="${C.ink}" stroke-width="4" stroke-linejoin="round"`),
    ledger: () => box(9, 5, 47, 54, 7, C.sea, 5) + r(9, 5, 11, 54, 5.500, C.seaDeep) + r(27, 14, 21, 14, 3.500, C.cream) + s('M31 21h13', C.ink, 3.500) + p('M40 40h9v20l-4.500-4-4.500 4z', C.red),
    outfit: () => s('M32 17v-3.500a5 5 0 1 0-5-5', C.ink, 4) + ply('M23 18 7 27l5 12.500 8-3.500v24h24V36l8 3.500L57 27l-16-9c-2 4-5 5.500-9 5.500S25 22 23 18z', C.navy, 0, 3) + r(20, 33, 24, 4.500, 0, C.cream) + r(20, 42, 24, 4.500, 0, C.cream) + r(20, 51, 24, 4.500, 0, C.cream) + p('M22 17l10 8 10-8 3 2-6 14-7-6-7 6-6-14z', C.red),
    letters: () => g('rotate(-10 32 32)', r(6, 12, 50, 36, 5, C.coral)) + g('rotate(5 32 34)', r(6, 18, 52, 36, 5, C.plank) + r(6, 16, 52, 34, 5, C.cream) + r(43, 21, 10, 12, 2, C.red) + s('M13 25h18M13 33h22M13 41h14', C.sea, 3.600)),

    // upgrades
    pack: () => box(9, 41, 46, 18, 5, C.plankMid, 4) + r(28, 41, 8, 18, 0, C.plankDark) + box(14, 23, 36, 18, 5, C.sea, 4) + r(28.500, 23, 7, 18, 0, C.seaLight) + box(19, 5, 26, 18, 5, C.red, 4) + r(29, 5, 6, 18, 0, C.coral),
    boots: () => g('translate(-9 -2)', boot(C.red, C.red), p('M17 5h21v27c0 4 3 5.500 8 6.500 8 1.500 12 6 12 13.500v7H17z', C.ink, 'fill-opacity=".38"')) + g('translate(1 0)', boot(C.red, C.coral)),
    crewBoots: () => s('M3 18h12M1 31h13M3 44h9', C.seaLight, 5.500) + g('translate(5 0)', boot(C.navy, C.sky)),
    polish: () => spark(43, 17, 15, C.yellow) + spark(20, 18, 8, C.yellow) + r(6, 37, 52, 22, 8, C.red) + p('M6 47v4a8 8 0 0 0 8 8h36a8 8 0 0 0 8-8v-4a8 8 0 0 1-8 8H14a8 8 0 0 1-8-8z', C.ink, SH) + el(32, 38, 26, 9, C.coral) + el(32, 38, 19, 5.600, C.cream),
    solder: () => g('rotate(42 32 32)', r(24.500, -2, 15, 31, 7.500, C.red), r(33, -2, 6.500, 31, 3.200, C.ink, SH), r(22.500, 25, 19, 7, 3.500, C.ink), r(28, 31, 8, 17, 1, C.rock), p('M28 47h8l-4 9z', C.ink, `stroke="${C.ink}" stroke-width="1.500" stroke-linejoin="round"`)) + spark(13, 50, 12, C.yellow) + s('M30 58c8 2 8-8 15-7s5 8 13 6', C.rock, 4.500),
    shelf: () => box(15, 12, 14, 16, 3, C.red, 3) + box(34, 9, 15, 19, 3, C.sea, 3) + box(14, 36, 17, 15, 3, C.navy, 3) + c(42, 43.500, 7.500, C.coral) + r(5, 26, 54, 8, 3, C.plankMid) + r(5, 50, 54, 8, 3, C.plankMid) + r(5, 4, 8, 57, 3.500, C.plankDark) + r(51, 4, 8, 57, 3.500, C.plankDark),
    tide: () => g('rotate(-11 33 20)', crate(20, 5, 26, C.plankMid, C.plankDark)) + waves(36, 3, 3, 19.300, C.seaLight, 60) + `<path d="M3 49a7 6.500 0 0 1 9.700 0 9.700 8.600 0 0 1 19.300 0 9.700 8.600 0 0 1 19.300 0 7 6.500 0 0 1 9.700 0v6a5 5 0 0 1-5 5H8a5 5 0 0 1-5-5z" fill="${C.sea}"/>`,
    lemonade: () => s('M35 22 42 4h9', C.red, 4.500) + p('M13 17h36l-4.500 38a5 5 0 0 1-5 4.500h-17a5 5 0 0 1-5-4.500z', C.sky, `stroke="${C.sky}" stroke-width="3" stroke-linejoin="round"`) + p('M15 27h32l-3.500 27a4 4 0 0 1-4 3.500h-17a4 4 0 0 1-4-3.500z', C.yellow) + r(21, 32, 10, 10, 2.500, C.white, 'fill-opacity=".75" transform="rotate(-12 26 37)"') + r(31, 41, 9, 9, 2.500, C.white, 'fill-opacity=".75" transform="rotate(14 35 45)"') + c(15, 18, 12, C.yellow) + c(15, 18, 9, C.cream) + s('M15 10v16M8 14l14 8M22 14 8 22', C.yellow, 2.600),
    paint: () => s('M14 26C12 2 52 2 50 26', C.ink, 4) + p('M11 23h42l-4 32a4.500 4.500 0 0 1-4.500 4h-25a4.500 4.500 0 0 1-4.500-4z', C.sky) + p('M50 45l-1 10a4.500 4.500 0 0 1-4.500 4h-25a4.500 4.500 0 0 1-4.500-4l-1-10 1 4a4.500 4.500 0 0 0 4.500 4h25a4.500 4.500 0 0 0 4.500-4z', C.ink, SH) + p('M7 22a4 4 0 0 1 4-4h42a4 4 0 0 1 4 4v4c0 5-7 5-7 0 0-3-5-3-5 0v13c0 6-9 6-9 0V31c0-3.500-6-3.500-6 0v2c0 5.500-8.500 5.500-8.500 0v-5c0-3-5.500-3-5.500 0 0 4-9 4-9-2z', C.red),
    crewPack: () => [1, -1].map(k => g(k > 0 ? '' : 'translate(64 0) scale(-1 1)', s('M20 40 7 15M20 45 6 29M20 49 9 42', C.navy, 8.500))).join('') + box(17, 20, 30, 34, 5, C.plankMid, 5) + r(28, 20, 8, 34, 0, C.plankDark),
    quickTill: () => s('M3 20h9M2 31h6', C.coral, 5) + g('translate(8 4) scale(.92)', till()),
    crewShift: () => I.clock() + c(50, 48, 11, C.white) + c(50, 48, 9.500, C.red) + s('M50 43.500v9M45.500 48h9', C.white, 3.500),
    recall: () => g('translate(-7 0)', bird(C.rock, C.red, C.navy)) + c(48, 46, 15.500, C.white) + c(48, 46, 13, C.sea) + s('M48 38.500v8l5.500 3.500', C.white, 4),
    till: () => till(),

    // boosts, building, world
    pay: () => coin(43, 20, 18) + coin(23, 38, 20),
    feet: () => s('M5 24h33a9 9 0 1 0-9-9', C.sea, 7) + s('M4 37h46a8 8 0 1 1-8 8', C.seaLight, 7) + s('M12 50h14a5 5 0 1 1-5 5', C.coral, 6),
    bench: () => spark(33, 16, 14.500, C.yellow) + spark(15, 23, 6.500, C.coral) + spark(51, 24, 6.500, C.coral) + r(9, 40, 9, 21, 3.500, C.plankDark) + r(46, 40, 9, 21, 3.500, C.plankDark) + r(13, 48, 38, 6, 0, C.plankDark) + box(3, 33, 58, 12, 5, C.plankMid, 4),
    coins: () => coin(49, 47, 12) + p('M17 25C5 33 3 59 20 59h20c17 0 15-26 3-34z', C.coral) + p('M6 46c1 7 5 13 14 13h20c9 0 13-6 14-13-2 5-6 8-14 8H20c-8 0-12-3-14-8z', C.ink, SH) + r(13, 18, 34, 9, 4.500, C.red) + c(26, 13, 4.800, C.red) + c(34, 13, 4.800, C.red) + coin(50, 48, 11),
    hire: () => g('translate(-6 0)', bird(C.rock, C.red, C.navy)) + c(50, 48, 13, C.white) + c(50, 48, 11, C.sea) + s('M50 42.500v11M44.500 48h11', C.white, 4),
    crew: () => bird(C.rock, C.red, C.navy),
    pim: () => p('M29 5c14 0 21 10 21 24 0 6-1 10-1 15v16H11a5 5 0 0 1-5-5C5 42 4 34 5 27 7 13 16 5 29 5z', C.ink) + p('M16 47h33v13H16z', C.yellow) + el(28, 29, 14, 15, C.white) + p('M37 15c10-1 21 8 25 20-7 6-17 9-25 9z', C.red, `stroke="${C.red}" stroke-width="2" stroke-linejoin="round"`) + p('M45 16.500 50 20c3 6 3 13 1 20l-6 2.500z', C.yellow) + p('M36 14l6 1c3 8 3 20 0 28.500L36 45z', C.sky) + c(28, 26, 3.600, C.ink) + p('M17 24c4-7 9-9 15-8-6 1-10 4-15 8z', C.ink),
    shop: () => r(9, 26, 46, 33, 4, C.plankMid) + r(9, 53, 46, 6, 3, C.plankDark) + r(15, 36, 15, 13, 3, C.sky) + r(37, 36, 12, 23, 3, C.bark) + p('M8 8h48l5 16H3z', C.red, `stroke="${C.red}" stroke-width="3" stroke-linejoin="round"`) + p('M19 7h9v18h-13zM36 7h9l4 18H36z', C.cream) + [8.500, 20.200, 32, 43.800, 55.500].map((x, i) => p(`M${x - 6} 24h12v3a6 6 0 0 1-12 0z`, i % 2 ? C.cream : C.red)).join(''),
    zone: () => s('M18 33V6', C.bark, 5) + p('M20 7l24 7-24 9z', C.red, `stroke="${C.red}" stroke-width="3" stroke-linejoin="round"`) + r(10, 36, 8, 20, 2, C.plankDark) + r(46, 36, 8, 20, 2, C.plankDark) + box(3, 29, 58, 13, 4.500, C.plankMid, 4) + r(20, 29, 3, 9, 0, C.plankDark) + r(41, 29, 3, 9, 0, C.plankDark) + `<path d="M3 53a7 6.500 0 0 1 9.700 0 9.700 8.600 0 0 1 19.300 0 9.700 8.600 0 0 1 19.300 0 7 6.500 0 0 1 9.700 0v3a5 5 0 0 1-5 5H8a5 5 0 0 1-5-5z" fill="${C.sea}"/>`,
    tube: () => s('M15 56V28a17 17 0 0 1 34 0v6', C.sky, 15, 'stroke-linecap="butt"') + s('M11.500 52V28a20 20 0 0 1 9-17', C.white, 3) + r(5, 46, 20, 7, 3, C.navy) + r(39, 27, 20, 7, 3, C.navy) + r(5, 55, 20, 6, 3, C.navy) + coin(49, 48, 11) + c(15, 34, 5, C.yellow) + c(27.500, 12.500, 5, C.yellow),
    beacon: () => p('M22 17 3 8v19zM42 17l19-9v19z', C.yellow, `stroke="${C.yellow}" stroke-width="3" stroke-linejoin="round"`) + p('M22 13 32 4l10 9z', C.navy, `stroke="${C.navy}" stroke-width="3" stroke-linejoin="round"`) + r(24, 13, 16, 12, 2, C.yellow) + p('M23 26h18l4 31H19z', C.red) + p('M22 35h20l1.100 8.500H20.900z', C.cream) + r(18, 23, 28, 6, 3, C.navy) + box(11, 53, 42, 8, 4, C.rock, 3),
    bottle: () => g('rotate(38 32 32)', r(26.500, -3, 11, 9, 2.500, C.plankMid), p('M26 5h12v8c0 4 9 7 9 16v24a7 7 0 0 1-7 7H24a7 7 0 0 1-7-7V29c0-9 9-12 9-16z', C.seaLight), r(24, 26, 16, 28, 3.500, C.cream), r(24, 36, 16, 7, 0, C.red), p('M41 23c4 3 6 5 6 9v21a7 7 0 0 1-7 7h-3c4-1 5-3 5-7V33c0-4 0-7-1-10z', C.ink, SH), r(24.500, 4, 15, 6, 3, C.sea)),
    play: () => p('M20 13.500a5 5 0 0 1 7.600-4.300l24 15.700a8.500 8.500 0 0 1 0 14.200l-24 15.700a5 5 0 0 1-7.600-4.300z', C.white),
    moon: () => disc(32, 34, 27, C.navy) + p('M36 11A20 20 0 1 0 51 38 16.500 16.500 0 0 1 36 11z', C.yellow) + c(45, 19, 2.600, C.cream) + c(51, 27, 1.800, C.cream),
    sun: () => disc(32, 34, 27, C.sea) + p('M6.200 38A27 27 0 1 1 57.800 38z', C.sky) + p('M19 38a13 13 0 0 1 26 0z', C.yellow) + s('M14.4 32.3L11.1 31.2M21.1 23L19.1 20.2M32 19.5L32 16M42.9 23L44.9 20.2M49.6 32.3L52.9 31.2', C.yellow, 4) + s('M21 45h22M27 51h10', C.seaLight, 3.200),
    music: () => p('M21 13 53 6v11l-32 7z', C.ink, `stroke="${C.ink}" stroke-width="4" stroke-linejoin="round"`) + s('M22 16v32M52 9v31', C.ink, 5.500) + el(15.500, 49, 9.500, 7.500, C.sea, 'transform="rotate(-18 15.500 49)"') + el(45.500, 41, 9.500, 7.500, C.sea, 'transform="rotate(-18 45.500 41)"'),
    sound: () => p('M7 25h10l15-12v38L17 39H7z', C.ink, `stroke="${C.ink}" stroke-width="6" stroke-linejoin="round"`) + s('M43 24c4 5 4 11 0 16', C.sea, 6) + s('M51 16c9 9 9 23 0 32', C.seaLight, 6),
    bin: () => p('M13 21h38l-4 34a5 5 0 0 1-5 4.500H22A5 5 0 0 1 17 55z', C.sea) + p('M23.500 28h5v25h-3zM35.500 28h5l-2 25h-3z', C.seaDeep) + r(25, 5, 14, 11, 5, C.seaDeep) + r(29, 9, 6, 6, 2, C.seaLight) + box(7, 12, 50, 12, 6, C.seaDeep, 0),
  };
  const fallback = () => g('translate(16 16) scale(.5)', ply(starD(32, 36, 25, 12.500), C.sea, 4, 7));

  const cache = {};
  SS.icons = {
    names: Object.keys(I),
    has: name => Object.prototype.hasOwnProperty.call(I, name),
    svg(name) {
      if (cache[name]) return cache[name];
      const body = (SS.icons.has(name) ? I[name] : fallback)().replace(/\s+\/>/g, '/>').replace(/(\.\d*?[1-9])0+(?=[^\d])/g, '$1');
      return cache[name] = `<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64">${body}</svg>`;
    },
    // handy for Image() and CSS: a data url of the same drawing, optionally at another pixel size
    url: (name, size) => 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(size ? SS.icons.svg(name).replace('width="64" height="64"', `width="${size}" height="${size}"`) : SS.icons.svg(name)),
  };
})();
