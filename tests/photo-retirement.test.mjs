import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const source=readFileSync(new URL('../assets/atmosphere/render.js',import.meta.url),'utf8');
const standard=JSON.parse(readFileSync(new URL('../assets/atmosphere/planes.json',import.meta.url),'utf8'));
const high=JSON.parse(readFileSync(new URL('../assets/atmosphere/hd/planes.json',import.meta.url),'utf8'));
const flush=()=>new Promise(resolve=>setImmediate(resolve));
const hero='hd/beijing-hero-cinema.webp';

function setup() {
  const pending=new Set(),started=[],sources=new Map(),drawn=[];
  let gpuReady=true;
  class Image {
    set src(url){
      this.file=url.replace('assets/atmosphere/','');
      this.naturalWidth=this.file===hero?5887:this.file.startsWith('hd/')?4096:1672;
      this.naturalHeight=this.file===hero?3790:this.file.startsWith('hd/')?2305:941;
      started.push(this.file);sources.set(this.file,this);pending.add(this);
    }
    decode(){return Promise.resolve();}
    removeAttribute(){this.cancelled=true;pending.delete(this);}
  }
  const context=new Proxy({globalAlpha:1,drawImage(image){drawn.push(image.file);},createLinearGradient:()=>({addColorStop(){}}),createRadialGradient:()=>({addColorStop(){}})}, {get:(object,key)=>key in object?object[key]:()=>{}});
  const fakeCanvas=()=>({width:1,height:1,getContext:()=>context});
  const orbit={load:async()=>true,isReady:()=>gpuReady,draw:()=>gpuReady,resize(){},seal(){},dispose(){}};
  const finale={prepare(){},invalidate(){},dispose(){},draw(ctx,t,w,h,o,image){drawn.push(image?.file);}};
  const window={location:{search:'?beijingScene=temple'},ZTOrbitHD:{create:()=>orbit},ZTUnfold:{create:()=>finale}};
  runInNewContext(source,{window,Image,document:{createElement:fakeCanvas},navigator:{deviceMemory:8},queueMicrotask,setTimeout,clearTimeout,
    fetch:async url=>({ok:true,json:async()=>url.includes('/hd/planes.json')?high:standard})});
  const canvas=fakeCanvas(),renderer=window.ZTAtmosphere.create(canvas,()=>{});
  renderer.resize(1440,900,2);
  const ready=renderer.ready();
  async function complete(file,ok=true){
    const image=[...pending].find(image=>image.file===file);
    assert(image,'expected pending '+file);
    pending.delete(image);if(ok)image.onload?.();else image.onerror?.();
    await flush();
    assert(pending.size<=3);
  }
  async function drain({hold=new Set(),fail=new Set()}={}){
    await flush();
    for(let image;(image=[...pending].find(image=>!hold.has(image.file)));)await complete(image.file,!fail.has(image.file));
    await ready;
  }
  function render(t){drawn.length=0;renderer.render(t,0,0,false);return [...drawn];}
  const retired=()=>new Set(renderer.diagnostics().retiredImages.map(image=>image.file));
  return {renderer,canvas,pending,started,sources,complete,drain,render,retired,loseContext(){gpuReady=false;}};
}

test('fully superseded plates release renderer ownership while all full-quality scene sources and native DPR remain usable',async()=>{
  const s=setup();
  try{
    await s.drain();
    const retired=s.retired();
    for(const file of ['earth-west.webp','earth-east.webp','santiago.webp','beijing.webp','andes.webp','hd/andes-hd.webp'])assert(retired.has(file),file);
    for(const city of ['santiago','beijing'])for(const level of ['region','460','88','17'])assert(retired.has(city+'-'+level+'.webp'));
    assert.equal(retired.size,14);
    assert(s.render(5.5).includes('hd/santiago-cinema.webp'));
    assert(s.render(10.7).includes('hd/andes-p3-hd.webp'));
    assert(s.render(19.5).includes(hero));
    assert(s.render(30.3).includes('hd/earth-east-4k.webp'),'the digital unfold retains the 4K Earth fallback');
    for(const image of s.renderer.diagnostics().retiredImages){
      assert.equal(image.rgbaBytes,image.width*image.height*4);
      assert.equal(s.sources.get(image.file).cancelled,undefined,'retirement must not clear a source still owned by a photo group');
    }
    s.loseContext();
    assert(s.render(.6).includes('hd/earth-west-4k.webp'),'context loss keeps the original 4K starting plate');
    assert(s.render(15).includes('hd/earth-east-4k.webp'),'context loss retains both 4K Earth endpoints');
    s.renderer.resize(390,844,3);await s.drain();
    assert(s.render(19.5).includes(hero),'orientation change selects the same native temple source');
    assert.equal(s.canvas.width,1170);assert.equal(s.canvas.height,2532);
    assert(s.retired().has('beijing-tall.webp'));
    for(const t of [.6,5.5,8.6,10.7,15,19.5,27.4,30.3,31.8])assert.equal(s.renderer.canRender(t),true);
    assert.equal(s.renderer.duration,32.6);
    assert.equal(new Set(s.started).size,s.started.length,'completed loads remain deduplicated after retirement and resize');
  }finally{s.renderer.dispose();}
});

