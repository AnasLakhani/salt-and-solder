/* Moving landmarks along the garden road. Each building is a single mesh,
   with a second mesh for its moving parts. */
(function () {
  const Rally = window.Rally = window.Rally || {};
  const K = SS.kit, { at, paint, merge } = K;
  const TAU = 2 * Math.PI, signs = [-1, 1];
  const beam = '#764339', oak = '#b46339', cream = '#fff1c9', blue = '#32767a';
  const box = (x, y, z, w, h, d, color) => at(paint(new THREE.BoxGeometry(w, h, d), color), x, y, z);
  const drum = (y, top, base, height, color, n = 20) =>
    at(paint(new THREE.CylinderGeometry(top, base, height, n), color), 0, y);
  const bead = (r, color) => paint(new THREE.IcosahedronGeometry(r, 0), color);

  // The same shutters and little flower boxes on the mill and its cottage.
  function windowBox() {
    const parts = [box(0, 0, 0, 1.1, 1.32, .26, beam), box(0, 0, .14, .91, 1.14, .06, '#304863'),
      box(0, 0, .19, .08, 1.2, .05, cream), box(0, .08, .19, .92, .08, .05, cream),
      box(0, -.71, .18, 1.34, .27, .55, '#cd5830'), box(0, -.57, .18, 1.43, .09, .61, '#f5894c')];
    for (const side of signs) parts.push(box(.74 * side, 0, -.06, .35, 1.28, .17, blue));
    for (let i = 0; i < 7; i++) {
      const x = (i - 3) * .19;
      parts.push(at(bead(.19, '#619236'), x, -.48, .33),
        at(bead(.11, i % 2 ? '#ff4563' : '#ffcc45'), x, -.28 - (i % 3) * .07, .42));
    }
    return merge(parts);
  }

  function doorway() {
    const parts = [box(0, .95, 0, 1.56, 2.2, .32, beam), box(0, .9, .18, 1.25, 2.03, .1, blue),
      box(0, 2.13, .1, 1.94, .21, .69, oak), box(0, 1.41, .25, .53, .53, .08, '#ffda77'),
      at(bead(.1, '#ffc456'), .43, .95, .29)];
    // Deep steps reach into the pond where the ground falls away.
    for (let i = 0; i < 7; i++) {
      parts.push(box(0, -1.18 - i * .27, .44 + i * .34, 1.86 + i * .08, 2.7, .5,
        i % 2 ? '#b09b87' : '#c8b39a'));
    }
    return merge(parts);
  }

  function mill() {
    const walls = [
      drum(-1.28, 2.65, 3.18, 4, '#887570'),
      K.lathe([[2.57, .65], [2.41, 3.7], [1.87, 8.5], [1.87, 9.2]], '#f1c18a', { top: '#fff8d5' }),
      drum(1, 2.68, 2.7, .17, cream), drum(3.4, 2.55, 2.56, .16, oak),
      drum(8.84, 1.97, 1.98, .38, beam), drum(9.07, 2.37, 2.37, .24, oak),
      at(doorway(), 0, 0, 2.66)
    ];
    for (let i = 0; i < 16; i++) {
      const angle = TAU * i / 16;
      walls.push(box(0, .48, 2.57, .97, .82, .28, ['#ad9782', '#b6a295', '#c4aa92'][i % 3]).rotateY(angle));
    }
    for (let i = 0; i < 5; i++) walls.push(at(windowBox(), 0, 5.19, 2.25, -.1).rotateY(i * TAU / 5));
    // Slightly overlapping tile courses, topped with a gilt finial.
    const radii = [2.43, 2.02, 1.72, 1.42, 1.07, .71, .26];
    for (let i = 0; i < 6; i++) {
      walls.push(drum(9.36 + i * .39, radii[i + 1] - .12, radii[i], .46, i % 2 ? '#cd3f24' : '#eb5931'));
    }
    walls.push(drum(11.77, .07, .11, .92, beam), at(bead(.25, '#ffa727'), 0, 12.1),
      drum(0, .38, .38, 1.7, beam).rotateX(Math.PI / 2).translate(0, 8.36, 2.51));
    const sail = [box(0, 2.51, 0, .23, 5.64, .2, beam), box(.97, 3.27, 0, .1, 4.04, .12, oak),
      box(.5, 3.37, -.05, .9, 3.54, .07, '#fff5d7'), box(.5, 4.8, .01, .9, .32, .07, '#e94829')];
    for (let i = 0; i < 9; i++) sail.push(box(.45, 1.28 + i * .49, .08, 1.31, .082, .11, beam));
    const blade = merge(sail);
    const sails = merge([0, 1, 2, 3].map(i => blade.clone().rotateZ(i * TAU / 4)).concat(
      drum(0, .54, .54, .48, '#b32e21').rotateX(Math.PI / 2), at(bead(.33, '#ffbd45'), 0, 0, .22)));
    return { walls: merge(walls), sails };
  }

  function cottage() {
    const parts = [
      box(0, -1.2, 0, 7.6, 4, 5.67, '#92837a'), box(0, 2, 0, 7.17, 3.34, 5.26, cream),
      K.slab([[-3.58, 3.57], [0, 6.19], [3.58, 3.57]], 5.2, cream, { r: 0 }),
      box(0, 3.53, 0, 7.32, .22, 5.47, beam), at(doorway(), 0, .51, 2.69),
      at(windowBox(), 0, 4.51, 2.64, 0, 0, 0, .79),
      box(-2, 5.05, -.65, .8, 3.16, .82, '#b86542'), box(-2, 6.6, -.65, 1.01, .26, 1.04, beam),
      box(0, 6.37, 0, .41, .35, 6.36, '#db5937')
    ];
    for (const i of signs) {
      parts.push(at(windowBox(), i * 2.02, 1.94, 2.68), at(windowBox(), 0, 1.94, 3.65).rotateY(i * TAU / 4),
        box(i * 3.45, 2, 0, .34, 3.41, 5.49, beam),
        at(box(0, 0, 0, 5.12, .26, 6.19, '#803932'), 2 * i, 4.76, 0, 0, 0, -.63 * i));
      for (let j = 0; j < 9; j++) {
        parts.push(at(box(0, 0, 0, .69, .19, 6.28, j % 2 ? '#d44829' : '#e15526'),
          i * (.32 + j * .46), 6.28 - j * .337, 0, 0, 0, -.5 * i));
      }
    }
    return merge(parts);
  }

  function waterwheel() {
    const spokes = [], frame = [drum(0, .24, .24, 2.84, beam).rotateX(Math.PI / 2)];
    for (const i of signs) {
      const z = 1.15 * i;
      frame.push(box(0, -1.66, z, .45, 4.3, .48, oak), box(0, 0, z, 1, .53, .56, beam));
      for (const j of signs) frame.push(at(box(0, 0, 0, .29, 4.33, .31, oak), j * 1.08, -2.12, z, 0, 0, j * .55));
      spokes.push(at(K.torus(2.47, .16, beam, { seg: 32, rows: 5 }), 0, 0, i * .69));
    }
    for (let i = 0; i < 16; i++) {
      const a = i * TAU / 16;
      spokes.push(box(0, 2.54, 0, .12, .55, 1.6, i % 2 ? oak : '#db9551').rotateZ(a));
      if (i % 2) for (const j of signs) spokes.push(box(0, 1.26, .67 * j, .21, 2.55, .19, oak).rotateZ(a));
    }
    return { frame: merge(frame), wheel: merge(spokes) };
  }

  function lantern() {
    const parts = [drum(-.93, .36, .51, 2.37, '#807569', 7), drum(.62, .18, .27, .91, '#9a8a75', 7),
      box(0, 1.07, 0, .84, .16, .84, '#79796a'), box(0, 1.45, 0, .45, .58, .45, '#ffdf7b'),
      drum(1.91, .28, .83, .41, '#69675f', 4).rotateY(TAU / 8), at(bead(.18, '#989081'), 0, 2.2)];
    for (const i of signs) for (const j of signs) parts.push(box(.26 * i, 1.44, .26 * j, .11, .62, .11, '#655a49'));
    return merge(parts);
  }

  function lilies() {
    const parts = [];
    for (let i = 0; i < 5; i++) {
      const s = .26 + i * .045;
      const leaf = paint(new THREE.CircleGeometry(s, 14, .25, TAU - .5), i % 2 ? '#6caa4b' : '#91bd4a');
      parts.push(leaf.rotateX(-Math.PI / 2).rotateY(i * 1.7).translate(.36 * Math.sin(3.7 * i), i * .003, i * .55 - 1.09));
    }
    for (let i = 0; i < 8; i++) {
      const petal = paint(new THREE.SphereGeometry(1, 5, 4), '#fa6796', '#fff4de');
      parts.push(at(petal, 0, .12, .16, .84, 0, 0, .098, .2, .073).rotateY(i * TAU / 8).translate(.31, 0, 0));
    }
    parts.push(at(bead(.1, '#ffbf38'), .31, .2, 0));
    return merge(parts);
  }

  function koi() {
    const body = K.lathe([[0, -.54], [.086, -.44], [.19, -.24], [.17, .04], [.12, .27], [.05, .52], [0, .54]],
      '#fff5d5', { seg: 10 }).rotateX(Math.PI / 2);
    const orange = K.col('#ff541a'), p = body.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const z = p.getZ(i);
      if (z < -.38 || (z > 0 && p.getX(i) < .04) || z > .3) body.attributes.color.setXYZ(i, orange.r, orange.g, orange.b);
    }
    const fish = [body];
    for (const i of signs) {
      fish.push(at(bead(.035, '#21132b'), .118 * i, .081, -.311),
        at(bead(1, '#ffb350'), i * .19, -.03, .04, 0, i * .78, 0, .089, .028, .17),
        at(bead(1, '#ff7229'), i * .079, 0, .62, 0, i * .49, 0, .084, .028, .2));
    }
    // One shared blend shape bends the tail without moving the fish's head.
    const geo = merge(fish), positions = geo.attributes.position;
    const sway = new THREE.BufferAttribute(new Float32Array(positions.count * 3), 3);
    for (let i = 0; i < positions.count; i++) sway.setX(i, .46 * Math.max(0, positions.getZ(i)) ** 2);
    geo.morphTargetsRelative = true;
    geo.morphAttributes.position = [sway];
    return geo;
  }

  Rally.createLandmarks = function (scene, route) {
    const material = new THREE.MeshLambertMaterial({ vertexColors: true });
    const landmarks = [];
    function place(s, lateral, geo, yaw, height, range = 115) {
      const p = route.point(s, lateral);
      const mesh = K.mesh(geo, { mat: material, cast: height === undefined });
      mesh.position.set(p.x, height ?? p.y, p.z);
      mesh.rotation.y = p.angle + yaw;
      scene.add(mesh);
      landmarks.push({ mesh, s, range });
      return mesh;
    }
    const { walls, sails } = mill(), house = cottage();
    const mills = [[34, 9.8], [290, -12], [997, 10]].map(([s, x]) => {
      const tower = place(s, x, walls, -.53 * Math.sign(x));
      const rotor = K.mesh(sails, { mat: material });
      rotor.position.set(0, 8.36, 3.21);
      tower.add(rotor);
      return rotor;
    });
    for (const [s, x] of [[16, -12], [308, 11], [979, -11]]) place(s, x, house, -.67 * Math.sign(x));
    const wheel = waterwheel();
    const millFrame = place(550, -6.5, wheel.frame, .75, 1.73);
    const spinner = K.mesh(wheel.wheel, { mat: material });
    millFrame.add(spinner);

    const lamp = lantern();
    for (let s = 448; s < 845; s += 17) {
      if (s >= route.tunnel[0] && s <= route.tunnel[1]) continue;
      for (const sign of signs) {
        if (s === 550 && sign === -1) continue;
        const stone = place(s, sign * (route.width(s) + 1.18), lamp, 0, undefined, 65);
        stone.position.y = Math.max(stone.position.y, -.38);
      }
    }
    const pads = lilies(), fish = koi(), scales = material.clone(), swimmers = [];
    // Blend the scales over the ripples so the orange stays visible at grazing angles.
    scales.transparent = true;
    scales.opacity = .73;
    const swim = (s, side, size, phase) => {
      const carp = place(s, side, fish, 0, -.87, 28);
      carp.material = scales;
      carp.renderOrder = 1;
      carp.scale.setScalar(size);
      swimmers.push({ carp, s, side, phase });
    };
    for (const sign of signs) {
      for (let s = -5 + 2 * sign; s < route.length; s += 12.4) {
        if (route.pond(s) < 1) continue;
        const patch = place(s, sign * 4.85, pads, .28 * Math.cos(s), -.595, 42);
        patch.scale.setScalar(.87 + .2 * Math.sin(s));
        swim(s, sign * 4.86, .99 + .21 * Math.sin(s), s);
      }
    }
    // A pair of fish is revealed under each over-water jump.
    for (const lip of route.jumps) {
      if (route.pond(lip) < 1) continue;
      swim(lip + 4, -1.12, 1.31, 0);
      swim(lip + 4, 1.24, 1.17, 2);
    }

    return function update(distance, time) {
      for (const { mesh, s, range } of landmarks) mesh.visible = s > distance - 18 && s < distance + range;
      for (const rotor of mills) rotor.rotation.z = .57 - time * .41;
      spinner.rotation.z = time * .75;
      for (const { carp, s, side, phase } of swimmers) {
        if (!carp.visible) continue;
        // Follow the tangent of a small oval. Keep the entire body under water.
        const a = phase + time * .49, sign = Math.sign(side);
        const p = route.point(s + 2.21 * Math.sin(a), side + sign * .65 * Math.cos(a));
        carp.position.set(p.x, -.9 + .023 * Math.sin(a * 3), p.z);
        carp.rotation.y = p.angle + Math.atan2(sign * .65 * Math.sin(a), 2.21 * Math.cos(a)) + .09 * Math.sin(7 * a);
        carp.morphTargetInfluences[0] = Math.sin(12 * a);
      }
    };
  };
})();
