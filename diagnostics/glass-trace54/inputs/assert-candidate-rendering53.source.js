function assertCandidateRendering(candidate){
  assert.deepEqual(terminalNativeIssues(candidate.internal,{width:testWidth,height:testHeight,dpr:testDpr}),[],'each candidate must retain actual native stage/Earth/point buffers at finish');
  assert(Number.isFinite(candidate.internal?.filmSeconds)&&candidate.internal.filmSeconds>=32.6&&candidate.internal.completed===true,'each candidate must complete the original 32.6-second film');
  assert.deepEqual(canonicalSourceIssues(candidate.pointSource),[],'each candidate must retain the original geographic source bytes');
  assert.deepEqual(canonicalPointIssues(candidate.internal?.rendering?.pointCloud,{fullPlayback:true}),[],'each candidate must submit every original point and use the borrowed linear handoff');
  assert(candidate.internal?.rendering?.pointCloud?.gpuFrames>0,'real browser must execute the accelerated point renderer, not silently fall back');
  assert(candidate.internal.rendering.pointCloud.directPointFrames>0,'GPU points must be presented directly');
  assert.equal(candidate.internal.rendering.pointCloud.pointCount,24579,'all geographic points must be present in full playback');
  assert(candidate.internal.rendering.photography.directPhotoFrames>0,'native photo compositor must run');
  assert(candidate.internal.rendering.photography.styleWrites>0&&candidate.internal.rendering.photography.styleReuses>0,'photo style identity cache exercised');
  console.log('PHOTO STYLE ACCOUNTING',JSON.stringify({writes:candidate.internal.rendering.photography.styleWrites,reuses:candidate.internal.rendering.photography.styleReuses,avoidedSerializationWrites:candidate.internal.rendering.photography.avoidedSerializationWrites}));
  assert(candidate.internal.rendering.photography.boundedFrames===undefined,'rejected projected-layout experiment must not run');
  assert(candidate.internal.rendering.photography.nativeTransitions>0,'native masked transition must run');
  assert(candidate.internal.rendering.photography.regionalFrames>0,'native regional maps must run');
  assert(candidate.internal.rendering.coveredGlassFrames>0,'must exercise occlusion-aware glass composition');
  assert(candidate.internal.rendering.hiddenRidgeFrames>0,'must exercise transparent ridge culling');
  assert.equal(candidate.internal.rendering.orbit.lightingMode,'analytic','production lighting must use measured default');
  if(candidate.internal.rendering.orbit.staticCache.supported){
    const cache=candidate.internal.rendering.orbit.staticCache;
    assert(cache.hits>0,'stationary Earth must reuse native pixels');
    assert(cache.warmups>0,'stationary Earth cache must be filled during preparation');
    assert(cache.misses===0,'unchanged stationary camera must not rebuild its cache during playback');
  }
  assert(candidate.internal.rendering.santiagoCinemaFrames>0,'new Santiago photo must render');
  assert(candidate.internal.rendering.santiagoPortalFrames>0,'photographed tower-to-mountain light transition must run');
  assert(candidate.internal.rendering.santiagoWeather.frames>0&&candidate.internal.rendering.santiagoWeather.lightFrames>0,'Chile weather and light animation must render');
  assert(candidate.internal.rendering.weather.lightFrames>0,'Beijing animated golden light must render');
  assert(candidate.internal.rendering.weather.canvasFrames>0&&candidate.internal.rendering.weather.particleCount>0,'Beijing compact snow effects must actually render');
  assert(candidate.internal.rendering.santiagoWeather.canvasFrames>0&&candidate.internal.rendering.santiagoWeather.particleCount>0,'Santiago compact summer light dust must actually render');
  assert(candidate.internal.rendering.cinemaFrames>0,'new Beijing photograph must render');
  assert(candidate.internal.rendering.templeHeroFrames>0,'protected full exterior temple composition must render');
  assert(candidate.internal.rendering.weather.frames>0,'Beijing weather layer must render');
  assert(candidate.internal.rendering.pointCloud.warmups>0,'point pipeline must be prewarmed before playback');
  assert(candidate.internal.rendering.pointCloud.gpuFrames===candidate.internal.rendering.pointCloud.directPointFrames+candidate.internal.rendering.pointCloud.pointCopyFrames,'preflight draws must not inflate displayed point frames');
}
