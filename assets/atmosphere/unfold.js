// The same geographic samples move from a sphere into the interactive Miller map.
// No scaling of the Earth's silhouette, and no replacement by an unrelated dot image.
(function (global) {
  'use strict';
  const rad=Math.PI/180, tau=Math.PI*2;
  const mix=(a,b,u)=>a+(b-a)*u;
  const smooth=(a,b,x)=>{const u=Math.max(0,Math.min(1,(x-a)/(b-a)));return u*u*(3-2*u);};
  function create() {
    let data=null, points=[], lines=[],gpuReady=false,gpu=null,gpuFrames=0,cpuFrames=0;
    try{gpu=global.ZTPoints?.create();}catch(_){/* CPU fallback remains identical. */}
    const projected={x:0,y:0,z:0,a:0};
    function invalidate() {data=null;points=[];lines=[];gpuReady=false;}
    function sample(p) {
      const lat=p.lat*rad,lon=p.lon*rad;
      return Object.assign(p,{lonRad:lon,sinLat:Math.sin(lat),cosLat:Math.cos(lat)});
    }
    function prepare() {
      if(data) return true;
      const map=global.ZT?.map,geo=global.ZT?.geo;
      if(!map || !geo) return false;
      data=map.dots(true);
      if(!data.n) {data=null;return false;}
      points=Array.from({length:data.n},(_,i)=>({lon:data.wx[i],lat:geo.millerLat(data.wy[i]),
        y:data.wy[i],r:data.r[i],a:data.a[i],x:data.x[i],sy:data.y[i]}));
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
    function prewarm(w,h,pixelWidth,pixelHeight){
      if(!prepare()||!gpuReady||!gpu?.prewarm)return null;
      const radius=Math.min(w,h)*.432,cx=w*.5,cy=h*.49;
      const cam=data.projection,rect=data.rect,latitude=39.8837*rad;
      // The exact initial stationary digital globe (unfold=rotate=0).
      return gpu.prewarm({w,h,pixelWidth,pixelHeight,cx,cy,radius,lonRad:116.4066*rad,
        sinLatitude:Math.sin(latitude),cosLatitude:Math.cos(latitude),unfold:0,centreX:cx,R:radius,
        mapY:rect.top+cam.y*cam.k+cam.ay,mapK:cam.k,flattenVisibility:0,
        sphereDot:Math.max(.65,Math.min(1.6,radius*.0037)),direct:false,alpha:0});
    }
    function draw(c,t,w,h,orbit,fallback,direct=false) {
      const radius=Math.min(w,h)*.432, cx=w*.5,cy=h*.49;
      const digit=smooth(25.65,27.45,t), rotate=smooth(27.5,28.65,t);
      const unfold=smooth(28.65,31.8,t),handoff=smooth(31.8,32.6,t);
      const hasData=prepare();
      // Preserve the photographed sphere until the digital surface has taken over.
      if(digit<1 || !hasData) {
        const didDraw=orbit?.draw(c,w,h,cx,cy,radius,39.8837,116.4066,hasData?digit:0,direct&&Boolean(orbit?.canPresent?.()),true);
        if(!didDraw && fallback) {
          c.save();c.globalAlpha=hasData?1-digit:1;
          c.drawImage(fallback,cx-radius/.9,cy-radius/.9,radius/.45,radius/.45);c.restore();
        }
      }
      if(!hasData || digit<=0) return;
      if(handoff>=1) {
        const rect=data.rect,base=document.getElementById('map-base');
        c.save();c.fillStyle='#04070d';c.fillRect(0,0,w,h);
        if(base)c.drawImage(base,rect.left,rect.top,rect.width,rect.height);
        c.restore();return;
      }
      const cam=data.projection,rect=data.rect;
      const latitude=mix(39.8837,0,rotate)*rad,longitude=mix(116.4066,cam.x,rotate);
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
      c.globalAlpha=digit*(1-handoff);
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
        try{rendered=gpu.draw(c,{w,h,pixelWidth:c.canvas.width,pixelHeight:c.canvas.height,cx,cy,radius,lonRad,sinLatitude,cosLatitude,unfold,centreX,R,mapY:rect.top+cam.y*cam.k+cam.ay,mapK:cam.k,flattenVisibility,sphereDot,direct:direct&&(digit>=1||Boolean(orbit?.canPresent?.())),alpha:digit*(1-handoff)});}
        catch(_){rendered=false;}
        if(!rendered)gpuReady=false;
      }
      if(rendered)gpuFrames++;
      else{
      cpuFrames++;
      const paths=Array.from({length:16},()=>new Path2D());
      for(const p of points) {
        const q=project(p);
        if(q.a<.002 || q.x<-8 || q.x>w+8 || q.y<-8 || q.y>h+8)continue;
        const light=mix(.48+.52*Math.max(0,q.z),p.a*.82,unfold);
        const bin=Math.min(15,Math.max(0,Math.round(q.a*light*15)));
        const r=mix(sphereDot,p.r,unfold);
        paths[bin].moveTo(q.x+r,q.y);paths[bin].arc(q.x,q.y,r,0,tau);
      }
      for(let i=1;i<paths.length;i++) {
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
        const base=document.getElementById('map-base');
        c.save();c.globalAlpha=handoff;c.fillStyle='#04070d';c.fillRect(0,0,w,h);
        if(base)c.drawImage(base,rect.left,rect.top,rect.width,rect.height);
        c.restore();
      }
    }
    return {draw,prepare,prewarm,invalidate,mount:before=>gpu?.mount?.(before),beginFrame:()=>gpu?.beginFrame?.(),endFrame:()=>gpu?.endFrame?.(),canPresent:t=>t>=25.65&&t<32.6&&gpuReady&&Boolean(gpu?.canPresent?.()),diagnostics:()=>({backend:gpuReady?'webgl2-points':'canvas-paths',pointCount:points.length,gpuFrames,cpuFrames,...gpu?.diagnostics?.()}),dispose(){invalidate();gpu?.dispose();}};
  }
  global.ZTUnfold={create};
})(window);
