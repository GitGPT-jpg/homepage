// Pure Node input recorder. Evaluates byte-exact parent scripts; it never
// launches a browser, decodes an image, or creates a real drawing surface.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {runInNewContext} from 'node:vm';

export const PARENT_SHA='f6036800d7db87f649fc7bcedfebfe82d4d1dbac';
export const VIEWPORT=Object.freeze({width:1280,height:720,dpr:1});
export const OBSERVED_TIMES=Object.freeze([
  7.783300000000005,8.033300000000004,8.633300000000004,9.4333,
  10.766699999999997,11.999999999999998,12.049999999999999,
  12.999899999999998,13.849799999999998,14.099799999999998
]);
export const CASES=Object.freeze([
  ...OBSERVED_TIMES.map((t,index)=>Object.freeze({id:String(index+1).padStart(2,'0'),kind:'observed54-submitted-time',t,pointerX:0,pointerY:0,moving:true})),
  Object.freeze({id:'11-pointer-positive',kind:'diagnostic-control',t:10.766699999999997,pointerX:.35,pointerY:-.22,moving:true}),
  Object.freeze({id:'12-neutral-restore',kind:'diagnostic-control',t:10.766699999999997,pointerX:0,pointerY:0,moving:true})
]);
const sha256=bytes=>createHash('sha256').update(bytes).digest('hex');
const gitBlobSha=bytes=>createHash('sha1').update(Buffer.from('blob '+bytes.length+'\0')).update(bytes).digest('hex');
const json=value=>JSON.stringify(value,null,2)+'\n';

// RIFF metadata parsing only. No decode, resize, color conversion or pixels.
export function webpDimensions(bytes){
  assert.equal(bytes.toString('ascii',0,4),'RIFF','asset must be a RIFF WebP');
  assert.equal(bytes.toString('ascii',8,12),'WEBP','asset must be a WebP');
  assert.equal(bytes.readUInt32LE(4)+8,bytes.length,'complete original WebP bytes');
  for(let offset=12;offset+8<=bytes.length;){
    const kind=bytes.toString('ascii',offset,offset+4),size=bytes.readUInt32LE(offset+4),start=offset+8;
    assert(start+size<=bytes.length,'WebP chunk outside original bytes');
    if(kind==='VP8X'){
      assert(size>=10,'VP8X dimensions missing');
      return {width:1+bytes.readUIntLE(start+4,3),height:1+bytes.readUIntLE(start+7,3),headerKind:kind};
    }
    if(kind==='VP8 '){
      assert(size>=10,'VP8 dimensions missing');
      assert.equal(bytes.toString('hex',start+3,start+6),'9d012a','VP8 key-frame header');
      return {width:bytes.readUInt16LE(start+6)&0x3fff,height:bytes.readUInt16LE(start+8)&0x3fff,headerKind:kind};
    }
    if(kind==='VP8L'){
      assert(size>=5,'VP8L dimensions missing');assert.equal(bytes[start],0x2f,'VP8L signature');
      const bits=bytes.readUInt32LE(start+1);
      return {width:(bits&0x3fff)+1,height:((bits>>>14)&0x3fff)+1,headerKind:kind};
    }
    offset=start+size+(size&1);
  }
  throw Error('Original WebP contains no supported dimension header');
}

