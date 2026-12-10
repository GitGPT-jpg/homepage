// The original policy is made observable; no FPS gate is replaced or relaxed.
export const FLIGHT_LIFECYCLE_POLICY=Object.freeze({duration:32.6,startupMs:12000,textureMs:6500,photoMs:2000,releaseDelayMs:850,stopMs:5000});
// The deployed main99 profile predates finishReason. Only this exact baseline
// source may omit the property; no reason string is fabricated or substituted.
export const LEGACY_BASELINE_PROFILE_SOURCE=Object.freeze({head:'99be7266d6e8b814b43f40b27afd53c8a4e8e985',openingSha256:'5a848432d003ab54092b1b85d719bfe41c1a922ef9ca5480c17d050cb8c6e4e2'});
const finite=x=>Number.isFinite(x)&&x>=0;
const order=['finalRenderReturnAt','profileAssignedAt','releaseScheduledAt','releaseFiredAt','disposeEnterAt','disposeReturnAt','removeEnterAt','removeReturnAt','releaseReturnAt'];
export function assessLifecycleTiming(record){
  const issues=[],need=(condition,label)=>{if(!condition)issues.push(label);};
  for(let i=0;i<order.length;i++){
    need(finite(record?.[order[i]]),'missing-page-timestamp:'+order[i]);
    if(i&&finite(record?.[order[i-1]])&&finite(record?.[order[i]]))need(record[order[i]]>=record[order[i-1]],'page-lifecycle-order:'+order[i]);
  }
  need(record?.releaseDelay===FLIGHT_LIFECYCLE_POLICY.releaseDelayMs,'original-cleanup-delay-changed-or-missing');
  const stop=finite(record?.removeReturnAt)&&finite(record?.finalRenderReturnAt)?record.removeReturnAt-record.finalRenderReturnAt:null;
  need(finite(stop)&&stop<=FLIGHT_LIFECYCLE_POLICY.stopMs,'original-five-second-stop-failed');
  return {issues,qualified:issues.length===0,actualFilmEndToRemoveMs:stop,
    actualScheduledReleaseDelayMs:finite(record?.releaseFiredAt)&&finite(record?.releaseScheduledAt)?record.releaseFiredAt-record.releaseScheduledAt:null,
    hostReceiptIsStopAnchor:false};
}
export function assessFlightLifecycle(record,profile,trial={}){
  const timing=assessLifecycleTiming(record),issues=[],need=(condition,label)=>{if(!condition)issues.push(label);};
  need(record?.version==='flight-lifecycle57-v1','lifecycle-schema-missing-or-unknown');
  need(Object.entries(FLIGHT_LIFECYCLE_POLICY).every(([key,value])=>record?.policy?.[key]===value),'lifecycle-policy-changed-or-missing');
  need(record?.installations===1&&['atmosphere','profile','timer','remove'].every(key=>record?.hooks?.[key]===true),'lifecycle-hooks-incomplete-or-duplicate');
  need(record?.atmosphereAssignments===1&&record?.rendererCreates===1&&record?.rendererCreateReturns===1&&record?.rendererCreateThrows===0&&record?.renderersWrapped===1&&record?.openingBound===true,'original-renderer-not-exactly-one');
  need(record?.truncated===false&&Array.isArray(record?.errors)&&record.errors.length===0,'lifecycle-evidence-incomplete');
  need(record?.finalRenderCalls===1&&record?.finalRenderCount===1&&record?.finalRenderThrows===0,'actual-final-render-not-exactly-one-success');
  need(record?.profileAssignments===1,'original-profile-assignment-missing-or-duplicate');
  need(record?.releaseSchedules===1&&record?.releaseScheduleReturns===1&&record?.releaseScheduleThrows===0,'original-release-schedule-missing-or-duplicate');
  need(record?.releaseFires===1&&record?.releaseReturns===1&&record?.releaseThrows===0&&record?.releaseReturned===true,'original-release-did-not-return-exactly-once');
  need(record?.disposeCalls===1&&record?.disposeReturns===1&&record?.disposeThrows===0&&record?.disposeReturned===true&&record?.disposeReleaseId===1,'original-release-dispose-not-exactly-one-success');
  need(record?.removeCalls===1&&record?.removeReturns===1&&record?.removeThrows===0&&record?.removeReturned===true&&record?.removeReleaseId===1,'original-release-remove-not-exactly-one-success');
  need(record?.openingConnectedAfterRemove===false,'original-opening-not-actually-removed');
  const source=trial.sourceIdentity;
  const exactLegacyBaseline=trial.name==='baseline'&&source?.head===LEGACY_BASELINE_PROFILE_SOURCE.head&&source?.openingSha256===LEGACY_BASELINE_PROFILE_SOURCE.openingSha256&&Array.isArray(source?.readErrors)&&source.readErrors.length===0;
  const legacyMissing=exactLegacyBaseline&&record?.profileFinishReasonPresent===false&&profile!==null&&typeof profile==='object'&&!('finishReason' in profile);
  const reportedCompleted=record?.profileFinishReasonPresent===true&&profile?.finishReason==='completed';
  need(profile?.completed===true&&(reportedCompleted||legacyMissing)&&profile?.filmSeconds===FLIGHT_LIFECYCLE_POLICY.duration,'original-full-film-not-completed');
  need(finite(profile?.firstFrameMs)&&profile.firstFrameMs<=FLIGHT_LIFECYCLE_POLICY.startupMs,'original-startup-window-not-qualified');
  need(Array.isArray(profile?.samples)&&profile.samples.length>100,'original-frame-samples-missing');
  for(const scene of ['arrival','santiago','glass','andes','ridge','travel','beijing','departure','unfold'])need(profile?.scenes?.[scene]?.count>0,'original-scene-missing:'+scene);
  issues.push(...timing.issues);
  return {...timing,issues,qualified:issues.length===0,originalFrameGateRecalculated:false,
    profileSchema:{finishReasonMode:legacyMissing?'legacy-missing-field':reportedCompleted?'reported-completed':'missing-or-invalid',legacyCompatibilityApplied:legacyMissing,sourceMatched:exactLegacyBaseline}};
}
export function recordedRendererIdentity(profile,launchRequest){
  const orbit=profile?.rendering?.orbit,points=profile?.rendering?.pointCloud,gate=profile?.performanceGate;
  return {source:'original-finish-profile-before-dispose; no additional GL query',launchRequest:{...launchRequest},
    earth:{renderer:typeof orbit?.gpuRenderer==='string'?orbit.gpuRenderer:null,originalGateRenderer:typeof gate?.renderer==='string'?gate.renderer:null,
      originalGateHardware:gate?.hardware??null,terminalSurface:orbit?.surface??null},
    points:{backend:points?.backend??null,gpuFrames:points?.gpuFrames??null,cpuFrames:points?.cpuFrames??null,terminalSurface:points?.surface??null,
      deviceRenderer:null,deviceIdentity:'not independently recorded in the original point context'},
    physicalDeviceAttestation:null,reportedHardwareIsPhysicalAttestation:false,
    limitations:['launch flags and native DPR do not establish a physical GPU','reported-hardware is the original renderer-string classification, not independent physical-device attestation']};
}
