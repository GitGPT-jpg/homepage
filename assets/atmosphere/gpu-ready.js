// Bounded, non-blocking GPU readiness check for opening preparation only.
// Never wait synchronously for GPU completion in a playback frame.
(function(global){
  'use strict';
  async function wait(gl,timeoutMs=450,alive=()=>true){
    const start=performance.now();
    const result=status=>({status,ms:Math.round(performance.now()-start)});
    if(!alive())return result('cancelled');
    if(typeof gl.fenceSync!=='function'||typeof gl.clientWaitSync!=='function')return result('unsupported');
    let fence=null;
    try{
      fence=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0);
      if(!fence)return result('unavailable');
      gl.flush();
      for(;;){
        if(!alive()||gl.isContextLost())return result('cancelled');
        // Zero timeout: test readiness, never force a synchronous GPU wait.
        const status=gl.clientWaitSync(fence,0,0);
        if(status===gl.ALREADY_SIGNALED||status===gl.CONDITION_SATISFIED)return result('ready');
        if(status===gl.WAIT_FAILED)return result('failed');
        if(performance.now()-start>=timeoutMs)return result('timeout');
        await new Promise(resolve=>setTimeout(resolve,Math.min(12,Math.max(1,timeoutMs-(performance.now()-start)))));
      }
    }catch(_){return result('failed');}
    finally{if(fence)try{gl.deleteSync(fence);}catch(_){}}
  }
  global.ZTFlightGpuReady={wait};
})(window);
