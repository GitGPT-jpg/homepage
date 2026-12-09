import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
const head=html.split('</head>')[0].match(/<script>([\s\S]*?)<\/script>/)[1];
function start({search='',hash='',hidden=false,reduced=false,width=1440,height=900}={}) {
  const listeners=new Map(),classes=new Set(),root={dataset:{}},timers=new Map();
  let clock=0,nextTimer=0;
  Object.defineProperty(root,'className',{get:()=>[...classes].join(' '),set:value=>{classes.clear();for(const name of value.split(/\s+/))if(name)classes.add(name);}});
  root.classList={add:name=>classes.add(name),remove:name=>classes.delete(name),contains:name=>classes.has(name)};
  const document={documentElement:root,hidden,addEventListener(type,listener,options){assert.equal(options.once,true);listeners.set(type,listener);}};
  const location={search,hash},motion={matches:reduced},window={};
  const setTimeout=(callback,delay)=>{const id=++nextTimer;timers.set(id,{callback,at:clock+delay});return id;};
  const clearTimeout=id=>timers.delete(id);
  runInNewContext(head,{window,document,location,innerWidth:width,innerHeight:height,matchMedia:()=>motion,setTimeout,clearTimeout});
  return {root,window,document,location,motion,listeners,timers,
    advance(ms){
      const until=clock+ms;
      while(true){
        const due=[...timers].filter(([,timer])=>timer.at<=until).sort((a,b)=>a[1].at-b[1].at)[0];
        if(!due)break;
        const [id,timer]=due;clock=timer.at;timers.delete(id);timer.callback();
      }
      clock=until;
    },
    finishParsing(){const listener=listeners.get('DOMContentLoaded');listeners.delete('DOMContentLoaded');listener?.();}
  };
}

test('wide initial paint owns no opening control or readiness state',()=>{
  for(const [width,height] of [[1280,720],[1440,900],[900,560]]){
    const s=start({search:'?flightProfile=1',width,height});
    assert(s.root.classList.contains('opening-prepaint'));
    assert(!s.root.classList.contains('is-opening'));
    assert.equal(s.window.ZT_openingReady,undefined);
    assert.equal(s.root.dataset.mode,'wide');
    assert.equal(s.timers.size,1);
    s.finishParsing();assert(!s.root.classList.contains('opening-prepaint'));
    assert.equal(s.timers.size,0);
  }
});

test('stack layouts keep their original initial view even with an explicit prepaint query',()=>{
  for(const [width,height] of [[390,844],[844,390],[899,700],[1280,559],[900,900]]){
    const s=start({search:'?openingPrepaint=1',width,height});
    assert.equal(s.root.dataset.mode,'stack');assert.equal(s.root.className,'js');
    assert.equal(s.timers.size,0);assert.equal(s.listeners.size,0);
    assert.equal(s.window.ZT_openingReady,undefined);
  }
});

test('reduced motion, a destination hash and an initially hidden document retain the original initial view',()=>{
  for(const flags of [{reduced:true},{hash:'#beijing'},{hidden:true}]){
    const s=start({search:'?openingPrepaint=1',...flags});
    assert(!s.root.classList.contains('opening-prepaint'));
    assert.equal(s.listeners.size,0);
    assert.equal(s.timers.size,0);
    assert.equal(s.window.ZT_openingReady,undefined);
  }
});

test('explicit opt-out retains the original initial view for controlled comparisons',()=>{
  for(const search of ['?openingPrepaint=0','?flightProfile=1&openingPrepaint=0','?openingPrepaint=0&flightProfile=1']){
    const s=start({search});assert.equal(s.root.className,'js');assert.equal(s.listeners.size,0);assert.equal(s.timers.size,0);
  }
  for(const search of ['', '?flightProfile=1','?openingPrepaint=1','?openingPrepaint=00','?xopeningPrepaint=0']){
    const s=start({search});assert(s.root.classList.contains('opening-prepaint'));s.finishParsing();assert.equal(s.root.className,'js');
  }
});

test('parsing cleanup survives later scripts failing or entrance conditions changing',()=>{
  for(const change of [s=>{},s=>{s.location.hash='#chile';},s=>{s.document.hidden=true;},s=>{s.motion.matches=true;}]){
    const s=start({search:'?openingPrepaint=1'});change(s);
    // No application or opening script is needed to execute this fallback.
    s.finishParsing();assert(!s.root.classList.contains('opening-prepaint'));
    assert(!s.root.classList.contains('is-opening'));assert.equal(s.window.ZT_openingReady,undefined);
    assert.equal(s.timers.size,0);
  }
});

test('cleanup only removes its temporary marker and preserves the real opening or completed handoff',()=>{
  for(const state of ['is-opening','ready','settled']){
    const s=start({search:'?openingPrepaint=1'});s.root.classList.add(state);s.window.ZT_openingReady=true;
    s.finishParsing();assert(s.root.classList.contains(state));assert(!s.root.classList.contains('opening-prepaint'));
    assert.equal(s.window.ZT_openingReady,true);
    assert.equal(s.timers.size,0);
    s.advance(12000);assert(s.root.classList.contains(state));assert.equal(s.window.ZT_openingReady,true);
  }
});

test('a pending parser-blocking request stops hiding content at four seconds without app initialization',()=>{
  const s=start({search:'?openingPrepaint=1'});
  s.advance(3999);assert(s.root.classList.contains('opening-prepaint'));
  s.advance(1);assert.equal(s.root.className,'js');assert.equal(s.timers.size,0);
  assert.equal(s.window.ZT_openingReady,undefined);
  // A request that later aborts can still finish parsing safely.
  s.finishParsing();assert.equal(s.root.className,'js');assert.equal(s.timers.size,0);
});

test('late hash, reduced-motion and visibility changes cannot strand the temporary marker while parsing is pending',()=>{
  for(const change of [s=>{s.location.hash='#beijing';},s=>{s.motion.matches=true;},s=>{s.document.hidden=true;}]){
    const s=start({search:'?openingPrepaint=1'});s.advance(1000);change(s);s.advance(3000);
    assert.equal(s.root.className,'js');assert.equal(s.window.ZT_openingReady,undefined);
    assert.equal(s.timers.size,0);s.finishParsing();assert.equal(s.root.className,'js');
  }
});

test('the fallback cannot end a real opening or disturb ready and settled handoff state',()=>{
  for(const state of ['is-opening','ready','settled']){
    const s=start({search:'?openingPrepaint=1'});s.root.classList.add(state);s.window.ZT_openingReady=true;
    s.advance(4000);assert(s.root.classList.contains(state));assert(!s.root.classList.contains('opening-prepaint'));
    assert.equal(s.window.ZT_openingReady,true);assert.equal(s.timers.size,0);
    s.finishParsing();assert(s.root.classList.contains(state));assert.equal(s.window.ZT_openingReady,true);
  }
});
