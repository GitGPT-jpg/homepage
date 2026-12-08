import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const window={};
runInNewContext(readFileSync(new URL('../assets/atmosphere/gpu-ready.js',import.meta.url),'utf8'),{window,performance,setTimeout});
function mock(statuses){
  let calls=[],deleted=0,flushed=0;
  const gl={SYNC_GPU_COMMANDS_COMPLETE:1,ALREADY_SIGNALED:2,CONDITION_SATISFIED:3,TIMEOUT_EXPIRED:4,WAIT_FAILED:5,
    fenceSync:()=>({}),flush:()=>flushed++,isContextLost:()=>false,
    clientWaitSync(f,flags,timeout){calls.push([flags,timeout]);return statuses.length>1?statuses.shift():statuses[0];},
    deleteSync:()=>deleted++};
  return {gl,calls,stats:()=>({deleted,flushed})};
}
test('wait polls without a blocking timeout and releases a completed fence',async()=>{
  const m=mock([4,4,3]);
  const r=await window.ZTFlightGpuReady.wait(m.gl,100);
  assert.equal(r.status,'ready');assert.equal(m.calls.length,3);
  assert(m.calls.every(([flags,timeout])=>flags===0&&timeout===0));
  assert.deepEqual(m.stats(),{deleted:1,flushed:1});
});
test('expired preflight proceeds and deletes the fence',async()=>{
  const m=mock([4]);const r=await window.ZTFlightGpuReady.wait(m.gl,15);
  assert.equal(r.status,'timeout');assert.equal(m.stats().deleted,1);
});
test('cancelled, failed, unavailable and unsupported drivers do not block playback',async()=>{
  const m=mock([5]);
  assert.equal((await window.ZTFlightGpuReady.wait(m.gl)).status,'failed');
  assert.equal(m.stats().deleted,1);
  assert.equal((await window.ZTFlightGpuReady.wait(m.gl,450,()=>false)).status,'cancelled');
  assert.equal((await window.ZTFlightGpuReady.wait({})).status,'unsupported');
  assert.equal((await window.ZTFlightGpuReady.wait({...m.gl,fenceSync:()=>null})).status,'unavailable');
});