test('late low-resolution completions cannot reinsert Earth or regional sources after their HD replacements finish first',async()=>{
  const s=setup();
  try{
    await flush();await s.complete('hd/earth-west-4k.webp');
    assert(!s.retired().has('earth-west.webp'));
    await s.complete('earth-west.webp');assert(s.retired().has('earth-west.webp'));
    const low='santiago-region.webp';
    await s.drain({hold:new Set([low])});
    assert(s.sources.has('hd/santiago-region-hd.webp'));
    assert(!s.retired().has(low));
    const before=s.renderer.diagnostics().decodedImages;
    await s.complete(low);
    assert(s.retired().has(low));assert.equal(s.renderer.diagnostics().decodedImages,before);
    const drawn=s.render(2.2);assert(drawn.includes('hd/santiago-region-hd.webp'));assert(!drawn.includes(low));
    assert.equal(new Set(s.started).size,s.started.length);
  }finally{s.renderer.dispose();}
});

test('failed higher-quality resources keep complete base and depth-plane fallbacks drawable',async()=>{
  const s=setup();
  try{
    await s.drain({fail:new Set(['hd/earth-west-4k.webp','hd/earth-east-4k.webp','hd/santiago-cinema.webp',hero,'hd/andes-p1-hd.webp','hd/santiago-p1-hd.webp'])});
    const retired=s.retired();
    for(const file of ['earth-west.webp','earth-east.webp','santiago.webp','beijing.webp','andes.webp','hd/andes-hd.webp'])assert(!retired.has(file),file+' must survive its replacement failure');
    s.loseContext();assert(s.render(.6).includes('earth-west.webp'));
    assert(s.render(5.5).includes('santiago-p2.webp'));
    assert(s.render(10.7).includes('andes-p3.webp'));
    assert(s.render(19.5).includes('beijing-p2.webp'));
    assert(s.render(30.3).includes('earth-east.webp'));
    assert.equal(s.renderer.canRender(19.5),true);
  }finally{s.renderer.dispose();}
});

test('a cinema fallback locked before the photograph arrives survives until resize actually selects the photograph',async()=>{
  const s=setup();
  try{
    const cinema='hd/santiago-cinema.webp';
    await s.drain({hold:new Set([cinema])});
    assert(s.render(5.5).includes('santiago.webp'));
    await s.complete(cinema);
    assert(!s.retired().has('santiago.webp'),'a locked null cinema still uses the base photograph');
    assert(s.render(5.5).includes('santiago.webp'),'late cinema arrival must not change a locked shot');
    s.renderer.resize(1440,901,2);
    assert(s.retired().has('santiago.webp'));
    assert(s.render(5.5).includes(cinema));
    assert.equal(s.started.filter(file=>file==='santiago.webp').length,1);
  }finally{s.renderer.dispose();}
});

test('Andes flat images remain until every HD plane is available, then reverse seeks use the complete HD plane set',async()=>{
  const s=setup();
  try{
    const last='hd/andes-p3-hd.webp';
    await s.drain({hold:new Set([last])});
    assert(s.render(10.7).includes('hd/andes-hd.webp'));
    assert(!s.retired().has('andes.webp'));assert(!s.retired().has('hd/andes-hd.webp'));
    await s.complete(last);
    assert(s.retired().has('andes.webp'));assert(s.retired().has('hd/andes-hd.webp'));
    s.render(19.5);const back=s.render(10.7);
    for(const plane of high.andes.planes)assert(back.includes('hd/'+plane.file));
    assert(!back.includes('hd/andes-hd.webp'));
  }finally{s.renderer.dispose();}
});
