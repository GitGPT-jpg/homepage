(function () {
  'use strict';
  const root=document.documentElement, map=window.ZT?.map;
  const opening=document.getElementById('opening');
  if (!opening || !map) return;
  const motion=matchMedia('(prefers-reduced-motion: reduce)');
  if (motion.matches || location.hash || !window.ZTAtmosphere) {
    map.finishOpening();
    return;
  }

  const canvas=opening.querySelector('.flight-stage');
  const caption=opening.querySelector('.flight-caption');
  const pause=document.getElementById('flight-pause'), time=document.getElementById('flight-time');
  const skip=document.getElementById('opening-skip');
  const sceneSelect=document.getElementById('flight-scene');
  const chapters=Array.from(sceneSelect?.options||[],option=>({
    key:option.value,name:option.textContent,at:Number(option.dataset.at)
  }));
  const params=new URLSearchParams(location.search);
  const requestedShot=chapters.find(q=>q.key===params.get('shot'));
  const shotStart=requestedShot?.at||0;
  // Ordinary visitors see the original three controls. A valid shot link
  // explicitly enters the separate chapter preview.
  if(requestedShot)opening.dataset.chapters='true';
  const controls=[pause,requestedShot && sceneSelect,time,skip].filter(Boolean);
  const background=Array.from(document.querySelectorAll('body > .stage,body > .top,body > main,body > footer'));
  const events=new AbortController(), listen={signal:events.signal};
  const labels={santiago:['圣地亚哥','SANTIAGO  /  33° S · 70° W'],andes:['安第斯','ACROSS THE ANDES'],beijing:['北京','BEIJING  /  39° N · 116° E'],digital:['一束光','ACROSS THE WORLD · INTO THE FUTURE']};
  const palaceScene=!/(?:[?&])beijingScene=temple(?:&|$)/.test(location.search);
  if(palaceScene)labels.beijing=['北京','BEIJING · FORBIDDEN CITY'];
  const panoramaNote=caption.querySelector('.flight-panorama-note span');
  if(panoramaNote)panoramaNote.textContent=palaceScene?'故宫 · 中轴宫阙':'天坛 · 祈年殿';
  const duration=window.ZTAtmosphere.duration;
  // Opt-in telemetry: ?flightProfile=1. No frame-by-frame logging or network requests.
  const profile=new URLSearchParams(location.search).has('flightProfile') ? {frames:[],draws:[],waits:[],scenes:{},longTasks:[],started:performance.now(),firstFrame:null,clockLostMs:0,wallSamples:[]} : null;
  let observer,backgroundAt=document.hidden?performance.now():null;
  const beforeFirstFrame=[];
  if(profile && window.PerformanceObserver?.supportedEntryTypes?.includes('longtask')) {
    observer=new PerformanceObserver(list=>{for(const e of list.getEntries())profile.longTasks.push({start:Math.round(e.startTime),ms:Math.round(e.duration)});});
    observer.observe({type:'longtask',buffered:false});
  }
  let waitStart=0,finishReason='';
  function reportProfile(){
    if(!profile)return;
    const stats=values=>{const sorted=values.slice().sort((a,b)=>a-b);const pick=p=>sorted.length?+sorted[Math.min(sorted.length-1,Math.floor((sorted.length-1)*p))].toFixed(2):null;return {count:sorted.length,p50:pick(.5),p95:pick(.95),p99:pick(.99),max:pick(1)};};
    observer?.disconnect();
    const scenes=Object.fromEntries(Object.entries(profile.scenes).map(([name,frames])=>[name,stats(frames)]));
    window.ZTFlightProfile={frameMs:stats(profile.frames),drawCpuMs:stats(profile.draws),scenes,clockLostMs:Math.round(profile.clockLostMs),samples:profile.wallSamples,rendering:renderer?.diagnostics?.()||null,waits:profile.waits.slice(),longTasks:profile.longTasks.slice(),firstFrameMs:profile.firstFrame===null?null:Math.round(profile.firstFrame-profile.started),elapsedMs:Math.round(performance.now()-profile.started),filmSeconds:t,completed:t>=duration&&!waiting,finishReason,framesOver33ms:profile.frames.filter(x=>x>33.4).length,budget:{samples:profile.frames.length,at60:profile.frames.filter(x=>x<=17.2).length,at120:profile.frames.filter(x=>x<=8.7).length,effectiveFps:profile.frames.length?+(1000*profile.frames.length/profile.frames.reduce((a,b)=>a+b,0)).toFixed(1):null}};
    const requested=Number(new URLSearchParams(location.search).get('targetFps'))===120?120:60;
    const report=window.ZTFlightProfile;
    report.beforeFirstFrame=beforeFirstFrame.slice();
    report.viewport={width:innerWidth,height:innerHeight,dpr:devicePixelRatio||1};
    report.performanceGate=window.ZTFlightGate?.evaluate(report,requested)||null;
    console.info('Flight profile',report);
    showReport(report);
  }
  function showReport(report){
    const gate=report.performanceGate;if(!gate)return;
    const panel=document.createElement('details');panel.className='flight-profile-report';
    const title=document.createElement('summary');title.textContent=gate.target+' FPS 验收：'+(gate.passed?'帧预算通过':gate.status==='unverified-hardware'?'GPU 未核实':'尚未达标');
    const description=document.createElement('p');description.textContent='P95 '+(gate.overall.p95?.toFixed(1)??'–')+' ms · '+(gate.overall.hit*100).toFixed(1)+'% 帧预算 · '+gate.overall.fps.toFixed(1)+' FPS · '+gate.hardware;
    const copy=document.createElement('button');copy.type='button';copy.textContent='复制完整性能报告';copy.onclick=async()=>{try{await navigator.clipboard.writeText(JSON.stringify(report));copy.textContent='已复制';}catch(_){const box=document.createElement('textarea');box.value=JSON.stringify(report);panel.appendChild(box);box.select();}};
    const progress=document.createElement('p');
    const reasons={'startup-timeout':'开场加载超时','scene-resource-timeout':'镜头加载超时','renderer-init-failed':'画面初始化失败','preflight-unavailable':'缺少首帧素材','preflight-rejected':'准备出错','user-skip':'手动跳过','hidden':'页面转入后台','reduced':'减少动态效果','project':'进入项目','interrupted':'播放中断','completed':'播放结束'};
    const first=report.firstFrameMs===null?'未显示首帧':'首帧 '+report.firstFrameMs+' ms';
    progress.textContent=[reasons[report.finishReason]||report.finishReason,first,report.filmSeconds.toFixed(2)+' s',report.budget.samples+' 帧'].join(' · ');
    // Only the opt-in report gets a breakdown. All formatting happens once,
    // after playback. Nothing leaves this tab.
    const lines=document.createElement('pre');
    lines.style.cssText='white-space:pre-wrap;max-height:52vh;overflow:auto;font:11px/1.6 ui-monospace,monospace;margin:6px 0';
    const labels=['智利下潜','圣地亚哥','山际转场','安第斯','越过山脊','飞抵北京','北京','北京拉远','地球展开'];
    const n=v=>Number.isFinite(v)?v.toFixed(1):'–';
    const groups=Object.entries(gate.scenes);
    const stages=report.rendering?.preflightStages||{},o=report.rendering?.orbit;
    const slow=report.samples.filter(q=>q.ms>gate.budget*1.06).sort((a,b)=>b.ms-a.ms).slice(0,9);
    const extra=report.rendering?.zoom||{};
    lines.textContent=[
      report.viewport.width+'×'+report.viewport.height+' @'+report.viewport.dpr+'  '+(report.rendering?.regionBackend||'')+'  '+(report.rendering?.webglEarth?'WebGL':'备用地球'),
      '镜头   帧数   FPS   P95 / P99 / 最长（ms）',
      ...groups.map(([,s],i)=>[labels[i],s.count,n(s.fps),n(s.p95),n(s.p99),n(s.max)].join('  ')),
      '最慢帧（片中秒数 / 毫秒） '+(slow.map(q=>q.t.toFixed(3)+' / '+n(q.ms)).join('，')||'无超时'),
      '首帧前标签页在后台 '+report.beforeFirstFrame.reduce((sum,event)=>sum+event.ms,0)+' ms',
      '等待  '+(report.waits.map(q=>(q.reason==='background'?'后台':'素材')+' '+q.at.toFixed(2)+'s '+q.ms+'ms').join('，')||'无')+'  时间损失 '+report.clockLostMs+' ms',
      '绘制 CPU P99 / 最长 '+n(report.drawCpuMs.p99)+' / '+n(report.drawCpuMs.max)+'   地球 GPU P99 '+n(o?.gpuTiming?.p99),
      '初始化、纹理、场景、点阵、就绪 '+['layersCreated','textureDeadline','photosPrepared','pointsPrepared','ready'].map(k=>stages[k]??'–').join(' / '),
      '长任务 '+(report.longTasks.slice(-5).map(a=>a.start+'+'+a.ms).join('，')||'无'),
      '缩放 '+Object.entries(extra).map(([k,v])=>k+' '+v).join('  '),
      '未通过项 '+(gate.reasons.join('，')||'无')
    ].join('\n');
    panel.append(title,description,progress,lines,copy);document.body.appendChild(panel);
  }
  time.max=duration;
  let renderer,frame=0,last=0,t=shotStart,playing=true,dragging=false,ready=false,closed=false,started=false;
  let targetX=0,targetY=0,lookX=0,lookY=0,velocityX=0,velocityY=0,captionId='',lastUI=-1,deadline,waiting=false;
  const status=opening.querySelector('.flight-status');
  window.ZT_openingReady=true;
  root.classList.add('is-opening');
  background.forEach(el=>el.inert=true);

  // Only visible loading time counts toward either 12-second fallback.
  let deadlineAt=0;
  function armDeadline(ms=12000) {
    clearTimeout(deadline);
    deadlineAt=performance.now()+ms;
    deadline=setTimeout(()=>{
      if(backgroundAt===null && (!ready || waiting))
        finish(true,false,ready?'scene-resource-timeout':'startup-timeout');
    },ms);
  }

  function finish(immediate, user=false, reason='') {
    if (closed) return;
    closed=true;
    finishReason=reason||(user?'user-skip':t>=duration&&!waiting?'completed':'interrupted');
    if(profile && waitStart)profile.waits.push({at:t,ms:Math.round(performance.now()-waitStart)});
    reportProfile();
    const returnFocus=user || opening.contains(document.activeElement);
    events.abort();
    clearTimeout(deadline);
    cancelAnimationFrame(frame);
    background.forEach(el=>el.inert=false);
    const release=()=>{ renderer?.dispose(); opening.remove(); };
    if (immediate || motion.matches) {
      release();
      map.finishOpening();
    } else {
      map.begin();
      root.classList.add('settled');
      opening.classList.add('fade');
      setTimeout(release,850);
    }
    if (returnFocus) {
      document.getElementById('brand')?.focus({preventScroll:true});
    }
  }

  const titleBeats=[['santiago',4.62,7.30],['andes',9.87,11.92],['beijing',18.22,21.38],['digital',26.85,28.6]];
  const ease=(x)=>{x=Math.max(0,Math.min(1,x));return x*x*(3-2*x);};
  function updateCaption(){
    const beat=titleBeats.find(([,start,end])=>t>start && t<end);
    const id=beat?.[0]||'';
    if(id!==captionId){
      captionId=id;caption.dataset.scene=id;
      if(id){const [name,subtitle]=labels[id],title=caption.querySelector('strong');if(window.ZTFlightTitles)window.ZTFlightTitles.render(title,name);else title.textContent=name;const english=caption.querySelector('small');if(window.ZTFlightTitles?.renderSubtitle)window.ZTFlightTitles.renderSubtitle(english,subtitle);else english.textContent=subtitle;}
      caption.classList.toggle('show',Boolean(id));
      if(!id)caption.style.setProperty('--title-reveal','0');
    }
    if(beat){
      const [,start,end]=beat,enter=ease((t-start)/.65),exit=1-ease((t-end+.48)/.48),reveal=enter*exit;
      for(const [key,value] of [['--title-reveal',reveal.toFixed(3)],['--title-offset',((1-enter)*16).toFixed(2)+'px'],['--title-rule',enter.toFixed(3)]])if(caption.style.getPropertyValue(key)!==value)caption.style.setProperty(key,value);
    }
  }
  function updateControls(force=false) {
    const slice=Math.floor(t*10);
    if (slice===lastUI && !force) return;
    lastUI=slice;
    if (!dragging) time.value=String(t);
    time.style.setProperty('--played', (t/duration*100).toFixed(1)+'%');
    let chapter;
    for(const item of chapters){if(item.at>t)break;chapter=item;}
    if(chapter && sceneSelect.value!==chapter.key)sceneSelect.value=chapter.key;
    time.setAttribute('aria-valuetext',(chapter ? chapter.name+'，' : '')+Math.round(t)+' 秒，共 '+Math.round(duration)+' 秒');
  }

  function draw() {
    if (!ready || closed || backgroundAt!==null) return;
    if (!renderer.canRender(t)) {
      if (!waiting) {
        waiting=true;waitStart=performance.now();status.textContent='正在载入场景';opening.classList.add('is-waiting');
        armDeadline();
      }
      updateControls();
      return;
    }
    if (waiting) {
      if(profile && waitStart)profile.waits.push({at:t,ms:Math.round(performance.now()-waitStart)});
      waitStart=0;waiting=false;clearTimeout(deadline);status.textContent='';opening.classList.remove('is-waiting');
    }
    const begin=profile?performance.now():0;
    renderer.render(t,lookX,lookY,playing||dragging||Math.abs(velocityX)+Math.abs(velocityY)>.003);
    updateCaption();
    if(profile){profile.draws.push(performance.now()-begin);if(profile.firstFrame===null)profile.firstFrame=begin;}
    updateControls();
  }
  function tick(now) {
    if (closed) return;
    frame=0;
    if (backgroundAt!==null) return;
    if(profile && last && playing && !dragging && !waiting){
      const ms=now-last,scene=t<4.55?'arrival':t<7.55?'santiago':t<9.73?'glass':t<12.02?'andes':t<14.4?'ridge':t<18.08?'travel':t<21.86?'beijing':t<25.4?'departure':'unfold';
      profile.frames.push(ms);profile.wallSamples.push({t,ms,scene});(profile.scenes[scene] ||= []).push(ms);
    }
    // Playback follows real time, not the number of frames the GPU manages.
    // Retain a bounded spring step for pointer motion without turning missed frames into slow motion.
    const wallElapsed=last ? Math.max(0,(now-last)/1000) : 0;
    // A single severe stall must not erase a whole shot from the story. Preserve
    // the full timeline; the profiler reports the lost wall time as a failure.
    const filmElapsed=Math.min(wallElapsed,.25);
    if(profile&&playing&&!dragging&&!waiting)profile.clockLostMs=(profile.clockLostMs||0)+(wallElapsed-filmElapsed)*1000;
    const elapsed=Math.min(filmElapsed,.12);
    last=now;
    // Analytic critically damped spring: the camera has weight without overshoot.
    const omega=7,decay=Math.exp(-omega*elapsed);
    const dx=lookX-targetX,dy=lookY-targetY;
    const jx=velocityX+omega*dx,jy=velocityY+omega*dy;
    lookX=targetX+(dx+jx*elapsed)*decay;lookY=targetY+(dy+jy*elapsed)*decay;
    velocityX=(velocityX-omega*jx*elapsed)*decay;velocityY=(velocityY-omega*jy*elapsed)*decay;
    if (playing && !dragging && !waiting) t=Math.min(duration,t+filmElapsed);
    draw();
    if(waiting)return; // image completion/error will wake the clock; no busy RAF while stalled
    if(t>=duration && playing && !dragging){finish(false);return;}
    if (playing || dragging || Math.abs(targetX-lookX)+Math.abs(targetY-lookY)+Math.abs(velocityX)+Math.abs(velocityY)>.003) frame=requestAnimationFrame(tick);
  }
  function wake() {
    if(closed||backgroundAt!==null)return;
    if(!ready){renderer?.preview?.();return;}
    if(!frame){last=0;frame=requestAnimationFrame(tick);}
  }
  function toggle() {
    playing=!playing;
    pause.classList.toggle('paused',!playing);
    pause.setAttribute('aria-label',playing?'暂停播放':'继续播放');
    pause.title=playing?'暂停播放（空格）':'继续播放（空格）';
    wake();
  }
  function seek(seconds) {
    t=Math.max(0,Math.min(seconds,duration));
    last=0;updateControls(true);wake();
  }
  function size() {
    renderer?.resize(opening.clientWidth||innerWidth,opening.clientHeight||innerHeight,devicePixelRatio||1);
    if(ready)draw();else renderer?.preview?.();
  }
  function aim(e) {
    if(e.pointerType==='touch') return;
    // The flight stage is fixed and fills the viewport; avoid layout reads on pointermove.
    targetX=Math.max(-1,Math.min(1,2*e.clientX/Math.max(1,innerWidth)-1));
    targetY=Math.max(-1,Math.min(1,2*e.clientY/Math.max(1,innerHeight)-1));
    wake();
  }

  skip.addEventListener('click',()=>finish(true,true),listen);
  pause.addEventListener('click',toggle,listen);
  sceneSelect?.addEventListener('change',()=>{
    const target=chapters.find(q=>q.key===sceneSelect.value);
    if(target)seek(target.at);
  },listen);
  time.addEventListener('pointerdown',()=>{dragging=true;},listen);
  for (const ev of ['pointerup','pointercancel']) window.addEventListener(ev,()=>{dragging=false;wake();},listen);
  time.addEventListener('input',()=>seek(Number(time.value)),listen);
  canvas.addEventListener('pointermove',aim,{passive:true,signal:events.signal});
  canvas.addEventListener('pointerleave',()=>{targetX=targetY=0;wake();},listen);
  window.addEventListener('resize',size,listen);
  window.addEventListener('keydown',e=>{
    if(e.key==='Escape') {e.preventDefault();finish(true,true);return;}
    if(e.key==='Tab') {
      const ix=controls.indexOf(document.activeElement),end=controls.length-1;
      if(ix<0 || (!e.shiftKey && ix===end) || (e.shiftKey && ix===0)) {
        e.preventDefault();controls[e.shiftKey?end:0].focus();
      }
      return;
    }
    if(e.target===time || e.target===sceneSelect) return;
    if(e.code==='Space' && !controls.includes(e.target)) {e.preventDefault();toggle();}
    if(e.key==='ArrowLeft' || e.key==='ArrowRight') {
      e.preventDefault();
      const beats=renderer?.beats||[0];
      seek(e.key==='ArrowRight' ? (beats.find(x=>x>t+.12)??duration) : (beats.slice().reverse().find(x=>x<t-.45)??0));
    }
  },listen);
  motion.addEventListener('change',e=>{if(e.matches) finish(true,false,'reduced');},listen);
  window.addEventListener('hashchange',()=>finish(true,false,'project'),listen);
  document.addEventListener('visibilitychange',()=>{
    // A link opened in a new tab must not skip the opening, even if loading
    // finishes while another tab is visible. Playback and manual pause survive.
    if(document.hidden){
      if(backgroundAt!==null)return;
      backgroundAt=performance.now();
      clearTimeout(deadline);
      cancelAnimationFrame(frame);frame=0;last=0;dragging=false;
    }else if(backgroundAt!==null){
      const remaining=Math.max(0,deadlineAt-backgroundAt);
      // Before the first visible frame the playback clock is stopped. Keep
      // the full latency and event, including when the tab was backgrounded
      // mid-decode. After that frame even a stop at exactly t=0 counts.
      if(profile)(profile.firstFrame===null?beforeFirstFrame:profile.waits).push({
        at:t,ms:Math.round(performance.now()-backgroundAt),reason:'background',phase:!started?'initial':profile.firstFrame===null?'preparation':'playback'
      });
      backgroundAt=null;
      if(!started){start();return;}
      if(!ready || waiting)armDeadline(remaining);
      wake();
    }
  },listen);

  updateControls(true);
  if(requestedShot && params.get('hold')==='1')toggle();
  status.textContent='正在准备高清场景';opening.classList.add('is-waiting');
  function start(){
    if(started || closed || backgroundAt!==null)return;
    if(location.hash || motion.matches){finish(true,false,location.hash?'project':'reduced');return;}
    started=true;
    armDeadline();
    try {
      renderer=window.ZTAtmosphere.create(canvas,wake);
      size();
      Promise.all([renderer.ready(shotStart),Promise.race([window.ZTFlightTitles?.ready??Promise.resolve(),new Promise(resolve=>setTimeout(resolve,1200))])]).then(([ok])=>{
        if(closed)return;
        clearTimeout(deadline);
        if(!ok){finish(true,false,'preflight-unavailable');return;}
        status.textContent='';opening.classList.remove('is-waiting');
        ready=true;draw();if(!waiting)wake();
      },()=>finish(true,false,'preflight-rejected'));
    } catch (_) {finish(true,false,'renderer-init-failed');}
  }
  start();
})();
