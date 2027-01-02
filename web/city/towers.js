/* The street faces local +Z. Storeys, columns and roof plant are in metres.
   Each design has three permanent batches and a fourth for the close-up fittings. */
(() => {
  const C = globalThis.City = globalThis.City || {}, T = THREE;
  const { sin, cos, PI } = Math;
  const colors = new Map();
  const color = hex => {
    if (!colors.has(hex)) colors.set(hex, new T.Color(hex).convertSRGBToLinear());
    return colors.get(hex);
  };
  const steel = 0x728692, silver = 0xb2c0c3, black = 0x25313c, white = 0xe6e3d7;
  const dark = 0x3a4b54, orange = 0xe35f23, brass = 0xcc8d44, ivory = 0xffedbb;
  const ends = [-1, 1];

  // A repeating bank of rooms. The mullions in the image are backed up by
  // physical floor plates and sunbreakers where they can be seen in profile.
  function glazing() {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 1024;
    const ctx = canvas.getContext('2d');
    const rect = (x, y, w, h, tint) => { ctx.fillStyle = tint; ctx.fillRect(x,y,w,h); };
    rect(0, 0, 1024, 1024, '#23303c');
    for (let i = 0; i < 16; i++) for (let j = 0; j < 8; j++) {
      const x = i*64, y = j*128;
      const k = (i*39 + j*17 + (i+5)*(j+3)*7) % 71;
      const blind = k % 5 === 0, lit = k % 17 === 0;
      const g = ctx.createLinearGradient(x,y+8,x+4,y+117);
      g.addColorStop(0, lit ? '#ffe1ac' : '#253443');
      g.addColorStop(.45, lit ? '#f5cf96' : blind ? '#8fa4a9' : '#536e7d');
      g.addColorStop(1, k % 3 ? '#8498a1' : '#587483');
      rect(x+2,y+8,60,109,g);
      if (blind) {
        for (let n = 9; n < 34 + k; n += 5) rect(x+2,y+n,60,3,'#c6c8bf99');
      } else {
        rect(x+9,y+18,46,3,lit ? '#fffbe1' : '#adc8ce88');
        rect(x+4+k%16,y+25,7,91,'#0a172333');
        rect(x+22,y+88+k%20,31,10,'#26303e66');
      }
      rect(x,y+120,64,4,'#6c7e88');
      rect(x,y+8,1,108,'#8599a4');
    }
    const map = new T.CanvasTexture(canvas);
    map.wrapS = map.wrapT = T.RepeatWrapping;
    map.encoding = T.sRGBEncoding;
    map.anisotropy = 4;
    return new T.MeshStandardMaterial({ map, vertexColors:true, roughness:.03,
      metalness:.47, envMapIntensity:.86, emissiveMap:map, emissive:color(0x3c3934) });
  }

  function batch() {
    const positions = [], normals = [], colours = [], uv = [], indices = [];
    function vertex(x, y, z, nx, ny, nz, u, v, tint, light) {
      const c = color(tint);
      positions.push(x,y,z);
      normals.push(nx,ny,nz);
      colours.push(c.r*light,c.g*light,c.b*light);
      uv.push(u,v);
    }
    // Flat-shaded prism with continuous UVs along the perimeter.
    // Ring vertices wind from left to right across the front.
    function prism(ring, y, h, tint, glass = false, shift = 0) {
      let length = 0;
      const n = ring.length;
      for (let i=0; i<n; i++) {
        const [x,z] = ring[i], [a,b] = ring[(i+1)%n];
        const width = Math.hypot(a-x,b-z);
        if (width < 1e-5) continue;
        const nx = (z-b)/width, nz = (a-x)/width;
        // The camera remains on the road. Rear walls face away on both sides.
        if (nz === -1 && !shift) { length += width; continue; }
        const k = positions.length / 3;
        const u = glass ? length/32 : length, v = glass ? 0 : y;
        length += width;
        const u1 = glass ? length/32 : length, v1 = glass ? h/32 : y+h;
        const shade = Math.min(.9, .64 + y*.012);
        vertex(x,y,z,nx,0,nz,u,v,tint,shade);
        vertex(a,y,b,nx,0,nz,u1,v,tint,shade);
        vertex(x+shift,y+h,z,nx,0,nz,u,v1,tint,1);
        vertex(a+shift,y+h,b,nx,0,nz,u1,v1,tint,1);
        indices.push(k,k+1,k+2,k+2,k+1,k+3);
      }
      for (const side of ends) {
        // High roof surfaces and the undersides of foundations are never visible.
        if (side>0 ? y+h>18 : y<=0) continue;
        const k = positions.length/3;
        for (const [x,z] of ring) vertex(side>0?x+shift:x,side>0?y+h:y,z,0,side,0,x,z,tint,side>0?1:.49);
        for (let i=1; i<n-1; i++) {
          if (side>0) indices.push(k,k+i,k+i+1);
          else indices.push(k,k+i+1,k+i);
        }
      }
    }
    function build() {
      const geo = new T.BufferGeometry();
      geo.setAttribute('position', new T.Float32BufferAttribute(positions,3));
      geo.setAttribute('normal', new T.Float32BufferAttribute(normals,3));
      geo.setAttribute('color', new T.Float32BufferAttribute(colours,3));
      geo.setAttribute('uv', new T.Float32BufferAttribute(uv,2));
      geo.setIndex(indices);
      return geo;
    }
    return { prism, build };
  }

  function design(id) {
    const stone = batch(), windows = batch(), metal = batch(), fittings = batch();
    const paint = [white, silver, orange, 0xccd3d1, brass, white, 0x53828b, white, orange, 0x8eb3b5][id];
    const tint = [0xc5e2eb, 0x83bbca, 0xa7b9bd, 0x98b6cd, 0xd0c0ae,
      0x87b6c2, 0x8fbdca, 0xb4c3cc, 0xc6d5d9, 0x96babc][id];
    // A 45-degree corner cut is useful on both the curtain wall and its trim.
    function block(target, x,y,z, w,h,d, col, cut=0) {
      const a=x-w*.5, b=x+w*.5, c=z+d*.5, e=z-d*.5;
      const t = Math.min(cut,w*.49,d*.49);
      const points = t ? [[a+t,c],[b-t,c],[b,c-t],[b,e+t],[b-t,e],[a+t,e],[a,e+t],[a,c-t]]
        : [[a,c],[b,c],[b,e],[a,e]];
      target.prism(points,y,h,col,target===windows);
    }
    const box = (...a) => block(metal,...a);
    const wall = (...a) => block(stone,...a);
    const glass = (...a) => block(windows,...a);
    const trim = (...a) => block(fittings,...a);
    function round(target, x,y,z, radius,h, col,n=10) {
      const ring = Array.from({length:n}, (_,i) => {
        const a = (i+.5)*2*PI/n;
        return [x + radius*sin(a),z + radius*cos(a)];
      });
      target.prism(ring,y,h,col,target===windows);
    }
    function crown(x,y,z,h) {
      // The mast has two telescoping sections, a service cage and a beacon.
      box(x,y,z,4.8,2.3,4.8,dark);
      round(metal,x,y+2,z,.3,h*.72,silver,6);
      round(metal,x,y+h*.63,z,.13,h*.37,steel,5);
      box(x,y+h*.46,z,1.9,.42,1.9,black);
      box(x,y+h,z,.39,.58,.39,orange);
      for (const a of ends) trim(x+a*.78,y+h*.4,z,.25,h*.2,.32,white);
    }
    function shaft(x,y,z, w,h,d, cut, spacing=8) {
      glass(x,y,z,w,h,d,tint,cut);
      box(x,y+h,z,w+.45,1.22,d+.45,paint,cut);
      for (let j=spacing;j<h;j+=spacing) {
        box(x,y+j-.24,z,w+.64,.5,d+.64,j%24?steel:paint,cut);
      }
      // Full-depth fins and recessed glazing on the street and side elevations.
      const count = Math.max(2,Math.floor((w-2*cut)/4));
      for (let n=0;n<=count;n++) {
        const pos = x+(n/count-.5)*(w-2*cut-.3);
        box(pos,y,z+d*.5,.25,h,n%3?.75:1.45,n%3?silver:paint);
      }
      for (const side of ends) {
        box(x+side*w*.5,y,z-d*.5+cut+.34,.86,h,1.3,dark);
        for (let j=4+cut;j<d-cut;j+=4) trim(x+side*w*.5,y,z+j-d*.5,.65,h,.25,silver);
      }
    }
    function balcony(x,y,z,w,count) {
      for(let i=0;i<count;i++) {
        const floor = y + i*4;
        box(x,floor,z,w,.44,2.6,white);
        box(x,floor+.5,z+1.2,w,.9,.15,dark);
        trim(x,floor+1.38,z+1.2,w,.09,.19,silver);
        for(const a of ends) trim(x+a*(w*.5-.2),floor+.4,z,.28,2.15,2.6,steel);
      }
    }
    // A shared 12 m service podium keeps shopfronts aligned with the pavement.
    const w = [39,35,40,37,36,40,38,40,36,39][id], depth = 34;
    const bays = [5,8,6,4,5,7,6,4,5,7][id];
    const bay = (w-1.8)/bays, cornice = id%3 ? dark : 0xc3c1b9;
    const clad = id===1 || id===4 || id===7 || id===9;
    const canopy = id===3 || id===5 || id===8;
    wall(0,-.5,-1,w,12.45,depth-2,id%2?0x9eaeb1:0xcac4b9,.7);
    glass(0,.22,15.61,w-1.5,10.72,1.7,tint);
    if (canopy) {
      box(0,4.85,16,w+.42,.83,2.68,dark);
      box(0,5.58,17.3,w+.43,.18,.29,paint);
    } else if (id%2===0) box(0,5.75,16,w+.45,.58,2.7,black);
    box(0,10.75,.35,w+.44,1.3,depth+.2,cornice,1);
    box(0,11.51,17.39,w-.9,.24,.32,paint);
    for (let i=0;i<=bays;i++) {
      const x = (i/bays-.5)*(w-1.8);
      const pillar = i===0 || i===bays ? 1.34 : clad ? .44 : .93;
      if (clad) box(x,0,16.2,pillar,11.66,1.5,id===7?steel:paint);
      else wall(x,0,16.2,pillar,11.66,1.5,white);
      trim(x,.14,16.43,pillar+.24,1.11,1.19,black);
      trim(x,1.21,17,pillar+.13,.09,.16,paint);
      if (clad) {
        trim(x,1.34,17,.14,8.74,.16,black);
        trim(x,1.61,17.11,.09,3.15,.09,ivory);
      } else {
        trim(x,1.41,17,.31,2.78,.21,dark);
        trim(x,5.27,17,.94,.12,.25,ivory);
      }
      if (i===bays) continue;
      const face = x+bay*.5;
      if (!clad && i%3===1) {
        // Recessed workshop shutters and warning yellow entrance lips.
        trim(face,.12,16.56,bay-1.46,4.45,.15,dark);
        for(let n=0;n<12;n++) trim(face,.28+n*.37,16.65,bay-1.54,.25,.13,steel);
        trim(face,4.48,16.66,bay-1.42,.2,.24,brass);
      } else {
        trim(face,.04,16.53,3.4,.28,.8,black);
        trim(face,4.61,16.94,3.58,.22,1.13,id%2?dark:steel);
        trim(face,4.49,17,3.5,.11,.18,ivory);
        for (const a of ends) {
          trim(face+a*1.26,.18,16.54,.13,4.4,.24,black);
          trim(face+a*.17,1.26,16.56,.07,1.32,.24,silver);
        }
      }
      if (id===7 || id===3) {
        const delta=(i%2?1:-1)*(bay-1.29), a=x+bay*.5-delta*.5;
        fittings.prism([[a-.23,16.92],[a+.23,16.92],[a+.23,16.57],[a-.23,16.57]],
          5.68,5.19,steel,false,delta);
      }
    }
    // Paired risers, support collars, junction boxes and louvred HVAC units.
    for (const side of ends) {
      for (const r of [0,1]) {
        const x = side*(w*.5+.21), z = 12.4-r*.69;
        round(fittings,x,.04,z,.23,12.8,r?steel:paint,8);
        for (const level of [1.4,5.58,10.1]) trim(x,level,z,.59,.23,.66,dark);
      }
      for (const z of [-8,1.5,7]) {
        trim(side*(w*.5+.27),6.26,z,.86,2.55,4,black);
        for (let j=0;j<7;j++) trim(side*(w*.5+.77),6.4+j*.33,z,.3,.1,3.7,silver);
      }
      for (let j=0;j<1+id%3;j++) {
        const x = side*(5.77+j*3.5);
        trim(x,12.04,14.88,3.1,1.96,2.64,steel);
        trim(x,12.25,16.23,2.87,1.52,.16,black);
        for (let n=0;n<6;n++) trim(x,12.33+n*.24,16.35,2.72,.08,.19,silver);
        round(fittings,x,14,14.88,.88,.24,dark);
      }
    }

    switch(id) {
      case 0: // Split spire with two inhabited skybridges
        for(const side of ends) {
          const x = 10.3*side, h = side>0 ? 136 : 112;
          shaft(x,12,-1,14.6,h,27.5,2,16);
          wall(x+side*6.75,12,-2,2.8,h+6,11,white);
          box(x-side*4.52,12,12.95,1.18,h+3,1.39,white);
          box(x+side*6.8,12,3.63,2.6,h+5,.43,dark);
          crown(x,13+h,-5,side>0 ? 29 : 12);
        }
        for (const y of [43,95]) {
          glass(0,y,-3,6,8,14,tint);
          for (const level of [y-.75,y+8]) box(0,level,-3,6,.86,15,white);
        }
        break;
      case 1: // Cylindrical financial exchange, stacked service decks
        round(windows,0,12,-1,14,112,tint,24);
        for (let i=0;i<20;i++) {
          const a=i*PI/10;
          box(14*sin(a),12,14*cos(a)-1,.43,112,.43,i%5?steel:white);
        }
        for (let i=0;i<=7;i++) {
          const y=12+i*16;
          round(metal,0,y,-1,14.42,.55,silver,24);
          if (i%2) round(metal,0,y+.58,-1,15.46,1.38,dark,24);
        }
        round(stone,0,124,-1,11.4,6.8,white,16);
        crown(0,130,-1,20);
        break;
      case 2: // East-facing maisonettes straddling an orange lift core
        shaft(0,12,-2,35,44,25,.4,12);
        wall(2.4,12,11.86,5.78,51,5.52,white,.53);
        box(2.4,12,14.76,3.68,50.7,.38,orange);
        for (let i=0;i<11;i++) trim(2.4,13+i*4,14.98,3.2,1,.18,black);
        balcony(-8.68,15.9,11.77,15.9,10);
        balcony(11.77,15.9,11.77,10.26,10);
        box(-6,57,-2,12,3.85,15,steel);
        crown(2.4,63,10,11);
        break;
      case 3: // Offset terraces and projecting cantilevers
        wall(-11,12,-6,8.9,103,17,0xb9c5c2);
        for(let i=0;i<3;i++) {
          const x = i===1 ? 3 : -1, y=12+i*32;
          shaft(x,y,3.2-i*3.25,29,30.95,21,2.7);
          box(x,y,2.88-i*3.25,30.16,1.48,23.17,white,2.9);
          for(const side of ends) {
            box(x+side*10.6,y,13.92-i*3.25,.37,32,1.21,white);
          }
        }
        crown(-11,115,-6,22);
        break;
      case 4: // Bronze crown and mechanical refuge floors
        shaft(0,12,-1,30,172,28,5.6,16);
        for (const a of ends) {
          wall(a*14.5,12,-1,2.11,176,7,0xc9b994);
          box(a*8.5,12,13.75,1.18,178,.9,brass);
        }
        for (const y of [31,67,103,139,175]) {
          box(0,y,-1,31.6,4,29.6,black,6.3);
          for (const dy of [.09,3.83]) box(0,y+dy,-1,32,.32,30,brass,6.3);
        }
        box(0,184,-1,24,9,22,steel,3.9);
        crown(0,193,-1,25);
        break;
      case 5: // Low civic hall, deep colonnade and cantilevered auditorium
        glass(0,12,-1,34,24,26,tint);
        for(let i=-4;i<=4;i++) wall(i*4,12,12.95,1.24,24,2.94,white);
        wall(0,35.54,-1,37,3.1,30,white,2.76);
        box(0,38.64,-1,35,1.66,28,black,2.76);
        for(const side of ends) {
          wall(side*16.2,12,0,3.18,23.99,11,white);
          glass(side*16.2,18,.66,5.3,11.82,16,tint,1.21);
          box(side*16.2,29.82,.66,5.46,.62,16.69,silver,1.21);
          round(metal,9*side,40.3,0,4,2.26,steel,12);
        }
        break;
      case 6: // Pyramidal setbacks with continuous balcony rails
        for(let i=0;i<4;i++) {
          const y = 12+i*20, w = 34-i*5.6, d = 27-i*3.54;
          glass(0,y,-1,w,20,d,tint,2.75);
          box(0,y,-1,w+1.5,.88,d+1.5,white,3.4);
          for (let j=1;j<=5;j++) {
            box(0,y+j*4-.28,-1,w+1.1,.37,d+1.1,j%5?steel:white,3.1);
          }
          for (const a of ends) {
            box(a*(w*.5-3),y,d*.5-1,.56,20,1.06,paint);
          }
        }
        box(0,92,-1,12,5.3,12,paint,1);
        crown(0,97,-1,14);
        break;
      case 7: // Exposed structural chevrons over a navy curtain wall
        shaft(0,12,-.5,33,120,28,1,12);
        for (const a of ends) {
          box(a*14.87,12,14.21,1.6,125,2.08,white);
          wall(a*16.52,12,-3.9,1.86,121,9.6,white);
          for(let i=0;i<5;i++) {
            const y=12+i*24;
            // A sheared extrusion gives the brace horizontal bearing surfaces.
            const z=14.64, x1=a*(i%2 ? 14.9 : .63), x2=a*(i%2 ? .63 : 14.9);
            metal.prism([[x1-.76,z+.48],[x1+.76,z+.48],[x1+.76,z-.48],[x1-.76,z-.48]],
              y,24,white,false,x2-x1);
          }
        }
        box(0,132,-1,29,5.43,21,dark);
        crown(7,137,-4,26);
        break;
      case 8: // Machine shop with two exhaust stacks and an external stairwell
        shaft(-3,12,-1,26,52,26,1.25,8);
        wall(12.38,12,-1,6.33,60,21,0xb6b1a5,1.1);
        for(const a of ends) {
          const x = 12.25+a*1.28;
          round(metal,x,12,11.6,1.18,68,steel);
          for(let y=14;y<80;y+=8) round(metal,x,y,11.6,1.33,.75,orange);
        }
        for(let i=0;i<4;i++) {
          box(-5,22+i*12,13.75,16.67,.84,3.64,orange);
          trim(-5,23.53+i*12,15.2,16.48,.45,.23,black);
        }
        crown(-3,65,-6,21);
        break;
      case 9: // Narrow, bevelled blade with double-height side bays
        shaft(0,12,-1,22,156,30,4.66,12);
        for(const side of ends) {
          const x=12.11*side;
          wall(x,12,-3,4.57,129,18,0xdcded2,1);
          glass(x,13,7,5,122,8,tint,1);
          for(let i=0;i<10;i++) box(x,14+i*12,7,5.3,.63,8.33,white,1);
          box(side*5.64,12,14.39,.93,162,1.65,silver);
        }
        crown(0,169,-1,28);
        break;
    }
    return [stone, windows, metal, fittings].map(part=>part.build());
  }

  // Each run of ten occupied lots uses every profile once. Shift by an
  // even number in each district so neighbouring positions always alternate
  // parity, including over cross streets and at the district boundaries.
  const profiles = [3,2,1,6,9,8,7,4,0,5];
  const rowCentres = [33.55,73.55,116.55];
  function towerIndex(lot, row, side) {
    const slot = lot-Math.floor(lot/6);
    const district = Math.floor(slot/10);
    return profiles[(slot + 2*district + row*2 + (side===1?5:0))%10];
  }

  C.createTowers = function (scene, concrete) {
    const casing = new T.MeshStandardMaterial({ vertexColors:true, metalness:.67, roughness:.30 });
    const stone = concrete.clone();
    stone.vertexColors = true;
    const surfaces = [stone,glazing(),casing,casing];
    const groups = Array.from({length:10},(_,id)=>design(id).map((geometry,i)=>{
      const mesh = new T.InstancedMesh(geometry,surfaces[i],20);
      mesh.frustumCulled = false;
      mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
      mesh.receiveShadow = true;
      scene.add(mesh);
      return mesh;
    }));
    const matrix = new T.Matrix4();
    let cell;
    return function update(s) {
      const current = Math.floor(s/46);
      if (cell === current) return;
      cell = current;
      for (const group of groups) for (const mesh of group) mesh.count = 0;
      for (let lot=Math.max(-1,current-1);lot<=current+12;lot++) {
        if (lot%6===0) continue;
        for (let row=0;row<3;row++) {
          for (const side of ends) {
            const id = towerIndex(lot,row,side);
            matrix.makeRotationY(-side*PI/2);
            matrix.setPosition(side*rowCentres[row],0,-46*lot);
            groups[id].forEach((mesh,i)=>{
              if (i===3 && (lot>current+3 || row>0)) return;
              mesh.setMatrixAt(mesh.count++,matrix);
            });
          }
        }
      }
      for (const group of groups) for (const mesh of group) {
        mesh.visible = !!mesh.count;
        mesh.instanceMatrix.needsUpdate = true;
      }
    };
  };
})();
