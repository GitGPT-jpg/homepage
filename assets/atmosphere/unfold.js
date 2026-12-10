// The same geographic samples move from a sphere into the interactive Miller map.
// No scaling of the Earth's silhouette, and no replacement by an unrelated dot image.
(function (global) {
  'use strict';
  const rad=Math.PI/180, tau=Math.PI*2;
  const mix=(a,b,u)=>a+(b-a)*u;
  const smooth=(a,b,x)=>{const u=Math.max(0,Math.min(1,(x-a)/(b-a)));return u*u*(3-2*u);};
  function create(onMapChange,options={}) {
    const origin=Object.freeze({lat:options.origin?.lat??39.8837,lon:options.origin?.lon??116.4066});
    if(!Number.isFinite(origin.lat)||!Number.isFinite(origin.lon)||Math.abs(origin.lat)>90||Math.abs(origin.lon)>180)throw new RangeError('Finite globe origin required');
    let data=null, points=[], lines=[],gpuReady=false,gpu=null,gpuFrames=0,cpuFrames=0;
    const canonicalStyle=global.ZT?.map?.pointPolicy?.().canonical===true;
    // The film lends its existing native scratch surface after the photographic
    // transitions have finished. Its owner invalidates every other write with
    // a generation counter; this renderer never resizes or disposes the loan.
    // Callers without a loan explicitly retain the original handoff path.
    const handoffCanvas=canonicalStyle?options.handoffCanvas:null;
    const handoffContext=handoffCanvas?.getContext?.('2d')||null;
    let handoffKey='',handoffBase=null,handoffBuilds=0,handoffBuildMs=0,handoffFrames=0,handoffFallbackFrames=0;
    let handoffStatus=canonicalStyle?(handoffCanvas?'not-built':'not-provided'):'disabled',handoffGeneration=null;
    try{gpu=global.ZTPoints?.create({canonical:canonicalStyle});}catch(_){/* CPU fallback remains identical. */}
    const projected={x:0,y:0,z:0,a:0};
    function invalidate() {data=null;points=[];lines=[];gpuReady=false;handoffKey='';handoffBase=null;}
    // A delayed map measurement must also wake a paused movie, whose immediate
    // resize draw may already have cached the preceding map projection.
    const unsubscribe=canonicalStyle?global.ZT?.map?.onPointChange?.(()=>{invalidate();onMapChange?.();}):null;
    function sample(p) {
      const lat=p.lat*rad,lon=p.lon*rad;
      return Object.assign(p,{lonRad:lon,sinLat:Math.sin(lat),cosLat:Math.cos(lat)});
    }
    function prepare() {
      if(data&&!canonicalStyle)return true;
      const map=global.ZT?.map,geo=global.ZT?.geo;
      if(!map || !geo) return false;
      if(data&&data.revision===map.pointRevision?.())return true;
      if(data)invalidate();
      data=map.dots(true);
      if(!data.n) {data=null;return false;}
      points=Array.from({length:data.n},(_,i)=>({lon:data.wx[i],lat:geo.millerLat(data.wy[i]),
        y:data.wy[i],r:data.r[i],a:data.a[i],x:data.x[i],sy:data.y[i],
        mapAlpha:data.mapAlpha?.[i],mapWarm:data.mapWarm?.[i],id:data.id?.[i]}));
      // Geography stays in degrees until each frame is projected.
      for(let lat=-60;lat<=80;lat+=20) {
        const line=[];for(let lon=-180;lon<=180;lon+=3)line.push({lon,lat,y:geo.millerY(lat)});
        lines.push(line);
      }
      for(let lon=-180;lon<180;lon+=30) {
        const line=[];for(let lat=-80;lat<=84;lat+=2)line.push({lon,lat,y:geo.millerY(lat)});
        lines.push(line);
      }
      points.forEach(sample);lines.forEach(line=>line.forEach(sample));
      try{gpuReady=Boolean(gpu?.prepare(points));}catch(_){gpuReady=false;}
      return true;
    }
    function opaqueHandoff(c,w,h){
      if(!canonicalStyle||!handoffCanvas)return null;
      const base=document.getElementById('map-base'),width=c.canvas?.width,height=c.canvas?.height;
      if(!handoffContext||!base){handoffKey='';handoffBase=null;handoffStatus='missing-context-or-map';return null;}
      if(handoffCanvas===c.canvas||handoffCanvas===base||!(width>0&&height>0&&w>0&&h>0)||
        handoffCanvas.width!==width||handoffCanvas.height!==height||!(base.width>0&&base.height>0)){
        handoffKey='';handoffBase=null;handoffStatus='invalid-borrowed-backing';return null;
      }
      const generation=typeof options.handoffGeneration==='function'?options.handoffGeneration():0;
      const r=data.rect,key=[data.revision,data.epoch,r.left,r.top,r.width,r.height,w,h,width,height,
        handoffCanvas.width,handoffCanvas.height,base.width,base.height,generation,
        handoffContext.imageSmoothingEnabled,handoffContext.imageSmoothingQuality].join('|');
      if(key===handoffKey&&base===handoffBase){handoffStatus='ready';return handoffCanvas;}
      const clock=()=>global.performance?.now?.()??Date.now(),started=clock(),target=handoffContext;
      target.save();
      try{
        target.setTransform(width/w,0,0,height/h,0,0);target.globalAlpha=1;target.globalCompositeOperation='source-over';
        // map-base is transparent. Compose it onto a real opaque background
        // before fading the entire target once; CSS opacity alone is not enough.
        target.fillStyle='#04070d';target.fillRect(0,0,w,h);
        target.drawImage(base,r.left,r.top,r.width,r.height);
        handoffKey=key;handoffBase=base;handoffGeneration=generation;handoffStatus='ready';handoffBuilds++;
        handoffBuildMs+=Math.max(0,clock()-started);
      }catch(_){handoffKey='';handoffBase=null;handoffStatus='build-failed';return null;}
      finally{target.restore();}
      return handoffCanvas;
    }
    function prewarm(w,h,pixelWidth,pixelHeight){
      if(!prepare()||!gpuReady||!gpu?.prewarm)return null;
      const radius=Math.min(w,h)*.432,cx=w*.5,cy=h*.49;
      const cam=data.projection,rect=data.rect,latitude=origin.lat*rad;
      // The exact initial stationary digital globe (unfold=rotate=0).
      return gpu.prewarm({w,h,pixelWidth,pixelHeight,cx,cy,radius,lonRad:origin.lon*rad,
        sinLatitude:Math.sin(latitude),cosLatitude:Math.cos(latitude),unfold:0,centreX:cx,R:radius,
        mapY:rect.top+cam.y*cam.k+cam.ay,mapK:cam.k,flattenVisibility:0,
        mapRect:rect,sphereDot:Math.max(.65,Math.min(1.6,radius*.0037)),direct:false,alpha:0});
    }
    function draw(c,t,w,h,orbit,fallback,direct=false) {
      const radius=Math.min(w,h)*.432, cx=w*.5,cy=h*.49;
      const digit=smooth(25.65,27.45,t), rotate=smooth(27.5,28.65,t);
      const unfold=smooth(28.65,31.8,t),handoff=smooth(31.8,32.6,t);
      const hasData=prepare();
      // In normal playback the first finale draw is at 25.4 seconds. Earlier
      // scenes no longer own the scratch canvas, so the true map target can be
      // composed before the handoff without allocating another native surface.
      const handoffTarget=hasData&&t>=25.4?opaqueHandoff(c,w,h):null;
      // Preserve the photographed sphere until the digital surface has taken over.
      if(digit<1 || !hasData) {
        const didDraw=orbit?.draw(c,w,h,cx,cy,radius,origin.lat,origin.lon,hasData?digit:0,direct&&Boolean(orbit?.canPresent?.()),true);
        if(!didDraw && fallback) {
          c.save();c.globalAlpha=hasData?1-digit:1;
          c.drawImage(fallback,cx-radius/.9,cy-radius/.9,radius/.45,radius/.45);c.restore();
        }
      }
      if(!hasData || digit<=0) return;
      if(handoff>=1) {
        if(handoffTarget){c.save();c.globalAlpha=1;c.drawImage(handoffTarget,0,0,w,h);c.restore();handoffFrames++;return;}
        if(canonicalStyle)handoffFallbackFrames++;
        const rect=data.rect,base=document.getElementById('map-base');
        c.save();c.fillStyle='#04070d';c.fillRect(0,0,w,h);
        if(base)c.drawImage(base,rect.left,rect.top,rect.width,rect.height);
        c.restore();return;
      }
      const cam=data.projection,rect=data.rect;
      const latitude=mix(origin.lat,0,rotate)*rad,longitude=mix(origin.lon,cam.x,rotate);
      const targetX=rect.left+cam.ax, centreX=mix(cx,targetX,unfold);
      const R=mix(radius,cam.k/rad,unfold),bend=1-unfold;
      const sinLatitude=Math.sin(latitude),cosLatitude=Math.cos(latitude),lonRad=longitude*rad;
      const flattenVisibility=smooth(0,.58,unfold),sphereDot=Math.max(.65,Math.min(1.6,radius*.0037));
      function project(p) {
        const theta=p.lonRad-lonRad,cosTheta=Math.cos(theta);
        const z=p.sinLat*sinLatitude+p.cosLat*cosLatitude*cosTheta;
        const globeY=cy-radius*(p.sinLat*cosLatitude-p.cosLat*cosTheta*sinLatitude);
        const x=unfold===0 ? cx+radius*p.cosLat*Math.sin(theta) :
          centreX+R*mix(p.cosLat,1,unfold)*(bend<.0001?theta:Math.sin(theta*bend)/bend);
        const y=mix(globeY,rect.top+(cam.y-p.y)*cam.k+cam.ay,unfold);
        projected.x=x;projected.y=y;projected.z=z;projected.a=mix(smooth(-.015,.11,z),1,flattenVisibility);
        return projected;
      }
      c.save();
      // A real opaque target already attenuates everything beneath it by 1-h.
      // Keep both points and wire at their original digit opacity, so the two
      // complete endpoints crossfade once instead of passing through a dark dip.
      const pointAlpha=digit*(handoffTarget?1:1-handoff);
      c.globalAlpha=pointAlpha;
      // Thin wire meridians give the volume a readable, restrained structure.
      c.lineWidth=.7;c.strokeStyle='rgba(99,188,223,.21)';
      for(const line of lines) {
        let lastX=null;c.beginPath();
        for(const p of line) {
          const q=project(p);
          if(q.a<.1 || (lastX!==null && Math.abs(q.x-lastX)>w*.5)) {lastX=null;continue;}
          if(lastX!==null)c.lineTo(q.x,q.y);else c.moveTo(q.x,q.y);
          lastX=q.x;
        }
        c.stroke();
      }
      // Group by opacity to avoid thousands of canvas state changes each frame.
      // GPU retains the original dot count, radius, visibility and geographic projection.
      // Canvas is used only when WebGL2 initialization or context fails.
      let rendered=false;
      if(gpuReady && c.canvas) {
        try{rendered=gpu.draw(c,{w,h,pixelWidth:c.canvas.width,pixelHeight:c.canvas.height,cx,cy,radius,lonRad,sinLatitude,cosLatitude,unfold,centreX,R,mapY:rect.top+cam.y*cam.k+cam.ay,mapK:cam.k,mapRect:rect,flattenVisibility,sphereDot,direct:direct&&(digit>=1||Boolean(orbit?.canPresent?.())),alpha:pointAlpha});}
        catch(_){rendered=false;}
        if(!rendered)gpuReady=false;
      }
      if(rendered)gpuFrames++;
      else{
      cpuFrames++;
      const paths=data.canonical?new Map():Array.from({length:16},()=>new Path2D());
      for(const p of points) {
        const q=project(p);
        if(q.a<.002 || q.x<-8 || q.x>w+8 || q.y<-8 || q.y>h+8)continue;
        const light=mix(.48+.52*Math.max(0,q.z),data.canonical?p.mapAlpha:p.a*.82,unfold);
        const bin=Math.min(15,Math.max(0,Math.round(q.a*light*15)));
        const r=mix(sphereDot,p.r,unfold);
        if(data.canonical) {
          // Once this correction has positive weight the existing visibility
          // ramp is already exactly one. Binning by the map style and original
          // sphere bin keeps a bounded number of Canvas paths in the fallback.
          const alpha=mix(bin/15,q.a*p.mapAlpha,smooth(.9,1,unfold));
          const key=p.mapWarm+':'+p.mapAlpha+':'+bin;
          if(!paths.has(key))paths.set(key,{path:new Path2D(),alpha,warm:p.mapWarm});
          const path=paths.get(key).path;path.moveTo(q.x+r,q.y);path.arc(q.x,q.y,r,0,tau);
        }else{paths[bin].moveTo(q.x+r,q.y);paths[bin].arc(q.x,q.y,r,0,tau);}
      }
      if(data.canonical){
        const fill=()=>{for(const {path,alpha,warm} of paths.values()) {
          if(alpha<=0)continue;
          c.fillStyle='rgba('+Math.round(mix(116,warm?255:160,unfold))+','+Math.round(mix(208,warm?188:186,unfold))+','+Math.round(mix(238,warm?92:226,unfold))+','+alpha+')';c.fill(path);
        }};
        // The mobile live map occupies a band, not the entire movie viewport.
        // Fade only pixels outside its actual rectangle as flattening finishes;
        // all geographic vertices remain submitted throughout the transition.
        const clip=smooth(.9,1,unfold);
        if(clip>0){
          c.save();c.beginPath();c.rect(rect.left,rect.top,rect.width,rect.height);c.clip();fill();c.restore();
          if(clip<1){c.save();c.beginPath();c.rect(0,0,w,h);c.rect(rect.left,rect.top,rect.width,rect.height);c.clip('evenodd');c.globalAlpha*=1-clip;fill();c.restore();}
        }else fill();
      }
      else for(let i=1;i<paths.length;i++) {
        c.fillStyle='rgba('+Math.round(mix(116,160,unfold))+','+Math.round(mix(208,186,unfold))+','+Math.round(mix(238,226,unfold))+','+(i/15)+')';
        c.fill(paths[i]);
      }
      }
      // An orbital scan reveals the change of material, then leaves a clean globe.
      const scan=smooth(25.8,27.5,t);
      if(scan>0 && scan<1) {
        const y=cy+radius*(1-2*scan),half=radius*Math.sqrt(Math.max(0,1-(1-2*scan)**2));
        c.globalAlpha=Math.sin(scan*Math.PI)*.65;
        const g=c.createLinearGradient(cx-half,y,cx+half,y);
        g.addColorStop(0,'transparent');g.addColorStop(.4,'#b5f4ff');g.addColorStop(.6,'#b5f4ff');g.addColorStop(1,'transparent');
        c.strokeStyle=g;c.lineWidth=1.3;c.beginPath();c.moveTo(cx-half,y);c.lineTo(cx+half,y);c.stroke();
      }
      c.restore();
      // Resolve to the actual live map at exactly its screen coordinates.
      if(handoff>0) {
        c.save();c.globalAlpha=handoff;
        if(handoffTarget){c.drawImage(handoffTarget,0,0,w,h);handoffFrames++;}
        else{
          if(canonicalStyle)handoffFallbackFrames++;
          const base=document.getElementById('map-base');c.fillStyle='#04070d';c.fillRect(0,0,w,h);
          if(base)c.drawImage(base,rect.left,rect.top,rect.width,rect.height);
        }
        c.restore();
      }
    }
    return {draw,prepare,prewarm,invalidate,mount:before=>gpu?.mount?.(before),beginFrame:()=>gpu?.beginFrame?.(),endFrame:()=>gpu?.endFrame?.(),canPresent:t=>t>=25.65&&t<32.6&&gpuReady&&Boolean(gpu?.canPresent?.()),diagnostics:()=>({backend:gpuReady?'webgl2-points':'canvas-paths',pointCount:points.length,
      canonicalPoints:Boolean(data?.canonical),canonicalCount:data?.canonicalCount||0,geographyHash:data?.geographyHash||null,mapEpoch:data?.epoch??null,
      mapRevision:data?.revision??null,
      handoff:{mode:canonicalStyle?(handoffCanvas&&handoffContext?'borrowed-linear':'legacy-no-borrowed-target'):'legacy-default',status:handoffStatus,
        builds:handoffBuilds,buildCpuMs:Math.round(handoffBuildMs*1000)/1000,frames:handoffFrames,fallbackFrames:handoffFallbackFrames,
        generation:handoffGeneration,borrowed:Boolean(handoffCanvas),additionalExplicitCanvasBackingBytes:0,internalSnapshotAllocation:'unmeasured',
        width:handoffCanvas?.width||0,height:handoffCanvas?.height||0},
      mapVisibleCanonicalCount:data?.visibleCanonicalCount??null,mapExtraVisibleCount:data?.extraVisibleCount??null,
      gpuFrames,cpuFrames,...gpu?.diagnostics?.()}),dispose(){unsubscribe?.();invalidate();gpu?.dispose();}};
  }
  global.ZTUnfold={create};
})(window);
