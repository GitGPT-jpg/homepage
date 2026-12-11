// Pure post-run interpretation of the existing original profile. No browser,
// renderer methods, GL queries or new playback instrumentation are used here.
export const originalEarth8kSources=Object.freeze([
  'assets/atmosphere/hd/earth-day-8192.webp',
  'assets/atmosphere/hd/earth-clouds-8192.webp',
  'assets/atmosphere/hd/earth-lights-8192.webp'
]);
const count=value=>Number.isInteger(value)&&value>=0;
const finite=value=>Number.isFinite(value)&&value>=0;
const text=value=>typeof value==='string'&&value.length>0;
const boolean=value=>typeof value==='boolean';
const valueOrNull=value=>value===undefined?null:value;

export function describeEarthWorkload(profile,viewport,browserVersion){
  const render=profile?.rendering,orbit=render?.orbit,texture=orbit?.texturePreparation;
  const selected=texture?.selectedSources,uploads=texture?.uploads,cache=orbit?.staticCache;
  const day=orbit?.dayOptimization,mesh=orbit?.meshOptimization,preflight=cache?.preflightGpu;
  const failures=[];
  const require=(name,ok)=>{if(!ok)failures.push(name);};
  const nativeBytes=Number.isFinite(viewport?.width)&&Number.isFinite(viewport?.height)&&Number.isFinite(viewport?.dpr)?
    Math.round(viewport.width*viewport.dpr)*Math.round(viewport.height*viewport.dpr)*8:null;
  const sourceSlots=originalEarth8kSources.map((file,index)=>{
    // uploadedSources is populated by texture unit. Inspect all three actual
    // indices: Array.every/map alone would silently skip a sparse failed slot.
    const selectedPresent=Array.isArray(selected)&&Object.hasOwn(selected,index);
    const uploadPresent=Array.isArray(uploads)&&Object.hasOwn(uploads,index)&&uploads[index]!==null&&typeof uploads[index]==='object';
    const upload=uploadPresent?uploads[index]:null;
    return {unit:index,expected:file,selected: selectedPresent?selected[index]:null,
      upload:upload?{file:valueOrNull(upload.file),width:valueOrNull(upload.width),height:valueOrNull(upload.height),
        startedMs:valueOrNull(upload.startedMs),completedMs:valueOrNull(upload.completedMs),cpuMs:valueOrNull(upload.cpuMs)}:null,
      qualified:selectedPresent&&selected[index]===file&&uploadPresent&&upload.file===file&&upload.width===8192&&upload.height===4096&&
        finite(upload.startedMs)&&finite(upload.completedMs)&&upload.completedMs>=upload.startedMs&&finite(upload.cpuMs)};
  });
  require('three selected sources in original day/cloud/night unit order',Array.isArray(selected)&&selected.length===3&&sourceSlots.every(slot=>slot.selected===slot.expected));
  require('three successful original 8192x4096 uploads in their actual units',Array.isArray(uploads)&&uploads.length===3&&sourceSlots.every(slot=>slot.qualified));
  require('reported WebGL Earth remains ready',render?.webglEarth===true);
  require('actual original renderer ready completed',finite(render?.preflightStages?.ready));
  require('original texture capability can hold the three 8K sources',Number.isInteger(texture?.maximum)&&texture.maximum>=8192);
  require('original texture request viewport matches native test viewport',texture?.prefetch?.viewport?.width===viewport?.width&&
    texture?.prefetch?.viewport?.height===viewport?.height&&texture?.prefetch?.viewport?.ratio===viewport?.dpr);
  require('at least one actual direct Earth presentation',count(orbit?.directOrbitFrames)&&orbit.directOrbitFrames>0);
  require('copy presentation counter is a finite nonnegative integer',count(orbit?.orbitCopyFrames));
  require('original static Earth cache is allocated at full native RGBA16F backing',cache?.supported===true&&nativeBytes>0&&cache.bytes===nativeBytes);
  require('original cache fill and actual movie cache use are observed',count(cache?.warmups)&&cache.warmups>0&&count(cache?.hits)&&cache.hits>0&&count(cache?.misses));
  // ready and timeout differ in queue/readiness cost, not in whether the
  // original cache-fill draw ran. Preserve both outcomes for total-cost review.
  require('original prewarm fence was attempted without failure or cancellation',
    ['ready','timeout'].includes(preflight?.status)&&finite(preflight?.ms));
  require('original analytic lighting configuration is known',orbit?.lightingMode==='analytic'&&Number.isInteger(orbit?.lightingTableWidth)&&orbit.lightingTableWidth>0);
  require('original texture filtering configuration is known',Number.isFinite(orbit?.textureAniso)&&orbit.textureAniso>=1&&
    Number.isFinite(orbit?.maxAniso)&&orbit.maxAniso>=orbit.textureAniso);
  require('default day shader and disabled mesh configuration are known',day?.enabled===true&&boolean(day?.supported)&&
    mesh?.enabled===false&&boolean(mesh?.supported)&&count(mesh?.frames)&&mesh.frames===0&&count(mesh?.indices)&&mesh.indices===0);
  require('day and mesh counters are finite nonnegative integers',count(day?.frames)&&count(day?.eligibleFrames)&&count(mesh?.eligibleFrames));
  require('actual browser and Earth renderer are identified',text(browserVersion)&&text(orbit?.gpuRenderer));
  require('original GPU timer capability is recorded',boolean(orbit?.gpuTiming?.supported));
  const signature={
    sourceUnits:sourceSlots.map(slot=>({unit:slot.unit,selected:slot.selected,file:slot.upload?.file??null,width:slot.upload?.width??null,height:slot.upload?.height??null})),
    maximum:valueOrNull(texture?.maximum),browserVersion:valueOrNull(browserVersion),gpuRenderer:valueOrNull(orbit?.gpuRenderer),
    nativeViewport:{width:viewport?.width??null,height:viewport?.height??null,dpr:viewport?.dpr??null},
    presentation:{directObserved:count(orbit?.directOrbitFrames)&&orbit.directOrbitFrames>0,copyObserved:count(orbit?.orbitCopyFrames)&&orbit.orbitCopyFrames>0},
    staticCache:{supported:valueOrNull(cache?.supported),bytes:valueOrNull(cache?.bytes),warmFillObserved:count(cache?.warmups)&&cache.warmups>0,movieHitsObserved:count(cache?.hits)&&cache.hits>0},
    lightingMode:valueOrNull(orbit?.lightingMode),lightingTableWidth:valueOrNull(orbit?.lightingTableWidth),
    textureAniso:valueOrNull(orbit?.textureAniso),maxAniso:valueOrNull(orbit?.maxAniso),
    day:{enabled:valueOrNull(day?.enabled),supported:valueOrNull(day?.supported)},
    mesh:{enabled:valueOrNull(mesh?.enabled),supported:valueOrNull(mesh?.supported),indices:valueOrNull(mesh?.indices)},
    gpuTimerSupported:valueOrNull(orbit?.gpuTiming?.supported)
  };
  const timing=orbit?.gpuTiming;
  return {version:'context47-original-earth-workload-v1',qualified:failures.length===0,failures,sourceSlots,signature,
    actual:{webglEarth:valueOrNull(render?.webglEarth),readyMs:valueOrNull(render?.preflightStages?.ready),
      directOrbitFrames:valueOrNull(orbit?.directOrbitFrames),orbitCopyFrames:valueOrNull(orbit?.orbitCopyFrames),
      staticCache:cache?{supported:valueOrNull(cache.supported),bytes:valueOrNull(cache.bytes),warmups:valueOrNull(cache.warmups),hits:valueOrNull(cache.hits),misses:valueOrNull(cache.misses),
        preflightGpu:preflight?{status:valueOrNull(preflight.status),ms:valueOrNull(preflight.ms)}:null}:null,
      dayFrames:valueOrNull(day?.frames),dayEligibleFrames:valueOrNull(day?.eligibleFrames),gpuTiming:timing?{...timing}:null},
    gpuTimingUsable:timing?.supported===true&&count(timing.samples)&&timing.samples>0&&timing.disjoint===0&&
      ['p50','p95','p99','max'].every(key=>Number.isFinite(timing[key])&&timing[key]>0),
    interpretation:'Comparison-only evidence from original successful-upload records, original readiness and actual Earth presentation/cache counters. It neither changes naturalPlaybackValid nor proves texture pixels, every individual Earth frame, visual acceptance or hardware FPS.',
    prewarmInterpretation:'ready versus timeout is retained as a cost outcome and is not forced equal. Failed, cancelled, unavailable, unsupported, submitted or not-run readiness cannot qualify this fixed full-cache comparison; those remain legitimate recorded functional outcomes where applicable.'};
}

export function compareEarthWorkloads(a,b){
  const qualified=a?.qualified===true&&b?.qualified===true;
  const keys=new Set([...Object.keys(a?.signature||{}),...Object.keys(b?.signature||{})]);
  const differingSignatureFields=[...keys].filter(key=>JSON.stringify(a?.signature?.[key])!==JSON.stringify(b?.signature?.[key]));
  return {qualified,signaturesMatch:Boolean(a?.signature&&b?.signature&&differingSignatureFields.length===0),
    comparable:qualified&&differingSignatureFields.length===0,differingSignatureFields,
    gpuTimingComparable:qualified&&differingSignatureFields.length===0&&a.gpuTimingUsable===true&&b.gpuTimingUsable===true,
    interpretation:'Both arms must use the same original three 8K sources, native static-cache configuration and presentation/filter/shader/renderer paths. Exact draw/cache counts and prewarm durations/status ready-versus-timeout remain outcomes, not equality gates.'};
}
