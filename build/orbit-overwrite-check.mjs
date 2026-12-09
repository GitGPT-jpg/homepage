// Isolated A/B, not a full-film or native GPU acceptance. Default path is unchanged.
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { createReadStream, statSync, mkdirSync, writeFileSync } from 'node:fs';
import { resolve, extname, sep } from 'node:path';
import assert from 'node:assert/strict';

const root=resolve('.');
const out=resolve('orbit-overwrite-artifacts');
mkdirSync(out,{recursive:true});
const types={'.html':'text/html','.js':'application/javascript','.webp':'image/webp','.json':'application/json'};
const server=createServer((req,res)=>{
  try{
    const pathname=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
    if(pathname==='/__orbit_overwrite'){
      res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'});
      res.end('<!doctype html><meta charset="utf-8"><style>html,body{margin:0}.flight-gpu-layer{position:absolute;inset:0;width:100%;height:100%}</style><canvas id="stage"></canvas><script src="/assets/atmosphere/orbit.js"></script>');
      return;
    }
    const file=resolve(root,'.'+pathname);
    if(!file.startsWith(root+sep)||!statSync(file).isFile()){res.writeHead(404).end();return;}
    res.writeHead(200,{'Content-Type':types[extname(file)]||'application/octet-stream','Cache-Control':'no-store'});
    createReadStream(file).pipe(res);
  }catch(_){res.writeHead(404).end();}
});
await new Promise((done,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',done);});
const native=process.env.FLIGHT_NATIVE_GPU==='1';
const [w,h]=(process.env.FLIGHT_VIEWPORT||'1280x720').split('x').map(Number);
const dpr=Number(process.env.FLIGHT_DPR||1);
let browser,report={requestedNative:native,viewport:{w,h,dpr},views:[],errors:[]};
try{
  browser=await chromium.launch({headless:process.env.FLIGHT_HEADLESS!=='0',...(process.env.FLIGHT_CHANNEL?{channel:process.env.FLIGHT_CHANNEL}:{}),args:native?['--no-sandbox']:['--no-sandbox','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
  const page=await browser.newPage({viewport:{width:w,height:h},deviceScaleFactor:dpr});
  page.on('pageerror',e=>report.errors.push(String(e)));
  await page.goto('http://127.0.0.1:'+server.address().port+'/__orbit_overwrite',{waitUntil:'domcontentloaded'});
  const data=await page.evaluate(async({w,h,dpr})=>{
    const report={views:[],errors:[]};
    const stage=document.getElementById('stage');
    stage.width=Math.round(w*dpr);stage.height=Math.round(h*dpr);
    const ctx=stage.getContext('2d');
    const orbit=window.ZTOrbitHD.create(null,{preserveDrawingBuffer:false});
    if(!orbit)throw Error('WebGL2 unavailable');
    const require=(ok,message)=>{if(!ok)throw Error(message);};
    try{
      orbit.resize(w,h,dpr);orbit.mount(stage);
      require(await orbit.load(),'Earth textures did not load');
      orbit.seal();
      const canvas=document.querySelector('.flight-gpu-layer'),gl=canvas.getContext('webgl2');
      const initial=orbit.diagnostics();
      report.renderer=initial.gpuRenderer;
      report.texturePreparation=initial.texturePreparation;
      report.backing={width:canvas.width,height:canvas.height};
      report.contextAttributes=gl.getContextAttributes();
      require(!initial.fullOverwrite.enabled&&initial.fullOverwrite.frames===0,'experiment is not default-off');
      require(canvas.width===Math.round(w*dpr)&&canvas.height===Math.round(h*dpr),'native backing mismatch');
      const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
      const smooth=(a,b,x)=>{const u=clamp((x-a)/(b-a),0,1);return u*u*(3-2*u);};
      const mix=(a,b,u)=>a+(b-a)*u;
      // Same camera formula as render.js at zero mouse displacement; departure
      // samples are after 23.38s, when the landmark-centre interpolation ends.
      function trajectory(mode,t){
        const small=Math.min(w,h),big=Math.max(w,h),orbitSide=small*.96,groundSide=big*6371/17/.45*2;
        let p=0,side=orbitSide,cx=w*.5,cy=h*.48;
        if(mode==='arrival'){
          const d=smooth(.95,4.03,t);side*=Math.exp(d*Math.log(groundSide/orbitSide));
          cx+=mix(.035,0,d)*w;cy+=mix(.02,0,d)*h;
        }else if(mode==='travel'){
          p=clamp((t-12.65)/3.70,0,1);
          const rise=smooth(12.24,14.46,t),dive=smooth(15.6,17.72,t);
          side*=Math.exp((1-rise)*Math.log(big*3/orbitSide)+dive*Math.log(groundSide/orbitSide));
          cx+=(.035-.07*p)*w;
          cy=mix(side*.45+h*.35,cy+.035*Math.sin(Math.PI*p)*h,rise);
        }else{
          p=1;const pull=smooth(22.18,25.32,t);
          side*=Math.exp((1-pull)*Math.log(groundSide/orbitSide));cx=w*.5;cy=h*.49;
        }
        const u=smooth(0,1,p);
        return [cx,cy,side*.45,-33.417+73.3007*u+37*Math.sin(Math.PI*u)**2,-70.607+187.0136*u,0];
      }
      const views=[
        ...[['arrival',1.25],['arrival',1.75],['arrival',2],['travel',14.8],['travel',16],['travel',16.25],['departure',24.3],['departure',24.65],['departure',25.2]].map(([mode,t])=>({name:mode+'@'+t,args:trajectory(mode,t),trajectory:true})),
        {name:'full-bounds-transparent-corners',args:[w*.5,h*.5,Math.max(w,h)*.49,-33.417,-70.607,0]},
        {name:'fully-offscreen',args:[-w,-h,20,39.8837,116.4066,0]},
        ...(initial.staticCache.supported?[{name:'stationary-cache-control',args:[w*.5,h*.49,Math.min(w,h)*.432,39.8837,116.4066,.54],stationary:true}]:[])
      ];
      const counts=()=>{const d=orbit.diagnostics();return {overwrite:d.fullOverwrite.frames,day:d.dayOptimization.frames,hits:d.staticCache.hits,misses:d.staticCache.misses};};
      const delta=(a,b)=>Object.fromEntries(Object.keys(a).map(k=>[k,b[k]-a[k]]));
      function issue(view){orbit.beginFrame();const ok=orbit.draw(ctx,w,h,...view.args,true,Boolean(view.stationary));orbit.endFrame();require(ok,'draw failed '+view.name);}
      function fullScissor(view){
        const [cx,cy,radius]=view.args,margin=radius*1.10+3/dpr;
        return Math.max(0,Math.floor((cx-margin)*dpr))===0&&Math.min(canvas.width,Math.ceil((cx+margin)*dpr))===canvas.width&&Math.max(0,Math.floor(canvas.height-(cy+margin)*dpr))===0&&Math.min(canvas.height,Math.ceil(canvas.height-(cy-margin)*dpr))===canvas.height;
      }
      function pixels(view,enabled){
        orbit.setFullOverwriteOptimization(enabled);
        // Poison the actual default framebuffer so transparent output cannot
        // pass by accident on a previously cleared/presented drawing buffer.
        gl.disable(gl.SCISSOR_TEST);gl.clearColor(.91,.17,.68,.79);gl.clear(gl.COLOR_BUFFER_BIT);
        const before=counts();issue(view);
        const buffer=new Uint8Array(canvas.width*canvas.height*4);
        gl.readPixels(0,0,canvas.width,canvas.height,gl.RGBA,gl.UNSIGNED_BYTE,buffer);
        const change=delta(before,counts());
        require(gl.getError()===gl.NO_ERROR,'GL error '+view.name);
        return {buffer,change};
      }
      const ext=gl.getExtension('EXT_disjoint_timer_query_webgl2');
      report.timerSupported=Boolean(ext);
      async function sample(view,enabled){
        // Equal ordering, no readback or sentinel operations inside timing.
        await new Promise(r=>requestAnimationFrame(r));
        orbit.setFullOverwriteOptimization(enabled);
        const before=counts(),q=ext?gl.createQuery():null;
        let gpuMs=null,disjoint=false,submitMs=null,wallMs=null;
        const start=performance.now();
        try{
          if(q)gl.beginQuery(ext.TIME_ELAPSED_EXT,q);
          const submit=performance.now();issue(view);submitMs=performance.now()-submit;
          if(q)gl.endQuery(ext.TIME_ELAPSED_EXT);
          gl.flush();
          if(q){
            const deadline=performance.now()+15000;
            while(!gl.getQueryParameter(q,gl.QUERY_RESULT_AVAILABLE)&&performance.now()<deadline)await new Promise(r=>requestAnimationFrame(r));
            disjoint=Boolean(gl.getParameter(ext.GPU_DISJOINT_EXT));
            if(!disjoint&&gl.getQueryParameter(q,gl.QUERY_RESULT_AVAILABLE))gpuMs=gl.getQueryParameter(q,gl.QUERY_RESULT)/1e6;
          }
          wallMs=performance.now()-start;
        }finally{if(q)gl.deleteQuery(q);}
        require(gl.getError()===gl.NO_ERROR,'timed GL error '+view.name);
        return {mode:enabled?'B':'A',gpuMs,submitMs,wallMs,disjoint,change:delta(before,counts())};
      }
      let executed=0;
      for(const view of views){
        const record={name:view.name,args:view.args,trajectory:Boolean(view.trajectory),fullScissor:fullScissor(view),stationary:Boolean(view.stationary),timings:[]};
        report.views.push(record);
        const a=pixels(view,false),b=pixels(view,true);
        let different=0,max=0,alphaDifferent=0,transparent=0;
        for(let i=0;i<a.buffer.length;i++){
          const d=Math.abs(a.buffer[i]-b.buffer[i]);if(d){different++;max=Math.max(max,d);if(i%4===3)alphaDifferent++;}
          if(i%4===3&&a.buffer[i]===0)transparent++;
        }
        record.pixels={channels:a.buffer.length,different,max,alphaDifferent,transparent,A:a.change,B:b.change};
        require(different===0,'raw RGBA differs '+view.name);
        require(a.change.overwrite===0,'disabled path skipped a clear');
        const expected=record.fullScissor&&!view.stationary&&!b.change.day;
        require(b.change.overwrite===Number(expected),'incorrect path selection '+view.name);
        if(view.name==='full-bounds-transparent-corners')require(transparent>0,'transparent overwrite control not exercised');
        if(b.change.overwrite)executed++;
        // Only actual eligible movie-camera views are timed. Controls remain
        // pixel/path tests, and day/cache priority is not disabled to force B.
        if(view.trajectory&&expected){
          for(const enabled of [false,true,true,false,false,true,true,false]){
            const s=await sample(view,enabled);record.timings.push(s);
            require(s.change.overwrite===Number(enabled),'timed path did not execute '+view.name);
          }
        }
      }
      require(executed>0,'experiment never executed');
      report.executedViews=executed;
      report.final=orbit.diagnostics();
    }catch(e){report.errors.push(String(e));}
    finally{orbit.dispose();}
    return report;
  },{w,h,dpr});
  report={...report,...data,errors:[...report.errors,...data.errors]};
}catch(e){report.errors.push(String(e));}
finally{
  writeFileSync(resolve(out,'overwrite-abba.json'),JSON.stringify(report,null,2));
  console.log('ORBIT FULL OVERWRITE DIAGNOSTIC',JSON.stringify(report));
  if(browser)await browser.close();
  await new Promise(done=>server.close(done));
}
assert.equal(report.errors.length,0,report.errors.join('\n'));
assert(report.executedViews>0,'no verified experimental draw');
console.log('Pixel/path diagnostic completed. Timing samples are not a full-film, physical GPU, or 60 FPS acceptance.');
