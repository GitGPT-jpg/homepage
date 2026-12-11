import test from 'node:test';
import assert from 'node:assert/strict';
import {nativeRenderingIssues,canonicalPointIssues,canonicalSourceIssues} from '../build/native-rendering-contract.mjs';

function canonicalPoints(){return {canonicalPoints:true,pointCount:24579,canonicalCount:24579,geographyHash:'fnv1a32:6f5b9188',pointBufferCount:24579,pointStyleMode:'canonical-map-exact-v1',backend:'webgl2-points',gpuFrames:10,directPointFrames:10,pointCopyFrames:0,cpuFrames:0,warmups:1,
  handoff:{mode:'borrowed-linear',status:'ready',borrowed:true,builds:1,frames:0,fallbackFrames:0,generation:2,width:2880,height:1800,additionalExplicitCanvasBackingBytes:0}};}
function canonicalSource(){return {available:true,canonical:true,count:24579,canonicalCount:24579,geographyHash:'fnv1a32:6f5b9188',coordinatesValid:true,orderedIds:true,finiteCoordinates:true,bytes:196632,sha256:'513413e071477ad4f36a1826f22fd367ae9468926032c1271fe61b18348d081a'};}

function fixture(width=1440,height=900,dpr=2){
  const viewport={width,height,dpr},backing={width:Math.round(width*dpr),height:Math.round(height*dpr)};
  const pointCloud=canonicalPoints();Object.assign(pointCloud.handoff,backing);
  return {expected:viewport,report:{pointCount:24579,pointCloud,pointSource:canonicalSource(),samples:[{t:.6,kind:'earth'},{t:15,kind:'earth'},{t:30.3,kind:'points'}].map(s=>({...s,viewport:{...viewport},stage:{...backing},layer:{kind:s.kind,...backing,cssWidth:width,cssHeight:height,hidden:false}}))}};
}
test('native rendering contract accepts actual desktop and phone surfaces with all geographic points',()=>{
  for(const size of [[1440,900,.8],[1440,900,1.25],[1440,900,2],[390,844,3],[5120,2880,4]]){const {report,expected}=fixture(...size);assert.deepEqual(nativeRenderingIssues(report,expected),[]);}
});
test('a native stage cannot conceal an Earth surface reduced to the former three-million-pixel budget',()=>{
  const {report,expected}=fixture();
  report.samples[0].layer.width=2191;report.samples[0].layer.height=1369;
  assert(nativeRenderingIssues(report,expected).includes('earth@0.6:layer-backing-mismatch'));
});
test('both actual device point counts fail instead of being called a complete canonical set',()=>{
  for(const count of [26273,6795]){const {report,expected}=fixture();report.pointCount=count;assert(nativeRenderingIssues(report,expected).includes('complete-geographic-point-count-mismatch'));}
});
test('missing, duplicate, hidden and incorrectly identified surfaces cannot pass',()=>{
  for(const mutate of [r=>r.samples.pop(),r=>r.samples.push(r.samples[0]),r=>r.samples[0].layer=null,r=>r.samples[0].layer.hidden=true,r=>r.samples[0].layer.kind='points']){
    const {report,expected}=fixture();mutate(report);assert(nativeRenderingIssues(report,expected).length>0);
  }
});
test('viewport, DPR, point backing and CSS geometry mismatches fail closed',()=>{
  for(const mutate of [r=>r.samples[0].viewport.dpr=1,r=>r.samples[0].viewport.width=980,r=>r.samples[0].stage.width=1440,r=>r.samples[2].layer.width=1440,r=>r.samples[2].layer.cssHeight=899]){
    const {report,expected}=fixture();mutate(report);assert(nativeRenderingIssues(report,expected).length>0);
  }
});

test('correct point count cannot conceal changed geography, a reduced GPU buffer, or legacy rendering',()=>{
  for(const mutate of [p=>p.canonicalPoints=false,p=>p.geographyHash='fnv1a32:00000000',p=>p.pointBufferCount=6795,p=>p.pointStyleMode='original-16-level',p=>p.backend='canvas-paths',p=>p.handoff.mode='legacy-default',p=>p.handoff.fallbackFrames=1,p=>p.handoff.additionalExplicitCanvasBackingBytes=1]){
    const {report,expected}=fixture();mutate(report.pointCloud);assert(nativeRenderingIssues(report,expected).length>0);
  }
});

test('the original source-byte gate rejects missing, reordered, nonfinite and different coordinate evidence',()=>{
  for(const mutate of [s=>s.available=false,s=>s.canonical=false,s=>s.count=6795,s=>s.orderedIds=false,s=>s.finiteCoordinates=false,s=>s.bytes=196628,s=>s.sha256='0'.repeat(64),s=>s.geographyHash='fnv1a32:00000000']){
    const source=canonicalSource();mutate(source);assert(canonicalSourceIssues(source).length>0);
  }
  assert(canonicalSourceIssues(undefined).length>0);
});

test('a recovered GPU backend cannot conceal any earlier CPU point fallback or unknown CPU count',()=>{
  for(const cpuFrames of [1,20,-1,undefined,null,NaN,Infinity,'0']){
    const {report,expected}=fixture();report.pointCloud.cpuFrames=cpuFrames;
    // All final GPU/source evidence still matches: a later successful prepare
    // can restore the backend label after an earlier failed GPU draw.
    assert.equal(report.pointCloud.backend,'webgl2-points');
    assert(nativeRenderingIssues(report,expected).includes('canonical-cpu-point-fallback-observed-or-unknown'));
    report.pointCloud.handoff.frames=8;
    assert(canonicalPointIssues(report.pointCloud,{fullPlayback:true}).includes('canonical-cpu-point-fallback-observed-or-unknown'));
  }
});

test('every full playback must contain a real linear handoff and finite frame accounting',()=>{
  const good=canonicalPoints();good.handoff.frames=8;
  assert.deepEqual(canonicalPointIssues(good,{fullPlayback:true}),[]);
  assert(canonicalPointIssues(canonicalPoints(),{fullPlayback:true}).includes('canonical-handoff-frames-not-observed'));
  for(const field of ['gpuFrames','directPointFrames','pointCopyFrames','warmups'])for(const invalid of [undefined,NaN,Infinity]){
    const bad=structuredClone(good);bad[field]=invalid;
    assert(canonicalPointIssues(bad,{fullPlayback:true}).length>0,field+' must fail closed');
  }
  for(const field of ['frames','width','height','generation','builds']){
    const bad=structuredClone(good);bad.handoff[field]=Infinity;
    assert(canonicalPointIssues(bad,{fullPlayback:true}).length>0,field+' must be finite');
  }
  const later=structuredClone(good);later.pointBufferCount=6795;
  assert.deepEqual(canonicalPointIssues(good,{fullPlayback:true}),[]);
  assert(canonicalPointIssues(later,{fullPlayback:true}).includes('complete-gpu-point-buffer-mismatch'),'a previous qualifying trial cannot qualify a later reduced point buffer');
});
