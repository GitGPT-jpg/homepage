// Actual presented compositor screenshots, not an isolated readPixels proxy.
// No preserveDrawingBuffer, no new texture/FBO, no DPR cap or geometry rounding.
import {chromium} from 'playwright';
import {createServer} from 'node:http';
import {createReadStream,statSync,mkdirSync,writeFileSync} from 'node:fs';
import {resolve,sep,extname} from 'node:path';
import assert from 'node:assert/strict';
const root=resolve('.'),out=resolve('orbit-hold-artifacts');
mkdirSync(out,{recursive:true});
const server=createServer((req,res)=>{
  try{
    const pathname=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
    if(pathname==='/__hold'){
      res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'});
      res.end('<!doctype html><meta charset="utf-8"><style>html,body{margin:0;width:100%;height:100%;background:#060a12;overflow:hidden}#stage{display:none}.flight-gpu-layer{position:absolute;inset:0;width:100%;height:100%}.flight-gpu-layer[hidden]{display:none}</style><canvas id="stage"></canvas><script src="/assets/atmosphere/orbit.js"></script>');
      return;
    }
    const file=resolve(root,'.'+pathname);
    if(!file.startsWith(root+sep)||!statSync(file).isFile()){res.writeHead(404).end();return;}
    res.writeHead(200,{'Content-Type':extname(file)==='.js'?'application/javascript':'application/octet-stream','Cache-Control':'no-store'});
    createReadStream(file).pipe(res);
  }catch(_){res.writeHead(404).end();}
});
await new Promise((done,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',done);});
const native=process.env.FLIGHT_NATIVE_GPU==='1';
const [w,h]=(process.env.FLIGHT_VIEWPORT||'1280x720').split('x').map(Number),dpr=Number(process.env.FLIGHT_DPR||1);
const report={viewport:{w,h,dpr},nativeRequested:native,steps:[],comparisons:[],errors:[]};
let browser,page;
try{
  browser=await chromium.launch({headless:process.env.FLIGHT_HEADLESS!=='0',...(process.env.FLIGHT_CHANNEL?{channel:process.env.FLIGHT_CHANNEL}:{}),args:native?['--no-sandbox']:['--no-sandbox','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
  page=await browser.newPage({viewport:{width:w,height:h},deviceScaleFactor:dpr,hasTouch:w<600,isMobile:w<600});
  page.on('pageerror',e=>report.errors.push(String(e)));
  await page.goto('http://127.0.0.1:'+server.address().port+'/__hold',{waitUntil:'domcontentloaded'});
  report.setup=await page.evaluate(async({w,h,dpr})=>{
    // Mobile emulation uses the same CSS viewport and native physical backing.
    const stage=document.querySelector('#stage');
    stage.width=Math.round(w*dpr);stage.height=Math.round(h*dpr);
    const ctx=stage.getContext('2d'),orbit=window.ZTOrbitHD.create(null,{hold:false});
    if(!orbit)throw Error('WebGL2 unavailable');
    window.__hold={orbit,ctx,w,h,dpr};
    orbit.resize(w,h,dpr);orbit.mount(stage);
    if(!await orbit.load())throw Error('Earth textures did not load');
    orbit.seal();
    const canvas=document.querySelector('.flight-gpu-layer'),gl=canvas.getContext('webgl2');
    const d=orbit.diagnostics();
    const counts=()=>{const o=orbit.diagnostics();return {held:o.heldOrbitFrames,drawn:o.drawnOrbitFrames,direct:o.directOrbitFrames,copy:o.orbitCopyFrames};};
    window.__hold.counts=counts;
    return {renderer:d.gpuRenderer,backing:[canvas.width,canvas.height],context:gl.getContextAttributes(),texturePreparation:d.texturePreparation,enabled:d.orbitHoldEnabled,actualDpr:devicePixelRatio};
  },{w,h,dpr});
  assert.deepEqual(report.setup.backing,[Math.round(w*dpr),Math.round(h*dpr)]);
  assert.equal(report.setup.actualDpr,dpr);
  assert.equal(report.setup.context.preserveDrawingBuffer,false);
  assert.equal(report.setup.enabled,false);
  const args=[w*.535,h*.5,Math.min(w,h)*.432,-33.417,-70.607,0];
  async function issue(name,{enabled,view=args,direct=true,hide=false,resize=false,repeat=1,lighting,aniso,prewarm=false,stationary=false}={}){
    const result=await page.evaluate(async({enabled,view,direct,hide,resize,repeat,lighting,aniso,prewarm,stationary})=>{
      const {orbit,ctx,w,h,dpr,counts}=window.__hold;
      const before=counts();
      if(enabled!==undefined)orbit.setHoldOptimization(enabled);
      if(lighting)orbit.setLightingMode(lighting);
      if(aniso!==undefined)orbit.setTextureAnisotropy(aniso);
      if(resize)orbit.resize(w,h,dpr);
      if(prewarm)await orbit.prewarmStationary(w,h);
      for(let i=0;i<repeat;i++){
        await new Promise(r=>requestAnimationFrame(r));
        orbit.beginFrame();
        if(!hide&&!orbit.draw(ctx,w,h,...view,direct,stationary))throw Error('draw unavailable');
        orbit.endFrame();
      }
      await new Promise(r=>requestAnimationFrame(r));
      const canvas=document.querySelector('.flight-gpu-layer'),gl=canvas.getContext('webgl2');
      const after=counts(),delta=Object.fromEntries(Object.keys(after).map(k=>[k,after[k]-before[k]]));
      return {delta,after,hidden:canvas.hidden,glError:gl.getError()};
    },{enabled,view,direct,hide,resize,repeat,lighting,aniso,prewarm,stationary});
    report.steps.push({name,...result});assert.equal(result.glError,0,name);
    return result;
  }
  const shots=new Map();
  async function capture(name){
    const png=await page.screenshot({path:resolve(out,name+'.png'),scale:'device'});
    shots.set(name,png);
  }
  async function compare(a,b,identical=true){
    const result=await page.evaluate(async({a,b})=>{
      const decode=async data=>{const im=new Image();im.src='data:image/png;base64,'+data;await im.decode();const c=document.createElement('canvas');c.width=im.naturalWidth;c.height=im.naturalHeight;const ctx=c.getContext('2d',{willReadFrequently:true});ctx.drawImage(im,0,0);return {w:c.width,h:c.height,pixels:ctx.getImageData(0,0,c.width,c.height).data};};
      const x=await decode(a),y=await decode(b);
      if(x.w!==y.w||x.h!==y.h)throw Error('screenshot dimensions differ');
      let changed=0,max=0,pixels=0;
      for(let i=0;i<x.pixels.length;i+=4){let d=0;for(let j=0;j<4;j++){const e=Math.abs(x.pixels[i+j]-y.pixels[i+j]);if(e)changed++;d=Math.max(d,e);max=Math.max(max,e);}if(d)pixels++;}
      return {w:x.w,h:x.h,changedChannels:changed,changedPixels:pixels,max};
    },{a:shots.get(a).toString('base64'),b:shots.get(b).toString('base64')});
    report.comparisons.push({a,b,identical,...result});
    assert.equal(result.w,Math.round(w*dpr));assert.equal(result.h,Math.round(h*dpr));
    if(identical)assert.equal(result.changedChannels,0,a+' vs '+b);
    else assert(result.changedPixels>100,'visible change did not occur: '+a+' vs '+b);
  }
  function count(r,drawn,held){assert.equal(r.delta.drawn,drawn);assert.equal(r.delta.held,held);}
  count(await issue('A-real',{enabled:false}),1,0);await capture('A-real');
  count(await issue('B-first',{enabled:true}),1,0);await capture('B-first');await compare('A-real','B-first');
  count(await issue('B-24-presented',{repeat:24}),0,24);await capture('B-held');await compare('A-real','B-held');
  const pointer=args.slice();pointer[3]+=.25;pointer[4]+=.45;
  count(await issue('B-pointer',{view:pointer}),1,0);await capture('B-pointer');
  count(await issue('B-pointer-repeat',{view:pointer,repeat:4}),0,4);await capture('B-pointer-held');
  await compare('B-pointer','B-pointer-held');await compare('A-real','B-pointer',false);
  count(await issue('A-pointer',{enabled:false,view:pointer}),1,0);await capture('A-pointer');await compare('A-pointer','B-pointer');
  count(await issue('B-reset',{enabled:true}),1,0);
  const zoom=args.slice();zoom[2]*=1.07;
  count(await issue('B-zoom',{view:zoom}),1,0);await capture('B-zoom');
  count(await issue('A-zoom',{enabled:false,view:zoom}),1,0);await capture('A-zoom');await compare('A-zoom','B-zoom');await compare('A-real','B-zoom',false);
  count(await issue('B-return',{enabled:true}),1,0);
  count(await issue('B-hidden',{hide:true}),0,0);await capture('B-hidden');await compare('A-real','B-hidden',false);
  count(await issue('B-after-hide'),1,0);await capture('B-after-hide');await compare('A-real','B-after-hide');
  count(await issue('B-resize',{resize:true}),1,0);await capture('B-resize');await compare('A-real','B-resize');
  count(await issue('B-copy',{direct:false}),1,0);
  count(await issue('B-after-copy'),1,0);await capture('B-after-copy');await compare('A-real','B-after-copy');
  count(await issue('B-preflight',{prewarm:true}),1,0);await capture('B-preflight');await compare('A-real','B-preflight');
  count(await issue('B-aniso-change',{aniso:4}),1,0);
  count(await issue('B-aniso-restored',{aniso:16}),1,0);await capture('B-aniso-restored');await compare('A-real','B-aniso-restored');
  count(await issue('B-unchanged-final',{repeat:8}),0,8);await capture('B-final');await compare('A-real','B-final');
  report.final=await page.evaluate(()=>window.__hold.orbit.diagnostics());
  assert(report.final.heldOrbitFrames>=36);
  assert.equal(report.final.drawnOrbitFrames+report.final.heldOrbitFrames,report.final.directOrbitFrames+report.final.orbitCopyFrames);
  report.passed=report.errors.length===0;
}catch(e){report.errors.push(String(e));report.passed=false;}
finally{
  if(page)try{await page.evaluate(()=>window.__hold?.orbit.dispose());}catch(e){report.errors.push('dispose: '+String(e));report.passed=false;}
  if(browser)await browser.close();
  await new Promise(done=>server.close(done));
  writeFileSync(resolve(out,'report.json'),JSON.stringify(report,null,2));
  console.log('ORBIT HOLD COMPOSITOR',JSON.stringify(report));
}
assert(report.passed&&report.errors.length===0,'actual presented-pixel / invalidation check failed; retain first screenshots and report');
