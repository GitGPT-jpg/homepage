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
uniform float time;
// All sources are sRGB. Keep satellite colours and the landmarks themselves
// registered. Only the reflected radiance on the moat varies with the wind.
vec3 printLight(vec3 c,vec2 uv,vec2 screenUV,bool china) {
  float l=dot(c,vec3(.213,.715,.072));
  vec3 film=mix(vec3(l),c,china?.93:.91);
  film+=vec3(-.013,.007,.036)*(1.-smoothstep(.05,.58,l));
  film+=vec3(.069,.012,-.046)*smoothstep(.37,.9,l)*(1.-.7*smoothstep(.88,1.,l));
  vec2 d=screenUV-vec2(.54,.42);
  film*=1.025-.23*dot(d,d);
  if(china && uv.y>.615){
    float water=smoothstep(.623,.662,uv.y);
    float depth=uv.y-.62;
    vec2 k=vec2((uv.x-.528)*(1.-depth),log(1.+4.*depth));
    float wind=sin(k.y*133.+k.x*32.-2.1*time)+.65*sin(k.y*201.-k.x*46.+1.8*time);
    float ripple=sin(k.y*380.+2.*wind+time*2.6)+.48*sin(k.y*612.-k.x*54.-time*2.7);
    float sheen=smoothstep(.84,1.46,ripple)*smoothstep(.1,.50,l);
    float caustic=exp(-abs(k.x)*14.)*(.50+.5*sin(1.4*time-1.8));
    film+=water*(vec3(.96,.78,.51)*sheen*(.041+.18*caustic)+.012*wind);
  }
  return clamp(film,0.,1.);
}
// A near and a far bank of mist cross the lens in the same wind. At
// mid-passage the aperture is fully obscured, including the screen edges.
vec4 cloudBank(vec2 q){
  float u=edge.x;
  vec2 flow=vec2(u-.5,(u-.5)*edge.y);
  float a=textureLod(tex0,vec2(.15,.07)+q*vec2(.70,.86)-flow*vec2(.22,.34),0.).a;
  float b=textureLod(tex0,vec2(.86,.02)+q*vec2(-.75,.99)-flow*vec2(.37,.66),0.).a;
  float f=clamp(.5-abs(u-.5),0.,.5)*2.;
  float v=f+f*(1.-f)*(1.5*(a+b-.32)+edge.y*(q.y-.5)*1.3);
  float alpha=smoothstep(.035,.98,v);
  vec3 sky=mix(vec3(.34,.46,.57),vec3(.82,.76,.69),clamp(.15+.85*q.y-.18*q.x,0.,1.));
  vec2 d=(q-edge.zw)*vec2(1.,1.65);
  sky+=vec3(.26,.16,.07)*exp(-3.*dot(d,d));
  sky=mix(sky,vec3(.99,.93,.83),clamp(.68*a+.74*b,0.,.93));
  return vec4(sky*alpha,alpha);
}
void main(){
  vec2 p=point();
  if(maskMode==5){pixel=cloudBank(p/screen);return;}
  if(maskMode==7){
    vec2 uv=(p-rect0.xy)*rect0.zw;
    if(any(lessThan(uv,vec2(0)))||any(greaterThan(uv,vec2(1)))){pixel=vec4(0);return;}
    vec2 border=4./vec2(textureSize(tex0,0));
    pixel=textureLod(tex0,(edge.xy+clamp(uv,border,1.-border))*.125,0.)*opacity;
    return;
  }
  vec4 c=samplePlane(tex0,p,rect0);
  if(maskMode==3||maskMode==6)c.rgb=printLight(c.rgb,(p-rect0.xy)*rect0.zw,p/screen,maskMode==3);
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
  if(maskMode==4){
    vec2 uv=p/screen;
    float u=edge.x;
    // Lift the eye from the tower to the moving snow line. Reuse the two
    // valley cloud textures as an irregular, soft edge across the mountains.
    float bank=textureLod(tex3,vec2(.1+.86*uv.x-.13*u,.1+.68*uv.y+.15*u),0.).a;
    float altitude=uv.y+.12*(uv.x-.5)-.18*bank;
    float k=1.-smoothstep(-.29,.29,altitude-mix(-.56,1.38,u));
    vec4 mountains=over(c,top)*k;
    float ray=1.38*k*(1.-k)*(.62+bank);
    pixel=over(mountains,vec4(vec3(1.,.825,.645)*ray,ray));
    return;
  }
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
    let bytes=0,standby=0,miss=0,ms=0,uploads=0,frames=0,area=0,city=0,ridge=0,rejected=0,done=false;
    let valleySet=null,lastValley=-Infinity,primes=0;
    const fallbackTextures=[];
    let lastAtlas=-Infinity;
    function bind(prog,count){
      if(!prog)return null;
      gl.useProgram(prog);
      const u={prog,rect:[]};
      for(const k of ['edge','screen','maskMode','opacity','haze','crest','time'])u[k]=gl.getUniformLocation(prog,k);
      for(let i=0;i<count;i++){
        gl.uniform1i(gl.getUniformLocation(prog,'tex'+i),5+i);
        u.rect.push(gl.getUniformLocation(prog,'rect'+i));
      }
      return u;
    }
    const flat=bind(program,1),valley=bind(mountain,6);
    gl.useProgram(base);
    function upload(image,w,h,regional=false,fallback=false){
      if(done||seen.has(image)||gl.isContextLost())return;
      seen.add(image);
      const start=clock(),iw=image.naturalWidth,ih=image.naturalHeight;
      const box=crop(w,h,iw,ih,regional),cost=box.w*box.h*4;
      // Two 4096 end plates and a 6144 atlas replace, never accompany, the
      // live globe textures. The photo budget is independent of that choice.
      const exceeds=fallback?standby+cost>272*1048576:bytes+cost>limit;
      if(!iw||!ih||box.w>maximum||box.h>maximum||exceeds){rejected++;return;}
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
        loaded.set(image,{...box,tex});
        if(fallback){standby+=cost;fallbackTextures.push({tex,grid:iw===6144});}
        else bytes+=cost;
        uploads++;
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
    function stageValley(planes,w,h){
      if(supports(planes,w,h,true))valleySet=planes;
    }
    // In atlas mode the 64-cell rotation texture is otherwise idle for ~12s.
    // Prime its sampler and both endpoints under an opaque photo only.
    function touchAtlas(){
      if(!fallbackTextures.length)return;
      const now=clock();
      if(now-lastAtlas<540)return;
      gl.useProgram(flat.prog);
      gl.enable(gl.SCISSOR_TEST);gl.scissor(0,0,4,4);
      gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
      gl.uniform2f(flat.screen,4,4);gl.uniform4f(flat.rect[0],0,0,.25,.25);
      gl.uniform1f(flat.opacity,1);gl.uniform4f(flat.edge,0,0,0,0);
      gl.activeTexture(gl.TEXTURE0+5);
      for(const src of fallbackTextures){
        gl.bindTexture(gl.TEXTURE_2D,src.tex);gl.uniform1i(flat.maskMode,src.grid?7:0);
        gl.drawArrays(gl.TRIANGLES,0,3);
      }
      gl.disable(gl.BLEND);gl.disable(gl.SCISSOR_TEST);gl.activeTexture(gl.TEXTURE0);gl.useProgram(base);
      lastAtlas=now;
    }
    // Bind the actual six samplers before the first full-screen pass. The
    // next opaque draw completely replaces this 4x4 patch on the same frame.
    function touchValley(){
      if(!valleySet)return;
      const now=clock();
      if(now-lastValley<720)return;
      const u=valley;
      gl.useProgram(u.prog);
      gl.enable(gl.SCISSOR_TEST);gl.scissor(0,0,4,4);
      gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
      gl.uniform2f(u.screen,4,4);gl.uniform1i(u.maskMode,4);gl.uniform4f(u.edge,.5,0,0,0);
      gl.uniform2f(u.haze,.32,.32);gl.uniform1f(u.crest,1);
      for(let i=0;i<6;i++){
        gl.activeTexture(gl.TEXTURE0+5+i);
        gl.bindTexture(gl.TEXTURE_2D,loaded.get(valleySet[i].image).tex);
        gl.uniform4f(u.rect[i],0,0,.25,.25);
      }
      gl.drawArrays(gl.TRIANGLES,0,3);
      gl.disable(gl.BLEND);gl.disable(gl.SCISSOR_TEST);gl.activeTexture(gl.TEXTURE0);gl.useProgram(base);
      primes++;lastValley=now;
    }
    function draw(planes,w,h,options={}){
      const {terrain=false,radial,mask,region=false,horizon,vapor,baked}=options;
      if(!supports(planes,w,h,terrain)){miss++;return false;}
      const u=terrain?valley:flat,W=gl.drawingBufferWidth,H=gl.drawingBufferHeight,sx=W/w,sy=H/h;
      gl.useProgram(u.prog);gl.uniform2f(u.screen,W,H);
      const first=planes[0];
      if(baked){gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);}
      gl.uniform1i(u.maskMode,vapor?5:horizon!=null?4:radial?1:mask?2:first.variant==='corner'?3:first.variant==='glass'?6:0);
      if(vapor)gl.uniform4f(u.edge,...vapor);
      if(horizon!=null)gl.uniform4f(u.edge,horizon,0,0,0);
      if(radial)gl.uniform4f(u.edge,radial[0]*sx,radial[1]*sy,radial[2]*sx,radial[3]*sx);
      if(mask)gl.uniform4f(u.edge,mask[0]*sy,mask[1]*sy,0,0);
      gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
      if(terrain){
        lastValley=clock();
        for(let i=0;i<6;i++)use(u,planes[i],i,sx,sy);
        gl.uniform2f(u.haze,planes[3].alpha,planes[4].alpha);
        gl.uniform1f(u.crest,options.crest===false?0:1);
        gl.drawArrays(gl.TRIANGLES,0,3);ridge++;
      }else{
        gl.uniform1f(u.time,first.time||0);
        for(const p of planes){
          if(baked){
            const index=p.cell??-1;
            gl.uniform1i(u.maskMode,index>=0?7:0);
            if(index>=0)gl.uniform4f(u.edge,index%8,Math.floor(index/8),0,0);
          }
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
      done=true;valleySet=null;fallbackTextures.length=0;for(const b of loaded.values())gl.deleteTexture(b.tex);loaded.clear();
      for(const p of [program,mountain])if(p)gl.deleteProgram(p);
    }
    return {supports,upload,seal,draw,dispose,stageValley,touchValley,touchAtlas,stats:()=>({uploads,MiB:Math.round(bytes/1048576),bakedMiB:Math.round(standby/1048576),uploadMs:Math.round(ms),frames,area,city,ridge,primes,miss,rejected})};
  }
  global.ZTZoom={plate,valley,crop,viewportBox,fits,create};
})(window);
