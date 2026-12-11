// CPU-only counterexamples for the new diagnostic gates and transparent calls.
// These fixtures do not qualify a browser run, source pixels or performance.
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {lifecycleIssues,captionIssues} from './contracts.mjs';
import {installGlassTrace54} from './page.mjs';
import {planTemplate} from './plan.mjs';

function complete(){return {
  atmosphereHook:true,profileHook:true,removeHook:true,timerHook:true,rendererCreates:1,rendererObserved:true,
  truncated:false,errors:[],finalRenderCount:1,finalRenderReturnAt:50000,profileAssignedAt:50001,
  releaseScheduledAt:50002,releaseDelay:850,releaseFiredAt:50852,disposeEnterAt:50853,disposeReturnAt:50880,
  removeEnterAt:50881,removeReturnAt:50882,releaseReturnAt:50883,removalObservedAt:50884,
  disposeReturned:true,removeReturned:true,releaseReturned:true,openingPresent:false,openingConnectedAfterRemove:false,
  profile:{completed:true,finishReason:'completed',filmSeconds:32.6,firstFrameMs:5000,samples:Array.from({length:101},()=>({})),
    scenes:Object.fromEntries(['arrival','santiago','glass','andes','ridge','travel','beijing','departure','unfold'].map(key=>[key,{count:1}]))}
};}
test('completed original lifecycle uses final production render through actual remove',()=>{
  const result=lifecycleIssues(complete(),planTemplate.protocol);assert.equal(result.qualified,true);assert.equal(result.actualFilmEndToRemoveMs,882);
});
test('late host profile receipt cannot reset the actual page five-second limit',()=>{
  const row=complete();for(const key of ['disposeReturnAt','removeEnterAt','removeReturnAt','releaseReturnAt','removalObservedAt'])row[key]+=6000;
  row.originalProfileConsoleHostMs=100000;assert(lifecycleIssues(row,planTemplate.protocol).issues.includes('original-five-second-stop-failed'));
});
test('late MutationObserver delivery is separate from actual remove timing',()=>{
  const row=complete();row.removalObservedAt+=8000;assert.equal(lifecycleIssues(row,planTemplate.protocol).qualified,true);
});
test('startup timeout, missing final render and absent scene remain negative',()=>{
  for(const mutate of [row=>{row.profile.firstFrameMs=12597;},row=>{row.finalRenderReturnAt=null;row.finalRenderCount=0;},row=>{delete row.profile.scenes.glass;}]){
    const row=complete();mutate(row);assert.equal(lifecycleIssues(row,planTemplate.protocol).qualified,false);
  }
});
test('cleanup cannot qualify from browser closure or a changed timer argument',()=>{
  const row=complete();row.releaseDelay=851;row.browserClosed=true;assert(lifecycleIssues(row,planTemplate.protocol).issues.includes('original-cleanup-delay-changed-or-not-observed'));
  row.releaseDelay=850;row.removeReturned=false;assert.equal(lifecycleIssues(row,planTemplate.protocol).qualified,false);
});
test('caption status without connected decoded actual artwork and bounds fails',()=>{
  const records=[['santiago','圣地亚哥'],['andes','安第斯'],['beijing','北京'],['digital','一束光']].map(([key,title])=>({
    scene:key,currentScene:key,actualTitle:title,shown:true,brush:true,actualArt:'yuwei-art',artComplete:true,artNaturalWidth:600,
    artConnected:true,artSource:'assets/atmosphere/title-art/'+key+'.svg?v=flight18',artRect:{width:100,height:50},
    titleRect:{right:300},englishRect:{width:200,right:400},englishSize:20,startMarker:'start',endMarker:'end',enteredAt:1,returnedAt:2
  }));
  assert.deepEqual(captionIssues(records,{width:1280,height:720,dpr:1}),[]);
  records[0].artConnected=false;records[1].englishSize=12;records[2].artRect.width=0;
  assert.equal(captionIssues(records,{width:1280,height:720,dpr:1}).length,3);
});

function syntheticPage(original){
  let clock=0;const calls={timers:[],infos:[],mutations:[],removes:0};
  class Element {constructor(){this.isConnected=true;}remove(){calls.removes++;this.isConnected=false;}}
  const opening=new Element(),sandbox={Element,
    performance:{timeOrigin:100000,now:()=>{clock+=.01;return clock;},mark:()=>{clock+=.01;return {startTime:clock};}},
    console:{info:(...args)=>calls.infos.push(args)},innerWidth:1280,innerHeight:720,devicePixelRatio:1,
    document:{getElementById:()=>opening.isConnected?opening:null,querySelector:()=>null},
    MutationObserver:class{constructor(callback){calls.mutations.push(callback);}observe(){}disconnect(){}},
    setTimeout:function(handler,delay,...args){calls.timers.push({handler,delay,args});return 77;}
  };
  sandbox.window=sandbox;vm.createContext(sandbox);
  const observer=readFileSync(fileURLToPath(new URL('./inputs/photo-source-observer48.js',import.meta.url)),'utf8').replace(/^export function /m,'function ');
  vm.runInContext(observer+'\ninstallPhotoSourceObserver();\n('+installGlassTrace54.toString()+')({duration:32.6});',sandbox);
  const api={create:function(){return original;}};sandbox.ZTAtmosphere=api;
  const renderer=api.create({closest:()=>opening});return {sandbox,calls,opening,renderer};
}
test('source observer and trace chain call original render once and preserve return and receiver',()=>{
  const token={},inputs=[];const original={render:function(...args){inputs.push({receiver:this,args});return token;},dispose(){}};
  const {sandbox,renderer}=syntheticPage(original);
  assert.equal(renderer.render(0,.2,-.4,true),token);assert.equal(inputs.length,1);assert.equal(inputs[0].receiver,renderer);
  assert.deepEqual(inputs[0].args,[0,.2,-.4,true]);assert.equal(sandbox.__photoSourceObserver.snapshot().renderCalls,1);
  const record=sandbox.__glassTrace54.snapshot();assert.equal(record.renderCount,1);assert.equal(record.errors.length,0);
});
test('an original render exception remains the exact exception with no repeat call',()=>{
  const failure=Error('original failure');let count=0;
  const {sandbox,renderer}=syntheticPage({render(){count++;throw failure;},dispose(){}});
  assert.throws(()=>renderer.render(0),error=>error===failure);assert.equal(count,1);
  assert.equal(sandbox.__glassTrace54.snapshot().renders[0].status,'threw');
});
test('original850 release and cleanup are called once with original timer result and arguments',()=>{
  let disposals=0;const {sandbox,renderer,calls,opening}=syntheticPage({render(){return false;},dispose(){disposals++;return 41;}});
  assert.equal(renderer.render(32.6),false);sandbox.ZTFlightProfile={completed:true,filmSeconds:32.6};
  const value={identity:true};function release(){renderer.dispose();opening.remove();}
  assert.equal(sandbox.setTimeout(release,850,value),77);assert.equal(calls.timers.length,1);
  assert.equal(calls.timers[0].delay,850);assert.equal(calls.timers[0].args[0],value);
  calls.timers[0].handler.call(sandbox,value);for(const callback of calls.mutations)callback();
  const record=sandbox.__glassTrace54.snapshot();assert.equal(disposals,1);assert.equal(calls.removes,1);
  assert.equal(record.releaseDelay,850);assert.equal(record.finalRenderCount,1);assert.equal(record.openingPresent,false);
  assert(record.removeReturnAt>=record.disposeReturnAt);assert.equal(record.errors.length,0);
});
