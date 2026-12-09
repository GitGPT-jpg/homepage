// Diagnostic instrumentation only. Inject after the exact observer48/prelude.
// No renderer calls, rAFs, screenshots, GL queries, waits or readbacks are added.
export function installGlassTrace54(config){
  'use strict';
  const call=Reflect.apply,clock=performance.now.bind(performance);
  const nativeInfo=console.info.bind(console),wrappedApis=new WeakSet(),wrappedRenderers=new WeakSet();
  const state={version:'glass-trace54-lifecycle-v1',installedAt:clock(),timeOrigin:performance.timeOrigin,
    viewport:{width:innerWidth,height:innerHeight,dpr:devicePixelRatio},errors:[],markers:[],renders:[],captions:[],timers:[],
    rendererCreates:0,renderCount:0,finalRenderCount:0,finalRenderReturnAt:null,profileAssignedAt:null,
    releaseScheduledAt:null,releaseDelay:null,releaseFiredAt:null,releaseReturnAt:null,
    disposeEnterAt:null,disposeReturnAt:null,removeEnterAt:null,removeReturnAt:null,removalObservedAt:null,
    atmosphereHook:false,profileHook:false,removeHook:false,timerHook:false,truncated:false};
  const cap=16384;
  let opening=null,profileValue,rendererInstance=null,releaseSeen=false,removedNotified=false;
  function fault(phase,error){try{state.errors.push({phase,at:clock(),error:String(error)});}catch(_){}}
  function observe(phase,fn){try{return fn();}catch(error){fault(phase,error);}}
  function mark(label,detail){
    if(state.markers.length>=cap){state.truncated=true;return null;}
    const name='flight54:'+String(state.markers.length+1)+':'+label;
    const entry=performance.mark(name);
    const value={name,pageMs:entry.startTime,...detail};state.markers.push(value);return value;
  }
  const captionSpecs=[
    {scene:'santiago',title:'圣地亚哥',key:'santiago',at:5.5,end:7.30},
    {scene:'andes',title:'安第斯',key:'andes',at:10.7,end:11.92},
    {scene:'beijing',title:'北京',key:'beijing',at:19.5,end:21.38},
    {scene:'digital',title:'一束光',key:'digital',at:27.4,end:28.6}
  ];
  const captionDone=new Set();
  const rect=r=>r?{left:r.left,top:r.top,right:r.right,bottom:r.bottom,width:r.width,height:r.height}:null;
  function captureCurrentCaption(t){
    const spec=captionSpecs.find(item=>t>=item.at&&t<item.end&&!captionDone.has(item.scene));
    if(!spec)return;
    captionDone.add(spec.scene);
    const enteredAt=clock(),start=mark('caption-read-begin',{scene:spec.scene,t});
    let row={...spec,t,enteredAt,startMarker:start?.name??null};
    try{
      // The previous natural frame has already selected this visible caption.
      // These four explicit layout reads may force style/layout work. Their
      // complete cost remains in the trace; they are not pixel/font-backend proof.
      const caption=document.querySelector('.flight-caption'),title=caption?.querySelector('strong');
      const english=caption?.querySelector('small'),art=title?.querySelector('img.flight-yuwei-art');
      row={...row,currentScene:caption?.dataset.scene??null,shown:caption?.classList.contains('show')??false,
        actualTitle:title?.textContent??null,brush:title?.classList.contains('flight-brush-title')??false,
        actualArt:title?.dataset.fontSource??null,artSource:art?.getAttribute('src')??null,
        artComplete:art?.complete??null,artNaturalWidth:art?.naturalWidth??null,artConnected:art?.isConnected??null,
        titleRect:rect(title?.getBoundingClientRect()),artRect:rect(art?.getBoundingClientRect()),
        englishRect:rect(english?.getBoundingClientRect()),englishSize:english?parseFloat(getComputedStyle(english).fontSize):null,
        englishText:english?.textContent??null,viewport:{width:innerWidth,height:innerHeight,dpr:devicePixelRatio}};
    }catch(error){row.error=String(error);throw error;}
    finally{row.returnedAt=clock();row.endMarker=mark('caption-read-end',{scene:spec.scene,t})?.name??null;state.captions.push(row);}
  }
  function wrapRenderer(renderer){
    if(!renderer||wrappedRenderers.has(renderer))return;
    const renderDescriptor=Object.getOwnPropertyDescriptor(renderer,'render'),disposeDescriptor=Object.getOwnPropertyDescriptor(renderer,'dispose');
    if(typeof renderDescriptor?.value!=='function'||!renderDescriptor.writable||typeof disposeDescriptor?.value!=='function'||!disposeDescriptor.writable)throw Error('Unsupported renderer methods');
    const render=renderDescriptor.value,dispose=disposeDescriptor.value;
    Object.defineProperty(renderer,'render',{...renderDescriptor,value:function(t){
      const args=arguments;let row=null,status='returned';
      observe('render-enter',()=>{
        state.renderCount++;
        if(state.renders.length>=cap){state.truncated=true;return;}
        row={serial:state.renderCount,t,enteredAt:clock(),pointerX:args[1],pointerY:args[2],moving:args[3]};
        row.startMarker=mark('render-begin',{serial:row.serial,t})?.name??null;state.renders.push(row);
      });
      try{return call(render,this,args);}
      catch(error){status='threw';observe('render-throw',()=>{if(row)row.error=String(error);});throw error;}
      finally{observe('render-return',()=>{
        const returnedAt=clock();
        if(row){row.returnedAt=returnedAt;row.status=status;row.endMarker=mark('render-end',{serial:row.serial,t})?.name??null;}
        if(status==='returned'&&t===config.duration){state.finalRenderCount++;if(state.finalRenderReturnAt===null)state.finalRenderReturnAt=returnedAt;mark('film-end-render-return',{t});}
        if(status==='returned')captureCurrentCaption(t);
      });}
    }});
    Object.defineProperty(renderer,'dispose',{...disposeDescriptor,value:function(){
      observe('dispose-enter',()=>{state.disposeEnterAt=clock();mark('dispose-begin');});
      let ok=false;
      try{const value=call(dispose,this,arguments);ok=true;return value;}
      finally{observe('dispose-return',()=>{state.disposeReturnAt=clock();state.disposeReturned=ok;mark('dispose-end',{returned:ok});});}
    }});
    wrappedRenderers.add(renderer);rendererInstance=renderer;
  }
  function wrapApi(api){
    if(!api||wrappedApis.has(api))return;
    const descriptor=Object.getOwnPropertyDescriptor(api,'create');
    if(typeof descriptor?.value!=='function'||!descriptor.writable)throw Error('Unsupported atmosphere.create');
    const create=descriptor.value;
    Object.defineProperty(api,'create',{...descriptor,value:function(canvas){
      observe('create-enter',()=>{state.rendererCreates++;opening=canvas?.closest?.('#opening')||null;mark('renderer-create-begin');});
      const renderer=call(create,this,arguments);
      observe('create-return',()=>{wrapRenderer(renderer);mark('renderer-create-end');});
      return renderer;
    }});wrappedApis.add(api);
  }
  observe('atmosphere-hook',()=>{
    const previous=Object.getOwnPropertyDescriptor(window,'ZTAtmosphere');
    if(!previous?.configurable||typeof previous.get!=='function'||typeof previous.set!=='function')throw Error('Exact observer48 accessor was not installed first');
    const value=call(previous.get,window,[]);if(value!==undefined)throw Error('Atmosphere already exists before tracing hooks');
    Object.defineProperty(window,'ZTAtmosphere',{...previous,set:function(value){
      // Wrap create before observer48 wraps the resulting renderer. This puts
      // our render-return timestamp immediately after production render, before
      // observer48's outer pending-record cleanup. Original calls occur once.
      observe('atmosphere-assigned',()=>wrapApi(value));return call(previous.set,this,[value]);
    }});state.atmosphereHook=true;
  });
  observe('profile-hook',()=>{
    if(Object.getOwnPropertyDescriptor(window,'ZTFlightProfile'))throw Error('Unexpected pre-existing profile property');
    Object.defineProperty(window,'ZTFlightProfile',{configurable:true,enumerable:true,get(){return profileValue;},set(value){
      profileValue=value;observe('profile-assigned',()=>{state.profileAssignedAt=clock();mark('profile-assigned',{completed:value?.completed,filmSeconds:value?.filmSeconds});});
    }});state.profileHook=true;
  });
  observe('timer-hook',()=>{
    const descriptor=Object.getOwnPropertyDescriptor(window,'setTimeout'),original=window.setTimeout;
    if(typeof original!=='function'||!descriptor?.writable)throw Error('Unsupported setTimeout');
    Object.defineProperty(window,'setTimeout',{...descriptor,value:function(handler,delay){
      const args=Array.from(arguments);let selected=false;
      observe('timer-schedule',()=>{
        if([12000,6500,2000,850].includes(delay))state.timers.push({delay,handlerName:typeof handler==='function'?handler.name:null,scheduledAt:clock()});
        selected=typeof handler==='function'&&handler.name==='release'&&delay===850&&state.finalRenderReturnAt!==null&&!releaseSeen;
        if(selected){releaseSeen=true;state.releaseScheduledAt=clock();state.releaseDelay=delay;mark('original-release-scheduled',{delay});}
      });
      if(selected)args[0]=function(){
        observe('release-fire',()=>{state.releaseFiredAt=clock();mark('original-release-fired');});
        let ok=false;
        try{const value=call(handler,this,arguments);ok=true;return value;}
        finally{observe('release-return',()=>{state.releaseReturnAt=clock();state.releaseReturned=ok;mark('original-release-return',{returned:ok});});}
      };
      return call(original,this,args);
    }});state.timerHook=true;
  });
  observe('remove-hook',()=>{
    const descriptor=Object.getOwnPropertyDescriptor(Element.prototype,'remove'),original=descriptor?.value;
    if(typeof original!=='function'||!descriptor.writable)throw Error('Unsupported Element.remove');
    Object.defineProperty(Element.prototype,'remove',{...descriptor,value:function(){
      const isOpening=this===opening;
      if(isOpening)observe('opening-remove-enter',()=>{state.removeEnterAt=clock();mark('opening-remove-begin');});
      let ok=false;
      try{const value=call(original,this,arguments);ok=true;return value;}
      finally{if(isOpening)observe('opening-remove-return',()=>{state.removeReturnAt=clock();state.removeReturned=ok;state.openingConnectedAfterRemove=opening.isConnected;mark('opening-remove-end',{returned:ok});});}
    }});state.removeHook=true;
  });
  const observer=new MutationObserver(()=>{
    if(!opening||opening.isConnected||removedNotified)return;
    removedNotified=true;observe('removal-observed',()=>{
      state.removalObservedAt=clock();mark('opening-removal-observed');
      nativeInfo('TRACE54_OPENING_REMOVED');observer.disconnect();
    });
  });
  observer.observe(document,{childList:true,subtree:true});
  Object.defineProperty(window,'__glassTrace54',{value:{snapshot(){return {
    ...state,profile:profileValue||null,openingPresent:Boolean(document.getElementById('opening')),
    rendererObserved:Boolean(rendererInstance),photoSources:window.__photoSourceObserver?.snapshot?.()??null,
    nativeCleanup:window.__epoch44DisposeTrace?.snapshot?.()??null,
    limitations:['render intervals are synchronous production host-call intervals with source wrappers inside, not GPU time',
      'four marked visible-caption reads can force style/layout work and are retained in all timings',
      'MutationObserver delivery can be late; the stop gate uses render-return to remove-return on the same page clock',
      'terminal buffers and source submissions do not establish every frame resolution or visible pixels']};}},configurable:false,writable:false});
  observe('installed-marker',()=>mark('instrumentation-installed'));
}
