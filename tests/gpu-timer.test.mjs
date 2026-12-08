import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const window={};runInNewContext(readFileSync(new URL('../assets/atmosphere/gpu-timer.js',import.meta.url),'utf8'),{window});
const {create}=window.ZTFlightGpuTimer;
test('profiling disabled by default, unsupported extension explicit',()=>{
  assert.equal(create({},'orbit'),null);
  assert.equal(create({getExtension:()=>null},'orbit',true).report().supported,false);
});
test('sample asynchronously and only read a query result after availability',()=>{
  let ready=false,reads=0,deleted=0,disjoint=false;
  const ext={GPU_DISJOINT_EXT:1,TIME_ELAPSED_EXT:2};
  const gl={QUERY_RESULT_AVAILABLE:3,QUERY_RESULT:4,getExtension:()=>ext,isContextLost:()=>false,getParameter:()=>disjoint,createQuery:()=>({}),beginQuery(){},endQuery(){},deleteQuery(){deleted++;},getQueryParameter(q,p){if(p===3)return ready;assert(ready);reads++;return 2500000;}};
  const timer=create(gl,'orbit',true);
  timer.begin();timer.end();
  assert.equal(timer.report().samples,0);assert.equal(reads,0);
  ready=true;const r=timer.report();assert.equal(r.samples,1);assert.equal(r.p95,2.5);assert.equal(deleted,1);
  for(let i=0;i<12;i++){timer.begin();timer.end();}
  ready=false;disjoint=true;assert.equal(timer.report().disjoint,1);
  timer.dispose();
});
