import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {installFlightLifecycle57} from '../build/flight-lifecycle-probe.mjs';
import {FLIGHT_LIFECYCLE_POLICY,assessFlightLifecycle,recordedRendererIdentity} from '../build/flight-lifecycle-contract.mjs';
import {closeFlightTrial} from '../build/flight-trial-close.mjs';
import {buildFlightSourceInit58} from '../build/flight-source-observer58.mjs';
import {FLIGHT_PHOTO_HEADS58} from '../build/flight-source-evidence58.mjs';

const source=readFileSync(new URL('../build/flight-e2e.mjs',import.meta.url),'utf8');
const old=JSON.parse(readFileSync(new URL('./fixtures/diagnostic54-lifecycle-recorded.json',import.meta.url)));
const legacy=JSON.parse(readFileSync(new URL('./fixtures/main99-profile-schema-recorded.json',import.meta.url)));
const clone=value=>structuredClone(value);
function fullFixture(options={}){
  // Explicit synthetic lifecycle57 mechanism counters around literal54 anchors;
  // this exercises host collection only and is not a browser or hardware trial.
  const raw={version:'flight-lifecycle57-v1',policy:FLIGHT_LIFECYCLE_POLICY,timeOrigin:0,installations:1,
    atmosphereAssignments:1,rendererCreates:1,rendererCreateReturns:1,rendererCreateThrows:0,renderersWrapped:1,openingBound:true,
    hooks:{atmosphere:true,profile:true,timer:true,remove:true},errors:[],truncated:false,
    finalRenderCalls:1,finalRenderCount:1,finalRenderThrows:0,profileAssignments:1,profileFinishReasonPresent:!options.legacy,
    releaseSchedules:1,releaseScheduleReturns:1,releaseScheduleThrows:0,releaseFires:1,releaseReturns:1,releaseThrows:0,releaseReturned:true,
    disposeCalls:1,disposeReturns:1,disposeThrows:0,disposeReturned:true,disposeReleaseId:1,
    removeCalls:1,removeReturns:1,removeThrows:0,removeReturned:true,removeReleaseId:1,openingConnectedAfterRemove:false,...old.anchors};
  if(options.missingEnd)raw.finalRenderReturnAt=null;
  const profile=options.legacy?legacy.profile:old.profile;
  const report={samples:profile.samples,waits:[],longTasks:[],lastT:32.6,seen:true,internal:clone(profile),lifecycle:raw,photoSources:{syntheticHostCollectionFixture:true}};
  const events=[],files=new Map(),listeners=new Map(),finals=new Map();let initContent;
  const originalError=options.waitError??null;
  const pointReader=()=>{};
  const page={async route(){events.push('route');},on(name,fn){listeners.set(name,fn);},async addInitScript(value){events.push('init');initContent=value.content;},
    async goto(){events.push('goto');},async waitForFunction(fn,arg,config){events.push('original-ended-wait');assert.equal(config.timeout,180000);if(originalError)throw originalError;},
    async evaluate(fn){if(fn===pointReader){events.push('point-identity-read');return {original:true};}events.push('existing-report-evaluate');return clone(report);}};
  const browser={version(){events.push('existing-browser-version');return 'fixture-browser';},async newContext(){return {async newPage(){return page;}};},
    async close(){events.push('browser-close');if(options.lateError)listeners.get('pageerror')?.(new Error('fixture late pageerror'));if(options.browserCloseError)throw options.browserCloseError;}};
  const site={url:'http://fixture.invalid',async close(){events.push('server-close');}};
  const sandbox={console:{log(){},error(){}},assert,resolve,URL,out:'/fixture-artifacts',native:false,target:60,testWidth:1280,testHeight:720,testDpr:1,
    process:{env:{}},FLIGHT_LIFECYCLE_POLICY,installFlightLifecycle57,assessFlightLifecycle,recordedRendererIdentity,closeFlightTrial,
    readPlaybackSourceIdentity:()=>{events.push('host-source-identity');return options.legacy?{head:legacy.provenance.commit,openingSha256:legacy.provenance.openingSha256,openingBytes:legacy.provenance.openingBytes,readErrors:[]}:{head:'f6036800d7db87f649fc7bcedfebfe82d4d1dbac',openingSha256:'fixture-new-opening',readErrors:[]};},
    FLIGHT_PHOTO_HEADS58,buildFlightSourceInit58,
    readFlightPhotoManifest58:async()=>{events.push('host-photo-manifest');return {qualified:true,readErrors:[]};},
    revalidateFlightPhotoManifest58:async(_root,_manifest,closure)=>{
      const closed=closure.browserClosed===true&&closure.serverClosed===true;
      events.push(closed?'post-close-source-revalidate':'blocked-source-revalidation');
      if(closed){assert(events.includes('browser-close'));assert(events.includes('server-close'));}
      return {qualified:closed,blocked:!closed};
    },
    assessFlightPhotoSources58:raw=>{events.push('pure-source-assessment');return {qualified:raw?.syntheticHostCollectionFixture===true&&!options.sourceAssessmentFailure};},
    fullTrialRecords:finals,readCanonicalPointIdentity:pointReader,serve:async()=>site,browser:async()=>browser,
    stats:values=>({count:values.length}),
    writeFileSync(path,text){events.push('write:'+path.split('/').at(-1));files.set(path,JSON.parse(text));},
    captureFailure:async(page,name,errors,error,onState)=>{events.push('existing-failure-capture');assert.equal(error,originalError??error);onState({lifecycle:clone(raw),lifecycleProfile:clone(report.internal),photoSources:clone(report.photoSources)});}};
  const originalProbe=source.slice(source.indexOf('const installOriginalFullPlaybackProbe='),source.indexOf('const fullTrialRecords='));
  const fullFunction=source.slice(source.indexOf('async function fullPlayback('),source.indexOf('async function seekChecks('));
  vm.createContext(sandbox);vm.runInContext(originalProbe+'\n'+fullFunction+'\nthis.invoke=fullPlayback;',sandbox);
  return {events,files,finals,report,invoke:(name='candidate')=>sandbox.invoke('/fixture-checkout',name),get initContent(){return initContent;}};
}
test('ordinary full saves raw lifecycle before assertions/source hashing and keeps one original init/wait/report flow',async()=>{
  const f=fullFixture(),result=await f.invoke();
  assert.equal(result.lifecycle.qualified,true);assert.equal(result.internal.performanceGate.passed,false);
  assert.equal(f.events.filter(event=>event==='init').length,1);assert.equal(f.events.filter(event=>event==='original-ended-wait').length,1);
  assert.equal(f.events.filter(event=>event==='existing-report-evaluate').length,1);
  assert(f.events.indexOf('host-source-identity')<f.events.indexOf('existing-browser-version'));
  assert(f.events.indexOf('host-photo-manifest')<f.events.indexOf('existing-browser-version'));
  assert(f.events.indexOf('write:candidate-photo-sources-ended.json')<f.events.indexOf('browser-close'));
  assert(f.events.indexOf('server-close')<f.events.indexOf('post-close-source-revalidate'));
  assert.equal(result.photoSources.qualified,true);
  assert(f.events.indexOf('write:candidate-lifecycle.json')<f.events.indexOf('point-identity-read'));
  assert(f.events.indexOf('write:candidate-lifecycle.json')<f.events.indexOf('write:candidate-lifecycle-contract.json'));
  assert(f.initContent.indexOf('flight-lifecycle57-v1')<f.initContent.indexOf('const samples=[],waits=[],longTasks=[]'));
  assert.equal(result.rendererIdentity.earth.originalGateHardware,'software');assert.match(result.rendererIdentity.earth.renderer,/SwiftShader/);
  const final=f.files.get('/fixture-artifacts/candidate-final.json');assert.equal(final.trialClosure.passed,true);assert.equal(final.lifecycle.hostReceiptIsStopAnchor,false);
});
test('an unclosed owned browser blocks source revalidation and retains the failed trial closure',async()=>{
  const error=new Error('fixture browser close failure'),f=fullFixture({browserCloseError:error});
  await assert.rejects(f.invoke(),/fixture browser close failure/);
  assert(f.events.includes('blocked-source-revalidation'));
  assert(!f.events.includes('post-close-source-revalidate'));
  const final=f.files.get('/fixture-artifacts/candidate-final.json');
  assert.equal(final.trialClosure.closure.browser.closed,false);
  assert.equal(final.trialClosure.closure.server.closed,true);
  assert.equal(final.photoSources.qualified,false);
});
test('a reference with invalid actual source records cannot be returned as a qualified comparison',async()=>{
  const f=fullFixture({sourceAssessmentFailure:true});
  await assert.rejects(f.invoke('previous'),/submitted-source contract failed after closure/);
  const final=f.files.get('/fixture-artifacts/previous-final.json');
  assert.equal(final.trialClosure.closure.browser.closed,true);
  assert.equal(final.trialClosure.closure.server.closed,true);
  assert.equal(final.photoSources.qualified,false);
  assert(f.events.indexOf('write:previous-photo-sources-ended.json')<f.events.indexOf('server-close'));
});
test('missing actual final-render anchor fails even after successful browser/server closure and preserves raw evidence',async()=>{
  const f=fullFixture({missingEnd:true});await assert.rejects(f.invoke(),/original 5s page-clock stop gate/);
  const raw=f.files.get('/fixture-artifacts/candidate-lifecycle.json');assert.equal(raw.lifecycle.finalRenderReturnAt,null);
  assert(f.files.has('/fixture-artifacts/candidate-lifecycle-failure.json'));
  const final=f.files.get('/fixture-artifacts/candidate-final.json');assert.equal(final.lifecycle.qualified,false);assert.equal(final.lifecycle.actualFilmEndToRemoveMs,null);
  assert.equal(final.trialClosure.closure.browser.closed,true);assert.equal(final.trialClosure.closure.server.closed,true);assert.equal(final.trialClosure.passed,false);
});
test('original wait failure reuses existing failure capture and keeps partial values before finally closes',async()=>{
  const error=new Error('original wait timeout'),f=fullFixture({waitError:error,missingEnd:true});
  await assert.rejects(f.invoke(),actual=>actual===error);
  assert.equal(f.events.filter(event=>event==='existing-report-evaluate').length,0);
  assert.equal(f.events.filter(event=>event==='existing-failure-capture').length,1);
  assert(f.events.indexOf('write:candidate-lifecycle-failure.json')<f.events.indexOf('browser-close'));
  const final=f.files.get('/fixture-artifacts/candidate-final.json');assert.equal(final.lifecycleArtifacts.phase,'failure');assert.equal(final.lifecycle.qualified,false);
  assert.equal(final.trialClosure.primaryError,String(error));assert.equal(final.errors.length,0);
});
test('late real pageerror remains in final closure evidence and cannot become a successful ledger trial',async()=>{
  const f=fullFixture({lateError:true});await assert.rejects(f.invoke(),/fixture late pageerror/);
  const final=f.files.get('/fixture-artifacts/candidate-final.json');assert.equal(final.lifecycle.qualified,true);
  assert.equal(final.trialClosure.passed,false);assert.deepEqual(final.trialClosure.latePageErrors,['Error: fixture late pageerror']);
  assert.equal(f.finals.get('candidate').trialClosure.passed,false);
});
test('exact legacy baseline keeps literal absent finishReason but must still pass every actual lifecycle anchor',async()=>{
  const f=fullFixture({legacy:true}),result=await f.invoke('baseline');
  assert.equal(result.lifecycle.qualified,true);assert.equal(result.lifecycle.profileSchema.finishReasonMode,'legacy-missing-field');
  assert.equal('finishReason' in result.internal,false);
  const raw=f.files.get('/fixture-artifacts/baseline-lifecycle.json');assert.equal('finishReason' in raw.profile,false);
  assert.equal(raw.sourceIdentity.head,legacy.provenance.commit);assert.equal(raw.lifecycle.profileFinishReasonPresent,false);
  const broken=fullFixture({legacy:true,missingEnd:true});await assert.rejects(broken.invoke('baseline'),/original 5s page-clock stop gate/);
  assert.equal(broken.files.get('/fixture-artifacts/baseline-final.json').lifecycle.qualified,false);
});
test('the historical missing field is never accepted for candidate or previous',async()=>{
  for(const name of ['candidate','previous']){
    const f=fullFixture({legacy:true});await assert.rejects(f.invoke(name),/original-full-film-not-completed/);
    assert.equal(f.files.get('/fixture-artifacts/'+name+'-final.json').lifecycle.profileSchema.legacyCompatibilityApplied,false);
  }
});
