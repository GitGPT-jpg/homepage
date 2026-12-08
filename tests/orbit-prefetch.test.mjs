import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const source=readFileSync(new URL('../assets/atmosphere/orbit.js',import.meta.url),'utf8');
const flush=()=>new Promise(resolve=>setImmediate(resolve));
const desktop={width:1440,height:900,ratio:2};

function setup({maximum=16384,deviceMemory=8,saveData=false,context=true}={}) {
  const images=[],events=[],uploads=[];
  let readyCalls=0;
  class Image {
    constructor(){this.naturalWidth=0;this.naturalHeight=0;this.finished=false;}
    set src(file){this.file=file;images.push(this);events.push(['request',file]);}
    decode(){
      events.push(['decode',this.file]);
      this.decodingPromise=new Promise((resolve,reject)=>{this.resolveDecode=resolve;this.rejectDecode=reject;});
      return this.decodingPromise;
    }
    removeAttribute(name){
      assert.equal(name,'src');this.cancelled=true;events.push(['release',this.file]);
      this.rejectDecode?.(new Error('cancelled image'));
    }
  }
  const gl=new Proxy({
    MAX_TEXTURE_SIZE:1,NO_ERROR:0,
    getParameter:()=>{events.push(['capability',maximum]);return maximum;},getShaderParameter:()=>true,getProgramParameter:()=>true,
    compileShader(){events.push(['compile']);},
    getError:()=>0,getExtension:()=>null,getAttribLocation:()=>0,
    texImage2D(...args){const image=args.at(-1);if(image?.file)uploads.push({file:image.file,width:image.naturalWidth,height:image.naturalHeight});}
  },{get:(object,key)=>key in object?object[key]:typeof key==='string'&&key===key.toUpperCase()?2:()=>({})});
  const canvas={width:1,height:1,addEventListener(){},getContext(){events.push(['context']);return context?gl:null;}};
  const window={};
  runInNewContext(source,{window,document:{createElement:()=>canvas},navigator:{deviceMemory,connection:{saveData}},Image});
  function complete(image,ok=true,decodeOk=true){
    image.finished=true;
    const size=Number(image.file.match(/(?:16384|8192|4096)/)?.[0])||4096;
    if(ok){image.naturalWidth=size;image.naturalHeight=size/2;image.onload?.();}
    else image.onerror?.();
    if(ok&&decodeOk)image.resolveDecode?.();else image.rejectDecode?.(new Error('image decode failed'));
  }
  async function completeAll(){
    for(;;){
      const pending=images.filter(image=>!image.finished&&!image.cancelled);
      if(!pending.length){await flush();if(!images.some(image=>!image.finished&&!image.cancelled))return;continue;}
      for(const image of pending)complete(image);
      await flush();
    }
  }
  function make(view=desktop){
    const pool=window.ZTOrbitHD.prefetch(view);
    const orbit=window.ZTOrbitHD.create(()=>readyCalls++,{prefetch:pool});
    orbit?.resize(view.width,view.height,view.ratio);
    return {pool,orbit};
  }
  return {api:window.ZTOrbitHD,images,events,uploads,complete,completeAll,make,readyCalls:()=>readyCalls};
}

test('prefetch starts scalar maps before context; the capability-qualified surface starts before compilation and is shared with load',async()=>{
  const s=setup(),{pool,orbit}=s.make();
  assert.equal(s.images.length,3);
  const contextAt=s.events.findIndex(([event])=>event==='context');
  assert.equal(s.events.slice(0,contextAt).filter(([event])=>event==='decode').length,2);
  assert(s.events.slice(0,contextAt).filter(([event])=>event==='request').every(([,file])=>!file.includes('earth-day')));
  const surfaceAt=s.events.findIndex(([event,file])=>event==='decode'&&file.endsWith('earth-day-16384.jpg'));
  assert(surfaceAt>s.events.findIndex(([event])=>event==='capability'));
  assert(surfaceAt<s.events.findIndex(([event])=>event==='compile'));
  const loading=orbit.load();
  assert.equal(orbit.load(),loading,'concurrent consumers share one preparation');
  assert.equal(s.images.length,3,'load reuses the three in-flight decoded images');
  await s.completeAll();
  assert.equal(await loading,true);
  assert.equal(s.uploads.length,3);
  assert.equal(s.readyCalls(),1);
  assert.deepEqual(s.uploads.map(image=>image.width),[16384,8192,8192]);
  const report=orbit.diagnostics().texturePreparation;
  assert.equal(report.maximum,16384);
  assert.deepEqual({...report.prefetch.viewport},desktop);
  assert.deepEqual(Array.from(report.uploads,image=>image.width),[16384,8192,8192]);
  assert(pool.diagnostics().sources.every(source=>source.state==='decoded'&&source.released));
  orbit.seal();assert.equal(orbit.isReady(),true);orbit.dispose();
});

for(const maximum of [8192,4096])test('actual '+maximum+' texture limit never requests 16K and uploads only original supported sources',async()=>{
  const s=setup({maximum}),{pool,orbit}=s.make();
  const speculative=s.images.slice(0,2);
  const loading=orbit.load();
  assert(s.images.every(image=>!image.file.includes('16384')),'no unsupported 16K request or decode');
  if(maximum===4096)assert(speculative.every(image=>image.cancelled));
  else assert(speculative.every(image=>!image.cancelled),'supported scalar requests are reused');
  await s.completeAll();
  assert.equal(await loading,true);
  assert.equal(s.uploads.length,3);
  assert(s.uploads.every(image=>image.width===maximum));
  assert.equal(s.uploads.filter(image=>image.file.includes('earth-day')).length,1);
  assert.equal(orbit.diagnostics().texturePreparation.maximum,maximum);
  if(maximum===4096)assert(pool.diagnostics().sources.some(source=>source.releaseReason==='unused'));
  orbit.dispose();
});

