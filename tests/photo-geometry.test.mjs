import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const window={};runInNewContext(readFileSync(new URL('../assets/atmosphere/photos.js',import.meta.url),'utf8'),{window});
const {zoomPlanes,coversViewport,intersectsViewport}=window.ZTPhotos;
test('per-plane glass zoom preserves the exact source-to-screen mapping and image identity',()=>{
  const image={naturalWidth:4096,naturalHeight:2305};
  const p={image,x:-100,y:20,width:2000,height:1125,alpha:.8};
  const anchor={x:500,y:300},aim={x:720,y:450},zoom=8.5;
  const q=zoomPlanes([p],anchor,aim,zoom)[0];
  assert.equal(q.image,image);assert.equal(q.alpha,.8);
  for(const u of [0,.2,1])for(const v of [0,.5,1]){
    assert.equal(q.x+u*q.width,aim.x+(p.x+u*p.width-anchor.x)*zoom);
    assert.equal(q.y+v*q.height,aim.y+(p.y+v*p.height-anchor.y)*zoom);
  }
});
test('only a fully covering convex aperture permits culling the city',()=>{
  const polygon=[{x:-2,y:-2},{x:1442,y:-2},{x:1442,y:902},{x:-2,y:902}];
  assert(coversViewport(polygon,1440,900));assert(coversViewport(polygon.slice().reverse(),1440,900));
  assert(!coversViewport([{x:10,y:-2},...polygon.slice(1)],1440,900));
  assert(!coversViewport([{x:0,y:0},{x:0,y:0},{x:0,y:0}],1440,900));
});
test('fully offscreen foreground and regional images can be culled without clipping visible pixels',()=>{
  assert(intersectsViewport({x:-100,y:5,width:101,height:80},1440,900));
  assert(!intersectsViewport({x:-100,y:5,width:100,height:80},1440,900));
  assert(!intersectsViewport({x:5,y:901,width:100,height:80},1440,900));
  assert(intersectsViewport({x:-10000,y:-10000,width:22000,height:22000},1440,900));
});

test('cinema layout retains original image identity and exact screen mapping without upscaling its layout box',()=>{
  const image={naturalWidth:5887,naturalHeight:3790},layout=window.ZTPhotos.planeLayout;
  for(const peak of [1440,2100,8000])for(const width of [peak*.85,peak,peak*1.2]){
    const p={image,width,height:width*image.naturalHeight/image.naturalWidth,layoutWidth:peak,x:-33,y:20};
    const q=layout(p);
    assert(q.width>=p.width);
    assert(Math.abs(q.height/q.width-image.naturalHeight/image.naturalWidth)<1e-12);
    for(const u of [0,.25,.5,1])for(const v of [0,.5,1]){
      assert(Math.abs(p.x+u*q.width*(p.width/q.width)-(p.x+u*p.width))<1e-9);
      assert(Math.abs(p.y+v*q.height*(p.height/q.height)-(p.y+v*p.height))<1e-9);
    }
    assert.equal(p.image,image);assert.equal(layout(p,false).width,5887);
  }
  assert.equal(layout({image,width:9999}).width,5887,'regional and non-cinema planes keep original layout');
});
