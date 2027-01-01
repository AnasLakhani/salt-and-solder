/* One continuous camera move from the starting grid into the chase view. */
(() => {
  const R = globalThis.Rally, K = SS.kit, T = THREE;
  const {point, road, deck, ease, jumps} = R.route;
  const {sin, cos, max, min, abs, atan, PI} = Math;
  const mix = (a,b,u) => a + (b-a)*u;

  function contact(scene) {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const ctx = c.getContext('2d'), g = ctx.createRadialGradient(64,64,14,64,64,64);
    g.addColorStop(0,'rgba(32,12,23,.79)'); g.addColorStop(.55,'rgba(37,11,1,.46)');
    g.addColorStop(1,'rgba(31,5,5,0)');
    ctx.fillStyle = g; ctx.fillRect(0,0,128,128);
    const mat = new T.MeshBasicMaterial({map:new T.CanvasTexture(c),transparent:true,depthWrite:false});
    const shadow = new T.Mesh(new T.PlaneGeometry(2.95,4.3).rotateX(-PI/2),mat);
    scene.add(shadow);
    return (state,p) => {
      shadow.visible = !jumps.some(j => state.s > j && state.s < j+8);
      if (!shadow.visible) return;
      shadow.position.set(p.x,p.road+.025,p.z);
      const slope = (road(state.s+.7)-road(state.s-.7))/1.4;
      shadow.rotation.set(atan(slope),p.angle,0,'YXZ');
      mat.opacity = state.air ? .28 : 1;
    };
  }

  // Re-use two short ribbons of tread. Break them in the air and at the
  // start of each run, so tyre marks never stretch across the pond.
  function tracks(scene) {
    const samples = [], limit = 96;
    const pos = new T.BufferAttribute(new Float32Array(limit*12),3);
    const rgba = new T.BufferAttribute(new Float32Array(limit*16),4);
    const g = new T.BufferGeometry(), index = [];
    for (let i=4;i<limit*4;i+=2) index.push(i-4,i-3,i, i,i-3,i+1);
    g.setIndex(index);
    g.setAttribute('position',pos);
    g.setAttribute('color',rgba);
    const mesh = new T.Mesh(g,new T.MeshBasicMaterial({
      transparent:true, vertexColors:true, depthWrite:false, side:T.DoubleSide
    }));
    mesh.frustumCulled = false;
    scene.add(mesh);
    return state => {
      const s = state.s - .88;
      if (state.air || s < 0) samples.length = 0;
      if (!state.air && s >= 0 && (!samples.length || s-samples.at(-1).s>.12)) {
        const skid = max(abs(state.steer),abs(state.lateral)/5,state.braking ? 1 : 0);
        const row = {s, opacity:.075 + .27*min(1,skid), points:[]};
        for (const d of [-.8,-.62,.62,.8]) {
          row.points.push(point(s,state.side + d - state.steer*.14));
        }
        samples.push(row);
        if (samples.length>limit) samples.shift();
      }
      for (let i=0;i<samples.length;i++) {
        const row = samples[i], alpha = row.opacity * ease(8,2,s-row.s);
        for (let j=0;j<4;j++) {
          const p = row.points[j];
          pos.setXYZ(4*i+j,p.x,p.road+.014,p.z);
          rgba.setXYZW(4*i+j,.067,.025,.012,alpha);
        }
      }
      pos.needsUpdate = rgba.needsUpdate = true;
      g.setDrawRange(0,max(0,samples.length-1)*12);
    };
  }

  function effects(scene) {
    const dots = new T.InstancedMesh(new T.IcosahedronGeometry(1,0),
      new T.MeshBasicMaterial(),140);
    // Compile the instanced colour shader even on the empty first frame.
    dots.setColorAt(0, new T.Color(1,1,1));
    dots.frustumCulled = false;
    scene.add(dots);
    const obj = new T.Object3D(), particles = [];
    const dust = K.col('#ebc18d'), gold = K.col('#ffbc10'), flash = K.col('#fff787');
    const colors = ['#ff5234','#ffc127','#fff8d1','#16c1c0','#ff8ccd'].map(K.col);
    function burst(state, type) {
      const p = point(state.s,state.side);
      const finish = type === 'finish', pickup = type === 'star';
      const amt = finish ? 105 : pickup ? 21 : 8;
      for (let i=0;i<amt;i++) {
        const dir = i*2.4, r = Math.random();
        particles.push({x:p.x, y:state.y+(finish ? 3 : pickup ? 1 : .15), z:p.z,
          vx:sin(dir)*(finish?8:5), vy:r*(finish?9:6), vz:cos(dir)*5-(finish?0:9),
          age:0, duration:finish?2.45:.46, size:finish?.18:.105,
          color:finish?colors[i%5]:pickup?(i%2?gold:flash):dust});
      }
    }
    let skid = 0;
    function update(state,dt) {
      skid -= dt;
      if (skid < 0 && state.speed>4 && !state.air && !state.done &&
          (abs(state.steer)>.42 || state.braking || state.boost>.6)) {
        skid = .033;
        for (const side of [-.69,.69]) {
          const p = point(state.s-1,state.side+side);
          particles.push({x:p.x,y:p.road+.14,z:p.z,vx:side,vy:1.6,vz:1.8,age:0,
            duration:.26,size:.025+Math.random()*.048,color:state.boost>.6?flash:dust});
        }
      }
      let n = 0;
      for (let i=particles.length-1;i>=0;i--) {
        const f = particles[i];
        f.age += dt;
        if (f.age>f.duration) { particles.splice(i,1); continue; }
        f.x += f.vx*dt; f.y += f.vy*dt; f.z += f.vz*dt;
        f.vy -= 12*dt;
        if (n>=140) continue;
        obj.position.set(f.x,f.y,f.z);
        obj.rotation.set(f.age*8,0,f.age*13+i);
        obj.scale.setScalar(f.size*(1-f.age/f.duration));
        obj.scale.y *= f.duration>1?.27:1;
        obj.updateMatrix(); dots.setMatrixAt(n,obj.matrix); dots.setColorAt(n++,f.color);
      }
      dots.count = n;
      dots.instanceMatrix.needsUpdate = true;
      if (n) dots.instanceColor.needsUpdate = true;
    }
    return {update, burst, clear(){particles.length=0;}};
  }

  R.createView = canvas => {
    const renderer = new T.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'});
    renderer.outputEncoding = T.sRGBEncoding;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = T.PCFSoftShadowMap;
    const scene = new T.Scene(), camera = new T.PerspectiveCamera(50,1,.12,204);
    const world = R.createWorld(scene), car = R.createCar(), shadow = contact(scene), fx = effects(scene);
    const tread = tracks(scene);
    scene.add(car.root);
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    let w, h, quality = 1, slow = 0, zoom = 0;
    function resize() {
      w = innerWidth; h = innerHeight;
      renderer.setPixelRatio(min(devicePixelRatio,2,Math.sqrt(2500000/(w*h)))*quality);
      renderer.setSize(w,h,false);
      camera.aspect = w/h;
    }
    function draw(state,dt,time,title) {
      if (innerWidth!==w || innerHeight!==h) resize();
      if (state.time>1 && dt>.04 && !state.done && quality>.64) {
        if (++slow>=32) { quality *= .82; slow = 0; resize(); }
      } else slow = max(0, slow-.35);

      const t = title ? 0 : reduced ? 1 : ease(0,.96,state.time);
      const {s,side,speed} = state, p = point(s,side);
      const bounce = .085*sin(state.landing*22) * state.landing/.28;
      car.root.position.set(p.x,state.y+.012+bounce,p.z);
      car.root.rotation.set(state.pitch,p.angle-state.steer*.155-state.lateral*.026,
        -state.lateral*.007, 'YXZ');
      car.update(dt,speed,state.steer,state.braking,time);
      shadow(state,p);
      tread(state);

      const narrow = 1-ease(.47,1.18,w/h);
      const titleDistance = 5.65+.62*narrow;
      const spin = .485-.128*narrow + (reduced ? 0 : .043*sin(time*.36));
      const front = point(s+4,side*.45), rear = point(s-7.25,side*.84);
      const ground = deck(s);
      const jump = max(0,state.y-ground);
      const shake = reduced ? 0 : state.bump*.075*sin(state.time*42);
      const viewHeight = 3.32 + .41*narrow + min(jump*.48,1.24);
      camera.position.set(
        mix(-sin(spin)*titleDistance,rear.x+shake,t),
        mix(2.28+narrow*.88,ground+viewHeight+.32*(deck(s-5)-ground),t),
        mix(cos(spin)*titleDistance,rear.z,t));
      zoom += ((state.boost>.15 ? 1 : 0) - zoom)*(1-Math.exp(-dt*6));
      camera.fov = mix(48+18*narrow,55+18*narrow+(reduced?0:zoom*4),t);
      camera.setViewOffset(w,h, w/h > 1.1 ? -w*.178*(1-t) : 0,0,w,h);
      camera.lookAt(mix(0,front.x,t),mix(1.43+.5*narrow,
        ground+.77+.52*(deck(s+6)-ground)+jump*.47,t),mix(0,front.z,t));
      world(state,time,title,camera);
      fx.update(state,dt);
      renderer.render(scene,camera);
    }
    return {draw, paint:car.paint, burst:fx.burst, clear:fx.clear};
  };
})();