test('failed 16K image retains the original 8K fallback without uploading an intermediate surface',async()=>{
  const s=setup(),{orbit}=s.make(),loading=orbit.load();
  s.complete(s.images.find(image=>image.file.endsWith('earth-day-16384.jpg')),false);await flush();
  assert(s.images.at(-1).file.endsWith('earth-day-8192.webp'));
  await s.completeAll();
  assert.equal(await loading,true);
  assert.deepEqual(s.uploads.map(image=>image.width),[8192,8192,8192]);
  assert.equal(s.uploads.filter(image=>image.file.includes('earth-day')).length,1);
  assert(orbit.diagnostics().texturePreparation.selectedSources[0].endsWith('earth-day-8192.webp'));
  orbit.dispose();
});

test('a completed load remains usable when decode rejects, matching the original fallback behavior',async()=>{
  const s=setup(),{orbit}=s.make(),loading=orbit.load();
  for(const image of s.images)s.complete(image,true,false);
  assert.equal(await loading,true);
  assert.equal(s.uploads.length,3);assert.equal(s.images.length,3);
  orbit.dispose();
});

for(const action of ['seal','dispose'])test(action+' settles pending decodes and prevents late uploads, callbacks, and fallback requests',async()=>{
  const s=setup(),{pool,orbit}=s.make(),loading=orbit.load();
  const late=s.images.map(image=>({image,onload:image.onload,onerror:image.onerror}));
  orbit[action]();
  assert.equal(await loading,false);
  // Deliver callbacks captured before cancellation, as a late browser task may.
  for(const {image,onload,onerror} of late){image.naturalWidth=16384;image.naturalHeight=8192;onload?.();onerror?.();image.resolveDecode?.();}
  await flush();
  assert.equal(s.uploads.length,0);assert.equal(s.readyCalls(),0);
  assert.equal(s.images.length,3);assert(s.images.every(image=>image.cancelled));
  assert(pool.diagnostics().sources.every(source=>source.state==='cancelled'));
  assert.equal(await orbit.load(),false);
  if(action==='seal')orbit.dispose();
});

test('disposing a speculative pool before context creation settles all requests and handles cancellation rejection',async()=>{
  const s=setup(),pool=s.api.prefetch(desktop);
  const waits=s.images.map(image=>pool.request(image.file));
  pool.dispose();pool.dispose();
  assert.deepEqual(await Promise.all(waits),[null,null]);
  await flush();
  assert(s.images.every(image=>image.cancelled));
  assert.equal(s.events.filter(([event])=>event==='context').length,0);
  assert.equal(await pool.request('unused.webp'),null);assert.equal(s.images.length,2);
});

test('failed context creation releases speculative images without starting an upload',async()=>{
  const s=setup({context:false}),{pool,orbit}=s.make();
  assert.equal(orbit,null);assert.equal(pool.diagnostics().disposed,true);
  await flush();assert(s.images.every(image=>image.cancelled));assert.equal(s.uploads.length,0);
});

test('surface selection after capability detection respects saved viewport, native DPR, memory, and data saving inputs',()=>{
  for(const [options,view,wanted] of [
    [{},desktop,'16384.jpg'],[{}, {...desktop,ratio:1},'8192.webp'],
    [{},{width:390,height:844,ratio:3},'8192.webp'],[{deviceMemory:4},desktop,'8192.webp']
  ]){
    const s=setup(options),{pool,orbit}=s.make(view);
    assert(s.images.find(image=>image.file.includes('earth-day')).file.endsWith(wanted));
    assert.deepEqual({...pool.diagnostics().viewport},view);orbit.dispose();
  }
  const s=setup({saveData:true}),pool=s.api.prefetch(desktop);
  assert.equal(s.images.length,0);pool.dispose();
});

test('load rechecks the latest native resize and never uploads a replaced early surface',async()=>{
  const s=setup(),{orbit}=s.make({...desktop,ratio:1});
  const early=s.images.find(image=>image.file.endsWith('earth-day-8192.webp'));
  orbit.resize(desktop.width,desktop.height,desktop.ratio);
  const loading=orbit.load();
  assert(early.cancelled);
  assert(s.images.some(image=>image.file.endsWith('earth-day-16384.jpg')));
  await s.completeAll();assert.equal(await loading,true);
  assert.equal(s.uploads.length,3);
  assert.deepEqual(s.uploads.map(image=>image.width),[16384,8192,8192]);
  orbit.dispose();
});

test('creation without a prefetch pool waits for resize and load before requesting any texture',async()=>{
  const s=setup(),orbit=s.api.create();
  assert.equal(s.images.length,0);
  orbit.resize(desktop.width,desktop.height,desktop.ratio);
  const loading=orbit.load();
  assert.equal(s.images.length,3);
  await s.completeAll();assert.equal(await loading,true);
  assert.deepEqual(s.uploads.map(image=>image.width),[16384,8192,8192]);
  orbit.dispose();
});
