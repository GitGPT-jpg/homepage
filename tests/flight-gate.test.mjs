import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const global={};runInNewContext(readFileSync(new URL('../assets/atmosphere/perf-gate.js',import.meta.url),'utf8'),{window:global});
const {evaluate}=global.ZTFlightGate;
function healthy(fps=60){
  const n=Math.round(32.6*fps),samples=Array.from({length:n},(_,i)=>({t:i/fps,ms:1000/fps}));
  return {samples,completed:true,filmSeconds:32.6,clockLostMs:0,waits:[],rendering:{orbit:{gpuRenderer:'ANGLE (Apple, Apple M3, OpenGL 4.1)'}}};
}
test('stable 60 Hz native trace passes all nine scene budgets',()=>{assert.equal(evaluate(healthy()).passed,true);});
test('stable 120 Hz trace passes both gates',()=>{assert.equal(evaluate(healthy(120),60).passed,true);assert.equal(evaluate(healthy(120),120).passed,true);});
test('a skipped shot fails even when remaining frame timings are perfect',()=>{const p=healthy();p.samples=p.samples.filter(s=>s.t<9.73||s.t>=12.02);assert.equal(evaluate(p).passed,false);assert(evaluate(p).reasons.includes('andes:insufficient-frames'));});
test('long frame, resource wait and lost timeline time cannot be hidden by the median',()=>{const p=healthy();p.samples[10].ms=200;p.clockLostMs=150;p.waits=[{at:5,ms:20}];const g=evaluate(p);assert.equal(g.passed,false);assert(g.reasons.includes('long-frame'));assert(g.reasons.includes('timeline-loss'));assert(g.reasons.includes('in-film-resource-wait'));});
test('software or unknown GPU cannot certify the hardware gate',()=>{for(const renderer of ['ANGLE (Google, SwiftShader)','']){const p=healthy();p.rendering.orbit.gpuRenderer=renderer;const g=evaluate(p);assert.equal(g.frameBudgetPassed,true);assert.equal(g.passed,false);assert.equal(g.status,'unverified-hardware');}});
