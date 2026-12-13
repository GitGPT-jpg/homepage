// Orthographic Earth. The surface is sampled at the drawing buffer's resolution.
(function (global) {
  'use strict';
  // Only smooth, geographically invariant lighting terms are tabulated.
  // Signed square-root spacing resolves the steep response near the terminator.
  function lightingFactors(facing) {
    const u=Math.max(0,Math.min(1,(facing+.10)/.26)),day=u*u*(3-2*u);
    const sun=Math.max(facing,0),twilight=(facing-.025)/.15;
    return [day,(.12+1.16*sun**.45)*day,(.106+1.01*sun**.42)*day,Math.exp(-twilight*twilight)];
  }
  function makeLightingTable(width) {
    const out=new Float32Array(width*4);
    for(let i=0;i<width;i++){
      const u=2*i/(width-1)-1;
      out.set(lightingFactors(u*Math.abs(u)),i*4);
    }
    return out;
  }
  // Conservative interval proof including adjacent fragment derivative lanes.
  // Every pixel must be inside the opaque sphere and fully sunlit. If either
  // bound is uncertain, retain the complete original shader.
  const sunLength=Math.hypot(-.69,.65,.32);
  const sunX=-.69/sunLength,sunY=.65/sunLength,sunZ=.32/sunLength;
  function fullyLitViewport(width,height,cx,cy,radius){
    if(![width,height,cx,cy,radius].every(Number.isFinite)||width<=0||height<=0||radius<=2)return false;
    const x0=(-2-cx)/radius,x1=(width+2-cx)/radius;
    const y0=(-2-cy)/radius,y1=(height+2-cy)/radius;
    const bound=Math.max(x0*x0,x1*x1)+Math.max(y0*y0,y1*y1);
    const opaque=1-1.2/radius;
    if(bound>=opaque*opaque)return false;
    const minimum=sunX*x1+sunY*y0+sunZ*Math.sqrt(Math.max(0,1-bound));
    return minimum>=.161;
  }
  // Bound geographic interpolation error in source texels, not screen
  // pixels. A positive longitude denominator keeps the whole view away from
  // the polar singularity and the atan seam. The Hessian bound covers both
  // coordinates and all points of a grid triangle. Only experimental mode
  // uses it; production keeps exact per-fragment geography pending A/B.
  function meshErrorBound(width,height,cx,cy,radius,latitude,step=6){
    if(![width,height,cx,cy,radius,latitude,step].every(Number.isFinite)||width<=0||height<=0||radius<=0||step<=0)return Infinity;
    const x=Math.max(Math.abs(-2-cx),Math.abs(width+2-cx))/radius;
    const y=Math.max(Math.abs(-2-cy),Math.abs(height+2-cy))/radius;
    const m=Math.hypot(x,y);
    if(m>=.8)return Infinity;
    const z=Math.sqrt(1-m*m),phi=latitude*Math.PI/180,C=Math.cos(phi),S=Math.abs(Math.sin(phi));
    const q=C*z-S*y;
    if(q<=.25)return Infinity;
    const a=Math.sqrt(Math.max(0,1-q*q)),ga=C+S*m/z,gq=S+C*m/z;
    const ha=S/z**3,hq=C/z**3;
    const hlat=ha/q+a*ga*ga/q**3;
    const hlon=(1+gq*gq)/(q*q)+hq/q;
    // Maximum triangle diameter <= sqrt(2)*step; linear interpolation's
    // Taylor remainder <= .5*H*diameter^2. Worst-case 16Kx8K texture.
    return 16384/(2*Math.PI)*Math.max(hlat,hlon)*(step/radius)**2;
  }
  const meshStep=6,meshMaxError=.20;
  const vertex = `#version 300 es
layout(location=0) in vec2 position;
void main() { gl_Position=vec4(position,0.,1.); }`;
  const fragment = `#version 300 es
precision highp float;
uniform vec2 resolution, centre;
uniform float radius, longitude, digital;
uniform vec2 cameraLat;
uniform sampler2D surfaceMap, cloudMap, lightMap, lightingMap;
uniform float lightingWidth;
out vec4 color;
const float PI=3.14159265359;
void main() {
  vec2 p=(gl_FragCoord.xy-centre)/radius;
  float d2=dot(p,p);
  float aa=1.2/radius;
  // At this falloff the original halo is below half of one 8-bit alpha level.
  float cutoff=1.10+aa;
  if(d2>cutoff*cutoff){color=vec4(0.);return;}
  float distance=sqrt(d2);
  vec3 sun=normalize(vec3(-.69,.65,.32));
  if (distance>1.+aa) {
    float limb=dot(normalize(vec3(p,0.)),sun);
    float day=smoothstep(.04,.83,limb);
    float falloff=distance-1.;
    float blue=(.13*exp(-falloff/.0042)+.04*exp(-falloff/.013))*day;
    float haloAngle=(limb-.045)/.17;
    float amber=exp(-falloff/.0028)*exp(-haloAngle*haloAngle)*smoothstep(-.6,.25,p.y);
    vec3 halo=blue*vec3(.32,.65,1.)+amber*vec3(.40,.16,.035);
    float alpha=clamp(max(halo.r,max(halo.g,halo.b))*3.,0.,1.)*(1.-digital);
    color=vec4(halo*alpha,alpha);
    return;
  }
  float z=sqrt(max(0.,1.-d2));
  float lat=asin(clamp(p.y*cameraLat.y+z*cameraLat.x,-1.,1.));
  float lon=longitude+atan(p.x,z*cameraLat.y-p.y*cameraLat.x);
  vec2 uv=vec2(lon/(2.*PI)+.5,.5-lat/PI);
  vec2 wrapped=vec2(fract(uv.x),uv.y);
  // Continuous derivatives at the longitude seam prevent a low-mipmap stripe.
  vec2 dx=dFdx(uv),dy=dFdy(uv);
  dx.x-=round(dx.x);dy.x-=round(dy.x);
  vec3 ground=textureGrad(surfaceMap,wrapped,dx,dy).rgb;
  float clouds=pow(textureGrad(cloudMap,wrapped,dx,dy).r,1.15)*.87;
  vec3 normal=vec3(p,z);
  float facing=dot(normal,sun),day=smoothstep(-.10,.16,facing);
  float water=smoothstep(.015,.105,ground.b-max(ground.r,ground.g));
  vec3 land=ground*vec3(.89,.92,.85)+vec3(.029,.020,.021);
  vec3 ocean=ground*vec3(.59,.69,.73)+vec3(.027,.084,.136);
  vec3 surface=mix(land,ocean,water);
  float lit,cloudLight,twilight;
  if(lightingWidth>1.){
    float q=sign(facing)*sqrt(abs(clamp(facing,-1.,1.)));
    float x=((q*.5+.5)*(lightingWidth-1.)+.5)/lightingWidth;
    vec4 factors=textureLod(lightingMap,vec2(x,.5),0.);
    lit=factors.g;cloudLight=factors.b;twilight=factors.a;
  }else{
    lit=(.12+1.16*pow(max(facing,0.),.45))*day;
    cloudLight=(.106+1.01*pow(max(facing,0.),.42))*day;
    float angle=(facing-.025)/.15;twilight=exp(-angle*angle);
  }
  // No specular calculation on fully dark pixels or non-water surfaces.
  float specular=0.;
  if(day>0.&&water>0.)specular=pow(max(dot(normal,normalize(sun+vec3(0.,0.,1.))),0.),43.);
  vec3 daytime=surface*lit+specular*water*day*vec3(.27,.34,.39);
  vec3 cloudy=cloudLight*vec3(.91,.96,1.)+vec3(.023,.038,.060)*(1.-day);
  vec3 earth=mix(daytime,cloudy,clamp(clouds,0.,.94));
  if(day<1.){
    earth+=(1.-day)*(surface*.07+vec3(.009,.016,.029));
    // Avoid the night texture sample and its power operation on the day side.
    if(day<.9999){
      float lights=textureGrad(lightMap,wrapped,dx,dy).r;
      earth+=(1.-day)*(1.-.8*clouds)*pow(clamp((lights-.03)/.97,0.,1.),.76)*vec3(1.14,.77,.41);
    }
  }
  earth+=twilight*(.4+.6*clouds)*vec3(.051,.024,.015);
  earth+=pow(1.-z,4.6)*(.035+.35*smoothstep(.01,.75,facing))*vec3(.33,.65,.96);
  float rim=(1.-distance)/.006;
  earth+=exp(-rim*rim)*twilight*smoothstep(-.6,.25,p.y)*vec3(.58,.26,.055);
  if(digital>0.){
    float luminance=dot(earth,vec3(.2126,.7152,.0722));
    earth=mix(earth,luminance*vec3(.50,.78,1.1),digital*.85);
  }
  float alpha=(1.-smoothstep(1.-aa,1.+aa,distance))*(1.-digital);
  color=vec4(earth*alpha,alpha);
}`;

  // Indexed native-pixel grid: expensive asin/atan move to shared vertices,
  // while all material/light/texture sampling remains per fragment.
  const meshVertex=`#version 300 es
precision highp float;
precision highp int;
uniform ivec2 grid;
uniform vec2 resolution,centre,cameraLat;
uniform float radius,longitude;
out vec2 meshUv;
const float PI=3.14159265359;
void main(){
  int stride=grid.x+1;
  vec2 uv=vec2(float(gl_VertexID%stride)/float(grid.x),float(gl_VertexID/stride)/float(grid.y));
  vec2 p=(uv*resolution-centre)/radius;
  float z=sqrt(max(0.,1.-dot(p,p)));
  float lat=asin(clamp(p.y*cameraLat.y+z*cameraLat.x,-1.,1.));
  float lon=longitude+atan(p.x,z*cameraLat.y-p.y*cameraLat.x);
  meshUv=vec2(lon/(2.*PI)+.5,.5-lat/PI);
  gl_Position=vec4(uv*2.-1.,0.,1.);
}`;
  const meshFragment=fragment.replace('out vec4 color;','in vec2 meshUv;\nout vec4 color;').replace(
    '  float lat=asin(clamp(p.y*cameraLat.y+z*cameraLat.x,-1.,1.));\n  float lon=longitude+atan(p.x,z*cameraLat.y-p.y*cameraLat.x);\n  vec2 uv=vec2(lon/(2.*PI)+.5,.5-lat/PI);',
    '  vec2 uv=meshUv;'
  );

  // A separate opaque/daylit analytic variant. All geographic math, texture
  // filtering and visible lighting are identical to the full shader.
  const dayFragment=`#version 300 es
precision highp float;
uniform vec2 centre;
uniform float radius,longitude;
uniform vec2 cameraLat;
uniform sampler2D surfaceMap,cloudMap;
out vec4 color;
const float PI=3.14159265359;
void main(){
  vec2 p=(gl_FragCoord.xy-centre)/radius;
  float d2=dot(p,p);
  float z=sqrt(max(0.,1.-d2));
  vec3 normal=vec3(p,z),sun=normalize(vec3(-.69,.65,.32));
  float lat=asin(clamp(p.y*cameraLat.y+z*cameraLat.x,-1.,1.));
  float lon=longitude+atan(p.x,z*cameraLat.y-p.y*cameraLat.x);
  vec2 uv=vec2(lon/(2.*PI)+.5,.5-lat/PI);
  vec2 wrapped=vec2(fract(uv.x),uv.y);
  vec2 dx=dFdx(uv),dy=dFdy(uv);
  dx.x-=round(dx.x);dy.x-=round(dy.x);
  vec3 ground=textureGrad(surfaceMap,wrapped,dx,dy).rgb;
  float clouds=pow(textureGrad(cloudMap,wrapped,dx,dy).r,1.15)*.87;
  float facing=dot(normal,sun);
  float water=smoothstep(.015,.105,ground.b-max(ground.r,ground.g));
  vec3 land=ground*vec3(.89,.92,.85)+vec3(.029,.020,.021);
  vec3 ocean=ground*vec3(.59,.69,.73)+vec3(.027,.084,.136);
  vec3 surface=mix(land,ocean,water);
  float lit=.12+1.16*pow(max(facing,0.),.45);
  float cloudLight=.106+1.01*pow(max(facing,0.),.42);
  float specular=0.;
  if(water>0.)specular=pow(max(dot(normal,normalize(sun+vec3(0.,0.,1.))),0.),43.);
  vec3 daytime=surface*lit+specular*water*vec3(.27,.34,.39);
  vec3 cloudy=cloudLight*vec3(.91,.96,1.);
  vec3 earth=mix(daytime,cloudy,clamp(clouds,0.,.94));
  float angle=(facing-.025)/.15;
  float twilight=exp(-angle*angle);
  earth+=twilight*(.4+.6*clouds)*vec3(.051,.024,.015);
  earth+=pow(1.-z,4.6)*(.035+.35*smoothstep(.01,.75,facing))*vec3(.33,.65,.96);
  float rim=(1.-sqrt(d2))/.006;
  earth+=exp(-rim*rim)*twilight*smoothstep(-.6,.25,p.y)*vec3(.58,.26,.055);
  color=vec4(earth,1.);
}`;

  // Recolor the exact, premultiplied stationary Earth image. Native-resolution
  // texelFetch avoids spatial resampling.
  const cacheFragment=`#version 300 es
precision highp float;
uniform sampler2D cachedEarth;
uniform vec2 centre;
uniform float radius,digital;
out vec4 color;
void main(){
  vec4 base=texelFetch(cachedEarth,ivec2(gl_FragCoord.xy),0);
  vec2 p=(gl_FragCoord.xy-centre)/radius;
  if(length(p)<=1.+1.2/radius&&digital>0.){
    float luminance=dot(base.rgb,vec3(.2126,.7152,.0722));
    base.rgb=mix(base.rgb,luminance*vec3(.50,.78,1.1),digital*.85);
  }
  color=base*(1.-digital);
}`;
  function textureSources(maximum,{width,pixelWidth,pixelHeight,deviceMemory=8,saveData=false}) {
    const big=maximum>=8192;
    const ultra=big&&width>=1000&&Math.max(pixelWidth,pixelHeight)>=2048&&maximum>=16384&&deviceMemory>=8&&!saveData;
    const day=big?'assets/atmosphere/hd/earth-day-8192.webp':'assets/earth-day-4096.webp';
    return {surface:ultra?'assets/atmosphere/hd/earth-day-16384.jpg':day,fallback:day,
      cloud:big?'assets/atmosphere/hd/earth-clouds-8192.webp':'assets/earth-clouds-4096.webp',
      night:big?'assets/atmosphere/hd/earth-lights-8192.webp':'assets/earth-night-4096.webp'};
  }
  function texturePool(viewport=null) {
    const entries=new Map(),sources=[];
    const now=()=>global.performance?.now?.()??Date.now(),started=now(),elapsed=()=>Math.round(now()-started);
    const view=viewport?Object.freeze({...viewport}):null;
    let disposed=false;
    function request(file) {
      if(disposed)return Promise.resolve(null);
      if(entries.has(file))return entries.get(file).promise;
      const image=new Image(),record={file,state:'pending',width:0,height:0,released:false,requestedMs:elapsed()};
      sources.push(record);
      let settle,settled=false,loaded=false,decoded=false;
      const promise=new Promise(resolve=>{settle=resolve;});
      function finish(value,state) {
        if(settled)return;
        settled=true;record.state=state;record.completedMs=elapsed();
        if(value){record.width=image.naturalWidth;record.height=image.naturalHeight;}
        image.onload=image.onerror=null;settle(value);
      }
      function available(){if(loaded&&decoded)finish(image,'decoded');}
      const entry={promise,cancel(reason){
        record.released=true;record.releaseReason=reason;
        finish(null,'cancelled');image.onload=image.onerror=null;
        image.removeAttribute('src');
      }};
      entries.set(file,entry);
      image.decoding='async';image.fetchPriority='high';
      image.onload=()=>{loaded=true;record.loadEventMs=elapsed();available();};
      image.onerror=()=>finish(null,'failed');
      image.src=file;
      // Start decoding before context creation can block the main thread.
      // Keep the completed-load fallback when decode() is unsupported/rejects.
      // Both outcomes are handled immediately, including cancellation.
      try{Promise.resolve(image.decode()).then(()=>{decoded=true;record.decodeMs=elapsed();available();},()=>{decoded=true;record.decodeMs=elapsed();available();});}
      catch(_){decoded=true;available();}
      return promise;
    }
    function retain(files) {
      const wanted=new Set(files);
      for(const [file,entry] of entries)if(!wanted.has(file)){entry.cancel('unused');entries.delete(file);}
    }
    function dispose() {
      if(disposed)return;
      disposed=true;
      for(const entry of entries.values())entry.cancel('disposed');
      entries.clear();
    }
    return {viewport:view,request,retain,dispose,elapsed,diagnostics:()=>({disposed,viewport:view?{...view}:null,sources:sources.map(source=>({...source}))})};
  }
  function prefetch({width,height,ratio=1}) {
    const pool=texturePool({width,height,ratio}),saveData=Boolean(navigator.connection?.saveData);
    if(!saveData){
      // Context creation can overlap the scalar maps, but the largest surface
      // must wait for MAX_TEXTURE_SIZE. Never decode a speculative 16K surface
      // that an 8K device will immediately discard.
      const plan=textureSources(Infinity,{width,pixelWidth:Math.max(1,Math.round(width*ratio)),pixelHeight:Math.max(1,Math.round(height*ratio)),deviceMemory:navigator.deviceMemory||8,saveData});
      for(const file of [plan.cloud,plan.night])pool.request(file);
    }
    return pool;
  }
  function create(onReady,options={}) {
    const clock=()=>global.performance?.now?.()??Date.now();
    const prepared=options.prefetch||texturePool();
    const canvas=document.createElement('canvas');
    const contextStarted=clock();
    let gl;
    try{gl=canvas.getContext('webgl2',{alpha:true,premultipliedAlpha:true,antialias:false,depth:false,stencil:false,powerPreference:'high-performance',preserveDrawingBuffer:options.preserveDrawingBuffer===true});}
    catch(error){prepared.dispose();throw error;}
    const contextMs=Math.round(clock()-contextStarted);
    if (!gl) {prepared.dispose();return null;}
    let alive=true, ready=false, lost=false, sealed=false, pixelRatio=1, logicalWidth=1;
    const textures=[],maximum=gl.getParameter(gl.MAX_TEXTURE_SIZE);
    const surfaceLimit=options.surfaceLimit===8192?Math.min(8192,maximum):maximum;
    let loadPromise=null,selectedSources=[],uploadedSources=[];
    if(prepared.viewport&&!navigator.connection?.saveData){
      const {width,height,ratio}=prepared.viewport;
      const plan=textureSources(surfaceLimit,{width,pixelWidth:Math.max(1,Math.round(width*ratio)),pixelHeight:Math.max(1,Math.round(height*ratio)),deviceMemory:navigator.deviceMemory||8,saveData:false});
      // Start the capability-qualified surface before shader preparation.
      // load() rechecks against the latest resize before any texture upload.
      selectedSources=[plan.surface,plan.cloud,plan.night];
      prepared.retain(selectedSources);
      for(const file of selectedSources)prepared.request(file);
    }
    let cacheKey='',cacheHits=0,cacheMisses=0,cacheEnabled=options.cache!==false,cacheTexture=null,cacheFbo=null,cacheBytes=0,cacheProgram=null,cacheUniforms=null;
    const shaderStarted=clock();
    const shaderPreparation={submittedMs:0,linkedMs:0,totalMs:0,programs:[]};
    let dayProgram=null,dayUniforms=null,dayEnabled=options.day!==false,dayFrames=0,dayEligibleFrames=0;
    let meshEnabled=options.mesh===true,meshProgram=null,meshUniforms=null,meshVao=null,meshIndices=null,meshCount=0,meshNx=0,meshNy=0,meshFrames=0,meshEligible=0,meshWorstBound=0;
    const cacheSupported=cacheEnabled&&Boolean(gl.getExtension('EXT_color_buffer_float'));
    // Submit the whole preparation batch before asking for a result. A
    // COMPILE_STATUS read after each shader serializes otherwise independent
    // compilation, and repeating it in resize delays the first image request.
    // Programs share the identical fullscreen vertex shader; GLSL is unchanged.
    const compiled=new Map(),pending=[];
    function stageProgram(name,fragmentSource,vertexSource=vertex){
      const candidate={name,program:gl.createProgram(),shaders:[]};
      pending.push(candidate);
      if(!candidate.program)throw Error(name+' program allocation failed');
      for(const [type,source] of [[gl.VERTEX_SHADER,vertexSource],[gl.FRAGMENT_SHADER,fragmentSource]]){
        let shader=compiled.get(source);
        if(!shader){shader=gl.createShader(type);if(!shader)throw Error(name+' shader allocation failed');compiled.set(source,shader);gl.shaderSource(shader,source);gl.compileShader(shader);}
        gl.attachShader(candidate.program,shader);candidate.shaders.push(shader);
      }
      return candidate;
    }
    function stageOptional(name,fragmentSource,vertexSource=vertex){
      const start=pending.length;
      try{return stageProgram(name,fragmentSource,vertexSource);}
      catch(error){
        const [candidate]=pending.splice(start,1);
        if(candidate?.program)gl.deleteProgram(candidate.program);
        shaderPreparation.programs.push({name,linked:false,waitMs:0,error:String(error)});
        return null;
      }
    }
    let mainCandidate,dayCandidate,meshCandidate,cacheCandidate,plateCandidate,valleyCandidate;
    try{
      mainCandidate=stageProgram('analytic',fragment);
      if(dayEnabled)dayCandidate=stageOptional('day',dayFragment);
      if(meshEnabled)meshCandidate=stageOptional('mesh',meshFragment,meshVertex);
      if(cacheSupported)cacheCandidate=stageOptional('cache',cacheFragment);
      if(options.regions&&global.ZTZoom&&maximum>=4096){
        plateCandidate=stageOptional('plate',global.ZTZoom.plate);
        valleyCandidate=stageOptional('valley',global.ZTZoom.valley);
      }
      for(const candidate of pending)gl.linkProgram(candidate.program);
      shaderPreparation.submittedMs=Math.round(clock()-shaderStarted);
      for(const candidate of pending){
        const waitStarted=clock(),linked=Boolean(gl.getProgramParameter(candidate.program,gl.LINK_STATUS));
        const result={name:candidate.name,linked,waitMs:Math.round(clock()-waitStarted)};
        if(!linked){
          // Only failed links need per-shader diagnostics. Optional programs
          // still fall back to the complete analytic path as before.
          const errors=[gl.getProgramInfoLog(candidate.program)];
          for(const shader of candidate.shaders)if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))errors.push(gl.getShaderInfoLog(shader));
          result.error=errors.filter(Boolean).join('; ')||candidate.name+' shader link failed';
          gl.deleteProgram(candidate.program);candidate.program=null;
        }
        shaderPreparation.programs.push(result);
      }
      shaderPreparation.linkedMs=Math.round(clock()-shaderStarted);
      if(!mainCandidate.program)throw Error(shaderPreparation.programs.find(p=>p.name==='analytic')?.error||'Earth shader link failed');
    }catch(error){
      for(const candidate of pending)if(candidate.program)gl.deleteProgram(candidate.program);
      prepared.dispose();
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      throw error;
    }finally{
      for(const shader of compiled.values())gl.deleteShader(shader);
    }
    const program=mainCandidate.program;
    gl.useProgram(program);
    const buffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
    gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);
    const position=gl.getAttribLocation(program,'position');
    gl.enableVertexAttribArray(position);gl.vertexAttribPointer(position,2,gl.FLOAT,false,0,0);
    const uniforms={};
    for(const name of ['resolution','centre','radius','cameraLat','longitude','digital','lightingWidth']) uniforms[name]=gl.getUniformLocation(program,name);
    if(dayCandidate?.program){
      const candidate=dayCandidate.program;
      try{
        dayUniforms=Object.fromEntries(['centre','radius','cameraLat','longitude','surfaceMap','cloudMap'].map(n=>[n,gl.getUniformLocation(candidate,n)]));
        gl.useProgram(candidate);gl.uniform1i(dayUniforms.surfaceMap,0);gl.uniform1i(dayUniforms.cloudMap,1);
        dayProgram=candidate;
      }catch(_){gl.deleteProgram(candidate);}
      finally{gl.useProgram(program);}
    }
    function setDayOptimization(enabled){dayEnabled=Boolean(enabled);return Boolean(dayEnabled&&dayProgram);}
    if(meshCandidate?.program){
      const p=meshCandidate.program;
      try{
        meshUniforms=Object.fromEntries(['resolution','centre','radius','cameraLat','longitude','digital','lightingWidth','grid','surfaceMap','cloudMap','lightMap','lightingMap'].map(n=>[n,gl.getUniformLocation(p,n)]));
        gl.useProgram(p);for(const [i,n] of ['surfaceMap','cloudMap','lightMap','lightingMap'].entries())gl.uniform1i(meshUniforms[n],i);gl.uniform1f(meshUniforms.lightingWidth,1);meshProgram=p;
      }catch(_){gl.deleteProgram(p);}
      finally{gl.useProgram(program);}
    }
    if(cacheCandidate?.program){
      const p=cacheCandidate.program;
      try{
        cacheUniforms=Object.fromEntries(['cachedEarth','centre','radius','digital'].map(n=>[n,gl.getUniformLocation(p,n)]));
        gl.useProgram(p);gl.uniform1i(cacheUniforms.cachedEarth,4);cacheProgram=p;
      }catch(_){gl.deleteProgram(p);}
      finally{gl.useProgram(program);}
    }
    shaderPreparation.totalMs=Math.round(clock()-shaderStarted);
    function setMeshOptimization(enabled){meshEnabled=Boolean(enabled);return Boolean(meshEnabled&&meshProgram&&meshCount);}
    function releaseMesh(){if(meshVao)gl.deleteVertexArray(meshVao);if(meshIndices)gl.deleteBuffer(meshIndices);meshVao=meshIndices=null;meshCount=0;}
    function allocateMesh(){
      releaseMesh();if(!meshProgram)return;
      meshNx=Math.ceil(canvas.width/meshStep);meshNy=Math.ceil(canvas.height/meshStep);
      const count=meshNx*meshNy*6;
      if(count*4>12*1024*1024)return;
      try{
        const indices=new Uint32Array(count),stride=meshNx+1;
        for(let y=0,k=0;y<meshNy;y++)for(let x=0;x<meshNx;x++){const a=y*stride+x,b=a+1,c=a+stride,d=c+1;indices[k++]=a;indices[k++]=b;indices[k++]=c;indices[k++]=b;indices[k++]=d;indices[k++]=c;}
        meshVao=gl.createVertexArray();meshIndices=gl.createBuffer();gl.bindVertexArray(meshVao);gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,meshIndices);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,indices,gl.STATIC_DRAW);
        if(gl.getError()===gl.NO_ERROR)meshCount=count;else releaseMesh();
      }catch(_){releaseMesh();}finally{gl.bindVertexArray(null);}
    }
    // 4096 x 1 RGBA16F = 32 KiB. Original globe textures remain unchanged.
    // RGBA16F is filterable in WebGL2; an incomplete texture or driver error
    // falls back to the exact analytic formula with a complete dummy sampler.
    const lightingTexture=gl.createTexture();
    let tableWidth=Math.min(4096,maximum),lightingMode='analytic';
    gl.activeTexture(gl.TEXTURE0+3);gl.bindTexture(gl.TEXTURE_2D,lightingTexture);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA16F,tableWidth,1,0,gl.RGBA,gl.FLOAT,makeLightingTable(tableWidth));
    if(gl.getError()!==gl.NO_ERROR){
      tableWidth=1;
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array(4));
    }
    gl.uniform1i(gl.getUniformLocation(program,'lightingMap'),3);
    function setLightingMode(mode){
      const next=mode==='analytic'||tableWidth<=1?'analytic':'lut';
      if(next!==lightingMode)cacheKey='';lightingMode=next;
      gl.uniform1f(uniforms.lightingWidth,lightingMode==='lut'?tableWidth:1);
      return lightingMode;
    }
    // Same-GPU A/B did not establish a LUT speedup. Keep analytic as default.
    setLightingMode(options.lut?'lut':'analytic');
    const aniso=gl.getExtension('EXT_texture_filter_anisotropic');
    const maxAniso=aniso?Math.min(16,gl.getParameter(aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT)):1;
    let textureAniso=maxAniso;
    function setTextureAnisotropy(value){
      const next=Math.max(1,Math.min(maxAniso,Number(value)||maxAniso));
      if(next===textureAniso)return next;
      textureAniso=next;cacheKey='';
      if(aniso)textures.forEach((tex,i)=>{gl.activeTexture(gl.TEXTURE0+i);gl.bindTexture(gl.TEXTURE_2D,tex);gl.texParameterf(gl.TEXTURE_2D,aniso.TEXTURE_MAX_ANISOTROPY_EXT,next);});
      return next;
    }
    function releaseCache(){
      cacheKey='';cacheBytes=0;
      if(cacheFbo)gl.deleteFramebuffer(cacheFbo);
      if(cacheTexture)gl.deleteTexture(cacheTexture);
      cacheFbo=cacheTexture=null;
    }
    function allocateCache(){
      releaseCache();
      // Native half-float backing; hard 64 MiB ceiling and feature fallback.
      const cw=canvas.width,ch=canvas.height;
      if(!cacheEnabled||!cacheProgram||cw*ch*8>64*1024*1024||!cacheSupported)return;
      try{
        cacheTexture=gl.createTexture();gl.activeTexture(gl.TEXTURE0+4);gl.bindTexture(gl.TEXTURE_2D,cacheTexture);
        gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA16F,cw,ch,0,gl.RGBA,gl.HALF_FLOAT,null);
        gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);
        gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST);
        gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
        cacheFbo=gl.createFramebuffer();gl.bindFramebuffer(gl.FRAMEBUFFER,cacheFbo);
        gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,cacheTexture,0);
        if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE||gl.getError()!==gl.NO_ERROR)throw Error('static Earth cache allocation');
        cacheBytes=cw*ch*8;
      }catch(_){releaseCache();}
      finally{gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.useProgram(program);}
    }
    function releaseTextures(){const stale=textures.splice(0);stale.forEach(texture=>gl.deleteTexture(texture));}
    canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();lost=true;ready=false;prepared.dispose();releaseTextures();if(alive)onReady?.();});
    function upload(image,unit) {
      if(!alive || lost || sealed || image.naturalWidth>maximum || image.naturalHeight>maximum) return false;
      const uploadStarted=clock(),startedMs=prepared.elapsed();
      const tex=gl.createTexture();textures[unit]=tex;
      gl.activeTexture(gl.TEXTURE0+unit);gl.bindTexture(gl.TEXTURE_2D,tex);
      gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL,gl.NONE);
      // Cloud coverage and city lights are scalar fields: the shader reads .r only.
      // R8 saves GPU memory without reducing spatial resolution. Some drivers
      // reject DOM-source channel conversion; retry RGB on those devices.
      if(unit!==0) {
        gl.texImage2D(gl.TEXTURE_2D,0,gl.R8,gl.RED,gl.UNSIGNED_BYTE,image);
        if(gl.getError()!==gl.NO_ERROR)gl.texImage2D(gl.TEXTURE_2D,0,gl.RGB8,gl.RGB,gl.UNSIGNED_BYTE,image);
      } else gl.texImage2D(gl.TEXTURE_2D,0,gl.RGB8,gl.RGB,gl.UNSIGNED_BYTE,image);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.REPEAT);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
      gl.generateMipmap(gl.TEXTURE_2D);
      if(aniso) gl.texParameterf(gl.TEXTURE_2D,aniso.TEXTURE_MAX_ANISOTROPY_EXT,textureAniso);
      gl.uniform1i(gl.getUniformLocation(program,['surfaceMap','cloudMap','lightMap'][unit]),unit);
      const ok=gl.getError()===gl.NO_ERROR;
      if(ok)uploadedSources[unit]={file:selectedSources[unit],width:image.naturalWidth,height:image.naturalHeight,startedMs,completedMs:prepared.elapsed(),cpuMs:Math.round(clock()-uploadStarted)};
      return ok;
    }
    function load() {
      if(!alive||lost||sealed)return Promise.resolve(false);
      if(loadPromise)return loadPromise;
      // Choose the final surface BEFORE playback. Never replace a live 8K texture
      // with a 16K upload mid-shot: decoding, allocation and mipmaps can all stall.
      const plan=textureSources(surfaceLimit,{width:logicalWidth,pixelWidth:canvas.width,pixelHeight:canvas.height,deviceMemory:navigator.deviceMemory||8,saveData:Boolean(navigator.connection?.saveData)});
      selectedSources=[plan.surface,plan.cloud,plan.night];
      prepared.retain(selectedSources);
      loadPromise=(async()=>{
        let failed=false;
        const cancel=()=>{failed=true;prepared.dispose();};
        try {
          const surface=prepared.request(plan.surface).then(image=>{
            if(image||plan.surface===plan.fallback||failed||!alive||lost||sealed)return image;
            selectedSources[0]=plan.fallback;
            prepared.retain(selectedSources);
            return prepared.request(plan.fallback);
          });
          // Each native source uploads as soon as its own decode completes.
          // The other decodes can continue during that work; all three units
          // still have to succeed before any Earth frame is drawable.
          const uploaded=await Promise.all([surface,prepared.request(plan.cloud),prepared.request(plan.night)].map((pending,unit)=>pending.then(image=>{
            if(failed||!image||!alive||lost||sealed){cancel();return false;}
            try{if(upload(image,unit))return true;}catch(_){ /* Release all partial textures below. */ }
            cancel();return false;
          },()=>{cancel();return false;})));
          ready=!failed&&alive&&!lost&&!sealed&&uploaded.every(Boolean);
          if(!ready)releaseTextures();
          if(ready)onReady?.();
          return ready;
        }catch(_){ready=false;releaseTextures();return false;}
        finally{prepared.dispose();}
      })();
      return loadPromise;
    }
    function seal() {sealed=true;prepared.dispose();if(!ready)releaseTextures();}
    function resize(width,height,ratio) {
      logicalWidth=width;
      pixelRatio=ratio;
      canvas.width=Math.max(1,Math.round(width*ratio));canvas.height=Math.max(1,Math.round(height*ratio));
      gl.viewport(0,0,canvas.width,canvas.height);
      gl.uniform2f(uniforms.resolution,canvas.width,canvas.height);
      allocateCache();allocateMesh();
    }
    let mounted=false,directFrame=false,shown=false,directFrames=0,copyFrames=0,cacheWarmups=0,preflightGpu={status:'not-run',ms:0};
    const timer=global.ZTFlightGpuTimer?.create(gl,'orbit');
    function mount(before){
      if(!before?.parentNode||!canvas.style)return false;
      canvas.className='flight-gpu-layer';canvas.hidden=true;canvas.setAttribute('aria-hidden','true');canvas.setAttribute('data-flight-layer','earth');
      before.parentNode.insertBefore(canvas,before);mounted=true;return true;
    }
    let plates=null;
    if(plateCandidate?.program){
      try{plates=global.ZTZoom.create(gl,program,plateCandidate.program,valleyCandidate?.program,maximum);}
      catch(_){gl.useProgram(program);}
    }
    // The star field and Earth share a context with the full-bleed views.
    // A covered 4x4 patch keeps the surface active across both long cutaways.
    // Always draw *before* the opaque photo and never over a transparent mask.
    let lastSurface=-Infinity,touches=0,approachingValley=false;
    function keepSurface(){
      const now=clock();
      if(now-lastSurface<480)return;
      const x=canvas.width>>1,y=canvas.height>>1;
      gl.uniform2f(uniforms.centre,x,y);
      gl.uniform1f(uniforms.radius,Math.max(1,canvas.width));
      gl.uniform2f(uniforms.cameraLat,.64,.768375);
      gl.uniform1f(uniforms.longitude,2.0314);gl.uniform1f(uniforms.digital,0);
      gl.enable(gl.SCISSOR_TEST);gl.scissor(x,y,4,4);
      gl.drawArrays(gl.TRIANGLES,0,3);gl.disable(gl.SCISSOR_TEST);
      lastSurface=now;touches++;
    }
    const projection=plates?{
      upload:(...args)=>{if(alive&&!lost)plates.upload(...args);},
      seal:()=>{if(alive&&!lost)plates.seal();},
      stageValley:(...args)=>{
        if(!alive||lost)return;
        // The WebGL surface is still hidden behind the loading preview.
        plates.stageValley(...args);plates.touchValley();
        if(!ready)plates.touchAtlas();
      },
      supports:(...args)=>Boolean(mounted&&alive&&!lost&&plates.supports(...args)),
      draw(planes,w,h,opts={}){
        if(!mounted||!alive||lost)return false;
        if(opts.vapor&&!directFrame)return false;
        if(!directFrame&&!opts.radial&&!opts.mask&&opts.horizon==null&&(planes[0]?.alpha??1)===1&&plates.supports(planes,w,h,opts.terrain)){
          if(!opts.baked){if(ready)keepSurface();else plates.touchAtlas();}
          if(approachingValley&&!opts.terrain)plates.touchValley();
        }
        if(!plates.draw(planes,w,h,opts))return false;
        directFrame=true;return true;
      },
      stats:()=>({...plates.stats(),touches,earth:uploadedSources[0]?.width||0})
    }:null;
    function beginFrame(time){directFrame=false;approachingValley=time<7.55;}
    function endFrame(){if(mounted&&shown!==directFrame){shown=directFrame;canvas.hidden=!shown;}}
    function draw(context,width,height,cx,cy,radius,lat,lon,digital=0,direct=false,stationary=false,preflight=false,visibleHeight=height) {
      if(!ready || lost || !alive) return false;
      if(plates)lastSurface=clock();
      gl.uniform2f(uniforms.centre,cx*pixelRatio,canvas.height-cy*pixelRatio);
      gl.uniform1f(uniforms.radius,radius*pixelRatio);
      const phi=lat*Math.PI/180;gl.uniform2f(uniforms.cameraLat,Math.sin(phi),Math.cos(phi));gl.uniform1f(uniforms.longitude,lon*Math.PI/180);
      gl.uniform1f(uniforms.digital,digital);
      // Clear outside the visible atmospheric limb and shade only its bounding box.
      // At deep zoom the scissor naturally expands to the full drawing buffer.
      const margin=radius*1.10+3/pixelRatio;
      const left=Math.max(0,Math.floor((cx-margin)*pixelRatio));
      const right=Math.min(canvas.width,Math.ceil((cx+margin)*pixelRatio));
      const bottom=Math.max(0,Math.floor(canvas.height-Math.min(cy+margin,visibleHeight)*pixelRatio));
      const top=Math.min(canvas.height,Math.ceil(canvas.height-(cy-margin)*pixelRatio));
      if(!preflight)timer?.begin();
      const visible=right>left&&top>bottom;
      function clear(){gl.disable(gl.SCISSOR_TEST);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);}
      function shade(){if(visible){gl.enable(gl.SCISSOR_TEST);gl.scissor(left,bottom,right-left,top-bottom);gl.drawArrays(gl.TRIANGLES,0,3);gl.disable(gl.SCISSOR_TEST);}}
      const useCache=stationary&&direct&&cacheEnabled&&Boolean(cacheFbo)&&visible;
      if(preflight&&!useCache)return false;
      // Use the Earth pass's existing clear. This avoids the first valley
      // bind landing on the frame where the regional map becomes opaque.
      if(plates&&approachingValley&&direct&&!stationary)plates.touchValley();
      const eligibleDay=!useCache&&digital===0&&lightingMode==='analytic'&&fullyLitViewport(canvas.width,canvas.height,cx*pixelRatio,canvas.height-cy*pixelRatio,radius*pixelRatio);
      if(eligibleDay)dayEligibleFrames++;
      const useDay=eligibleDay&&dayEnabled&&Boolean(dayProgram);
      const error=meshProgram&&!useCache&&digital===0&&lightingMode==='analytic'?meshErrorBound(canvas.width,canvas.height,cx*pixelRatio,canvas.height-cy*pixelRatio,radius*pixelRatio,lat):Infinity;
      const eligibleMesh=error<=meshMaxError;
      if(eligibleMesh)meshEligible++;
      const useMesh=eligibleMesh&&meshEnabled&&meshCount>0;
      if(useCache){
        const key=[cx,cy,radius,lat,lon,lightingMode,textureAniso].join('|');
        if(cacheKey!==key){
          gl.bindFramebuffer(gl.FRAMEBUFFER,cacheFbo);gl.uniform1f(uniforms.digital,0);
          clear();shade();gl.bindFramebuffer(gl.FRAMEBUFFER,null);
          cacheKey=key;if(preflight)cacheWarmups++;else cacheMisses++;
        }else if(!preflight)cacheHits++;
        // Preflight only fills the persistent FBO. Never overwrite an Earth
        // preview already presented on the default framebuffer.
        if(preflight)return true;
        clear();gl.useProgram(cacheProgram);
        gl.uniform2f(cacheUniforms.centre,cx*pixelRatio,canvas.height-cy*pixelRatio);
        gl.uniform1f(cacheUniforms.radius,radius*pixelRatio);gl.uniform1f(cacheUniforms.digital,digital);
        shade();gl.useProgram(program);
      }else if(useMesh){
        // Eligibility guarantees the view is fully opaque; no clear needed.
        gl.disable(gl.SCISSOR_TEST);gl.useProgram(meshProgram);gl.bindVertexArray(meshVao);
        gl.uniform2f(meshUniforms.resolution,canvas.width,canvas.height);gl.uniform2i(meshUniforms.grid,meshNx,meshNy);
        gl.uniform2f(meshUniforms.centre,cx*pixelRatio,canvas.height-cy*pixelRatio);gl.uniform1f(meshUniforms.radius,radius*pixelRatio);
        gl.uniform2f(meshUniforms.cameraLat,Math.sin(phi),Math.cos(phi));gl.uniform1f(meshUniforms.longitude,lon*Math.PI/180);gl.uniform1f(meshUniforms.digital,0);
        gl.drawElements(gl.TRIANGLES,meshCount,gl.UNSIGNED_INT,0);gl.bindVertexArray(null);gl.useProgram(program);meshFrames++;meshWorstBound=Math.max(meshWorstBound,error);
      }else if(useDay){
        // Every pixel will be overwritten with alpha=1, so a clear is redundant.
        gl.disable(gl.SCISSOR_TEST);gl.useProgram(dayProgram);
        gl.uniform2f(dayUniforms.centre,cx*pixelRatio,canvas.height-cy*pixelRatio);
        gl.uniform1f(dayUniforms.radius,radius*pixelRatio);
        gl.uniform2f(dayUniforms.cameraLat,Math.sin(phi),Math.cos(phi));gl.uniform1f(dayUniforms.longitude,lon*Math.PI/180);
        gl.drawArrays(gl.TRIANGLES,0,3);gl.useProgram(program);dayFrames++;
      }else{clear();shade();}
      timer?.end();
      if(direct&&mounted){directFrame=true;directFrames++;return true;}
      copyFrames++;
      if(right>left && top>bottom) {
        const sy=canvas.height-top,sw=right-left,sh=top-bottom;
        const sxScale=width/canvas.width,syScale=height/canvas.height;
        context.drawImage(canvas,left,sy,sw,sh,left*sxScale,sy*syScale,sw*sxScale,sh*syScale);
      }
      return true;
    }
    async function prewarmStationary(width,height,origin={lat:39.8837,lon:116.4066}){
      if(!ready||lost||!alive||!cacheFbo){preflightGpu={status:'unavailable',ms:0};return preflightGpu;}
      try{
        const radius=Math.min(width,height)*.432;
        const ok=draw(null,width,height,width*.5,height*.49,radius,origin.lat,origin.lon,0,true,true,true);
        preflightGpu=ok?(await global.ZTFlightGpuReady?.wait(gl,450,()=>alive&&!lost))||{status:'submitted',ms:0}:{status:'unavailable',ms:0};
      }catch(_){preflightGpu={status:'failed',ms:0};cacheKey='';}
      return preflightGpu;
    }
    function rendererInfo(){
      try{const ext=gl.getExtension('WEBGL_debug_renderer_info'),value=ext?gl.getParameter(ext.UNMASKED_RENDERER_WEBGL):gl.getParameter(gl.RENDERER);return typeof value==='string'?value:'';}catch(_){return '';}
    }
    function dispose() {
      alive=false;sealed=true;ready=false;prepared.dispose();if(mounted)canvas.remove();
      timer?.dispose();plates?.dispose();releaseCache();releaseMesh();if(meshProgram)gl.deleteProgram(meshProgram);if(cacheProgram)gl.deleteProgram(cacheProgram);if(dayProgram)gl.deleteProgram(dayProgram);gl.deleteTexture(lightingTexture);releaseTextures();gl.deleteBuffer(buffer);gl.deleteProgram(program);
      gl.getExtension('WEBGL_lose_context')?.loseContext();canvas.width=canvas.height=1;
    }
    return {load,seal,resize,draw,dispose,projection,mount,beginFrame,endFrame,setLightingMode,setTextureAnisotropy,setDayOptimization,setMeshOptimization,prewarmStationary,canPresent:()=>mounted&&ready&&!lost,diagnostics:()=>({surface:{alive,lost,mounted,connected:canvas.isConnected,hidden:canvas.hidden,width:canvas.width,height:canvas.height,drawingBufferWidth:gl.drawingBufferWidth,drawingBufferHeight:gl.drawingBufferHeight,pixelRatio},contextMs,shaderPreparation:{...shaderPreparation,programs:shaderPreparation.programs.map(p=>({...p}))},texturePreparation:{maximum,selectedSources:selectedSources.slice(),uploads:uploadedSources.map(source=>({...source})),prefetch:prepared.diagnostics()},directOrbitFrames:directFrames,orbitCopyFrames:copyFrames,gpuRenderer:rendererInfo(),gpuTiming:timer?.report()||null,lightingMode,lightingTableWidth:tableWidth,textureAniso,maxAniso,meshOptimization:{supported:Boolean(meshProgram&&meshCount),enabled:meshEnabled,frames:meshFrames,eligibleFrames:meshEligible,worstBoundTexels:meshWorstBound,indices:meshCount},dayOptimization:{supported:Boolean(dayProgram),enabled:dayEnabled,frames:dayFrames,eligibleFrames:dayEligibleFrames},staticCache:{supported:Boolean(cacheFbo),bytes:cacheBytes,hits:cacheHits,misses:cacheMisses,warmups:cacheWarmups,preflightGpu}}),isReady:()=>ready&&!lost};
  }
  global.ZTOrbitHD={create,prefetch,textureSources,lightingFactors,makeLightingTable,fullyLitViewport,meshErrorBound};
})(window);