function normalizedDraw(draw,tools){
  const options=draw.options,positive=Number.isFinite(Number(options.opacity??1))&&Number(options.opacity??1)>0;
  return {
    group:options.key||'scene',viewport:{width:VIEWPORT.width,height:VIEWPORT.height},knownViewport:true,groupOpacityPositive:positive,
    firstOptions:{opacity:options.opacity??1,transform:options.transform||'none',clip:options.clip||'none',mask:options.mask||'none',z:options.z??0},
    sources:draw.planes.map(p=>({src:p.src,width:p.naturalWidth,height:p.naturalHeight,mode:p.mode||null,
      eligible:positive&&(p.alpha??1)>0&&(Boolean(options.transform)||tools.intersectsViewport(p,VIEWPORT.width,VIEWPORT.height)),
      firstAlpha:p.alpha??1,firstGeometry:{x:p.x,y:p.y,width:p.width,height:p.height}}))
  };
}
function projectedReference(record){
  return {group:record.group,viewport:record.viewport,knownViewport:record.knownViewport,groupOpacityPositive:record.groupOpacityPositive,
    firstOptions:record.firstOptions,sources:record.sources.map(({src,width,height,mode,eligible,firstAlpha,firstGeometry})=>
      ({src,width,height,mode,eligible,firstAlpha,firstGeometry}))};
}
export function exactDifferences(expected,actual,at='$',out=[]){
  if(Array.isArray(expected)||Array.isArray(actual)){
    if(!Array.isArray(expected)||!Array.isArray(actual)||expected.length!==actual.length){out.push({path:at,expected,actual});return out;}
    for(let i=0;i<expected.length;i++)exactDifferences(expected[i],actual[i],at+'['+i+']',out);
  }else if(expected!==null&&typeof expected==='object'||actual!==null&&typeof actual==='object'){
    if(expected===null||actual===null||typeof expected!=='object'||typeof actual!=='object'){out.push({path:at,expected,actual});return out;}
    const keys=[...new Set([...Object.keys(expected),...Object.keys(actual)])].sort();
    for(const key of keys){
      if(!Object.hasOwn(expected,key)||!Object.hasOwn(actual,key))out.push({path:at+'.'+key,expected:expected[key],actual:actual[key],missing:true});
      else exactDifferences(expected[key],actual[key],at+'.'+key,out);
    }
  }else if(!Object.is(expected,actual))out.push({path:at,expected,actual});
  return out;
}

