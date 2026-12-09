// Diagnostic-only derivative of the frozen acceptance44 source observer.
// Version 48 records every falsy result/throw and distinguishes only a strict
// false return for an actual empty Array as a photograph-free no-op.
// Pass this complete function to page.addInitScript before navigation. It wraps
// existing calls only: no render, draw, warm, decode, Canvas/GL query or timer is
// introduced. The v2 positive-group-opacity signature is retained unchanged.
export function installPhotoSourceObserver(){
  if(window.__photoSourceObserver)return;
  const clock=()=>performance.now(),imageIds=new WeakMap();
  const wrappedApis=new WeakSet(),wrappedPhotos=new WeakSet(),wrappedRenderers=new WeakSet(),wrappedAtmospheres=new WeakSet();
  const FAILURE_EVENT_CAPACITY=16384;
  const records=[],failures=[],sources=[],instances=[],observerErrors=[],frameObserverCosts=[];
  let nextImageId=0,nextInstanceId=0,renderSerial=0,currentRender=null,truncated=false,observerHostMs=0;
  const data={version:'photo-submission-v3-empty-array-outcomes-proposal48',failureEventSchema:'photo-draw-outcomes-v1-empty-array48',failureEventCapacity:FAILURE_EVENT_CAPACITY,installation:'installing',rendererInstallation:'installing',
    renderCalls:0,wrappedRendererCount:0,successfulDrawCalls:0,falseDrawCalls:0,emptyFalseDrawCalls:0,unresolvedFalseDrawCalls:0,thrownDrawCalls:0,failureEventsDropped:0,
    unframedDrawCalls:0,endFrameCalls:0,unknownViewportCalls:0,observerErrorCount:0};
  function safeString(error){try{return String(error);}catch(_){return '[unprintable error]';}}
  function observerFault(phase,error){
    data.observerErrorCount++;
    if(observerErrors.length<32)observerErrors.push({phase,error:safeString(error),renderSerial:currentRender?.serial??null,t:currentRender?.t??null});
    else truncated=true;
  }
  // This guard contains observer bookkeeping only. Original production calls
  // are deliberately outside it, so no original exception can be swallowed.
  function observe(phase,read){
    let started;
    try{started=clock();return read();}catch(error){observerFault(phase,error);}
    finally{try{if(started!==undefined)observerHostMs+=clock()-started;}catch(error){observerFault(phase+'-clock',error);}}
  }
  function source(image){
    const width=image?.naturalWidth||0,height=image?.naturalHeight||0,src=image?.getAttribute?.('src')||image?.src||'';
    let item=image&&imageIds.get(image);
    if(!item||item.width!==width||item.height!==height||item.src!==src){
      item={id:item?.id||++nextImageId,revision:(item?.revision??-1)+1,src,width,height};
      if(image)imageIds.set(image,item);
      sources.push({...item});
    }
    return item;
  }
  function rememberFailure(value){
    if(failures.length<FAILURE_EVENT_CAPACITY)failures.push(value);
    else {data.failureEventsDropped++;truncated=true;}
  }
  // JSON must not silently turn undefined/NaN/-0 into a strict false result.
  // Only primitive metadata persists; no owner or error object is retained.
  function primitive(value){
    const type=typeof value;
    if(value===undefined)return {type,encoding:'undefined'};
    if(type==='number'&&Number.isNaN(value))return {type,encoding:'NaN'};
    if(type==='number'&&Object.is(value,-0))return {type,encoding:'negative-zero',value:0};
    if(type==='bigint')return {type,encoding:'bigint-decimal',value:value.toString()};
    if(value===null||type==='string'||type==='boolean'||type==='number')return {type,encoding:'literal',value};
    return {type,encoding:'unsupported'};
  }
  function drawOutcome(instance,planes,options,kind,value){
    const event={eventSerial:data.falseDrawCalls+data.thrownDrawCalls,kind,
      instance:instance.id,renderSerial:currentRender?.serial??null,t:currentRender?.t??null,
      beginFrameSerial:instance.serial,group:null,groupProvenance:null,
      planesIsArray:null,planeCount:null,planeType:typeof planes};
    if(kind==='draw-returned-false'){
      event.originalReturn=primitive(value);event.classification='unresolved';
      event.evidence='Canvas fallback may render later; photograph presentation is unobserved here';
    }else event.error=safeString(value);
    // Insert first: even a subsequent metadata getter fault keeps the original
    // outcome and count visible. Its missing fields make evidence incomplete.
    rememberFailure(event);
    event.planesIsArray=Array.isArray(planes);
    event.planeCount=event.planesIsArray?planes.length:null;
    if(kind==='draw-returned-false'&&value===false&&event.planesIsArray&&event.planeCount===0){
      event.classification='empty-array-no-op';data.emptyFalseDrawCalls++;data.unresolvedFalseDrawCalls--;
      event.evidence='Original strict false for an Array of zero planes; no photograph was requested by this call. It supplies no required-source or visible-pixel evidence.';
    }
    const input=options.key,key=input||'scene';
    event.group=typeof key==='string'?key:null;
    event.groupProvenance={resolution:'options.key || scene',input:primitive(input)};
    return event;
  }
  function selected(planes,options,instance){
    const groupOpacity=Number(options.opacity??1),groupOpacityPositive=Number.isFinite(groupOpacity)&&groupOpacity>0;
    const entries=[];let signature='group-opacity-positive:'+Number(groupOpacityPositive)+';';
    for(const plane of planes){
      const item=source(plane.image),alpha=plane.alpha??1;
      const known=instance.width>0&&instance.height>0;
      const eligible=groupOpacityPositive&&alpha>0&&(!known||Boolean(options.transform)||
        plane.width>0&&plane.height>0&&plane.x+plane.width>0&&plane.y+plane.height>0&&plane.x<instance.width&&plane.y<instance.height);
      entries.push({source:item,mode:plane.mode||null,eligible,alpha,plane});
      signature+=item.id+'#'+item.revision+':'+item.width+'x'+item.height+':'+(plane.mode||'')+':'+Number(eligible)+';';
    }
    return {signature,entries,options,groupOpacityPositive,knownViewport:instance.width>0&&instance.height>0};
  }
  function flush(instance){
    const current=new Set();
    for(const [key,selection] of instance.pending){
      current.add(key);const old=instance.last.get(key);
      if(!selection.knownViewport)data.unknownViewportCalls++;
      if(old&&old.signature===selection.signature){old.count++;old.lastT=currentRender.t;old.lastRenderSerial=currentRender.serial;continue;}
      if(records.length>=512){truncated=true;continue;}
      const record={instance:instance.id,group:key,signature:selection.signature,
        firstT:currentRender.t,lastT:currentRender.t,count:1,firstRenderSerial:currentRender.serial,lastRenderSerial:currentRender.serial,
        viewport:{width:instance.width,height:instance.height},knownViewport:selection.knownViewport,groupOpacityPositive:selection.groupOpacityPositive,
        firstOptions:{opacity:selection.options.opacity??1,transform:selection.options.transform||'none',clip:selection.options.clip||'none',mask:selection.options.mask||'none',z:selection.options.z??0},
        sources:selection.entries.map(entry=>({...entry.source,mode:entry.mode,eligible:entry.eligible,
          firstAlpha:entry.alpha,firstGeometry:{x:entry.plane.x,y:entry.plane.y,width:entry.plane.width,height:entry.plane.height}}))};
      records.push(record);instance.last.set(key,record);
    }
    for(const key of instance.last.keys())if(!current.has(key))instance.last.delete(key);
    instance.pending.clear();
  }
  function replaceMethods(target,replacements,phase){
    // Only the normal writable data methods used by the production modules
    // are supported. Unsupported accessors/frozen APIs stay completely intact.
    const descriptors={};
    for(const key of Object.keys(replacements)){
      const descriptor=Object.getOwnPropertyDescriptor(target,key);
      if(!descriptor||!Object.hasOwn(descriptor,'value')||!descriptor.writable||typeof descriptor.value!=='function'){
        observerFault(phase,Error('unsupported method descriptor: '+key));return false;
      }
      descriptors[key]=descriptor;
    }
    const changed=[];
    try{for(const [key,value] of Object.entries(replacements)){Object.defineProperty(target,key,{...descriptors[key],value});changed.push(key);}}
    catch(error){
      for(const key of changed)try{Object.defineProperty(target,key,descriptors[key]);}catch(rollback){observerFault(phase+'-rollback',rollback);}
      throw error;
    }
    return true;
  }
  function wrapPhotos(photo){
    if(!photo||wrappedPhotos.has(photo))return photo;
    const instance={id:++nextInstanceId,origin:'ZTPhotos.create',createdAtRenderSerial:currentRender?.serial??null,createdAtT:currentRender?.t??null,
      width:0,height:0,pending:new Map(),last:new Map(),serial:null};
    const begin=photo.beginFrame,draw=photo.draw,end=photo.endFrame,resize=photo.resize,dispose=photo.dispose;
    const replacements={
      beginFrame:function(){
        const value=begin.apply(this,arguments);
        observe('begin-frame',()=>{instance.pending.clear();instance.serial=currentRender?.serial??null;});return value;
      },
      resize:function(width,height){
        const value=resize.apply(this,arguments);observe('resize',()=>{instance.width=width;instance.height=height;});return value;
      },
      draw:function(planes,options={}){
        let value;
        try{value=draw.apply(this,arguments);}
        catch(error){
          observe('draw-error',()=>{data.thrownDrawCalls++;if(!currentRender)data.unframedDrawCalls++;drawOutcome(instance,planes,options,'draw-threw',error);});
          throw error;
        }
        observe('draw-metadata',()=>{
          if(!currentRender)data.unframedDrawCalls++;
          if(!value){
            data.falseDrawCalls++;data.unresolvedFalseDrawCalls++;
            const event=drawOutcome(instance,planes,options,'draw-returned-false',value);
            // Actual photos.update returns before touching a group for []. A
            // prior successful same-group call in this frame remains used.
            if(event.classification!=='empty-array-no-op')instance.pending.delete(event.group);
          }else if(currentRender){
            const key=options.key||'scene';data.successfulDrawCalls++;instance.pending.set(key,selected(planes,options,instance));
          }
        });
        return value;
      },
      endFrame:function(){
        const value=end.apply(this,arguments);
        observe('end-frame-metadata',()=>{if(currentRender&&instance.serial===currentRender.serial){data.endFrameCalls++;flush(instance);}else instance.pending.clear();});
        return value;
      },
      dispose:function(){
        try{return dispose.apply(this,arguments);}finally{observe('dispose-metadata',()=>{instance.pending.clear();instance.last.clear();});}
      }
    };
    if(replaceMethods(photo,replacements,'wrap-photos')){instances.push(instance);wrappedPhotos.add(photo);}
    return photo;
  }
  function wrapApi(api){
    if(!api||wrappedApis.has(api)||typeof api.create!=='function')return;
    const create=api.create;
    if(replaceMethods(api,{create:function(){const photo=create.apply(this,arguments);observe('wrap-photos',()=>wrapPhotos(photo));return photo;}},'wrap-photo-api'))wrappedApis.add(api);
  }
  function wrapRenderer(renderer){
    if(!renderer||wrappedRenderers.has(renderer))return renderer;
    observe('wrap-renderer',()=>{
      const render=renderer.render;
      if(replaceMethods(renderer,{render:function(t){
        const previousRender=currentRender,priorHostMs=observerHostMs;currentRender={t,serial:++renderSerial};data.renderCalls++;
        const frame=currentRender;
        try{return render.apply(this,arguments);}
        finally{
          currentRender=previousRender;observe('render-cleanup',()=>{for(const instance of instances)instance.pending.clear();});
          if(frameObserverCosts.length<16384)frameObserverCosts.push({serial:frame.serial,t:frame.t,observerHostMs:observerHostMs-priorHostMs});
          else truncated=true;
        }
      }},'wrap-renderer')){wrappedRenderers.add(renderer);data.wrappedRendererCount++;}
    });
    return renderer;
  }
  function wrapAtmosphere(api){
    if(!api||wrappedAtmospheres.has(api)||typeof api.create!=='function')return;
    const create=api.create;
    if(replaceMethods(api,{create:function(){const renderer=create.apply(this,arguments);wrapRenderer(renderer);return renderer;}},'wrap-atmosphere-api'))wrappedAtmospheres.add(api);
  }
  function installHook(name,wrap){
    const previous=Object.getOwnPropertyDescriptor(window,name);
    if(previous&&(!previous.configurable||!Object.hasOwn(previous,'value')||!previous.writable)){
      observerFault('install-'+name,Error('unsupported existing property descriptor'));return 'blocked-existing-property';
    }
    let stored=previous?.value;
    Object.defineProperty(window,name,{configurable:true,enumerable:previous?.enumerable??true,
      get(){return stored;},set(value){stored=value;observe('assign-'+name,()=>wrap(value));}});
    observe('initial-'+name,()=>wrap(stored));return 'installed';
  }
  window.__photoSourceObserver={wrapRenderer,
    snapshot(){return {...data,observerHostMs,truncated,
      observationComplete:data.observerErrorCount===0&&!truncated&&data.installation==='installed'&&data.rendererInstallation==='installed'&&data.wrappedRendererCount>0,
      evidence:'Successful original photo.draw submissions followed by original endFrame; not a GPU-readiness or visible-pixel proof. Native first screenshots independently establish presentation.',
      eligibility:'positive group/plane opacity and the original viewport-culling predicate only; clip, mask and optical presentation still require native screenshots',
      instrumentation:{enabled:true,extraDraws:0,extraWarmups:0,extraReadbacks:0,timing:'observerHostMs measures guarded metadata sections only, not total wrapper overhead; all instrumented frame timings retain the cost without subtraction'},
      referenceOwnership:'only primitive source/geometry metadata persists; Image identity uses WeakMap',
      falseDrawCallsMeaning:'All original falsy returns, including non-boolean falsy values; only strict false plus an actual empty Array can be classified as empty.',
      photoInstances:instances.map(item=>({id:item.id,origin:item.origin,createdAtRenderSerial:item.createdAtRenderSerial,createdAtT:item.createdAtT,width:item.width,height:item.height})),
      sources:sources.map(item=>({...item})),failures:failures.map(item=>({...item,
        ...(item.originalReturn?{originalReturn:{...item.originalReturn}}:{}),
        ...(item.groupProvenance?{groupProvenance:{...item.groupProvenance,input:{...item.groupProvenance.input}}}:{})})),observerErrors:observerErrors.map(item=>({...item})),frameObserverCosts:frameObserverCosts.map(item=>({...item})),
      records:records.map(record=>({...record,viewport:{...record.viewport},firstOptions:{...record.firstOptions},
        sources:record.sources.map(item=>({...item,firstGeometry:{...item.firstGeometry}}))}))};}
  };
  observe('install-photo-api',()=>{data.installation=installHook('ZTPhotos',wrapApi);});
  observe('install-renderer-api',()=>{data.rendererInstallation=installHook('ZTAtmosphere',wrapAtmosphere);});
}
