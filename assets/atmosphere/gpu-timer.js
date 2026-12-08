// Sparse, asynchronous GPU timer queries. No gl.finish(), readPixels(), or
// forced synchronization. Only enabled for explicitly requested local diagnostics.
(function(global){
  'use strict';
  function create(gl,label,enabled=/(?:[?&])flightProfile(?:=|&|$)/.test(global.location?.search||'')){
    if(!enabled)return null;
    let ext;
    try{ext=gl.getExtension('EXT_disjoint_timer_query_webgl2');}catch(_){}
    if(!ext)return {begin(){},end(){},dispose(){},report(){return {label,supported:false,samples:0};}};
    const pending=[],samples=[];
    let active=null,frames=0,disjoint=0,dead=false;
    function discard(){for(const q of pending)gl.deleteQuery(q);pending.length=0;}
    function poll(){
      if(dead||gl.isContextLost())return;
      if(gl.getParameter(ext.GPU_DISJOINT_EXT)){disjoint++;discard();return;}
      while(pending.length&&gl.getQueryParameter(pending[0],gl.QUERY_RESULT_AVAILABLE)){
        const q=pending.shift(),ns=gl.getQueryParameter(q,gl.QUERY_RESULT);
        gl.deleteQuery(q);if(Number.isFinite(ns)&&ns>0)samples.push(ns/1e6);
      }
    }
    function begin(){
      if(dead||gl.isContextLost())return;
      try{
        poll();frames++;
        if(frames%12!==1||pending.length>=4)return;
        active=gl.createQuery();if(active)gl.beginQuery(ext.TIME_ELAPSED_EXT,active);
      }catch(_){dead=true;}
    }
    function end(){
      if(!active)return;
      try{gl.endQuery(ext.TIME_ELAPSED_EXT);pending.push(active);}catch(_){gl.deleteQuery(active);dead=true;}finally{active=null;}
    }
    function report(){
      try{poll();}catch(_){}
      const sorted=samples.slice().sort((a,b)=>a-b),q=p=>sorted.length?+sorted[Math.ceil(sorted.length*p)-1].toFixed(3):null;
      return {label,supported:true,samples:sorted.length,p50:q(.5),p95:q(.95),p99:q(.99),max:q(1),disjoint,pending:pending.length};
    }
    function dispose(){
      try{if(active)end();discard();}catch(_){}dead=true;
    }
    return {begin,end,report,dispose};
  }
  global.ZTFlightGpuTimer={create};
})(typeof window!=='undefined'?window:globalThis);
