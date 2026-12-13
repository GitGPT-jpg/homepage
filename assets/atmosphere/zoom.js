// The orbit framebuffer is also the camera for satellite and photographic
// shots. Texture units 0..4 belong to the globe. All uploads are preflight-only.
(function(global){
  'use strict';
  const header=`#version 300 es
precision highp float;
uniform vec2 screen;
uniform vec4 edge;
uniform int maskMode;
out vec4 pixel;
vec2 point(){return vec2(gl_FragCoord.x,screen.y-gl_FragCoord.y);}
float cover(vec2 p){
  if(maskMode==1) return 1.-smoothstep(edge.z,edge.w,length(p-edge.xy));
  if(maskMode==2) return smoothstep(edge.x,edge.y,p.y+p.x*.069927);
  return 1.;
}
vec4 samplePlane(sampler2D source,vec2 p,vec4 box){
  vec2 uv=(p-box.xy)*box.zw;
  if(any(lessThan(uv,vec2(0)))||any(greaterThan(uv,vec2(1))))return vec4(0.);
  vec2 footprint=box.zw*vec2(textureSize(source,0));
  if(max(footprint.x,footprint.y)<1.45)return textureLod(source,uv,0.);
  vec2 d=box.zw*.25;
  return .25*(textureLod(source,uv+d,0.)+textureLod(source,uv-d,0.)
    +textureLod(source,uv+vec2(d.x,-d.y),0.)+textureLod(source,uv+vec2(-d.x,d.y),0.));
}
`;
  const plate=header+`
uniform sampler2D tex0;
uniform vec4 rect0;
uniform float opacity;
void main(){
  vec2 p=point();
  vec4 c=samplePlane(tex0,p,rect0);
  if(maskMode==3){
    vec2 axis=vec2(.40673664,-.91354546);
    float a=dot(p-screen*.5,axis)/dot(screen,abs(axis))+.5;
    float dark=a<.31?mix(.67,.16,clamp(a/.31,0.,1.)):mix(.16,0.,clamp((a-.31)/.26,0.,1.));
    c.rgb=mix(c.rgb,vec3(8.,19.,31.)/255.,dark);
  }
  pixel=c*(opacity*cover(p));
}`;
  const valley=header+`
uniform sampler2D tex0,tex1,tex2,tex3,tex4,tex5;
uniform vec4 rect0,rect1,rect2,rect3,rect4,rect5;
uniform vec2 haze;
uniform float crest;
vec4 over(vec4 base,vec4 layer){return layer+(1.-layer.a)*base;}
void main(){
  vec2 p=point();
  vec4 c=samplePlane(tex0,p,rect0);
  c=over(c,samplePlane(tex1,p,rect1));
  c=over(c,samplePlane(tex2,p,rect2));
  vec3 mist0=haze.x*samplePlane(tex3,p,rect3).rgb;
  vec3 mist1=haze.y*samplePlane(tex4,p,rect4).rgb;
  c.rgb=1.-(1.-c.rgb)*(1.-mist0)*(1.-mist1);
  vec4 top=samplePlane(tex5,p,rect5)*crest;
  pixel=maskMode==2?over(c*cover(p),top):over(c,top)*cover(p);
}`;
  function crop(w,h,iw,ih,regional){
    // Preserve original pixel spacing. Only allocate the part of a square
    // map that can reach the sensor. Off-centre shots are checked at draw time.
    if(!regional||iw<3000||iw!==ih)return {x:0,y:0,w:iw,h:ih};
    const span=Math.min(1,Math.min(w,h)/Math.max(w,h)*1.12+.055);
    const inset=Math.floor((1-span)*iw/2);
    return w>=h?{x:0,y:inset,w:iw,h:ih-2*inset}:{x:inset,y:0,w:iw-2*inset,h:ih};
  }
  function viewportBox(p,b){
    const sx=p.width/p.image.naturalWidth,sy=p.height/p.image.naturalHeight;
    return [p.x+b.x*sx,p.y+b.y*sy,b.w*sx,b.h*sy];
  }
  function fits(p,b,w,h){
    if(!b)return false;
    if(!b.x&&!b.y)return true;
    const [x,y,r,s]=viewportBox(p,b);
    return x<=-1&&y<=-1&&x+r>=w+1&&y+s>=h+1;
  }
  function create(gl,base,program,mountain,maximum,limit=544*1024*1024){
    const loaded=new Map(),seen=new WeakSet(),clock=()=>global.performance.now();
    let bytes=0,miss=0,ms=0,uploads=0,frames=0,area=0,city=0,ridge=0,rejected=0,done=false;
    function bind(prog,count){
      if(!prog)return null;
      gl.useProgram(prog);
      const u={prog,rect:[]};
      for(const k of ['edge','screen','maskMode','opacity','haze','crest'])u[k]=gl.getUniformLocation(prog,k);
      for(let i=0;i<count;i++){
        gl.uniform1i(gl.getUniformLocation(prog,'tex'+i),5+i);
        u.rect.push(gl.getUniformLocation(prog,'rect'+i));
      }
      return u;
    }
    const flat=bind(program,1),valley=bind(mountain,6);
    gl.useProgram(base);
    function upload(image,w,h,regional=false){
      if(done||seen.has(image)||gl.isContextLost())return;
      seen.add(image);
      const start=clock(),iw=image.naturalWidth,ih=image.naturalHeight;
      const box=crop(w,h,iw,ih,regional),cost=box.w*box.h*4;
      if(!iw||!ih||box.w>maximum||box.h>maximum||bytes+cost>limit){rejected++;return;}
      let tex;
      try{
        tex=gl.createTexture();if(!tex)throw Error('texture');
        gl.activeTexture(gl.TEXTURE0+5);
        gl.bindTexture(gl.TEXTURE_2D,tex);
        gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,true);
        gl.pixelStorei(gl.UNPACK_SKIP_PIXELS,box.x);
        gl.pixelStorei(gl.UNPACK_SKIP_ROWS,box.y);
        gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,box.w,box.h,0,gl.RGBA,gl.UNSIGNED_BYTE,image);
        gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
        if(gl.getError()!==gl.NO_ERROR)throw Error('image');
        loaded.set(image,{...box,tex});bytes+=cost;uploads++;
      }catch(_){if(tex)gl.deleteTexture(tex);rejected++;}
      finally{
        gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,false);
        gl.pixelStorei(gl.UNPACK_SKIP_PIXELS,0);gl.pixelStorei(gl.UNPACK_SKIP_ROWS,0);
        gl.activeTexture(gl.TEXTURE0);
        ms+=clock()-start;
      }
    }
    function supports(planes,w,h,terrain=false){
      return done&&planes.length>0&&(!terrain||(valley&&planes.length===6&&planes[3].mode==='mist'&&planes[4].mode==='mist'))&&
        planes.every(p=>p.width>0&&p.height>0&&fits(p,loaded.get(p.image),w,h));
    }
    function use(u,p,i,sx,sy){
      const b=loaded.get(p.image),r=viewportBox(p,b);
      gl.activeTexture(gl.TEXTURE0+5+i);gl.bindTexture(gl.TEXTURE_2D,b.tex);
      gl.uniform4f(u.rect[i],r[0]*sx,r[1]*sy,1/(r[2]*sx),1/(r[3]*sy));
    }
    function draw(planes,w,h,options={}){
      const {terrain=false,radial,mask,region=false}=options;
      if(!supports(planes,w,h,terrain)){miss++;return false;}
      const u=terrain?valley:flat,W=gl.drawingBufferWidth,H=gl.drawingBufferHeight,sx=W/w,sy=H/h;
      gl.useProgram(u.prog);gl.uniform2f(u.screen,W,H);
      gl.uniform1i(u.maskMode,radial?1:mask?2:planes[0].variant==='corner'?3:0);
      if(radial)gl.uniform4f(u.edge,radial[0]*sx,radial[1]*sy,radial[2]*sx,radial[3]*sx);
      if(mask)gl.uniform4f(u.edge,mask[0]*sy,mask[1]*sy,0,0);
      gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
      if(terrain){
        for(let i=0;i<6;i++)use(u,planes[i],i,sx,sy);
        gl.uniform2f(u.haze,planes[3].alpha,planes[4].alpha);
        gl.uniform1f(u.crest,options.crest===false?0:1);
        gl.drawArrays(gl.TRIANGLES,0,3);ridge++;
      }else{
        for(const p of planes){
          use(u,p,0,sx,sy);gl.uniform1f(u.opacity,p.alpha??1);
          gl.drawArrays(gl.TRIANGLES,0,3);
        }
        if(region)area++;else city++;
      }
      gl.disable(gl.BLEND);gl.activeTexture(gl.TEXTURE0);gl.useProgram(base);
      frames++;return true;
    }
    function seal(){
      // Trigger lazy driver compilation before a photographed first frame.
      done=true;
      const img=loaded.keys().next().value;
      if(!img)return;
      const b=loaded.get(img);
      gl.enable(gl.SCISSOR_TEST);gl.scissor(0,0,1,1);
      gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
      try{
        for(const u of [flat,valley].filter(Boolean)){
          gl.useProgram(u.prog);gl.uniform2f(u.screen,1,1);
          for(let i=0;i<u.rect.length;i++){
            gl.activeTexture(gl.TEXTURE0+5+i);gl.bindTexture(gl.TEXTURE_2D,b.tex);
            gl.uniform4f(u.rect[i],0,0,1,1);
          }
          gl.drawArrays(gl.TRIANGLES,0,3);
        }
      }finally{gl.disable(gl.BLEND);gl.disable(gl.SCISSOR_TEST);gl.useProgram(base);gl.activeTexture(gl.TEXTURE0);}
    }
    function dispose(){
      done=true;for(const b of loaded.values())gl.deleteTexture(b.tex);loaded.clear();
      for(const p of [program,mountain])if(p)gl.deleteProgram(p);
    }
    return {supports,upload,seal,draw,dispose,stats:()=>({uploads,MiB:Math.round(bytes/1048576),uploadMs:Math.round(ms),frames,area,city,ridge,miss,rejected})};
  }
  global.ZTZoom={plate,valley,crop,viewportBox,fits,create};
})(window);
