import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const window={};runInNewContext(readFileSync(new URL('../assets/atmosphere/photos.js',import.meta.url),'utf8'),{window});
const {createStyleWriter}=window.ZTPhotos;
function node(){
  let value='',writes=0;
  const style={get transform(){return value},set transform(v){writes++;value=v.replaceAll(',',', ').replaceAll(', 0)',', 0px)')},getPropertyPriority(){return '';}};
  return {style,writes:()=>writes,external:v=>{value=v}};
}
test('CSSOM serialization is not mistaken for a changed requested transform',()=>{
  const writer=createStyleWriter(),n=node(),v='translate3d(10px,20px,0)';
  assert.equal(writer.set(n,'transform',v),true);
  assert.notEqual(n.style.transform,v);
  for(let i=0;i<60;i++)assert.equal(writer.set(n,'transform',v),false);
  assert.equal(n.writes(),1);
  assert.equal(writer.diagnostics().styleWrites,1);
  assert.equal(writer.diagnostics().styleReuses,60);
  assert.equal(writer.diagnostics().avoidedSerializationWrites,60);
  assert.equal(writer.set(n,'transform','translate3d(11px,20px,0)'),true);
  assert.equal(n.writes(),2);
});
test('external changes and distinct nodes do not reuse a stale cached declaration',()=>{
  const writer=createStyleWriter(),a=node(),b=node(),v='translate3d(10px,20px,0)';
  writer.set(a,'transform',v);writer.set(b,'transform',v);
  assert.equal(a.writes(),1);assert.equal(b.writes(),1);
  a.external('none');
  assert.equal(writer.set(a,'transform',v),true);
  assert.equal(a.writes(),2);
  assert.equal(writer.set(b,'transform',v),false);
});
