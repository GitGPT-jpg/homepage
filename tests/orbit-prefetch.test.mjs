import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const source=readFileSync(new URL('../assets/atmosphere/orbit.js',import.meta.url),'utf8');
const flush=()=>new Promise(resolve=>setImmediate(resolve));
const desktop={width:1440,height:900,ratio:2};

function setup({maximum=16384,deviceMemory=8,saveData=false,context=true,fault=null}={}) {
  const images=[],events=[],uploads=[],textures=[],samplers=[],mipmaps=[],programs=[],listeners={};
  let readyCalls=0,activeUnit=0,activeProgram=null,pendingError=0,ticks=0;
  const bound=new Map();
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
    MAX_TEXTURE_SIZE:1,NO_ERROR:0,TEXTURE0:100,RGB8:20,R8:21,RGB:22,RED:23,UNSIGNED_BYTE:24,
    getParameter:()=>{events.push(['capability',maximum]);return maximum;},getShaderParameter:()=>true,getProgramParameter:()=>true,
    compileShader(){events.push(['compile']);},
    getError(){const error=pendingError;pendingError=0;return error;},getExtension:()=>null,getAttribLocation:()=>0,
    createProgram(){const program={};programs.push(program);return program;},
    useProgram(program){activeProgram=program;},
    getUniformLocation(program,name){return {program,name};},
    uniform1i(location,unit){
      assert.equal(activeProgram,location.program,'sampler write targets its linked program');
      if(bound.get(activeUnit)?.file)samplers.push({name:location.name,unit,program:location.program});
    },
    createTexture(){const texture={deleted:false,deletions:0};textures.push(texture);return texture;},
    activeTexture(unit){activeUnit=unit-100;},
    bindTexture(_target,texture){bound.set(activeUnit,texture);},
    deleteTexture(texture){texture.deleted=true;texture.deletions++;},
    texImage2D(...args){
      const image=args.at(-1);if(!image?.file)return;
      const texture=bound.get(activeUnit);texture.file=image.file;texture.unit=activeUnit;
      uploads.push({file:image.file,width:image.naturalWidth,height:image.naturalHeight,unit:activeUnit,internal:args[2],format:args[3],type:args[4]});
      if(fault?.unit===activeUnit){
        if(fault.mode==='throw')throw Error('upload failed');
        if(fault.mode==='error'||(fault.mode==='r8-reject'&&args[2]===21))pendingError=1285;
      }
    },
    generateMipmap(){if(fault?.unit===activeUnit&&fault.mode==='mipmap-throw')throw Error('mipmap failed');mipmaps.push(activeUnit);}
  },{get:(object,key)=>key in object?object[key]:typeof key==='string'&&key===key.toUpperCase()?2:()=>({})});
  const canvas={width:1,height:1,addEventListener(name,callback){listeners[name]=callback;},getContext(){events.push(['context']);return context?gl:null;}};
  const window={performance:{now:()=>ticks++}};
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
  return {api:window.ZTOrbitHD,images,events,uploads,textures,samplers,mipmaps,programs,complete,completeAll,make,readyCalls:()=>readyCalls,
    loseContext:()=>listeners.webglcontextlost({preventDefault(){}})};
}
const widthsByUnit=uploads=>uploads.slice().sort((a,b)=>a.unit-b.unit).map(image=>image.width);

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
  assert.deepEqual(widthsByUnit(s.uploads),[16384,8192,8192]);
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
  assert.deepEqual(widthsByUnit(s.uploads),[8192,8192,8192]);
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
  assert.deepEqual(widthsByUnit(s.uploads),[16384,8192,8192]);
  orbit.dispose();
});

test('creation without a prefetch pool waits for resize and load before requesting any texture',async()=>{
  const s=setup(),orbit=s.api.create();
  assert.equal(s.images.length,0);
  orbit.resize(desktop.width,desktop.height,desktop.ratio);
  const loading=orbit.load();
  assert.equal(s.images.length,3);
  await s.completeAll();assert.equal(await loading,true);
  assert.deepEqual(widthsByUnit(s.uploads),[16384,8192,8192]);
  orbit.dispose();
});

test('independently decoded sources upload in order 2,0,1; visibility waits for all three exact native units',async()=>{
  const s=setup(),{orbit}=s.make(),loading=orbit.load();
  for(const [index,part] of ['earth-lights','earth-day','earth-clouds'].entries()){
    s.complete(s.images.find(image=>image.file.includes(part)));await flush();
    assert.equal(s.uploads.length,index+1,'ready sources never wait for an unrelated decode');
    assert.equal(orbit.isReady(),index===2);assert.equal(s.readyCalls(),index===2?1:0);
    assert.equal(orbit.load(),loading,'outstanding and finished consumers share preparation');
  }
  assert.equal(await loading,true);
  assert.deepEqual(s.uploads.map(image=>image.unit),[2,0,1]);
  assert.deepEqual(s.uploads.map(({unit,internal,format,type,width})=>({unit,internal,format,type,width})),[
    {unit:2,internal:21,format:23,type:24,width:8192},
    {unit:0,internal:20,format:22,type:24,width:16384},
    {unit:1,internal:21,format:23,type:24,width:8192}
  ]);
  assert.deepEqual(s.mipmaps,[2,0,1],'each complete native source retains mipmap generation');
  assert.deepEqual(s.samplers.map(({name,unit})=>({name,unit})),[
    {name:'lightMap',unit:2},{name:'surfaceMap',unit:0},{name:'cloudMap',unit:1}
  ]);
  assert(s.samplers.every(sampler=>sampler.program===s.programs[0]));
  const report=orbit.diagnostics().texturePreparation;
  for(const upload of report.uploads){
    const decoded=report.prefetch.sources.find(source=>source.file===upload.file);
    assert(upload.startedMs>=decoded.completedMs);assert(upload.completedMs>=upload.startedMs);
  }
  assert(report.uploads[2].completedMs<report.uploads[0].startedMs);
  assert(report.uploads[0].completedMs<report.uploads[1].startedMs);
  orbit.seal();assert.equal(orbit.isReady(),true);
  assert(s.textures.filter(texture=>texture.file).every(texture=>!texture.deleted),'sealing a complete set preserves playback textures');
  orbit.dispose();assert(s.textures.every(texture=>texture.deleted));
});

