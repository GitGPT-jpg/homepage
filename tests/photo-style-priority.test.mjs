import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const bytes=readFileSync(new URL('./fixtures/photo-writer54-priority-records.json',import.meta.url));
const sha=value=>createHash('sha256').update(value).digest('hex');
assert.equal(sha(bytes),'3eec2b70a32747b539c4e6519e4ab773660f01dcfc459c79e9e23364c923e164');
const fixture=JSON.parse(bytes);
assert.equal(fixture.records.length,16);
assert.equal(sha(fixture.legacy35Source),'73f4e247b1e42bb88ad08dc6f9ca5084e8a4b60316f9efc3e34734808fa62a73');
const window={};
runInNewContext(readFileSync(new URL('../assets/atmosphere/photos.js',import.meta.url),'utf8'),{window});
const legacy=runInNewContext('('+fixture.legacy35Source+')');

// This small model replays the serialized declaration/priority states already
// observed in real54. It does not simulate computed style or replace the next
// real-browser comparison. The oracle is the original35 function and record.B.
function declaration(record,{api='native'}={}){
  let value='',priority='',writes=0;
  const reads=[],style={};
  Object.defineProperty(style,record.idl,{get(){return value;},set(next){
    writes++;value=next===record.requested?record.referenceStages.prime.B.serialized:String(next);priority='';
  }});
  if(api!=='missing')style.getPropertyPriority=function(property){
    reads.push(property);
    if(api==='throws')throw Error('priority unavailable');
    if(api==='unknown')return undefined;
    return property===record.property?priority:'';
  };
  return {style,reads,writes:()=>writes,snapshot:()=>({serialized:value,priority}),
    external(next,nextPriority){value=next;priority=nextPriority;}};
}
const declarationState=value=>({serialized:value.serialized,priority:value.priority});

for(const family of ['plane-transform','clip-polygon','mask-gradient','opacity-noncanonical-control']){
  test('recorded54 '+family+' priority-only/cssText counterexamples recover original35 declaration semantics',()=>{
    const records=fixture.records.filter(record=>record.family===family);
    assert.equal(records.length,3);
    for(const record of records){
      assert.equal(record.originalEquivalent,false);
      const candidate=window.ZTPhotos.createStyleWriter(),a=declaration(record),b=declaration(record);
      candidate.set(a,record.idl,record.requested);legacy(b,record.idl,record.requested);
      assert.deepEqual(a.snapshot(),declarationState(record.referenceStages.prime.B));
      for(const node of [a,b])node.external(record.referenceStages['external-mutation'].B.serialized,'important');
      assert.deepEqual(a.snapshot(),declarationState(record.referenceStages['external-mutation'].B));
      assert.equal(candidate.set(a,record.idl,record.requested),true,record.id+' must perform the original assignment');
      legacy(b,record.idl,record.requested);
      assert.deepEqual(a.snapshot(),b.snapshot());
      assert.deepEqual(a.snapshot(),declarationState(record.referenceStages['request-after-external'].B));
      assert.equal(candidate.set(a,record.idl,record.requested),false,record.id+' may reuse the now-normal declaration');
      legacy(b,record.idl,record.requested);
      assert.deepEqual(a.snapshot(),b.snapshot());
      assert.deepEqual(a.snapshot(),declarationState(record.referenceStages['repeat-after-external'].B));
      assert.deepEqual(a.reads,[record.property,record.property],'priority queries must use real CSS names');
      assert.equal(a.writes(),2);
      assert.equal(candidate.diagnostics().styleWrites,2);
      assert.equal(candidate.diagnostics().styleReuses,1);
      assert.equal(candidate.diagnostics().avoidedSerializationWrites,1);
    }
  });
}

test('already-canonical production values retain important exactly as original35 without a priority read',()=>{
  const records=fixture.records.filter(record=>record.originalEquivalent);
  assert.equal(records.length,4);
  for(const record of records){
    const candidate=window.ZTPhotos.createStyleWriter(),a=declaration(record),b=declaration(record);
    Object.defineProperty(a.style,'getPropertyPriority',{get(){throw Error('Canonical values must not consult priority');}});
    candidate.set(a,record.idl,record.requested);legacy(b,record.idl,record.requested);
    for(const node of [a,b])node.external(record.referenceStages['external-mutation'].B.serialized,'important');
    for(const stage of ['request-after-external','repeat-after-external']){
      assert.equal(candidate.set(a,record.idl,record.requested),false);
      legacy(b,record.idl,record.requested);
      assert.deepEqual(a.snapshot(),b.snapshot());
      assert.deepEqual(a.snapshot(),declarationState(record.referenceStages[stage].B));
    }
    assert.equal(a.writes(),1);assert.deepEqual(a.reads,[]);
    assert.equal(candidate.diagnostics().styleReuses,2);
    assert.equal(candidate.diagnostics().avoidedSerializationWrites,0);
  }
});

test('missing priority API conservatively performs the original noncanonical assignment',()=>{
  for(const record of fixture.records.filter(record=>record.scenario==='priority-only')){
    const writer=window.ZTPhotos.createStyleWriter(),a=declaration(record,{api:'missing'});
    writer.set(a,record.idl,record.requested);
    a.external(record.referenceStages['external-mutation'].B.serialized,'important');
    assert.equal(writer.set(a,record.idl,record.requested),true);
    assert.equal(a.snapshot().priority,'');
    assert.equal(writer.set(a,record.idl,record.requested),true);
    assert.equal(a.writes(),3);assert.deepEqual(a.reads,[]);
    assert.equal(writer.diagnostics().styleReuses,0);
    assert.equal(writer.diagnostics().avoidedSerializationWrites,0);
  }
});

test('unknown or throwing priority reads do not become an empty-priority cache hit',()=>{
  const record=fixture.records.find(record=>record.family==='clip-polygon');
  for(const api of ['unknown','throws']){
    const writer=window.ZTPhotos.createStyleWriter(),a=declaration(record,{api});
    writer.set(a,record.idl,record.requested);
    a.external(record.referenceStages['external-mutation'].B.serialized,'important');
    assert.equal(writer.set(a,record.idl,record.requested),true);
    assert.deepEqual(a.snapshot(),declarationState(record.referenceStages['request-after-external'].B));
    assert.equal(a.writes(),2);assert.deepEqual(a.reads,['clip-path']);
    assert.equal(writer.diagnostics().styleReuses,0);
  }
});

test('priority reads are limited to repeated noncanonical cache hits, preserving ordinary external-value recovery',()=>{
  const record=fixture.records.find(record=>record.family==='plane-transform');
  const writer=window.ZTPhotos.createStyleWriter(),a=declaration(record);
  writer.set(a,record.idl,record.requested);
  assert.deepEqual(a.reads,[],'first assignment must not query priority');
  a.external('none','important');
  assert.equal(writer.set(a,record.idl,record.requested),true);
  assert.deepEqual(a.reads,[],'a different external value already requires the original assignment');
  for(let i=0;i<60;i++)assert.equal(writer.set(a,record.idl,record.requested),false);
  assert.equal(a.reads.length,60);assert(a.reads.every(property=>property==='transform'));
  assert.equal(a.writes(),2);
  assert.equal(writer.diagnostics().styleWrites,2);
  assert.equal(writer.diagnostics().styleReuses,60);
  assert.equal(writer.diagnostics().avoidedSerializationWrites,60);
});
