/* Poly Haven colour, roughness and tangent-space normal scans. The road uses
   identical sample coordinates on all three maps, including each row blend. */
(() => {
  const C = globalThis.City, T = THREE, K = SS.kit;
  C.loadScans = async () => {
    const loader = new T.TextureLoader();
    async function set(name, rate) {
      const [map,normalMap,roughnessMap] = await Promise.all(['diff','nor_gl','rough'].map(async channel => {
        const key = name+'_'+channel+'_1k.jpg';
        const texture = await loader.loadAsync(C.embedded?.[key] || 'city/maps/'+key);
        texture.wrapS = texture.wrapT = T.RepeatWrapping;
        texture.repeat.set(rate,rate);
        texture.anisotropy = 4;
        if (channel==='diff') texture.encoding = T.sRGBEncoding;
        return texture;
      }));
      return new T.MeshStandardMaterial({map,normalMap,roughnessMap});
    }
    const [road,concrete] = await Promise.all([set('asphalt_03',1/2.3),set('concrete',1/3)]);
    return {road,concrete};
  };

  // Anchoring each band to the street, instead of to the camera, keeps the
  // grit stationary between frames. Mip levels converge before the horizon.
  const functions = `
    uniform sampler2D reflection;
    uniform vec2 bufferSize;
    uniform float gloss;
    uniform float finish;
    float hash(float i) {
      vec3 v=fract(vec3(i)*vec3(.1031,.103,.0973));
      v+=dot(v,v.yzx+33.33);
      return fract((v.x+v.y)*v.z);
    }
    float band(float d, float width) {
      float a = max(fwidth(d)*.6,.002);
      return 1.-smoothstep(width-a,width+a,abs(d));
    }
    vec2 shiftRow(float i) {return vec2(hash(i),hash(i+81.3));}
    vec4 scan(sampler2D m,vec2 a,vec2 b,float f){
      return mix(texture2D(m,a),texture2D(m,b),f);
    }
  `;
  const pavement = `
    float row=floor(vUv.y);
    vec2 a=vUv+shiftRow(row);
    vec2 b=vUv+shiftRow(row+1.);
    float blend=smoothstep(.74,1.,fract(vUv.y));
    vec3 gravel=scan(map,a,b,blend).rgb;
    vec2 street=vUv*2.3;
    float x=abs(street.x), z=street.y, depth=length(vViewPosition);
    float wear=smoothstep(.035,.27,gravel.g);
    float chip=clamp(.46+1.45*wear,.38,1.);
    float block=floor(z/19.);
    float crack=(gravel.r-gravel.b)*.27;
    float patchX=street.x-11.*(hash(block)-.5)+crack;
    float patchZ=mod(z,19.)-9.5+crack;
    float edge=max(abs(patchX)-.92,abs(patchZ)-(.83+hash(block+4.)*2.7));
    float repairMask=1.-smoothstep(-.03,.01,edge);
    float lane=abs(mod(street.x,4.)-2.);
    float tireLine=1.-smoothstep(.07,.42,abs(lane-.85)+.09*sin(z*.24));
    float mark=band(lane-2.,.071)*step(4.,mod(z+1.,8.));
    float curb=band(x-7.88,.092);
    float joints=band(abs(mod(z,13.8)-6.9)+crack,.015);
    float curbGrime=smoothstep(6.95,8.65,x);
    float streetGap=abs(mod(z+138.,276.)-138.);
    float stripes=step(.22,abs(mod(x,.88)-.44))*band(streetGap-14.,1.65);
    float flag=band(z-finish,1.2)*mod(floor(street.x/.6)+floor((z-finish)/.6),2.);
    float stripe=max(max(stripes,flag),mark);
    vec3 base=gravel*vec3(.47,.51,.57);
    base*=1.-.3*repairMask-.33*band(edge,.026)-.36*joints-.19*tireLine-.42*curbGrime;
    base*=1.+.066*sin(z*1.8+x*4.)+.065*sin(z*.73-x*3.);
    base=mix(base,vec3(.79,.81,.78),stripe*chip*.85);
    base=mix(base,vec3(.96,.52,.055),curb*chip);
    diffuseColor.rgb*=base;
    float wetness=clamp(.58+.25*sin(z*.68+sin(x*6.))+.14*cos(x*4.2+z*.77)
                        -.33*tireLine-.18*repairMask-.16*stripe,.05,.95);
  `;
  function shade(road, reflection, bufferSize, gloss) {
    road.normalScale.set(.62,.62);
    road.onBeforeCompile = shader => {
      Object.assign(shader.uniforms,{
        reflection:{value:reflection}, bufferSize:{value:bufferSize}, gloss, finish:{value:C.finish}
      });
      const bump = T.ShaderChunk.normal_fragment_maps
        .replaceAll('texture2D( normalMap, vUv )','scan(normalMap,a,b,blend)')
        .replace('mapN.xy *= normalScale;', 'mapN.xy *= normalScale * (1.-smoothstep(4.,50.,depth)) * (1.-.45*wetness);');
      shader.fragmentShader = functions + shader.fragmentShader
        .replace('#include <map_fragment>',pavement)
        .replace('#include <normal_fragment_maps>',bump)
        .replace('#include <roughnessmap_fragment>',`
          float roughnessFactor=clamp(.14+scan(roughnessMap,a,b,blend).g*.75-.37*wetness,.21,.86);
        `)
        .replace('#include <output_fragment>',`
          vec2 screen=gl_FragCoord.xy/bufferSize;
          vec2 offset=normal.xy*vec2(.016,.035) * (1.-smoothstep(2.,40.,depth));
          vec2 uvMirror=vec2(1.-screen.x,screen.y)+offset;
          vec3 shine=texture2D(reflection,uvMirror).rgb;
          float facing=clamp(dot(normalize(vViewPosition),normal),0.,1.);
          float amount=(.048+.23*pow(1.-facing,3.))*wetness*gloss;
          outgoingLight=mix(outgoingLight, min(shine,vec3(1.65)), amount);
          #include <output_fragment>
        `);
    };
  }

  C.softenConcrete = (scene, concrete) => {
    // MeshStandardMaterial.clone does not copy shader hooks.
    scene.traverse(obj => {
      const mat=obj.material;
      if (!mat || mat.normalMap!==concrete.normalMap) return;
      mat.normalScale.set(.74,.74);
      mat.onBeforeCompile = shader => {
        const bump=T.ShaderChunk.normal_fragment_maps.replace('mapN.xy *= normalScale;',
          'mapN.xy *= normalScale * (1.-smoothstep(8.,90.,length(vViewPosition)));');
        shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_maps>',bump);
      };
    });
  };

  C.createRoad = (scene, maps, reflection, bufferSize, gloss) => {
    const {road,concrete} = maps;
    shade(road,reflection,bufferSize,gloss);
    const g=new T.PlaneGeometry(17,640).rotateX(-Math.PI/2);
    const uv=g.attributes.uv, pos=g.attributes.position;
    for (let i=0;i<uv.count;i++) uv.setXY(i,pos.getX(i),-pos.getZ(i));
    const asphalt=new T.Mesh(g,road);
    asphalt.receiveShadow=true;
    scene.add(asphalt);

    function copies(geometry,mat,n) {
      const mesh=new T.InstancedMesh(geometry,mat,n);
      mesh.frustumCulled=false;
      mesh.receiveShadow=true;
      scene.add(mesh);
      return mesh;
    }
    const slab=new T.BoxGeometry(7.5,.16,5.9);
    const st=slab.attributes.uv;
    for (let i=0;i<st.count;i++) st.setXY(i,st.getX(i)*7.5,st.getY(i)*5.9);
    const paving=copies(slab,concrete,208);
    const junction=new T.PlaneGeometry(150,42).rotateX(-Math.PI/2);
    const coords=junction.attributes.uv;
    for (let i=0;i<coords.count;i++) coords.setXY(i,coords.getX(i)*150,coords.getY(i)*42);
    const sideStreet=road.clone();
    sideStreet.map=road.map.clone();
    sideStreet.color=K.col('#b1bcc5');
    sideStreet.normalScale.set(.33,.33);
    const cross=copies(junction,sideStreet,3);
    const grill=[K.paint(new T.BoxGeometry(.46,.024,1.3),'#171d22')];
    for (let j=-6;j<=6;j++) grill.push(K.at(K.paint(new T.BoxGeometry(.397,.015,.043),'#899190'),0,.013,j*.094));
    const drains=copies(K.merge(grill),new T.MeshStandardMaterial({
      vertexColors:true,metalness:.83,roughness:.30
    }),64);
    const m=new T.Matrix4();
    let last;
    return {
      asphalt,
      update(s) {
        const n=Math.floor(s/6);
        if (n===last) return;
        last=n;
        // Keep a fixed origin for the scan, independent of the recycled mesh.
        asphalt.position.z=-s-250;
        road.map.offset.y=-asphalt.position.z/2.3;
        paving.count=drains.count=cross.count=0;
        for (const side of [-1,1]) {
          for (let k=n-6;k<=n+91;k++) {
            if (Math.abs(k-Math.round(k/46)*46)<=3) continue;
            paving.setMatrixAt(paving.count++,m.makeTranslation(12.25*side,.08,-k*6));
            if (k%4===1) drains.setMatrixAt(drains.count++,m.makeTranslation(8.16*side,-.009,-k*6));
          }
        }
        for (let k=Math.floor(s/276);k<=Math.floor(s/276)+2;k++)
          cross.setMatrixAt(cross.count++,m.makeTranslation(0,-.008,-276*k));
        for (const batch of [paving,drains,cross]) batch.instanceMatrix.needsUpdate=true;
      },
    };
  };
})();
