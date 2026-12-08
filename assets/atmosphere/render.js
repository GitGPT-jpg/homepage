// A single film clock drives the multipane camera, the moving light and every transition.
(function (global) {
  'use strict';

  const directory = 'assets/atmosphere/';
  const duration = 32.6;
  const beats = [0, 4.7, 10.05, 14.7, 18.7, 23.5, 26.5, 28.1, 30.3];
  const mix = (a, b, u) => a + (b - a) * u;
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const smooth = (a, b, x) => {
    const u = clamp((x - a) / (b - a), 0, 1);
    return u * u * (3 - 2 * u);
  };
  const rad = Math.PI / 180;
  const space = '#060a12';
  const mapLevels = [2400,460,88,17];
  const regionalFile = (city,km) => city+'-'+(km===2400 ? 'region' : km)+'.webp';

  // All landmark coordinates are in their source image, before the camera transform.
  const sites = {
    santiago: {
      focus: [.585, .49],
      glass: [[.607,.133],[.624,.131],[.641,.503],[.597,.503]],
      edge: [[.58732,.43464],[.58792,.36876],[.58852,.28162],[.59031,.23911],[.59211,.20404],[.59569,.16472],[.59988,.1254]],
      river: [[.199,.713],[.181,.759],[.237,.804],[.311,.854],[.420,.904],[.463,.963]]
    },
    beijing: {focus: [.523,.53], gold: [.51448,.183], plaque: [878/1672,331/941,12.5], eaves: [
      [[.421,.348],[.521,.295],[.627,.351]], [[.386,.457],[.524,.401],[.664,.460]],
      [[.359,.560],[.524,.518],[.692,.560]]
    ]},
    'beijing-tall': {focus:[.50,.53], gold:[.494,.396], plaque: [478/941,788/1672,10.5], eaves: [
      [[.376,.470],[.506,.449],[.634,.470]], [[.330,.517],[.506,.495],[.678,.517]],
      [[.294,.559],[.506,.540],[.716,.559]]
    ]}
  };

  function track(p) {
    const u = smooth(0, 1, p);
    return [-33.417 + 73.3007*u + 37*Math.sin(Math.PI*u)**2, -70.607 + 187.0136*u];
  }

  function projectGeo(place, centre, x, y, radius) {
    const b = place[0]*rad, c = centre[0]*rad, l = (place[1]-centre[1])*rad;
    return {
      x: x + radius * Math.cos(b)*Math.sin(l),
      y: y - radius * (Math.sin(b)*Math.cos(c) - Math.cos(b)*Math.cos(l)*Math.sin(c)),
      front: Math.sin(b)*Math.sin(c) + Math.cos(b)*Math.cos(c)*Math.cos(l) > 0
    };
  }

  function glow(ctx, x, y, radius, strength, cool) {
    if (radius < .2 || strength < .003) return;
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    ctx.globalAlpha *= clamp(strength,0,1);
    const g = ctx.createRadialGradient(x,y,0,x,y,radius);
    g.addColorStop(0, cool ? '#e2f6ff' : '#fff5d2');
    g.addColorStop(.045, cool ? 'rgba(175,221,254,.97)' : 'rgba(255,215,145,.97)');
    g.addColorStop(.22, cool ? 'rgba(119,181,234,.39)' : 'rgba(250,166,84,.43)');
    g.addColorStop(1, cool ? 'rgba(68,125,190,0)' : 'rgba(255,156,82,0)');
    ctx.fillStyle=g;
    ctx.fillRect(x-radius,y-radius,2*radius,2*radius);
    ctx.restore();
  }

  function starField() {
    let seed = 139;
    function random() { seed = (Math.imul(seed,1664525) + 1013904223) >>> 0; return seed/4294967296; }
    return Array.from({length:110}, () => [random(),random(),random(),random()]);
  }

  function create(canvas, onImageReady) {
    const ctx = canvas.getContext('2d', {alpha:false});
    if (!ctx) throw new Error('Canvas unavailable');
    const incoming = document.createElement('canvas');
    const inc = incoming.getContext('2d');
    const maskCanvas = document.createElement('canvas');
    const mask = maskCanvas.getContext('2d');
    const images = new Map(), loads = new Map(), failed = new Set(), stars = starField();
    let spec = {}, hdSpec = {}, alive = true, w=1, h=1, density=1, px=0, py=0;
    let orbit = null, finale = null;
    try { orbit = global.ZTOrbitHD?.create(onImageReady); } catch (_) { /* The 4K orthographic plates remain available. */ }
    finale = global.ZTUnfold?.create();
    const enhanced = file => 'hd/'+file.replace('.webp','-hd.webp');
    const imageFor = file => images.get(enhanced(file)) || images.get(file);
    function planesFor(name) {
      const high = hdSpec[name];
      return high && high.planes.every(p=>images.has('hd/'+p.file)) ? high : spec[name];
    }

    function load(file, priority) {
      if (loads.has(file)) return loads.get(file);
      const promise = new Promise(resolve => {
        const image = new Image();
        image.decoding='async';
        if (priority) image.fetchPriority=priority;
        image.onload = async () => {
          try { await image.decode(); } catch (_) { /* The load event already supplied a drawable frame. */ }
          if (alive) {
            images.set(file,image);
            onImageReady?.();
          }
          resolve(alive);
        };
        image.onerror=()=>{failed.add(file);onImageReady?.();resolve(false);};
        image.src=directory+file;
      });
      loads.set(file,promise);
      return promise;
    }

    let details;
    async function loadDetail() {
      try {
        const reply = await fetch(directory+'planes.json?v=7');
        if (!reply.ok) return;
        const data = await reply.json();
        if (!alive) return;
        spec = data;
      } catch (_) { return; }
      warmScenes();
      if (!navigator.connection?.saveData) {
        try {
          const response = await fetch(directory+'hd/planes.json?v=7');
          if (response.ok) hdSpec = await response.json();
          if (alive) warmScenes();
        } catch (_) { /* Native-size layers are already loaded. */ }
      }
    }

    function warmScenes() {
      if (!alive) return;
      const names = ['santiago','andes',temple()];
      names.forEach(name => load(name+'.webp','high'));
      if (navigator.connection?.saveData) return;
      names.forEach(name => {
        if (spec[name]) spec[name].planes.forEach(p=>load(p.file));
        if (hdSpec[name]) {
          load('hd/'+hdSpec[name].file, 'high');
          hdSpec[name].planes.forEach(p=>load('hd/'+p.file));
        }
      });
    }

    function ready() {
      const first = load('earth-west.webp','high');
      if (!navigator.connection?.saveData) {
        load('hd/earth-west-4k.webp','high');
        load('hd/earth-east-4k.webp');
        orbit?.load().then(ok=>{ if (!ok && alive) load('hd/earth-turn-hd.webp'); }).catch(()=>{});
        if (!orbit) load('hd/earth-turn-hd.webp');
        for (const city of ['santiago','beijing']) mapLevels.forEach(km=>load(enhanced(regionalFile(city,km))));
      }
      warmScenes();
      load('earth-east.webp');
      const saver=navigator.connection?.saveData;
      const levels=saver ? [2400,88] : mapLevels;
      for (const city of ['santiago','beijing']) levels.forEach(km=>load(regionalFile(city,km)));
      load(saver ? 'earth-turn-small.webp' : 'earth-turn.webp');
      load('mist.webp');
      details = loadDetail();
      return first;
    }

    function temple() { return w/h < .84 ? 'beijing-tall' : 'beijing'; }

    function resize(width,height,dpr) {
      w = width; h = height;
      density = Math.min(dpr || 1,3,Math.sqrt(((navigator.deviceMemory || 8) < 4 ? 8388608 : 16777216)/(w*h)));
      orbit?.resize(w,h,density);
      finale?.invalidate();
      for (const [el,c] of [[canvas,ctx],[incoming,inc],[maskCanvas,mask]]) {
        el.width = Math.max(1,Math.round(w*density));
        el.height = Math.max(1,Math.round(h*density));
        c.setTransform(el.width/w,0,0,el.height/h,0,0);
        c.imageSmoothingEnabled=true; c.imageSmoothingQuality='high';
      }
      if (details) warmScenes();
    }

    function background(c,t) {
      c.fillStyle=space; c.fillRect(0,0,w,h);
      c.fillStyle='#c1d1df';
      for (const [x,y,light,size] of stars) {
        c.globalAlpha=.14+.40*light;
        const a=.55+size*.57;
        c.fillRect(x*w+Math.sin(t*.08)*1.6+px*(1+size),y*h+py*(1+size),a,a);
      }
      c.globalAlpha=1;
    }

    // Draw only the visible crop when a regional plate grows to thousands of screen widths.
    function square(c,image,cx,cy,side,alpha=1,cell=-1) {
      if (!image || alpha<=.001) return;
      const raw = cell < 0 ? image.naturalWidth : image.naturalWidth/8;
      const ox = cell < 0 ? 0 : (cell%8)*raw;
      const oy = cell < 0 ? 0 : Math.floor(cell/8)*raw;
      const x=cx-side/2,y=cy-side/2;
      const dx=Math.max(0,x),dy=Math.max(0,y),dw=Math.min(w,x+side)-dx,dh=Math.min(h,y+side)-dy;
      if (dw<=0 || dh<=0) return;
      c.save(); c.globalAlpha*=alpha;
      c.drawImage(image,ox+(dx-x)*raw/side,oy+(dy-y)*raw/side,dw*raw/side,dh*raw/side,dx,dy,dw,dh);
      c.restore();
    }

    function earth(c,t,mode,anchor) {
      background(c,t);
      const small=Math.min(w,h), big=Math.max(w,h);
      const nearest=navigator.connection?.saveData ? 88 : 17;
      const orbitSide=small*.96, groundSide=big*6371/nearest/.45*2;
      let p=0,side=orbitSide,cx=w*.5,cy=h*.48,regional='',trail=1;
      if (mode==='arrival') {
        const d=smooth(.95,4.03,t);
        side*=Math.exp(d*Math.log(groundSide/orbitSide));
        cx+=mix(.035,0,d)*w; cy+=mix(.02,0,d)*h;
        regional='santiago';
      } else if (mode==='travel') {
        p=clamp((t-12.65)/3.70,0,1);
        const rise=smooth(12.24,14.46,t), dive=smooth(15.6,17.72,t);
        side*=Math.exp((1-rise)*Math.log(big*3/orbitSide)+dive*Math.log(groundSide/orbitSide));
        cx+=(.035-.07*p)*w;
        cy=mix(side*.45+h*.35,cy+.035*Math.sin(Math.PI*p)*h,rise);
        trail=rise*(1-smooth(.11,.43,dive));
        if (p===1) regional='beijing';
      } else {
        p=1;
        const pull=smooth(22.18,25.32,t), centre=smooth(21.92,23.38,t);
        side*=Math.exp((1-pull)*Math.log(groundSide/orbitSide));
        cx=mix(anchor.x,w*.50,centre);cy=mix(anchor.y,h*.49,centre);
        regional='beijing';
      }
      const atlas = images.get('hd/earth-turn-hd.webp') || images.get('earth-turn.webp') || images.get('earth-turn-small.webp');
      const west=images.get('hd/earth-west-4k.webp') || images.get('earth-west.webp');
      const east=images.get('hd/earth-east-4k.webp') || images.get('earth-east.webp');
      const centre=track(p);
      const look=(mode==='arrival' ? 1-smooth(.55,1.25,t) : mode==='travel' ? smooth(14,14.5,t)*(1-smooth(15.1,15.7,t)) : 0);
      // Once an opaque registered regional plate covers the view, the Earth pass
      // would be completely hidden. Avoid its full-screen GPU/Canvas transfer.
      const coverage=2*Math.max(cx,w-cx,cy,h-cy);
      let opaqueLevel=-1;
      if(regional) for(let i=0;i<mapLevels.length;i++) {
        const km=mapLevels[i],size=side*.45*km/6371;
        if(size>=coverage*1.45 && imageFor(regionalFile(regional,km))) opaqueLevel=i;
      }
      const realTime=opaqueLevel>=0 || orbit?.draw(c,w,h,cx,cy,side*.45,centre[0]-py*2.8*look,centre[1]+px*4.5*look);
      if (!realTime) {
      if (p<=.00001 || p>=.99999 || !atlas) {
        if (!atlas && p>.00001 && p<.99999) {
          square(c,west,cx,cy,side); square(c,east,cx,cy,side,smooth(.32,.68,p));
        } else {
          const endpoint=p<.5 ? west : east;
          if (endpoint) square(c,endpoint,cx,cy,side);
          else square(c,atlas,cx,cy,side,1,p<.5 ? 0 : 63);
        }
      } else {
        const frame=p*63, k=Math.floor(frame);
        square(c,atlas,cx,cy,side,1,k);
        square(c,atlas,cx,cy,side,frame-k,Math.min(63,k+1));
        if (p<.045) square(c,west,cx,cy,side,1-smooth(0,.045,p));
        if (p>.955) square(c,east,cx,cy,side,smooth(.955,1,p));
      }
      }
      const r=side*.45;
      if (regional) {
        for (const km of mapLevels.slice(Math.max(0,opaqueLevel))) {
          const size=r*km/6371, opacity=smooth(1.01,1.45,size/coverage);
          square(c,imageFor(regionalFile(regional,km)),cx,cy,size,opacity);
        }
      }
      if (mode==='travel') {
        const centre=track(p);
        c.save(); c.lineCap='round';c.globalAlpha=trail;
        let last;
        for (let i=0;i<=32;i++) {
          const along=clamp(p-.20*(1-i/32),0,1);
          const point=projectGeo(track(along),centre,cx,cy,r*1.005);
          if (last && point.front && last.front) {
            c.strokeStyle='rgba(255,215,153,'+((i/32)**1.65*.83)+')';
            c.lineWidth=.7+i/32;
            c.beginPath();c.moveTo(last.x,last.y);c.lineTo(point.x,point.y);c.stroke();
          }
          last=point;
        }
        c.restore();
        glow(c,cx,cy,small*.020,.86*trail);
      } else {
        const a=mode==='arrival' ? smooth(.65,1.55,t)*(1-smooth(3.1,4.1,t)) : smooth(21.9,22.95,t)*(1-.5*smooth(24.15,25.4,t));
        glow(c,cx,cy,small*(.018+.006*Math.sin(t*1.3)),a);
      }
    }

    function camera(name,t) {
      if(name==='santiago') {
        const u=smooth(2.8,8.4,t), launch=smooth(7.0,9.8,t);
        return {fx:mix(sites.santiago.focus[0]-.045,sites.santiago.focus[0],u),fy:mix(.57,sites.santiago.focus[1],u),
          zoom:1.065+.085*u+.35*launch,truck:.085-.17*u,rise:.032*u-.014};
      }
      if(name==='andes') {
        const u=smooth(7.9,14.0,t);
        return {fx:mix(.58,.54,u),fy:mix(.58,.46,u),zoom:1.09+.16*u,
          truck:.115-.245*u,rise:mix(-.055,.10,u)};
      }
      const near=smooth(16.3,21.65,t),out=smooth(21.65,23.25,t);
      return {fx:sites[name].focus[0],fy:sites[name].focus[1]-.040*near-.024*out,zoom:1.105+.075*near-.10*out,
        truck:mix(-.058,.045,near),rise:mix(-.035,.017,near)};
    }

    function transform(name,t,d) {
      const source=imageFor(name+'.webp'), info=spec[name];
      const iw=info?.w || source?.naturalWidth || 1672, ih=info?.h || source?.naturalHeight || 941;
      const cam=camera(name,t);
      const scale=Math.max(w/iw,h/ih)*cam.zoom*(1+(cam.zoom-1)*.29*(d-.4));
      const width=iw*scale,height=ih*scale;
      // One coherent camera move, with only a small depth residual between layers.
      const look = name==='santiago' ? 1-smooth(7.1,7.7,t) : name==='andes' ? 1-smooth(11.7,12.2,t) : 1-smooth(21.3,21.9,t);
      const truck=(cam.truck*(d-.29)-px*look*(.022+.009*d))*Math.min(w,h);
      const rise=(cam.rise*(d-.27)-py*look*(.014+.006*d))*Math.min(w,h);
      return {s:scale,iw,ih,x:clamp(w*.5-cam.fx*width+truck,Math.min(w-width,0),0),
        y:clamp(h*.5-cam.fy*height+rise,Math.min(h-height,0),0)};
    }

    function point(cam,uv) {return {x:cam.x+cam.iw*cam.s*uv[0],y:cam.y+cam.ih*cam.s*uv[1]};}
    function landmark(name,t,uv) {return point(transform(name,t,name==='andes' ? .48 : .55),uv);}

    function mist(c,t,name) {
      const tex=images.get('mist.webp');
      if (!tex) return;
      const m=Math.min(w,h), andes=name==='andes';
      const base=andes ? .55 : name==='santiago' ? .62 : .74;
      c.save();
      c.globalCompositeOperation='screen'; c.globalAlpha=andes ? .32 : .16;
      for (let i=0;i<2;i++) {
        const width=w*(andes?1.22:1.06);
        const x=w*(i*.70-.37)+Math.sin(t*(.17+i*.045)+i)*w*.12+px*m*.013;
        c.drawImage(tex,x,h*base-m*(.12+i*.055)+Math.sin(t*.28+i)*m*.01,width,m*(andes ? .29 : .20));
      }
      c.restore();
    }

    function layer(c,name,t,i,crest=0) {
      const info=planesFor(name), list=info.planes;
      const p=list[i], im=images.get((info===hdSpec[name]?'hd/':'')+p.file);
      const d=list.length===4?[.08,.3,.56,1][i]:[.08,.55,1][i];
      const cam=transform(name,t,d);
      c.save();
      if (crest>0) {
        c.translate(w*.45,h*.45);
        c.translate(-.22*w*crest,.95*h*crest);
        c.scale(1+.28*crest,1+.28*crest);
        c.translate(-w*.45,-h*.45);
      }
      c.drawImage(im,cam.x+p.x*cam.s,cam.y+p.y*cam.s,(p.w || im.naturalWidth)*cam.s,(p.h || im.naturalHeight)*cam.s);
      c.restore();
    }

    function hasPlanes(name) {
      const info=planesFor(name);
      return !!info && info.planes.every(p=>images.has((info===hdSpec[name]?'hd/':'')+p.file));
    }

    function scatter(c,t,name) {
      const m=Math.min(w,h),and=name==='andes';
      c.save();
      for(let i=0;i<(and?22:13);i++) {
        const [a,b,k]=stars[7+i],phase=t*(and ? .047 : .023)+a;
        const x=((a+.17*Math.sin(phase*3.4)+t*(and ? .028 : .008))%1)*w;
        const y=(.42+((b+phase*.087)%1)*.57)*h;
        const sz=(.45+k*1.35)*Math.max(.7,m/900);
        c.fillStyle=and ? 'rgba(224,233,238,'+(.12+.2*k)+')' : 'rgba(255,220,160,'+(.1+.2*k)+')';
        c.beginPath();c.arc(x+px*k*3,y,sz,0,Math.PI*2);c.fill();
      }
      c.restore();
    }

    function glassGlint(c,t) {
      const a=smooth(4.45,5.7,t)*(1-smooth(7.45,8.9,t));
      if (a<=.001) return;
      const pts=sites.santiago.glass.map(uv=>landmark('santiago',t,uv));
      const edge=sites.santiago.edge;
      const u=smooth(4.65,7.5,t)*(edge.length-1);
      const j=Math.min(Math.floor(u),edge.length-2);
      const along=[mix(edge[j][0],edge[j+1][0],u-j),mix(edge[j][1],edge[j+1][1],u-j)];
      const {x,y}=landmark('santiago',t,along);
      c.save(); c.beginPath(); pts.forEach((p,i)=>i ? c.lineTo(p.x,p.y) : c.moveTo(p.x,p.y));c.closePath();c.clip();
      const spread=Math.min(w,h)*.15;
      const stripe=c.createLinearGradient(x-spread*.35,y-spread*.4,x+spread*.35,y+spread*.4);
      stripe.addColorStop(0,'rgba(255,222,160,0)');stripe.addColorStop(.52,'rgba(255,213,138,'+(.48*a)+')');
      stripe.addColorStop(.60,'rgba(255,245,205,'+(.43*a)+')');stripe.addColorStop(1,'rgba(255,225,165,0)');
      c.fillStyle=stripe;c.fillRect(0,0,w,h);c.restore();
      glow(c,x,y,Math.min(w,h)*.038,a*.89);
    }

    function water(c,t) {
      const path=sites.santiago.river, detailed=hasPlanes('santiago');
      c.save();c.globalCompositeOperation='screen';c.lineCap='round';
      for (let i=0;i<27;i++) {
        const [offset,lateral,light]=stars[i+23];
        const f=((offset+t*.033)%1)*(path.length-1), j=Math.floor(f), u=f-j;
        const uv=[mix(path[j][0],path[j+1][0],u)+(lateral-.5)*.037,mix(path[j][1],path[j+1][1],u)];
        const depth=detailed ? mix(.55,1,smooth(.75,.84,uv[1])) : .4;
        const cam=transform('santiago',t,depth), p=point(cam,uv);
        const length=(1.6+3*light)*cam.s;
        const alpha=(.11+.19*light)*(.5+.5*Math.cos(t*1.9+i))**2;
        c.strokeStyle='rgba(249,206,166,'+alpha+')';c.lineWidth=Math.max(.5,.68*cam.s);
        c.beginPath();c.moveTo(p.x-length,p.y);c.lineTo(p.x+length,p.y-.38*cam.s);c.stroke();
      }
      c.restore();
    }

    function roofLight(c,t,name) {
      const a=smooth(17.4,18.25,t)*(1-smooth(21.65,22.5,t));
      const m=Math.min(w,h);
      if (a>.001) {
        const lines=sites[name].eaves;
        for(let i=0;i<3;i++) {
          const u=clamp((t-18.1-(2-i)*.38)/1.8,0,1);
          if (u===0||u===1) continue;
          const [a0,b0,c0]=lines[i].map(v=>landmark(name,t,v));
          const v=1-u;
          // The centre anchor lies on the eave, so the Bézier control is reflected
          // about the midpoint of the two ends.
          const kx=2*b0.x-(a0.x+c0.x)*.5, ky=2*b0.y-(a0.y+c0.y)*.5;
          glow(c,v*v*a0.x+2*v*u*kx+u*u*c0.x,v*v*a0.y+2*v*u*ky+u*u*c0.y,m*.019,Math.sin(u*Math.PI)*a*.60);
        }
      }
      const q=landmark(name,t,sites[name].gold);
      glow(c,q.x,q.y,m*(.023+.020*smooth(21.3,22.2,t)),smooth(19.5,21.7,t)*(1-smooth(22.55,23.1,t)));
    }

    function inscription(c,t,name) {
      const [x,y,glyph]=sites[name].plaque;
      const cam=transform(name,t,hasPlanes(name) ? .55 : .4), centre=point(cam,[x,y]);
      const size=glyph*cam.s;
      c.save();c.font='500 '+size+'px "Songti SC","Noto Serif CJK SC",serif';
      c.textAlign='center';c.textBaseline='middle';c.fillStyle='#d4b578';
      ['祈','年','殿'].forEach((ch,i)=>c.fillText(ch,centre.x,centre.y+(i-1)*size*1.09));
      c.restore();
    }

    function scenery(c,name,t,omitCrest=false) {
      const im=imageFor(name+'.webp');
      if (hasPlanes(name)) {
        const last=planesFor(name).planes.length-1;
        for (let i=0;i<=last;i++) {
          if (i===last) {
            mist(c,t,name);
            if (omitCrest) break;
          }
          layer(c,name,t,i);
        }
      } else if(im) {
        const cam=transform(name,t,.4);
        c.drawImage(im,cam.x,cam.y,cam.iw*cam.s,cam.ih*cam.s);
        mist(c,t,name);
      } else {
        earth(c,t,name==='beijing'||name==='beijing-tall'?'departure':'arrival',{x:w/2,y:h*.46});
        return;
      }
      if (name==='santiago') {water(c,t);glassGlint(c,t);}
      else if(name!=='andes') {inscription(c,t,name);roofLight(c,t,name);}
      scatter(c,t,name);
    }

    function buffer() { inc.clearRect(0,0,w,h); }
    function blit(c) {c.drawImage(incoming,0,0,w,h);}

    // A soft light front uncovers the next view from one *world* point.
    // Render into a separate buffer so the outgoing image stays intact.
    function lightFront(c,centre,u,warmth) {
      if (u<=0) return;
      if (u>=1) {blit(c);return;}
      mask.clearRect(0,0,w,h);
      const far=Math.hypot(Math.max(w-centre.x,centre.x),Math.max(h-centre.y,centre.y));
      const feather=Math.min(w,h)*.21;
      const lead=mix(-feather,far+feather,u);
      if (lead+feather<=0) return;
      const inner=Math.max(0,lead-feather), outer=Math.max(.1,lead+feather);
      const gradient=mask.createRadialGradient(centre.x,centre.y,inner,centre.x,centre.y,outer);
      gradient.addColorStop(0,'white');gradient.addColorStop(.49,'rgba(255,255,255,.66)');gradient.addColorStop(1,'transparent');
      mask.fillStyle=gradient;mask.fillRect(0,0,w,h);
      inc.save();inc.globalCompositeOperation='destination-in';inc.drawImage(maskCanvas,0,0,w,h);inc.restore();
      blit(c);
      glow(c,centre.x,centre.y,Math.min(w,h)*(.10+.12*u),Math.sin(Math.PI*u)*warmth);
    }

    function glassPass(t) {
      const u=smooth(7.55,9.73,t);
      const verts=sites.santiago.glass.map(v=>landmark('santiago',t,v));
      const [tl,tr,br,bl]=verts;
      const pane={x:(tl.x+tr.x+br.x+bl.x)/4,y:(tl.y+tr.y+br.y+bl.y)/4};
      const rx=Math.max(1,Math.min(pane.x-Math.max(tl.x,bl.x),Math.min(tr.x,br.x)-pane.x));
      const ry=Math.max(1,Math.min(pane.y-Math.max(tl.y,tr.y),Math.min(bl.y,br.y)-pane.y));
      const endScale=1.25*Math.max(w/(2*rx),h/(2*ry),1);
      const zoom=Math.exp(u*Math.log(endScale));
      const aimX=mix(pane.x,w*.5,u), aimY=mix(pane.y,h*.5,u);

      // The reflection stays registered to the glass. Move both the building and its
      // aperture with the same camera until the four edges physically leave the screen.
      ctx.save();
      ctx.translate(aimX,aimY);ctx.scale(zoom,zoom);ctx.translate(-pane.x,-pane.y);
      scenery(ctx,'santiago',t);
      ctx.restore();
      buffer();scenery(inc,'andes',t);
      const corners=verts.map(p=>({x:aimX+(p.x-pane.x)*zoom,y:aimY+(p.y-pane.y)*zoom}));
      ctx.save();ctx.beginPath();
      corners.forEach((p,i)=>i ? ctx.lineTo(p.x,p.y) : ctx.moveTo(p.x,p.y));
      ctx.closePath();ctx.clip();
      ctx.globalAlpha=smooth(0,.42,u);blit(ctx);
      const reflection=Math.sin(Math.PI*u)*(1-smooth(.30,.91,u));
      ctx.fillStyle='rgba(99,145,177,'+(.32*reflection)+')';ctx.fillRect(0,0,w,h);
      // The last crossbars pass the lens before the reflection fills the frame.
      for (let i=1;i<6;i++) {
        const v=i/6;
        ctx.strokeStyle='rgba(39,54,70,'+(.47*reflection)+')';ctx.lineWidth=Math.max(.75,zoom*.80);
        ctx.beginPath();ctx.moveTo(mix(corners[0].x,corners[3].x,v),mix(corners[0].y,corners[3].y,v));
        ctx.lineTo(mix(corners[1].x,corners[2].x,v),mix(corners[1].y,corners[2].y,v));ctx.stroke();
      }
      ctx.restore();
    }

    // The higher atmosphere becomes visible above the ridge first. Keep the near
    // silhouette in front until the camera has cleared it.
    function riseOverRidge(t) {
      scenery(ctx,'andes',t,true);buffer();earth(inc,t,'travel');
      const u=smooth(12.02,13.98,t);
      if (u>=1) blit(ctx);
      else if (u>0) {
        const feather=h*.21, edge=mix(-feather,h+feather,u);
        const slope=-.075*h/w;
        const g=inc.createLinearGradient(w*.5,edge-feather,w*.5+slope*2*feather,edge+feather);
        g.addColorStop(0,'white');g.addColorStop(1,'transparent');
        inc.save();inc.globalCompositeOperation='destination-in';inc.fillStyle=g;inc.fillRect(0,0,w,h);inc.restore();
        blit(ctx);
        const light=landmark('andes',t,[.70,.27]);
        glow(ctx,light.x,light.y,Math.min(w,h)*.126,Math.sin(Math.PI*u)*.42);
      }
      if (hasPlanes('andes')) layer(ctx,'andes',t,planesFor('andes').planes.length-1,smooth(12.70,14.30,t));
    }

    // At maximum optical cover, replace the scene behind the cloud. A building
    // and a map never share a silhouette; the glint keeps the eye on the same point.
    function cloudPass(u, anchor) {
      const cover=u<.5 ? smooth(0,.5,u) : 1-smooth(.5,1,u);
      if (cover<=.001) return;
      ctx.save();ctx.globalAlpha=cover;
      const sky=ctx.createLinearGradient(0,h,w*.75,0);
      sky.addColorStop(0,'#e6c9ae');sky.addColorStop(.36,'#bfc4cc');sky.addColorStop(1,'#7e98b0');
      ctx.fillStyle=sky;ctx.fillRect(0,0,w,h);
      const tex=images.get('mist.webp');
      if (tex) {
        ctx.globalCompositeOperation='screen';ctx.globalAlpha=.76*cover;
        ctx.drawImage(tex,w*(-.65+.40*u),h*(.18-.45*u),w*2.2,h*.96);
        ctx.drawImage(tex,-w*.13*u,h*(.30-.22*u),w*1.55,h*.92);
      }
      ctx.restore();
      glow(ctx,anchor.x,anchor.y,Math.min(w,h)*.17,cover*.63);
    }

    function flight(t) {
      const name=temple();
      if (t>=25.4 && finale) {
        background(ctx,t);
        finale.draw(ctx,t,w,h,orbit,images.get('hd/earth-east-4k.webp') || images.get('earth-east.webp'));
        return;
      }
      if (t<3.02) {earth(ctx,t,'arrival');return;}
      if (t<4.55) {
        earth(ctx,t,'arrival');buffer();scenery(inc,'santiago',t);
        lightFront(ctx,{x:w*.50,y:h*.48},smooth(3.02,4.55,t),.53);return;
      }
      if (t<7.55) {scenery(ctx,'santiago',t);return;}
      if (t<9.73) {glassPass(t);return;}
      if (t<12.02) {scenery(ctx,'andes',t);return;}
      if (t<14.40) {riseOverRidge(t);return;}
      if (t<16.96) {earth(ctx,t,'travel');return;}
      if (t<18.08) {
        const u=(t-16.96)/1.12,p=landmark(name,t,sites[name].gold);
        if (u<.5) earth(ctx,t,'travel');
        else scenery(ctx,name,t);
        cloudPass(u,{x:mix(w*.465,p.x,u),y:mix(h*.48,p.y,u)});return;
      }
      if (t<21.86) {scenery(ctx,name,t);return;}
      if (t<22.96) {
        const u=(t-21.86)/1.10,p=landmark(name,t,sites[name].gold);
        if(u<.5) scenery(ctx,name,t);
        else earth(ctx,t,'departure',p);
        cloudPass(u,p);return;
      }
      const p=landmark(name,t,sites[name].gold); earth(ctx,t,'departure',p);
    }

    function canRender(t) {
      // Hold the last sharp view while the next satellite scale decodes. Failed
      // high-resolution requests fall back to the bundled smaller plate.
      if (!navigator.connection?.saveData) {
        const highReady=file=>!loads.has(file) || images.has(file) || failed.has(file);
        if(t<1.25 && !orbit?.isReady() && !highReady('hd/earth-west-4k.webp')) return false;
        let city,km;
        if(t>=1.3 && t<4.55) {city='santiago';km=t<2 ? 2400 : t<2.65 ? 460 : t<3.65 ? 88 : 17;}
        if(t>=16.35 && t<17.52) {city='beijing';km=t<16.65 ? 2400 : t<16.95 ? 460 : t<17.35 ? 88 : 17;}
        if(t>=22.41 && t<25.2) {city='beijing';km=t<23.1 ? 17 : t<23.7 ? 88 : t<24.4 ? 460 : 2400;}
        if(city && !highReady(enhanced(regionalFile(city,km)))) return false;
      }
      const scene=name=>images.has(name+'.webp') || hasPlanes(name);
      if (t>=3.02 && t<9.73 && !scene('santiago')) return false;
      if (t>=7.55 && t<14.40 && !scene('andes')) return false;
      if (t>=17.52 && t<22.41 && !scene(temple())) return false;
      return t<12.02 || images.has('earth-turn.webp') || images.has('earth-turn-small.webp') || images.has('earth-east.webp');
    }

    return {ready,resize,duration,beats,canRender,
      render(t,x,y){ px=x;py=y;flight(clamp(t,0,duration)); },
      dispose(){alive=false;orbit?.dispose();finale?.dispose();images.clear();loads.clear();incoming.width=maskCanvas.width=1;}
    };
  }
  global.ZTAtmosphere={create,duration,beats};
})(window);
