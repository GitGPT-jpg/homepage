import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const window={};runInNewContext(readFileSync(new URL('../assets/atmosphere/render.js',import.meta.url),'utf8'),{window});
const {templePanoramaFrame,templePanoramaProgress,templeBounds}=window.ZTAtmosphere;
test('panorama contains every original source edge with exact aspect ratio throughout camera motion',()=>{
  for(const [w,h] of [[1440,900],[1920,1080],[2560,1080],[1024,768],[768,1024],[390,844],[320,900],[844,390]]){
    for(const p of [0,.25,.5,.75,1])for(const x of [-1,0,1])for(const y of [-1,0,1]){
      const f=templePanoramaFrame(w,h,5887,3790,p,x,y);
      assert(f.panorama);assert(f.x>=-1e-8&&f.y>=-1e-8);
      assert(f.x+f.width<=w+1e-8&&f.y+f.height<=h+1e-8);
      assert(Math.abs(f.width/f.height-5887/3790)<1e-9);
      const [l,t,r,b]=templeBounds,s=f.subject;
      assert.equal(s.left,f.x+l*f.width);assert.equal(s.top,f.y+t*f.height);
      assert.equal(s.right,f.x+r*f.width);assert.equal(s.bottom,f.y+b*f.height);
      if(f.split)assert(s.left>w*.32,'reserve left title column outside subject');
      else assert(s.top>=h*.39&&s.bottom<=h*.81,'portrait picture centered below upper title');
    }
  }
});
test('panorama maintains a readable native subject in actual desktop and mobile targets',()=>{
  for(const [w,h,dpr] of [[1440,900,2],[390,844,3]]){
    const a=templePanoramaFrame(w,h,5887,3790,0),b=templePanoramaFrame(w,h,5887,3790,1);
    for(const f of [a,b]){
      assert((f.subject.right-f.subject.left)*dpr>=180);
      assert((f.subject.bottom-f.subject.top)*dpr>=180);
      if(!f.split)assert(f.width>=w*.95);
    }
    assert(b.width>a.width,'retain gentle optical push');
    assert(b.width/a.width<1.04,'do not return to a close-up');
  }
});

test('the optical push settles during the original cloud entrance, without truncating the scene or quantizing camera input',()=>{
  assert.equal(templePanoramaProgress(17.52),0);
  assert(templePanoramaProgress(17.80)>0&&templePanoramaProgress(17.80)<1);
  assert.equal(templePanoramaProgress(18.08),1);
  for(const [w,h] of [[1440,900],[390,844]]){
    const a=templePanoramaFrame(w,h,5887,3790,templePanoramaProgress(19.5));
    const b=templePanoramaFrame(w,h,5887,3790,templePanoramaProgress(20.8));
    assert.deepEqual(a,b,'the still tableau must have identical exact geometry at rest');
    const pointer=templePanoramaFrame(w,h,5887,3790,templePanoramaProgress(20.8),.8,-.8);
    assert.notEqual(pointer.x,a.x,'mouse movement must continue to drive actual photo position');
    assert.equal(pointer.width,a.width,'pointer movement is not a new zoom or resolution change');
    if(a.split)assert(a.height>=.97*h);
    else assert(a.width>=.97*w);
  }
  assert.equal(templePanoramaProgress(22.41),1);
});
