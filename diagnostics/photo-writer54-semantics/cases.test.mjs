// Pure input/provenance and result-reduction checks. These never instantiate a
// browser, a DOM mock, a CSS parser, a canvas, or either style writer.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {runInNewContext} from 'node:vm';
import {families,cases,scenarios,validateCases} from './cases.mjs';
import {summarizeCases} from './results.mjs';
const read=file=>readFileSync(new URL(file,import.meta.url));
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const provenance=JSON.parse(read('source-provenance.json'));

test('frozen35/49 inputs retain the actual Git bytes and exact exported/declaration function source',()=>{
  for(const [file,record] of Object.entries(provenance.inputs)){const bytes=read('inputs/'+file);assert.equal(sha(bytes),record.sha256);assert.equal(bytes.length,record.bytes);}
  const legacy=read('inputs/legacy35-set.js').toString();assert(read('inputs/photos35.js').toString().includes(legacy));
  const sandbox={};sandbox.window=sandbox;
  runInNewContext(read('inputs/photos49.js').toString(),sandbox);
  runInNewContext(legacy,sandbox);
  assert.equal(sandbox.ZTPhotos.createStyleWriter.toString(),read('inputs/factory49-source.txt').toString());
  assert.equal(sandbox.set.toString(),legacy);
});

test('fixed66 cases cover all seven production properties and every declared external-write scenario',()=>{
  assert.deepEqual(validateCases(),[]);assert.equal(families.length,8);assert.equal(scenarios.length,8);
  assert.deepEqual([...new Set(families.filter(f=>f.productionForm).map(f=>f.idl))].sort(),['clipPath','display','maskImage','opacity','transform','visibility','zIndex'].sort());
  for(const family of families)assert(read('inputs/'+family.producer.file).toString().includes(family.producer.text),family.id+' producer must come from frozen source');
  assert(validateCases(cases.slice(1)).length>0);assert(validateCases([...cases.slice(0,-1),cases[0]]).length>0);
});

test("opacity '0.500' is explicitly extra; production String(number) and fixed-format geometry are separately identified",()=>{
  const real=families.find(f=>f.id==='opacity-production'),control=families.find(f=>f.id==='opacity-noncanonical-control');
  assert.equal(real.requested,String(.5));assert.equal(real.productionForm,true);
  assert.equal(control.requested,'0.500');assert.notEqual(control.requested,String(.5));assert.equal(control.productionForm,false);
  const transform=families.find(f=>f.id==='plane-transform');
  assert.equal(transform.requested,'translate3d('+(10).toFixed(3)+'px,'+(20).toFixed(3)+'px,0) scale('+(.5).toFixed(7)+','+(1).toFixed(7)+')');
});

function complete(){return cases.map(c=>({id:c.id,kind:c.kind,scenario:c.scenario,family:c.family.id,property:c.family.css,productionForm:c.family.productionForm,
  qualified:true,equivalent:c.kind==='semantic',positiveControlPassed:c.kind==='positive-control',differences:c.kind==='semantic'?[]:[{stage:'positive-mutation',differences:c.expectedFields.map(field=>({field,A:'before',B:'after'}))}]}));}
test('summary keeps a complete qualified counterexample instead of discarding its case or treating it as equivalent',()=>{
  const observed=complete(),index=cases.findIndex(c=>c.id==='opacity-noncanonical-control--priority-only');
  observed[index].equivalent=false;observed[index].differences=[{stage:'request-after-external',differences:[{field:'priority',A:'important',B:''}]}];
  const result=summarizeCases(cases,observed);
  assert.equal(result.qualified,true);assert.equal(result.semanticEquivalencePassed,false);assert.equal(result.counterexampleCount,1);assert.equal(result.counterexamples[0].productionForm,false);
});
test('missing, reordered, unqualified or contradictory cases and failed controls cannot produce an equivalence pass',()=>{
  for(const change of [rows=>rows.pop(),rows=>rows.reverse(),rows=>rows[0].qualified=false,rows=>rows[0].differences.push({stage:'unexpected',differences:[{field:'priority'}]}),rows=>rows[0].equivalent=false,rows=>rows.at(-1).positiveControlPassed=false,rows=>rows.at(-1).differences=[]]){
    const observed=complete();change(observed);const result=summarizeCases(cases,observed);assert.equal(result.qualified,false);assert.equal(result.semanticEquivalencePassed,false);
  }
  assert.equal(summarizeCases(cases,complete()).semanticEquivalencePassed,true);
});
