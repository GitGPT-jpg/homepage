import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {installFlightLifecycle57} from '../build/flight-lifecycle-probe.mjs';
import {FLIGHT_LIFECYCLE_POLICY as policy,assessLifecycleTiming,assessFlightLifecycle,recordedRendererIdentity} from '../build/flight-lifecycle-contract.mjs';

const fixtureBytes=readFileSync(new URL('./fixtures/diagnostic54-lifecycle-recorded.json',import.meta.url));
const recorded54=JSON.parse(fixtureBytes);
const clone=value=>JSON.parse(JSON.stringify(value));
function environment(options={}){
  const calls={create:[],render:[],dispose:[],remove:[],timers:[],clock:0,closest:[],forbidden:[]};
  let now=0,timerSerial=0;
  const removeResult={remove:true},renderResult={render:true},disposeResult={dispose:true};
  class Element{
    constructor(){this.isConnected=true;}
    remove(...args){calls.remove.push({receiver:this,args});if(options.removeError)throw options.removeError;this.isConnected=false;return removeResult;}
  }
  const opening=new Element(),canvas={closest(selector){calls.closest.push(selector);return options.noOpening?null:opening;}};
  const forbidden=name=>function(){calls.forbidden.push(name);throw Error('Forbidden operation: '+name);};
  const sandbox={Element,performance:{timeOrigin:123456,now(){calls.clock++;return now;}},
    setTimeout:function(...args){const id=++timerSerial;calls.timers.push({receiver:this,args,id});if(options.timerError)throw options.timerError;return id;},
    requestAnimationFrame:forbidden('rAF'),MutationObserver:forbidden('MutationObserver'),
    document:{createElement:forbidden('createElement'),querySelector:forbidden('querySelector')},
    getComputedStyle:forbidden('getComputedStyle'),console};
  sandbox.window=sandbox;
  if(options.foreignAtmosphere)Object.defineProperty(sandbox,'ZTAtmosphere',options.foreignAtmosphere);
  if(options.foreignProfile)Object.defineProperty(sandbox,'ZTFlightProfile',options.foreignProfile);
  const context=vm.createContext(sandbox);
  const install=()=>vm.runInContext('('+installFlightLifecycle57.toString()+')('+JSON.stringify(policy)+')',context);
  install();
  const renderer={render:function(...args){calls.render.push({receiver:this,args});if(options.renderError)throw options.renderError;return options.renderResult??renderResult;},
    dispose:function(...args){calls.dispose.push({receiver:this,args});if(options.disposeError)throw options.disposeError;return disposeResult;}};
  const api={create:function(...args){calls.create.push({receiver:this,args});if(options.createError)throw options.createError;return renderer;}};
  function bind(){sandbox.ZTAtmosphere=api;return api.create(canvas,{unchanged:true});}
  function snapshot(){return clone(sandbox.__flightLifecycle57.snapshot());}
  return {sandbox,context,calls,opening,canvas,renderer,api,install,bind,snapshot,setNow:value=>{now=value;},removeResult,renderResult,disposeResult};
}
function complete(f){
  f.bind();f.setNow(100);f.renderer.render(32.6,.1,.2,true);
  f.setNow(101);f.sandbox.ZTFlightProfile=clone(recorded54.profile);
  const release=function release(){f.renderer.dispose('original-dispose-arg');return f.opening.remove('original-remove-arg');};
  f.setNow(102);const timer=f.sandbox.setTimeout(release,850,'original-timer-arg');
  f.setNow(952);const scheduled=f.calls.timers.find(row=>row.id===timer);
  scheduled.args[0].call(f.sandbox,'original-timer-arg');
  return {raw:f.snapshot(),profile:f.sandbox.ZTFlightProfile,scheduled};
}

