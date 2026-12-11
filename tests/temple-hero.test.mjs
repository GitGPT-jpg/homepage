import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const window={};runInNewContext(readFileSync(new URL('../assets/atmosphere/render.js',import.meta.url),'utf8'),{window});
const {templeFrame,templeBounds}=window.ZTAtmosphere;
test('the photographed finial, all three eaves and facade stay inside the protected screen region at every camera beat',()=>{
  for(const [w,h] of [[1440,900],[1920,1080],[2560,1080],[1024,768],[768,1024],[390,844],[320,900],[844,390]]){
    for(const p of [0,.25,.5,.75,1])for(const x of [-1,0,1])for(const y of [-1,0,1]){
      const f=templeFrame(w,h,5887,3790,p,x,y),s=f.subject;
      assert(s.left>=-1e-5&&s.right<=w+1e-5&&s.top>=-1e-5&&s.bottom<=h+1e-5);
      assert(Math.abs(f.width/f.height-5887/3790)<1e-9);
      if(f.split)assert(s.left>=w*.39-1e-5&&s.top>=h*.075-1e-5&&s.bottom<=h*.805+1e-5);
      else assert(s.top>=h*.25-1e-5&&s.bottom<=h*.79+1e-5);
      if(f.fullBleed){assert(f.x<=.5&&f.y<=.5&&f.x+f.width>=w-.5&&f.y+f.height>=h-.5);}
    }
  }
});
test('normal desktop and phone are full bleed, with a large and unobstructed architectural subject',()=>{
  for(const [w,h] of [[1440,900],[1920,1080],[390,844]]){
    for(const p of [0,.5,1]){
      const f=templeFrame(w,h,5887,3790,p);
      assert(f.fullBleed,'no matte for normal viewport '+w+'x'+h);
      assert((f.subject.bottom-f.subject.top)/h>=(f.split?.49:.32));
      assert((f.subject.right-f.subject.left)/w>=(f.split?.28:.80));
    }
  }
  assert.equal(templeBounds.length,4);
});
