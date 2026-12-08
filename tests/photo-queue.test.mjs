import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const source=readFileSync(new URL('../assets/atmosphere/render.js',import.meta.url),'utf8');
const standard=JSON.parse(readFileSync(new URL('../assets/atmosphere/planes.json',import.meta.url),'utf8'));
const high=JSON.parse(readFileSync(new URL('../assets/atmosphere/hd/planes.json',import.meta.url),'utf8'));
const flush=()=>new Promise(resolve=>setImmediate(resolve));
const hero='hd/beijing-hero-cinema.webp';
const regional=city=>['region','460','88','17'].flatMap(level=>[city+'-'+level+'.webp','hd/'+city+'-'+level+'-hd.webp']);

function setup({width=1440,height=900,ratio=2}={}) {
  const pending=new Set(),started=[],readMetadata=[];
  let peak=0;
  class Image {
    set src(url){
      this.file=url.replace('assets/atmosphere/','');
      this.naturalWidth=this.file===hero?5887:4096;
      this.naturalHeight=this.file===hero?3790:2305;
      started.push(this.file);pending.add(this);peak=Math.max(peak,pending.size);
    }
    decode(){return Promise.resolve();}
    removeAttribute(){this.cancelled=true;pending.delete(this);}
  }
  const context=new Proxy({}, {get:(object,key)=>key in object?object[key]:()=>{}});
  const fakeCanvas=()=>({width:1,height:1,getContext:()=>context});
  const orbit={load:async()=>true,isReady:()=>true,resize(){},seal(){},dispose(){}};
  const window={ZTOrbitHD:{create:()=>orbit},ZTUnfold:{create:()=>({prepare(){},invalidate(){},dispose(){}})}};
  runInNewContext(source,{window,Image,document:{createElement:fakeCanvas},navigator:{deviceMemory:8},queueMicrotask,setTimeout,clearTimeout,
    fetch:async url=>{
      const hd=url.includes('/hd/planes.json');readMetadata.push(hd?'high':'standard');
      return {ok:true,json:async()=>hd?high:standard};
    }
  });
  const canvas=fakeCanvas(),renderer=window.ZTAtmosphere.create(canvas,()=>{});
  renderer.resize(width,height,ratio);
  const ready=renderer.ready();
  async function complete(file,repeat=false){
    const image=[...pending].find(image=>!file||image.file===file);
    assert(image,'expected pending '+file);
    pending.delete(image);
    const loaded=image.onload;loaded?.();if(repeat)loaded?.();
    await flush();
    assert(pending.size<=3,'completion must free exactly one decode slot');
  }
  async function drain(){while(pending.size)await complete();await ready;}
  return {renderer,ready,canvas,pending,started,readMetadata,complete,drain,peak:()=>peak};
}

for(const [name,view,base] of [
  ['desktop',{width:1440,height:900,ratio:2},'beijing.webp'],
  ['mobile',{width:390,height:844,ratio:3},'beijing-tall.webp']
])test(name+' queues the original temple after all arrival and Andes assets, before Beijing regional maps, without promoting its base',async()=>{
  const s=setup(view);
  try{
    await flush();
    assert.deepEqual(s.started,['earth-west.webp','hd/earth-west-4k.webp','hd/santiago-cinema.webp']);
    assert.deepEqual(s.readMetadata,['standard','high'],'exercise the real standard and HD plane manifests');
    await s.drain();
    const heroAt=s.started.indexOf(hero);
    assert(heroAt>=0);
    const arrival=['earth-west.webp','hd/earth-west-4k.webp','hd/santiago-cinema.webp','santiago.webp','mist.webp',...regional('santiago')];
    const andes=['andes.webp','hd/'+high.andes.file,...high.andes.planes.map(plane=>'hd/'+plane.file)];
    for(const file of [...arrival,...andes]){
      const at=s.started.indexOf(file);
      assert(at>=0&&at<heroAt,file+' must be dispatched before the temple hero');
    }
    for(const file of regional('beijing')){
      const at=s.started.indexOf(file);
      assert(at>heroAt,file+' must be dispatched after the temple hero');
      assert(at<s.started.indexOf(base),base+' remains behind every Beijing regional map');
    }
    assert.equal(s.started.filter(file=>file===hero).length,1,'manifest completion reuses the original hero job');
    assert.equal(new Set(s.started).size,s.started.length,'reprioritizing must not duplicate image requests');
    assert.equal(s.peak(),3);
    assert.equal(s.canvas.width,Math.round(view.width*view.ratio));
    assert.equal(s.canvas.height,Math.round(view.height*view.ratio));
    assert.equal(s.renderer.canRender(19.5),true);
  }finally{s.renderer.dispose();}
});

test('an explicit Beijing seek still promotes the original hero into the next free slot with bounded, idempotent completion',async()=>{
  const s=setup();
  try{
    await flush();
    assert.equal(s.renderer.canRender(19.5),false);
    assert.equal(s.renderer.canRender(19.5),false);
    await s.complete('earth-west.webp');
    assert.equal(s.started.at(-1),hero,'seek outranks the normal preparation ordering');
    assert.equal(s.pending.size,3);
    await s.complete(hero,true);
    assert.equal(s.renderer.canRender(19.5),true);
    await s.drain();
    assert.equal(s.started.filter(file=>file===hero).length,1);
    assert.equal(new Set(s.started).size,s.started.length);
    assert.equal(s.peak(),3);
  }finally{s.renderer.dispose();}
});

test('disposing a reprioritized queue cancels pending work and late completion cannot start the promoted hero',async()=>{
  const s=setup();
  await flush();s.renderer.canRender(19.5);
  const late=[...s.pending].map(image=>({image,loaded:image.onload,failed:image.onerror}));
  const count=s.started.length;
  s.renderer.dispose();
  for(const {loaded,failed} of late){loaded?.();failed?.();}
  assert.equal(await s.ready,false);
  await flush();
  assert(late.every(({image})=>image.cancelled));
  assert.equal(s.started.length,count);
  assert.equal(s.pending.size,0);
  assert.equal(s.peak(),3);
});