test('independent recorded54 time anchors retain their exact first-run values and software identity',()=>{
  assert.equal(createHash('sha256').update(fixtureBytes).digest('hex'),'6a1beb9ef1c5a7887b22206342680cbe308d2b15e37b22c459b6a27db64a682d');
  assert.equal(recorded54.provenance.pageEvidenceSha256,'65ab750cc7776aad6774a126196530ce11651cdc4b5affd50ec5ddf826ad6e4d');
  const timing=assessLifecycleTiming(recorded54.anchors);
  assert.deepEqual(timing,recorded54.original54Lifecycle);
  assert.equal(timing.actualFilmEndToRemoveMs,1728.3999999999942);
  assert.match(recorded54.profile.rendering.orbit.gpuRenderer,/SwiftShader/);
  assert.equal(recorded54.profile.performanceGate.passed,false);
  assert.equal(recorded54.profile.performanceGate.hardware,'software');
  // This old record has no lifecycle57 wrapper/association counters and cannot
  // be promoted to a new whole-run qualification.
  assert.equal(assessFlightLifecycle(recorded54.anchors,recorded54.profile).qualified,false);
});

test('passive installation performs no new scheduling, DOM/layout, canvas or GL work',()=>{
  const f=environment();assert.equal(f.calls.clock,0);assert.deepEqual(f.calls.timers,[]);assert.deepEqual(f.calls.forbidden,[]);
  f.bind();assert.equal(f.calls.clock,0);assert.deepEqual(f.calls.closest,['#opening']);
  f.renderer.render(0,0,0,false);f.renderer.render(19.5,.3,.4,true);
  assert.equal(f.calls.clock,0);assert.deepEqual(f.calls.forbidden,[]);assert.deepEqual(f.calls.timers,[]);
});

test('original create/render/dispose/remove keep exact receiver, arguments, return object and call count',()=>{
  const f=environment(),created=f.bind();assert.equal(created,f.renderer);assert.equal(f.calls.create.length,1);
  assert.equal(f.calls.create[0].receiver,f.api);assert.equal(f.calls.create[0].args[0],f.canvas);
  const renderThis={renderReceiver:true},extra={untouched:true};
  assert.equal(f.renderer.render.call(renderThis,32.6,.1,.2,true,extra),f.renderResult);
  assert.equal(f.calls.render[0].receiver,renderThis);assert.equal(f.calls.render[0].args[4],extra);
  const disposeThis={disposeReceiver:true};assert.equal(f.renderer.dispose.call(disposeThis,extra),f.disposeResult);
  assert.equal(f.calls.dispose[0].receiver,disposeThis);assert.equal(f.calls.dispose[0].args[0],extra);
  assert.equal(f.opening.remove(extra),f.removeResult);assert.equal(f.calls.remove[0].receiver,f.opening);assert.equal(f.calls.remove[0].args[0],extra);
  assert.deepEqual([f.calls.create.length,f.calls.render.length,f.calls.dispose.length,f.calls.remove.length],[1,1,1,1]);
  assert.equal(f.snapshot().disposeReleaseId,null);assert.equal(f.snapshot().removeReleaseId,null);
});

test('the original returned Promise identity is not awaited, replaced or chained',()=>{
  const promise=Promise.resolve('existing-render-result'),f=environment({renderResult:promise});f.bind();
  assert.equal(f.renderer.render(32.6),promise);assert.equal(f.snapshot().finalRenderCount,1);
});

test('original exceptions pass through once with identical thrown objects at every wrapped method',()=>{
  for(const [kind,call] of [['create',f=>f.bind()],['render',f=>{f.bind();f.renderer.render(32.6);}],['dispose',f=>{f.bind();f.renderer.dispose();}],['remove',f=>{f.bind();f.opening.remove();}]]){
    const original={kind},f=environment({[kind+'Error']:original});
    assert.throws(()=>call(f),error=>error===original);
    assert.equal(f.calls[kind].length,1);
    assert.equal(assessFlightLifecycle(f.snapshot(),recorded54.profile).qualified,false);
  }
});

