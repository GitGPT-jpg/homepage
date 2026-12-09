// Geographic point cloud: immutable geographic attributes, one GPU draw per frame.
(function(global){
  'use strict';
  const vertex=`#version 300 es
precision highp float;
in vec4 geo;
in vec2 style;
uniform vec2 view, density, centre;
uniform vec4 camera, phase;
uniform vec4 mapping;
uniform vec2 flatten;
out vec4 ink;
out float core;
void main(){
  float theta=geo.x-camera.x;
  float co=cos(theta);
  float z=geo.y*camera.y+geo.z*camera.z*co;
  float u=phase.x, bend=1.-u, radius=camera.w;
  float globeY=centre.y-radius*(geo.y*camera.z-geo.z*co*camera.y);
  float x=u==0.?centre.x+radius*geo.z*sin(theta):
    mapping.x+mapping.y*mix(geo.z,1.,u)*(bend<.0001?theta:sin(theta*bend)/bend);
  float y=mix(globeY,mapping.z-geo.w*mapping.w,u);
  float visible=mix(smoothstep(-.015,.11,z),1.,flatten.x);
  float light=mix(.48+.52*max(0.,z),style.y*.82,u);
  float alpha=floor(clamp(visible*light,0.,1.)*15.+.5)/15.;
  float r=mix(flatten.y,style.x,u);
  float radiusPx=r*min(density.x,density.y);
  float size=max(1.,2.*radiusPx+1.6);
  gl_Position=vec4(2.*x/view.x-1.,1.-2.*y/view.y,0.,1.);
  if(alpha<=0.)gl_Position=vec4(3.,3.,0.,1.);
  gl_PointSize=size;
  core=radiusPx/size;
  ink=vec4(mix(vec3(116.,208.,238.),vec3(160.,186.,226.),u)/255.,alpha);
}`;
  const fragment=`#version 300 es
precision mediump float;
in vec4 ink;
in float core;
out vec4 color;
void main(){
  float d=length(gl_PointCoord-vec2(.5));
  float aa=max(fwidth(d)*.65,.0001);
  float a=ink.a*(1.-smoothstep(max(0.,core-aa),core+aa,d));
  color=vec4(ink.rgb*a,a);
}`;
  // The shared geographic base uses the recorded canonical39 program. Preserve
  // the original program for explicit legacy diagnostics and legacy callers.
  // The final target alpha is the actual map's quantized style, not a second
  // independent 16-level approximation. The last part of flattening resolves
  // to it continuously while the existing hemisphere reveal remains unchanged.
  const canonicalVertex=vertex.replace('in vec2 style;','in vec3 style;')
    .replace('style.y*.82','style.y')
    .replace('float alpha=floor(clamp(visible*light,0.,1.)*15.+.5)/15.;',
      'float alpha=floor(clamp(visible*light,0.,1.)*15.+.5)/15.;\n  alpha=mix(alpha,visible*style.y,smoothstep(.9,1.,u));')
    .replace('mix(vec3(116.,208.,238.),vec3(160.,186.,226.),u)',
      'mix(vec3(116.,208.,238.),mix(vec3(160.,186.,226.),vec3(255.,188.,92.),style.z),u)');
  const canonicalFragment=fragment.replace('out vec4 color;',
      'uniform highp vec4 mapClipRect;\nuniform highp float mapClipStrength;\nout vec4 color;')
    .replace('color=vec4(ink.rgb*a,a);',
      'highp float inside=step(mapClipRect.x,gl_FragCoord.x)*step(mapClipRect.y,gl_FragCoord.y)*(1.-step(mapClipRect.z,gl_FragCoord.x))*(1.-step(mapClipRect.w,gl_FragCoord.y));\n  a*=mix(1.,inside,mapClipStrength);\n  color=vec4(ink.rgb*a,a);');
  function create(options={}){
    const canonical=options.canonical===true,stride=canonical?7:6;
    const canvas=document.createElement('canvas');
    const gl=canvas.getContext('webgl2',{alpha:true,premultipliedAlpha:true,depth:false,stencil:false,antialias:false,powerPreference:'high-performance'});
    if(!gl)return null;
    let alive=true,lost=false,count=0,mounted=false,directFrame=false,shown=false,directFrames=0,copyFrames=0,heldFrames=0,lastGeometry='',warmups=0,preflightGpu={status:'not-run',ms:0};
    const timer=global.ZTFlightGpuTimer?.create(gl,'points');
    function mount(before){if(!before?.parentNode||!canvas.style)return false;canvas.className='flight-gpu-layer';canvas.setAttribute('data-flight-layer','points');canvas.hidden=true;canvas.setAttribute('aria-hidden','true');before.parentNode.insertBefore(canvas,before);mounted=true;return true;}
    function beginFrame(){directFrame=false;}
    function endFrame(){if(mounted&&shown!==directFrame){shown=directFrame;canvas.hidden=!shown;}}
    function compile(type,source){
      const s=gl.createShader(type);gl.shaderSource(s,source);gl.compileShader(s);
      if(!gl.getShaderParameter(s,gl.COMPILE_STATUS)){const error=gl.getShaderInfoLog(s);gl.deleteShader(s);throw new Error(error);}
      return s;
    }
    const program=gl.createProgram();
    try{
      for(const [type,source] of [[gl.VERTEX_SHADER,canonical?canonicalVertex:vertex],[gl.FRAGMENT_SHADER,canonical?canonicalFragment:fragment]]){
        const shader=compile(type,source);gl.attachShader(program,shader);gl.deleteShader(shader);
      }
      gl.linkProgram(program);
      if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw new Error(gl.getProgramInfoLog(program));
    }catch(e){gl.deleteProgram(program);gl.getExtension('WEBGL_lose_context')?.loseContext();throw e;}
    const buffer=gl.createBuffer(),vao=gl.createVertexArray();
    gl.useProgram(program);gl.bindVertexArray(vao);gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
    for(const [name,size,offset] of [['geo',4,0],['style',canonical?3:2,16]]){
      const i=gl.getAttribLocation(program,name);
      gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,size,gl.FLOAT,false,stride*4,offset);
    }
    const u={};
    for(const name of ['view','density','centre','camera','phase','mapping','flatten'])u[name]=gl.getUniformLocation(program,name);
    if(canonical)for(const name of ['mapClipRect','mapClipStrength'])u[name]=gl.getUniformLocation(program,name);
    gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);gl.clearColor(0,0,0,0);
    canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();lost=true;});
    function prepare(points){
      if(!alive||lost)return false;
      if(canonical&&points.some(p=>!Number.isFinite(p.mapAlpha)||!(p.mapWarm===0||p.mapWarm===1)))return false;
      const attributes=new Float32Array(points.length*stride);
      points.forEach((p,i)=>{const j=i*stride;attributes[j]=p.lonRad;attributes[j+1]=p.sinLat;attributes[j+2]=p.cosLat;attributes[j+3]=p.y;attributes[j+4]=p.r;attributes[j+5]=canonical?p.mapAlpha:p.a;if(canonical)attributes[j+6]=p.mapWarm;});
      gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.bufferData(gl.ARRAY_BUFFER,attributes,gl.STATIC_DRAW);
      count=points.length;lastGeometry='';
      return gl.getError()===gl.NO_ERROR;
    }
    function draw(c,s,preflight=false){
      if(!alive||lost||!count)return false;
      if(canonical&&!s.mapRect)return false;
      const width=Math.max(1,Math.round(s.pixelWidth)),height=Math.max(1,Math.round(s.pixelHeight));
      if(canvas.width!==width||canvas.height!==height){canvas.width=width;canvas.height=height;lastGeometry='';}
      // The stationary digital globe changes only compositor opacity.
      let key=[width,height,s.w,s.h,s.cx,s.cy,s.radius,s.lonRad,s.sinLatitude,s.cosLatitude,s.unfold,s.centreX,s.R,s.mapY,s.mapK,s.flattenVisibility,s.sphereDot].join('|');
      if(canonical)key+='|'+[s.mapRect.left,s.mapRect.top,s.mapRect.width,s.mapRect.height].join('|');
      if(!preflight&&s.direct&&mounted&&shown&&key===lastGeometry){directFrame=true;directFrames++;heldFrames++;const opacity=String(s.alpha??1);if(canvas.style.opacity!==opacity)canvas.style.opacity=opacity;return true;}
      gl.viewport(0,0,width,height);gl.useProgram(program);gl.bindVertexArray(vao);
      gl.uniform2f(u.view,s.w,s.h);gl.uniform2f(u.density,width/s.w,height/s.h);
      gl.uniform2f(u.centre,s.cx,s.cy);
      gl.uniform4f(u.camera,s.lonRad,s.sinLatitude,s.cosLatitude,s.radius);
      gl.uniform4f(u.phase,s.unfold,0,0,0);
      gl.uniform4f(u.mapping,s.centreX,s.R,s.mapY,s.mapK);
      gl.uniform2f(u.flatten,s.flattenVisibility,s.sphereDot);
      if(canonical){
        const r=s.mapRect,dx=width/s.w,dy=height/s.h,t=Math.max(0,Math.min(1,(s.unfold-.9)/.1));
        gl.uniform4f(u.mapClipRect,r.left*dx,height-(r.top+r.height)*dy,(r.left+r.width)*dx,height-r.top*dy);
        gl.uniform1f(u.mapClipStrength,t*t*(3-2*t));
      }
      if(!preflight)timer?.begin();gl.clear(gl.COLOR_BUFFER_BIT);gl.drawArrays(gl.POINTS,0,count);if(!preflight)timer?.end();
      if(gl.isContextLost())return false;
      // A hidden preflight draw is never reused as visible content and never
      // counted as a playback frame. The actual reveal still renders normally.
      if(preflight){lastGeometry='';warmups++;return true;}
      if(s.direct&&mounted){lastGeometry=key;directFrame=true;directFrames++;const opacity=String(s.alpha??1);if(canvas.style.opacity!==opacity)canvas.style.opacity=opacity;return true;}
      lastGeometry='';copyFrames++;c.drawImage(canvas,0,0,s.w,s.h);
      return true;
    }
    async function prewarm(s){
      if(shown||!alive||lost||!count){preflightGpu={status:'unavailable',ms:0};return preflightGpu;}
      try{
        const ok=draw(null,s,true);
        preflightGpu=ok?(await global.ZTFlightGpuReady?.wait(gl,450,()=>alive&&!lost))||{status:'submitted',ms:0}:{status:'unavailable',ms:0};
      }catch(_){preflightGpu={status:'failed',ms:0};}
      return preflightGpu;
    }
    function dispose(){
      if(!alive)return;
      timer?.dispose();alive=false;count=0;if(mounted)canvas.remove();gl.deleteVertexArray(vao);gl.deleteBuffer(buffer);gl.deleteProgram(program);
      gl.getExtension('WEBGL_lose_context')?.loseContext();canvas.width=canvas.height=1;
    }
    return {prepare,draw,prewarm,dispose,mount,beginFrame,endFrame,canPresent:()=>mounted&&!lost&&alive&&count>0,diagnostics:()=>({surface:{alive,lost,mounted,connected:canvas.isConnected,hidden:canvas.hidden,width:canvas.width,height:canvas.height,drawingBufferWidth:gl.drawingBufferWidth,drawingBufferHeight:gl.drawingBufferHeight},pointBufferCount:count,pointStyleMode:canonical?'canonical-map-exact-v1':'original-16-level',directPointFrames:directFrames,pointCopyFrames:copyFrames,heldPointFrames:heldFrames,warmups,preflightGpu,gpuTiming:timer?.report()||null})};
  }
  global.ZTPoints={create};
})(window);
