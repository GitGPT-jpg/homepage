import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash,webcrypto} from 'node:crypto';
import {runInNewContext} from 'node:vm';
import {mapFixture,coordinateBytes,recordingContext,NullPath} from './helpers/canonical53-map-fixture.mjs';
import {readCanonicalPointIdentity,canonicalSourceIssues} from '../build/native-rendering-contract.mjs';

const original=readFileSync(new URL('./fixtures/canonical-reference39-geography.bin',import.meta.url));
const provenance=JSON.parse(readFileSync(new URL('./fixtures/canonical-reference39-provenance.json',import.meta.url)));
const shaderRecord=JSON.parse(readFileSync(new URL('./fixtures/canonical39-recorded-shader-hashes.json',import.meta.url)));
const pointsCode=readFileSync(new URL('../assets/atmosphere/points.js',import.meta.url),'utf8');
const unfoldCode=readFileSync(new URL('../assets/atmosphere/unfold.js',import.meta.url),'utf8');
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const plain=value=>JSON.parse(JSON.stringify(value));

test('recorded original39 geographic bytes retain their independent source identity',()=>{
  assert.equal(original.length,196632);
  assert.equal(sha(original),'513413e071477ad4f36a1826f22fd367ae9468926032c1271fe61b18348d081a');
  assert.equal(provenance.sha256,sha(original));
  assert.match(provenance.member,/reference-legacy\/deferred-01-t31_80-geography\.bin$/);
});

test('default geography is all original24579 points in identical order across native viewports',async()=>{
  for(const [width,height,dpr] of [[1280,720,1],[1440,900,2],[390,844,3],[5120,2880,4]]){
    const f=mapFixture(width,height,dpr),data=f.map.dots(true);
    assert.equal(f.map.pointPolicy().canonical,true);
    assert.equal(data.n,24579);assert.equal(data.canonicalCount,24579);
    assert.equal(data.geographyHash,'fnv1a32:6f5b9188');
    assert.deepEqual(coordinateBytes(data),original);
    assert(data.id.every((id,i)=>id===i));
    assert.equal(f.base.width,Math.round(width*dpr));assert.equal(f.base.height,Math.round(height*dpr));
    assert.equal(f.fx.width,f.base.width);assert.equal(f.fx.height,f.base.height);
    assert(data.mapAlpha.every(Number.isFinite));assert(data.mapWarm.every(v=>v===0||v===1));
    const identity=await runInNewContext('('+readCanonicalPointIdentity.toString()+')()',{window:f.window,crypto:webcrypto});
    assert.deepEqual(canonicalSourceIssues(identity),[]);
  }
});

test('resize and interactive zoom keep original identities and invalidate the projection only',()=>{
  const f=mapFixture(),first=f.map.dots(true);let changed=0;
  const unsubscribe=f.map.onPointChange(()=>changed++);
  f.advance(120000);f.resize(390,844,3,0,173);
  const phone=f.map.dots(true);
  assert(changed>0);assert(phone.revision>first.revision);
  assert.deepEqual(coordinateBytes(phone),original);
  assert.equal(phone.epoch,first.epoch,'opening retains its prepared light epoch');
  assert.deepEqual(plain(phone.rect),{left:0,top:173,width:390,height:844});
  f.resize(1440,900,2);f.map.flyTo('beijing',{jump:true});
  const zoom=f.map.dots(true),visible=f.map.dots();
  assert.deepEqual(coordinateBytes(zoom),original);
  assert.equal(zoom.n,24579);assert(visible.extraVisibleCount>0,'zoom adds detail without replacing the shared base');
  const before=changed;unsubscribe();f.resize(1200,800,1.25);assert.equal(changed,before);
  f.map.finishOpening();const live=f.map.dots(true);assert(live.epoch>first.epoch);
});

test('native map backing accepts finite positive fractional and high DPR without a cap',()=>{
  const f=mapFixture(1440,900,.8);
  for(const dpr of [.8,1.25,2,3,4]){f.resize(1440,900,dpr);assert.equal(f.base.width,Math.round(1440*dpr));assert.equal(f.base.height,Math.round(900*dpr));}
  for(const dpr of [NaN,Infinity,-1,0,undefined]){f.resize(1440,900,dpr);assert.equal(f.base.width,1440);assert.equal(f.base.height,900);}
});

