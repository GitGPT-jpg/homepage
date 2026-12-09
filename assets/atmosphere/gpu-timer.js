// Sparse, asynchronous GPU timer queries. No gl.finish(), readPixels(), or
// forced synchronization. Only enabled for explicitly requested local diagnostics.
(function(global){
  'use strict';
  function create(gl,label,enabled=/(?:[?&])flightProfile(?:=|&|$)/.test(global.location?.search||''),detailed=/(?:[?&])flightGpuTimeline=1(?:&|$)/.test(global.location?.search||'')){
    if(!enabled)return null;
    let ext;
    try{ext=gl.getExtension('EXT_disjoint_timer_query_webgl2');}catch(_){}
    if(!ext)return {begin(){},end(){},dispose(){},report(){return {label,supported:false,samples:0};}};
    const pending=[],samples=[],records=[];
    const stride=detailed?3:12,limit=detailed?8:4,recordLimit=4096;
    const now=()=>global.performance?.now?.()??null;
    let active=null,activeRecord=null,frames=0,disjoint=0,dead=false,submitted=0,intervalSkipped=0,capacitySkipped=0,invalidated=0,invalidResults=0,recordOverflow=0;
    function discard(){invalidated+=pending.length;for(const entry of pending)gl.deleteQuery(entry.query);pending.length=0;}
    function poll(){
      if(dead||gl.isContextLost())return;
      if(gl.getParameter(ext.GPU_DISJOINT_EXT)){disjoint++;discard();return;}
      while(pending.length&&gl.getQueryParameter(pending[0].query,gl.QUERY_RESULT_AVAILABLE)){
        const {query,record}=pending.shift(),ns=gl.getQueryParameter(query,gl.QUERY_RESULT);
        gl.deleteQuery(query);
        if(Number.isFinite(ns)&&ns>0){
          const gpuMs=ns/1e6;samples.push(gpuMs);
          if(detailed&&record){
            if(records.length<recordLimit)records.push({...record,gpuMs,observedAt:now()});
            else recordOverflow++;
          }
        }else invalidResults++;
      }
    }
    function begin(){
      if(dead||gl.isContextLost())return;
      try{
        poll();frames++;
        if(frames%stride!==1){intervalSkipped++;return;}
        if(pending.length>=limit){capacitySkipped++;return;}
        if(active)return;
        active=gl.createQuery();
        if(active){
          gl.beginQuery(ext.TIME_ELAPSED_EXT,active);submitted++;
          if(detailed){const frame=global.ZTFlightGpuTimelineFrame;activeRecord={draw:frames,frame:frame?.frame??null,t:frame?.t??null,submittedAt:now()};}
        }
      }catch(_){if(active){try{gl.deleteQuery(active);}catch(_){}active=null;activeRecord=null;}dead=true;}
    }
    function end(metadata){
      if(!active)return;
      try{gl.endQuery(ext.TIME_ELAPSED_EXT);pending.push({query:active,record:detailed?{...activeRecord,...metadata}:null});}
      catch(_){gl.deleteQuery(active);dead=true;}
      finally{active=null;activeRecord=null;}
    }
    function report(){
      try{poll();}catch(_){}
      const sorted=samples.slice().sort((a,b)=>a-b),q=p=>sorted.length?+sorted[Math.ceil(sorted.length*p)-1].toFixed(3):null;
      const result={label,supported:true,samples:sorted.length,p50:q(.5),p95:q(.95),p99:q(.99),max:q(1),disjoint,pending:pending.length};
      if(detailed)result.timeline={stride,pendingLimit:limit,draws:frames,submitted,intervalSkipped,capacitySkipped,invalidated,invalidResults,recordOverflow,dead,records:records.map(r=>({...r}))};
      return result;
    }
    function dispose(){
      try{if(active)end();discard();}catch(_){}dead=true;
    }
    return {begin,end,report,dispose};
  }
  global.ZTFlightGpuTimer={create};
})(typeof window!=='undefined'?window:globalThis);
