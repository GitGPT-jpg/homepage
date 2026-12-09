// Additional evidence audit only; never replaces the original numeric gate or proves physical hardware by itself.
export function nativeTrialIssues(trial,expected){
  const result=[],p=trial?.internal,r=p?.rendering,g=p?.performanceGate,v=p?.viewport;
  if(!expected.native)result.push("native-mode-not-requested");
  if(!p||!p.completed||p.filmSeconds<32.59||p.finishReason!=="completed")result.push("incomplete-playback");
  if(!v||v.width!==expected.width||v.height!==expected.height||v.dpr!==expected.dpr)result.push("viewport-mismatch");
  if(!Array.isArray(trial?.errors)||trial.errors.length!==0)result.push("page-errors-or-missing");
  if(r?.pointCloud?.pointCount!==24579)result.push("point-count-mismatch");
  if(!g||g.target!==expected.target||g.hardware!=="reported-hardware"||g.status!=="pass"||g.passed!==true||g.frameBudgetPassed!==true||!g.renderer||g.renderer!==r?.orbit?.gpuRenderer||/swiftshader|llvmpipe|softpipe|software|lavapipe|microsoft basic render/i.test(g.renderer))result.push("original-native-performance-gate-failed");
  return result;
}
