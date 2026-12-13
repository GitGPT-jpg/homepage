import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const read = file => readFileSync(new URL('../'+file,import.meta.url),'utf8');
const opening = read('assets/opening.js');
const html = read('index.html');
const opts = [...html.matchAll(/<option value="([^"]+)" data-at="([^"]+)">([^<]+)<\/option>/g)]
  .map(([,value,at,textContent])=>({value,dataset:{at},textContent}));
const scope={};
runInNewContext(read('assets/atmosphere/journey-path.js'),{window:scope});
const {zoomProgress,travelLens,orbitArrival}=scope.ZTPalaceJourney;
const duration=32.6;

test('the angularly fixed dives and retreat keep endpoints, monotonicity and bounded log-scale speed',()=>{
  for(const [start,end] of [[.95,4.03],[14.82,17.72],[22.18,25.32]]){
    const d=end-start;
    assert.equal(zoomProgress(start,end,start-.5),0);
    assert.equal(zoomProgress(start,end,end+.5),1);
    let previous=0,peak=0;
    for(let i=1;i<=2000;i++){
      const q=zoomProgress(start,end,start+d*i/2000);
      assert.ok(q>previous && q<=1);
      peak=Math.max(peak,(q-previous)*2000);
      assert.ok(Math.abs(q+zoomProgress(start,end,end-d*i/2000)-1)<1e-10);
      previous=q;
    }
    assert.ok(Math.abs(peak-1.25)<1e-9);
    for(const f of [0,.2,.8,1]){
      const q=x=>zoomProgress(start,end,start+(f+x)*d),h=.00001;
      const a=(q(-2*h)-2*q(-h)+q(0))/(h*h),b=(q(0)-2*q(h)+q(2*h))/(h*h);
      assert.ok(Math.abs(a-b)<.005,'no acceleration discontinuity at '+f);
    }
  }
});

test('the orbital lens registers the destination before any regional crossfade',()=>{
  for(const ratio of [.4,.62,.82,1,1.2,1.77,2.1,2.7,3.56]){
    for(const nearest of [17,88]){
      const w=900*ratio,h=900;
      const {side,cx,cy,p}=travelLens(orbitArrival,w,h,nearest);
      assert.equal(p,1);
      assert.ok(side*.45*2400/6371 < 2*Math.max(cx,w-cx,cy,h-cy)*1.01);
    }
  }
});

