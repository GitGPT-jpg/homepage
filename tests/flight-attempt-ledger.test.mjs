import test from 'node:test';
import assert from 'node:assert/strict';
import {createFlightAttemptLedger} from '../build/flight-attempt-ledger.mjs';

function fixture(names=['candidate','candidate-2','candidate-3']){
  const writes=[];const ledger=createFlightAttemptLedger(names,{persist:value=>writes.push(structuredClone(value))});
  return {ledger,writes};
}
test('three original invocations retain all false frame gates without a retry or early stop',async()=>{
  const {ledger,writes}=fixture(),results=[],called=[];
  for(const name of ['candidate','candidate-2','candidate-3']){
    const result={name,internal:{performanceGate:{passed:false}},lifecycle:{qualified:true}};
    const actual=await ledger.run(name,async()=>{called.push(name);return result;});assert.equal(actual,result);
    ledger.validation(name,true);results.push(actual);
  }
  ledger.finish();assert.deepEqual(called,['candidate','candidate-2','candidate-3']);assert.equal(results.every(row=>row.internal.performanceGate.passed),false);
  const final=writes.at(-1);assert.equal(final.finished,true);assert.equal(final.workflowError,null);
  assert.deepEqual(final.attempts.map(row=>row.status),['returned','returned','returned']);
  assert.deepEqual(final.attempts.map(row=>row.playbackCalls),[1,1,1]);assert(final.attempts.every(row=>row.evidence.originalGate.passed===false));
});
test('second original invocation throw keeps its identity and the third remains not-run',async()=>{
  const {ledger}=fixture(),original={failure:'original second trial'},called=[];
  let caught;
  try{
    for(const name of ['candidate','candidate-2','candidate-3'])await ledger.run(name,async()=>{called.push(name);if(name==='candidate-2')throw original;return {name};});
  }catch(error){caught=error;assert.equal(error,original);}finally{ledger.finish(caught);}
  assert.deepEqual(called,['candidate','candidate-2']);
  assert.deepEqual(ledger.snapshot().attempts.map(row=>row.status),['returned','threw','not-run']);
  assert.deepEqual(ledger.snapshot().attempts.map(row=>row.playbackCalls),[1,1,0]);
  assert.match(ledger.snapshot().attempts[2].notRunReason,/stopped before invocation/);
});
test('candidate functional validation failure stops where the caller stopped and records remaining attempts',async()=>{
  const {ledger}=fixture(),error=new Error('original native/source assertion');
  const candidate=await ledger.run('candidate',async()=>({name:'candidate'}));
  ledger.validation(candidate.name,false,error);ledger.finish(error);
  assert.equal(ledger.snapshot().attempts[0].candidateValidation,'failed');
  assert.deepEqual(ledger.snapshot().attempts.map(row=>row.status),['returned','not-run','not-run']);
});
test('reference failure can be retained while the original caller proceeds to candidate',async()=>{
  const {ledger}=fixture(['baseline','previous','candidate']),error=new Error('baseline failed');
  try{await ledger.run('baseline',async()=>{throw error;});}catch(e){assert.equal(e,error);}
  await ledger.run('previous',async()=>({name:'previous'}));await ledger.run('candidate',async()=>({name:'candidate'}));ledger.finish(error);
  assert.deepEqual(ledger.snapshot().attempts.map(row=>row.status),['threw','returned','returned']);
});
test('a trial cannot be retried or added to choose three successful attempts',async()=>{
  const {ledger}=fixture();let calls=0;await ledger.run('candidate',async()=>{calls++;return {};});
  await assert.rejects(ledger.run('candidate',async()=>{calls++;}),/cannot be retried/);
  await assert.rejects(ledger.run('candidate-4',async()=>{calls++;}),/Unplanned/);assert.equal(calls,1);
});
test('late closure evidence and original false gate are copied without filling missing page anchors',async()=>{
  const saved=[],evidence={originalGate:{passed:false},lifecycle:{qualified:false,actualFilmEndToRemoveMs:null},trialClosure:{passed:false,latePageErrors:['late error']}};
  const ledger=createFlightAttemptLedger(['candidate'],{persist:row=>saved.push(structuredClone(row)),evidenceFor:()=>evidence});
  const error=new Error('late closure failure');await assert.rejects(ledger.run('candidate',async()=>{throw error;}),value=>value===error);ledger.finish(error);
  assert.deepEqual(saved.at(-1).attempts[0].evidence,evidence);assert.equal(saved.at(-1).hostClockIsStopAnchor,false);
});
test('ledger persistence failure never masks an original trial/validation throw',async()=>{
  let writes=0;const original={toString(){throw Error('do not replace original error');}};
  const ledger=createFlightAttemptLedger(['candidate'],{persist(){writes++;if(writes>2)throw Error('disk full');}});
  await assert.rejects(ledger.run('candidate',async()=>{throw original;}),value=>value===original);
  assert.doesNotThrow(()=>ledger.validation('candidate',false,original));assert.doesNotThrow(()=>ledger.finish(original));
  assert.equal(ledger.snapshot().attempts[0].error,'unprintable original error');
});
