// The production profile reads these actual surfaces at finish, before dispose.
// This is one terminal snapshot per trial. It does not establish every prior
// frame's resolution; live CSS geometry remains covered by native seek checks.
export function terminalNativeIssues(profile,expected){
  const issues=[];
  const positive=x=>Number.isFinite(x)&&x>0;
  if(!expected||![expected.width,expected.height,expected.dpr].every(positive))return ['invalid-terminal-native-expectation'];
  const width=Math.round(expected.width*expected.dpr),height=Math.round(expected.height*expected.dpr);
  const viewport=profile?.viewport;
  if(viewport?.width!==expected.width||viewport?.height!==expected.height||viewport?.dpr!==expected.dpr)issues.push('terminal-viewport-mismatch');
  const stage=profile?.rendering?.surface;
  if(stage?.connected!==true||stage?.logicalWidth!==expected.width||stage?.logicalHeight!==expected.height||stage?.pixelRatio!==expected.dpr)issues.push('terminal-stage-state-mismatch');
  if(stage?.width!==width||stage?.height!==height||stage?.cssWidth!==expected.width||stage?.cssHeight!==expected.height)issues.push('terminal-stage-native-size-mismatch');
  for(const [name,surface] of [['earth',profile?.rendering?.orbit?.surface],['points',profile?.rendering?.pointCloud?.surface]]){
    if(surface?.alive!==true||surface?.lost!==false||surface?.mounted!==true||surface?.connected!==true||typeof surface?.hidden!=='boolean')issues.push(name+':terminal-surface-state-invalid');
    // At the completed map handoff both GPU layers may correctly be hidden.
    // Never unhide them, force a draw or demand a nonzero hidden CSS rectangle.
    if(surface?.width!==width||surface?.height!==height||surface?.drawingBufferWidth!==width||surface?.drawingBufferHeight!==height)issues.push(name+':terminal-native-buffer-mismatch');
  }
  if(profile?.rendering?.orbit?.surface?.pixelRatio!==expected.dpr)issues.push('earth:terminal-native-ratio-mismatch');
  return issues;
}
