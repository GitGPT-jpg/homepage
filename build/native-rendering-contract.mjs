// Read the identified live rendering surface without acquiring a GL context,
// waiting for GPU completion, reading pixels, or drawing an extra frame.
// The caller captures its ordinary screenshot before collecting this metadata.
export function readNativeLayer(kind){
  const canvas=document.querySelector('.flight-gpu-layer[data-flight-layer="'+kind+'"]');
  const stage=document.querySelector('.flight-stage');
  const rect=canvas?.getBoundingClientRect();
  return {
    viewport:{width:innerWidth,height:innerHeight,dpr:devicePixelRatio},
    stage:stage?{width:stage.width,height:stage.height}:null,
    layer:canvas?{kind:canvas.getAttribute('data-flight-layer'),width:canvas.width,height:canvas.height,cssWidth:rect.width,cssHeight:rect.height,hidden:canvas.hidden}:null
  };
}

// Called after the ordinary native screenshot, outside performance sampling.
// Hash the real map snapshot in its original wx-then-wy byte order; a matching
// declared count alone cannot establish that the original geography survived.
export async function readCanonicalPointIdentity(){
  const data=window.ZT?.map?.dots?.(true);
  if(!data)return {available:false};
  const validCount=Number.isInteger(data.n)&&data.n>0;
  const coordinatesValid=validCount&&data.wx?.length===data.n&&data.wy?.length===data.n;
  if(!coordinatesValid)return {available:true,canonical:data.canonical===true,count:data.n,coordinatesValid:false};
  const coordinates=new Float32Array(data.n*2);
  coordinates.set(data.wx);coordinates.set(data.wy,data.n);
  let orderedIds=data.id?.length===data.n,finiteCoordinates=true;
  for(let i=0;i<data.n;i++){
    if(data.id?.[i]!==i)orderedIds=false;
    if(!Number.isFinite(data.wx[i])||!Number.isFinite(data.wy[i]))finiteCoordinates=false;
  }
  const digest=await crypto.subtle.digest('SHA-256',coordinates.buffer);
  const sha256=Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('');
  return {available:true,canonical:data.canonical===true,count:data.n,canonicalCount:data.canonicalCount,
    geographyHash:data.geographyHash,coordinatesValid,orderedIds,finiteCoordinates,
    bytes:coordinates.byteLength,sha256};
}

export function canonicalSourceIssues(source){
  const issues=[];
  if(source?.available!==true||source.canonical!==true)issues.push('canonical-source-unavailable');
  if(source?.count!==24579||source?.canonicalCount!==24579)issues.push('canonical-source-count-mismatch');
  if(source?.coordinatesValid!==true||source?.finiteCoordinates!==true||source?.orderedIds!==true)issues.push('canonical-source-coordinate-order-invalid');
  if(source?.bytes!==196632||source?.sha256!=='513413e071477ad4f36a1826f22fd367ae9468926032c1271fe61b18348d081a'||source?.geographyHash!=='fnv1a32:6f5b9188')issues.push('canonical-source-identity-mismatch');
  return issues;
}

// Apply to every candidate playback, including repeated performance trials.
// Native seek checks reach 31.8 seconds and may have no handoff fade frame.
export function canonicalPointIssues(points,{fullPlayback=false}={}){
  const issues=[],positive=x=>Number.isFinite(x)&&x>0;
  if(points?.canonicalPoints!==true)issues.push('canonical-point-policy-not-active');
  if(points?.pointCount!==24579||points?.canonicalCount!==24579)issues.push('complete-geographic-point-count-mismatch');
  if(points?.geographyHash!=='fnv1a32:6f5b9188')issues.push('canonical-geographic-identity-mismatch');
  if(points?.pointBufferCount!==24579)issues.push('complete-gpu-point-buffer-mismatch');
  if(points?.pointStyleMode!=='canonical-map-exact-v1')issues.push('canonical-point-style-mismatch');
  if(points?.backend!=='webgl2-points'||!positive(points?.gpuFrames)||!positive(points?.directPointFrames))issues.push('canonical-direct-gpu-points-not-observed');
  if(!Number.isFinite(points?.cpuFrames)||points.cpuFrames!==0)issues.push('canonical-cpu-point-fallback-observed-or-unknown');
  if(!positive(points?.warmups)||!Number.isFinite(points?.pointCopyFrames)||points.pointCopyFrames<0||points.gpuFrames!==points.directPointFrames+points.pointCopyFrames)issues.push('canonical-point-frame-accounting-invalid');
  const handoff=points?.handoff;
  if(handoff?.mode!=='borrowed-linear'||handoff?.borrowed!==true||handoff?.status!=='ready'||!positive(handoff?.builds)||handoff?.fallbackFrames!==0||handoff?.additionalExplicitCanvasBackingBytes!==0)issues.push('canonical-borrowed-handoff-invalid');
  if(!positive(handoff?.width)||!positive(handoff?.height)||!Number.isFinite(handoff?.generation)||handoff.generation<0)issues.push('canonical-borrowed-backing-invalid');
  if(!Number.isFinite(handoff?.frames)||handoff.frames<0||(fullPlayback&&!positive(handoff.frames)))issues.push('canonical-handoff-frames-not-observed');
  return issues;
}

// This gate covers native seek geometry and the complete geographic point set.
// It deliberately makes no claim about full-playback performance or hardware.
export function nativeRenderingIssues(report,expected){
  const issues=[];
  const required=[{t:.6,kind:'earth'},{t:15,kind:'earth'},{t:30.3,kind:'points'}];
  if(!expected||![expected.width,expected.height,expected.dpr].every(x=>Number.isFinite(x)&&x>0))return ['invalid-expected-viewport'];
  const width=Math.round(expected.width*expected.dpr),height=Math.round(expected.height*expected.dpr);
  if(!Array.isArray(report?.samples)||report.samples.length!==required.length)issues.push('missing-native-surface-samples');
  for(const need of required){
    const matches=Array.isArray(report?.samples)?report.samples.filter(s=>s?.t===need.t&&s?.kind===need.kind):[];
    const label=need.kind+'@'+need.t;
    if(matches.length!==1){issues.push(label+':missing-or-duplicate');continue;}
    const {viewport,stage,layer}=matches[0];
    if(viewport?.width!==expected.width||viewport?.height!==expected.height||viewport?.dpr!==expected.dpr)issues.push(label+':viewport-mismatch');
    if(stage?.width!==width||stage?.height!==height)issues.push(label+':stage-backing-mismatch');
    if(!layer||layer.kind!==need.kind||layer.hidden!==false)issues.push(label+':actual-layer-not-present');
    if(layer?.width!==width||layer?.height!==height)issues.push(label+':layer-backing-mismatch');
    if(layer?.cssWidth!==expected.width||layer?.cssHeight!==expected.height)issues.push(label+':layer-css-size-mismatch');
  }
  if(report?.pointCount!==24579)issues.push('complete-geographic-point-count-mismatch');
  issues.push(...canonicalPointIssues(report?.pointCloud),...canonicalSourceIssues(report?.pointSource));
  return issues;
}
