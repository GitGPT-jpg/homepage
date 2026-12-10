// Build-only derivative of the frozen observer48. The original48 and
// lifecycle57 files remain unchanged. Only original method calls are wrapped.
import {createHash} from 'node:crypto';
import {installFlightLifecycle57} from './flight-lifecycle-probe.mjs';
import {FLIGHT_LIFECYCLE_POLICY} from './flight-lifecycle-contract.mjs';

export const FLIGHT_SOURCE_OBSERVER58_VERSION='photo-submission58-owned-lifecycle-v1';

export function installFlightSourceObserver58(exactLifecycleInstaller,lifecyclePolicy){
  'use strict';
  const key='__flightPhotoSources58',version='photo-submission58-owned-lifecycle-v1';
  const prior=Object.getOwnPropertyDescriptor(window,key);
  if(prior){if(prior.value?.version===version&&typeof prior.value.noteDuplicateInstall==='function')prior.value.noteDuplicateInstall();return;}
  if(key in window)return;
  const call=Reflect.apply,clock=performance.now.bind(performance);
  const caps={records:512,outcomes:16384,successes:16384,contexts:16384,sources:1024,errors:32};
  const records=[],successes=[],outcomes=[],contexts=[],sources=[],errors=[],instances=[];
  const images=new WeakMap(),photoApis=new WeakSet(),photos=new WeakSet(),atmospheres=new WeakSet(),renderers=new WeakSet();
  const data={version,installations:1,installation:'installing',lifecycleInstallerCalls:0,atmosphereAssignments:0,photoAssignments:0,
    rendererCreates:0,rendererCreateReturns:0,rendererCreateThrows:0,wrappedRenderers:0,photoCreates:0,photoCreateReturns:0,photoCreateThrows:0,wrappedPhotos:0,
    renderCalls:0,renderReturns:0,renderThrows:0,previewCalls:0,previewReturns:0,previewThrows:0,reentrantContexts:0,
    drawCalls:0,drawReturns:0,successfulDrawCalls:0,falseDrawCalls:0,emptyFalseDrawCalls:0,unresolvedFalseDrawCalls:0,thrownDrawCalls:0,
    unframedDrawCalls:0,unframedSuccessfulDrawCalls:0,unframedBeginFrames:0,unframedEndFrames:0,
    beginFrameCalls:0,beginFrameReturns:0,beginFrameThrows:0,endFrameCalls:0,endFrameReturns:0,endFrameThrows:0,
    duplicateBeginFrames:0,duplicateEndFrames:0,mismatchedEndFrames:0,missingEndFrames:0,pendingDropped:0,unrecordedSuccesses:0,
    sameGroupAdditionalSuccesses:0,recordedSuccesses:0,finalGroupSubmissions:0,unknownViewportCalls:0,
    successEventsDropped:0,outcomeEventsDropped:0,contextEventsDropped:0,observerErrorCount:0,observerHostMs:0,truncated:false};
  let current=null,contextSerial=0,beginSerial=0,imageSerial=0,instanceSerial=0,ownedLifecycle=null,ownedAtmosphere=null,bridgeSetter=null,photoGetter=null,photoSetter=null;
  const safeString=value=>{try{return String(value);}catch{return '[unprintable]';}};
  function fault(phase,error){data.observerErrorCount++;if(errors.length<caps.errors)errors.push({phase,error:safeString(error),contextSerial:current?.serial??null});else data.truncated=true;}
  function observe(phase,fn){let start;try{start=clock();return fn();}catch(error){fault(phase,error);}finally{try{if(start!==undefined)data.observerHostMs+=clock()-start;}catch(error){fault(phase+'-clock',error);}}}
  function primitive(value){
    const type=typeof value;
    if(value===undefined)return {type,encoding:'undefined'};
    if(type==='number'&&Number.isNaN(value))return {type,encoding:'NaN'};
    if(type==='number'&&Object.is(value,-0))return {type,encoding:'negative-zero',value:0};
    if(type==='bigint')return {type,encoding:'bigint-decimal',value:value.toString()};
    if(value===null||['string','boolean','number'].includes(type))return {type,encoding:'literal',value};
    return {type,encoding:'unsupported'};
  }
  function replace(target,replacements,phase){
    const descriptors={};
    for(const name of Object.keys(replacements)){
      const d=Object.getOwnPropertyDescriptor(target,name);
      if(!d||!Object.hasOwn(d,'value')||d.writable!==true||typeof d.value!=='function'){fault(phase,Error('Unsupported writable data method '+name));return false;}
      descriptors[name]=d;
    }
    const changed=[];
    try{for(const [name,value]of Object.entries(replacements)){Object.defineProperty(target,name,{...descriptors[name],value});changed.push(name);}}
    catch(error){for(const name of changed)try{Object.defineProperty(target,name,descriptors[name]);}catch(rollback){fault(phase+'-rollback',rollback);}throw error;}
    return true;
  }
  function source(image){
    if(!image||(typeof image!=='object'&&typeof image!=='function'))throw Error('Missing Image owner');
    const value={src:image.getAttribute?.('src')??image.src??'',currentSrc:image.currentSrc,width:image.naturalWidth,height:image.naturalHeight,complete:image.complete};
    let item=images.get(image);
    if(!item||Object.keys(value).some(name=>item[name]!==value[name])){
      if(sources.length>=caps.sources){data.truncated=true;throw Error('Source revision capacity exceeded');}
      item={id:item?.id??++imageSerial,revision:(item?.revision??-1)+1,...value};images.set(image,item);sources.push({...item});
    }
    return {...item};
  }
  function selection(planes,options,instance){
    if(!Array.isArray(planes))throw Error('Successful Photos.draw did not receive an Array');
    const opacity=options.opacity??1,groupOpacity=Number(opacity),groupOpacityPositive=Number.isFinite(groupOpacity)&&groupOpacity>0;
    const knownViewport=Number.isFinite(instance.width)&&instance.width>0&&Number.isFinite(instance.height)&&instance.height>0;
    if(!knownViewport)data.unknownViewportCalls++;
    const firstOptions={opacity,transform:options.transform||'none',clip:options.clip||'none',mask:options.mask||'none',z:options.z??0};
    const entries=planes.map(plane=>{
      const item=source(plane.image),alpha=plane.alpha??1,geometry={x:plane.x,y:plane.y,width:plane.width,height:plane.height};
      const geometryKnown=Object.values(geometry).every(Number.isFinite),alphaKnown=Number.isFinite(alpha);
      const eligible=groupOpacityPositive&&alphaKnown&&alpha>0&&geometryKnown&&(!knownViewport||Boolean(options.transform)||
        geometry.width>0&&geometry.height>0&&geometry.x+geometry.width>0&&geometry.y+geometry.height>0&&geometry.x<instance.width&&geometry.y<instance.height);
      return {...item,mode:plane.mode||null,eligible,firstAlpha:alpha,geometryKnown,alphaKnown,firstGeometry:geometry};
    });
    const signature=JSON.stringify([groupOpacityPositive,knownViewport,entries.map(x=>[x.id,x.revision,x.width,x.height,x.mode,x.eligible,x.geometryKnown,x.alphaKnown])]);
    return {signature,knownViewport,groupOpacityPositive,firstOptions,sources:entries,viewport:{width:instance.width,height:instance.height}};
  }
  function dropPending(instance,reason,contextId=null){
    const kept=[];
    for(const pending of instance.pending){
      if(contextId!==null&&pending.event.contextSerial!==contextId){kept.push(pending);continue;}
      data.pendingDropped++;pending.event.status='dropped';pending.event.dropReason=reason;pending.event.uncommittedSelection=pending.selection;
    }
    instance.pending=kept;
  }
  function flush(instance,context,beginId){
    const pending=instance.pending,lastIndex=new Map(),activeKeys=new Set();
    for(let i=0;i<pending.length;i++)lastIndex.set(pending[i].event.group,i);
    for(let i=0;i<pending.length;i++){
      const item=pending[i],event=item.event,chosen=item.selection,finalAtEndFrame=lastIndex.get(event.group)===i;
      if(event.contextSerial!==context.serial||event.beginFrameSerial!==beginId){data.mismatchedEndFrames++;continue;}
      const cacheKey=context.kind+'\u0000'+event.group+'\u0000'+String(finalAtEndFrame),old=instance.last.get(cacheKey);
      activeKeys.add(cacheKey);let record;
      if(old&&old.signature===chosen.signature)record=old;
      else{
        if(records.length>=caps.records){data.truncated=true;continue;}
        record={index:records.length,instance:instance.id,group:event.group,contextKind:context.kind,finalAtEndFrame,signature:chosen.signature,
          firstContextSerial:context.serial,lastContextSerial:context.serial,firstT:context.t,lastT:context.t,firstDrawSerial:event.drawSerial,lastDrawSerial:event.drawSerial,count:0,...chosen};
        records.push(record);instance.last.set(cacheKey,record);
      }
      record.count++;record.lastContextSerial=context.serial;record.lastT=context.t;record.lastDrawSerial=event.drawSerial;
      event.recordIndex=record.index;event.finalAtEndFrame=finalAtEndFrame;event.status='committed';event.endFrameSerial=beginId;
      context.committedDrawSerials.push(event.drawSerial);data.recordedSuccesses++;if(finalAtEndFrame)data.finalGroupSubmissions++;
    }
    for(const key of instance.last.keys())if(!activeKeys.has(key))instance.last.delete(key);
    const uncommitted=instance.pending.filter(x=>x.event.status!=='committed');instance.pending=uncommitted;dropPending(instance,'end-frame-uncommitted');
  }
  function outcome(instance,planes,options,kind,value,drawSerial){
    const event={eventSerial:data.falseDrawCalls+data.thrownDrawCalls,drawSerial,kind,instance:instance.id,contextSerial:current?.serial??null,contextKind:current?.kind??'unframed',t:current?.t??null,
      beginFrameSerial:instance.active?.beginSerial??null,group:null,planesIsArray:null,planeCount:null,planeType:typeof planes};
    if(kind==='falsy'){event.originalReturn=primitive(value);event.classification='unresolved';}
    else event.error=safeString(value);
    if(outcomes.length<caps.outcomes)outcomes.push(event);else{data.outcomeEventsDropped++;data.truncated=true;}
    event.planesIsArray=Array.isArray(planes);event.planeCount=event.planesIsArray?planes.length:null;
    if(kind==='falsy'&&value===false&&event.planesIsArray&&event.planeCount===0){event.classification='empty-array-no-op';data.emptyFalseDrawCalls++;data.unresolvedFalseDrawCalls--;}
    const input=options?.key,resolved=input||'scene';event.group=typeof resolved==='string'?resolved:null;event.groupInput=primitive(input);
  }
  function wrapPhotos(photo){
    if(!photo||photos.has(photo))throw Error('Missing or reused Photos instance');
    const names=['beginFrame','draw','endFrame','resize','dispose'],original={};
    for(const name of names){const d=Object.getOwnPropertyDescriptor(photo,name);if(typeof d?.value!=='function'||d.writable!==true)throw Error('Unsupported Photos method '+name);original[name]=d.value;}
    const instance={id:++instanceSerial,width:0,height:0,pending:[],last:new Map(),active:null,lastEndContext:null};
    const replacements={
      resize:function(width,height){const value=call(original.resize,this,arguments);observe('photo-resize',()=>{instance.width=width;instance.height=height;});return value;},
      beginFrame:function(){
        observe('photo-begin-enter',()=>data.beginFrameCalls++);let value;
        try{value=call(original.beginFrame,this,arguments);}catch(error){observe('photo-begin-throw',()=>data.beginFrameThrows++);throw error;}
        observe('photo-begin-return',()=>{
          data.beginFrameReturns++;if(!current)data.unframedBeginFrames++;
          if(instance.active){data.duplicateBeginFrames++;dropPending(instance,'duplicate-begin');}
          instance.active={contextSerial:current?.serial??null,beginSerial:++beginSerial};
          current?.begins.push({instance:instance.id,beginSerial});
        });return value;
      },
      draw:function(planes,options={}){
        let drawSerial;observe('photo-draw-enter',()=>{drawSerial=++data.drawCalls;if(!current)data.unframedDrawCalls++;if(current)current.drawSerials.push(drawSerial);});
        let value;
        try{value=call(original.draw,this,arguments);}catch(error){observe('photo-draw-throw',()=>{data.thrownDrawCalls++;outcome(instance,planes,options,'throw',error,drawSerial);});throw error;}
        observe('photo-draw-return',()=>{
          data.drawReturns++;
          if(!value){data.falseDrawCalls++;data.unresolvedFalseDrawCalls++;outcome(instance,planes,options,'falsy',value,drawSerial);return;}
          data.successfulDrawCalls++;if(!current)data.unframedSuccessfulDrawCalls++;
          if(successes.length>=caps.successes){data.successEventsDropped++;data.unrecordedSuccesses++;data.truncated=true;return;}
          const event={drawSerial,instance:instance.id,contextSerial:current?.serial??null,contextKind:current?.kind??'unframed',t:current?.t??null,
            beginFrameSerial:instance.active?.beginSerial??null,group:null,status:'metadata-pending',recordIndex:null,finalAtEndFrame:null};successes.push(event);
          const input=options?.key,group=input||'scene';if(typeof group!=='string')throw Error('Unknown Photos group');event.group=group;event.groupInput=primitive(input);
          const chosen=selection(planes,options,instance);
          if(!current||instance.active?.contextSerial!==current.serial){event.status='unframed-or-missing-begin';event.uncommittedSelection=chosen;data.unrecordedSuccesses++;return;}
          if(instance.pending.some(x=>x.event.group===group))data.sameGroupAdditionalSuccesses++;
          event.status='pending';instance.pending.push({event,selection:chosen});
        });return value;
      },
      endFrame:function(){
        observe('photo-end-enter',()=>data.endFrameCalls++);let value;
        try{value=call(original.endFrame,this,arguments);}catch(error){observe('photo-end-throw',()=>{data.endFrameThrows++;dropPending(instance,'original-end-threw');});throw error;}
        observe('photo-end-return',()=>{
          data.endFrameReturns++;if(!current)data.unframedEndFrames++;
          if(current&&instance.lastEndContext===current.serial)data.duplicateEndFrames++;
          if(!current||!instance.active||instance.active.contextSerial!==current.serial){data.mismatchedEndFrames++;dropPending(instance,'mismatched-end');instance.active=null;return;}
          const beginId=instance.active.beginSerial;flush(instance,current,beginId);
          current.ends.push({instance:instance.id,beginSerial:beginId});instance.lastEndContext=current.serial;instance.active=null;
        });return value;
      },
      dispose:function(){try{return call(original.dispose,this,arguments);}finally{observe('photo-dispose',()=>{dropPending(instance,'dispose-pending');instance.last.clear();instance.active=null;});}}
    };
    if(replace(photo,replacements,'wrap-photos')){photos.add(photo);instances.push(instance);data.wrappedPhotos++;}
    return photo;
  }
  function wrapPhotoApi(api){
    if(!api||photoApis.has(api))throw Error('Missing or repeated Photos API');
    const d=Object.getOwnPropertyDescriptor(api,'create');if(typeof d?.value!=='function'||d.writable!==true)throw Error('Unsupported Photos.create');
    const original=d.value;
    if(replace(api,{create:function(){
      observe('photos-create-enter',()=>data.photoCreates++);let value;
      try{value=call(original,this,arguments);}catch(error){observe('photos-create-throw',()=>data.photoCreateThrows++);throw error;}
      observe('photos-create-return',()=>{data.photoCreateReturns++;wrapPhotos(value);});return value;
    }},'wrap-photos-api'))photoApis.add(api);
  }
  function contextWrapper(original,kind){return function(){
    const parent=current,priorHost=data.observerHostMs;let context,returned=false;
    observe(kind+'-enter',()=>{
      if(parent)data.reentrantContexts++;
      const ordinal=kind==='render'?++data.renderCalls:++data.previewCalls;
      context={serial:++contextSerial,kind,ordinal,t:kind==='render'?arguments[0]:null,returned:false,threw:false,begins:[],ends:[],drawSerials:[],committedDrawSerials:[],observerHostMs:0};
      if(contexts.length<caps.contexts)contexts.push(context);else{data.contextEventsDropped++;data.truncated=true;}
      current=context;
    });
    try{const value=call(original,this,arguments);returned=true;return value;}
    finally{
      observe(kind+'-return',()=>{
        if(returned){if(kind==='render')data.renderReturns++;else data.previewReturns++;}
        else{if(kind==='render')data.renderThrows++;else data.previewThrows++;}
        if(context){context.returned=returned;context.threw=!returned;
          for(const instance of instances){
            if(instance.active?.contextSerial===context.serial){data.missingEndFrames++;instance.active=null;}
            dropPending(instance,'context-return-without-commit',context.serial);
          }
        }
      });
      if(context)context.observerHostMs=data.observerHostMs-priorHost;
      current=parent;
    }
  };}
  function wrapRenderer(renderer){
    if(!renderer||renderers.has(renderer))throw Error('Missing or reused renderer');
    const render=Object.getOwnPropertyDescriptor(renderer,'render'),preview=Object.getOwnPropertyDescriptor(renderer,'preview');
    if(typeof render?.value!=='function'||render.writable!==true||typeof preview?.value!=='function'||preview.writable!==true)throw Error('Expected original writable render/preview');
    if(replace(renderer,{render:contextWrapper(render.value,'render'),preview:contextWrapper(preview.value,'preview')},'wrap-renderer')){renderers.add(renderer);data.wrappedRenderers++;}
  }
  function wrapAtmosphere(api){
    if(!api||atmospheres.has(api))throw Error('Missing or repeated Atmosphere API');
    const d=Object.getOwnPropertyDescriptor(api,'create');if(typeof d?.value!=='function'||d.writable!==true)throw Error('Unsupported lifecycle-owned create');
    const original=d.value;
    if(replace(api,{create:function(){
      observe('renderer-create-enter',()=>data.rendererCreates++);let renderer;
      try{renderer=call(original,this,arguments);}catch(error){observe('renderer-create-throw',()=>data.rendererCreateThrows++);throw error;}
      observe('renderer-create-return',()=>{data.rendererCreateReturns++;wrapRenderer(renderer);});return renderer;
    }},'wrap-atmosphere-create'))atmospheres.add(api);
  }
  function ownership(){
    const a=Object.getOwnPropertyDescriptor(window,'ZTAtmosphere'),p=Object.getOwnPropertyDescriptor(window,'ZTPhotos'),l=Object.getOwnPropertyDescriptor(window,'__flightLifecycle57');
    return {lifecycleOwned:!!ownedLifecycle&&l?.value===ownedLifecycle,
      atmosphereOwned:!!ownedAtmosphere&&a?.get===ownedAtmosphere.get&&a?.set===bridgeSetter&&a?.configurable===true&&a?.enumerable===ownedAtmosphere.enumerable,
      photosOwned:p?.get===photoGetter&&p?.set===photoSetter&&p?.configurable===true&&typeof photoGetter==='function'};
  }
  const api=Object.freeze({version,noteDuplicateInstall(){data.installations++;},snapshot(){
    // The terminal collector is outside the measured movie. No GL/layout/readback.
    const clone=value=>JSON.parse(JSON.stringify(value));
    return {...data,caps:{...caps},...ownership(),pageOrigin:location.origin,
      instances:instances.map(x=>({id:x.id,width:x.width,height:x.height,pending:x.pending.length,activeContext:x.active?.contextSerial??null})),
      contexts:clone(contexts),sources:clone(sources),records:clone(records),successes:clone(successes),outcomes:clone(outcomes),errors:clone(errors),
      semantics:{successfulDrawCalls:'All original truthy returns, including unframed returns; exact compressed count closure is required.',
        finalAtEndFrame:'Only the last successful same-group submission at a successful original endFrame can satisfy required movie sources.',
        preview:'Only actual original preview calls; separate startup ledger and never a required movie source.',
        firstOnly:'Compressed records retain first geometry/options/alpha, not every changing transform or alpha magnitude.',
        timing:'Guarded observerHostMs is partial metadata cost, not total wrapper or GPU cost; all timings include the probe without subtraction.'},
      addedCalls:{render:0,draw:0,preview:0,warmup:0,decode:0,raf:0,timer:0,glQuery:0,readback:0},
      fullFilmAcceptance:false,visiblePixelAcceptance:false,physicalGpuFpsAcceptance:false};
  }});
  Object.defineProperty(window,key,{configurable:false,writable:false,value:api});
  observe('owned-bootstrap',()=>{
    if('ZTAtmosphere' in window||'__flightLifecycle57' in window)throw Error('Pre-existing Atmosphere/lifecycle property is not owned by bootstrap58');
    if(typeof exactLifecycleInstaller!=='function')throw Error('Exact lifecycle57 installer missing');
    data.lifecycleInstallerCalls++;call(exactLifecycleInstaller,undefined,[lifecyclePolicy]);
    const life=Object.getOwnPropertyDescriptor(window,'__flightLifecycle57');ownedLifecycle=life?.value;
    const lifeState=ownedLifecycle?.snapshot?.();
    if(ownedLifecycle?.version!=='flight-lifecycle57-v1'||lifeState?.installations!==1||lifeState?.errors?.length!==0||!['atmosphere','profile','timer','remove'].every(k=>lifeState?.hooks?.[k]===true))throw Error('Exact lifecycle57 installation did not qualify');
    ownedAtmosphere=Object.getOwnPropertyDescriptor(window,'ZTAtmosphere');
    if(ownedAtmosphere?.configurable!==true||typeof ownedAtmosphere.get!=='function'||typeof ownedAtmosphere.set!=='function'||call(ownedAtmosphere.get,window,[])!==undefined)throw Error('New lifecycle-owned accessor missing or already assigned');
    const currentDescriptor=Object.getOwnPropertyDescriptor(window,'ZTAtmosphere');
    if(currentDescriptor.get!==ownedAtmosphere.get||currentDescriptor.set!==ownedAtmosphere.set)throw Error('Lifecycle-owned descriptor changed before bridge');
    bridgeSetter=function(){
      const value=call(ownedAtmosphere.set,this,arguments);
      observe('atmosphere-source-bridge',()=>{data.atmosphereAssignments++;wrapAtmosphere(arguments[0]);});return value;
    };
    Object.defineProperty(window,'ZTAtmosphere',{...ownedAtmosphere,set:bridgeSetter});
    if('ZTPhotos' in window)throw Error('Pre-existing Photos property is not owned by bootstrap58');
    let photoValue;
    photoGetter=function(){return photoValue;};photoSetter=function(value){photoValue=value;observe('photo-api-assigned',()=>{data.photoAssignments++;wrapPhotoApi(value);});};
    Object.defineProperty(window,'ZTPhotos',{configurable:true,enumerable:true,get:photoGetter,set:photoSetter});
    data.installation='installed';
  });
  if(data.installation!=='installed')data.installation='blocked';
}

export function buildFlightSourceInit58(originalPlaybackProbe){
  if(typeof originalPlaybackProbe!=='function')throw new TypeError('The unchanged original playback probe function is required');
  const observer=installFlightSourceObserver58.toString(),lifecycle=installFlightLifecycle57.toString(),playback=originalPlaybackProbe.toString();
  const content='('+observer+')('+lifecycle+','+JSON.stringify(FLIGHT_LIFECYCLE_POLICY)+');('+playback+')();';
  const digest=text=>createHash('sha256').update(text).digest('hex');
  return {content,observerVersion:FLIGHT_SOURCE_OBSERVER58_VERSION,observerSourceSha256:digest(observer),lifecycleSourceSha256:digest(lifecycle),
    playbackProbeSourceSha256:digest(playback),initSha256:digest(content)};
}
