import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const window={};
runInNewContext(readFileSync(new URL('../assets/atmosphere/orbit.js',import.meta.url),'utf8'),{window});
const {orbitHoldKey,sameOrbitHoldKey}=window.ZTOrbitHD;
const g=[1280,720,1280,720,1,684.8,360,311.04,-33.417,-70.607,0],s=['analytic',16,true,false];
test('all render identity components must match exactly; no camera rounding',()=>{
  const a=orbitHoldKey(g,s);
  assert(sameOrbitHoldKey(a,orbitHoldKey(g.slice(),s.slice())));
  for(let i=0;i<g.length;i++){
    const b=g.slice();b[i]+=1e-8;
    assert(!sameOrbitHoldKey(a,orbitHoldKey(b,s)),String(i));
  }
  for(let i=0;i<s.length;i++){
    const b=s.slice();b[i]=i===0?'lut':i===1?8:!b[i];
    assert(!sameOrbitHoldKey(a,orbitHoldKey(g,b)),String(i));
  }
});
test('nonfinite geometry is not eligible for reuse',()=>{
  for(const v of [NaN,Infinity,-Infinity])assert.equal(orbitHoldKey([v],s),null);
  assert(!sameOrbitHoldKey(null,null));
  assert(!sameOrbitHoldKey(orbitHoldKey([0],s),orbitHoldKey([-0],s)));
});
test('identity owns its snapshot, independent of later caller array edits',()=>{
  const geo=g.slice(),state=s.slice(),a=orbitHoldKey(geo,state);
  geo[5]++;state[1]=4;
  assert(sameOrbitHoldKey(a,orbitHoldKey(g,s)));
  assert(!sameOrbitHoldKey(a,orbitHoldKey(geo,state)));
});
