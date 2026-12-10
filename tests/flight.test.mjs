import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const source=name=>readFileSync(new URL('../assets/atmosphere/'+name+'.js',import.meta.url),'utf8');
const flush=()=>new Promise(resolve=>setImmediate(resolve));

function fakeImages() {
  const pending=[],started=[];
  class Image {
    set src(file) {
      this.file=file;
      this.naturalWidth=file.includes('16384')?16384:4096;
      this.naturalHeight=this.naturalWidth/2;
      pending.push(this);started.push(file);
    }
    decode(){this.decodeRequested=true;return Promise.resolve();}
    removeAttribute(){this.cancelled=true;}
  }
  function complete(file,ok=true){
    const i=pending.findIndex(im=>!file || im.file.endsWith(file));
    assert(i>=0,'expected pending image '+file);
    const [im]=pending.splice(i,1);
    if(!im.cancelled)(ok?im.onload:im.onerror)?.();
  }
  return {Image,pending,started,complete};
}
function fakeCanvas() {
  const context=new Proxy({}, {get:(o,k)=>k in o?o[k]:()=>{}});
  return {width:1,height:1,getContext:()=>context};
}
function setupRenderer() {
  const fake=fakeImages(),canvas=fakeCanvas();
  let sealed=false,disposed=false,prepared=0,orbitDraws=0,orbitCreated=0,earlyDecodes=0;
  const orbit={load:async()=>true,seal(){sealed=true;},isReady:()=>true,canPresent:()=>true,draw(){orbitDraws++;return true;},resize(){},dispose(){disposed=true;}};
  const window={location:{search:'?beijingScene=temple'},ZTOrbitHD:{create(){orbitCreated++;earlyDecodes=fake.pending.filter(im=>im.decodeRequested).length;return orbit;}},ZTUnfold:{create:()=>({prepare(){prepared++;},invalidate(){},dispose(){}})}};
  runInNewContext(source('render'),{window,document:{createElement:fakeCanvas},navigator:{deviceMemory:8},Image:fake.Image,fetch:async()=>({ok:false}),queueMicrotask,setTimeout,clearTimeout});
  const renderer=window.ZTAtmosphere.create(canvas,()=>{});
  renderer.resize(1440,900,2);
  return {...fake,renderer,canvas,flags:()=>({sealed,disposed,prepared,orbitDraws,orbitCreated,earlyDecodes})};
}
test('preparation previews loaded plates without an extra live GPU pass; playback retains it',async()=>{
  const s=setupRenderer(),ready=s.renderer.ready();
  try{
    s.renderer.preview();
    assert.equal(s.flags().orbitDraws,0);
    assert.equal(s.renderer.diagnostics().previewPlateQuality,0);
    await flush();
    s.complete('earth-west.webp');await flush();
    s.renderer.preview();
    assert.equal(s.renderer.diagnostics().previewPlateQuality,1);
    s.complete('earth-west-4k.webp');await flush();
    s.renderer.preview();
    assert.equal(s.renderer.diagnostics().previewPlateQuality,2);
    assert.equal(s.flags().orbitDraws,0);
    assert.equal(await ready,true);
    assert(Number.isFinite(s.renderer.diagnostics().preflightStages.ready));
    s.renderer.render(0,0,0,true);
    assert.equal(s.flags().orbitDraws,1,'the actual film still renders the native GPU Earth');
  } finally{s.renderer.dispose();}
});
test('bounded image decodes start before GPU context creation and preparation is shared',async()=>{
  const s=setupRenderer(),ready=s.renderer.ready();
  try{
    assert.equal(s.flags().orbitCreated,0);
    assert.equal(s.renderer.ready(),ready,'repeated callers share the same initialization');
    await new Promise(resolve=>setTimeout(resolve,5));
    assert.equal(s.flags().orbitCreated,1);
    assert.equal(s.flags().earlyDecodes,3,'existing three-slot queue already requested background decodes');
    assert.equal(s.canvas.width,2880);assert.equal(s.canvas.height,1800);
    s.complete('earth-west.webp');s.complete('earth-west-4k.webp');
    assert.equal(await ready,true);
  }finally{s.renderer.dispose();}
});
test('disposing during the startup yield cancels before creating GPU contexts',async()=>{
  const s=setupRenderer(),ready=s.renderer.ready();
  s.renderer.dispose();
  assert.equal(await ready,false);
  assert.equal(s.flags().orbitCreated,0);
});
test('image queue bounds in-flight decodes, promotes seeks, and retains native buffer resolution',async()=>{
  const s=setupRenderer(),ready=s.renderer.ready();
  try{
    await flush();
    assert.equal(s.pending.length,3);
    assert.equal(s.canvas.width,2880);assert.equal(s.canvas.height,1800);
    assert(s.started[0].endsWith('earth-west.webp'));
    assert(s.started[1].endsWith('earth-west-4k.webp'));
    assert.equal(s.renderer.canRender(19),false);
    s.complete('earth-west.webp');await flush();
    assert.equal(s.pending.length,3);
    assert(s.started.at(-1).endsWith('beijing-hero-cinema.webp'),'seek promotes the actual primary photograph for the target scene');
    s.complete('earth-west-4k.webp');await flush();
    assert.equal(await ready,true);
    assert.equal(s.flags().sealed,true);
    assert.equal(s.flags().prepared,1);
    s.complete('beijing-hero-cinema.webp');await flush();
    assert.equal(s.renderer.canRender(19),true);
    assert(s.pending.length<=3);
  } finally{s.renderer.dispose();}
  assert.equal(s.flags().disposed,true);
  assert(s.pending.every(im=>im.cancelled));
});
test('renderer backing preserves every finite positive native DPR without display or memory pixel budgets',()=>{
  const s=setupRenderer();
  try{
    for(const [width,height] of [[1440,900],[5120,2880]])for(const dpr of [.8,1.25,2,3,4]){
      s.renderer.resize(width,height,dpr);
      assert.equal(s.canvas.width,Math.round(width*dpr));
      assert.equal(s.canvas.height,Math.round(height*dpr));
    }
    for(const invalid of [undefined,null,0,-1,NaN,Infinity,'2']){
      s.renderer.resize(1440,900,invalid);
      assert.equal(s.canvas.width,1440);assert.equal(s.canvas.height,900);
    }
  }finally{s.renderer.dispose();}
});
test('a drawable regional base plate prevents optional HD requests from freezing the film',async()=>{
  const s=setupRenderer(),ready=s.renderer.ready();
  try{
    await flush();
    s.complete('earth-west.webp');await flush();
    s.complete('earth-west-4k.webp');await flush();
    assert.equal(await ready,true);
    assert.equal(s.renderer.canRender(1.5),false);
    // Complete queued work until the base regional image is decoded.
    while(!s.pending.some(im=>im.file.endsWith('/santiago-region.webp'))){s.complete();await flush();}
    s.complete('santiago-region.webp');await flush();
    assert.equal(s.renderer.canRender(1.5),true);
  } finally{s.renderer.dispose();}
});
function setupOrbit(dpr=2) {
  const fake=fakeImages(),uploads=[];
  const gl=new Proxy({
    MAX_TEXTURE_SIZE:1,NO_ERROR:0,
    getParameter:()=>16384,getShaderParameter:()=>true,getProgramParameter:()=>true,
    getError:()=>0,getExtension:()=>null,getAttribLocation:()=>0,
    texImage2D(...args){if(args.at(-1)?.file)uploads.push(args.at(-1).file);}
  },{get:(o,k)=>k in o?o[k]:typeof k==='string'&&k===k.toUpperCase()?2:()=>({})});
  const canvas={width:1,height:1,getContext:()=>gl,addEventListener(){}};
  const window={};
  runInNewContext(source('orbit'),{window,document:{createElement:()=>canvas},navigator:{deviceMemory:8},Image:fake.Image});
  const orbit=window.ZTOrbitHD.create();
  orbit.resize(1440,900,dpr);
  return {...fake,orbit,uploads};
}
test('16K-capable orbit uploads exactly one final surface before playback, never a second upgrade',async()=>{
  const s=setupOrbit(),ready=s.orbit.load();
  assert.equal(s.started.length,3);
  assert(s.started[0].endsWith('earth-day-16384.jpg'));
  while(s.pending.length)s.complete();
  assert.equal(await ready,true);
  s.orbit.seal();
  assert.equal(s.uploads.length,3);
  assert.equal(s.uploads.filter(x=>x.includes('earth-day')).length,1);
  assert.equal(s.orbit.isReady(),true);
  s.orbit.dispose();
});
test('expired preflight cannot upload late textures during a running film',async()=>{
  const s=setupOrbit(),ready=s.orbit.load();
  s.orbit.seal();
  while(s.pending.length)s.complete();
  assert.equal(await ready,false);
  assert.equal(s.uploads.length,0);
  assert.equal(s.orbit.isReady(),false);
  s.orbit.dispose();
});

test('8K is selected for a standard DPR1 display; native DPR2 retains the 16K source',async()=>{
  const s=setupOrbit(1),ready=s.orbit.load();
  assert(s.started[0].endsWith('earth-day-8192.webp'));
  while(s.pending.length)s.complete();
  assert.equal(await ready,true);
  assert.equal(s.uploads.length,3);
  s.orbit.dispose();
});
