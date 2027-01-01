/* Soft afternoon sky, ripples and floating blossoms. */
(() => {
  const R = globalThis.Rally, T = THREE, K = SS.kit;
  const {point, bamboo, tunnel} = R.route;
  const {sin, cos, PI} = Math;
  function water(scene) {
    const clock = {value:0};
    const material = new T.ShaderMaterial({
      transparent: true, depthWrite:false, uniforms: {clock},
      vertexShader: `
        varying vec3 world;
        void main() {
          world = (modelMatrix * vec4(position,1.)).xyz;
          gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.);
        }`,
      fragmentShader: `
        varying vec3 world;
        uniform float clock;
        void main(){
          vec2 p = world.xz;
          float t = clock;
          float wave = sin(p.y*12.+sin(p.x*3.+t)+t*2.) * cos(p.x*3.-p.y*6.+t);
          wave += .47 * sin(p.y*23.-t*1.8+sin(p.x*6.-t));
          float haze = 1. - normalize(cameraPosition-world).y;
          vec3 color = mix(vec3(.009,.48,.50),vec3(.46,.94,.94),pow(haze,3.)+.095*wave);
          float spark = smoothstep(1.23,1.44,wave);
          gl_FragColor = vec4(color + spark, .33 + .28*haze + spark);
          #include <encodings_fragment>
        }`,
    });
    const pond = new T.Mesh(new T.PlaneGeometry(220,1200),material);
    pond.rotation.x = -PI/2;
    pond.position.set(0,-.62,-490);
    scene.add(pond);
    return time => clock.value = time;
  }

  function sky(scene) {
    const dome = new T.Mesh(new T.SphereGeometry(184,40,20), new T.ShaderMaterial({
      side:T.BackSide, depthWrite:false,
      vertexShader:`
        varying vec3 dir;
        void main(){
          dir = position;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
        }`,
      fragmentShader:`
        varying vec3 dir;
        void main(){
          vec3 v = normalize(dir);
          vec3 col = mix(vec3(1.,.85,.60),vec3(.25,.74,.98),smoothstep(.015,.32,v.y));
          col = mix(col,vec3(.036,.39,.85),smoothstep(.24,.68,v.y));
          float sun = max(0.,dot(v,normalize(vec3(-.28,.36,-1.))));
          col += vec3(1.,.72,.42)*(.55*pow(sun,19.)+.52*pow(sun,190.)+smoothstep(.997,.998,sun));
          gl_FragColor = vec4(col, 1.);
          #include <encodings_fragment>
        }`,
    }));
    const far = new T.Group();
    far.add(dome);
    const clouds = [], hills = [];
    for (let i = 0; i < 32; i++) {
      const a = 2*PI*i/32, h = 18+8*sin(i*9);
      hills.push(K.at(K.ball(1,'#f5e2af',{top:'#9fbfa8',seg:16,rows:10}),
        sin(a)*121,-7,cos(a)*121,0,a,0,32,h,27));
      if (i%2) for (let j=-2; j<=2; j++) {
        const v = a+j*.083, size = 4.5+2*cos(j*1.4+i)+2.6*cos(j);
        clouds.push(K.at(K.ball(1,'#ffe6c5',{top:'#fffefb',seg:12,rows:8}),
          sin(v)*116, 26+14*sin(i*2.6), cos(v)*116,0,v,0,9+size,size,9));
      }
    }
    const mat = new T.MeshBasicMaterial({vertexColors:true, fog:false});
    far.add(new T.Mesh(K.merge(clouds),mat), new T.Mesh(K.merge(hills),mat));
    scene.add(far);
    return camera => far.position.copy(camera.position);
  }

  function petals(scene) {
    const count = 216;
    const shape = new T.SphereGeometry(1,5,3).scale(.073,.011,.043);
    const blossoms = new T.InstancedMesh(shape, new T.MeshBasicMaterial({side:T.DoubleSide}),count);
    blossoms.frustumCulled = false;
    scene.add(blossoms);
    const obj = new T.Object3D(), pink = K.col('#ffb5cd'), cream = K.col('#fff8dc'), lime = K.col('#d6ed6e');
    const shade = new T.Color();
    return (s, time) => {
      const base = point(s);
      for (let i=0; i<count; i++) {
        const distance = ((i*31.372-s%40+40)%40)-5;
        const phase = i * 109.14;
        const x = sin(phase)*11 + sin(time + phase)*1.4;
        const y = 8 - (time*.84 + i*7.09)%9;
        obj.position.set(base.x+x,base.road + y,base.z-distance);
        obj.scale.setScalar(Math.min(1,(distance+5)*.22));
        obj.rotation.set(time*2+phase,phase+time,time*3.1+phase);
        obj.updateMatrix();
        blossoms.setMatrixAt(i,obj.matrix);
        blossoms.setColorAt(i,shade.copy(i%3 ? pink : cream).lerp(lime,bamboo(s)));
      }
      blossoms.instanceMatrix.needsUpdate = blossoms.instanceColor.needsUpdate = true;
      blossoms.visible = s < tunnel[0] || s > tunnel[1];
    };
  }

  function stars(scene) {
    const shape = [];
    for (let i=0; i<10; i++) {
      const r = i%2 ? .275 : .55;
      shape.push([sin(i*PI/5)*r, cos(i*PI/5)*r]);
    }
    const geo = K.merge([
      K.slab(shape,.21,'#f4890d',{r:.077}),
      K.at(K.slab(shape,.08,'#ffdf21',{r:.037}),0,0,.12),
      K.at(K.slab(shape,.02,'#fff68b',{r:.01}),0,.034,.165,0,0,0,.77,.77,1),
    ]);
    const mat = new T.MeshPhongMaterial({vertexColors:true,emissive:K.col('#bf6404'), shininess:42});
    const pieces = R.stars.map(star => {
      const mesh = new T.Mesh(geo,mat);
      const p = point(star.s,star.side);
      mesh.position.set(p.x,p.road,p.z);
      scene.add(mesh);
      return {mesh, p};
    });
    return (state, time, title) => {
      pieces.forEach(({mesh,p}, i) => {
        const star = R.stars[i];
        mesh.visible = !title && i>=state.next && star.s-state.s<74;
        if (!mesh.visible) return;
        mesh.position.y = p.road + (star.high ? 3.4 : 1.02) + .137*sin(time*3.5 + i);
        mesh.rotation.set(0,p.angle+.67*sin(time*3.1+i),.12*sin(time*3.8+i));
      });
    };
  }

  R.createWorld = scene => {
    const skyView = sky(scene), ripples = water(scene), breeze = petals(scene), coins = stars(scene);
    const track = R.createTrack(scene);
    const garden = R.createGarden(scene,R.route);
    const landmarks = R.createLandmarks(scene,R.route);
    const sun = new T.DirectionalLight(K.col('#ffefd7'),.88);
    const ambient = new T.HemisphereLight(K.col('#fffaff'),K.col('#ffdec0'),.79);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1536,1536);
    Object.assign(sun.shadow.camera,{near:1,far:90,left:-20,right:20,top:20,bottom:-20});
    sun.shadow.normalBias = .032;
    sun.shadow.bias = -.00024;
    scene.add(sun, sun.target, ambient);
    const orchardFog = K.col('#ffe6bc'), groveFog = K.col('#c4e3ab');
    scene.fog = new T.Fog(orchardFog,18,102);
    return (state, time, title, camera) => {
      const s = state.s, center = point(s+8);
      sun.target.position.set(center.x, center.road, center.z);
      sun.position.copy(sun.target.position).add(new T.Vector3(-19,29,14));
      scene.fog.color.copy(orchardFog).lerp(groveFog,bamboo(s));
      skyView(camera);
      ripples(time);
      breeze(s,time);
      coins(state,time,title);
      track(s);
      garden(s,time);
      landmarks(s,time);
    };
  };
})();
