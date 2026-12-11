const finite=x=>Number.isFinite(x)&&x>=0;
export function lifecycleIssues(record,policy){
  const issues=[],need=(condition,label)=>{if(!condition)issues.push(label);};
  need(record&&['atmosphereHook','profileHook','removeHook','timerHook'].every(key=>record[key]===true),'lifecycle-hooks-incomplete');
  need(record?.rendererCreates===1&&record?.rendererObserved===true,'renderer-instance-not-exactly-one');
  need(record?.truncated===false&&Array.isArray(record?.errors)&&record.errors.length===0,'lifecycle-evidence-incomplete');
  need(record?.finalRenderCount===1&&finite(record?.finalRenderReturnAt),'actual-final-render-return-missing-or-duplicate');
  const profile=record?.profile;
  need(profile?.completed===true&&profile?.finishReason==='completed'&&profile?.filmSeconds===policy.filmDuration,'original-full-film-not-completed');
  need(finite(profile?.firstFrameMs)&&profile.firstFrameMs<=policy.startupMs,'original-startup-window-not-qualified');
  need(Array.isArray(profile?.samples)&&profile.samples.length>100,'original-frame-samples-missing');
  for(const scene of ['arrival','santiago','glass','andes','ridge','travel','beijing','departure','unfold'])need(profile?.scenes?.[scene]?.count>0,'original-scene-missing:'+scene);
  const order=['finalRenderReturnAt','profileAssignedAt','releaseScheduledAt','releaseFiredAt','disposeEnterAt','disposeReturnAt','removeEnterAt','removeReturnAt','releaseReturnAt','removalObservedAt'];
  for(let i=0;i<order.length;i++){
    need(finite(record?.[order[i]]),'missing-page-timestamp:'+order[i]);
    if(i&&finite(record?.[order[i-1]])&&finite(record?.[order[i]]))need(record[order[i]]>=record[order[i-1]],'page-lifecycle-order:'+order[i]);
  }
  need(record?.releaseDelay===policy.originalCleanupDelayMs,'original-cleanup-delay-changed-or-not-observed');
  need(record?.disposeReturned===true&&record?.removeReturned===true&&record?.releaseReturned===true,'original-cleanup-did-not-return');
  need(record?.openingPresent===false&&record?.openingConnectedAfterRemove===false,'opening-not-actually-removed');
  const stopMs=finite(record?.removeReturnAt)&&finite(record?.finalRenderReturnAt)?record.removeReturnAt-record.finalRenderReturnAt:null;
  need(finite(stopMs)&&stopMs<=policy.filmStopMs,'original-five-second-stop-failed');
  return {issues,qualified:issues.length===0,actualFilmEndToRemoveMs:stopMs,
    actualScheduledReleaseDelayMs:finite(record?.releaseFiredAt)&&finite(record?.releaseScheduledAt)?record.releaseFiredAt-record.releaseScheduledAt:null,
    hostReceiptIsStopAnchor:false};
}
export function captionIssues(records,viewport){
  const issues=[],specs=[['santiago','圣地亚哥'],['andes','安第斯'],['beijing','北京'],['digital','一束光']];
  if(!Array.isArray(records)||records.length!==4)issues.push('expected-four-natural-visible-caption-reads');
  for(const [key,title] of specs){
    const found=Array.isArray(records)?records.filter(row=>row.scene===key):[];
    if(found.length!==1){issues.push(key+':missing-or-duplicate');continue;}
    const row=found[0];
    if(row.currentScene!==key||row.actualTitle!==title||row.shown!==true||row.brush!==true)issues.push(key+':actual-caption-not-selected');
    if(row.actualArt!=='yuwei-art'||row.artComplete!==true||!(row.artNaturalWidth>0)||row.artConnected!==true||!row.artSource?.includes('/title-art/'+key+'.svg'))issues.push(key+':actual-yuwei-art-not-observed');
    if(!(row.artRect?.width>0&&row.artRect?.height>0&&row.titleRect?.right<=viewport.width+2))issues.push(key+':actual-art-geometry-invalid');
    if(!(row.englishSize>=18&&row.englishRect?.width>0&&row.englishRect?.right<=viewport.width+2))issues.push(key+':english-secondary-title-invalid');
    if(row.error||!row.startMarker||!row.endMarker||!finite(row.enteredAt)||!finite(row.returnedAt)||row.returnedAt<row.enteredAt)issues.push(key+':caption-read-evidence-incomplete');
  }
  return issues;
}
