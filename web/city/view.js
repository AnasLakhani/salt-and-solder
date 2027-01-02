/* Sun and local shadow camera, sky reflections, and the low chase camera. */
(() => {
  const C=globalThis.City, T=THREE, K=SS.kit;
  const {min,max,sin,cos,PI,exp}=Math;
  const mix=(a,b,t)=>a+(b-a)*t;
  const ease=x=>{const t=C.clamp(x,0,1);return t*t*(3-2*t);};

  function environment() {
    // A static panorama gives the glass and polished metal high-contrast
    // highlights at any camera angle, including the close side view.
    const canvas=document.createElement('canvas');
    canvas.width=1024; canvas.height=512;
    const ctx=canvas.getContext('2d'), g=ctx.createLinearGradient(0,0,0,512);
    for(const [y,c] of [[0,'#7194bc'],[.39,'#e5f3ff'],[.48,'#fff7ea'],[.53,'#5a6167'],[1,'#25272e']])
      g.addColorStop(y,c);
    ctx.fillStyle=g;
    ctx.fillRect(0,0,1024,512);
    for (let i=0;i<24;i++) {
      const x=45*i, top=94+Math.sin(i*14.2)*64;
      ctx.fillStyle=['#384754','#8197ad','#405061','#223441'][i%4];
      ctx.fillRect(x,top,38,272-top);
      ctx.fillStyle='#dce8f5';
      ctx.fillRect(x,top,3,272-top);
      for(let j=top+4;j<265;j+=8) ctx.fillRect(x,j,38,1);
    }
    const tex=new T.CanvasTexture(canvas);
    tex.mapping=T.EquirectangularReflectionMapping;
    tex.encoding=T.sRGBEncoding;
    return tex;
  }

  function contact() {
    // Soft baked contact, with four denser spots where the rubber meets the road.
    const canvas=document.createElement('canvas');
    canvas.width=192; canvas.height=320;
    const ctx=canvas.getContext('2d');
    function ellipse(x,y,w,h,alpha) {
      ctx.save();
      ctx.translate(x,y);ctx.scale(w,h);
      const gradient=ctx.createRadialGradient(0,0,.1,0,0,1);
      gradient.addColorStop(0,'rgba(0,0,0,'+alpha+')');
      gradient.addColorStop(.56,'rgba(0,0,0,'+alpha*.8+')');
      gradient.addColorStop(1,'rgba(0,0,0,0)');
      ctx.fillStyle=gradient;ctx.fillRect(-1,-1,2,2);
      ctx.restore();
    }
    ellipse(96,160,95,160,.97);
    ellipse(96,160,73,150,.94);
    for (const x of [47,145]) for (const y of [80,241]) ellipse(x,y,27,27,1);
    return new T.Mesh(new T.PlaneGeometry(3.2,5.45).rotateX(-PI/2),
      new T.MeshBasicMaterial({map:new T.CanvasTexture(canvas),transparent:true,depthWrite:false}));
  }

  C.createView = async canvas => {
    const maps=await C.loadScans();
    const renderer=new T.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'});
    renderer.outputEncoding=T.sRGBEncoding;
    renderer.toneMapping=T.ACESFilmicToneMapping;
    renderer.toneMappingExposure=1.03;
    renderer.shadowMap.enabled=true;
    renderer.shadowMap.type=T.PCFSoftShadowMap;
    const scene=new T.Scene(),camera=new T.PerspectiveCamera(56,1,.048,630);
    const mirror=camera.clone(), target=new T.Vector3(), resolution=new T.Vector2();
    const reflection=new T.WebGLRenderTarget(512,256), gloss={value:1};
    scene.environment=environment();
    scene.background=K.col('#accde2');
    scene.fog=new T.Fog(K.col('#c4d7e6'),17,445);
    const sun=new T.DirectionalLight(K.col('#fff0de'),1.72);
    sun.castShadow=true;
    sun.shadow.mapSize.set(2048,2048);
    Object.assign(sun.shadow.camera,{left:-16,right:16,bottom:-16,top:16,near:2,far:83});
    sun.shadow.bias=-.00015;
    sun.shadow.normalBias=.009;
    const height=55*PI/180;
    const lightOffset=new T.Vector3(cos(height)*.8,sin(height),cos(height)*.6).multiplyScalar(36);
    scene.add(sun,sun.target,new T.HemisphereLight(K.col('#f2f8ff'),K.col('#c0b9b4'),.94));
    const street=C.createStreet(scene,maps.concrete), towers=C.createTowers(scene,maps.concrete);
    const road=C.createRoad(scene,maps,reflection.texture,resolution,gloss);
    C.softenConcrete(scene,maps.concrete);
    const shadow=contact();
    function add(hex,hero=false) {
      const model=C.createCar(hex,hero), patch=shadow.clone();
      scene.add(model.root,patch);
      return {...model,patch};
    }
    const hero=add('#e51109',true);
    const rivals=C.newRace().rivals.map(c=>add(c.color));
    const all=[hero,...rivals];
    const sideTarget=new T.Vector3(),sideEye=new T.Vector3();
    let w,h,quality=1,slow=0,follow=2,frame=0;
    const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
    function resize() {
      w=innerWidth; h=innerHeight;
      renderer.setPixelRatio(min(2,devicePixelRatio,Math.sqrt(1850000/(w*h)))*quality);
      renderer.setSize(w,h,false);
      renderer.getDrawingBufferSize(resolution);
      reflection.setSize(Math.ceil(resolution.x*.34),Math.ceil(resolution.y*.34));
    }

    function draw(r,dt,time,cam,grid,fraction=0) {
      if (w!==innerWidth || h!==innerHeight) resize();
      // Fill in the movement between physics steps, especially at 0.1×.
      // Preserve the fixed-step gaps so position changes match the sound cue.
      const roll=r.v*fraction, s=r.s+roll, x=r.x, slowCam=ease(cam);
      const portrait=ease((1.22-w/h)/.76), intro=grid ? 0 : ease(r.time/1.8);
      sun.target.position.set(0,0,-s-5);
      sun.position.copy(sun.target.position).add(lightOffset);
      street(s,time); towers(s); road.update(s);
      function place(model,state,player=false) {
        const d=state.s-r.s;
        const show=d>-12 && d<250;
        const root=model.root;
        root.visible=model.patch.visible=show;
        if (!show) return;
        const sway=player ? r.vx : 0;
        root.position.set(state.x,.003,-state.s-roll);
        root.rotation.set(player && r.brake ? -.009 : 0,-sway*.018,sway*.002,'YXZ');
        model.patch.position.set(state.x,.008,-state.s-roll);
        model.patch.rotation.y=root.rotation.y;
        model.update(state.s+roll,player ? r.steer : 0,player && r.brake);
      }
      place(hero,r,true);
      rivals.forEach((car,i)=>place(car,r.rivals[i]));
      if (grid || dt>.3) follow=x;
      follow += (x-follow)*(1-exp(-dt*9));
      const shake=reduced?0:r.hit*.061*sin(time*61);
      camera.aspect=w/h;
      const baseFov=mix(48,58,intro)+portrait*17;
      camera.fov=mix(baseFov,40+portrait*18,slowCam);
      camera.updateProjectionMatrix();
      const orbit=grid && !reduced?.21*sin(time*.38):0;
      camera.position.set(follow-(1-intro)*(.96+orbit)+shake,
        mix(1.39,1.98,intro)+portrait*.28,-s+mix(5.28,6.46,intro)+portrait*.96+max(0,.46-w/h)*7);
      target.set(x+(1-intro)*(.56+.41*portrait), mix(.92,1.13,intro),-s-mix(2.6,6,intro));
      sideEye.set(1.59+portrait*.15,.49,2.49).applyQuaternion(hero.root.quaternion).add(hero.root.position);
      sideTarget.set(.87,.415,1.596).applyQuaternion(hero.root.quaternion).add(hero.root.position);
      camera.position.lerp(sideEye,slowCam);
      target.lerp(sideTarget,slowCam);
      camera.lookAt(target);

      // One reduced-resolution planar reflection, reusing the main sun map.
      // On slower devices, fall back to the environment reflection alone.
      if (gloss.value && (++frame%2===1 || quality>.87)) {
        mirror.copy(camera);
        mirror.position.y*=-1;
        mirror.up.set(0,-1,0);
        mirror.lookAt(target.x,-target.y,target.z);
        road.asphalt.visible=false;
        for(const car of all) car.patch.visible=false;
        renderer.shadowMap.autoUpdate=false;
        renderer.setRenderTarget(reflection);
        renderer.render(scene,mirror);
        renderer.setRenderTarget(null);
        renderer.shadowMap.autoUpdate=true;
        road.asphalt.visible=true;
        for(const car of all) car.patch.visible=car.root.visible;
      }
      renderer.render(scene,camera);
    }

    function adapt(dt) {
      slow=dt>.038 ? slow+1 : max(0,slow-.45);
      if (slow<26) return;
      slow=0;
      if (quality>.69) { quality*=.82;resize(); }
      else gloss.value=0;
    }
    return {draw,adapt};
  };
})();
