import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {resolve} from 'node:path';
import {assertCiIdentity,candidateFactory,fixtureRoutes,closeResources,completionIssues} from './run.mjs';

test('candidate writer gate binds the actual CI SHA, first attempt and exact Node runtime',()=>{
  const head='c1d08ea9bf2a089f3e02ba7a13ace774e832b880';
  const env={GITHUB_ACTIONS:'true',GITHUB_SHA:head,GITHUB_RUN_ID:'48269262754',GITHUB_RUN_ATTEMPT:'1'};
  assert.deepEqual(assertCiIdentity(head,env,'22.23.5'),{sha:head,runId:env.GITHUB_RUN_ID,attempt:'1'});
  for(const change of [{GITHUB_ACTIONS:undefined},{GITHUB_SHA:'a03573a985d4c7b0e95070584db0e2f0eebfb5e8'},{GITHUB_RUN_ATTEMPT:'2'},{GITHUB_RUN_ID:undefined}]){
    assert.throws(()=>assertCiIdentity(head,{...env,...change},'22.23.5'));
  }
  assert.throws(()=>assertCiIdentity(head,env,'24.22.3'));
});

test('the frozen A factory comes from the current candidate export, with exact source bytes',()=>{
  const source=readFileSync(new URL('../../assets/atmosphere/photos.js',import.meta.url),'utf8');
  const factory=candidateFactory(source);
  assert(source.includes(factory.text));assert(factory.text.includes('getPropertyPriority'));
  assert.equal(factory.bytes,Buffer.byteLength(factory.text));
  assert.equal(factory.sha256,createHash('sha256').update(factory.text).digest('hex'));
  const different=candidateFactory(source.replace('reuses++;','reuses+=1;'));
  assert.notEqual(different.sha256,factory.sha256);
  assert.throws(()=>candidateFactory('window.ZTPhotos={};'));
});

test('the immutable fixture49 URL resolves to actual candidate A while original35 remains the oracle',()=>{
  const candidate=resolve('/candidate/assets/atmosphere/photos.js'),reference=resolve('/candidate/diagnostics/photo-writer54-semantics');
  const routes=fixtureRoutes(candidate,reference);
  assert.equal(routes.size,4);
  assert.equal(routes.get('/inputs/photos49.js').file,candidate);
  assert.equal(routes.get('/inputs/photos49.js').role,'candidate55-actual-export');
  assert.notEqual(routes.get('/inputs/photos49.js').file,resolve(reference,'inputs/photos49.js'));
  assert.equal(routes.get('/inputs/legacy35-set.js').file,resolve(reference,'inputs/legacy35-set.js'));
  assert.equal(routes.get('/page.js').file,resolve(reference,'page.js'));
});

test('both resource-close failures and genuine late page errors remain in the final gate',async()=>{
  const errors=[],calls=[];
  const browser={async close(){calls.push('browser');errors.push('late-browser-pageerror');throw Error('browser close rejected');}};
  const server={close(callback){calls.push('server');queueMicrotask(()=>{errors.push('late-server-pageerror');callback(Error('server close rejected'));});}};
  const closed=await closeResources({browser,server,pageErrors:errors},{browserCloseMs:1000,serverCloseMs:1000});
  assert.deepEqual(calls,['browser','server']);assert.equal(closed.browserClosed,false);assert.equal(closed.serverClosed,false);
  assert.deepEqual(closed.latePageErrors,['late-browser-pageerror','late-server-pageerror']);
  assert.deepEqual(closed.closureErrors.map(row=>row.resource),['browser','server']);
});

test('an unresolved browser close is bounded and still attempts the original HTTP close',async()=>{
  let serverCalls=0;
  const closed=await closeResources({browser:{close(){return new Promise(()=>{});}},server:{close(callback){serverCalls++;callback();}},pageErrors:[]},
    {browserCloseMs:1,serverCloseMs:1000});
  assert.equal(serverCalls,1);assert.equal(closed.browserClosed,false);assert.equal(closed.serverClosed,true);
  assert.match(closed.closureErrors[0].error,/Owned browser close timed out/);
});

test('full movie permission requires every fixed case, semantic equivalence, closed resources and unchanged actual source',()=>{
  const result={browserLaunches:1,contexts:1,pages:1,browserClosed:true,serverClosed:true,sourceUnchanged:true,executionComplete:true,browserIdentityMatched:true,
    pageErrors:[],requestFailures:[],httpErrors:[],unexpectedRequests:[],serverErrors:[],fatalErrors:[],closureErrors:[],latePageErrors:[]};
  const summary={qualified:true,expectedCases:66,observedCases:66,semanticEquivalencePassed:true};
  assert.deepEqual(completionIssues(result,summary),[]);
  for(const change of [{sourceUnchanged:false},{browserClosed:false},{serverClosed:false},{browserIdentityMatched:false},{contexts:2},{latePageErrors:['late']},{closureErrors:undefined}]){
    assert(completionIssues({...result,...change},summary).length>0);
  }
  assert(completionIssues(result,{...summary,observedCases:65}).includes('fixed66-cases-incomplete'));
  assert.deepEqual(completionIssues(result,{...summary,semanticEquivalencePassed:false}),['semantic-counterexample-or-missing-equivalence']);
});