export async function generateInputs({repoRoot,evidencePath,outputDir}){
  repoRoot=path.resolve(repoRoot);evidencePath=path.resolve(evidencePath);outputDir=path.resolve(outputDir);
  // An existing output directory is an immutable attempt, including failures.
  mkdirSync(outputDir,{recursive:false});
  const started={version:1,kind:'pure-node-original-renderer-input-recorder',parent:PARENT_SHA,node:process.version,
    viewport:VIEWPORT,cases:CASES,repoRoot,evidencePath,browserStarted:false,imageDecoded:false,realDrawingSurfaceCreated:false};
  writeFileSync(path.join(outputDir,'started.json'),json(started),{flag:'wx'});
  const result={...started,completed:false,inputQualified:false,errors:[],comparisons:[],limitations:[
    'This executes original JavaScript with simulated already-loaded image metadata and non-drawing Canvas/Orbit dependencies. It is not a startup, source-decode, raster, browser, GPU or FPS result.',
    'Ten times/pointers are original54 submissions. Only first aggregate photo records at two times independently captured full original geometry/options; remaining values are exact-parent renderer derivations.',
    'Observer image IDs, revisions, signature counts and first/last render serials depend on original full-film history; they are preserved as reference metadata, not forged by this isolated recorder.',
    'The eventual fixture replays original three photo.warm groups followed by twelve frozen selections. It does not reproduce every natural-film frame or full-page weather/text/Earth drawing.'
  ]};
  const git=(...args)=>execFileSync('git',['-C',repoRoot,...args],{maxBuffer:64*1024*1024});
  const sourceFiles=['assets/atmosphere/render.js','assets/atmosphere/photos.js','assets/atmosphere/planes.json','assets/atmosphere/hd/planes.json'];
  const sourceBlobs={},sourceManifest=[],assets=new Map(),buffers=new Map(),loaded=[],draws=[],warms=[],frames=[];
  const contextCalls=new Map();
  let renderer,activeFrame=null,readyStarted=false,readyCompleted=false,disposed=false;
  const save=(relative,bytes)=>{const dest=path.join(outputDir,relative);mkdirSync(path.dirname(dest),{recursive:true});writeFileSync(dest,bytes,{flag:'wx'});};
  function readAsset(src){
    assert(/^assets\/atmosphere\/(?:hd\/)?[^/]+\.webp$/.test(src),'Unexpected original Image source '+src);
    if(assets.has(src))return assets.get(src);
    const bytes=git('show',PARENT_SHA+':'+src),blob=git('rev-parse',PARENT_SHA+':'+src).toString().trim();
    assert.equal(gitBlobSha(bytes),blob,'original Git asset identity '+src);
    const item={src,gitBlob:blob,bytes:bytes.length,sha256:sha256(bytes),...webpDimensions(bytes),headerPrefixHex:bytes.subarray(0,64).toString('hex')};
    assets.set(src,item);buffers.set(src,bytes);return item;
  }
  class HeaderImage{
    constructor(){this.naturalWidth=0;this.naturalHeight=0;this.complete=false;this.onload=null;this.onerror=null;this._src='';}
    set src(src){
      const a=readAsset(src);this._src=src;this.naturalWidth=a.width;this.naturalHeight=a.height;this.complete=true;loaded.push(src);
      queueMicrotask(()=>this.onload?.());
    }
    get src(){return this._src;}
    get currentSrc(){return this._src;}
    getAttribute(key){return key==='src'?this._src:null;}
    removeAttribute(key){assert.equal(key,'src');this._src='';this.complete=false;}
    decode(){return Promise.resolve();}
  }
  function fakeContext(){
    const data={globalAlpha:1},stack=[];
    return new Proxy(data,{get(target,key){
      if(key in target)return target[key];
      if(key==='save')return ()=>stack.push({...target});
      if(key==='restore')return ()=>Object.assign(target,stack.pop()||{});
      if(key==='createLinearGradient'||key==='createRadialGradient')return ()=>({addColorStop(){}});
      if(key==='measureText')return ()=>({width:0});
      return ()=>contextCalls.set(String(key),(contextCalls.get(String(key))||0)+1);
    }});
  }
  const stage={style:{},dataset:{}};
  function fakeCanvas(){const context=fakeContext();return {width:1,height:1,parentElement:stage,getContext:kind=>{assert.equal(kind,'2d');return context;}};}
  function planeRecord(p){
    const {image,...geometry}=p;
    assert(image instanceof HeaderImage,'Only original loaded Image objects may supply a photo plane');
    for(const key of ['x','y','width','height'])assert(Number.isFinite(geometry[key]),'Finite original photo geometry '+key);
    const identity=readAsset(image.src);
    return {...geometry,src:image.src,naturalWidth:image.naturalWidth,naturalHeight:image.naturalHeight,assetSha256:identity.sha256};
  }
  const photo={
    resize(width,height){assert.equal(width,VIEWPORT.width);assert.equal(height,VIEWPORT.height);},
    warm(planes,key){warms.push({key,planes:planes.map(planeRecord)});return planes.length>0&&planes.every(p=>p.image?.naturalWidth&&p.image?.naturalHeight);},
    beginFrame(){assert(activeFrame,'Only explicitly frozen frames may begin');},
    draw(planes,options={}){
      assert(activeFrame,'Only explicitly frozen frames may draw');
      const returned=planes.length>0&&planes.every(p=>p.image?.naturalWidth&&p.image?.naturalHeight);
      const d={options:{...options},planes:planes.map(planeRecord),returned:Boolean(returned)};
      draws.push(d);activeFrame.draws.push(d);return Boolean(returned);
    },endFrame(){},dispose(){},diagnostics:()=>({recorderOnly:true})
  };
  try{
    assert.equal(git('rev-parse',PARENT_SHA+'^{commit}').toString().trim(),PARENT_SHA);
    const evidenceBytes=readFileSync(evidencePath),evidence=JSON.parse(evidenceBytes);
    result.reference54={path:evidencePath,bytes:evidenceBytes.length,sha256:sha256(evidenceBytes),viewport:evidence.viewport};
    assert.deepEqual(evidence.viewport,VIEWPORT,'Original54 viewport');
    for(const c of CASES.filter(c=>c.kind==='observed54-submitted-time')){
      const references=evidence.renders.filter(r=>Object.is(r.t,c.t));
      assert.equal(references.length,1,'Exactly one original54 submission '+c.t);
      assert.equal(references[0].pointerX,c.pointerX);assert.equal(references[0].pointerY,c.pointerY);assert.equal(references[0].moving,c.moving);assert.equal(references[0].status,'returned');
      c; // Frozen cases remain unchanged; original serials live in separate metadata.
    }
    result.reference54.submissions=CASES.filter(c=>c.kind==='observed54-submitted-time').map(c=>({...evidence.renders.find(r=>Object.is(r.t,c.t))}));
    for(const file of sourceFiles){
      const bytes=git('show',PARENT_SHA+':'+file),blob=git('rev-parse',PARENT_SHA+':'+file).toString().trim();
      assert.equal(gitBlobSha(bytes),blob);sourceBlobs[file]=bytes;
      sourceManifest.push({file,gitBlob:blob,bytes:bytes.length,sha256:sha256(bytes)});save('source/'+file,bytes);
    }
    const standard=JSON.parse(sourceBlobs['assets/atmosphere/planes.json']),high=JSON.parse(sourceBlobs['assets/atmosphere/hd/planes.json']);
    const orbit={load:async()=>true,isReady:()=>true,canPresent:()=>true,draw:()=>true,mount(){},resize(){},seal(){},beginFrame(){},endFrame(){},prewarmStationary:async()=>true,dispose(){}};
    const finale={prepare(){},invalidate(){},mount(){},prewarm:async()=>true,beginFrame(){},endFrame(){},dispose(){}};
    const weather={beginFrame(){},endFrame(){},draw(){},dispose(){}};
    const window={location:{search:''},performance,ZTOrbitHD:{create:()=>orbit},ZTUnfold:{create:()=>finale},ZTBeijingWeather:{create:()=>weather}};
    const sandbox={window,Image:HeaderImage,document:{createElement:tag=>{assert.equal(tag,'canvas');return fakeCanvas();}},
      navigator:{connection:{saveData:false},deviceMemory:8},queueMicrotask,setTimeout,clearTimeout,
      fetch:async url=>{
        assert(['assets/atmosphere/planes.json?v=7','assets/atmosphere/hd/planes.json?v=7'].includes(url),'Unexpected fetch '+url);
        return {ok:true,json:async()=>url.includes('/hd/')?high:standard};
      }
    };
    runInNewContext(sourceBlobs['assets/atmosphere/photos.js'].toString(),sandbox,{filename:'exact-parent/photos.js'});
    const tools=window.ZTPhotos;window.ZTPhotos={...tools,create:()=>photo};
    runInNewContext(sourceBlobs['assets/atmosphere/render.js'].toString(),sandbox,{filename:'exact-parent/render.js'});
    renderer=window.ZTAtmosphere.create(fakeCanvas(),()=>{});renderer.resize(VIEWPORT.width,VIEWPORT.height,VIEWPORT.dpr);
    readyStarted=true;assert.equal(await renderer.ready(),true,'Original preparation using simulated loaded header images');readyCompleted=true;
    assert.deepEqual(warms.map(w=>w.key),['santiago','andes','beijing'],'Original three hidden warm groups');
    for(const c of CASES){
      assert.equal(renderer.canRender(c.t),true,'Original canRender for frozen state '+c.id);
      activeFrame={...c,draws:[]};frames.push(activeFrame);renderer.render(c.t,c.pointerX,c.pointerY,c.moving);activeFrame=null;
    }
    const referenceTargets=[{t:OBSERVED_TIMES[0],group:'andes',count:6},{t:OBSERVED_TIMES[6],group:'andes',count:5},{t:OBSERVED_TIMES[6],group:'ridge-crest',count:1}];
    for(const target of referenceTargets){
      const candidates=evidence.photoSources.records.filter(r=>Object.is(r.firstT,target.t)&&r.group===target.group&&r.sources.length===target.count);
      assert.equal(candidates.length,1,'Unique independent54 source record '+target.group+' '+target.t);
      const selected=frames.find(f=>f.kind==='observed54-submitted-time'&&Object.is(f.t,target.t)).draws.filter(d=>d.returned&&(d.options.key||'scene')===target.group);
      assert.equal(selected.length,1,'Unique derived draw '+target.group+' '+target.t);
      const expected=projectedReference(candidates[0]),actual=normalizedDraw(selected[0],tools),differences=exactDifferences(expected,actual);
      result.comparisons.push({target,expected,actual,differences,passed:differences.length===0,referenceMetadata:{firstRenderSerial:candidates[0].firstRenderSerial,lastRenderSerial:candidates[0].lastRenderSerial,count:candidates[0].count,signature:candidates[0].signature}});
    }
    const restore=frames.at(-1),neutral=frames.find(f=>f.id==='05');
    result.restoreInputDifferences=exactDifferences(neutral.draws,restore.draws);
    const usedSources=[...new Set([...warms.flatMap(w=>w.planes.map(p=>p.src)),...frames.flatMap(f=>f.draws.flatMap(d=>d.planes.map(p=>p.src)))])];
    const browserAssets=usedSources.map(src=>assets.get(src));
    for(const a of browserAssets)save('assets/'+a.src,buffers.get(a.src));
    const inputs={version:1,parent:PARENT_SHA,viewport:VIEWPORT,sourceManifest,reference54:result.reference54,
      originalWarmCalls:warms,frames,browserAssets,semantics:'original photo.draw call order/options/planes/return value; non-drawing simulation only',
      geometryQualification:'Only two independent54 first-time aggregates cover three groups. Other states are original-parent derivations, with unchanged input doubles and original JavaScript formulas.'};
    const inputBytes=Buffer.from(json(inputs));save('draw-inputs.json',inputBytes);result.inputs={file:'draw-inputs.json',bytes:inputBytes.length,sha256:sha256(inputBytes)};
    result.inputQualified=result.comparisons.length===3&&result.comparisons.every(c=>c.passed)&&result.restoreInputDifferences.length===0;
    if(!result.inputQualified)result.errors.push({phase:'independent-reference-qualification',error:'Exact fields differ. Preserve this first result and block browser execution; do not patch camera/mask values.'});
    result.completed=true;
  }catch(error){result.errors.push({phase:'pure-node-recording',error:String(error),stack:error.stack});}
  finally{
    try{renderer?.dispose();disposed=Boolean(renderer);}catch(error){result.errors.push({phase:'simulated-renderer-dispose',error:String(error),stack:error.stack});result.inputQualified=false;}
    result.sourceManifest=sourceManifest;result.loadedAssetHeaders=[...assets.values()];result.loadOrder=loaded;
    result.simulation={readyStarted,readyCompleted,disposed,noOp2dCalls:Object.fromEntries(contextCalls),browserStarted:false,imageDecoded:false,realDrawingSurfaceCreated:false};
    writeFileSync(path.join(outputDir,'result.json'),json(result),{flag:'wx'});
  }
  return result;
}

if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const [repoRoot,evidencePath,outputDir]=process.argv.slice(2);
  assert(repoRoot&&evidencePath&&outputDir,'Usage: node generate-inputs.mjs REPOSITORY ORIGINAL54_PAGE_EVIDENCE OUTPUT_NEW_DIRECTORY');
  const result=await generateInputs({repoRoot,evidencePath,outputDir});
  process.stdout.write(json({completed:result.completed,inputQualified:result.inputQualified,comparisons:result.comparisons.map(c=>({target:c.target,passed:c.passed,differences:c.differences})),inputs:result.inputs,errors:result.errors}));
  process.exitCode=result.inputQualified?0:1;
}
