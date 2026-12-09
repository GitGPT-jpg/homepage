import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
function setup(){
  let time=10,ready=false,disjoint=false,deleted=0,reads=0;
  const window={performance:{now:()=>time}};
  runInNewContext(readFileSync(new URL('../assets/atmosphere/gpu-timer.js',import.meta.url),'utf8'),{window});
  const ext={GPU_DISJOINT_EXT:1,TIME_ELAPSED_EXT:2};
  const gl={QUERY_RESULT_AVAILABLE:3,QUERY_RESULT:4,getExtension:()=>ext,isContextLost:()=>false,getParameter:()=>disjoint,createQuery:()=>({}),beginQuery(){},endQuery(){},deleteQuery(){deleted++;},getQueryParameter(q,p){if(p===3)return ready;assert(ready,'must not synchronously read unavailable query');reads++;return 4200000;}};
  return {window,gl,create:window.ZTFlightGpuTimer.create,setTime:v=>time=v,setReady:v=>ready=v,setDisjoint:v=>disjoint=v,deleted:()=>deleted,reads:()=>reads};
}
test('detail is opt-in and does not change default cadence',()=>{
  const s=setup(),timer=s.create(s.gl,'orbit',true);
  s.setReady(true);
  for(let i=0;i<24;i++){timer.begin();timer.end();}
  const r=timer.report();
  assert.equal(r.samples,2);assert.equal(r.timeline,undefined);
  timer.dispose();
});
test('resolved GPU query retains actual submission frame rather than later polling frame',()=>{
  const s=setup(),timer=s.create(s.gl,'orbit',true,true);
  s.window.ZTFlightGpuTimelineFrame={frame:17,t:1.75};
  timer.begin();timer.end({path:'analytic',scissorPixels:921600});
  s.window.ZTFlightGpuTimelineFrame={frame:99,t:24.3};
  s.setTime(100);assert.equal(timer.report().samples,0);assert.equal(s.reads(),0);
  s.setReady(true);
  const r=timer.report(),record=r.timeline.records[0];
  assert.equal(record.frame,17);assert.equal(record.t,1.75);assert.equal(record.path,'analytic');
  assert.equal(record.submittedAt,10);assert.equal(record.observedAt,100);assert.equal(record.gpuMs,4.2);
  assert.equal(record.scissorPixels,921600);assert.equal(r.timeline.submitted,1);
  timer.dispose();assert.equal(s.deleted(),1);
});
test('bounded pending queries report missing observations instead of inventing times',()=>{
  const s=setup(),timer=s.create(s.gl,'points',true,true);
  for(let i=0;i<30;i++){s.window.ZTFlightGpuTimelineFrame={frame:i+1,t:i/60};timer.begin();timer.end({path:'points'});}
  let r=timer.report();assert.equal(r.samples,0);assert.equal(r.pending,8);assert.equal(r.timeline.submitted,8);
  assert.equal(r.timeline.intervalSkipped,20);assert.equal(r.timeline.capacitySkipped,2);assert.equal(s.reads(),0);
  s.setDisjoint(true);r=timer.report();assert.equal(r.pending,0);assert.equal(r.timeline.invalidated,8);assert.equal(r.samples,0);
  assert.equal(s.deleted(),8);
  timer.dispose();
});
test('detailed query still requires explicit profiling and handles absent timer extension',()=>{
  const s=setup();
  assert.equal(s.create(s.gl,'orbit',false,true),null);
  assert.equal(s.create({getExtension:()=>null},'orbit',true,true).report().supported,false);
});
