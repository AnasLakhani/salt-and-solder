/* Pebble Rally. The wheels follow the road, the shell rides on springs. */
(() => {
  const R = window.Rally = window.Rally || {};
  R.createCar = function () {
    const { at, torus, tube, lathe, paint, merge, col } = SS.kit;
    const box = (w, h, d, color, options) => SS.kit.box(w, h, d, color, { k: 1, ...options });
    const ball = (r, color, options) => SS.kit.ball(r, color, { seg: 12, rows: 9, ...options });
    const cyl = (a, b, h, color, options) => SS.kit.cyl(a, b, h, color, { seg: 12, ...options });
    const root = new THREE.Group(), shell = new THREE.Group();
    root.add(shell);
    const enamel = new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 42, specular: col('#a6ada9') });
    const trim = new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 22, specular: col('#687677') });
    const lamp = new THREE.MeshPhongMaterial({ vertexColors: true, emissive: col('#ff733e') });
    const ivory = '#fff4d7', black = '#13202a', chrome = '#c4d8d9', gold = '#ffb32b', white = '#ffffff';
    const half = Math.PI / 2, parts = [], panels = [], lights = [];
    function fit(parent, geometries, material) {
      const mesh = new THREE.Mesh(merge(geometries), material);
      mesh.castShadow = mesh.receiveShadow = true;
      parent.add(mesh);
      return mesh;
    }

    // Shrink a pair of copies of the centre section into racing stripes.
    // Matching the bevels keeps each stripe wrapped tightly over the curves.
    function panel(w, h, d, r, y, z) {
      panels.push(at(box(w, h, d, white, { r, k: 3 }), 0, y, z));
      for (const side of [-1, 1]) {
        const stripe = box(w, h + .006, d + .006, ivory, { r, k: 3 });
        const p = stripe.attributes.position;
        for (let i = 0; i < p.count; i++) p.setX(i, .102 * Math.sign(p.getX(i)) + side * .139);
        // Only the two outer faces and the top and bottom cover the shell.
        const indices = stripe.index.array, faces = [];
        for (let i = 0; i < indices.length; i += 3) {
          const a = p.getX(indices[i]);
          if (p.getX(indices[i + 1]) !== a || p.getX(indices[i + 2]) !== a) {
            faces.push(indices[i], indices[i + 1], indices[i + 2]);
          }
        }
        stripe.setIndex(faces);
        parts.push(at(stripe, 0, y, z));
      }
    }
    panel(1.45, .55, 2.57, .174, .49, 0);
    panel(1.26, .15, 1.43, .074, 1.181, .23);
    const glass = box(1.346, .50, 1.74, '#0c1c33', { top: '#487a95', r: .149, k: 3 });
    const pos = glass.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const t = .5 + 2 * pos.getY(i);
      pos.setX(i, pos.getX(i) * (1 - .153 * t));
      pos.setZ(i, pos.getZ(i) * (1 - .231 * t) + .07 * t);
    }
    glass.computeVertexNormals();
    parts.push(at(glass, 0, .95, .152));
    // Reflections across the rear glass.
    for (const [x, w] of [[-.296, .094], [-.192, .032]]) {
      const streak = paint(new THREE.PlaneGeometry(w, .315), '#194361', '#73a4bc');
      const p = streak.attributes.position;
      for (let i = 0; i < p.count; i++) p.setX(i, p.getX(i) + p.getY(i) * .64);
      parts.push(at(streak, x, .947, .966, -.256));
    }
    parts.push(
      at(box(1.25, .16, 2.48, black), 0, .215, 0),
      at(box(1.08, .24, .08, black), 0, .48, -1.262),
      ...[.456, .515, .574].map(y => at(box(.752, .016, .013, chrome), 0, y, -1.302)),
      at(box(.47, .218, .047, black, { r: .022 }), 0, .524, 1.291),
      at(box(.414, .172, .036, gold, { r: .017, top: '#ffdc73' }), 0, .524, 1.308)
    );
    const number = [
      at(torus(.044, .014, black, { rows: 5, seg: 16 }), -.058, 0, 0, 0, 0, 0, 1, 1.2, 1),
      at(box(.103, .029, .025, black, { r: .007, k: 1 }), .060, .046, 0),
      at(box(.032, .128, .025, black, { r: .007, k: 1 }), .070, -.004, 0, 0, 0, -.45)
    ];
    parts.push(at(merge(number), 0, .524, 1.33));
    for (const side of [-1, 1]) {
      const x = .5 * side;
      // Pillars, wing mirrors, door handles and sill.
      panels.push(
        at(box(.109, .484, .104, white), .534 * side, .943, .92, -.237, 0, side * .175),
        at(box(.081, .518, .09, white), .537 * side, .95, -.527, .496, 0, side * .171),
        at(box(.192, .14, .128, white), .837 * side, .833, -.417, 0, -.16 * side)
      );
      parts.push(
        at(box(.042, .46, .066, black), .613 * side, .94, .251, 0, 0, side * .197),
        at(box(.21, .044, .05, black), .734 * side, .812, -.412),
        at(box(.137, .093, .026, chrome), .844 * side, .833, -.355, 0, -.16 * side),
        at(box(.035, .039, .167, chrome), .727 * side, .633, .267),
        at(box(.09, .086, .99, black), .697 * side, .259, 0),
        at(cyl(.013, .013, .019, chrome, { seg: 8 }), .173 * side, .524, 1.33, half)
      );
      // Round tail lamps with a chrome bezel and a contrasting dark gasket.
      parts.push(
        at(cyl(.152, .153, .12, black), x, .551, 1.261, half),
        at(torus(.115, .022, chrome), x, .551, 1.322),
        at(cyl(.105, .09, .108, '#871020'), x, .551, 1.314, half),
        at(torus(.116, .027, chrome), x, .566, -1.283),
        at(ball(.109, ivory), x, .566, -1.28, 0, 0, 0, 1, 1, .58),
        at(cyl(.067, .067, .139, chrome), .428 * side, .192, 1.242, half),
        at(cyl(.048, .048, .037, black), .428 * side, .192, 1.301, half)
      );
      lights.push(at(ball(.096, '#cd0b19', { top: '#fc3c27' }), x, .551, 1.352, 0, 0, 0, 1, 1, .48));
      parts.push(at(ball(.022, '#ffe6a4', { seg: 8, rows: 6 }), x - .021, .591, 1.391));
      // Chrome bumpers and upright rubber stops.
      parts.push(at(box(1.451, .117, .173, chrome), 0, .324, side * 1.261));
      for (const end of [-1, 1]) {
        parts.push(at(box(.083, .172, .19, black), .38 * side, .32, end * 1.279));
        const offset = end * .878;
        const well = new THREE.CylinderGeometry(.383, .383, .087, 16, 1, false, 0, Math.PI);
        parts.push(at(paint(well, black), side * .716, .277, offset, 0, 0, half));
        panels.push(at(torus(.383, .059, white, { arc: Math.PI, seg: 16, rows: 6 }), side * .745, .277, offset, 0, half));
      }
    }

    // Radio whip flexes sideways under steering and trails behind at speed.
    parts.push(at(cyl(.051, .07, .098, black), .535, .765, 1.058));
    const whip = fit(shell, [
      tube([[0, 0, 0], [.025, .499, .055], [.057, .94, .18]], .014, black, { len: 8 }),
      at(ball(.075, '#ff4624', { top: '#ff9d32' }), .057, .94, .18)
    ], trim);
    whip.position.set(.535, .804, 1.058);
    fit(shell, panels, enamel);
    fit(shell, parts, trim);
    fit(shell, lights, lamp);

    // The four wheels share one mesh and turn independently of the body.
    const wheel = [
      lathe([[0, -.15], [.225, -.15], [.294, -.129], [.316, -.095], [.316, .095],
        [.294, .129], [.225, .15], [0, .15]], '#222631', { seg: 32 }),
      at(cyl(.208, .208, .025, chrome), 0, .15, 0),
      at(cyl(.165, .165, .027, black), 0, .156, 0),
      at(cyl(.07, .07, .053, gold), 0, .161, 0)
    ];
    for (let j = 0; j < 24; j++) {
      const a = Math.PI * j / 12;
      wheel.push(at(paint(new THREE.BoxGeometry(.060, .234, .027), '#292e36'),
        Math.sin(a) * .31, 0, Math.cos(a) * .31, 0, a, .12));
      if (j % 4 === 0) wheel.push(at(box(.043, .032, .14, ivory, { k: 1 }),
        Math.sin(a) * .127, .169, Math.cos(a) * .127, 0, a));
    }
    const tire = merge(wheel).scale(1.078, 1, 1.078).rotateZ(-half), wheels = [];
    for (const side of [-1, 1]) for (const end of [-1, 1]) {
      const hub = new THREE.Group(), disk = new THREE.Mesh(tire, trim);
      hub.position.set(side * .71, .349, end * .878);
      disk.rotation.y = side < 0 ? Math.PI : 0;
      disk.castShadow = disk.receiveShadow = true;
      hub.add(disk);
      root.add(hub);
      wheels.push({ hub, disk, side, front: end < 0 });
    }
    enamel.color.copy(col('#f7361c'));
    let turn = 0, pitch = 0;
    function update(dt, speed, steer, brake, time) {
      const motion = Math.min(1, Math.abs(speed) / 10);
      const damp = 1 - Math.exp(-10 * dt);
      turn += (steer - turn) * damp;
      pitch += ((brake ? -.028 : .007) * motion - pitch) * damp;
      shell.position.y = .072 + .009 * motion * Math.sin(time * 23);
      shell.rotation.z = turn * (.053 - Math.abs(pitch) * .5) * motion;
      shell.rotation.x = pitch + .005 * motion * Math.cos(time * 16);
      whip.rotation.z = turn * motion * .32 + .047 * Math.sin(time * 11) * motion - .10;
      whip.rotation.x = .135 * motion + .043 * Math.cos(time * 13) * motion;
      lamp.emissiveIntensity = brake ? 2.1 : .09;
      for (const { hub, disk, side, front } of wheels) {
        if (front) {
          hub.rotation.y = -.32 * turn;
          hub.position.x = side * (.71 - .036 * Math.abs(turn));
        }
        disk.rotateX(-side * speed * dt / .349);
      }
    }
    update(0, 0, 0, false, 0);
    return { root, update, paint(hex) { enamel.color.copy(col(hex)); } };
  };
})();