test('only explicit canonicalPoints=0 selects the diagnostic legacy sampler',()=>{
  for(const query of ['','?canonicalPoints=1','?canonicalPoints=00','?other=0&canonicalPoints=1'])assert.equal(mapFixture(390,844,3,query).map.pointPolicy().canonical,true);
  const f=mapFixture(390,844,3,'?flightProfile=1&canonicalPoints=0');
  assert.equal(f.map.pointPolicy().canonical,false);
  assert.notEqual(f.map.dots(true).n,24579);
});

function pointGpu(canonical){
  const uploads=[],draws=[],shaders=[],deletions=[],attributes={},events={};
  const canvas={style:{},width:1,height:1,attributes,hidden:true,setAttribute(k,v){attributes[k]=v;},addEventListener(k,v){events[k]=v;},remove(){deletions.push('canvas');}};
  const gl=new Proxy({VERTEX_SHADER:1,FRAGMENT_SHADER:2,COMPILE_STATUS:3,LINK_STATUS:4,ARRAY_BUFFER:5,FLOAT:6,STATIC_DRAW:7,NO_ERROR:0,POINTS:8,
    createShader:type=>({type}),shaderSource(shader,source){shaders.push({type:shader.type,source});},getShaderParameter:()=>true,getProgramParameter:()=>true,
    createProgram:()=>({}),createBuffer:()=>({}),createVertexArray:()=>({}),getAttribLocation:(_,name)=>name==='geo'?0:1,getUniformLocation:(_,name)=>name,
    bufferData(_,values){uploads.push(Float32Array.from(values));},drawArrays(...args){draws.push(args);},getError:()=>0,isContextLost:()=>false,
    deleteShader(){},deleteVertexArray(){deletions.push('vao');},deleteBuffer(){deletions.push('buffer');},deleteProgram(){deletions.push('program');},
    getExtension:name=>name==='WEBGL_lose_context'?{loseContext(){deletions.push('context');}}:null},
    {get:(o,k)=>k in o?o[k]:()=>{}});
  canvas.getContext=()=>gl;
  const window={};runInNewContext(pointsCode,{window,document:{createElement:()=>canvas}});
  const renderer=window.ZTPoints.create({canonical});
  return {renderer,canvas,uploads,draws,shaders,deletions,events};
}

test('canonical and diagnostic legacy shader strings are the exact frozen programs',()=>{
  for(const canonical of [false,true]){
    const f=pointGpu(canonical),names=canonical?['canonicalVertex','canonicalFragment']:['vertex','fragment'];
    assert.equal(f.shaders.length,2);
    f.shaders.forEach(({source},i)=>{assert.equal(Buffer.byteLength(source),shaderRecord.shaders[names[i]].bytes);assert.equal(sha(source),shaderRecord.shaders[names[i]].sha256);});
    f.renderer.dispose();
  }
});

test('actual point uploader and draw submit every original vertex and retain the native surface',async()=>{
  const f=pointGpu(true),map=mapFixture(390,844,3),data=map.map.dots(true),geo=map.window.ZT.geo;
  const points=Array.from({length:data.n},(_,i)=>{const latitude=geo.millerLat(data.wy[i])*Math.PI/180;return {lonRad:data.wx[i]*Math.PI/180,sinLat:Math.sin(latitude),cosLat:Math.cos(latitude),y:data.wy[i],r:data.r[i],mapAlpha:data.mapAlpha[i],mapWarm:data.mapWarm[i]};});
  assert.equal(f.renderer.prepare(points),true);assert.equal(f.uploads.length,1);assert.equal(f.uploads[0].length,24579*7);
  for(let i=0;i<24579;i++){assert.equal(f.uploads[0][i*7],Math.fround(data.wx[i]*Math.PI/180));assert.equal(f.uploads[0][i*7+3],data.wy[i]);assert.equal(f.uploads[0][i*7+5],data.mapAlpha[i]);assert.equal(f.uploads[0][i*7+6],data.mapWarm[i]);}
  const host={insertBefore(){}};assert(f.renderer.mount({parentNode:host}));assert.equal(f.canvas.attributes['data-flight-layer'],'points');
  const frame={w:390,h:844,pixelWidth:1170,pixelHeight:2532,cx:195,cy:413.56,radius:168.48,lonRad:0,sinLatitude:0,cosLatitude:1,unfold:1,centreX:195,R:200,mapY:420,mapK:2,mapRect:{left:0,top:173,width:390,height:498},flattenVisibility:1,sphereDot:1,direct:true,alpha:1};
  await f.renderer.prewarm({...frame,direct:false,alpha:0});
  assert.equal(f.renderer.diagnostics().warmups,1);assert.equal(f.renderer.diagnostics().directPointFrames,0);assert.equal(f.renderer.diagnostics().pointCopyFrames,0);
  f.renderer.beginFrame();assert(f.renderer.draw({},frame));f.renderer.endFrame();
  assert.deepEqual(f.draws,[[8,0,24579],[8,0,24579]]);assert.equal(f.renderer.diagnostics().pointBufferCount,24579);assert.equal(f.renderer.diagnostics().directPointFrames,1);assert.equal(f.canvas.width,1170);assert.equal(f.canvas.height,2532);assert.equal(f.canvas.hidden,false);
  const bad=points.slice();bad[0]={...bad[0],mapAlpha:NaN};assert.equal(f.renderer.prepare(bad),false);assert.equal(f.uploads.length,1);
  f.renderer.dispose();f.renderer.dispose();assert.deepEqual(f.deletions,['canvas','vao','buffer','program','context']);assert.equal(f.canvas.width,1);assert.equal(f.canvas.height,1);assert.equal(f.renderer.diagnostics().pointBufferCount,0);
});

