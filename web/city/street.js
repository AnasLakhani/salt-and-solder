/* Race-day street furniture, transit and the upper traffic lanes.
   Local +z faces the approaching driver. Distances are in metres. */
(() => {
  const City = globalThis.City = globalThis.City || {};
  const T = THREE, K = SS.kit, { PI, sin, cos } = Math;
  const sides = [-1, 1], mod = (i, n) => ((i % n) + n) % n;
  const ink = '#152632', steel = '#81939e', white = '#e5eef1', orange = '#ff5a09';
  const cyan = '#6dfbff', red = '#ff3827', gold = '#ffd33e';

  // Painted once. Six posters and eight narrow hanging light boxes share one atlas.
  function artwork() {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 2048;
    const c = canvas.getContext('2d');
    function rect(x, y, w, h, color) {
      c.fillStyle = color;
      c.fillRect(x, y, w, h);
    }
    function oval(x, y, rx, ry, color) {
      c.beginPath();
      c.ellipse(x, y, rx, ry, 0, 0, 2 * PI);
      c.fillStyle = color;
      c.fill();
    }
    function type(label, x, y, size, color, maxWidth, italic = false) {
      c.font = (italic ? 'italic ' : '') + '900 ' + size + 'px Arial,sans-serif';
      c.fillStyle = color;
      c.fillText(label, x, y, maxWidth);
    }
    function gradient(x, y, colors) {
      const g = c.createLinearGradient(0, 0, x, y);
      colors.forEach((color, i) => g.addColorStop(i / (colors.length - 1), color));
      return g;
    }
    function path(points, color) {
      c.beginPath();
      for (const [x, y] of points) c.lineTo(x, y);
      c.fillStyle = color;
      c.fill();
    }
    function tile(x, y, w, h, color) {
      c.restore();
      c.save();
      c.translate(x, y);
      c.beginPath();
      c.rect(0, 0, w, h);
      c.clip();
      rect(0, 0, w, h, color);
    }
    // Travel poster and its blue-hour variation.
    c.save();
    for (let j = 0; j < 2; j++) {
      tile(0, j * 1024, 1024, 512, gradient(0, 512, j ? ['#242251', '#d882ff'] : ['#fff9d2', '#ff905b']));
      oval(736, 227, 204, 204, j ? '#82fcff' : '#ff3026');
      for (let k = 0; k < 4; k++) {
        const edge = [[0, 512]];
        for (let i = 0; i < 60; i++) {
          const x = i * 18;
          edge.push([x, 416 - (260 - k * 59) * Math.max(0, 1 - Math.abs(x - 720 - k * 72) / 420)
            + 16 * sin(i * .59 + k) + 9 * cos(i * 5 + k) + 19 * k]);
        }
        path([...edge, [1024, 512]], ['#8676bc', '#53437e', '#363457', '#112342'][k]);
      }
      path([[596, 226], [737, 130], [850, 241], [769, 200], [785, 231], [723, 173], [690, 216], [697, 189]], white);
      const paint = j ? white : '#202445';
      type(j ? 'TSUNOI' : 'YORIKA', 45, 179, 136, paint, 468, true);
      type(j ? '夜の特急' : '海  山  空', 50, 282, 77, paint, 400);
      type(j ? 'OVERNIGHT   /   22.40' : 'EAST EXPRESS    /    09', 55, 470, 32, white, 450);
      for (let n = 0; n < 7; n++) {
        const x = 86 * n + 546, y = 74 - 17 * sin(n * 6.82);
        path([[x, y], [x + 19, y + 7], [x + 38, y - 4], [x + 20, y + 13]], paint);
      }
    }

    // Two citrus soda cans. Draw the specular strip, metal rims and individual fruit wedges.
    for (let j = 0; j < 2; j++) {
      const label = j ? 'YUZUMI' : 'NOKORO', hue = j ? '#a9ff1d' : '#ff7835';
      tile(1024, j * 1024, 1024, 512, j ? '#136043' : '#e92816');
      for (let i = -4; i < 12; i++) {
        const a = i * .42;
        path([[759, 269], [759 + 1100 * cos(a), 269 + 1100 * sin(a)],
          [759 + 1100 * cos(a + .24), 269 + 1100 * sin(a + .24)]], '#ffffff18');
      }
      for (const [x, y, r] of [[946, 395, 152], [635, 66, 112], [519, 441, 73]]) {
        oval(x, y, r, r, hue);
        oval(x, y, r * .91, r * .91, '#fffcc4');
        oval(x, y, r * .83, r * .83, hue);
        for (let i = 0; i < 10; i++) {
          const a = .628 * i + .47;
          path([[x, y], [x + r * .87 * cos(a), y + r * .87 * sin(a)],
            [x + r * .87 * cos(a + .072), y + r * .87 * sin(a + .072)]], '#fffcc4');
        }
      }
      c.save();
      c.translate(692, 12);
      c.rotate(-.24);
      rect(0, 29, 223, 440, gradient(223, 0, [j ? '#14822a' : '#b41703', hue, '#fff3b5', hue, hue, '#ed8a00']));
      for (const y of [33, 470]) {
        oval(111, y, 112, 16, '#848994');
        oval(111, y - 6, 110, 14, '#ebf1e8');
      }
      oval(110, 244, 103, 102, '#fffac9');
      type(label, 21, 270, 82, ink, 179, true);
      c.restore();
      type(label, 46, 260, 151, '#ffffdf', 563, true);
      type(j ? 'しぼりゆず' : 'オレンジ', 60, 344, 65, '#fff23e', 439);
      type('SPARKLING     /     330 ML', 64, 423, 31, '#ffffdf', 401);
    }
    // Over-ear headphones and a vinyl disc.
    tile(0, 512, 1024, 512, gradient(1024, 400, ['#1b0c6a', '#8f0dea', '#ff67bd']));
    c.save();
    c.translate(761, 261);
    c.rotate(.37);
    for (const [r, shade] of [[48, '#090729'], [36, '#372077'], [21, '#ad9aff']]) {
      c.beginPath(); c.arc(0, 0, 181, PI, 2 * PI);
      c.lineWidth = r; c.strokeStyle = shade; c.stroke();
    }
    for (const side of sides) {
      c.save(); c.translate(159 * side, 59);
      c.rotate(side * .25);
      oval(0, 0, 73, 122, '#27243c');
      oval(25, -8, 62, 108, '#a089e2');
      oval(40, -13, 53, 93, '#201333');
      oval(43, -14, 32, 59, cyan);
      oval(43, -14, 26, 48, ink);
      c.restore();
    }
    c.restore();
    type('VELUQ / 9', 39, 236, 143, white, 477);
    type('SILENT CURRENT', 49, 324, 45, cyan, 460);
    tile(1024, 512, 1024, 512, '#13c5cf');
    for (let r = 355; r > 92; r -= 8) oval(863, 280, r, r, r % 16 === 3 ? '#2e3552' : '#101828');
    oval(863, 280, 93, 93, '#ff5236'); oval(863, 280, 13, 13, '#191627');
    type('RIZUNO+', 36, 284, 134, '#101828', 490, true);
    type('音の街', 47, 401, 75, '#fffacf', 460);

    const names = ['風見台', 'ソラト', '東雲堂', 'ユズミ', '月光軒', '空水館', 'コマチ', '七星屋'];
    const colors = ['#0bc5db', '#da3824', '#ffc421', '#c51e75', '#214fcf', '#ffffff', '#e84717', '#59ea9b'];
    for (let n = 0; n < 8; n++) {
      tile(n * 256, 1536, 256, 512, colors[n]);
      const color = [0, 2, 5, 7].includes(n) ? ink : '#fffcea';
      c.textAlign = 'center';
      Array.from(names[n]).forEach((char, i) => type(char, 128, 145 + i * 147, 147, color, 214));
      rect(23, 465, 210, 13, color);
    }
    c.restore();
    const texture = new T.CanvasTexture(canvas);
    texture.encoding = T.sRGBEncoding;
    texture.anisotropy = 4;
    return texture;
  }

  City.createStreet = (scene, concrete) => {
    const material = (metalness, roughness, options) => new T.MeshStandardMaterial({
      vertexColors: true, metalness, roughness, ...options
    });
    const metal = material(.76, .30), enamel = material(.22, .36), fabrics = material(.01, .84);
    const glass = material(.52, .03, { color: K.col('#6fa2bf') });
    const lit = material(.12, .31, { emissive: K.col('#e1f4ff'), emissiveIntensity: .68 });
    const map = artwork();
    const screen = material(.08, .37, { map, emissiveMap: map, emissive: K.col('#ffffff'), emissiveIntensity: .86 });
    const still = [], moving = [];
    const transform = new T.Object3D();
    // Merge a model by finish, merging UVs as well for the screens. Reuse each
    // batch across a rolling window of lots without allocating meshes per frame.
    function batch(layers, count, dynamic = false) {
      const buffers = layers.map(([mat, geometry]) => {
        if (Array.isArray(geometry)) {
          const uv = mat.map ? geometry.flatMap(g => Array.from(g.attributes.uv.array)) : null;
          geometry = K.merge(geometry);
          if (uv) geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
        }
        const m = new T.InstancedMesh(geometry, mat, count);
        m.frustumCulled = false;
        m.receiveShadow = true;
        if (dynamic) m.instanceMatrix.setUsage(T.DynamicDrawUsage);
        scene.add(m);
        return m;
      });
      (dynamic ? moving : still).push(...buffers);
      return (x, y, z, yaw = 0, scale = 1) => {
        transform.position.set(x, y, z);
        transform.rotation.y = yaw;
        transform.scale.setScalar(scale);
        transform.updateMatrix();
        for (const m of buffers) m.setMatrixAt(m.count++, transform.matrix);
      };
    }
    const box = (x, y, z, w, h, d, color) => K.paint(new T.BoxGeometry(w, h, d), color).translate(x, y, z);
    const rod = (a, b, r, color, r2 = r, n = 7) => {
      const p = new T.Vector3(...a), v = new T.Vector3(...b).sub(p);
      const g = new T.CylinderGeometry(r2, r, v.length(), n, 1, n === 5);
      p.addScaledVector(v, .5);
      g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), v.normalize()));
      return K.paint(g, color).translate(p.x, p.y, p.z);
    };
    const oval = (x, y, z, a, b, c, color) => K.paint(new T.SphereGeometry(1, 8, 5), color)
      .scale(a, b, c).translate(x, y, z);

    // Traffic barriers have a sloping reinforced base and recessed reflectors.
    const profile = [[-.25, 0], [-.25, .2], [-.1, .46], [-.1, .82], [.1, .82], [.1, .46], [.25, .2], [.25, 0]];
    const barrierGeo = K.slab(profile, 4.56, white, { r: 0 });
    const p = barrierGeo.attributes.position, uv = barrierGeo.attributes.uv;
    // The shared material sets a 3 m repeat, so these UVs are in metres.
    for (let i = 0; i < p.count; i++) uv.setXY(i, p.getZ(i) + p.getX(i), p.getY(i) + p.getX(i));
    const barrier = batch([[concrete, barrierGeo], [enamel, [
      box(0, .812, 0, .223, .064, 4.49, ink),
      box(0, .61, -1.115, .225, .255, 2.24, '#e7e6cf'),
      box(0, .61, 1.125, .225, .255, 2.24, '#e54103'),
      box(0, .855, 2.04, .14, .094, .25, gold),
    ]]], 280);

    const lamp = batch([[metal, [
      rod([0, 0, 0], [0, 9.1, 0], .15, steel, .072),
      rod([0, 8.52, 0], [1.8, 9.68, 0], .097, steel),
      rod([0, 9.11, 0], [1.32, 9.48, 0], .047, steel),
      rod([1.7, 9.65, 0], [3.86, 9.65, 0], .073, steel),
      box(3.72, 9.64, 0, 1.57, .16, .49, ink),
      box(0, .65, 0, .37, 1.3, .36, ink),
      box(0, 2.2, 0, .31, .235, .31, orange),
    ]], [lit, box(3.72, 9.535, 0, 1.41, .06, .4, white)]], 56);

    function billboard(type, narrow) {
      const w = narrow ? 2.14 : 11.6, h = narrow ? 5.85 : 5.8;
      const face = K.paint(new T.PlaneGeometry(w, h), '#ffffff').translate(0, 0, .23);
      const u = face.attributes.uv;
      for (let i = 0; i < u.count; i++) {
        const col = narrow ? type : type % 2, row = narrow ? 3 : Math.floor(type / 2);
        u.setXY(i, (col + .004 + .992 * u.getX(i)) / (narrow ? 8 : 2), (3 - row + .004 + .992 * u.getY(i)) / 4);
      }
      return face;
    }
    const posters = Array.from({ length: 6 }, (_, i) => batch([[screen, billboard(i, false)]], 24));
    const signs = Array.from({ length: 8 }, (_, i) => batch([[screen, billboard(i, true)]], 30));
    const marquee = batch([[metal, [box(0, 0, -.07, 11.95, 6.14, .55, ink),
      box(0, -3.14, -.1, 12.18, .16, 1.03, steel),
      ...sides.flatMap(i => [box(i * 4, 0, -.56, .28, 7.28, .31, steel),
        box(0, i * 2.29, -3.3, .23, .25, 6.28, steel),
        rod([i * 4, -2.79, -.55], [0, 2.29, -5.64], .109, steel)]),
      ...Array.from({length: 12}, (_, i) => box(i - 5.5, 0, -.34, .18, 5.98, .13, steel)),
    ]]], 32);
    const bracket = batch([[metal, [box(0, 0, 0, 2.34, 6.09, .39, ink),
      ...sides.map(i => box(1.99, i * 2.15, 0, 3.87, .21, .23, steel))]]], 40);

    // Steel and laminated glass pedestrian bridge with crossed braces and edge lights.
    const frame = [box(0, 6.64, 0, 35, .48, 4.72, ink), box(0, 10.42, 0, 35, .27, 4.85, steel)];
    for (const side of sides) {
      frame.push(box(13.72 * side, 3.3, 0, 1.01, 6.6, 3.48, steel),
        box(13.72 * side, 5.35, 0, 1.13, 1.16, 3.67, orange));
      for (let i = 0; i < 10; i++) {
        frame.push(rod([(i - 5) * 3.2, i % 2 ? 10.36 : 6.8, 2.21 * side],
          [(i - 4) * 3.2, i % 2 ? 6.8 : 10.36, 2.21 * side], .143, white),
          box(i * 3.2 - 16, 8.65, side * 2.09, .13, 3.65, .14, ink));
      }
    }
    const walk = batch([[metal, frame], [glass, box(0, 8.6, 0, 34, 3.62, 4.09, '#92cce7')],
      [lit, [box(0, 6.69, 2.372, 32.5, .075, .04, white), box(0, 6.365, 0, 33, .08, .44, cyan)]]], 4);

    // The local line passes through the service gap between the first two towers.
    const girder = [box(0, 11.08, 0, 70, 1.12, 4.6, ink), box(0, 11.68, 0, 70, .36, 4.88, steel),
      box(0, 10.49, 0, 70, .19, 4.83, steel), box(0, 11.79, 2.45, 68, .17, .04, '#ef6517')];
    const portals = [];
    for (const i of sides) {
      girder.push(rod([11.7 * i, 7.3, 0], [8.92 * i, 10.6, 0], .36, steel),
        box(0, 11.97, i * .84, 70, .27, .18, steel),
        box(11.7 * i, 5.33, 0, 1.42, 10.24, 2.84, steel),
        box(11.7 * i, 1.43, 0, 1.56, 2.66, 3.1, ink),
        box(11.7 * i, 2.91, 0, 1.59, .39, 3.18, orange));
      portals.push(box(16.7 * i, 14.13, 3.23, 2.65, 5.1, 1.6, ink),
        box(16.7 * i, 16.66, 0, 3.1, 1.18, 7.85, steel));
      for (let j = 0; j < 12; j++) girder.push(box(i * (j + .5) * 1.41, 11.09, 0, .081, 1.15, 4.78, steel));
    }
    const viaduct = batch([[metal, girder.concat(portals)],
      [lit, sides.map(i => box(i * 11.7, 8.27, 1.43, .16, 3.78, .12, white))]], 4);
    const carriages = [box(0, 13.54, 0, 15.48, 2.16, 2.7, '#cfe0e2'),
      K.box(15.5, .91, 2.72, white, {r:.4, k: 1}).translate(0, 15, 0),
      box(0, 12.73, 0, 15.49, .29, 2.77, '#10639d'), box(0, 13.14, 0, 15.5, .43, 2.76, cyan),
      box(0, 15.48, 0, 10.5, .26, 1.97, steel), box(0, 12.3, 0, 15.23, .37, 2.37, ink),
      box(-7.85, 13.77, 0, .29, 2.58, 2.23, ink)];
    const windows = [];
    for (let j = 0; j < 12; j++) {
      const x = j * 1.26 - 6.93, door = j === 2 || j === 9;
      if (door) carriages.push(box(x, 13.62, 1.39, 1.29, 2.35, .074, steel),
        box(x, 13.62, 1.49, .047, 2.34, .038, ink), box(x, 14.87, 1.364, .49, .085, .05, orange));
      windows.push(box(x, 14.13, 1.44, door ? .89 : 1.16, .99, .075, '#4d7391'));
    }
    const train = batch([[enamel, carriages], [glass, windows]], 16, true);
    const nose = batch([[enamel, [
      oval(0, 13.56, 0, 4.28, 1.39, 1.36, white),
      oval(0, 12.95, 0, 3.98, .48, 1.37, '#1088ae')]],
      [glass, oval(.73, 14.37, 0, 2.86, 1.02, 1.32, '#355577')],
      [lit, box(3.97, 13.5, 0, .36, .18, 1.19, white)]], 4, true);

    // Small crowds in varied poses along the kerb.
    function spectator(index) {
      const coat = [orange, cyan, '#fae2b1', red, '#223f68', '#9977cf'][index];
      const skin = ['#e6a174', '#f2c796', '#a36549', '#e9ae86'][index % 4];
      const clothes = index % 2 ? ink : '#415069';
      const head = K.paint(new T.SphereGeometry(1, 7, 4), skin);
      const shade = index % 3 ? K.col('#281c19') : K.col('#996944');
      for (let i = 0; i < head.attributes.position.count; i++) {
        const pos = head.attributes.position;
        if (pos.getY(i) > -.13 + .55 * pos.getZ(i)) {
          head.attributes.color.setXYZ(i, shade.r, shade.g, shade.b);
        }
      }
      const parts = [
        rod([0, .82, 0], [0, 1.39, 0], .157, coat, .215, 8),
        rod([0, 1.34, 0], [0, 1.52, 0], .091, skin, .09, 5),
        head.scale(.126, .175, .137).translate(0, 1.59, .016),
        box(0, 1.14, -.188, .27, .397, .15, clothes),
      ];
      for (const side of sides) {
        const x = side * .124, foot = side * (.07 + index * .025), raised = index % 3 === 0 && side > 0;
        const elbow = [side * .295, raised ? 1.56 : 1.06, .065];
        const wrist = [side * .31, raised ? 1.88 : index % 2 ? 1.25 : .82, index % 2 ? .32 : .11];
        parts.push(rod([x, .45, foot * .28], [x * .77, .92, 0], .079, clothes, .1, 5),
          rod([x, .098, foot], [x, .45, foot * .28], .057, clothes, .079, 5),
          box(x, .065, foot + .035, .128, .126, .252, index % 2 ? white : ink),
          rod([side * .171, 1.363, 0], elbow, .087, coat, .062, 5),
          rod(elbow, wrist, .057, coat, .044, 5), K.paint(new T.IcosahedronGeometry(.072), skin).translate(...wrist));
      }
      return batch([[fabrics, parts]], 64);
    }
    const people = Array.from({length: 6}, (_, i) => spectator(i));
    const shadowMap = document.createElement('canvas');
    shadowMap.width = shadowMap.height = 48;
    const ctx = shadowMap.getContext('2d');
    const radial = ctx.createRadialGradient(24, 24, 0, 24, 24, 24);
    radial.addColorStop(0, '#000000af');
    radial.addColorStop(1, '#00000000');
    ctx.fillStyle = radial;
    ctx.fillRect(0, 0, 48, 48);
    const contact = batch([[new T.MeshStandardMaterial({map:new T.CanvasTexture(shadowMap),
      transparent:true, depthWrite:false}), new T.PlaneGeometry(1.43, .93).rotateX(-PI / 2)]], 132);

    // Hover shuttles have a curved canopy, outboard nacelles and ventral thrusters.
    const hull = [oval(0, 0, 0, 1.06, .49, 2.12, white), box(0, -.28, 0, 1.49, .38, 3.7, ink),
      box(0, -.2, .4, 3.48, .22, .95, steel), box(0, -.51, -.24, 1.26, .19, 2.46, steel),
      box(0, -.61, -.02, .93, .08, 1.58, ink)];
    const jets = [];
    for (const side of sides) {
      hull.push(rod([side * 1.46, -.17, 1.64], [side * 1.46, -.17, -1.34], .39, orange, .26),
        rod([side * 1.46, -.17, 1.69], [side * 1.46, -.17, 1.32], .32, ink));
      jets.push(rod([side * 1.46, -.17, 1.69], [side * 1.46, -.17, 1.77], .232, cyan),
        box(side * .33, -.653, .1, .112, .04, 1.36, cyan),
        box(side * 1.46, -.518, .52, .27, .082, 1.12, cyan),
        box(side * .775, -.032, -1.23, .42, .21, .23, white));
    }
    const air = batch([[enamel, hull], [glass, oval(0, .31, -.16, .87, .59, 1.56, '#2c5478')], [lit, jets]], 60, true);

    function populate(near) {
      for (const m of still) m.count = 0;
      for (let lot = near - 1; lot <= near + 11; lot++) {
        const s = 46 * lot, zone = mod(lot, 6);
        if (!zone) continue;
        if (zone === 2) viaduct(0, 0, -(s - 22));
        if (zone === 3) walk(0, 0, -(s + 12));
        for (const side of sides) {
          const id = lot * 19 + side * 7;
          for (let j = 0; j < 10; j++) barrier(8.45 * side, 0, -s + 20.7 - j * 4.6);
          if (lot - near <= 4) {
            for (let j = 0; j < 9; j++) {
              const k = id + j * 13;
              const x = 10.25 + 1.54 * sin(k * 39.58) + .81;
              const offset = 16 - j * 3.79 + sin(k * 21.19) * 1.14;
              if ((zone === 2 && offset > 15) || (zone === 3 && Math.abs(offset + 12) < 3)) continue;
              contact(x * side, .169, -s + offset);
              people[mod(k, people.length)](x * side, .16, -s + offset,
                -side * (1.06 + .7 * sin(k * 13.1)), 1 + .085 * cos(k * 72.5));
            }
          }
          const z = -s + (side > 0 ? 11.3 : 7.4);
          const y = zone === 1 ? (side > 0 ? 11.1 : 9.1) : 10.7 + mod(id, 3) * 3.6;
          const yaw = -.92 * side;
          if (zone !== 3) {
            marquee(12.3 * side, y, z, yaw);
            posters[mod(lot + Math.floor(lot / 6) * 3 + (side > 0 ? 0 : 5), 6)](12.3 * side, y, z, yaw);
          }
          const heading = -.12 * side;
          bracket(13.29 * side, 7.25, -s - 7.1, heading + (side > 0 ? 0 : PI));
          signs[mod(id, 8)](13.29 * side, 7.25, -s - 7.1, heading);
        }
      }
      // Lamp stations use a continuous 26 m grid, independent of the lot size.
      for (let j = Math.floor((near - 1) * 46 / 26); j * 26 < (near + 12) * 46; j++) {
        const s = j * 26 - 5;
        if (Math.abs(mod(s + 138, 276) - 138) < 20) continue;
        for (const side of sides) lamp(side * 9.14, .16, -s, side > 0 ? PI : 0);
      }
      for (const m of still) m.instanceMatrix.needsUpdate = true;
    }

    let lastLot = null;
    return (s, time) => {
      const near = Math.floor(s / 46);
      if (lastLot !== near) {
        populate(near);
        lastLot = near;
      }
      for (const m of moving) m.count = 0;
      for (let block = Math.floor((s - 120) / 276); block <= Math.floor((s + 500) / 276); block++) {
        const z = -block * 276 - 70;
        const x = mod(49 + time * 18 + block * 72, 151) - 44;
        nose(x, 0, z);
        for (let i = 0; i < 4; i++) train(x - 7.89 - i * 15.8, 0, z);
        for (let i = 0; i < 5; i++) {
          const side = i % 2 ? -1 : 1;
          const offset = mod(time * 24 + i * 57 + block * 83, 238) - 119;
          air(side * offset, 43 + i * 4.3, z + 70 + side * 7, -side * PI / 2, 1.18);
        }
      }
      for (let lane = 0; lane < 4; lane++) {
        const side = lane % 2 ? 1 : -1;
        const speed = (29 + lane * 7) * side;
        const gap = 71 + lane * 8;
        const phase = time * speed + lane * 33;
        const base = Math.floor((s - phase) / gap);
        for (let j = 0; j < 9; j++) {
          const n = base + j;
          air(-9 + lane * 6, 24.8 + lane * 4 + sin(n), -n * gap - phase, side > 0 ? 0 : PI,
            1 + .21 * cos(n + lane));
        }
      }
      for (const m of moving) m.instanceMatrix.needsUpdate = true;
    };
  };
})();
