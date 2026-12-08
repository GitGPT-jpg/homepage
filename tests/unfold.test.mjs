import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url), geo=require('../assets/core.js').geo;
const code=readFileSync(new URL('../assets/atmosphere/unfold.js',import.meta.url),'utf8');

function setup(w,h,options={}) {
  const samples=[[-70.607,-33.417],[116.4066,39.8837],[0,0],[70,15],[120,-20]];
  const projection={x:23,y:5,k:w/400,ax:w/2,ay:h/2};
  const rect={left:13,top:19,width:w-26,height:h-38};
  const data={n:samples.length,projection,rect,wx:samples.map(p=>p[0]),wy:samples.map(p=>geo.millerY(p[1])),r:samples.map(()=>1.25),a:samples.map(()=>1),x:[],y:[]};
  let arcs=[],blits=[],samplesRead=0,orbits=[],gpuDraws=[],gpuPoints=0;
  class Path2D {moveTo(){} arc(...v){arcs.push(v);}}
  const ctx=new Proxy({canvas:{width:w*2,height:h*2},drawImage(...v){blits.push(v);},createLinearGradient(){return {addColorStop(){}};}},{get(o,k){return k in o?o[k]:()=>{};}});
  const base={id:'map-base'};
  const window={ZT:{geo,map:{dots(){samplesRead++;return data;}}}};
  if(options.gpu)window.ZTPoints={create:()=>({prepare(points){gpuPoints=points.length;return true;},draw(c,params){gpuDraws.push(params);return options.gpu==='ok';},dispose(){}})};
  runInNewContext(code,{window,document:{getElementById:()=>base},Path2D});
  const renderer=window.ZTUnfold.create();
  return {renderer,projection,rect,samples,base,draw(t,orbit=true){arcs=[];blits=[];orbits=[];renderer.draw(ctx,t,w,h,orbit?{draw(...args){orbits.push(args);return true;}}:null,{id:'fallback'});return {arcs,blits,orbits,samplesRead,gpuDraws,gpuPoints};}};
}

for(const [w,h] of [[1440,900],[390,844]]) {
  test(`${w}×${h}: digitisation preserves a circular Earth and finishes on the live map`,()=>{
    const s=setup(w,h);
    const sphere=s.draw(27.5);
    assert(sphere.arcs.length>0);
    for(const [x,y,r] of sphere.arcs) {
      assert(Math.hypot(x-w*.5,y-h*.49)<=Math.min(w,h)*.432+.001);
      assert(r>0 && r<2);
    }
    for(const time of [25.4,26.5,28.2,28.65,29.5,30.8,31.799,31.8]) {
      const {arcs}=s.draw(time);
      for(const a of arcs) assert(a.every(Number.isFinite));
    }
    const {arcs}=s.draw(31.8);
    for(let i=0;i<s.samples.length;i++) {
      const [lon,lat]=s.samples[i],p=s.projection,r=s.rect;
      const expected=[r.left+(lon-p.x)*p.k+p.ax,r.top+(p.y-geo.millerY(lat))*p.k+p.ay];
      if(expected[0]<0||expected[0]>w||expected[1]<0||expected[1]>h)continue;
      assert(arcs.some(a=>Math.abs(a[0]-expected[0])<1e-8 && Math.abs(a[1]-expected[1])<1e-8),'geographic point must meet its live map location');
    }
    const end=s.draw(32.6);
    assert.equal(end.blits.at(-1)[0],s.base);
    assert.deepEqual(end.blits.at(-1).slice(1),[s.rect.left,s.rect.top,s.rect.width,s.rect.height]);
    assert.equal(end.samplesRead,1,'samples are reused across frames');
    s.renderer.invalidate();assert.equal(s.draw(30).samplesRead,2,'resize refreshes the actual map coordinates');
  });
}

test('real Earth falls back to a square plate when WebGL is unavailable; reverse seeking remains valid',()=>{
  const s=setup(1440,900);
  for(const t of [32.6,27.5,25.4,30,26.1]) {
    const result=s.draw(t,false);
    if(t<27.45){
      const call=result.blits.find(a=>a[0].id==='fallback');assert(call);assert.equal(call[3],call[4]);
    }
    assert(result.arcs.every(a=>a.every(Number.isFinite)));
  }
});

test('GPU path uses one batch with the full point count and native backing dimensions',()=>{
  const s=setup(1440,900,{gpu:'ok'});
  const a=s.draw(30);
  assert.equal(a.arcs.length,0,'no per-frame Canvas arcs on GPU');
  assert.equal(a.gpuPoints,s.samples.length);
  assert.equal(a.gpuDraws.length,1);
  assert.equal(a.gpuDraws[0].pixelWidth,2880);
  assert.equal(a.gpuDraws[0].pixelHeight,1800);
  assert.equal(s.renderer.diagnostics().gpuFrames,1);
  const b=s.draw(31.8);
  const p=b.gpuDraws.at(-1);
  assert.equal(p.unfold,1);
  assert.equal(p.centreX,s.rect.left+s.projection.ax);
  assert.equal(p.mapY,s.rect.top+s.projection.y*s.projection.k+s.projection.ay);
  s.renderer.dispose();
});
test('a failed GPU draw immediately renders the full CPU fallback and disables the failed backend',()=>{
  const s=setup(1440,900,{gpu:'fail'});
  assert(s.draw(30).arcs.length>0);
  assert.equal(s.renderer.diagnostics().gpuFrames,0);
  assert.equal(s.renderer.diagnostics().cpuFrames,1);
  assert.equal(s.renderer.diagnostics().backend,'canvas-paths');
  s.draw(30.5);
  assert.equal(s.renderer.diagnostics().cpuFrames,2);
  s.renderer.dispose();
});
