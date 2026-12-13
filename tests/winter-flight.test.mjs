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
  let frames=[],calls=[],finished=0,begun=0,disposed=0,created=0,clock=0,id=0;
  const timers=new Map();
  function advance(ms){
    const end=clock+ms;
    while(true){
      const task=[...timers].filter(([,t])=>t.at<=end).sort((a,b)=>a[1].at-b[1].at)[0];
      if(!task)break;
      timers.delete(task[0]);clock=task[1].at;task[1].fn();
    }
    clock=end;
  }
  const map={finishOpening(){finished++;},begin(){begun++;}};
  const renderer={resize(){},ready:async()=>optsForPage.ready??true,canRender:()=>!optsForPage.blocked,render:t=>calls.push(t),
    dispose(){disposed++;},beats:[0,4.7,10.05,14.7,18.7,23.5,26.5,28.1,30.3]};
  const window={...elem(),ZT:{map},ZTAtmosphere:{duration,create:()=>{created++;return renderer;}}};
  runInNewContext(opening,{window,document,location:{search,hash:optsForPage.hash||''},
    matchMedia:()=>({...elem(),matches:!!optsForPage.reduced}),URLSearchParams,AbortController,performance:{now:()=>clock},
    innerWidth:1200,innerHeight:800,devicePixelRatio:2,
    setTimeout(fn,ms){timers.set(++id,{fn,at:clock+ms});return id;},clearTimeout(n){timers.delete(n);},
    requestAnimationFrame(f){frames.push(f);return frames.length;},cancelAnimationFrame(){frames=[];}});
  await new Promise(resolve=>setImmediate(resolve));
  return {window,document,scene,time,pause,skip,calls,main,advance,opening:elements.opening,
    created:()=>created,begun:()=>begun,finished:()=>finished,disposed:()=>disposed,
    visibility(hidden){document.hidden=hidden;document.send('visibilitychange');},
    frame:(now=16)=>frames.shift()?.(now)};
}
test('a plain homepage link plays the entire film exactly once and hands control to the interactive map',async()=>{
  for(const qs of ['', '?opening=65','?utm_source=portfolio','?hold=1','?shot=invalid&hold=1']){
    const p=await page(qs);
    assert.equal(p.created(),1);
    assert.equal(p.opening.dataset.chapters,undefined);
    assert.equal(p.calls[0],0);
    assert.equal(p.main.inert,true);
    const order=new Set();
    for(let ms=10;ms<=34010;ms+=100){p.frame(ms);order.add(p.scene.value);}
    assert.deepEqual([...order],opts.map(o=>o.value));
    assert.equal(p.calls.at(-1),32.6);
    assert.equal(p.begun(),1);assert.equal(p.finished(),0);
    assert.equal(p.main.inert,false);
    p.advance(15000);
    assert.equal(p.disposed(),1);
    assert.ok(p.opening.removed);
  }
});
test('links opened in a background tab start on Earth only after the first foreground event',async()=>{
  const p=await page('',{hidden:true});
  p.advance(80000);
  assert.equal(p.created(),0);assert.equal(p.finished(),0);
  assert.equal(p.window.ZT_openingReady,true);
  p.visibility(false);p.visibility(false);
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(p.created(),1);assert.equal(p.calls[0],0);
  p.frame(1500);p.frame(1600);assert.equal(p.calls.at(-1),.1);
});
test('profiling distinguishes an unopened background tab from interruptions after start, even at zero',async()=>{
  const p=await page('?flightProfile=1',{hidden:true});
  p.advance(800);p.visibility(false);
  await new Promise(resolve=>setImmediate(resolve));
  p.visibility(true);p.advance(444);p.visibility(false);
  p.frame(1000);p.frame(1100);p.visibility(true);p.advance(877);p.visibility(false);
  p.skip.send('click');
  const result=p.window.ZTFlightProfile;
  assert.deepEqual(Array.from(result.beforeFirstFrame,x=>x.ms),[800]);
  assert.deepEqual(Array.from(result.waits,x=>x.ms),[444,877]);
  assert.equal(result.firstFrameMs,800);
});
test('hidden time during decode remains in startup latency and is separated from the playback clock',async()=>{
  let resume;
  const p=await page('?flightProfile=1',{ready:new Promise(resolve=>resume=resolve)});
  p.advance(200);p.visibility(true);p.advance(1700);p.visibility(false);
  p.advance(300);resume(true);await new Promise(resolve=>setImmediate(resolve));
  p.frame(2210);p.frame(2226);p.skip.send('click');
  const q=p.window.ZTFlightProfile;
  assert.equal(q.firstFrameMs,2200);
  assert.equal(q.beforeFirstFrame[0].phase,'preparation');
  assert.equal(q.beforeFirstFrame[0].ms,1700);
  assert.equal(q.waits.length,0);
  assert.deepEqual(Array.from(q.samples,s=>s.ms),[16]);
});
test('hidden time does not eat the startup or resource timeout, visible time still does',async()=>{
  for(const options of [{ready:new Promise(()=>{})},{blocked:true}]){
    const p=await page('',options);
    p.advance(3250);p.visibility(true);p.advance(90000);
    assert.equal(p.finished(),0);
    p.visibility(false);p.advance(8749);
    assert.equal(p.finished(),0);
    p.advance(1);assert.equal(p.finished(),1);
    assert.equal(p.main.inert,false);
  }
});
test('resources finishing in a background tab allow autoplay from zero on return',async()=>{
  let resume;
  const p=await page('',{ready:new Promise(resolve=>resume=resolve)});
  p.visibility(true);resume(true);
  await new Promise(resolve=>setImmediate(resolve));
  p.advance(60000);
  assert.equal(p.calls.length,0);
  p.visibility(false);p.frame(90000);p.frame(90200);
  assert.deepEqual(p.calls,[0,.2]);assert.equal(p.finished(),0);
});
test('six named entry points share the timeline and invalid links start on Earth',async()=>{
  assert.deepEqual(opts.map(o=>o.value),['earth','santiago','andes','crossing','beijing','unfold']);
  assert.deepEqual(opts.map(o=>Number(o.dataset.at)),[0,4.55,9.73,14.4,18.08,25.4]);
  for(const o of opts){
    const p=await page('?shot='+o.value);
    assert.equal(p.opening.dataset.chapters,'true');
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
test('a homepage or preview link respects a project destination and reduced motion even in background',async()=>{
  for(const qs of ['','?shot=beijing'])for(const config of [{hash:'#harness'},{hash:'#beijing',hidden:true},{reduced:true}]){
    const p=await page(qs,config);
    assert.equal(p.finished(),1);assert.equal(p.calls.length,0);assert.notEqual(p.main.inert,true);
  }
});

test('a foreground shot survives tab switching without a time jump or an unintended resume',async()=>{
  for(const entry of ['?shot=beijing','?shot=beijing&hold=1','menu','pause','auto']){
    const p=await page(entry.startsWith('?')?entry:entry==='menu'?'?shot=earth':'');
    if(entry==='menu'){p.scene.value='beijing';p.scene.send('change');}
    if(entry==='pause')p.pause.send('click');
    p.frame(10);
    const at=p.calls.at(-1),before=p.calls.length;
    p.document.hidden=true;p.document.send('visibilitychange');
    p.frame(8500);
    assert.equal(p.calls.length,before);
    assert.equal(p.finished(),0);
    p.document.hidden=false;p.document.send('visibilitychange');
    p.frame(9100);
    assert.equal(p.calls.at(-1),at);
    p.frame(9200);
    const held=entry.includes('hold')||entry==='pause';
    assert.equal(p.calls.at(-1),held?at:at+.1);
  }
});

test('Tab reaches skip and cycles correctly for both the public and preview controls',async()=>{
  for(const query of ['','?shot=earth']){
  const p=await page(query);
  const tab=(from,shiftKey,expected)=>{
    from.focus();
    let wrapped=false;
    p.window.send('keydown',{target:from,key:'Tab',shiftKey,preventDefault(){wrapped=true;}});
    assert.equal(wrapped,Boolean(expected));
    if(expected)assert.equal(p.document.activeElement,expected);
  };
  if(query)tab(p.scene,false);
  else tab(p.scene,false,p.pause);
  tab(p.time,false);
  tab(p.skip,false,p.pause);
  tab(p.pause,true,p.skip);
  tab(p.skip,true);
  }
});
