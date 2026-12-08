import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const window={};runInNewContext(readFileSync(new URL('../assets/atmosphere/orbit.js',import.meta.url),'utf8'),{window});
const {fullyLitViewport}=window.ZTOrbitHD;
test('day specialization accepts deep zoom, never the small globe, terminator, invalid or offscreen camera',()=>{
  assert(fullyLitViewport(960,540,480,270,8500));
  assert(!fullyLitViewport(960,540,480,270,235));
  assert(!fullyLitViewport(960,540,480,270,1120));
  assert(!fullyLitViewport(960,540,-8000,270,8500));
  assert(!fullyLitViewport(960,540,480,270,NaN));
  assert(!fullyLitViewport(0,540,0,270,8500));
});
test('conservative daylight proof covers every sampled visible and adjacent derivative pixel',()=>{
  const length=Math.hypot(-.69,.65,.32),sx=-.69/length,sy=.65/length,sz=.32/length;
  let accepted=0;
  for(const [w,h] of [[390,844],[1440,900],[2880,1800]])for(const ox of [-.2,.5,1.1])for(const oy of [-.1,.5,1.2])for(const multiplier of [1,2,4,8,16,32]){
    const cx=w*ox,cy=h*oy,r=Math.max(w,h)*multiplier;
    if(!fullyLitViewport(w,h,cx,cy,r))continue;
    accepted++;
    for(let i=0;i<=16;i++)for(let j=0;j<=16;j++){
      const x=(-2+(w+4)*i/16-cx)/r,y=(-2+(h+4)*j/16-cy)/r,d=Math.hypot(x,y);
      assert(d<=1-1.2/r);
      assert(sx*x+sy*y+sz*Math.sqrt(1-d*d)>=.16);
    }
  }
  assert(accepted>20);
});