test('borrowed opaque handoff reuses its original surface, restores generations, and unsubscribes on disposal',()=>{
  const f=mapFixture(),canvas={width:2880,height:1800},main=recordingContext(canvas),borrowed={width:2880,height:1800};
  const target=recordingContext(borrowed);borrowed.getContext=()=>target;
  let generation=0,changes=0,prepared=[],draws=[],disposed=0,creates=0;
  const originalNotify=f.map.onPointChange;let listeners=0;
  f.map.onPointChange=cb=>{listeners++;const stop=originalNotify(cb);return()=>{listeners--;stop();};};
  f.window.ZTPoints={create(options){assert.equal(options.canonical,true);return {prepare(points){prepared.push(points);return true;},draw(_,params){draws.push(params);return true;},dispose(){disposed++;}};}};
  const document={...f.document,createElement(){creates++;throw new Error('handoff must not allocate another canvas');}};
  runInNewContext(unfoldCode,{window:f.window,document,Path2D:NullPath});
  const renderer=f.window.ZTUnfold.create(()=>changes++,{handoffCanvas:borrowed,handoffGeneration:()=>generation});
  const draw=(t,w=1440,h=900)=>renderer.draw(main,t,w,h,null,null,true);
  draw(30.3);assert.equal(prepared[0].length,24579);assert.equal(prepared[0][0].id,0);assert.equal(prepared[0].at(-1).id,24578);
  assert.equal(renderer.diagnostics().handoff.builds,1);assert.equal(target.calls[0].name,'fillRect');assert.equal(target.calls[0].fillStyle,'#04070d');assert.equal(target.calls[0].alpha,1);assert.equal(target.calls[1].args[0],f.base);
  draw(31.8);assert.equal(renderer.diagnostics().handoff.builds,1);
  draw(32.2);assert.equal(draws.at(-1).alpha,1,'opaque target attenuates the complete point/wire endpoint exactly once');
  const finalBlit=main.calls.filter(c=>c.name==='drawImage').at(-1);assert.equal(finalBlit.args[0],borrowed);assert(Math.abs(finalBlit.alpha-.5)<1e-12);
  generation++;draw(30);assert.equal(renderer.diagnostics().handoff.builds,2);
  f.resize(390,844,3);canvas.width=borrowed.width=1170;canvas.height=borrowed.height=2532;generation++;draw(31.8,390,844);
  assert(changes>0);assert.equal(prepared.length,2);assert.equal(prepared[1].length,24579);assert.equal(draws.at(-1).pixelWidth,1170);assert.equal(draws.at(-1).pixelHeight,2532);
  assert.equal(renderer.diagnostics().handoff.additionalExplicitCanvasBackingBytes,0);assert.equal(renderer.diagnostics().handoff.fallbackFrames,0);assert.equal(creates,0);
  borrowed.width--;draw(32.6,390,844);
  assert.equal(renderer.diagnostics().handoff.status,'invalid-borrowed-backing');assert.equal(renderer.diagnostics().handoff.fallbackFrames,1);assert.equal(main.calls.at(-1).args[0],f.base);
  borrowed.width++;
  assert.equal(listeners,1);renderer.dispose();assert.equal(listeners,0);assert.equal(disposed,1);assert.equal(borrowed.width,1170);assert.equal(borrowed.height,2532);
});
