import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const window={};runInNewContext(readFileSync(new URL('../assets/atmosphere/orbit.js',import.meta.url),'utf8'),{window});
const {lightingFactors,makeLightingTable}=window.ZTOrbitHD;
test('signed-square-root lighting table resolves the terminator without reducing geography resolution',()=>{
  const width=4096,table=makeLightingTable(width);
  assert.equal(table.length,width*4);
  let max=0;
  for(let i=0;i<=40000;i++){
    const facing=i/20000-1;
    const x=(Math.sign(facing)*Math.sqrt(Math.abs(facing))*.5+.5)*(width-1);
    const a=Math.floor(x),b=Math.min(width-1,a+1),r=x-a;
    const exact=lightingFactors(facing);
    for(let j=0;j<4;j++)max=Math.max(max,Math.abs(exact[j]-(table[a*4+j]*(1-r)+table[b*4+j]*r)));
  }
  assert(max<.0002,'full precision interpolation error '+max);
});
test('culled far atmosphere cannot produce a visible 8-bit alpha contribution',()=>{
  const blue=.13*Math.exp(-.10/.0042)+.04*Math.exp(-.10/.013);
  const amber=Math.exp(-.10/.0028);
  assert(3*(blue+.4*amber)<.5/255);
});
