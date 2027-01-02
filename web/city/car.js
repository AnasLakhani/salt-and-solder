/* Metres, front along -Z. The two moulds and their materials are shared.
   Each car keeps only its paint, lamp intensity and moving wheel transforms. */
(() => {
  const C = window.City = window.City || {};
  const T = THREE, K = SS.kit;
  const { abs, max, min, sin, cos, PI, sqrt } = Math, tau = PI * 2, half = PI / 2;
  const { at, tube, col, lathe, torus, slab } = K;
  const white = '#ffffff', ink = '#101218', steel = '#8d969e';
  const mix = (a, b, t) => a + (b - a) * t;
  function ease(a, b, x) {
    const t = max(0, min(1, (x - a) / (b - a)));
    return t * t * (3 - 2 * t);
  }
  function surface(n, m, sample, reverse = false) {
    const geo = new T.PlaneGeometry(1, 1, n, m), p = geo.attributes.position;
    for (let j = 0; j <= m; j++) for (let i = 0; i <= n; i++) {
      p.setXYZ(j * (n + 1) + i, ...sample(i / n, j / m));
    }
    if (!reverse) geo.index.array.reverse();
    geo.computeVertexNormals();
    return geo;
  }
  // A cardinal spline through stations. Consistent station parameters let the
  // upper panels, sills, wheel openings and carbon liners meet on one seam.
  function section(rows, t) {
    const k = t * (rows.length - 1), i = min(Math.floor(k), rows.length - 2);
    const a = rows[max(0, i - 1)], b = rows[i], c = rows[i+1], d = rows[min(i+2, rows.length-1)];
    const s = k - i;
    return b.map((x, j) => x + .5 * s * ((c[j] - a[j]) + s * (2*a[j] - 5*x + 4*c[j] - d[j]
      + s * (3*(x - c[j]) + d[j] - a[j]))));
  }
  const strut = (side, points, w, x, color) => at(slab(points, w, color, {r:.003}), side*x, 0, 0, 0, -half);
  const bar = (w, h, d, color, r = .006) => K.box(w, h, d, color, {r, k:1});
  const band = (path, r, tone, segments = 12) => tube(path, r, tone, {len:segments, seg:6});

  // Bake the soft occlusion at the arch lips, recesses, undertray and ground.
  function bake(parts,color=white) {
    for (const g of parts) if (!g.attributes.color) K.paint(g,color);
    const g = K.merge(parts), { position:p, color:c } = g.attributes;
    const uv = new Float32Array(2*p.count);
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = abs(x);
      const dz = min(abs(z-1.383), abs(z+1.358));
      const arch = Math.hypot(dz, y - .354);
      const well = ease(.59,.71,a) * ease(1.012,.91,a) * ease(.46,.395,arch);
      const cavity = ease(.4,.125,y) * ease(.98,.46,a);
      const bottom = ease(.08,.38,y);
      const ao = (.16 + .84*bottom) * (1 - .92*well) * (1 - .84*cavity);
      c.setXYZ(i, ao*c.getX(i), ao*c.getY(i), ao*c.getZ(i));
      // Oblique projection follows long panels without normal-dependent seams.
      uv[2*i] = x + y*.65;
      uv[2*i+1] = z - y*.76;
    }
    let start=0;
    for (const part of parts) {
      if (part.userData.panel) uv.set(part.attributes.uv.array,start);
      start+=part.attributes.position.count*2;
    }
    g.setAttribute('uv', new T.BufferAttribute(uv, 2));
    return g;
  }

  function body(hero) {
    const paint = [], carbon = [], metal = [], glass = [], tail = [], lamps = [];
    const rows = hero ? 154 : 70;
    // z, half width, centre, shoulder crest, lower return. The rear shoulder
    // stays above the tyre all the way to the cutaway tail.
    const stations = [
      [-2.30,.674,.259,.266,.153],[-2.235,.854,.354,.427,.122],
      [-2.04,.93,.401,.542,.098],[-1.82,.97,.453,.667,.107],
      [-1.67,.987,.489,.743,.116],[-1.36,.993,.543,.808,.121],
      [-1.05,.967,.572,.759,.131],[-.82,.924,.589,.692,.131],
      [-.48,.896,.602,.633,.131],[.16,.878,.611,.606,.138],
      [.55,.916,.632,.647,.161],[.82,.985,.661,.749,.151],
      [1.09,1.026,.667,.849,.152],[1.39,1.04,.663,.884,.165],
      [1.64,1.024,.674,.858,.574],[1.89,.987,.698,.825,.598],
      [2.1,.967,.779,.822,.614],[2.168,.94,.79,.808,.624],
    ];
    function cut(z, bottom) {
      const d = min(abs(z-1.383), abs(z+1.358));
      const opening = .354 + sqrt(max(0,.41**2 - d*d));
      return mix(bottom, max(opening,bottom), ease(.452,.405,d));
    }
    const sections = Array.from({length: rows+1}, (_, i) => {
      const [z,w,c,h,b] = section(stations,i/rows), low = cut(z,b);
      const arch = ease(.45,.75, low), heel = h-low;
      return { z, contour:[
        [0,c], [.32*w,c-.012], [.53*w,mix(c,h,.21)-.017], [.72*w,mix(c,h,.83)],
        [.845*w,h],[.931*w,h-.095*heel],[.987*w,h-.28*heel],
        [w,h-.48*heel], [.989*w,h-.76*heel], [w*(.933+arch*.058),low],
      ]};
    });
    const shell = (u,v) => {
      const {z,contour} = sections[Math.round(v*rows)];
      const [x,y] = section(contour,u);
      return [x,y,z - .084 * x*x * ease(1.78,2.17,z)];
    };
    for (const side of [-1,1]) {
      const flip = side > 0;
      const steps = hero ? 36 : 15;
      const panel=surface(steps,rows,(u,v)=>{
        const [x,y,z] = shell(u,v);
        return [x*side,y,z];
      },flip);
      // Unroll across the hips by arc length so rain beads stay round.
      const {position:p,uv} = panel.attributes;
      let distance=0;
      for(let i=0;i<p.count;i++) {
        if(i%(steps+1)===0) distance=0;
        else distance+=Math.hypot(p.getX(i)-p.getX(i-1),p.getY(i)-p.getY(i-1));
        uv.setXY(i,side*distance,p.getZ(i));
      }
      panel.userData.panel=true;
      paint.push(panel);
      carbon.push(surface(4, rows, (u,v) => {
        const [x,y,z] = shell(1,v);
        const inner = mix(.536,.677,ease(-.59,-.89,z));
        return [side*mix(x,inner,u), y - .044 * ease(0,.14,u),z];
      }, flip));
      // Inner wheel-well walls stop short of the tyres.
      carbon.push(surface(2,rows,(u,v) => {
        const [,y,z] = shell(1,v);
        return [mix(.536,.677,ease(-.59,-.89,z))*side,mix(y-.044,.103,u),z];
      },flip));
      const rim = [[-.959,.123,.892],[-.52,.098,.919],[.39,.091,.929],[.926,.107,.99]];
      carbon.push(surface(7,20,(u,v)=>{
        const [z,y,x] = section(rim,v);
        return [side*(x-.2*u), y+.08*(1-u)**4, z];
      },flip));
      if (hero) {
        // Fixed rear caliper, visible through the spinning forged spokes.
        metal.push(at(bar(.029,.202,.081,'#ffa94b',.012),side*.954,.367,1.535,-.07));
        for (let j=0;j<3;j++) {
          metal.push(at(bar(.009,.026,.061,'#ca773e',.004),side*.97,.321+j*.043,1.54));
        }
      }
      // The scoop, its shadowed throat and the long return into the door.
      const intake = [[-.62,.894,.354,.342],[.01,.892,.455,.212],[.37,.909,.535,.185],
        [.63,.954,.583,.206],[.842,.994,.64,.374],[.9,.997,.652,.579]];
      carbon.push(surface(6,28,(u,v) => {
        const [z,x,h,b] = section(intake,v);
        return [side*(x+.005*sin(u*PI)),mix(h,b,u),z];
      },flip));
      paint.push(band([[.882*side,.323,-.61],[.91*side,.222,.02],[.935*side,.219,.37],
        [.976*side,.302,.65],[1.002*side,.585,.856]],.017,white,20));
      // Recessed mirror and short stalk.
      carbon.push(band([[side*.786,.628,-.586],[side*.961,.727,-.657],[side*1.043,.744,-.631]],.014,ink));
      paint.push(at(K.ball(1,white),side*1.025,.762,-.617,0,side*.18,.09*side,.108,.043,.063));
      glass.push(at(K.ball(1,'#b4c3cf'),side*1.031,.763,-.579,0,side*.18,0,.091,.035,.031));
    }
    carbon.push(at(bar(1.144,.134,4.17,ink,.052),0,.177,-.02));

    // Glasshouse loft. The coloured rails wrap the windscreen and flow into
    // the buttresses, leaving the centre open for the engine cover.
    const canopy = [
      [-1.19,.402,.54,.523],[-1.04,.637,.601,.54],[-.867,.706,.729,.582],
      [-.526,.719,.969,.603],[-.224,.714,1.116,.592],[.084,.702,1.153,.59],
      [.411,.688,1.117,.596],[.729,.665,1.023,.62],[1.07,.62,.884,.627],
      [1.49,.568,.721,.626],[1.713,.53,.656,.621],
    ];
    function pane(side,u,v,margin=0) {
      const [z,w,h,b] = section(canopy,v);
      const [x,y] = section([[0,h],[.36*w,h-.014],[.64*w,h-.052],[.752*w,mix(h,b,.186)-.017],
        [.833*w,mix(h,b,.627)],[.975*w,mix(h,b,.888)],[w,b]],u);
      return [side*(x+margin*u),y+margin*(1-u*.56),z];
    }
    for (const side of [-1,1]) {
      const flip = side>0;
      glass.push(surface(hero?24:12,hero?48:22,(u,v)=>pane(side,u,v),flip));
      paint.push(surface(14,17,(u,v)=>pane(side,u*.42,mix(.399+u*u*.05,.573-u*u*.019,v),.009),flip));
      paint.push(surface(5,36,(u,v)=>pane(side,mix(.382,.454,u)+.412*(2*v-1)**4,.136+v*.79,.01),flip));
      carbon.push(surface(3,14,(u,v)=>pane(side,.39+u*.61,.584+v*.021+u*.082,.009),!flip));
    }

    // Rear deck, louvres, fascia and open lower diffuser.
    for (let j=0;j<6;j++) {
      const z = 1.14+j*.128, y = max(.701,.9-(z-1.14)*.38);
      carbon.push(at(bar(.767-j*.024,.024,.102,'#31373c'),0,y,z,.18));
    }
    const cap = surface(60,12,(u,v)=>{
      const [x,y,z] = shell(abs(u*2-1),1);
      return [u<.5?-x:x,mix(y,.616,v),z+.024*sin(v*PI)];
    },true);
    paint.push(cap);
    carbon.push(surface(58,6,(u,v)=>{
      const a = 2*u-1;
      return [a*.925, mix(.748+.022*a*a-.036*a**12, .443+.158*abs(a)**3,v),
        2.215-.097*a*a-.034*v];
    },true));
    carbon.push(at(bar(1.161,.31,.632,ink,.047),0,.383,1.885));
    // Rising floor and individually profiled vertical strakes.
    carbon.push(surface(28,10,(u,v)=>{
      const a = 2*u-1;
      return [a*(.54+.072*v),.105+.188*v*v+.065*a*a*v,1.43+.823*v];
    }));
    for (let i=-3;i<=3;i++) {
      // Rolled edge catches a narrow highlight on each diffuser strake.
      metal.push(band([[.184*i,.083,2.298],[.184*i,.17,2.289],[.184*i,.293,2.218]],
        .004,'#55595f',4));
      carbon.push(strut(1,[[1.52,.109],[1.791,.074],[2.299,.082],[2.286,.193],
        [2.198,.329],[2.083,.318],[1.846,.205]],.018,.184*i,'#383d43'));
    }
    for (const side of [-1,1]) {
      // Black recess, brushed housing, unbroken light guide and its inner ring.
      const x=.734*side;
      const lamp = (geo,z) => at(geo,x,.673,z,0,side*.105,-side*.098,1,.626,1);
      metal.push(lamp(K.cyl(.197,.196,.072,'#383f4b',{seg:48}).rotateX(half),2.152));
      glass.push(lamp(K.cyl(.169,.169,.042,'#31151b',{seg:48}).rotateX(half),2.186));
      tail.push(lamp(torus(.155,.015,white,{seg:hero?72:36}),2.21),
        lamp(torus(.13,.0045,white,{seg:hero?64:32}),2.21));
      // Dark turbine centre and a secondary specular lip inside each ring.
      metal.push(lamp(torus(.105,.006,'#7b3037',{seg:32,rows:5}),2.211));
      if(hero) for(let j=0;j<16;j++) {
        metal.push(lamp(at(K.paint(new T.BoxGeometry(.011,.051,.007),'#a12529'),0,.077,.002,0,0,.27)
          .rotateZ(j*tau/16),2.213));
      }
      // Hollow flared twin exhausts. The black return sits inside the rolled lip.
      metal.push(at(lathe([[.087,0],[.093,.096],[.099,.154],[.095,.158],[.086,.157],
        [.079,.14],[.077,.042]],'#c3c0ba',{seg:hero?48:22}),side*.211,.508,2.113,half));
      carbon.push(at(K.cyl(.081,.083,.084,'#020304',{seg:24}),side*.211,.508,2.152,half));
      metal.push(at(torus(.093,.005,steel,{seg:24}),side*.211,.508,2.264));
      // Side ducts turn inward above the exposed tread.
      paint.push(band([[.915*side,.596,2.132],[.793*side,.542,2.16],
        [.632*side,.504,2.184],[.572*side,.371,2.196],[.56*side,.318,2.21]],.022,white,22));
      for (let j=0;j<4;j++) {
        carbon.push(at(bar(.215,.013,.045,'#41474c'),side*.456,.506+j*.065,2.194,0,.081*side));
      }
    }
    // Fine hexagon grille under the central wing mounts. Geometry is used
    // only on the close car; the distant mould keeps its carbon backing.
    if(hero) {
      const cell=.017;
      for(let row=0;row<4;row++) for(let col=-10;col<=10;col++) {
        const x=(col+(row%2)*.5)*cell*1.73;
        metal.push(at(torus(cell,.00164,'#6a6d72',{seg:6,rows:3}),x,.645+.0255*row,
          2.222-.102*x*x-(3-row)*.004,0,.204*x,half));
      }
    }
    for (let i=-3;i<=3;i++) tail.push(at(bar(.017,.046,.014,white),i*.022,.347,2.219));

    // Closed airfoil loop. Each section is a cambered blade with a thin
    // trailing edge. Its ends fold down and back into the lower span.
    const loop = [[0,1.094],[.454,1.11],[.821,1.136],[.953,1.136],[1.008,1.099],
      [1.018,1.012],[.968,.964],[.837,.949],[.52,.921],[0,.919]];
    for (const side of [-1,1]) {
      const wing = (u,v) => {
        const [x,y] = section(loop,v), a = tau*u;
        const [x0,y0] = section(loop,max(0,v-.002)), [x1,y1] = section(loop,min(1,v+.002));
        const nx = y0-y1, ny = x1-x0, den = Math.hypot(nx,ny);
        const chord = (.126-.036*ease(.66,.87,v)) * (1+.23*x*x);
        const t = (.017+.006*cos(a))*sin(a) - .008*sin(a)**2 + .016*cos(a)*ny/den;
        return [side*(x+nx*t/den),y+ny*t/den,2.056-.104*x*x+chord*cos(a)];
      };
      const bend = (a,b,n) => surface(hero?18:10,n,(u,v)=>wing(u,mix(a,b,v)),side>0);
      carbon.push(bend(0,.31,hero?28:12),bend(.754,1,hero?20:10));
      paint.push(bend(.31,.754,hero?34:16));
      carbon.push(strut(side,[[1.49,.697],[1.74,.715],[2.008,.914],[2.126,.923],[2.087,.885],
        [1.837,.731],[1.814,.633],[1.598,.619]],.027,.393,'#2b2f34'));
      metal.push(at(bar(.059,.039,.237,'#555960'),side*.393,.706,1.697));
    }

    // Low front edge and carbon lip. Lamps are two interrupted blades per side.
    paint.push(surface(54,7,(u,v)=>{
      const [x,y,z] = shell(abs(2*u-1),0);
      return [u<.5?-x:x,mix(y,.115,v),z+.01*v];
    }));
    carbon.push(surface(40,7,(u,v)=>{
      const a = 2*u-1;
      return [a*.936, .09+.035*a*a, -2.339+.203*a*a+.506*v];
    },true));
    carbon.push(at(bar(1.32,.115,.193,ink,.033),0,.169,-2.219));
    for (const side of [-1,1]) {
      const path = [[.483,.348,-2.238],[.648,.39,-2.236],[.804,.443,-2.17],[.871,.495,-2.053]];
      const blade = (h,z) => path.map(([x,y,d])=>[x*side,y+h,d+z]);
      glass.push(band(blade(0,0),.048,'#101827'));
      lamps.push(band(blade(.024,-.045),.009,white),band(blade(.046,-.028),.006,white));
      for(const p of [path[0],path[3]]) glass.push(at(K.ball(.048,'#15191e',{seg:10,rows:8}),p[0]*side,p[1],p[2]));
      carbon.push(band([[.775*side,.136,-2.158],[.83*side,.135,-2.196],[.932*side,.221,-2.001]],
        .015,'#303237'));
      // Slits for extracting air from the top of the front wheel wells.
      for(let i=0;i<3;i++) {
        const z=-1.347+i*.076;
        carbon.push(at(bar(.123,.018,.029,'#14161a'),.829*side,.806-.007*i*i,z,.145*i,0,.015));
      }
    }
    return { paint:bake(paint), carbon:bake(carbon,"#23252a"), metal:bake(metal),
      glass:bake(glass), tail:bake(tail), lamps:bake(lamps) };
  }

  // Rotationally symmetric sidewalls with a recess for the bead and rolled
  // alloy rims. The brake rotor sits behind ten swept split spokes.
  function rim(hero) {
    const seg = hero ? 64 : 24;
    const tire = [
      lathe([[.244,-.166],[.277,-.18],[.31,-.176],[.335,-.169],[.345,-.153],[.332,-.149],
        [.332,.149],[.345,.153],[.335,.169],[.31,.176],[.277,.18],[.244,.166]],'#27292d',{seg}),
    ];
    const wheel = [
      lathe([[.218,-.165],[.26,-.163],[.264,.149],[.261,.177],[.253,.183],
        [.245,.183],[.24,.16],[.229,.145],[.227,-.163]],'#626872',{seg}),
      lathe([[0,.089],[.195,.089],[.206,.097],[.206,.116],[.199,.121],[0,.121]],steel,{seg}),
      lathe([[0,.122],[.072,.122],[.061,.185],[.045,.201],[.027,.202],[0,.19]],'#363940',{seg}),
      at(K.cyl(.028,.026,.023,'#b69864',{seg:6,r:.004}),0,.2,0),
      at(torus(.252,.0036,'#b7c1ca',{seg,rows:5}),0,.182,0,half)
    ];
    for (let i=0;i<5;i++) {
      const a = tau*i/5;
      for (const s of [-1,1]) {
        const spoke = slab([[.044,-.016],[.119,-.012],[.23,.043*s-.008],[.25,.044*s+.009],
          [.212,.038*s+.021],[.113,.018],[.051,.015]],.024,'#818895',{r:.003});
        spoke.rotateX(-half).rotateY(a).translate(0,.16,0);
        wheel.push(spoke);
      }
      if (hero) {
        wheel.push(at(K.cyl(.006,.007,.016,steel,{seg:6}),.046*cos(a),.194,.046*sin(a)));
        for (let j=0;j<9;j++) {
          const angle = a+j*tau/45, r = .161+.011*(j%3);
          wheel.push(at(K.cyl(.005,.005,.005,ink,{seg:5}),r*cos(angle),.121,r*sin(angle)));
        }
      }
    }
    if (hero) {
      for (const r of [.272,.299,.317]) tire.push(at(torus(r,.00135,'#414348',{seg,rows:4}),0,.177,0,half));
      for (let i=0;i<82;i++) {
        const a = tau*i/82;
        tire.push(at(K.paint(new T.BoxGeometry(.014,.002,.002),'#303235'),
          .307*cos(a),.177,.307*sin(a),0,-a+.37));
      }
    }
    // The wheels rotate, so bake only their local cavities and shoulder shadows.
    const rubber = K.merge(tire), alloy = K.merge(wheel);
    for (const g of [rubber,alloy]) {
      const {position:p,color:c} = g.attributes;
      const uv = new Float32Array(p.count*2);
      for (let i=0;i<p.count;i++) {
        uv[2*i] = p.getX(i);
        uv[2*i+1] = p.getZ(i);
        const occlusion = .11 + .89*ease(-.162,.18,p.getY(i));
        c.setXYZ(i,c.getX(i)*occlusion,c.getY(i)*occlusion,c.getZ(i)*occlusion);
      }
      g.setAttribute('uv',new T.BufferAttribute(uv,2));
      g.rotateZ(-half);
    }
    return { rubber, alloy };
  }

  const tile = (canvas, times=1) => {
    const texture = new T.CanvasTexture(canvas);
    texture.wrapS = texture.wrapT = T.RepeatWrapping;
    texture.repeat.set(times,times);
    texture.anisotropy = 4;
    return texture;
  };
  function raster(n, draw) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = n;
    const ctx = canvas.getContext('2d');
    draw(ctx,n);
    return canvas;
  }
  // Use a height field for both the clearcoat and carbon. Central differences
  // wrap at the tile edges, and mipmaps blend the normals to flat in the distance.
  function relief(source, gain) {
    const {width:w,height:h} = source, ctx = source.getContext('2d');
    const pixels = ctx.getImageData(0,0,w,h).data, map = ctx.createImageData(w,h);
    const value = (i,j) => pixels[4*((j+h)%h*w+(i+w)%w)] * gain/255;
    for (let j=0;j<h;j++) for (let i=0;i<w;i++) {
      const x = value(i-1,j)-value(i+1,j), y = value(i,j+1)-value(i,j-1);
      const k = 127/sqrt(1+x*x+y*y), p = 4*(j*w+i);
      map.data[p]=128+x*k;
      map.data[p+1]=128+y*k;
      map.data[p+2]=128+k;
      map.data[p+3]=255;
    }
    ctx.putImageData(map,0,0);
    return source;
  }
  // First reduce fine detail using the mip chain, then ease the last of
  // the normal perturbation away before it can sparkle on a distant car.
  function soften(shader) {
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <normal_fragment_maps>', `
        #include <normal_fragment_maps>
        float farDetail = smoothstep(1.75, 7.0, length(vViewPosition));
        normal = normalize(mix(normal, geometryNormal, farDetail));
      `)
      .replace('#include <clearcoat_normal_fragment_maps>', `
        #include <clearcoat_normal_fragment_maps>
        #ifdef USE_CLEARCOAT_NORMALMAP
          clearcoatNormal = normalize(mix(clearcoatNormal, geometryNormal, farDetail));
        #endif
      `);
  }

  function noise(seed) {
    return () => (seed = Math.imul(seed,1664525)+1013904223 >>> 0)/4294967296;
  }
  function brushed() {
    const rand=noise(738);
    return raster(256,(ctx,n)=>{
      ctx.fillStyle='#888';
      ctx.fillRect(0,0,n,n);
      for(let j=0;j<1300;j++) {
        ctx.fillStyle=rand()<.5?'#777':'#999';
        ctx.fillRect(rand()*n-76,Math.floor(rand()*n),24+rand()*105,1);
      }
    });
  }

  // Stamp spherical caps into a height field. Leave a thin dark contact
  // ring in the colour layer where each drop refracts the surface beneath it.
  function beads(height, color, count, rand, radius) {
    const n=height.width;
    const bump=height.getContext('2d'), mask=color.getContext('2d');
    for(let i=0;i<count;i++) {
      const r=1+radius*rand()**4, x=r+rand()*(n-2*r), y=r+rand()*(n-2*r);
      const dome=bump.createRadialGradient(x,y,0,x,y,r);
      dome.addColorStop(0,'#fff');
      dome.addColorStop(.61,'#ddd');
      dome.addColorStop(.9,'#777');
      dome.addColorStop(1,'#0000');
      bump.fillStyle=dome;
      bump.fillRect(x-r,y-r,2*r,2*r);
      mask.strokeStyle='rgba(9,10,14,.39)';
      mask.lineWidth=Math.max(.62,.24*r);
      mask.beginPath();
      mask.arc(x,y,.82*r,0,tau);
      mask.stroke();
    }
  }

  function rain() {
    const rand=noise(19736);
    const height=raster(512,(ctx,n)=>ctx.fillRect(0,0,n,n));
    const dirt=raster(512,(ctx,n)=>{
      ctx.fillStyle='#fff';
      ctx.fillRect(0,0,n,n);
      for(let i=0;i<2450;i++) {
        const x=n*rand(), y=n*rand(), r=.24+1.6*rand()**9;
        ctx.fillStyle=i%5?'#ac927977':'#47392288';
        ctx.beginPath();
        ctx.arc(x,y,r,0,tau);
        ctx.fill();
      }
    });
    beads(height,dirt,1280,rand,5.75);
    return {map:tile(dirt,1.47),clearcoatNormalMap:tile(relief(height,1.32),1.47)};
  }

  // Four chevrons in one mould; the exact same coordinates drive the damp
  // channel mask and the displaced rubber so wet patches sit in the cuts.
  const repeats = 9;
  function lug(u,v) {
    const q=abs(2*u-1), r=4*v-Math.floor(4*v);
    return ease(0,.16,r)*ease(.99,.86,r)*ease(.016,.067,abs(q-.54))*ease(.009,.073,q);
  }
  function wetRubber() {
    const rand=noise(1809), n=384;
    const height=raster(n,(ctx,w)=>ctx.fillRect(0,0,w,w));
    const wet=raster(n,(ctx,w)=>{
      const image=ctx.createImageData(w,w), data=image.data;
      for(let y=0;y<w;y++) for(let x=0;x<w;x++) {
        const block=lug(x/w,y/w), pixel=4*(y*w+x);
        data[pixel]=255*(1-block)+block*(35+rand()*37);
        data[pixel+3]=255;
      }
      ctx.putImageData(image,0,0);
    });
    const rubber=raster(n,(ctx,w)=>{
      const bump=height.getContext('2d');
      const grain=ctx.createImageData(w,w), rough=bump.createImageData(w,w);
      for(let i=0;i<grain.data.length;i+=4) {
        const v=rand(), base=17+38*v;
        grain.data.set([base,base+2,base+5,255],i);
        rough.data.set([v*65,0,0,255],i);
      }
      ctx.putImageData(grain,0,0);
      bump.putImageData(rough,0,0);
      // Clusters of crushed gravel, tar and rubber fragments.
      for(let i=0;i<870;i++) {
        const x=rand()*w,y=rand()*w,r=.45+rand()**5*2.1;
        ctx.fillStyle=i%4?'#0c1014':i%7?'#8c8272':'#bdb6a7';
        bump.fillStyle=i%4?'#888':'#bbb';
        for(const target of [ctx,bump]) {
          target.beginPath();
          target.ellipse(x,y,r,r*.65,x,0,tau);
          target.fill();
        }
      }
    });
    beads(height,rubber,260,rand,3.2);
    const map=tile(rubber);
    map.encoding=T.sRGBEncoding;
    const normal=tile(relief(height,.87)), film=tile(wet);
    for(const t of [map,normal,film]) t.repeat.y=repeats;
    return new T.MeshPhysicalMaterial({
      vertexColors:true, map, roughness:.75, metalness:.03, normalMap:normal,
      clearcoat:.45, clearcoatMap:film, clearcoatRoughness:.15, onBeforeCompile:soften
    });
  }

  function tread(fine) {
    const n = fine ? 40 : 14, m = repeats*(fine ? 56 : 16);
    const colors = new Float32Array((n+1)*(m+1)*3);
    const t = surface(n,m,(u,v)=>{
      const x=(u-.5)*.321, q=abs(2*u-1);
      const a=tau*(v+q*(.85+.42*q)/(4*repeats));
      const block=lug(u,v*repeats);
      const radius=.354 - .019*(1-block) - .011*q**8;
      const i = Math.round(v*m)*(n+1)+Math.round(u*n);
      const tone = .13+.87*block;
      colors.set([tone,tone,tone],3*i);
      return [x, radius*sin(a), radius*cos(a)];
    });
    t.setAttribute('color',new T.BufferAttribute(colors,3));
    return t;
  }

  const cache = {};
  function init() {
    const weave = raster(128,(ctx,n)=>{
      ctx.fillStyle='#444';
      ctx.fillRect(0,0,n,n);
      for(let x=0;x<n;x+=8) for(let y=0;y<n;y+=8) {
        const cross = ((x+y)%32)<16;
        ctx.fillStyle='#aaa';
        ctx.fillRect(x+1,y+1,6,6);
        ctx.fillStyle='#eee';
        ctx.fillRect(x+(cross?1:3),y+(cross?3:1),cross?6:2,cross?2:6);
      }
    });
    const std = (roughness, metalness, opts) => new T.MeshStandardMaterial({
      vertexColors:true, roughness, metalness, ...opts
    });
    const satin={normalMap:tile(relief(brushed(),.46),3),onBeforeCompile:soften};
    cache.materials = {
      carbon:std(.34,.36,{normalMap:tile(relief(weave,.55),5),side:T.DoubleSide,onBeforeCompile:soften}),
      metal:std(.30,.89,satin),
      glass:std(.03,.36,{color:col('#151b23'),envMapIntensity:.66}),
      lamps:std(.15,.05,{emissive:col('#dbf5ff'),emissiveIntensity:2.3}),
      alloy:std(.30,.86,satin), rubber:std(.75,0),
      tread:std(.75,.03,{color:col('#27292b')}),
      wetTread:wetRubber()
    };
    cache.rain = rain();
    cache.high = tread(true);
    cache.low = tread(false);
  }

  C.createCar = (hex, hero=false) => {
    if (!cache.materials) init();
    const model = cache[hero] ||= { body:body(hero), wheel:rim(hero) };
    const root = new T.Group(), wheels = [];
    const paint = new T.MeshPhysicalMaterial({
      vertexColors:true, color:col(hex), metalness:.38, roughness:.36,
      clearcoat:.78, clearcoatRoughness:.143, envMapIntensity:.65, side:T.DoubleSide,
    });
    if (hero) {
      Object.assign(paint,cache.rain);
      paint.onBeforeCompile=soften;
    }
    const tail = new T.MeshStandardMaterial({color:col('#b30714'),emissive:col('#ff0118'),
      emissiveIntensity:1.7,metalness:.05,roughness:.2});
    const materials = {...cache.materials,paint,tail};
    function fit(parent,geometry,material) {
      const mesh = new T.Mesh(geometry,material);
      mesh.castShadow=mesh.receiveShadow=true;
      parent.add(mesh);
      return mesh;
    }
    for(const key of Object.keys(model.body)) fit(root,model.body[key],materials[key]);
    for(const side of [-1,1]) for(const rear of [true,false]) {
      const hub = new T.Group(), wheel = new T.Group();
      hub.position.set(side*(rear ? .819:.821),rear ? .354:.342,rear?1.383:-1.358);
      root.add(hub);
      hub.add(wheel);
      wheel.scale.set(side*(rear?1:.855),rear?1:.966,rear?1:.966);
      const close = hero && rear;
      fit(wheel,close?cache.high:cache.low,close?materials.wetTread:materials.tread);
      fit(wheel,model.wheel.rubber,materials.rubber);
      fit(wheel,model.wheel.alloy,materials.alloy);
      wheels.push({hub,wheel,rear});
    }
    return {
      root,
      update(distance,steer=0,brake=false) {
        for(const {hub,wheel,rear} of wheels) {
          if(!rear) hub.rotation.y=-steer*.246;
          wheel.rotation.x=(-distance/(rear ? .354:.342))%tau;
        }
        tail.emissiveIntensity=brake?4.5:1.7;
      }
    };
  };
})();
