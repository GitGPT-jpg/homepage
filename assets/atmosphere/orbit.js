// Orthographic Earth. The surface is sampled at the drawing buffer's resolution.
(function (global) {
  'use strict';
  const vertex = `#version 300 es
in vec2 position;
void main() { gl_Position=vec4(position,0.,1.); }`;
  const fragment = `#version 300 es
precision highp float;
uniform vec2 resolution, centre;
uniform float radius, longitude, digital;
uniform vec2 cameraLat;
uniform sampler2D surfaceMap, cloudMap, lightMap;
out vec4 color;
const float PI=3.14159265359;
void main() {
  vec2 p=(gl_FragCoord.xy-centre)/radius;
  float distance=length(p);
  float aa=1.2/radius;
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
  float z=sqrt(max(0.,1.-dot(p,p)));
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
  // Daylight extinguishes the night texture completely; avoid fetching it.
  float lights=day<.9999?textureGrad(lightMap,wrapped,dx,dy).r:0.;
  float water=smoothstep(.015,.105,ground.b-max(ground.r,ground.g));
  vec3 land=ground*vec3(.89,.92,.85)+vec3(.029,.020,.021);
  vec3 ocean=ground*vec3(.59,.69,.73)+vec3(.027,.084,.136);
  vec3 surface=mix(land,ocean,water);
  float lit=(.12+1.16*pow(max(facing,0.),.45))*day;
  float specular=pow(max(dot(normal,normalize(sun+vec3(0.,0.,1.))),0.),43.);
  vec3 daytime=surface*lit+specular*water*day*vec3(.27,.34,.39);
  float cloudLight=(.106+1.01*pow(max(facing,0.),.42))*day;
  vec3 cloudy=cloudLight*vec3(.91,.96,1.)+vec3(.023,.038,.060)*(1.-day);
  vec3 earth=mix(daytime,cloudy,clamp(clouds,0.,.94));
  earth+=(1.-day)*(surface*.07+vec3(.009,.016,.029));
  earth+=(1.-day)*(1.-.8*clouds)*pow(clamp((lights-.03)/.97,0.,1.),.76)*vec3(1.14,.77,.41);
  float twilightAngle=(facing-.025)/.15;
  float twilight=exp(-twilightAngle*twilightAngle);
  earth+=twilight*(.4+.6*clouds)*vec3(.051,.024,.015);
  earth+=pow(1.-z,4.6)*(.035+.35*smoothstep(.01,.75,facing))*vec3(.33,.65,.96);
  float rim=(1.-distance)/.006;
  earth+=exp(-rim*rim)*twilight*smoothstep(-.6,.25,p.y)*vec3(.58,.26,.055);
  float luminance=dot(earth,vec3(.2126,.7152,.0722));
  earth=mix(earth,luminance*vec3(.50,.78,1.1),digital*.85);
  float alpha=(1.-smoothstep(1.-aa,1.+aa,distance))*(1.-digital);
  color=vec4(earth*alpha,alpha);
}`;

  function create(onReady) {
    const canvas=document.createElement('canvas');
    const gl=canvas.getContext('webgl2',{alpha:true,premultipliedAlpha:true,antialias:false,powerPreference:'high-performance'});
    if (!gl) return null;
    let alive=true, ready=false, lost=false, sealed=false, pixelRatio=1, logicalWidth=1;
    const textures=[],maximum=gl.getParameter(gl.MAX_TEXTURE_SIZE);
    function shader(type,source) {
      const s=gl.createShader(type);
      gl.shaderSource(s,source);gl.compileShader(s);
      if(!gl.getShaderParameter(s,gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
      return s;
    }
    const program=gl.createProgram();
    for(const [type,source] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]) {
      const s=shader(type,source);gl.attachShader(program,s);gl.deleteShader(s);
    }
    gl.linkProgram(program);
    if(!gl.getProgramParameter(program,gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
    gl.useProgram(program);
    const buffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
    gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);
    const position=gl.getAttribLocation(program,'position');
    gl.enableVertexAttribArray(position);gl.vertexAttribPointer(position,2,gl.FLOAT,false,0,0);
    const uniforms={};
    for(const name of ['resolution','centre','radius','cameraLat','longitude','digital']) uniforms[name]=gl.getUniformLocation(program,name);
    const aniso=gl.getExtension('EXT_texture_filter_anisotropic');
    canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();lost=true;ready=false;onReady?.();});

    async function decode(file) {
      const image=new Image();image.decoding='async';
      await new Promise((resolve,reject)=>{image.onload=resolve;image.onerror=reject;image.src=file;});
      try {await image.decode();} catch (_) { /* The completed load can still be uploaded. */ }
      return image;
    }
    function upload(image,unit) {
      if(!alive || lost || sealed || image.naturalWidth>maximum || image.naturalHeight>maximum) return false;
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
      if(aniso) gl.texParameterf(gl.TEXTURE_2D,aniso.TEXTURE_MAX_ANISOTROPY_EXT,Math.min(16,gl.getParameter(aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
      gl.uniform1i(gl.getUniformLocation(program,['surfaceMap','cloudMap','lightMap'][unit]),unit);
      return gl.getError()===gl.NO_ERROR;
    }
    async function load() {
      const big=maximum>=8192;
      // Choose the final surface BEFORE playback. Never replace a live 8K texture
      // with a 16K upload mid-shot: decoding, allocation and mipmaps can all stall.
      const ultra=big && logicalWidth>=1000 && Math.max(canvas.width,canvas.height)>=2048 && maximum>=16384 &&
        (navigator.deviceMemory||8)>=8 && !navigator.connection?.saveData;
      const day=big?'assets/atmosphere/hd/earth-day-8192.webp':'assets/earth-day-4096.webp';
      const cloud=big?'assets/atmosphere/hd/earth-clouds-8192.webp':'assets/earth-clouds-4096.webp';
      const night=big?'assets/atmosphere/hd/earth-lights-8192.webp':'assets/earth-night-4096.webp';
      try {
        const surface=ultra?decode('assets/atmosphere/hd/earth-day-16384.jpg').catch(()=>decode(day)):decode(day);
        const decoded=await Promise.all([surface,decode(cloud),decode(night)]);
        // The preflight deadline can expire while decoding. In that case keep
        // the 4K plates for this playback instead of uploading during a scene.
        if(!alive || lost || sealed) return false;
        ready=decoded.every((image,unit)=>upload(image,unit));
        if(!ready) {textures.forEach(t=>gl.deleteTexture(t));textures.length=0;}
        if(ready) onReady?.();
        return ready;
      } catch (_) {return false;}
    }
    function seal() {sealed=true;}
    function resize(width,height,ratio) {
      logicalWidth=width;
      pixelRatio=ratio;
      canvas.width=Math.max(1,Math.round(width*ratio));canvas.height=Math.max(1,Math.round(height*ratio));
      gl.viewport(0,0,canvas.width,canvas.height);
      gl.uniform2f(uniforms.resolution,canvas.width,canvas.height);
    }
    let mounted=false,directFrame=false,shown=false,directFrames=0,copyFrames=0;
    const timer=global.ZTFlightGpuTimer?.create(gl,'orbit');
    function mount(before){
      if(!before?.parentNode||!canvas.style)return false;
      canvas.className='flight-gpu-layer';canvas.hidden=true;canvas.setAttribute('aria-hidden','true');
      before.parentNode.insertBefore(canvas,before);mounted=true;return true;
    }
    function beginFrame(){directFrame=false;}
    function endFrame(){if(mounted&&shown!==directFrame){shown=directFrame;canvas.hidden=!shown;}}
    function draw(context,width,height,cx,cy,radius,lat,lon,digital=0,direct=false) {
      if(!ready || lost || !alive) return false;
      gl.uniform2f(uniforms.centre,cx*pixelRatio,canvas.height-cy*pixelRatio);
      gl.uniform1f(uniforms.radius,radius*pixelRatio);
      const phi=lat*Math.PI/180;gl.uniform2f(uniforms.cameraLat,Math.sin(phi),Math.cos(phi));gl.uniform1f(uniforms.longitude,lon*Math.PI/180);
      gl.uniform1f(uniforms.digital,digital);
      // Clear outside the visible atmospheric limb and shade only its bounding box.
      // At deep zoom the scissor naturally expands to the full drawing buffer.
      const margin=radius*1.16+3/pixelRatio;
      const left=Math.max(0,Math.floor((cx-margin)*pixelRatio));
      const right=Math.min(canvas.width,Math.ceil((cx+margin)*pixelRatio));
      const bottom=Math.max(0,Math.floor(canvas.height-(cy+margin)*pixelRatio));
      const top=Math.min(canvas.height,Math.ceil(canvas.height-(cy-margin)*pixelRatio));
      timer?.begin();
      gl.disable(gl.SCISSOR_TEST);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);
      if(right>left && top>bottom) {
        gl.enable(gl.SCISSOR_TEST);gl.scissor(left,bottom,right-left,top-bottom);
        gl.drawArrays(gl.TRIANGLES,0,3);gl.disable(gl.SCISSOR_TEST);
      }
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
    function rendererInfo(){
      try{const ext=gl.getExtension('WEBGL_debug_renderer_info'),value=ext?gl.getParameter(ext.UNMASKED_RENDERER_WEBGL):gl.getParameter(gl.RENDERER);return typeof value==='string'?value:'';}catch(_){return '';}
    }
    function dispose() {
      alive=false;sealed=true;ready=false;if(mounted)canvas.remove();
      timer?.dispose();textures.forEach(t=>gl.deleteTexture(t));gl.deleteBuffer(buffer);gl.deleteProgram(program);
      gl.getExtension('WEBGL_lose_context')?.loseContext();canvas.width=canvas.height=1;
    }
    return {load,seal,resize,draw,dispose,mount,beginFrame,endFrame,canPresent:()=>mounted&&ready&&!lost,diagnostics:()=>({directOrbitFrames:directFrames,orbitCopyFrames:copyFrames,gpuRenderer:rendererInfo(),gpuTiming:timer?.report()||null}),isReady:()=>ready&&!lost};
  }
  global.ZTOrbitHD={create};
})(window);
