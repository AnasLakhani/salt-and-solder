/* The course is built from cross-sections so the tyres, verge, jump lips and
   bridge furniture stay together even as the road bends. */
(() => {
  const R = globalThis.Rally, T = THREE, K = SS.kit;
  const {width, pond, point, deck, ramp, bamboo, chute, tunnel, length, jumps, ease} = R.route;
  const {sin, cos, abs, PI} = Math;
  function texture(kind) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 1024;
    const c = canvas.getContext('2d');
    let seed = 207;
    const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const rect = (color, ...p) => { c.fillStyle = color; c.fillRect(...p); };
    const oval = (color, ...p) => {
      c.fillStyle = color; c.beginPath(); c.ellipse(...p, 0, 2*PI); c.fill();
    };
    if (kind === 'clay' || kind === 'hill') {
      const hill = kind === 'hill';
      rect(hill ? '#fbffe5' : '#dda673', 0, 0, 1024, 1024);
      for (let i = 0; i < 23000; i++) {
        const x = rand()*1024, y = rand()*1024, r = rand()**5 * 8 + .75;
        oval(rand() < .5 ? '#5b32151a' : '#fffadd30', x, y, r, r*.65, rand()*PI);
      }
      if (!hill) {
        for (let i = 0; i < 450; i++) {
          const x = rand()**2 * 182, y = rand()*1024, r = 1 + rand()*7;
          oval('#8858338c', i%2 ? x : 1024-x, y, r, r*.7, rand()*PI);
        }
        for (const x of [350, 660]) {
          const g = c.createLinearGradient(x-119,0,x+119,0);
          g.addColorStop(0,'#fff1ac00'); g.addColorStop(.5,'#fff1ac66'); g.addColorStop(1,'#fff1ac00');
          rect(g,x-119,0,238,1024);
        }
      }
    } else {
      const cane = kind === 'cane', jump = kind === 'jump';
      const palette = cane ? ['#d9af59','#e3bc60','#d6ac56','#dfbc6a'] :
        ['#c28050','#cf8a58','#db9965','#d4915d','#c78353','#d79057'];
      const h = cane ? 64 : 128;
      rect('#653d30',0,0,1024,1024);
      for (let y = 0; y < 1024; y += h) {
        rect(palette[Math.floor(rand()*palette.length)], 0,y,1024,h-3);
        const light = c.createLinearGradient(0,y,0,y+h);
        light.addColorStop(0,'#59332155'); light.addColorStop(cane ? .3 : .045, '#fffad85c');
        light.addColorStop(.61,'#fff1a400'); light.addColorStop(cane ? .97 : .94, '#51240725');
        light.addColorStop(.98,'#48210c80'); rect(light,0,y,1024,h-2);
        for (let n=0; n<110; n++) {
          const v = y+rand()*(h-6), x = rand()*1024;
          c.strokeStyle = n%2 ? '#692a1225' : '#ffedc632';
          c.lineWidth = rand()*2.6;
          c.beginPath(); c.moveTo(x,v);
          c.bezierCurveTo(x+36, v+rand()*6-3, x+104,v+rand()*10-5, x+216*rand(),v+2);
          c.stroke();
        }
        if (!cane) {
          for (const x of [54,970]) {
            oval('#74452e',x,y+h/2,6,6,0); oval('#f2bb84',x-1,y+h/2+2,4,4,0);
          }
          const x = 110 + 810*rand(), v = y + h/2;
          oval('#95552b40',x,v,28,6,.04); oval('#753c2560',x,v,14,3,.04);
        }
      }
      if (jump) {
        rect('#ffb317e8', 0,0,1024,1024);
        for (const y of [70,415,760]) {
          c.beginPath(); c.moveTo(158,y+157); c.lineTo(512,y); c.lineTo(866,y+157);
          c.lineWidth = 89; c.strokeStyle = '#fff9da'; c.lineJoin = 'round'; c.stroke();
        }
        for (const x of [0,944]) rect('#ef602e',x,0,80,1024);
      }
    }
    const map = new T.CanvasTexture(canvas);
    map.wrapS = map.wrapT = T.RepeatWrapping;
    map.encoding = T.sRGBEncoding;
    map.anisotropy = 4;
    return map;
  }

  function surface(material, sections) {
    const pos = [], uv = [], color = [], indices = [];
    const stride = sections[0].length;
    sections.forEach((row, i) => row.forEach(([p, y, u, v, tint], j) => {
      pos.push(p.x, y, p.z); uv.push(u,v);
      if (tint) color.push(tint.r, tint.g, tint.b);
      const n = i*stride+j;
      if (i && j) indices.push(n-stride-1,n-stride,n-1, n-1,n-stride,n);
    }));
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(pos,3));
    g.setAttribute('uv', new T.Float32BufferAttribute(uv,2));
    if (color.length) g.setAttribute('color', new T.Float32BufferAttribute(color,3));
    g.setIndex(indices);
    g.computeVertexNormals();
    const m = new T.Mesh(g,material);
    m.receiveShadow = true;
    return m;
  }

  R.createTrack = scene => {
    const chunks = [];
    const paint = new T.MeshLambertMaterial({vertexColors:true, side:T.DoubleSide});
    const materials = {};
    for (const name of ['hill','clay','boards','cane','jump']) {
      materials[name] = new T.MeshLambertMaterial({ map:texture(name),
        vertexColors: true, side:T.DoubleSide });
    }
    const white = K.col('#ffffff'), deep = K.col('#339f91'), green = K.col('#9ebf50');
    const meadow = K.col('#cad957'), moss = K.col('#69a54a');
    const clay = K.col('#8d5539');
    const tunnelMat = new T.MeshLambertMaterial({color:K.col('#b68d49'), side:T.DoubleSide});
    const gap = s => jumps.some(j => s > j && s < j + 8);
    const at = (g, s, side, y, rx = 0, rz = 0) => {
      const p = point(s,side);
      g.rotateX(rx); g.rotateZ(rz); g.rotateY(p.angle); g.translate(p.x,y,p.z);
      return g;
    };
    const post = (s,side,h) => {
      const p = point(s,side);
      return [p.x,deck(s)+h,p.z];
    };
    for (let start = -16; start < length+72; start += 32) {
      const group = new T.Group(), parts = [], hills = [];
      const end = start+32;
      for (let s = start; s <= end + .001; s += 1.6) {
        // Snap the shared boundary between neighbouring terrain meshes.
        const t = Math.round(s*10)/10;
        hills.push([-65,-42,-26,-18,-13,-10,-9,-8,-7,-6,-5,-4,-3,0,3,4,5,6,7,8,9,10,13,18,26,42,65].map(d => {
          const p = point(t,d);
          const tint = green.clone().lerp(meadow, .5+.25*sin(p.x*.6)+.25*cos(p.z*.48))
            .lerp(moss,bamboo(t)*.82).lerp(deep,ease(-.05,-1.25,p.y));
          return [p,p.y,d/9,t/9,tint];
        }));
      }
      group.add(surface(materials.hill,hills));

      let rows = [], kind;
      function flush() {
        if (rows.length > 1) group.add(surface(materials[kind],rows));
        rows = [];
      }
      const roadRow = (s, type) => {
        const w = width(s), wall = chute(s), h = deck(s) + (type === 'jump' ? ramp(s) : 0);
        const edges = type === 'clay' ? [-1.14,-.97,-.78,0,.78,.97,1.14] :
          wall > 0 || type === 'cane' ? [-1,-.96,-.9,-.8,-.7,-.58,0,.58,.7,.8,.9,.96,1] : [-1,0,1];
        return edges.map(d => {
          const edge = abs(d);
          const side = w*d + (type === 'clay' && edge>1 ? .12*sin(s*1.9+d*3) : 0);
          const p = point(s,side);
          const y = type === 'clay' && edge > 1 ? p.y-.06 :
            h + wall * 1.42 * ease(.72,1.04,edge)**2;
          const tint = type === 'clay' ? white.clone().lerp(clay, ease(.75,1.1,edge)*.8) : white;
          const v = type === 'jump' ? (s-jumps.find(j => s >= j-8 && s <= j))/8 : s/(type==='clay'?8:6);
          return [p,y,.5+d*.5,v,tint];
        });
      };
      for (let s = start; s < end; s += .5) {
        const t = s+.25;
        if (gap(t)) { flush(); continue; }
        const type = ramp(t) ? 'jump' : chute(t)>0 || (pond(t)>.01 && bamboo(t)>.5) ? 'cane' : pond(t)>.01 ? 'boards' : 'clay';
        if (type !== kind) { flush(); kind = type; }
        if (!rows.length) rows.push(roadRow(s,type));
        rows.push(roadRow(s+.5,type));
      }
      flush();

      // Bridge fascia and hand-tied rope railings.
      for (const sign of [-1,1]) {
        let edge = [];
        for (let s=start; s<end; s+=.5) {
          const t = s+.25;
          if (pond(t) < .01 && chute(t) <= 0 || gap(t)) {
            if (edge.length) group.add(surface(paint,edge));
            edge = [];
            continue;
          }
          const line = u => {
            const d = width(u)*sign;
            const h = deck(u) + ramp(u) + chute(u)*1.27;
            return [[point(u,d),deck(u)-.52,0,0,clay],
              [point(u,d),h+.09,0,0,K.col('#a66536')],
              [point(u,d-sign*.13),h+.09,0,0,K.col('#ffcb7b')]];
          };
          if (!edge.length) edge.push(line(s));
          edge.push(line(s+.5));
          if (s%4 || chute(s)>.01 || ramp(s) || gap(s)) continue;
          const d = sign*(width(s)+.01), h=deck(s);
          parts.push(at(K.paint(new T.CylinderGeometry(.13,.17,2.55,9),'#6d3928','#a9653d'),s,d,h-.61));
          parts.push(at(K.cyl(.15,.15,.18,'#e74732',{seg:9}),s,d,h+.55));
          parts.push(at(K.cyl(.142,.146,.055,'#fff0bd',{seg:9}),s,d,h+.675));
          if (pond(s+4)>.01 && !gap(s+4) && !ramp(s+4) && chute(s+4)===0) {
            const rope = [0,1,2,3,4].map(v=>post(s+v,sign*width(s+v),.39-.21*sin(v*PI/4)));
            parts.push(K.tube(rope,.035,'#ffdc93',{seg:5,len:7}));
          }
        }
        if (edge.length) group.add(surface(paint,edge));
      }

      // Giant hollow bamboo with overlapping collar rings and warm inner ribs.
      for (let s=start; s<end; s++) {
        if (s<tunnel[0] || s>tunnel[1] || (s-tunnel[0])%3) continue;
        const h = deck(s)+.36;
        parts.push(at(K.torus(4.1,.23,'#806132',{seg:32,rows:7}),s,0,h));
        parts.push(at(K.torus(4.04,.14,'#ffdc89',{seg:32,rows:7}),s,0,h+.04));
        if (s === tunnel[1]) continue;
        const cyl = new T.CylinderGeometry(4.17,4.17,3.85,32,1,true);
        group.add(new T.Mesh(at(cyl,s+1.5,0,deck(s+1.5)+.36,PI/2),tunnelMat));
        for (const side of [-1,1]) {
          parts.push(at(K.ball(.22,'#fff3a9',{seg:8,rows:6}),s,side*3.4,h+1.72));
        }
      }

      // Pennants and the finish gantry.
      for (const s of [51, 440, 845, length]) {
        if (s<start || s>=end) continue;
        const y=deck(s), finish=s===length;
        for (const side of [-4.4,4.4]) {
          parts.push(at(K.cyl(.115,.155,6.7,'#85432c',{seg:9}),s,side,y+2.95));
          parts.push(at(K.ball(.22,'#ffbc30',{seg:10,rows:7}),s,side,y+6.33));
        }
        if (finish) {
          for (let k=0;k<22;k++) for (let j=0;j<3;j++)
            parts.push(at(K.paint(new T.BoxGeometry(.402,.402,.19),(j+k)%2?'#193440':'#fff9dc'),s,-4.2+k*.4,y+5.08+j*.4));
        } else {
          parts.push(at(K.box(8.9,.045,.045,'#56311f',{k:1}),s,0,y+5.8));
          for (let k=0;k<15;k++) {
            parts.push(at(K.slab([[-.26,0],[.26,0],[0,-.66]],.04,
              ['#fa5742','#ffcc3e','#fff1c6','#2fb8b2'][k%4],{r:0}),s,(k-7)*.58,y+5.8));
          }
        }
      }
      if (parts.length) group.add(K.mesh(parts,{mat:paint}));
      chunks.push({group,start});
      scene.add(group);
    }
    return s => {
      for (const {group,start} of chunks) group.visible = s > start-125 && s < start+58;
    };
  };
})();
