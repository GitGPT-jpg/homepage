import test from 'node:test';
import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import {closeFlightTrial,hasClosedFlightResources} from '../build/flight-trial-close.mjs';

test('another trial requires both actual owned-resource close confirmations',()=>{
  assert.equal(hasClosedFlightResources({passed:false,closure:{browser:{closed:true},server:{closed:true}}}),true);
  for(const record of [null,{}, {passed:true}, {closure:{browser:{closed:'true'},server:{closed:true}}},
    {closure:{browser:{closed:true},server:{closed:false}}}, {closure:{browser:{closed:false},server:{closed:true}}}]){
    assert.equal(hasClosedFlightResources(record),false);
  }
});

function fixture(){
  const events=[],pageErrors=[],page=new EventEmitter();let saved;
  page.on('pageerror',error=>pageErrors.push(String(error)));
  const browser={async close(){events.push('browser');}},site={async close(){events.push('server');}};
  const persist=report=>{events.push('persist');saved=structuredClone(report);};
  return {events,pageErrors,page,browser,site,persist,get saved(){return saved;}};
}

test('final trial record is written only after browser and server close',async()=>{
  const f=fixture(),report=await closeFlightTrial(f);
  assert.deepEqual(f.events,['browser','server','persist']);assert.equal(report.passed,true);
  assert.equal(f.saved.closure.browser.closed,true);assert.equal(f.saved.closure.server.closed,true);
  assert.deepEqual(f.saved.pageErrors,[]);assert.deepEqual(f.saved.latePageErrors,[]);
});

test('real late pageerror events during either asynchronous close fail the trial and reach final evidence',async()=>{
  for(const phase of ['browser','site']){
    const f=fixture();
    f[phase].close=async()=>{f.events.push(phase==='site'?'server':'browser');await Promise.resolve();f.page.emit('pageerror',new Error('late '+phase));};
    await assert.rejects(closeFlightTrial(f),error=>error instanceof AggregateError&&error.message.includes('late '+phase));
    assert.deepEqual(f.events,['browser','server','persist']);assert.equal(f.saved.passed,false);
    assert.equal(f.saved.closure.browser.closed,true);assert.equal(f.saved.closure.server.closed,true);
    assert.deepEqual(f.saved.pageErrors,['Error: late '+phase]);assert.deepEqual(f.saved.latePageErrors,['Error: late '+phase]);
  }
});

test('browser close failure still closes the server and preserves the original assertion',async()=>{
  const f=fixture(),original=new Error('building pixels failed'),closeError=new Error('browser close failed');
  f.browser.close=async()=>{f.events.push('browser');throw closeError;};
  await assert.rejects(closeFlightTrial({...f,primaryError:original}),error=>{
    assert(error instanceof AggregateError);assert.equal(error.cause,original);assert.deepEqual(error.errors,[original,closeError]);return true;
  });
  assert.deepEqual(f.events,['browser','server','persist']);assert.equal(f.saved.primaryError,String(original));
  assert.equal(f.saved.closure.browser.closed,false);assert.equal(f.saved.closure.browser.error,String(closeError));
  assert.equal(f.saved.closure.server.closed,true);assert.equal(f.saved.passed,false);
});

test('both close failures and a late page error are retained alongside the original failure',async()=>{
  const f=fixture(),original=new Error('source mismatch'),browserError=new Error('browser close'),serverError=new Error('server close');
  f.browser.close=async()=>{f.events.push('browser');throw browserError;};
  f.site.close=async()=>{f.events.push('server');f.page.emit('pageerror',new Error('late server event'));throw serverError;};
  await assert.rejects(closeFlightTrial({...f,primaryError:original}),error=>{
    assert.equal(error.cause,original);assert.deepEqual(error.errors.slice(0,3),[original,browserError,serverError]);assert.equal(error.errors.length,4);return true;
  });
  assert.deepEqual(f.events,['browser','server','persist']);assert.equal(f.saved.closure.server.error,String(serverError));
  assert.deepEqual(f.saved.latePageErrors,['Error: late server event']);
});

test('an existing failure remains the exact original throw when closure adds no failure',async()=>{
  const f=fixture(),original=new Error('startup timeout');
  async function trial(){try{throw original;}finally{await closeFlightTrial({...f,primaryError:original});}}
  await assert.rejects(trial(),error=>error===original);
  assert.equal(f.saved.primaryError,String(original));assert.equal(f.saved.passed,false);
  assert.equal(f.saved.closure.browser.closed,true);assert.equal(f.saved.closure.server.closed,true);
});

test('server-only and final-persistence failures cannot silently qualify an otherwise successful trial',async()=>{
  const server=fixture(),serverError=new Error('server close rejected');
  server.site.close=async()=>{server.events.push('server');throw serverError;};
  await assert.rejects(closeFlightTrial(server),error=>error.errors.includes(serverError));
  assert.equal(server.saved.passed,false);assert.equal(server.saved.closure.server.closed,false);
  const output=fixture(),writeError=new Error('final evidence write failed');
  await assert.rejects(closeFlightTrial({...output,persist(){output.events.push('persist');throw writeError;}}),error=>error.errors.includes(writeError));
  assert.deepEqual(output.events,['browser','server','persist']);
});

test('a preexisting page error is included even if no additional error arrives during close',async()=>{
  const f=fixture();f.page.emit('pageerror',new Error('existing error'));
  await assert.rejects(closeFlightTrial(f),/existing error/);
  assert.deepEqual(f.saved.pageErrors,['Error: existing error']);assert.deepEqual(f.saved.latePageErrors,[]);assert.equal(f.saved.passed,false);
});
