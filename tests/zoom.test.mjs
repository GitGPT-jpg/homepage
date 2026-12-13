import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const window={performance:{now:()=>performance.now()}};
const run=name=>runInNewContext(readFileSync(new URL('../assets/atmosphere/'+name+'.js',import.meta.url),'utf8'),{window});
run('zoom');run('journey-path');
const {crop,viewportBox,fits,create}=window.ZTZoom;
const image=(w=4096,h=w)=>({naturalWidth:w,naturalHeight:h});
const plane=(image,x=0,y=0,width=image.naturalWidth,height=image.naturalHeight)=>({image,x,y,width,height});
const near=(x,y)=>assert.ok(Math.abs(x-y)<1e-7,x+' vs '+y);
const lens=window.ZTPalaceJourney;
test('a native map crop is exactly registered at fractional pixels in landscape and portrait',()=>{
  for(const [w,h] of [[1326,837],[1920,1080],[860,390],[390,860],[1024,1024]]){
    for(const size of [1700,4096]){
      const src=image(size),c=crop(w,h,size,size,true);
      assert.ok(Number.isInteger(c.x)&&Number.isInteger(c.y)&&c.x*2+c.w===size&&c.y*2+c.h===size);
      for(const scale of [1.03,1.7,3,5.345]){
        const width=Math.max(w,h)*scale,p=plane(src,w*.5-width/2,h*.5-width/2,width,width);
        assert.ok(fits(p,c,w,h));
        const [x,y,r,s]=viewportBox(p,c);
        for(const u of [0,.15,.5,1]){
          near((w*u-x)*c.w/r+c.x,(w*u-p.x)*size/width);
          near((h*u-y)*c.h/s+c.y,(h*u-p.y)*size/width);
        }
      }
    }
  }
});
test('all three zoom intervals retain the original pixel grid on every visible city map',()=>{
  for(const [w,h] of [[1326,837],[1920,1080],[393,852],[860,390]]){
    const os=Math.min(w,h)*.96,g=Math.max(w,h)*6371/17/.45*2;
    let checked=0;
    for(const [a,b] of [[.95,4.03],[14.82,17.72],[22.18,25.32]]){
      for(let i=0;i<=600;i++){
        let t=a+(b-a)*i/600,progress=lens.zoomProgress(a,b,t),cx=w*.5,cy=h*.49;
        if(a===.95){cx=w*(.535-.035*progress);cy=h*(.5-.02*progress);}
        if(a===14.82){cx=w*.465;cy=h*.48;}
        if(a===22.18){progress=1-progress;if(t<22.41)continue;}
        for(const km of [2400,460,88,17]){
          const side=os*Math.pow(g/os,progress)*.45*km/6371,n=km===17?1700:4096;
          if(side<2.02*Math.max(cx,w-cx,cy,h-cy))continue;
          const p=plane(image(n),cx-side/2,cy-side/2,side,side);
          assert.ok(fits(p,crop(w,h,n,n,true),w,h));
          checked++;
        }
      }
    }
    assert.ok(checked>800);
  }
});
function mock(){
  const calls=[];
  const gl=new Proxy({drawingBufferWidth:2652,drawingBufferHeight:1674,TEXTURE0:33984,NO_ERROR:0,
    createTexture:()=>({}),getUniformLocation:(p,s)=>s,getError:()=>0,isContextLost:()=>false},
    {get:(o,k)=>o[k]??(k===k.toUpperCase()?k:(...args)=>calls.push([k,...args]))});
  return {gl,calls};
}
test('uploads are bounded to preparation, GL pixel-store is restored and draws never read back or upload',()=>{
  const {gl,calls}=mock(),z=create(gl,1,2,3,8192);
  const im=image(),p=plane(im,-70,-340,1500,1500);
  z.upload(im,1326,837,true);z.upload(im,1326,837,true);
  assert.equal(z.stats().uploads,1);
  assert.deepEqual(calls.filter(c=>c[0]==='pixelStorei').slice(-3).map(c=>c[2]),[false,0,0]);
  assert.equal(z.supports([p],1326,837),false);
  z.seal();
  const count=calls.length;
  z.upload(image(),1326,837,true);
  for(let i=0;i<120;i++)assert.ok(z.draw([p],1326,837,{region:true}));
  assert.equal(z.stats().area,120);
  assert.ok(!calls.slice(count).some(c=>['texImage2D','readPixels','getError','finish','createTexture','getParameter'].includes(c[0])));
  assert.equal(z.supports([p],1326,1050),false);
  z.dispose();assert.equal(calls.filter(c=>c[0]==='deleteTexture').length,1);
});
test('a missing, oversized or failed texture keeps the full-asset fallback and does not cross the budget',()=>{
  const {gl}=mock(),z=create(gl,1,2,3,4096,64*1024*1024),a=image(),b=image(),c=image(8192);
  z.upload(a,1220,1220,true);z.upload(b,1220,1220,true);z.upload(c,1220,1220,true);z.seal();
  assert.equal(z.stats().MiB,64);assert.equal(z.stats().rejected,2);
  assert.ok(!z.supports([plane(a),plane(b)],1220,1220));
  assert.ok(!z.supports([],1220,1220));z.dispose();
  gl.getError=()=>1285;
  const bad=create(gl,1,2,3,8192);
  bad.upload(a,1234,756,false);bad.seal();
  assert.ok(!bad.supports([plane(a)],1234,756));assert.equal(bad.stats().uploads,0);
});
test('all four levels and both photographed cities fit the desktop budget with the full valley',()=>{
  const {gl}=mock(),z=create(gl,1,2,3,8192);
  for(const n of [4096,4096,4096,1700,4096,4096,4096,1700])z.upload(image(n),1326,837,true);
  for(const dims of [[3898,2041],[4752,3168],[4096,2305],[4096,1692],[4096,1691],[3396,1698],[1024,1024]])z.upload(image(...dims),1326,837);
  z.seal();assert.equal(z.stats().uploads,15);assert.ok(z.stats().MiB<544);z.dispose();
});
