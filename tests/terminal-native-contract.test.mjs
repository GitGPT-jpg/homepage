import test from 'node:test';
import assert from 'node:assert/strict';
import {terminalNativeIssues} from '../build/terminal-native-contract.mjs';

function evidence(expected={width:1440,height:900,dpr:2}){
  const width=Math.round(expected.width*expected.dpr),height=Math.round(expected.height*expected.dpr);
  const surface={alive:true,lost:false,mounted:true,connected:true,hidden:true,width,height,drawingBufferWidth:width,drawingBufferHeight:height};
  return {viewport:{...expected},rendering:{surface:{connected:true,width,height,cssWidth:expected.width,cssHeight:expected.height,logicalWidth:expected.width,logicalHeight:expected.height,pixelRatio:expected.dpr},orbit:{surface:{...surface,pixelRatio:expected.dpr}},pointCloud:{surface:{...surface}}}};
}

test('terminal native snapshot accepts the real hidden post-handoff state at native DPR',()=>{
  for(const expected of [{width:1440,height:900,dpr:2},{width:390,height:844,dpr:3},{width:1000,height:800,dpr:1.25},{width:1000,height:800,dpr:.8}]){
    assert.deepEqual(terminalNativeIssues(evidence(expected),expected),[]);
  }
});

test('a native stage cannot conceal a reduced Earth or point drawing buffer',()=>{
  const expected={width:1440,height:900,dpr:2};
  for(const layer of ['orbit','pointCloud'])for(const field of ['width','height','drawingBufferWidth','drawingBufferHeight']){
    const data=evidence(expected);data.rendering[layer].surface[field]=1000;
    assert(terminalNativeIssues(data,expected).includes((layer==='orbit'?'earth':'points')+':terminal-native-buffer-mismatch'));
  }
});

test('missing, lost, disposed or detached terminal surfaces fail without requesting new rendering',()=>{
  const expected={width:1440,height:900,dpr:2};
  for(const layer of ['orbit','pointCloud'])for(const [field,value] of [['alive',false],['lost',true],['mounted',false],['connected',false],['hidden',undefined]]){
    const data=evidence(expected);data.rendering[layer].surface[field]=value;
    assert(terminalNativeIssues(data,expected).some(x=>x.endsWith('surface-state-invalid')));
  }
  assert(terminalNativeIssues({},expected).length>0);
  for(const invalid of [null,{width:Infinity,height:900,dpr:2},{width:1440,height:NaN,dpr:2},{width:1440,height:900,dpr:0}])assert.deepEqual(terminalNativeIssues(evidence(),invalid),['invalid-terminal-native-expectation']);
});

test('terminal viewport, native ratio and visible stage CSS geometry remain independent checks',()=>{
  const expected={width:1440,height:900,dpr:2};
  let data=evidence(expected);data.viewport.dpr=1;assert(terminalNativeIssues(data,expected).includes('terminal-viewport-mismatch'));
  data=evidence(expected);data.rendering.surface.cssWidth=720;assert(terminalNativeIssues(data,expected).includes('terminal-stage-native-size-mismatch'));
  data=evidence(expected);data.rendering.orbit.surface.pixelRatio=1;assert(terminalNativeIssues(data,expected).includes('earth:terminal-native-ratio-mismatch'));
});
