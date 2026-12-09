// Read-only host-call timing for the frozen epoch44 protocol fixture.
// Every intercepted operation calls its original function exactly once with
// the original receiver and argument objects. It adds no GL work or readback.
(function () {
  'use strict';
  const call=Reflect.apply,now=performance.now.bind(performance);
  const ids=new WeakMap(),contexts=new WeakMap(),extensions=new WeakMap(),installedOwners=new WeakMap();
  const objects=[],events=[],installed=[],instrumentationErrors=[];
  let nextObject=0,nextEvent=0;
  const startedAt=now();
  function objectId(value,kind='object'){
    if((typeof value!=='object'||value===null)&&typeof value!=='function')return null;
    if(!ids.has(value)){
      const record={id:'object-'+(++nextObject),kind};ids.set(value,record);objects.push(record);
    }
    return ids.get(value).id;
  }
  function describe(value){
    const type=typeof value;
    if(value===null)return {type:'null'};
    if(type==='number')return Number.isFinite(value)?{type,value}:{type,value:String(value)};
    if(type==='string'||type==='boolean')return {type,value};
    if(type==='undefined')return {type};
    // Never coerce caller-owned objects, inspect their properties or invoke
    // getters. In particular, setter/getExtension arguments stay untouched.
    return {type,id:objectId(value,type)};
  }
  function recordInstrumentationError(stage,error){
    try{instrumentationErrors.push({stage,at:now(),thrown:describe(error)});}catch(_){}
  }
  function begin(api,receiver,args){
    try{
      const id=objectId(receiver),context=contexts.get(receiver),extension=extensions.get(receiver);
      const event={sequence:++nextEvent,api,receiver:id,arguments:args.map(describe),
        context:context?.id||extension?.context||null,canvas:context?.canvas||null,status:'entered'};
      events.push(event);return event;
    }catch(error){recordInstrumentationError('begin:'+api,error);return null;}
  }
  function finish(event,status,value,finishedAt){
    if(!event)return;
    try{
      event.nativeFinishedAt=finishedAt;event.nativeWallMs=finishedAt-event.nativeStartedAt;
      event.status=status;event[status==='threw'?'thrown':'returned']=describe(value);
    }catch(error){recordInstrumentationError('finish:'+event.api,error);}
  }
  function invoke(api,original,receiver,args,after){
    const event=begin(api,receiver,args);
    if(event)event.nativeStartedAt=now();
    let value;
    try{value=call(original,receiver,args);}
    catch(error){finish(event,'threw',error,now());throw error;}
    finish(event,'returned',value,now());
    // Metadata association and extension wrapping happen after the native
    // interval. Their failure must never replace the original return value.
    if(after)try{after(value,receiver,args,event);}catch(error){recordInstrumentationError('after:'+api,error);}
    return value;
  }
  function wrapMethod(owner,name,api,after){
    if(!owner)return false;
    let names=installedOwners.get(owner);if(!names){names=new Set();installedOwners.set(owner,names);}
    if(names.has(name))return true;
    const descriptor=Object.getOwnPropertyDescriptor(owner,name);
    if(!descriptor||typeof descriptor.value!=='function')return false;
    const original=descriptor.value;
    const wrapped=function(...args){return invoke(api,original,this,args,after);};
    Object.defineProperty(owner,name,{...descriptor,value:wrapped});
    names.add(name);installed.push({api,kind:'method'});return true;
  }
  function associateContext(value,receiver,args){
    if(!value||(typeof value!=='object'&&typeof value!=='function'))return;
    const id=objectId(value,'context'),canvas=objectId(receiver,'canvas');
    const kind=typeof args[0]==='string'?args[0]:null;
    contexts.set(value,{id,canvas,kind});
    Object.assign(ids.get(value),{kind:'context',contextKind:kind,canvas});
    Object.assign(ids.get(receiver),{kind:'canvas'});
  }
  function associateExtension(value,receiver,args){
    if(!value||(typeof value!=='object'&&typeof value!=='function'))return;
    const context=objectId(receiver,'context'),name=typeof args[0]==='string'?args[0]:null;
    const id=objectId(value,'extension');extensions.set(value,{id,context,name});
    Object.assign(ids.get(value),{kind:'extension',context,name});
    // Preserve the returned extension object itself. Wrap its existing native
    // method in place; repeated getExtension calls cannot double-wrap it.
    if(name!=='WEBGL_lose_context')return;
    let owner=value;
    while(owner&&!Object.prototype.hasOwnProperty.call(owner,'loseContext'))owner=Object.getPrototypeOf(owner);
    if(!wrapMethod(owner,'loseContext','WEBGL_lose_context.loseContext'))
      instrumentationErrors.push({stage:'missing:WEBGL_lose_context.loseContext',at:now()});
  }
  function install(stage,work){
    try{work();}catch(error){recordInstrumentationError('install:'+stage,error);}
  }
  install('canvas.getContext',()=>wrapMethod(globalThis.HTMLCanvasElement?.prototype,'getContext','HTMLCanvasElement.getContext',associateContext));
  for(const constructorName of ['WebGLRenderingContext','WebGL2RenderingContext'])install(constructorName,()=>{
    const owner=globalThis[constructorName]?.prototype;if(!owner)return;
    for(const name of ['deleteBuffer','deleteFramebuffer','deleteProgram','deleteQuery','deleteRenderbuffer',
      'deleteSampler','deleteShader','deleteSync','deleteTexture','deleteTransformFeedback','deleteVertexArray'])
      wrapMethod(owner,name,constructorName+'.'+name);
    wrapMethod(owner,'getExtension',constructorName+'.getExtension',associateExtension);
  });
  for(const property of ['width','height'])install('canvas.'+property,()=>{
    const owner=globalThis.HTMLCanvasElement?.prototype;
    const descriptor=owner&&Object.getOwnPropertyDescriptor(owner,property);
    if(!descriptor||typeof descriptor.set!=='function')throw Error('Missing canvas setter: '+property);
    const original=descriptor.set;
    Object.defineProperty(owner,property,{...descriptor,set:function(value){
      return invoke('HTMLCanvasElement.'+property+'=',original,this,[value]);
    }});
    installed.push({api:'HTMLCanvasElement.'+property+'=',kind:'setter'});
  });
  install('Element.remove',()=>wrapMethod(globalThis.Element?.prototype,'remove','Element.remove'));
  const metadata={version:1,diagnosticOnly:true,performanceAcceptance:false,
    interval:'original synchronous host-call wall interval; not GPU execution time',startedAt,
    scope:'Untouched natural 32.6-second canonical movie; original renderer.ready/prewarm and 850 ms cleanup',
    limitations:['Wrappers add small observer overhead and change function identity',
      'A blocking host call can include queued earlier GPU/JIT work; no cause is inferred from API name',
      'One instrumented natural movie does not establish visual acceptance, physical GPU speed or three consecutive 60 FPS rounds'],
    installationFinishedAt:now()};
  Object.defineProperty(globalThis,'__epoch44DisposeTrace',{configurable:false,writable:false,value:{
    // Only copy already recorded primitives. No DOM, canvas, GL, map.dots(),
    // renderer, timing gate or production disposal function is called here.
    snapshot(){return {...metadata,objects:objects.map(value=>({...value})),
      events:events.map(value=>({...value,arguments:value.arguments.map(arg=>({...arg}))})),
      installed:installed.map(value=>({...value})),instrumentationErrors:instrumentationErrors.map(value=>({...value}))};}
  }});
})();
