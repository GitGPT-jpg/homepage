import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const window={};runInNewContext(readFileSync(new URL('../assets/atmosphere/orbit.js',import.meta.url),'utf8'),{window});
const bound=window.ZTOrbitHD.meshErrorBound;
test('high-density mesh never enters limb, pole or low-radius views',()=>{
  assert(!Number.isFinite(bound(960,540,480,270,235,39.8)));
  assert(!Number.isFinite(bound(960,540,480,270,2400,86)));
  assert(bound(960,540,480,270,1120,39.8)>.20);
  assert(bound(960,540,480,270,2800,39.8)<.20);
});
test('the conservative bound contains sampled barycentric 16K texel displacement',()=>{
  const w=960,h=540,step=6;
  for(const [cx,cy,r,lat] of [[509,265,2400,-33.417],[461,270,2800,39.8837],[480,270,8500,39.8837]]){
    const max=bound(w,h,cx,cy,r,lat,step);assert(max<=.20);
    const phi=lat*Math.PI/180,C=Math.cos(phi),S=Math.sin(phi);
    function exact(x,y){x=(x-cx)/r;y=(y-cy)/r;const z=Math.sqrt(1-x*x-y*y);return [Math.atan2(x,z*C-y*S)*16384/(2*Math.PI),Math.asin(y*C+z*S)*8192/Math.PI];}
    for(let x=0;x<w-step;x+=42)for(let y=0;y<h-step;y+=42){
      const a=exact(x,y),b=exact(x+step,y),c=exact(x,y+step);
      for(const [u,v] of [[.2,.3],[.5,.5],[.1,.7],[.33,.33]]){
        const actual=exact(x+u*step,y+v*step);
        for(let j=0;j<2;j++)assert(Math.abs(actual[j]-(a[j]*(1-u-v)+b[j]*u+c[j]*v))<=max+1e-8);
      }
    }
  }
});
