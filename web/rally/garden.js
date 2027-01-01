// The orchard and bamboo grove share one cutout atlas painted at startup.
// Layering sprays of leaves over solid boughs keeps the canopy airy at toy scale.
(function () {
  const Rally = window.Rally = window.Rally || {};
  const { sin, cos, PI } = Math, tau = PI * 2;
  const colour = hex => new THREE.Color(hex).convertSRGBToLinear();
  const palette = (...hex) => hex.map(colour);

  function atlas(random) {
    const canvas = document.createElement('canvas');
    canvas.width = 1024;
    canvas.height = 512;
    const ctx = canvas.getContext('2d');
    const tile = n => ctx.setTransform(1, 0, 0, 1, n % 4 * 256, (n >> 2) * 256);
    function oval(x, y, rx, ry, a, fill) {
      ctx.fillStyle = fill;
      ctx.beginPath();
      ctx.ellipse(x, y, rx, ry, a, 0, tau);
      ctx.fill();
    }
    function blade(x, y, dx, dy, bend, width, fill) {
      ctx.fillStyle = fill;
      ctx.beginPath();
      ctx.moveTo(x - width * .5, y);
      ctx.quadraticCurveTo(x + bend, y + dy * .62, x + dx, y + dy);
      ctx.quadraticCurveTo(x + bend + width, y + dy * .65, x + width * .5, y);
      ctx.fill();
    }
    function flower(x, y, r, tint) {
      for (let i = 0; i < 5; i++) {
        const a = tau * i / 5;
        oval(x + cos(a) * r, y + sin(a) * r, r, .74 * r, a, tint);
      }
      oval(x, y, r * .65, r * .65, 0, '#ffaf31');
    }
    // Dappled foliage. Each puff is painted from shadow towards light.
    for (let kind = 0; kind < 2; kind++) {
      tile(kind);
      const shade = kind ? ['#8d9e92', '#afc18b', '#dbe393', '#ffffc4', '#fffddd']
                         : ['#c47d9e', '#e198ad', '#ffbdc9', '#ffdfd8', '#fff8ee'];
      for (let i = 0; i < 70; i++) {
        const a = random() * tau, r = Math.sqrt(random()) * 89;
        const x = 128 + r * cos(a), y = 128 + r * sin(a);
        const level = Math.min(3, Math.floor((240 - y) / 78 + random()));
        oval(x, y, 20, 20, 0, shade[level]);
        for (let j = 0; j < 24; j++) {
          const b = random() * tau, d = random() * 23;
          oval(x + d * cos(b), y + d * sin(b), 5 + random() * 6, kind ? 4 : 7,
            b, shade[Math.min(4, level + (sin(b) < 0 ? 1 : 0))]);
        }
      }
      if (!kind) {
        for (let i = 0; i < 90; i++) {
          const a = random() * tau, r = Math.sqrt(random()) * 112;
          flower(128 + r * cos(a), 128 + r * sin(a), random() * 4 + 2, i % 3 ? '#fff8ec' : '#ffc7cc');
        }
      }
    }
    // Ferns and a spray of slender bamboo leaves.
    for (const n of [2, 3]) {
      tile(n);
      for (let i = 0; i < 13; i++) {
        const dx = (i % 2 ? 1 : -1) * (14 + random() * 91), y = n === 2 ? 247 : 121;
        const dy = n === 2 ? -random() * 128 - 84 : random() * 150 - 80;
        const arc = n === 2 ? 140 : 84;
        const tint = ['#6ba283', '#84b858', '#adcd5e', '#dbec73'][i % 4];
        for (let j = 2; j <= 17; j++) {
          const t = j / 17, x = 128 + dx * t, py = y + dy * t - arc * t * (1 - t);
          const span = (1.3 - t) * (n === 2 ? 20 : 35), a = Math.atan2(dy - arc + 2 * arc * t, dx);
          if (n === 2) {
            oval(x, py, 11, 1.8, a, tint);
            for (const k of [-1, 1]) oval(x, py + 3 * k, span, 4, a + .9 * k, tint);
          } else {
            oval(x, py, 8, 1.5, a, tint);
            if (j % 3 === 0) {
              const dir = j % 2 ? 1 : -1;
              const tx = dx * .39, ty = 15 + span * dir;
              blade(x, py, tx, ty, tx * .48, 7, tint);
              oval(x + tx * .38, py + ty * .4, 12, 3.4, Math.atan2(ty, tx), tint);
            }
          }
        }
      }
    }
    for (const n of [4, 5, 6]) {
      tile(n);
      const reed = n === 6;
      for (let i = 0; i < 86; i++) {
        const x = 55 + random() * 146, h = 45 + random() * (reed ? 143 : 125);
        const tint = ['#638840', '#8eb451', '#aac552', '#deea72'][i % 4];
        blade(x, 252, random() * 96 - 48, -h, random() * 44 - 22, 6 + random() * 6, tint);
      }
      if (n === 4) continue;
      for (let i = 0; i < (reed ? 6 : 13); i++) {
        const x = random() * 166 + 45, y = random() * 116 + 37, a = random() * .4 - .2;
        blade(x - 30 * a, 252, a * 30, y - 252, 20 * a, 3, '#719540');
        if (reed) oval(x, y, 5, 27, a, '#b96f36');
        else flower(x, y, random() * 6 + 6, i % 3 ? '#fffbee' : '#ffd048');
      }
    }
    // One long strip wraps each bamboo pole. The white margin paints solid bark and stone.
    tile(7);
    ctx.fillStyle = 'white';
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 10; i++) {
      const y = i * 25 + 2;
      ctx.fillStyle = '#a4af89';
      ctx.fillRect(0, y, 128, 1);
      ctx.fillStyle = '#fffdd4';
      ctx.fillRect(0, y + 1, 128, 1);
      ctx.fillStyle = '#c4ca96';
      ctx.fillRect(0, y + 2, 128, 1);
    }
    const map = new THREE.CanvasTexture(canvas);
    map.encoding = THREE.sRGBEncoding;
    return map;
  }

  Rally.createGarden = function (scene, route) {
    let seed = 492347;
    function random() {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    }
    const range = (a, b) => a + random() * (b - a);
    const pick = list => list[Math.floor(random() * list.length)];
    const bark = palette(0x6e4244, 0x875047, 0x724344);
    const blossom = palette(0xffbad5, 0xff9fbc, 0xffe3df, 0xffcbda, 0xffd6c2);
    const green = palette(0x83bd62, 0xadd052, 0x739e58, 0x8ec451, 0x4d925f);
    const culm = palette(0x6ca044, 0x69933c, 0x96c14e, 0x4c8546);
    const stone = palette(0x79908a, 0x8f9a8c, 0xa8a99a, 0x5c7971);
    const white = colour(0xffffff);
    const material = new THREE.MeshLambertMaterial({
      vertexColors: true, side: THREE.DoubleSide, map: atlas(random), alphaTest: .43
    });
    const chunks = [];
    const positions = [], normals = [], colors = [], uvs = [], indices = [];
    function vertex(x, y, z, nx, ny, nz, c, shade, u = .94, v = .25) {
      positions.push(x, y, z);
      normals.push(nx * 127, ny * 127, nz * 127);
      colors.push(c.r * shade * 255, c.g * shade * 255, c.b * shade * 255);
      uvs.push(u, v);
    }
    function quad(a, b, c, d) {
      indices.push(a, b, c, c, b, d);
    }
    function spray(tile, x, y, z, w, h, color, yaw, tilt = 0, rounded = false) {
      const start = positions.length / 3, flip = random() < .5 ? -1 : 1;
      const ax = w * .5 * cos(yaw), az = -w * .5 * sin(yaw);
      // Fold nearby sprays into shallow domes so the crowns keep their volume
      // as the camera drives underneath and past them.
      const steps = rounded ? 2 : 1;
      for (let row = 0; row <= steps; row++) {
        for (let col = 0; col <= steps; col++) {
          const k = row * 2 / steps - 1, j = col * 2 / steps - 1;
          const bend = rounded ? (.74 - j * j - k * k) * w * .19 : 0;
          vertex(x + j * ax + bend * sin(yaw), y + k * h * .5, z + j * az + k * tilt + bend * cos(yaw),
            j * .36, .78, .5, color, .78 + k * .22,
            ((tile % 4) + .5 + j * flip * .49) * .25, .75 - (tile >> 2) * .5 + k * .245);
          if (row && col) {
            const i = start + row * (steps + 1) + col;
            quad(i - steps - 2, i - steps - 1, i - 1, i);
          }
        }
      }
    }
    const up = new THREE.Vector3(0, 1, 0), normal = new THREE.Vector3(), q = new THREE.Quaternion();
    function limb(a, b, r1, r2, paint, sides = 5, pole = false) {
      const start = positions.length / 3;
      q.setFromUnitVectors(up, normal.subVectors(b, a).normalize());
      for (let j = 0; j < sides; j++) {
        const angle = tau * j / sides;
        normal.set(cos(angle), 0, sin(angle)).applyQuaternion(q);
        const { x, y, z } = normal;
        const u = pole ? .8 : .94;
        vertex(a.x + r1 * x, a.y + r1 * y, a.z + r1 * z, x, y, z, paint, pole ? .47 : .78, u, .495);
        vertex(b.x + r2 * x, b.y + r2 * y, b.z + r2 * z, x, y, z, paint, 1, u, .005);
        const i = start + j * 2, next = start + (j + 1) % sides * 2;
        quad(i, i + 1, next, next + 1);
      }
    }
    function tree(p, scale, pink, near, lean = range(-1, 1)) {
      const wood = pick(bark), leaf = pink ? blossom : green, tile = pink ? 0 : 1;
      const point = (x, y, z) => new THREE.Vector3(p.x + x * scale, p.y + y * scale, p.z + z * scale);
      const root = point(0, -.5, 0);
      const fork = point(lean * .62, 2.2, .1);
      const crown = point(lean, 4.1, 0);
      const radius = scale * .42;
      limb(root, fork, radius, radius * .65, wood);
      limb(fork, crown, radius * .75, radius * .42, wood);
      if (near) {
        for (let j = 0; j < 4; j++) {
          const a = j * PI * .5;
          limb(point(cos(a) * .93, -.21, sin(a) * .93), point(lean * .24, .69, 0), .18 * scale, .21 * scale, wood);
        }
      }
      const count = near ? 7 : 4;
      const offset = random() * tau;
      for (let j = 0; j < count; j++) {
        const a = offset + j * 2.4;
        const reach = range(2.4, 3.8) * (1 - .5 * j / count);
        const height = range(4, 5) + 2.5 * j / count;
        const dx = cos(a) * reach, dz = sin(a) * reach, x = lean + dx;
        const elbow = point(lean + .76 * dx, height - range(1, 1.5), dz * .7);
        const tip = point(x, height, dz);
        const thick = radius * (j < count / 2 ? .51 : .36);
        if (near) {
          limb(j < count / 2 ? fork : crown, elbow, thick, thick * .56, wood);
          limb(elbow, tip, thick * .61, .01 * scale, wood);
          const twig = point(x + cos(a + 1.2) * 1.54, height - .5, dz + sin(a + 1.2) * 1.54);
          limb(elbow, twig, thick * .5, .01 * scale, wood, 4);
          spray(tile, twig.x, twig.y + scale * .25, twig.z, 2.46 * scale, 1.54 * scale, pick(leaf), range(-.84, .84), .24, true);
        } else {
          limb(j ? crown : fork, tip, thick, scale * .05, wood, 4);
        }
        const size = scale * (near ? 1 : 1.62);
        for (let k = 0; k < (near ? 5 : 3); k++) {
          const yaw = a + k * 2.4;
          spray(tile, tip.x + cos(yaw) * size * .87, tip.y + size * (.19 + k * .31), tip.z + sin(yaw) * size * .87,
            range(2.4, 3.5) * size, range(1.6, 2.5) * size, pick(leaf), range(-1.14, 1.14), range(-.5, .5) * size, near);
        }
      }
    }
    function bamboo(p, side, near) {
      const n = near ? 4 : 3, height = range(10, 16);
      for (let i = 0; i < n; i++) {
        const x = p.x + range(-.68, .68), z = p.z + range(-.68, .68), y = p.y - .77;
        const dx = range(-1.6, 2.1) * side, dz = range(-2, 2), h = height * range(.73, 1.3);
        const radius = range(.13, .31);
        limb(new THREE.Vector3(x, y, z), new THREE.Vector3(x + dx, y + h, z + dz),
          radius, radius * .52, pick(culm), near ? 7 : 4, true);
        for (let j = 0; j < (near ? 5 : 2); j++) {
          const u = range(.18, .84), size = range(2.1, 4.72);
          spray(3, x + u * dx, y + u * h, z + u * dz, size, size * .56, white, range(-1.35, 1.35));
        }
        spray(1, x + dx, y + h, z + dz, 7.2, 5.4, pick(green), range(-1, 1));
      }
    }
    function rock(p, r) {
      const paint = pick(stone), height = r * range(.5, 1.15);
      const start = positions.length / 3, angle = random() * tau;
      vertex(p.x, p.y + height, p.z, 0, 1, 0, paint, 1);
      for (let i = 0; i < 6; i++) {
        const x = cos(angle + i * tau / 6), z = sin(angle + i * tau / 6);
        const w = r * range(.72, 1.15);
        vertex(p.x + x * w, p.y - r * .45, p.z + z * w, x, 0, z, paint, .4);
        vertex(p.x + x * w * .74, p.y + height * range(.48, .88), p.z + z * w * .74,
          x * .6, .8, z * .6, paint, .89);
        const a = start + 1 + i * 2, b = start + 1 + (i + 1) % 6 * 2;
        quad(a, a + 1, b, b + 1);
        indices.push(a + 1, start, b + 1);
      }
    }
    // Leave room for the walls of the covered section and banked turns.
    const covered = s => s > route.tunnel[0] - 3 && s < route.tunnel[1] + 3;
    function bank(s, sign) {
      const forest = route.bamboo(s) > random(), edge = route.width(s) + (covered(s) ? 3.1 : route.chute(s) * .94);
      const shore = route.pond(s) > .6;
      const inset = shore ? 7.92 + sin(s * .3) * .5 : edge + .53;
      for (let j = 0; j < 3; j++) {
        const d = inset + (j ? random() * 4 : random() * .61);
        const p = route.point(s, d * sign);
        const reed = shore && d < inset + .58;
        if (p.y < -.92) continue;
        const tile = reed ? (sin(s * 2.5) > 0 ? 6 : 4) : forest ? 2 : random() < .29 ? 5 : 4;
        const size = (reed ? 1.24 : forest ? 1.5 : .94) * range(.62, 1.4);
        for (const yaw of [-.79, .79]) {
          spray(tile, p.x, p.y + size * .31, p.z, size * 1.56, size, white, p.angle + yaw);
        }
      }
      if (random() < .33) {
        const p = route.point(s, sign * (inset + range(.5, 5.9)));
        if (p.y < -.96) return;
        const size = range(.67, 1.86);
        if (random() < .4) rock(p, size * .78);
        else {
          for (let i = 0; i < 3; i++) {
            spray(1, p.x + range(-.6, .6), p.y + .35 * size, p.z + range(-.6, .6),
              size * 1.63, size * 1.4, pick(green), range(-1, 1));
          }
        }
      }
    }
    function plant(s, sign, side, near) {
      const forest = route.bamboo(s) > random();
      const p = route.point(s, sign * (covered(s) ? Math.max(side, 8.7) : side));
      if (p.y < -.4 || (sign === -1 && Math.abs(s - 550) < 6 && side < 13)) return;
      if (forest) bamboo(p, sign, near);
      else tree(p, range(.81, 1.34), random() < (near ? (s < 35 ? 1 : .82) : .35), near);
    }
    function batch(from, end, tall) {
      if (!indices.length) return;
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      g.setAttribute('normal', new THREE.Int8BufferAttribute(normals, 3, true));
      g.setAttribute('color', new THREE.Uint8BufferAttribute(colors, 3, true));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      g.setIndex(indices);
      positions.length = normals.length = colors.length = uvs.length = indices.length = 0;
      const mesh = new THREE.Mesh(g, material);
      mesh.castShadow = tall;
      mesh.receiveShadow = true;
      mesh.visible = false;
      scene.add(mesh);
      chunks.push({ from, end, mesh, tall });
    }
    for (let from = -14; from < route.length + 75; from += 24) {
      const end = Math.min(from + 24, route.length + 75);
      if (from === -14) {
        // Frame the bridge without obscuring the cottage or windmill.
        tree(route.point(6, -8.7), 1.24, true, true, 2.84);
        tree(route.point(-.48, 9.74), 1.29, true, true, -1.36);
      }
      for (const sign of [-1, 1]) {
        for (let s = from + random() * 4; s < end; s += route.bamboo(s) > .5 ? range(1.5, 3.6) : range(7, 14)) {
          if (s < (sign < 0 ? 22 : 41)) continue;
          const side = Math.max(route.width(s) + range(2.1, 6.5), route.pond(s) * 9.6);
          plant(s, sign, side, true);
        }
        for (const row of [14, 25, 39]) {
          for (let s = from + random() * 8; s < end; s += route.bamboo(s) > .5 ? range(3, 6) : range(6, 14)) {
            if (sign < 0 && s < 21 && row === 14) continue;
            if (sign > 0 && s < 39 && row === 14) continue;
            plant(s, sign, row + range(0, 9), false);
          }
        }
      }
      batch(from, end, true);
      for (const sign of [-1, 1]) {
        for (let s = from; s < end; s += range(.34, .74)) bank(s, sign);
      }
      batch(from, end, false);
    }
    return function update(distance) {
      for (const c of chunks) {
        c.mesh.visible = c.end > distance - 20 && c.from < distance + (c.tall ? 125 : 80);
        c.mesh.castShadow = c.tall && c.from < distance + 34;
      }
    };
  };
})();
