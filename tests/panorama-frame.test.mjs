import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import test from 'node:test';
import assert from 'node:assert/strict';
const window={};runInNewContext(readFileSync(new URL('../assets/atmosphere/render.js',import.meta.url),'utf8'),{window});
const {panoramaFrame,orbitDensity}=window.ZTAtmosphere;
test('real panorama protects the temple axis, finial and stair in desktop and wide crops',()=>{
  for(const [iw,ih] of [[8192,1856],[5040,1856]])for(const [w,h] of [[1280,720],[1440,900],[1920,1080],[2560,1080],[1024,1000]])for(const t of [17.52,18.08,19.5,21.5,22.41]){
    const frame=panoramaFrame(w,h,iw,ih,t,1,-1);
    assert(Math.abs(frame.width/frame.height-iw/ih)<1e-9,'preserve the original perspective');
    assert(frame.gold.x>w*.40&&frame.gold.x<w*.60,'center the golden finial');
    assert(frame.gold.y>0&&frame.gold.y<h*.4,'never crop the finial');
    assert(frame.y+frame.height*.92<h+1,'keep the main staircase visible');
  }
});
test('Retina GPU pixels are bounded; the native diagnostic control stays available',()=>{
  assert.equal(orbitDensity(1280,720,1),1);
  const d=orbitDensity(1440,900,2);
  assert(d<2&&1440*900*d*d<=3000000.001);
  assert.equal(orbitDensity(1440,900,2,true),2);
  assert.equal(orbitDensity(3840,2160,1),1);
});