test('unselected timers and other elements forward once without clock reads',()=>{
  const f=environment(),timerThis={timerReceiver:true},fn=()=>{},extra={extra:true};f.bind();
  for(const delay of [12000,6500,2000,850])assert.equal(f.sandbox.setTimeout.call(timerThis,fn,delay,extra),f.calls.timers.length);
  assert.equal(f.calls.clock,0);
  for(const row of f.calls.timers){assert.equal(row.receiver,timerThis);assert.equal(row.args[0],fn);assert.equal(row.args[2],extra);}
  const other=new f.sandbox.Element();other.remove(extra);assert.equal(f.calls.clock,0);assert.equal(f.snapshot().removeCalls,0);
});

test('original 850ms timer preserves timer id, scheduler/callback receivers, args and return',()=>{
  const f=environment();f.bind();f.renderer.render(32.6);f.sandbox.ZTFlightProfile=clone(recorded54.profile);
  const schedulerThis={scheduler:true},callbackThis={callback:true},arg={arg:true},returned={returned:true};let calls=0;
  function release(...args){calls++;assert.equal(this,callbackThis);assert.deepEqual(args,[arg]);f.renderer.dispose();f.opening.remove();return returned;}
  const id=f.sandbox.setTimeout.call(schedulerThis,release,850,arg),row=f.calls.timers[0];
  assert.equal(id,row.id);assert.equal(row.receiver,schedulerThis);assert.equal(row.args[1],850);assert.equal(row.args[2],arg);
  assert.equal(row.args[0].call(callbackThis,arg),returned);assert.equal(calls,1);
  const raw=f.snapshot();assert.equal(raw.releaseScheduleReturns,1);assert.equal(raw.releaseReturns,1);assert.equal(raw.disposeReleaseId,1);assert.equal(raw.removeReleaseId,1);
});

test('profile setter preserves the exact report and its subsequent production mutations',()=>{
  const f=environment();const profile={completed:true};f.sandbox.ZTFlightProfile=profile;
  profile.performanceGate={passed:false};profile.viewport={width:1280};
  assert.equal(f.sandbox.ZTFlightProfile,profile);assert.equal(f.sandbox.ZTFlightProfile.performanceGate,profile.performanceGate);
  assert.equal(f.snapshot().profileAssignments,1);assert.equal(f.snapshot().profileAssignedAt,0);
});

test('one natural original release chain qualifies page cleanup independently of its false FPS gate',()=>{
  const f=environment(),{raw,profile}=complete(f),assessment=assessFlightLifecycle(raw,profile);
  assert.deepEqual(assessment.issues,[]);assert.equal(assessment.qualified,true);assert.equal(assessment.actualFilmEndToRemoveMs,852);
  assert.equal(assessment.hostReceiptIsStopAnchor,false);assert.equal(assessment.originalFrameGateRecalculated,false);
  assert.equal(profile.performanceGate.passed,false);assert.equal(profile.performanceGate.hardware,'software');
  assert.deepEqual(f.calls.forbidden,[]);assert.equal(f.calls.timers.length,1);
});

test('5000ms is inclusive, longer/missing/nonfinite/negative timestamps cannot qualify or use host close',()=>{
  const {raw,profile}=complete(environment());
  const exact=clone(raw);exact.removeReturnAt=exact.releaseReturnAt=exact.finalRenderReturnAt+5000;
  assert.equal(assessFlightLifecycle(exact,profile).qualified,true);
  exact.removeReturnAt+=.0001;exact.releaseReturnAt=exact.removeReturnAt;
  assert(assessFlightLifecycle(exact,profile).issues.includes('original-five-second-stop-failed'));
  for(const value of [null,undefined,NaN,Infinity,-1]){
    const bad={...raw,finalRenderReturnAt:value,trialClosure:{passed:true,closure:{browser:{closed:true},server:{closed:true}}}};
    assert.equal(assessFlightLifecycle(bad,profile).qualified,false);
    assert.equal(assessFlightLifecycle(bad,profile).actualFilmEndToRemoveMs,null);
  }
  const zero=clone(raw);zero.finalRenderReturnAt=0;assert.equal(assessFlightLifecycle(zero,profile).qualified,true);
});

