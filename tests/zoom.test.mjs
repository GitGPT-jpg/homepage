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

run('render');
test('global surface selection follows the short edge at native DPR and retains the full-size override',()=>{
  const budget=window.ZTAtmosphere.surfaceBudget;
  assert.equal(budget(1326,837,2,true),8192);
  assert.equal(budget(1440,900,2,true),8192);
  assert.equal(budget(1920,1080,2,true),undefined);
  assert.equal(budget(1080,1920,2,true),undefined);
  assert.equal(budget(1920,1080,2,true,'?orbitLimit=8192'),8192);
  assert.equal(budget(1326,837,2,true,'?x=1&orbitLimit=16384'),undefined);
  assert.equal(budget(1326,837,2,false),undefined);
});
const {glassFrame,glassHighlight,cornerFrame,lensMist}=window.ZTAtmosphere;
test('a continuous push keeps the glass and its travelling reflection on the sensor',()=>{
  for(const [w,h] of [[1326,837],[1920,1080],[390,844],[820,390],[1280,720],[360,812]])for(const look of [-1,0,1]){
    let prev,ray=.6;
    for(let i=0;i<=400;i++){
      const t=3.02+(9.73-3.02)*i/400,q=glassFrame(w,h,3898,2041,t,look,-look);
      assert.ok(q.x<=0&&q.y<=0&&q.x+q.width>=w-.001&&q.y+q.height>=h-.001);
      near(q.width/q.height,3898/2041);
      const [u,v]=glassHighlight(t);
      assert.ok(v<=ray&&u>=.515&&u<=.532&&v>=.355);ray=v;
      const x=q.x+u*q.width,y=q.y+v*q.height;
      assert.ok(x>.38*w&&x<.66*w&&y>.18*h&&y<.65*h);
      if(prev){assert.ok(Math.abs(prev.x-x)<.005*w&&Math.abs(prev.y-y)<.005*h);}
      prev={x,y};
    }
  }
});
test('Beijing camera keeps the roof, bank and its reflection on a shared axis while retaining the photo aspect ratio',()=>{
  for(const [w,h] of [[1326,837],[1920,1080],[390,844],[820,390],[1280,720],[360,812]])for(const look of [-1,0,1]){
    for(let t=17.52;t<=22.41;t+=.02){
      const p=cornerFrame(w,h,4752,3168,t,look,look);
      near(p.width/p.height,1.5);
      assert.ok(p.x<=0&&p.y<=0&&p.x+p.width>=w-.001&&p.y+p.height>=h-.001);
      const x=p.x+.528*p.width;
      assert.ok(p.subject.left<x&&x<p.subject.right);
      assert.ok(p.subject.left>0&&p.subject.right<w&&p.subject.top>0&&p.subject.bottom<h);
      assert.ok(p.y+.662*p.height>p.subject.bottom&&p.y+.662*p.height<h);
    }
  }
});
test('cloud transitions cover the exact cut in either direction and release both endpoints',()=>{
  for(const rising of [false,true]){
    const shot=u=>lensMist(u,rising,.51,.46);
    assert.equal(shot(0).opacity,0);assert.equal(shot(1).opacity,0);
    assert.equal(shot(.5).opacity,1);
    assert.equal(shot(.5).vapor[1],rising?-1:1);
    for(const fps of [60,90,120])for(const length of [1.53,1.12,1.10]){
      const offset=.5/(fps*length);
      assert.equal(shot(.5-offset).opacity,1);
      assert.equal(shot(.5+offset).opacity,1);
    }
    for(let i=0;i<=99;i++){
      near(shot(i/100).opacity,shot(1-i/100).opacity);
    }
  }
});
test('a covered patch stages all valley samplers once without upload, then restores the globe and scissor state',()=>{
  const {gl,calls}=mock(),z=create(gl,1,2,3,8192);
  const p=Array.from({length:6},(_,i)=>({...plane(image(32)),mode:[3,4].includes(i)?'mist':''}));
  for(const a of p)z.upload(a.image,1326,837);
  z.seal();z.stageValley(p,1326,837);const start=calls.length;
  z.touchValley();z.touchValley();
  const log=calls.slice(start);
  assert.equal(z.stats().primes,1);
  assert.equal(log.filter(c=>c[0]==='drawArrays').length,1);
  assert.equal(log.filter(c=>c[0]==='bindTexture').length,6);
  assert.ok(log.some(c=>c[0]==='disable'&&c[1]==='SCISSOR_TEST'));
  assert.ok(!log.some(c=>['texImage2D','finish','getError','readPixels'].includes(c[0])));
  assert.deepEqual(log.at(-1),['useProgram',1]);
  assert.ok(z.draw(p,1326,837,{terrain:true,horizon:.62}));
  assert.ok(z.draw(p.slice(0,1),1326,837,{vapor:[.5,1,.48,.51]}));
  assert.ok(z.draw([{...p[0],variant:'corner',time:19.8}],1326,837));
  assert.ok(calls.some(c=>c[0]==='uniform1f'&&c[1]==='time'&&c[2]===19.8));
  z.dispose();z.touchValley();assert.equal(z.stats().primes,1);
});
test('fallback flyover selects the same 64 cells, fractional interpolation and native endpoints',()=>{
  const {atlasViews}=window.ZTAtmosphere;
  const a=image(),b=image(),grid=image(6144);
  const shot=p=>atlasViews(a,b,grid,p,750,400,1220);
  assert.equal(shot(0)[0].image,a);assert.equal(shot(1)[0].image,b);
  assert.equal(shot(.01).at(-1).image,a);assert.equal(shot(.99).at(-1).image,b);
  for(let i=0;i<63;i++){
    const [first,second]=shot((i+.375)/63);
    assert.equal(first.cell,i);assert.equal(second.cell,i+1);
    assert.equal(first.image,grid);near(second.alpha,.375);
    near(first.x,140);near(first.y,-210);
  }
  assert.equal(atlasViews(a,b,null,.5,750,400,1220).length,0);
});
test('an unavailable live globe can present its baked views without spending or enlarging the regional photo budget',()=>{
  const {gl,calls}=mock(),z=create(gl,1,2,3,8192,64*1048576);
  const west=image(),east=image(),grid=image(6144);
  z.upload(image(),1200,1200,true);
  for(const a of [west,east,grid,image()])z.upload(a,1200,1200,false,true);
  z.seal();const diag=z.stats();
  assert.equal(diag.MiB,64);assert.equal(diag.bakedMiB,272);assert.equal(diag.rejected,1);
  const pre=calls.length;z.touchAtlas();z.touchAtlas();
  const patch=calls.slice(pre);
  assert.equal(patch.filter(c=>c[0]==='drawArrays').length,3);
  assert.ok(patch.some(c=>c[1]==='maskMode'&&c[2]===7));
  assert.ok(!patch.some(c=>c[0]==='texImage2D'));
  assert.deepEqual(patch.at(-1),['useProgram',1]);
  const start=calls.length;
  const p=window.ZTAtmosphere.atlasViews(west,east,grid,.5,600,600,1100);
  assert.ok(z.draw(p,1200,1200,{baked:true}));
  const log=calls.slice(start);
  assert.deepEqual(log.filter(c=>c[1]==='edge').map(c=>c.slice(2,4)),[[7,3],[0,4]]);
  assert.equal(log.filter(c=>c[0]==='clear').length,1);
  assert.ok(!log.some(c=>c[0]==='texImage2D'));
  z.dispose();
});