for(const action of ['seal','dispose','context-loss'])test(action+' releases a partial native texture set and prevents late decodes from uploading',async()=>{
  const s=setup(),{orbit}=s.make(),loading=orbit.load();
  const late=s.images.map(image=>({image,onload:image.onload,onerror:image.onerror}));
  s.complete(s.images.find(image=>image.file.includes('earth-lights')));await flush();
  assert.equal(s.uploads.length,1);assert.equal(orbit.isReady(),false);assert.equal(s.readyCalls(),0);
  if(action==='context-loss')s.loseContext();else orbit[action]();
  const notifications=s.readyCalls();
  assert.equal(await loading,false);
  assert(s.textures.filter(texture=>texture.file).every(texture=>texture.deleted&&texture.deletions===1));
  for(const {image,onload,onerror} of late){image.naturalWidth=16384;image.naturalHeight=8192;onload?.();onerror?.();image.resolveDecode?.();}
  await flush();
  assert.equal(s.uploads.length,1);assert.equal(s.readyCalls(),notifications);
  assert.equal(orbit.isReady(),false);assert.equal(await orbit.load(),false);
  assert.equal(s.images.length,3,'cancellation never starts a fallback request');
  if(action!=='dispose')orbit.dispose();
});

for(const mode of ['error','throw','mipmap-throw'])test('a '+mode+' during upload releases earlier and failed textures without signaling readiness',async()=>{
  const s=setup({fault:{unit:0,mode}}),{orbit}=s.make(),loading=orbit.load();
  s.complete(s.images.find(image=>image.file.includes('earth-lights')));await flush();
  s.complete(s.images.find(image=>image.file.includes('earth-day')));await flush();
  assert.equal(await loading,false);assert.equal(orbit.isReady(),false);assert.equal(s.readyCalls(),0);
  assert.equal(s.uploads.length,2);
  assert(s.textures.filter(texture=>texture.file).every(texture=>texture.deleted&&texture.deletions===1));
  assert(s.images.find(image=>image.file.includes('earth-clouds')).cancelled);
  assert.equal(orbit.load(),loading);orbit.dispose();
});

test('a failed image after another source uploaded cancels the remaining set and deletes the partial texture',async()=>{
  const s=setup(),{orbit}=s.make(),loading=orbit.load();
  s.complete(s.images.find(image=>image.file.includes('earth-lights')));await flush();
  s.complete(s.images.find(image=>image.file.includes('earth-clouds')),false);await flush();
  assert.equal(await loading,false);assert.equal(s.readyCalls(),0);
  assert.equal(s.uploads.length,1);
  assert(s.textures.filter(texture=>texture.file).every(texture=>texture.deleted));
  assert.equal(s.images.length,3,'cancelled 16K decode must not request its fallback');orbit.dispose();
});

test('16K image failure can resolve its original 8K fallback after an independent scalar upload',async()=>{
  const s=setup(),{orbit}=s.make(),loading=orbit.load();
  s.complete(s.images.find(image=>image.file.includes('earth-lights')));await flush();
  s.complete(s.images.find(image=>image.file.endsWith('16384.jpg')),false);await flush();
  assert.equal(s.uploads.length,1);assert.equal(orbit.isReady(),false);
  s.complete(s.images.find(image=>image.file.endsWith('earth-day-8192.webp')));await flush();
  assert.equal(s.uploads.length,2);assert.equal(s.readyCalls(),0);
  s.complete(s.images.find(image=>image.file.includes('earth-clouds')));await flush();
  assert.equal(await loading,true);assert.equal(s.readyCalls(),1);
  assert.deepEqual(s.uploads.map(image=>image.unit),[2,0,1]);
  assert.deepEqual(widthsByUnit(s.uploads),[8192,8192,8192]);
  assert.equal(s.uploads.filter(image=>image.file.includes('earth-day')).length,1);
  assert(!s.uploads.some(image=>image.file.includes('16384')));orbit.dispose();
});

test('R8 conversion fallback still targets its own unit when scalars decode before the surface',async()=>{
  const s=setup({fault:{unit:2,mode:'r8-reject'}}),{orbit}=s.make(),loading=orbit.load();
  s.complete(s.images.find(image=>image.file.includes('earth-lights')));await flush();
  assert.deepEqual(s.uploads.map(({unit,internal,format})=>({unit,internal,format})),[
    {unit:2,internal:21,format:23},{unit:2,internal:20,format:22}
  ]);
  await s.completeAll();assert.equal(await loading,true);assert.equal(s.readyCalls(),1);
  assert.equal(s.samplers.find(sampler=>sampler.name==='lightMap').unit,2);orbit.dispose();
});