test('startup and complete-film contracts retain their original strict endpoints and all nine scenes',()=>{
  const {raw,profile}=complete(environment());
  const boundary=clone(profile);boundary.firstFrameMs=12000;assert.equal(assessFlightLifecycle(raw,boundary).qualified,true);
  boundary.firstFrameMs=12000.01;assert(assessFlightLifecycle(raw,boundary).issues.includes('original-startup-window-not-qualified'));
  for(const [key,value] of [['completed',false],['finishReason','startup-timeout'],['filmSeconds',0],['samples',[]]]){
    assert.equal(assessFlightLifecycle(raw,{...profile,[key]:value}).qualified,false);
  }
  for(const scene of ['arrival','santiago','glass','andes','ridge','travel','beijing','departure','unfold']){
    const bad=clone(profile);delete bad.scenes[scene];assert(assessFlightLifecycle(raw,bad).issues.includes('original-scene-missing:'+scene));
  }
});

test('missing, repeated, reordered, truncated and failed lifecycle evidence all fail closed',()=>{
  const {raw,profile}=complete(environment());
  for(const [key,value] of [['installations',2],['rendererCreates',2],['renderersWrapped',0],['openingBound',false],['finalRenderCalls',2],['finalRenderCount',0],['profileAssignments',2],['releaseSchedules',2],['releaseFires',2],['releaseScheduleReturns',0],['disposeCalls',2],['removeCalls',2],['disposeReleaseId',null],['removeReleaseId',null],['openingConnectedAfterRemove',true],['truncated',true],['errors',[{phase:'x'}]],['disposeReturned',false],['removeReturned',false],['releaseReturned',false],['releaseDelay',851]]){
    assert.equal(assessFlightLifecycle({...raw,[key]:value},profile).qualified,false,key);
  }
  assert.equal(assessFlightLifecycle({...raw,disposeEnterAt:raw.releaseFiredAt-1},profile).qualified,false);
  assert.equal(assessFlightLifecycle({...raw,policy:{...policy,stopMs:6000}},profile).qualified,false);
  assert.equal(assessFlightLifecycle(null,profile).qualified,false);
});

test('startup/immediate cleanup and foreign onReveal removal cannot impersonate the natural release',()=>{
  const early=environment();early.bind();early.renderer.dispose();early.opening.remove();
  assert.equal(early.snapshot().finalRenderCount,0);assert.equal(early.snapshot().releaseSchedules,0);
  assert.equal(assessFlightLifecycle(early.snapshot(),recorded54.profile).qualified,false);
  const foreign=environment();foreign.bind();foreign.renderer.render(32.6);foreign.sandbox.ZTFlightProfile=clone(recorded54.profile);foreign.opening.remove();
  const release=function release(){foreign.renderer.dispose();};foreign.sandbox.setTimeout(release,850);foreign.calls.timers[0].args[0]();
  assert.equal(foreign.snapshot().removeReleaseId,null);assert.equal(assessFlightLifecycle(foreign.snapshot(),recorded54.profile).qualified,false);
});

test('repeated endpoint/release callbacks are visible and never overwrite first anchors into a pass',()=>{
  const f=environment(),{profile,scheduled}=complete(f),first=f.snapshot();
  f.setNow(2000);f.renderer.render(32.6);scheduled.args[0]();
  const second=f.snapshot();assert.equal(second.finalRenderCalls,2);assert.equal(second.releaseFires,2);assert.equal(second.finalRenderReturnAt,first.finalRenderReturnAt);
  assert.equal(second.removeReturnAt,first.removeReturnAt);assert.equal(assessFlightLifecycle(second,profile).qualified,false);
});

