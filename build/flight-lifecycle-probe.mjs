// Build-only passive instrumentation. This function is serialized into the
// existing full-playback initScript before the unchanged rAF probe.
// It adds no rAF, timer, observer, renderer/GL call, wait or layout read.
export function installFlightLifecycle57(policy){
  'use strict';
  const version='flight-lifecycle57-v1',key='__flightLifecycle57';
  const existing=Object.getOwnPropertyDescriptor(window,key);
  if(existing){
    if(existing.value?.version===version&&typeof existing.value.noteDuplicateInstall==='function')existing.value.noteDuplicateInstall();
    return;
  }
  if(key in window)return;
  const call=Reflect.apply,clock=performance.now.bind(performance);
  const state={version,policy:{...policy},timeOrigin:performance.timeOrigin,
    installations:1,atmosphereAssignments:0,rendererCreates:0,rendererCreateReturns:0,rendererCreateThrows:0,renderersWrapped:0,
    openingBound:false,hooks:{atmosphere:false,profile:false,timer:false,remove:false},errors:[],truncated:false,
    finalRenderCalls:0,finalRenderCount:0,finalRenderThrows:0,finalRenderReturnAt:null,
    profileAssignments:0,profileAssignedAt:null,profileFinishReasonPresent:null,
    releaseSchedules:0,releaseScheduleReturns:0,releaseScheduleThrows:0,releaseDelay:null,releaseScheduledAt:null,
    releaseFires:0,releaseReturns:0,releaseThrows:0,releaseFiredAt:null,releaseReturnAt:null,releaseReturned:false,
    disposeCalls:0,disposeReturns:0,disposeThrows:0,disposeEnterAt:null,disposeReturnAt:null,disposeReturned:false,disposeReleaseId:null,
    removeCalls:0,removeReturns:0,removeThrows:0,removeEnterAt:null,removeReturnAt:null,removeReturned:false,removeReleaseId:null,
    openingConnectedAfterRemove:null};
  let atmosphereValue,profileValue,opening=null,activeReleaseId=null;
  const apis=new WeakSet(),renderers=new WeakSet(),errorLimit=32;
  function fault(phase,error){
    try{
      if(state.errors.length>=errorLimit){state.truncated=true;return;}
      let message='unprintable instrumentation error';try{message=String(error);}catch(_){}
      state.errors.push({phase,error:message});
    }catch(_){state.truncated=true;}
  }
  function observe(phase,fn){try{return fn();}catch(error){fault(phase,error);}}
  Object.defineProperty(window,key,{configurable:false,writable:false,value:Object.freeze({version,
    noteDuplicateInstall(){state.installations++;},
    snapshot(){return {...state,policy:{...state.policy},hooks:{...state.hooks},errors:state.errors.map(row=>({...row}))};}
  })});
  function wrapRenderer(renderer){
    if(!renderer||renderers.has(renderer))throw Error('Missing or reused renderer instance');
    const rd=Object.getOwnPropertyDescriptor(renderer,'render'),dd=Object.getOwnPropertyDescriptor(renderer,'dispose');
    if(typeof rd?.value!=='function'||rd.writable!==true||typeof dd?.value!=='function'||dd.writable!==true)throw Error('Unsupported renderer methods');
    const render=rd.value,dispose=dd.value;
    Object.defineProperty(renderer,'render',{...rd,value:function(t){
      // No per-frame clock, DOM work or array logging on the nonterminal path.
      if(t!==policy.duration)return call(render,this,arguments);
      state.finalRenderCalls++;
      let returned=false;
      try{const value=call(render,this,arguments);returned=true;return value;}
      finally{observe('final-render-return',()=>{
        if(returned){const at=clock();state.finalRenderCount++;if(state.finalRenderReturnAt===null)state.finalRenderReturnAt=at;}
        else state.finalRenderThrows++;
      });}
    }});
    Object.defineProperty(renderer,'dispose',{...dd,value:function(){
      const first=++state.disposeCalls===1;
      observe('dispose-enter',()=>{const at=clock();if(first){state.disposeEnterAt=at;state.disposeReleaseId=activeReleaseId;}});
      let returned=false;
      try{const value=call(dispose,this,arguments);returned=true;return value;}
      finally{observe('dispose-return',()=>{
        const at=clock();if(returned)state.disposeReturns++;else state.disposeThrows++;
        if(first){state.disposeReturnAt=at;state.disposeReturned=returned;}
      });}
    }});
    renderers.add(renderer);state.renderersWrapped++;
  }
  function wrapApi(api){
    if(!api||apis.has(api))throw Error('Missing or repeated atmosphere API');
    const descriptor=Object.getOwnPropertyDescriptor(api,'create');
    if(typeof descriptor?.value!=='function'||descriptor.writable!==true)throw Error('Unsupported atmosphere.create');
    const original=descriptor.value;
    Object.defineProperty(api,'create',{...descriptor,value:function(canvas){
      const first=++state.rendererCreates===1;
      observe('create-opening',()=>{
        if(first){opening=canvas?.closest?.('#opening')||null;state.openingBound=opening!==null;if(!opening)throw Error('Original opening was not bound');}
      });
      let returned=false;
      try{
        const renderer=call(original,this,arguments);returned=true;
        observe('create-renderer',()=>wrapRenderer(renderer));return renderer;
      }finally{if(returned)state.rendererCreateReturns++;else state.rendererCreateThrows++;}
    }});
    apis.add(api);
  }
  observe('atmosphere-hook',()=>{
    if('ZTAtmosphere' in window)throw Error('Unexpected pre-existing atmosphere property/hook');
    Object.defineProperty(window,'ZTAtmosphere',{configurable:true,enumerable:true,get(){return atmosphereValue;},set(value){
      atmosphereValue=value;state.atmosphereAssignments++;observe('atmosphere-assigned',()=>wrapApi(value));
    }});state.hooks.atmosphere=true;
  });
  observe('profile-hook',()=>{
    if('ZTFlightProfile' in window)throw Error('Unexpected pre-existing profile property/hook');
    Object.defineProperty(window,'ZTFlightProfile',{configurable:true,enumerable:true,get(){return profileValue;},set(value){
      // Retain the exact report: opening.js fills viewport/performanceGate after
      // assigning it. No diagnostics, copying or gate calculation in this setter.
      profileValue=value;state.profileAssignments++;
      observe('profile-assigned',()=>{
        const at=clock();if(state.profileAssignedAt===null)state.profileAssignedAt=at;
        if(state.profileAssignments===1)state.profileFinishReasonPresent=value!==null&&typeof value==='object'?'finishReason' in value:null;
      });
    }});state.hooks.profile=true;
  });
  observe('timer-hook',()=>{
    const descriptor=Object.getOwnPropertyDescriptor(window,'setTimeout'),original=descriptor?.value;
    if(typeof original!=='function'||descriptor.writable!==true)throw Error('Unsupported setTimeout');
    Object.defineProperty(window,'setTimeout',{...descriptor,value:function(handler,delay){
      let selected=false;
      observe('release-selection',()=>{selected=state.finalRenderReturnAt!==null&&delay===policy.releaseDelayMs&&typeof handler==='function'&&handler.name==='release';});
      if(!selected)return call(original,this,arguments);
      const id=++state.releaseSchedules,first=id===1;
      observe('release-schedule',()=>{const at=clock();if(first){state.releaseScheduledAt=at;state.releaseDelay=delay;}});
      const args=Array.from(arguments);
      args[0]=function(){
        const previousRelease=activeReleaseId;activeReleaseId=id;
        const firstFire=++state.releaseFires===1;
        observe('release-fire',()=>{const at=clock();if(firstFire)state.releaseFiredAt=at;});
        let returned=false;
        try{const value=call(handler,this,arguments);returned=true;return value;}
        finally{
          observe('release-return',()=>{
            const at=clock();if(returned)state.releaseReturns++;else state.releaseThrows++;
            if(firstFire){state.releaseReturnAt=at;state.releaseReturned=returned;}
          });
          activeReleaseId=previousRelease;
        }
      };
      let returned=false;
      try{const value=call(original,this,args);returned=true;return value;}
      finally{if(returned)state.releaseScheduleReturns++;else state.releaseScheduleThrows++;}
    }});state.hooks.timer=true;
  });
  observe('remove-hook',()=>{
    const descriptor=Object.getOwnPropertyDescriptor(Element.prototype,'remove'),original=descriptor?.value;
    if(typeof original!=='function'||descriptor.writable!==true)throw Error('Unsupported Element.remove');
    Object.defineProperty(Element.prototype,'remove',{...descriptor,value:function(){
      if(this!==opening)return call(original,this,arguments);
      const first=++state.removeCalls===1;
      observe('opening-remove-enter',()=>{const at=clock();if(first){state.removeEnterAt=at;state.removeReleaseId=activeReleaseId;}});
      let returned=false;
      try{const value=call(original,this,arguments);returned=true;return value;}
      finally{observe('opening-remove-return',()=>{
        const at=clock();if(returned)state.removeReturns++;else state.removeThrows++;
        if(first){state.removeReturnAt=at;state.removeReturned=returned;state.openingConnectedAfterRemove=opening.isConnected;}
      });}
    }});state.hooks.remove=true;
  });
}
