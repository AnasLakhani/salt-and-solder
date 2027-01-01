/* The road, wheels and landscape share one coordinate system.
   s counts metres down the centre line. Positive lateral offsets are to the right. */
(() => {
  const Rally = globalThis.Rally = globalThis.Rally || {};
  const { sin, cos, abs, max, min } = Math;
  const length = 970;
  const clamp = (x, l, h) => min(h, max(l, x));
  function ease(a, b, s) {
    const u = clamp((s - a) / (b - a), 0, 1);
    return u * u * (3 - 2 * u);
  }
  const span = (s, a, b, blend) => ease(a - blend, a, s) * ease(b + blend, b, s);
  const pools = [[-25, 32], [200, 247], [520, 625], [750, 840], [895, 940]];
  const jumps = [103, 215, 377, 533, 772, 908];
  const pond = s => pools.reduce((v, [a,b]) => max(v, span(s, a, b, 9)), 0);
  const bamboo = s => span(s, 460, 827, 38);
  const chute = s => max(span(s, 467, 505, 9), span(s, 659, 747, 10), span(s, 805, 830, 6));
  const width = s => 3.8 - .63 * pond(s) - .48 * chute(s);
  const tunnel = [682, 724];
  const base = s => (.64 * sin(s / 19) + 1.1 * sin(s / 44) + 1.48) *
    (1 - pools.reduce((v, [a,b]) => max(v,span(s,a,b,22)),0));
  const deck = s => base(s) + .18 + .25 * pond(s) + .16 * chute(s);
  function ramp(s) {
    for (const j of jumps) if (s >= j - 8 && s <= j) return 1.36 * ((s - j + 8) / 8) ** 2;
    return 0;
  }
  const road = s => deck(s) + ramp(s);
  // Ease into the first bend. Integrate heading so forward speed stays even in turns.
  function angle(s) {
    return -ease(2, 28, s) * (.51 * sin(s / 23) + .21 * sin(s / 9) + .21 * sin(s / 52));
  }
  const spine = [{x:0, z:0}];
  for (let i = 0; i < length + 150; i++) {
    const a = angle(i + .5);
    spine.push({x: spine[i].x - sin(a), z: spine[i].z - cos(a)});
  }
  function point(s, side = 0) {
    const i = clamp(Math.floor(s), 0, spine.length - 2), u = s - i;
    const a = angle(s), d = abs(side);
    // Past the verge, gradually straighten the cross sections to prevent folded hills.
    const skew = a * (1 - ease(8, 52, d));
    const x = spine[i].x + (spine[i+1].x - spine[i].x) * u + cos(skew) * side;
    const z = spine[i].z + (spine[i+1].z - spine[i].z) * u - sin(skew) * side;
    const lake = pond(s) * ease(9.6 + .8 * sin(s * .3), 5.6, d);
    const rise = ease(3.5, 10, d) * (.66 + .32*sin(s*.43 + side) + .3*cos(s*.29 - side*.4))
      + ease(9, 38, d) * (5 + 2.7*sin(s*.12 + side*.25) + 1.5*cos(d*.37));
    const y = base(s) - 1.85 * lake + rise * (1 - lake);
    return {x, y, z, angle:a, road:road(s)};
  }
  Rally.route = { length, jumps, pond, bamboo, chute, width, base, deck, ramp, road, angle,
    point, tunnel, clamp, ease };
})();
