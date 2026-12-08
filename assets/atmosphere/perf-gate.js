// Quality acceptance is independent of the rendering code. Do not mistake
// completion, an average FPS, software rendering, or skipped shots for 60 FPS.
(function(global){
  'use strict';
  const bands=[[0,4.55,'arrival'],[4.55,7.55,'santiago'],[7.55,9.73,'glass'],[9.73,12.02,'andes'],[12.02,14.4,'ridge'],[14.4,18.08,'travel'],[18.08,21.86,'beijing'],[21.86,25.4,'departure'],[25.4,32.6,'unfold']];
  const percentile=(sorted,p)=>sorted.length?sorted[Math.min(sorted.length-1,Math.ceil(sorted.length*p)-1)]:null;
  function summarize(values,budget){
    const sorted=values.slice().sort((a,b)=>a-b),n=sorted.length,sum=sorted.reduce((a,b)=>a+b,0);
    return {count:n,p50:percentile(sorted,.5),p95:percentile(sorted,.95),p99:percentile(sorted,.99),max:n?sorted[n-1]:null,hit:n?values.filter(ms=>ms<=budget*1.06).length/n:0,fps:sum?1000*n/sum:0};
  }
  function evaluate(profile,target=60){
    if(target!==60&&target!==120)throw new Error('Target must be 60 or 120 FPS');
    const budget=1000/target,samples=profile.samples||[],reasons=[];
    const renderer=String(profile.rendering?.orbit?.gpuRenderer||''),software=/swiftshader|llvmpipe|softpipe|software|lavapipe|microsoft basic render/i.test(renderer);
    const hardware=renderer&&!software?'reported-hardware':software?'software':'unknown';
    const overall=summarize(samples.map(x=>x.ms),budget);
    if(!profile.completed||profile.filmSeconds<32.59)reasons.push('incomplete-playback');
    if(!samples.length||samples.some(s=>!Number.isFinite(s.ms)||s.ms<=0||!Number.isFinite(s.t)))reasons.push('invalid-frame-samples');
    if(overall.hit<.95||overall.p95===null||overall.p95>budget*1.06)reasons.push('overall-p95-budget');
    if(overall.p99===null||overall.p99>budget*1.20)reasons.push('overall-p99-budget');
    if(overall.max===null||overall.max>budget*2.05)reasons.push('long-frame');
    if(overall.fps<target*.98)reasons.push('effective-fps');
    if((profile.clockLostMs||0)>1)reasons.push('timeline-loss');
    if((profile.waits||[]).some(w=>w.ms>0))reasons.push('in-film-resource-wait');
    const scenes=Object.fromEntries(bands.map(([a,b,name])=>{
      const part=summarize(samples.filter(s=>s.t>=a&&s.t<b).map(s=>s.ms),budget);
      const minimum=Math.floor((b-a)*target*.95);
      if(part.count<minimum)reasons.push(name+':insufficient-frames');
      if(part.hit<.95||part.p95===null||part.p95>budget*1.06)reasons.push(name+':frame-budget');
      if(part.p99===null||part.p99>budget*1.20)reasons.push(name+':p99-budget');
      return [name,{...part,minimum}];
    }));
    // This is rAF evidence, not a hardware presentation-time guarantee. Native
    // device acceptance additionally requires repeat runs and visual review.
    return {target,budget,hardware,renderer,passed:reasons.length===0&&hardware==='reported-hardware',frameBudgetPassed:reasons.length===0,status:reasons.length?'fail':hardware==='reported-hardware'?'pass':'unverified-hardware',overall,scenes,reasons:hardware==='reported-hardware'?reasons:[...reasons,'native-gpu-unverified']};
  }
  global.ZTFlightGate={evaluate,bands};
})(typeof window!=='undefined'?window:globalThis);