test('dispose/release failure preserves original throw and does not manufacture successful remove',()=>{
  const error={original:'dispose failed'},f=environment({disposeError:error});f.bind();f.renderer.render(32.6);f.sandbox.ZTFlightProfile=clone(recorded54.profile);
  const release=function release(){f.renderer.dispose();f.opening.remove();};f.sandbox.setTimeout(release,850);
  assert.throws(()=>f.calls.timers[0].args[0](),value=>value===error);
  const raw=f.snapshot();assert.equal(raw.disposeThrows,1);assert.equal(raw.releaseThrows,1);assert.equal(raw.removeCalls,0);
  assert.equal(assessFlightLifecycle(raw,f.sandbox.ZTFlightProfile).qualified,false);
});

test('timer scheduling failure forwards the original error and keeps an incomplete release record',()=>{
  const error={timer:'original'},f=environment({timerError:error});f.bind();f.renderer.render(32.6);
  assert.throws(()=>f.sandbox.setTimeout(function release(){},850),value=>value===error);
  assert.equal(f.calls.timers.length,1);assert.equal(f.snapshot().releaseScheduleThrows,1);assert.equal(f.snapshot().releaseFires,0);
});

test('duplicate installation and unknown preexisting hooks cannot silently replace original hooks',()=>{
  const f=environment();const timer=f.sandbox.setTimeout,remove=f.sandbox.Element.prototype.remove;f.install();
  assert.equal(f.sandbox.setTimeout,timer);assert.equal(f.sandbox.Element.prototype.remove,remove);assert.equal(f.snapshot().installations,2);
  const foreign={untouched:true};const blocked=environment({foreignAtmosphere:{value:foreign,configurable:false,writable:false}});
  assert.equal(blocked.sandbox.ZTAtmosphere,foreign);assert.equal(blocked.snapshot().hooks.atmosphere,false);assert(blocked.snapshot().errors.length>0);
  const profile=environment({foreignProfile:{get(){return foreign;},configurable:true}});
  assert.equal(profile.sandbox.ZTFlightProfile,foreign);assert.equal(profile.snapshot().hooks.profile,false);
});

test('unknown receiver binding, instrumentation faults and bounded error overflow remain unqualified',()=>{
  const f=environment({noOpening:true});f.bind();assert.equal(f.snapshot().openingBound,false);assert(f.snapshot().errors.length>0);
  const overflow=environment();for(let i=0;i<40;i++)overflow.sandbox.ZTAtmosphere=null;
  assert.equal(overflow.snapshot().errors.length,32);assert.equal(overflow.snapshot().truncated,true);
  assert.equal(assessFlightLifecycle(overflow.snapshot(),recorded54.profile).qualified,false);
});

test('identity reuses original finish profile without inferring points hardware or trusting native launch flags',()=>{
  const identity=recordedRendererIdentity(recorded54.profile,{nativeRequested:true,browserVersion:'recorded-browser-version'});
  assert.match(identity.earth.renderer,/SwiftShader/);assert.equal(identity.earth.originalGateHardware,'software');
  assert.equal(identity.points.backend,'webgl2-points');assert.equal(identity.points.deviceRenderer,null);
  assert.equal(identity.physicalDeviceAttestation,null);assert.equal(identity.reportedHardwareIsPhysicalAttestation,false);
  const unknown=recordedRendererIdentity(null,{nativeRequested:true});assert.equal(unknown.earth.renderer,null);assert.equal(unknown.earth.originalGateHardware,null);
  const reported=clone(recorded54.profile);reported.rendering.orbit.gpuRenderer='ANGLE (redacted)';reported.performanceGate.hardware='reported-hardware';
  assert.equal(recordedRendererIdentity(reported,{}).physicalDeviceAttestation,null);
});
