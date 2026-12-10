// Host control-flow fixtures for the actual isolated lighting-check function.
// No Playwright import, browser, GPU callback, image readback or pixels run here.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resolve,basename} from 'node:path';
import {EventEmitter} from 'node:events';
import {runInNewContext} from 'node:vm';
import {closeFlightTrial} from '../build/flight-trial-close.mjs';

const source=readFileSync(new URL('../build/flight-e2e.mjs',import.meta.url),'utf8');
const start=source.indexOf('async function orbitLightingCheck(root){');
const end=source.indexOf('\n// Inspect the actual composited hero pixels',start);
assert(start>=0&&end>start,'the original isolated lighting-check function must be available');
const functionSource=source.slice(start,end);

function fixture({failureStage=null,originalError=null,browserCloseError=null,latePhase=null,finalWriteError=null}={}){
  const events=[],files=new Map(),page=new EventEmitter();
  page.goto=async url=>{
    events.push('goto');assert.equal(url,'http://fixture.invalid/__orbit_check');
    assert.equal(page.listenerCount('pageerror'),1,'the real pageerror handler must exist before navigation');
  };
  page.evaluate=async callback=>{
    events.push('evaluate');assert.equal(typeof callback,'function');
    if(failureStage==='evaluate')throw originalError;
    // Intentionally no simulated GPU/quality evidence: this fixture exercises
    // resource ownership and exception propagation, not the callback algorithm.
    return {views:[]};
  };
  const browser={
    async newPage(options){
      events.push('newPage');
      assert.deepEqual(JSON.parse(JSON.stringify(options)),{viewport:{width:960,height:540},deviceScaleFactor:1});
      if(failureStage==='newPage')throw originalError;
      return page;
    },
    async close(){
      events.push('browser-close');await Promise.resolve();
      if(latePhase==='browser')page.emit('pageerror',new Error('late browser pageerror'));
      if(browserCloseError)throw browserCloseError;
    }
  };
  const site={url:'http://fixture.invalid',async close(){
    events.push('server-close');await Promise.resolve();
    if(latePhase==='server')page.emit('pageerror',new Error('late server pageerror'));
  }};
  const run=runInNewContext('('+functionSource+')',{
    serve:async root=>{events.push('serve');assert.equal(root,'fixture-root');return site;},
    browser:async()=>{events.push('launch');if(failureStage==='launch')throw originalError;return browser;},
    closeFlightTrial,resolve,assert,out:'/orbit-lighting-host-fixture',console:{log(){}},
    writeFileSync(path,value){
      const file=basename(path);events.push('write:'+file);
      if(file==='orbit-lighting-final.json'&&finalWriteError)throw finalWriteError;
      files.set(file,JSON.parse(value));
    }
  });
  return {events,files,page,run:()=>run('fixture-root'),get final(){return files.get('orbit-lighting-final.json');}};
}

test('isolated lighting writes its own final receipt only after both owned resources close',async()=>{
  const f=fixture();assert.equal(await f.run(),undefined);
  assert.deepEqual(f.events,['serve','launch','newPage','goto','evaluate','write:orbit-lighting-comparison.json','browser-close','server-close','write:orbit-lighting-final.json']);
  assert.equal(f.final.name,'orbit-lighting');assert.equal(f.final.passed,true);
  assert.deepEqual(f.final.errors,[]);assert.deepEqual(f.final.trialClosure.latePageErrors,[]);
  assert.equal(f.final.trialClosure.closure.browser.closed,true);assert.equal(f.final.trialClosure.closure.server.closed,true);
});

test('launch or page creation failure still closes the server and retains the exact original exception',async()=>{
  for(const failureStage of ['launch','newPage']){
    const originalError=new Error('original '+failureStage),f=fixture({failureStage,originalError});
    await assert.rejects(f.run(),error=>error===originalError);
    assert.equal(f.events.filter(x=>x==='server-close').length,1);assert.equal(f.events.includes('evaluate'),false);
    assert.equal(f.final.passed,false);assert.equal(f.final.trialClosure.primaryError,String(originalError));
    assert.equal(f.final.trialClosure.closure.server.closed,true);
    assert.equal(f.final.trialClosure.closure.browser.attempted,failureStage==='newPage');
    assert.equal(f.final.trialClosure.closure.browser.closed,failureStage==='newPage');
  }
});

test('original evaluation failure survives cleanup and a browser-close rejection cannot skip the server',async()=>{
  for(const rejectClose of [false,true]){
    const originalError=new Error('original GPU evaluation failure'),browserCloseError=rejectClose?new Error('browser close failure'):null;
    const f=fixture({failureStage:'evaluate',originalError,browserCloseError});
    await assert.rejects(f.run(),error=>{
      if(!rejectClose)return error===originalError;
      assert(error instanceof AggregateError);assert.equal(error.cause,originalError);
      assert.deepEqual(error.errors,[originalError,browserCloseError]);return true;
    });
    assert.equal(f.events.filter(x=>x==='browser-close').length,1);assert.equal(f.events.filter(x=>x==='server-close').length,1);
    assert.equal(f.final.trialClosure.primaryError,String(originalError));assert.equal(f.final.passed,false);
    assert.equal(f.final.trialClosure.closure.browser.closed,!rejectClose);assert.equal(f.final.trialClosure.closure.server.closed,true);
    assert.equal(f.files.has('orbit-lighting-comparison.json'),false);
  }
});

test('the actual pageerror listener remains attached through either asynchronous close',async()=>{
  for(const latePhase of ['browser','server']){
    const f=fixture({latePhase});
    await assert.rejects(f.run(),error=>error instanceof AggregateError&&error.message.includes('late '+latePhase+' pageerror'));
    assert.equal(f.final.passed,false);
    assert.deepEqual(f.final.errors,['Error: late '+latePhase+' pageerror']);
    assert.deepEqual(f.final.trialClosure.latePageErrors,f.final.errors);
    assert.equal(f.final.trialClosure.closure.browser.closed,true);assert.equal(f.final.trialClosure.closure.server.closed,true);
  }
});

test('a failed lighting closure receipt is fatal after both close attempts',async()=>{
  const finalWriteError=new Error('lighting final receipt write failed'),f=fixture({finalWriteError});
  await assert.rejects(f.run(),error=>error instanceof AggregateError&&error.errors.includes(finalWriteError));
  assert.deepEqual(f.events.slice(-3),['browser-close','server-close','write:orbit-lighting-final.json']);
  assert.equal(f.files.has('orbit-lighting-final.json'),false);
});
