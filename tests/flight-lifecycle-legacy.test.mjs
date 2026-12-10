import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync,mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {installFlightLifecycle57} from '../build/flight-lifecycle-probe.mjs';
import {FLIGHT_LIFECYCLE_POLICY as policy,LEGACY_BASELINE_PROFILE_SOURCE as legacySource,assessFlightLifecycle} from '../build/flight-lifecycle-contract.mjs';
import {readPlaybackSourceIdentity} from '../build/flight-playback-source.mjs';

const bytes=readFileSync(new URL('./fixtures/main99-profile-schema-recorded.json',import.meta.url)),legacy=JSON.parse(bytes);
const actual54=JSON.parse(readFileSync(new URL('./fixtures/diagnostic54-lifecycle-recorded.json',import.meta.url)));
const clone=value=>structuredClone(value);
function syntheticRaw(){
  return {version:'flight-lifecycle57-v1',policy,installations:1,atmosphereAssignments:1,rendererCreates:1,rendererCreateReturns:1,rendererCreateThrows:0,renderersWrapped:1,openingBound:true,
    hooks:{atmosphere:true,profile:true,timer:true,remove:true},errors:[],truncated:false,
    finalRenderCalls:1,finalRenderCount:1,finalRenderThrows:0,profileAssignments:1,profileFinishReasonPresent:false,
    releaseSchedules:1,releaseScheduleReturns:1,releaseScheduleThrows:0,releaseFires:1,releaseReturns:1,releaseThrows:0,releaseReturned:true,
    disposeCalls:1,disposeReturns:1,disposeThrows:0,disposeReturned:true,disposeReleaseId:1,
    removeCalls:1,removeReturns:1,removeThrows:0,removeReturned:true,removeReleaseId:1,openingConnectedAfterRemove:false,...actual54.anchors};
}
function trial(){return {name:'baseline',sourceIdentity:{...legacySource,openingBytes:legacy.provenance.openingBytes,readErrors:[]}};}
test('literal main99 fixture has the independently read source/blob identity and no finishReason field',()=>{
  assert.equal(legacy.provenance.commit,legacySource.head);assert.equal(legacy.provenance.openingSha256,legacySource.openingSha256);
  assert.equal(legacy.provenance.baselineArtifactSha256,'4f1284c983bb77c7e55a1cf7b5648c4d1c8ed97dfea7a778662fb264013535f7');
  assert.equal(legacy.provenance.openingBytes,13007);assert.equal(legacy.provenance.openingHasFinishReasonToken,false);
  assert.equal(Object.hasOwn(legacy.profile,'finishReason'),false);assert.equal(legacy.profile.samples.length,630);
  assert.equal(legacy.profile.firstFrameMs,7242);assert.equal(legacy.profile.filmSeconds,32.6);assert.equal(legacy.profile.completed,true);
  assert.equal(legacy.profile.performanceGate.passed,false);
});
test('narrow double-identity baseline compatibility records legacy-missing-field without fabricating completed',()=>{
  const raw=syntheticRaw(),profile=clone(legacy.profile),result=assessFlightLifecycle(raw,profile,trial());
  assert.equal(result.qualified,true);assert.equal(result.profileSchema.finishReasonMode,'legacy-missing-field');
  assert.equal(result.profileSchema.legacyCompatibilityApplied,true);assert.equal('finishReason' in profile,false);
  assert.equal(profile.performanceGate.passed,false);assert.equal(result.originalFrameGateRecalculated,false);
});
test('candidate/previous/wrong HEAD/wrong opening hash/unreadable identity cannot use the baseline exemption',()=>{
  for(const change of [t=>{t.name='candidate';},t=>{t.name='previous';},t=>{t.sourceIdentity.head='0'.repeat(40);},t=>{t.sourceIdentity.openingSha256='0'.repeat(64);},t=>{t.sourceIdentity.readErrors=[{phase:'git-head'}];},t=>{delete t.sourceIdentity.readErrors;},t=>{delete t.sourceIdentity;}]){
    const t=trial();change(t);const result=assessFlightLifecycle(syntheticRaw(),legacy.profile,t);
    assert.equal(result.qualified,false);assert.equal(result.profileSchema.legacyCompatibilityApplied,false);
  }
});
test('only strict property absence qualifies: own undefined/null/other values and inherited fields are rejected',()=>{
  for(const value of [undefined,null,'','startup-timeout','completed']){
    const profile={...legacy.profile,finishReason:value};
    assert.equal(assessFlightLifecycle(syntheticRaw(),profile,trial()).qualified,false,String(value));
  }
  const inherited=Object.assign(Object.create({finishReason:undefined}),legacy.profile);
  assert.equal(assessFlightLifecycle(syntheticRaw(),inherited,trial()).qualified,false);
  assert.equal(assessFlightLifecycle({...syntheticRaw(),profileFinishReasonPresent:true},legacy.profile,trial()).qualified,false);
  assert.equal(assessFlightLifecycle({...syntheticRaw(),profileFinishReasonPresent:null},legacy.profile,trial()).qualified,false);
});
test('legacy schema omission never exempts natural final render, startup, scenes, original release or 5s stop',()=>{
  for(const [key,value] of [['finalRenderReturnAt',null],['finalRenderCount',0],['releaseDelay',851],['releaseSchedules',0],['disposeReturned',false],['removeReleaseId',null],['openingConnectedAfterRemove',true]]){
    assert.equal(assessFlightLifecycle({...syntheticRaw(),[key]:value},legacy.profile,trial()).qualified,false,key);
  }
  const slow=syntheticRaw();slow.removeReturnAt=slow.releaseReturnAt=slow.finalRenderReturnAt+5000.1;
  assert.equal(assessFlightLifecycle(slow,legacy.profile,trial()).qualified,false);
  for(const [key,value] of [['completed',false],['filmSeconds',0],['firstFrameMs',12000.1],['samples',[]],['scenes',{}]]){
    assert.equal(assessFlightLifecycle(syntheticRaw(),{...legacy.profile,[key]:value},trial()).qualified,false,key);
  }
});
test('page-side property-presence bit preserves explicit undefined even when JSON would omit its value',()=>{
  for(const present of [false,true]){
    class Element{remove(){}}
    const sandbox={Element,setTimeout(){},performance:{now:()=>0,timeOrigin:0}};sandbox.window=sandbox;
    vm.createContext(sandbox);vm.runInContext('('+installFlightLifecycle57.toString()+')('+JSON.stringify(policy)+')',sandbox);
    const profile={completed:true};if(present)profile.finishReason=undefined;sandbox.ZTFlightProfile=profile;
    const serial=JSON.parse(JSON.stringify(sandbox.__flightLifecycle57.snapshot()));
    assert.equal(serial.profileFinishReasonPresent,present);assert.equal(sandbox.ZTFlightProfile,profile);
  }
});
test('host source reader checks actual local HEAD and original opening bytes, and missing data remains explicit',()=>{
  const root=resolve(dirname(fileURLToPath(import.meta.url)),'..'),identity=readPlaybackSourceIdentity(root);
  // The production file stays untouched on this task's exact55 parent, but this
  // read remains valid if the build-only patch is later committed/cherry-picked.
  assert.match(identity.head,/^[0-9a-f]{40}$/);assert.equal(identity.openingSha256,createHash('sha256').update(readFileSync(resolve(root,'assets/opening.js'))).digest('hex'));
  assert.equal(identity.readErrors.length,0);
  const empty=mkdtempSync(resolve(tmpdir(),'flight-lifecycle57-empty-'));
  try{const absent=readPlaybackSourceIdentity(empty);assert.equal(absent.head,null);assert.equal(absent.openingSha256,null);assert.equal(absent.readErrors.length,2);}
  finally{rmSync(empty,{recursive:true,force:true});}
});