// Exercise the real opening controller with a deterministic browser clock.
// The renderer stub records timestamps; source geometry is tested separately.
async function page(search='',optsForPage={}){
  const classList={add(){},remove(){},toggle(){}};
  const elem=()=>{
    const listeners=new Map(),attrs={},styleValues={};
    return {listeners,attrs,classList,dataset:{},value:'',
      addEventListener(k,fn){listeners.set(k,fn);},
      send(k,p={}){listeners.get(k)?.(p);},
      style:{setProperty(k,v){styleValues[k]=v;},getPropertyValue(k){return styleValues[k];}},
      setAttribute(k,v){attrs[k]=v;},focus(){document.activeElement=this;},
      contains(){return false;},remove(){this.removed=true;},querySelector(){return elem();}};
  };
  const elements=Object.fromEntries(['opening','flight-time','flight-scene','flight-pause','opening-skip','brand'].map(k=>[k,elem()]));
  const scene=elements['flight-scene'],time=elements['flight-time'],pause=elements['flight-pause'],skip=elements['opening-skip'];
  scene.options=opts;
  const main=elem(),document={...elem(),documentElement:elem(),hidden:!!optsForPage.hidden,
     getElementById:k=>elements[k],querySelectorAll:()=>[main]};
  let frames=[],calls=[],finished=0,disposed=0;
  const map={finishOpening(){finished++;},begin(){}};
  const renderer={resize(){},ready:async()=>true,canRender:()=>true,render:t=>calls.push(t),
    dispose(){disposed++;},beats:[0,4.7,10.05,14.7,18.7,23.5,26.5,28.1,30.3]};
  const window={...elem(),ZT:{map},ZTAtmosphere:{duration,create:()=>renderer}};
  runInNewContext(opening,{window,document,location:{search,hash:optsForPage.hash||''},
    matchMedia:()=>({...elem(),matches:!!optsForPage.reduced}),URLSearchParams,AbortController,performance,
    innerWidth:1200,innerHeight:800,devicePixelRatio:2,setTimeout:()=>1,clearTimeout(){},
    requestAnimationFrame(f){frames.push(f);return frames.length;},cancelAnimationFrame(){frames=[];}});
  await new Promise(resolve=>setImmediate(resolve));
  return {window,document,scene,time,pause,skip,calls,main,finished:()=>finished,disposed:()=>disposed,
    frame:(now=16)=>frames.shift()?.(now)};
}
test('six named entry points share the timeline and invalid links start on Earth',async()=>{
  assert.deepEqual(opts.map(o=>o.value),['earth','santiago','andes','crossing','beijing','unfold']);
  assert.deepEqual(opts.map(o=>Number(o.dataset.at)),[0,4.55,9.73,14.4,18.08,25.4]);
  for(const o of opts){
    const p=await page('?shot='+o.value);
    assert.equal(p.calls[0],Number(o.dataset.at));
    assert.equal(p.scene.value,o.value);
    assert.ok(p.time.attrs['aria-valuetext'].startsWith(o.textContent));
  }
  for(const s of ['?shot=bogus','?other=beijing','?shot=18.08',''])assert.equal((await page(s)).calls[0],0);
});
test('paused selection, native arrow keys, reverse scrubbing and escape retain the original lifecycle',async()=>{
  const p=await page('?shot=beijing');
  p.pause.send('click');p.frame();
  assert.equal(p.main.inert,true);
  p.scene.value='unfold';p.scene.send('change');p.frame(120);
  assert.equal(p.calls.at(-1),25.4);
  p.window.send('keydown',{key:'ArrowLeft',target:p.scene,preventDefault(){assert.fail('native select owns arrow keys');}});
  p.time.value='4.95';p.time.send('input');p.frame(165);
  assert.equal(p.calls.at(-1),4.95);assert.equal(p.scene.value,'santiago');
  assert.equal(p.pause.attrs['aria-label'],'继续播放');
  p.window.send('keydown',{key:'Escape',preventDefault(){}});
  assert.equal(p.disposed(),1);assert.equal(p.finished(),1);assert.equal(p.main.inert,false);
});
test('hold is opt-in for a valid chapter and the play button resumes its exact timestamp',async()=>{
  const p=await page('?shot=beijing&hold=1');
  assert.equal(p.calls[0],18.08);
  assert.equal(p.pause.attrs['aria-label'],'继续播放');
  p.frame(5);p.frame(310);
  assert.equal(p.calls.at(-1),18.08);
  p.pause.send('click');p.frame(1000);p.frame(1100);
  assert.ok(Math.abs(p.calls.at(-1)-18.18)<.00001);
  const plain=await page('?hold=1');
  plain.frame(1000);plain.frame(1100);
  assert.equal(plain.calls.at(-1),.1);
});
test('a shot URL never overrides a project, reduced motion or hidden tab',async()=>{
  for(const config of [{hash:'#harness'},{hidden:true},{reduced:true}]){
    const p=await page('?shot=beijing',config);
    assert.equal(p.finished(),1);assert.equal(p.calls.length,0);assert.notEqual(p.main.inert,true);
  }
});

test('a foreground shot survives tab switching without a time jump or an unintended resume',async()=>{
  for(const entry of ['?shot=beijing','?shot=beijing&hold=1','menu','pause','auto']){
    const p=await page(entry.startsWith('?')?entry:'');
    if(entry==='menu'){p.scene.value='beijing';p.scene.send('change');}
    if(entry==='pause')p.pause.send('click');
    p.frame(10);
    const at=p.calls.at(-1),before=p.calls.length;
    p.document.hidden=true;p.document.send('visibilitychange');
    p.frame(8500);
    assert.equal(p.calls.length,before);
    if(entry==='auto'){assert.equal(p.finished(),1);continue;}
    assert.equal(p.finished(),0);
    p.document.hidden=false;p.document.send('visibilitychange');
    p.frame(9100);
    assert.equal(p.calls.at(-1),at);
    p.frame(9200);
    const held=entry.includes('hold')||entry==='pause';
    assert.equal(p.calls.at(-1),held?at:at+.1);
  }
});

test('Tab reaches the skip button and wraps both ways through all four film controls',async()=>{
  const p=await page();
  const tab=(from,shiftKey,expected)=>{
    from.focus();
    let wrapped=false;
    p.window.send('keydown',{target:from,key:'Tab',shiftKey,preventDefault(){wrapped=true;}});
    assert.equal(wrapped,Boolean(expected));
    if(expected)assert.equal(p.document.activeElement,expected);
  };
  tab(p.scene,false);
  tab(p.time,false);
  tab(p.skip,false,p.pause);
  tab(p.pause,true,p.skip);
  tab(p.skip,true);
});
