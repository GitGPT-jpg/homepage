// Real Chromium, real site assets, identical instrumentation for baseline and candidate.
// Usage: node build/flight-e2e.mjs [baseline checkout path] [previous candidate checkout path]
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { createReadStream, statSync, mkdirSync, writeFileSync, existsSync } from 'node:fs';
import { resolve, extname, sep } from 'node:path';
import assert from 'node:assert/strict';
import {readAndesTransition,compareTransitionPixels,assertAndesTransition} from './transition-visual.mjs';
import {readNativeLayer,readCanonicalPointIdentity,canonicalSourceIssues,canonicalPointIssues,nativeRenderingIssues} from './native-rendering-contract.mjs';
import {closeFlightTrial,hasClosedFlightResources} from './flight-trial-close.mjs';
import {terminalNativeIssues} from './terminal-native-contract.mjs';
import {templeVisualSelection,readTempleScrollVisual,templeScrollVisualIssues} from './temple-scroll-visual.mjs';
import {FLIGHT_LIFECYCLE_POLICY,assessFlightLifecycle,recordedRendererIdentity} from './flight-lifecycle-contract.mjs';
import {createFlightAttemptLedger} from './flight-attempt-ledger.mjs';
import {readPlaybackSourceIdentity} from './flight-playback-source.mjs';
import {buildFlightSourceInit58} from './flight-source-observer58.mjs';
import {FLIGHT_PHOTO_HEADS58,readFlightPhotoManifest58,revalidateFlightPhotoManifest58,assessFlightPhotoSources58} from './flight-source-evidence58.mjs';

const out=resolve(process.env.FLIGHT_ARTIFACT_DIR||'flight-artifacts');
mkdirSync(out,{recursive:true});
const types={'.html':'text/html','.js':'application/javascript','.css':'text/css','.json':'application/json','.webp':'image/webp','.jpg':'image/jpeg','.woff':'font/woff','.woff2':'font/woff2','.mp4':'video/mp4','.svg':'image/svg+xml'};
async function serve(root){
  root=resolve(root);
  const server=createServer((req,res)=>{
    try{
      const pathname=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
      if(pathname==='/__orbit_check'){
        res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'});
        res.end('<!doctype html><meta charset="utf-8"><canvas id="stage" width="960" height="540"></canvas><script src="/assets/atmosphere/orbit.js"></script>');return;
      }
      const file=resolve(root,'.'+(pathname==='/'?'/index.html':pathname));
      if(!file.startsWith(root+sep)||!statSync(file).isFile()){res.writeHead(404).end();return;}
      res.writeHead(200,{'Content-Type':types[extname(file)]||'application/octet-stream','Cache-Control':'no-store'});
      createReadStream(file).pipe(res);
    }catch(_){res.writeHead(404).end();}
  });
  await new Promise(done=>server.listen(0,'127.0.0.1',done));
  return {url:'http://127.0.0.1:'+server.address().port,close:()=>new Promise((done,reject)=>server.close(error=>error?reject(error):done()))};
}
function stats(values){
  const sorted=values.slice().sort((a,b)=>a-b);
  const q=p=>sorted.length?+sorted[Math.floor((sorted.length-1)*p)].toFixed(2):null;
  return {count:sorted.length,p50:q(.5),p95:q(.95),p99:q(.99),max:q(1),over33ms:sorted.filter(x=>x>33.4).length};
}
const native=process.env.FLIGHT_NATIVE_GPU==='1',strict=process.env.FLIGHT_STRICT==='1';
const target=Number(process.env.FLIGHT_TARGET_FPS)===120?120:60;
const [testWidth,testHeight]=(process.env.FLIGHT_VIEWPORT||'1280x720').split('x').map(Number),testDpr=Number(process.env.FLIGHT_DPR||1);
async function browser(){
  const channel=process.env.FLIGHT_CHANNEL;
  return chromium.launch({headless:process.env.FLIGHT_HEADLESS!=='0',...(channel?{channel}:{}),args:native?['--no-sandbox']:['--no-sandbox','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
}
const installOriginalFullPlaybackProbe=()=>{
    const samples=[],waits=[],longTasks=[];
    let previous=0,lastT=0,waitStart=0,started=0,seen=false,ended=false;
    if(window.PerformanceObserver?.supportedEntryTypes?.includes('longtask')){
      new PerformanceObserver(list=>{for(const e of list.getEntries())longTasks.push({at:e.startTime,ms:e.duration});}).observe({type:'longtask'});
    }
    window.__flightProbe={samples,waits,longTasks,get lastT(){return lastT},get seen(){return seen},get ended(){return ended},get started(){return started}};
    function frame(now){
      const opening=document.querySelector('#opening'),slider=document.querySelector('#flight-time');
      if(opening&&slider&&document.documentElement.classList.contains('is-opening')){
        seen=true;const t=Number(slider.value),waiting=opening.classList.contains('is-waiting');
        if(t>0&&!started)started=now;
        if(waiting&&!waitStart)waitStart=now;
        if(!waiting&&waitStart){waits.push({at:t,ms:now-waitStart});waitStart=0;}
        if(started&&previous&&!waiting&&!opening.classList.contains('fade'))samples.push({t,ms:now-previous});
        previous=waiting?0:now;lastT=Math.max(lastT,t);
      }else if(seen){
        if(waitStart)waits.push({at:lastT,ms:now-waitStart});
        ended=true;return;
      }
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  };
const fullTrialRecords=new Map();
async function fullPlayback(root,name,options={}){
  const site=await serve(root),errors=[];
  let b,page,summary,primaryError=null,lifecycleEvidence=null,lifecyclePartial=null,browserVersion=null,sourceIdentity=null;
  let sourceManifest=null,rawPhotoSources=null,sourcePhase=null;
  const launchRequest={nativeRequested:native,headless:process.env.FLIGHT_HEADLESS!=='0',channel:process.env.FLIGHT_CHANNEL||null,
    args:native?['--no-sandbox']:['--no-sandbox','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader'],
    viewport:{width:testWidth,height:testHeight,dpr:testDpr},targetFps:target};
  function saveLifecycle(raw,profile,phase){
    const stem=name+'-lifecycle'+(phase==='ended'?'':'-'+phase);
    // Save actual/partial raw values first. No host timestamp can replace an
    // absent page endpoint, even when browser/server closure later succeeds.
    writeFileSync(resolve(out,stem+'.json'),JSON.stringify({version:'flight-lifecycle57-artifact-v1',name,phase,
      lifecycle:raw??null,profile:profile??null,sourceIdentity,launchRequest:{...launchRequest,browserVersion},unavailable:raw==null},null,2));
    const assessment=assessFlightLifecycle(raw,profile,{name,sourceIdentity}),identity=recordedRendererIdentity(profile,{...launchRequest,browserVersion});
    const evidence={phase,rawArtifact:stem+'.json',assessmentArtifact:stem+'-contract.json',assessment,sourceIdentity,rendererIdentity:identity};
    writeFileSync(resolve(out,evidence.assessmentArtifact),JSON.stringify(evidence,null,2));
    if(lifecycleEvidence?.phase!=='ended')lifecycleEvidence=evidence;else lifecyclePartial=evidence;
    return evidence;
  }
  function savePhotoSources(raw,phase){
    writeFileSync(resolve(out,name+'-photo-sources-'+phase+'.json'),JSON.stringify({name,phase,raw:raw??null,
      sourceManifestArtifact:name+'-photo-manifest.json',unavailable:raw==null},null,2));
    if(sourcePhase!=='ended'||phase==='ended'){rawPhotoSources=raw??null;sourcePhase=phase;}
  }
  try{
    sourceIdentity=readPlaybackSourceIdentity(root);
    saveLifecycle(null,null,'started');
    savePhotoSources(null,'started');
    const sourcePolicy=sourceIdentity.head===FLIGHT_PHOTO_HEADS58.main99?'main99':sourceIdentity.head===FLIGHT_PHOTO_HEADS58.flight55?'flight55':existsSync(resolve(root,'assets/atmosphere/hd/beijing-palace-snow.jpg'))?'snowline':'corner63';
    sourceManifest=await readFlightPhotoManifest58(root,{head:sourceIdentity.head,policy:sourcePolicy,viewport:launchRequest.viewport});
    writeFileSync(resolve(out,name+'-photo-manifest.json'),JSON.stringify(sourceManifest,null,2));
    assert(sourceManifest.qualified,'Actual source preflight must qualify before a browser starts: '+sourceManifest.readErrors.join(', '));
    const sourceInit=buildFlightSourceInit58(installOriginalFullPlaybackProbe);
    writeFileSync(resolve(out,name+'-source-init.json'),JSON.stringify(sourceInit,null,2));
    b=await browser();browserVersion=b.version();
    const context=await b.newContext({viewport:{width:testWidth,height:testHeight},deviceScaleFactor:testDpr});
    page=await context.newPage();
  await page.route('https://api.open-meteo.com/**',r=>{const chile=new URL(r.request().url()).searchParams.get('latitude')==='-33.417';return r.fulfill({contentType:'application/json',body:JSON.stringify({current:chile?{temperature_2m:28,weather_code:0,snowfall:0,cloud_cover:12,wind_speed_10m:11,wind_direction_10m:220,is_day:1,time:'2026-12-08T15:00'}:{temperature_2m:-3,weather_code:73,snowfall:.2,cloud_cover:90,wind_speed_10m:12,wind_direction_10m:290,is_day:0,time:'2026-12-08T19:00'}})})});
  page.on('pageerror',e=>errors.push(String(e)));
  await page.addInitScript({content:sourceInit.content});
    await page.goto(site.url+'/?flightProfile=1&targetFps='+target+(options.regionBackend?'&regionBackend='+options.regionBackend:''),{waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>window.__flightProbe?.ended,{},{timeout:180000});
    const report=await page.evaluate(()=>({samples:window.__flightProbe.samples,waits:window.__flightProbe.waits,longTasks:window.__flightProbe.longTasks,lastT:window.__flightProbe.lastT,seen:window.__flightProbe.seen,internal:window.ZTFlightProfile||null,lifecycle:window.__flightLifecycle57?.snapshot?.()??null,photoSources:window.__flightPhotoSources58?.snapshot?.()??null}));
    saveLifecycle(report.lifecycle,report.internal,'ended');
    savePhotoSources(report.photoSources,'ended');
    const bands=[[0,4.55,'arrival'],[4.55,7.55,'santiago'],[7.55,9.73,'glass'],[9.73,12.02,'andes'],[12.02,18.08,'travel'],[18.08,21.86,'beijing'],[21.86,25.4,'departure'],[25.4,33,'unfold']];
    summary={name,viewport:testWidth+'x'+testHeight+' DPR'+testDpr,renderer:native?'native GPU requested; inspect actual renderer':'headless Chromium / SwiftShader (not physical GPU)',completed:report.lastT>=32.4,lastT:report.lastT,frameMs:stats(report.samples.map(s=>s.ms)),scenes:Object.fromEntries(bands.map(([a,z,n])=>[n,stats(report.samples.filter(s=>s.t>=a&&s.t<z).map(s=>s.ms))])),waits:report.waits,longTasks:report.longTasks,internal:report.internal,errors,lifecycle:lifecycleEvidence.assessment,lifecycleArtifacts:lifecycleEvidence,rendererIdentity:lifecycleEvidence.rendererIdentity};
    // Evidence only: the performance probes have ended before hashing the live source.
    summary.pointSource=await page.evaluate(readCanonicalPointIdentity);
    writeFileSync(resolve(out,name+'.json'),JSON.stringify(summary,null,2));
    console.log(JSON.stringify({...summary,internal:summary.internal?{...summary.internal,samples:undefined}:null}));
    assert(summary.completed&&report.internal?.completed,name+' must play through the finale in both probes, not time out or skip');
    assert.equal(errors.length,0,errors.join('\n'));
    assert(summary.frameMs.count>100,'must observe real playback frames');
    assert(summary.lifecycle.qualified,name+' must complete original release/dispose/remove within the original 5s page-clock stop gate: '+summary.lifecycle.issues.join(', '));
    return summary;
  }catch(error){
    primaryError=error;
    // Reuse the existing failure-state evaluate; no additional page wait or
    // probe is introduced on a failed/hung page.
    await captureFailure(page,name,errors,error,state=>{saveLifecycle(state.lifecycle,state.lifecycleProfile,'failure');savePhotoSources(state.photoSources,'failure');});
    throw error;
  }finally{
    if(lifecycleEvidence===null||lifecycleEvidence.phase==='started')try{saveLifecycle(null,null,'unavailable');}catch(error){console.error('Lifecycle partial evidence unavailable:',String(error));}
    await closeFlightTrial({browser:b,site,pageErrors:errors,primaryError,persist:async final=>{
      // This callback follows both actual close attempts. Unknown/failed
      // closure blocks the helper before it reads any source bytes.
      const sourceRevalidation=await revalidateFlightPhotoManifest58(root,sourceManifest,{browserClosed:final.closure.browser.closed,serverClosed:final.closure.server.closed});
      const sourceAssessment=assessFlightPhotoSources58(rawPhotoSources,sourceManifest,{viewport:launchRequest.viewport,origin:new URL(site.url).origin});
      const photoSources={sourcePhase,manifestArtifact:name+'-photo-manifest.json',rawArtifact:sourcePhase?name+'-photo-sources-'+sourcePhase+'.json':null,
        assessment:sourceAssessment,revalidation:sourceRevalidation,qualified:sourceManifest?.qualified===true&&sourceRevalidation.qualified===true&&sourceAssessment.qualified===true};
      writeFileSync(resolve(out,name+'-photo-sources-contract.json'),JSON.stringify(photoSources,null,2));
      if(summary){summary.errors=final.pageErrors;summary.trialClosure=final;summary.photoSources=photoSources;}
      const record={...summary,name,errors:final.pageErrors,trialClosure:final,
        lifecycle:summary?.lifecycle??lifecycleEvidence?.assessment??null,
        lifecycleArtifacts:lifecycleEvidence,lifecyclePartial,photoSources,rendererIdentity:summary?.rendererIdentity??lifecycleEvidence?.rendererIdentity??null};
      fullTrialRecords.set(name,{originalGate:record.internal?.performanceGate??null,lifecycle:record.lifecycle,
        lifecycleArtifacts:record.lifecycleArtifacts,lifecyclePartial,photoSources,rendererIdentity:record.rendererIdentity,trialClosure:final});
      writeFileSync(resolve(out,name+'-final.json'),JSON.stringify(record,null,2));
      assert(photoSources.qualified,name+' submitted-source contract failed after closure; inspect '+name+'-photo-sources-contract.json');
    }});
  }
}
async function seekChecks(root,viewport,dpr,name){
  const site=await serve(root),errors=[],nativeReport={device:name,expected:{...viewport,dpr},samples:[],pointCount:null};
  let b,page,primaryError=null;
  try{
    b=await browser();
    const context=await b.newContext({viewport,deviceScaleFactor:dpr,hasTouch:name==='mobile'});
    page=await context.newPage();
  await page.route('https://api.open-meteo.com/**',r=>{const chile=new URL(r.request().url()).searchParams.get('latitude')==='-33.417';return r.fulfill({contentType:'application/json',body:JSON.stringify({current:chile?{temperature_2m:28,weather_code:0,snowfall:0,cloud_cover:12,wind_speed_10m:11,wind_direction_10m:220,is_day:1,time:'2026-12-08T15:00'}:{temperature_2m:-3,weather_code:73,snowfall:.2,cloud_cover:90,wind_speed_10m:12,wind_direction_10m:290,is_day:0,time:'2026-12-08T19:00'}})})});
  page.on('pageerror',e=>errors.push(String(e)));
    await page.goto(site.url+'/?flightProfile=1',{waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>Number(document.querySelector('#flight-time')?.value)>.15,{},{timeout:18000});
    await page.locator('#flight-pause').click();
    for(const [t,title] of [[0,null],[.6,null],[3.8,null],[5.5,'圣地亚哥'],[8.6,null],[10.7,'安第斯'],[12.3,null],[13.2,null],[14.4,null],[15,null],[16.35,null],[17.5,null],[19.5,'北京'],[22.1,null],[22.55,null],[23.7,null],[25.4,null],[27.4,'一束光'],[30.3,null],[31.8,null],[5.5,'圣地亚哥']]){
      await page.evaluate(t=>{
        const slider=document.getElementById('flight-time');slider.value=String(t);slider.dispatchEvent(new Event('input',{bubbles:true}));
      },t);
      await page.waitForFunction(()=>!document.querySelector('#opening')?.classList.contains('is-waiting'));
      await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
      const actual=await page.evaluate(()=>{
        const canvas=document.querySelector('.flight-stage'),caption=document.querySelector('.flight-caption');
        return {width:canvas.width,height:canvas.height,title:caption.querySelector('strong').textContent,show:caption.classList.contains('show'),brush:caption.querySelector('strong').classList.contains('flight-brush-title'),font:getComputedStyle(caption.querySelector('strong')).fontFamily,actualArt:caption.querySelector('strong').dataset.fontSource,artSrc:caption.querySelector('strong img')?.getAttribute('src'),artLoaded:!!caption.querySelector('strong img')?.naturalWidth,englishSize:parseFloat(getComputedStyle(caption.querySelector('small')).fontSize),englishOverflow:caption.querySelector('small').getBoundingClientRect().right>innerWidth+2,overflow:caption.querySelector('strong').getBoundingClientRect().right>innerWidth+2,weather:document.querySelector('.flight-city-weather:not([hidden])')?.dataset.weather,weatherLive:document.querySelector('.flight-city-weather:not([hidden])')?.dataset.live,weatherCity:document.querySelector('.flight-city-weather:not([hidden])')?.className,cinema:!!document.querySelector('.flight-photo-group[data-active="true"] img[src$="/santiago-alpenglow.jpg"],.flight-photo-group[data-active="true"] :is(img[src*="/beijing-palace-"],canvas[data-source$="/beijing-palace-snow.jpg"])'),palace:document.getElementById('opening')?.dataset.beijingPalace==='true',photo:!!document.querySelector('.flight-photo-group[data-active="true"]'),gpu:document.querySelectorAll('.flight-gpu-layer:not([hidden])').length};
      });
      assert.equal(actual.width,Math.round(viewport.width*dpr));
      assert.equal(actual.height,Math.round(viewport.height*dpr));
      if(title){assert(actual.show);assert.equal(actual.title,title);assert(actual.englishSize>=(name==='mobile'?13:18),'English subtitle must have a readable secondary-title size');assert(!actual.englishOverflow,'English subtitle must fit viewport');assert(actual.brush,'brush title must be displayed');assert.equal(actual.actualArt,'yuwei-art','exact Yu Wei title art must replace the fallback');assert(actual.artLoaded,'actual title artwork must be decoded');const key={'圣地亚哥':'santiago','安第斯':'andes','北京':'beijing','一束光':'digital'}[title];assert(actual.artSrc.includes('/title-art/'+key+'.svg'),'correct fixed Yu Wei title asset');assert(!actual.overflow,'title overflows at '+t);console.log('VERIFIED YUWEI TITLE',name,title,actual.artSrc,actual.englishSize);}

      const shot=await page.screenshot({path:resolve(out,name+'-'+String(t).replace('.','_')+'.png')});
      if(t===5.5||t===19.5){
        const meta=await page.evaluate(()=>{
          const label=document.querySelector('.flight-city-weather:not([hidden]) .flight-weather-meta');
          const rect=label.getBoundingClientRect(),parent=label.parentElement;
          return {text:label.innerText,visible:label.checkVisibility({opacityProperty:true,visibilityProperty:true}),
            x:rect.x,y:rect.y,width:rect.width,height:rect.height,parent:parent.getBoundingClientRect().toJSON(),
            color:getComputedStyle(label).color,opacity:getComputedStyle(parent).opacity};
        });
        writeFileSync(resolve(out,name+'-weather-'+t+'.json'),JSON.stringify(meta));
        assert(meta.visible&&meta.width>0&&meta.height>0&&meta.text.includes('°C'),'weather label at '+t);
      }
      if(t===17.5||t===22.55){
        const overlap=await page.evaluate(()=>{
          const scene=key=>document.querySelector('.flight-photo-group[data-active="true"][data-scene^="'+key+'"]');
          const palace=scene('beijing');
          return {opacity:palace?Number(getComputedStyle(palace).opacity):0,region:!!scene('region')};
        });
        assert(overlap.region&&overlap.opacity>0&&overlap.opacity<1,'the Palace and map must overlap at '+t);
      }
      if(t===.6||t===15||t===30.3){
        const kind=t===30.3?'points':'earth';
        nativeReport.samples.push({t,kind,...await page.evaluate(readNativeLayer,kind)});
      }
      if(t===31.8)nativeReport.pointSource=await page.evaluate(readCanonicalPointIdentity);
      if(t===8.6){
        // Capture first. Source readback can otherwise repair the very missing
        // incoming plane this visual acceptance is intended to detect.
        const pixels=await page.evaluate(readAndesTransition,{encoded:shot.toString('base64')});
        const metrics=compareTransitionPixels(pixels);
        writeFileSync(resolve(out,'andes-transition-'+name+'.json'),JSON.stringify({geometry:pixels.geometry,...metrics},null,2));
        writeFileSync(resolve(out,'andes-transition-'+name+'-reference.png'),Buffer.from(pixels.referencePng,'base64'));
        console.log('ANDES TRANSITION VISUAL',name,JSON.stringify(metrics));
        assertAndesTransition(metrics);
      }
      const bright=await page.evaluate(async encoded=>{
        const im=new Image();im.src='data:image/png;base64,'+encoded;await im.decode();
        const small=document.createElement('canvas');small.width=small.height=32;
        const c=small.getContext('2d',{willReadFrequently:true});c.drawImage(im,0,0,32,32);
        const pixels=c.getImageData(0,0,32,32).data;let n=0;
        for(let i=0;i<pixels.length;i+=4)if(pixels[i]+pixels[i+1]+pixels[i+2]>100)n++;
        return n;
      },shot.toString('base64'));
      assert(bright>5,'blank composited frame at '+t);
      if([5.5,10.7,19.5].includes(t))assert(actual.photo,'compositor photo plane not active');
      if(t===5.5){assert(actual.cinema,'new Santiago photo must be rendered');assert(actual.weatherCity?.includes('santiago'),'Santiago weather layer must be active');assert.equal(actual.weatherLive,'true');}
      if(t===19.5){
        assert(actual.cinema&&actual.palace,'the Palace photograph must be active');
        assert.equal(actual.weather,'snow');assert.equal(actual.weatherLive,'true');
        const roof=await page.evaluate(async encoded=>{
          const node=document.querySelector('.flight-photo-group[data-active="true"] :is(img[src$="/beijing-palace-snow.jpg"],canvas[data-source$="/beijing-palace-snow.jpg"])');
          if(!node)return null;
          const img=new Image();img.src=node.dataset.source||node.currentSrc;await img.decode();
          if(node.dataset.source&&(node.width!==img.naturalWidth||node.height!==img.naturalHeight))return null;
          const rect=node.getBoundingClientRect(),screen=new Image();
          screen.src='data:image/png;base64,'+encoded;await screen.decode();
          const c=document.createElement('canvas');c.width=32;c.height=24;
          const ctx=c.getContext('2d',{willReadFrequently:true});
          // Compare the actual first screenshot with the same area of central roof
          // in the decoded native photograph. A visible title alone cannot pass.
          const x=.474,y=.458,w=.055,h=.075;
          ctx.drawImage(img,x*img.naturalWidth,y*img.naturalHeight,w*img.naturalWidth,h*img.naturalHeight,0,0,32,24);
          const source=ctx.getImageData(0,0,32,24).data;
          const sx=screen.naturalWidth/innerWidth,sy=screen.naturalHeight/innerHeight;
          ctx.drawImage(screen,(rect.left+x*rect.width)*sx,(rect.top+y*rect.height)*sy,w*rect.width*sx,h*rect.height*sy,0,0,32,24);
          const painted=ctx.getImageData(0,0,32,24).data;
          let delta=0;for(let i=0;i<source.length;i++)if(i%4!==3)delta+=Math.abs(source[i]-painted[i]);
          return {native:img.naturalWidth===7291&&img.naturalHeight===4861,
            covers:rect.left<=1&&rect.top<=1&&rect.right>=innerWidth-1&&rect.bottom>=innerHeight-1,
            meanRgbDelta:delta/(32*24*3)};
        },shot.toString('base64'));
        assert(roof?.native&&roof.covers,'the native palace axis must fill the displayed Beijing shot');
        assert(roof.meanRgbDelta<28,'the first composed Beijing frame must visibly contain the roof: '+roof.meanRgbDelta);
      }
      if(t===30.3)assert(actual.gpu>0,'direct GPU presentation not active');
      console.log(name,t,actual);
    }
    await page.locator('#opening-skip').click();
    await page.waitForFunction(()=>!document.querySelector('#opening'));
    assert.equal(errors.length,0,errors.join('\n'));
    nativeReport.pointCloud=await page.evaluate(()=>window.ZTFlightProfile?.rendering?.pointCloud??null);
    nativeReport.pointCount=nativeReport.pointCloud?.pointCount??null;
    nativeReport.issues=nativeRenderingIssues(nativeReport,nativeReport.expected);
    nativeReport.passed=nativeReport.issues.length===0;
    writeFileSync(resolve(out,'native-rendering-'+name+'.json'),JSON.stringify(nativeReport,null,2));
    console.log('NATIVE RENDERING CONTRACT',name,JSON.stringify(nativeReport));
    return nativeReport;
  }catch(error){primaryError=error;await captureFailure(page,'seek-'+name,errors,error);throw error;}
  finally{await closeFlightTrial({browser:b,site,pageErrors:errors,primaryError,persist:final=>{
    nativeReport.errors=final.pageErrors;nativeReport.trialClosure=final;nativeReport.passed=nativeReport.passed===true&&final.passed;
    writeFileSync(resolve(out,'native-rendering-'+name+'-final.json'),JSON.stringify(nativeReport,null,2));
  }});}
}
// Controlled A/B: same GPU, textures, camera and backing dimensions.
// Readback is confined to this isolated test; normal playback never synchronizes.
async function orbitLightingCheck(root){
  const site=await serve(root),errors=[];
  let b,page,primaryError=null;
  try{
    b=await browser();
    page=await b.newPage({viewport:{width:960,height:540},deviceScaleFactor:1});
    page.on('pageerror',error=>errors.push(String(error)));
    await page.goto(site.url+'/__orbit_check',{waitUntil:'domcontentloaded'});
    const report=await page.evaluate(async()=>{
      const w=960,h=540,stage=document.getElementById('stage'),ctx=stage.getContext('2d',{willReadFrequently:true});
      const orbit=window.ZTOrbitHD.create(null,{preserveDrawingBuffer:true,mesh:true});
      if(!orbit)throw Error('WebGL2 unavailable');
      try{
        orbit.resize(w,h,1);orbit.mount(stage);
        if(!await orbit.load())throw Error('Earth textures did not load');
        orbit.seal();
        const canvas=document.querySelector('.flight-gpu-layer'),gl=canvas.getContext('webgl2');
        const nativeCache=orbit.diagnostics().staticCache.supported,daySupported=orbit.diagnostics().dayOptimization.supported,meshSupported=orbit.diagnostics().meshOptimization.supported;
        if(orbit.setLightingMode('lut')!=='lut')throw Error('lighting table unavailable');
        const views=[
          {name:'arrival',args:[w*.5,h*.49,235,-33.417,-70.607,0]},
          {name:'deep-zoom',args:[w*.5,h*.49,1120,39.8837,116.4066,0]},
          {name:'fully-daylit-zoom',args:[w*.5,h*.49,8500,39.8837,116.4066,0]},
          {name:'chile-moving-zoom',args:[w*.53,h*.49,2400,-33.417,-70.607,0]},
          {name:'beijing-moving-zoom',args:[w*.48,h*.50,2800,39.8837,116.4066,0]},
          {name:'digital',args:[w*.5,h*.49,235,39.8837,116.4066,.54]}
        ];
        const draw=(mode,args)=>{
          orbit.setDayOptimization(mode==='day');orbit.setMeshOptimization(mode==='mesh');
          orbit.setLightingMode(mode==='lut'?'lut':'analytic');orbit.setTextureAnisotropy(mode==='aniso4'?4:mode==='aniso8'?8:16);
          orbit.beginFrame();orbit.draw(ctx,w,h,...args,true,mode==='cache');orbit.endFrame();
        };
        function image(mode,args){
          draw(mode,args);
          ctx.fillStyle='#000';ctx.fillRect(0,0,w,h);ctx.drawImage(canvas,0,0,w,h);
          return ctx.getImageData(0,0,w,h).data;
        }
        const ext=gl.getExtension('EXT_disjoint_timer_query_webgl2');
        async function measure(mode,args){
          if(!ext)return null;
          const q=gl.createQuery();if(!q)return null;
          try{
            gl.beginQuery(ext.TIME_ELAPSED_EXT,q);draw(mode,args);gl.endQuery(ext.TIME_ELAPSED_EXT);gl.flush();
            const limit=performance.now()+10000;
            while(!gl.getQueryParameter(q,gl.QUERY_RESULT_AVAILABLE)){
              if(performance.now()>limit)return null;
              await new Promise(resolve=>requestAnimationFrame(resolve));
            }
            if(gl.getParameter(ext.GPU_DISJOINT_EXT))return null;
            return gl.getQueryParameter(q,gl.QUERY_RESULT)/1e6;
          }finally{gl.deleteQuery(q);}
        }
        const report=[];
        for(const view of views){
          const a=image('analytic',view.args),modes=['lut','aniso4','aniso8',...(nativeCache?['cache']:[]),...(daySupported&&view.name==='fully-daylit-zoom'?['day']:[]),...(meshSupported&&['chile-moving-zoom','beijing-moving-zoom','fully-daylit-zoom'].includes(view.name)?['mesh']:[])],differences={};
          for(const mode of modes){
            const beforeMesh=orbit.diagnostics().meshOptimization.frames;
            const b=image(mode,view.args);let total=0,max=0,beyond3=0,n=0;
            for(let i=0;i<a.length;i++){if(i%4===3)continue;const d=Math.abs(a[i]-b[i]);total+=d;max=Math.max(max,d);beyond3+=Number(d>3);n++;}
            differences[mode]={meanAbsoluteRgb:total/n,maxRgb:max,fractionBeyond3:beyond3/n,...(mode==='mesh'?{executed:orbit.diagnostics().meshOptimization.frames>beforeMesh}: {})};
          }
          const gpu=Object.fromEntries(['analytic',...modes].map(m=>[m,[]]));
          for(let i=0;i<4;i++)for(const mode of (i%2?[...modes,'analytic']:['analytic',...modes])){
            if(mode==='cache')draw(mode,view.args);
            const ms=await measure(mode,view.args);if(Number.isFinite(ms)&&ms>0)gpu[mode].push(ms);
          }
          report.push({scene:view.name,...differences.lut,differences,gpu,dayFrames:orbit.diagnostics().dayOptimization.frames,mesh:orbit.diagnostics().meshOptimization});
        }
        return {renderer:orbit.diagnostics().gpuRenderer,tableWidth:orbit.diagnostics().lightingTableWidth,staticCache:orbit.diagnostics().staticCache,maxAniso:orbit.diagnostics().maxAniso,views:report};
      }finally{orbit.dispose();}
    });
    writeFileSync(resolve(out,'orbit-lighting-comparison.json'),JSON.stringify(report,null,2));
    console.log('ORBIT LIGHTING A/B',JSON.stringify(report));
    for(const v of report.views){
      assert(v.meanAbsoluteRgb<.5,'lighting mean RGB deviation: '+v.scene);
      assert(v.fractionBeyond3<.001,'lighting visible pixel deviations: '+v.scene);
      assert(v.maxRgb<=8,'lighting max RGB deviation: '+v.scene);
      if(v.differences.cache){const c=v.differences.cache;assert(c.meanAbsoluteRgb<.5&&c.fractionBeyond3<.001&&c.maxRgb<=8,'native static cache image equivalence: '+v.scene);}
      // Mesh is explicitly experimental. Record its speed and image errors,
      // never treat a fallback or an untested mode as a production win.
      if(v.differences.mesh){const d=v.differences.mesh;console.log('MESH QUALIFICATION',v.scene,JSON.stringify({executed:d.executed,qualityPassed:d.executed&&d.meanAbsoluteRgb<.35&&d.fractionBeyond3<.001&&d.maxRgb<=12,comparison:v.gpu.mesh,baseline:v.gpu.analytic}));}
      if(v.differences.day){const d=v.differences.day;assert(v.dayFrames>0,'day specialization must actually execute');assert(d.meanAbsoluteRgb<.1&&d.fractionBeyond3<.0001&&d.maxRgb<=4,'day specialization image equivalence: '+v.scene);}
    }
  }catch(error){primaryError=error;throw error;}
  finally{await closeFlightTrial({browser:b,site,pageErrors:errors,primaryError,persist:final=>{
    writeFileSync(resolve(out,'orbit-lighting-final.json'),JSON.stringify({name:'orbit-lighting',errors:final.pageErrors,passed:final.passed,trialClosure:final},null,2));
  }});}
}
// Inspect the actual composited hero pixels, not only an image-load or
// brightness flag. Both title and weather must leave the measured building
// rectangle unobstructed at the real native-DPR browser screenshot.
async function captureFailure(page,name,errors,error,onState=null){
  // Preserve the actual failure state; diagnostic capture must never hide
  // the original assertion or convert a failed visual run into a pass.
  console.error('VISUAL FAILURE',name,String(error),JSON.stringify(errors));
  try{
    // Keep the original error even if the renderer has hung or no page was created.
    writeFileSync(resolve(out,name+'-failure.json'),JSON.stringify({errors,error:String(error)},null,2));
    if(!page)return;
    const state=await page.evaluate(withLifecycle=>({
      ...(withLifecycle?{lifecycle:window.__flightLifecycle57?.snapshot?.()??null,lifecycleProfile:window.ZTFlightProfile??null,photoSources:window.__flightPhotoSources58?.snapshot?.()??null}:{}),
      opening:!!document.getElementById('opening'),rootClass:document.documentElement.className,
      visibility:document.visibilityState,time:document.querySelector('#flight-time')?.value,
      status:document.querySelector('.flight-status')?.textContent,
      profile:window.ZTFlightProfile?{completed:window.ZTFlightProfile.completed,finishReason:window.ZTFlightProfile.finishReason,filmSeconds:window.ZTFlightProfile.filmSeconds,waits:window.ZTFlightProfile.waits,firstFrameMs:window.ZTFlightProfile.firstFrameMs,rendering:window.ZTFlightProfile.rendering}:null,
      groups:Array.from(document.querySelectorAll('.flight-photo-group')).map(g=>({scene:g.dataset.scene,active:g.dataset.active,visibility:getComputedStyle(g).visibility,images:Array.from(g.querySelectorAll('img')).map(im=>({src:im.getAttribute('src'),width:im.naturalWidth,height:im.naturalHeight,complete:im.complete,layoutWidth:im.style.width,transform:im.style.transform,display:getComputedStyle(im).display}))}))
    }),typeof onState==='function');
    if(onState)try{onState(state);}catch(captureError){console.error('Passive lifecycle failure-state save unavailable:',String(captureError));}
    console.error('VISUAL FAILURE STATE',JSON.stringify(state));
    writeFileSync(resolve(out,name+'-failure.json'),JSON.stringify({state,errors,error:String(error)},null,2));
    await page.screenshot({path:resolve(out,name+'-failure.png'),timeout:5000});
  }catch(e){console.error('Failure capture unavailable:',String(e));}
}
async function templeVisual(root,viewport,dpr,name){
  const site=await serve(root),errors=[];
  const selection=templeVisualSelection(process.env);
  let b,page,primaryError=null;
  try{
    b=await browser();
    page=await b.newPage({viewport,deviceScaleFactor:dpr,hasTouch:name==='mobile'});
    page.on('pageerror',e=>errors.push(String(e)));
    await page.route('https://api.open-meteo.com/**',r=>r.fulfill({contentType:'application/json',body:JSON.stringify({current:{temperature_2m:-3,weather_code:73,snowfall:.2,cloud_cover:90,wind_speed_10m:12,wind_direction_10m:290,is_day:0,time:'2026-12-08T19:00'}})}));
    const {legacy}=selection;
    await page.goto(site.url+'/?flightProfile=1&beijingScene=temple'+selection.query,{waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>Number(document.querySelector('#flight-time')?.value)>.15,{},{timeout:18000});
    await page.locator('#flight-pause').click();
    for(const t of [19.5,20.8]){
      await page.evaluate(t=>{const slider=document.getElementById('flight-time');slider.value=String(t);slider.dispatchEvent(new Event('input',{bubbles:true}));},t);
      await page.waitForFunction(()=>document.getElementById('opening')?.dataset.beijingHero==='true'&&!document.getElementById('opening').classList.contains('is-waiting')&&document.querySelector('.flight-photo-group[data-active="true"] img[src*="beijing-hero-cinema.webp"]')?.naturalWidth===5887,{},{timeout:20000});
      await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
      const info=await page.evaluate(()=>{
        const img=document.querySelector('.flight-photo-group[data-active="true"] img[src*="beijing-hero-cinema.webp"]'),a=img.getBoundingClientRect(),[l,t,r,b]=window.ZTAtmosphere.templeBounds;
        const subject={left:a.left+l*a.width,top:a.top+t*a.height,right:a.left+r*a.width,bottom:a.top+b*a.height};
        const c=document.querySelector('.flight-caption').getBoundingClientRect(),caption={left:c.left,top:c.top,right:c.right,bottom:c.bottom};
        const overlap=Math.max(0,Math.min(subject.right,caption.right)-Math.max(subject.left,caption.left))*Math.max(0,Math.min(subject.bottom,caption.bottom)-Math.max(subject.top,caption.top));
        const weather=document.querySelector('.flight-beijing-weather:not([hidden])');
        const panorama=document.getElementById('opening').dataset.beijingPanorama==='true';
        const photoRect={left:a.left,top:a.top,right:a.right,bottom:a.bottom,width:a.width,height:a.height};
        const note=document.querySelector('.flight-panorama-note'),n=note.getBoundingClientRect(),noteVisible=getComputedStyle(note).display!=='none';
        const noteRect={left:n.left,top:n.top,right:n.right,bottom:n.bottom};
        const noteOverlap=noteVisible?Math.max(0,Math.min(subject.right,n.right)-Math.max(subject.left,n.left))*Math.max(0,Math.min(subject.bottom,n.bottom)-Math.max(subject.top,n.top)):0;
        const art=document.querySelector('.flight-caption .flight-yuwei-art');
        return {subject,caption,overlap,panorama,photoRect,noteRect,noteVisible,noteOverlap,nativeDpr:devicePixelRatio,titleArt:Boolean(art?.complete&&art?.naturalWidth>0),layoutWidth:parseFloat(img.style.width),projectedWidth:a.width,iw:img.naturalWidth,ih:img.naturalHeight,protected:weather?.dataset.templeProtected,weather:weather?.dataset.weather,gradeHidden:getComputedStyle(weather.querySelector('.flight-weather-grade')).display==='none'};
      });
      assert(info.subject.left>=0&&info.subject.right<=viewport.width+.5&&info.subject.top>=0&&info.subject.bottom<=viewport.height+.5,'whole architectural subject is visible');
      assert.equal(info.overlap,0,'title must not overlap roof or facade');
      assert.equal(info.protected,'true');assert.equal(info.weather,'snow');assert(info.gradeHidden,'no opaque weather grade across the temple');
      assert.equal(info.iw,5887);assert.equal(info.ih,3790);
      assert.equal(info.layoutWidth,info.iw,'preserve the visually qualified original photo layout');
      assert.equal(info.panorama,!legacy,'test the requested Beijing composition');
      assert.equal(info.nativeDpr,dpr,'real browser native DPR');
      if(info.panorama){
        const p=info.photoRect,s=info.subject;
        assert(p.left>=-.5&&p.top>=-.5&&p.right<=viewport.width+.5&&p.bottom<=viewport.height+.5,'complete original photograph including all source edges must be visible');
        assert(Math.abs(p.width/p.height-info.iw/info.ih)<.003,'no geometric distortion');
        assert((s.right-s.left)*dpr>=180&&(s.bottom-s.top)*dpr>=180,'panorama must preserve a readable native architectural subject');
        assert(info.titleArt,'actual Yu Wei caption artwork must load');
        assert(info.noteVisible&&info.noteOverlap===0,'colophon must not overlap the temple');
        assert(info.noteRect.left>=-.5&&info.noteRect.right<=viewport.width+.5&&info.noteRect.top>=0&&info.noteRect.bottom<=viewport.height+.5,'colophon inside viewport');
        if(viewport.width/viewport.height<1.20){
          assert(info.noteRect.top>=p.bottom,'portrait colophon must be below complete image');
          assert(info.caption.bottom<=p.top+.5,'portrait title must be above complete photo');
          assert(p.width>=viewport.width*.97,'portrait uses the available scene width');
          assert(p.top-info.caption.bottom<=viewport.height*.09,'avoid the large dead space above the image');
          assert(info.noteRect.top-p.bottom<=viewport.height*.04,'colophon belongs to the same composition');
        }else{
          assert(p.height>=viewport.height*.97,'wide panorama nearly fills the cinematic height');
        }
      }
      const shot=await page.screenshot({path:resolve(out,'temple-hero-'+name+'-'+t+'.png')});
      const frameEvidence={device:name,t,selection,expected:{...viewport,dpr},info,scrollEvidence:null,metrics:null,artisticAcceptance:'requires human inspection of original native PNG'};
      const persistFrame=()=>writeFileSync(resolve(out,'temple-hero-'+name+'-'+t+'.json'),JSON.stringify(frameEvidence,null,2));
      persistFrame();
      // Keep the original first native PNG ahead of all new scroll-specific
      // computed-style/layout reads. Default and legacy add no such reads.
      let scrollEvidence=null;
      if(selection.scroll){
        try{scrollEvidence=await page.evaluate(readTempleScrollVisual);frameEvidence.scrollEvidence=scrollEvidence;persistFrame();}
        catch(error){frameEvidence.scrollEvidenceError=String(error);try{persistFrame();}catch(writeError){console.error('Scroll metadata persistence failed:',String(writeError));}throw error;}
      }
      const pixels=await page.evaluate(async({encoded,subject,panorama,photoRect})=>{
        const shot=new Image();shot.src='data:image/png;base64,'+encoded;await shot.decode();
        const source=document.querySelector('.flight-photo-group[data-active="true"] img[src*="beijing-hero-cinema.webp"]'),[l,t,r,b]=window.ZTAtmosphere.templeBounds;
        const c=document.createElement('canvas');c.width=180;c.height=140;const ctx=c.getContext('2d',{willReadFrequently:true});
        ctx.drawImage(source,l*source.naturalWidth,t*source.naturalHeight,(r-l)*source.naturalWidth,(b-t)*source.naturalHeight,0,0,c.width,c.height);
        const ref=ctx.getImageData(0,0,c.width,c.height).data;
        const sx=shot.naturalWidth/innerWidth,sy=shot.naturalHeight/innerHeight;
        ctx.clearRect(0,0,c.width,c.height);ctx.drawImage(shot,subject.left*sx,subject.top*sy,(subject.right-subject.left)*sx,(subject.bottom-subject.top)*sy,0,0,c.width,c.height);
        const got=ctx.getImageData(0,0,c.width,c.height).data;
        let delta=0,refEdge=0,gotEdge=0,lumRef=0,lumGot=0;
        const lum=(a,i)=>(a[i]+a[i+1]+a[i+2])/3;
        for(let i=0;i<ref.length;i+=4){delta+=Math.abs(ref[i]-got[i])+Math.abs(ref[i+1]-got[i+1])+Math.abs(ref[i+2]-got[i+2]);lumRef+=lum(ref,i);lumGot+=lum(got,i);if(i%720!==0){refEdge+=Math.abs(lum(ref,i)-lum(ref,i-4));gotEdge+=Math.abs(lum(got,i)-lum(got,i-4));}}
        // Keep the original building gate and verify actual surroundings,
        // not only the DOM image bounds or the fact that a source loaded.
        const environment=[];
        if(panorama){
          c.width=72;c.height=52;
          for(const [label,l,t,r,b] of [['left-terrace',.05,.72,.15,.84],['right-terrace',.79,.71,.91,.81],['foreground',.39,.85,.59,.94]]){
            ctx.clearRect(0,0,c.width,c.height);
            ctx.drawImage(source,l*source.naturalWidth,t*source.naturalHeight,(r-l)*source.naturalWidth,(b-t)*source.naturalHeight,0,0,c.width,c.height);
            const a=ctx.getImageData(0,0,c.width,c.height).data;
            ctx.clearRect(0,0,c.width,c.height);
            ctx.drawImage(shot,(photoRect.left+l*photoRect.width)*sx,(photoRect.top+t*photoRect.height)*sy,(r-l)*photoRect.width*sx,(b-t)*photoRect.height*sy,0,0,c.width,c.height);
            const d=ctx.getImageData(0,0,c.width,c.height).data;
            let error=0,brightnessA=0,brightnessB=0;
            for(let i=0;i<a.length;i+=4){for(let j=0;j<3;j++)error+=Math.abs(a[i+j]-d[i+j]);brightnessA+=lum(a,i);brightnessB+=lum(d,i);}
            environment.push({label,meanRgbDelta:error/(c.width*c.height*3),luminanceRatio:brightnessB/Math.max(1,brightnessA)});
          }
        }
        const preview=document.createElement('canvas');const scale=Math.min(1,900/shot.naturalWidth,700/shot.naturalHeight);preview.width=Math.round(shot.naturalWidth*scale);preview.height=Math.round(shot.naturalHeight*scale);preview.getContext('2d').drawImage(shot,0,0,preview.width,preview.height);
        return {meanRgbDelta:delta/(180*140*3),luminanceRatio:lumGot/lumRef,edgeRetention:gotEdge/Math.max(1,refEdge),nativeWidth:shot.naturalWidth,nativeHeight:shot.naturalHeight,environment,preview:preview.toDataURL('image/jpeg',.76).split(',')[1]};
      },{encoded:shot.toString('base64'),subject:info.subject,panorama:info.panorama,photoRect:info.photoRect});
      const {preview,...metrics}=pixels;console.log('TEMPLE VISUAL',name,t,JSON.stringify({info,...metrics}));console.log('TEMPLE_PREVIEW_'+name+'_'+t+'='+preview);
      frameEvidence.metrics=metrics;persistFrame();
      if(selection.scroll)console.log('TEMPLE SCROLL VISUAL',name,t,JSON.stringify(scrollEvidence));
      assert(metrics.meanRgbDelta<18,'temple source visibility / color difference');
      assert(metrics.luminanceRatio>.86&&metrics.luminanceRatio<1.15,'temple must not be darkened or washed out');
      assert(metrics.edgeRetention>.70,'architectural detail remains visible');
      assert.equal(metrics.nativeWidth,Math.round(viewport.width*dpr));assert.equal(metrics.nativeHeight,Math.round(viewport.height*dpr));
      if(info.panorama){assert.equal(metrics.environment.length,3);for(const patch of metrics.environment){assert(patch.meanRgbDelta<18,'actual surrounding source pixels: '+patch.label);assert(patch.luminanceRatio>.86&&patch.luminanceRatio<1.15,'surrounding environment luminance: '+patch.label);}}
      if(selection.scroll)assert.deepEqual(templeScrollVisualIssues(scrollEvidence,info,{...viewport,dpr}),[],'scroll layout must be exercised with the actual native caption/photo bounds');
    }
    assert.equal(errors.length,0,errors.join('\n'));
  }catch(error){primaryError=error;await captureFailure(page,'temple-hero-'+name,errors,error);throw error;}
  finally{await closeFlightTrial({browser:b,site,pageErrors:errors,primaryError,persist:final=>{
    writeFileSync(resolve(out,'temple-hero-'+name+'-final.json'),JSON.stringify({device:name,selection,expected:{...viewport,dpr},errors:final.pageErrors,passed:final.passed,trialClosure:final},null,2));
  }});}
}
const root=resolve('.');
if(process.env.FLIGHT_TEMPLE_VISUAL==='1'){
  await templeVisual(root,{width:1440,height:900},2,'desktop');
  await templeVisual(root,{width:390,height:844},3,'mobile');
  console.log('Temple native-DPR visual checks passed.');
  process.exit(0);
}
if(process.env.FLIGHT_STILLS_ONLY==='1'){
  await seekChecks(root,{width:1280,height:800},1,'desktop');
  await seekChecks(root,{width:390,height:844},2,'mobile');
  process.exit(0);
}
const repeats=Math.max(1,Math.min(5,Number(process.env.FLIGHT_REPEATS||1)));
const plannedTrials=[...(process.argv[2]?['baseline']:[]),...(process.argv[3]?['previous']:[]),'candidate'];
for(let i=1;i<repeats;i++)plannedTrials.push('candidate-'+(i+1));
if(process.env.FLIGHT_COMPARE_REGION==='1')plannedTrials.push('candidate-crop');
const attemptLedger=createFlightAttemptLedger(plannedTrials,{persist:record=>writeFileSync(resolve(out,'full-playback-attempts.json'),JSON.stringify(record,null,2)),evidenceFor:name=>fullTrialRecords.get(name)??null});
const recordedFullPlayback=(...args)=>attemptLedger.run(args[1],()=>fullPlayback(...args));
let workflowError=null;
try{
let baseline=null,previous=null;
const referenceFailures={};
if(process.argv[2]){
  try{baseline=await recordedFullPlayback(process.argv[2],'baseline');}
  catch(e){referenceFailures.baseline=String(e);console.error('Baseline run failed:',e.message);if(!hasClosedFlightResources(fullTrialRecords.get('baseline')?.trialClosure))throw e;}
}
if(process.argv[3]){
  try{previous=await recordedFullPlayback(process.argv[3],'previous');}
  catch(e){referenceFailures.previous=String(e);console.error('Previous candidate run failed:',e.message);if(!hasClosedFlightResources(fullTrialRecords.get('previous')?.trialClosure))throw e;}
}
// Collect candidate evidence even when a reference fails; missing valid
// comparisons remain a hard failure at the end, with no automatic retries.
const candidate=await recordedFullPlayback(root,'candidate');
function assertCandidateRendering(candidate){
  try{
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
  assert.equal(candidate.internal.rendering.beijingScene,'palace','the approved Forbidden City scene must be the default');
  assert(candidate.internal.rendering.palaceFrames>0,'protected original Forbidden City photography must render');
  assert.equal(candidate.internal.rendering.templeHeroFrames,0,'default Palace movie must not silently return to the former temple scene');
  assert.equal(candidate.internal.rendering.destination.lat,39.915888888889);
  assert.equal(candidate.internal.rendering.destination.lon,116.39066666667);
  assert.equal(candidate.internal.rendering.destination.zone,'Asia/Shanghai');
  assert.equal(candidate.internal.rendering.failedImages.length,0,'all original scene and geographic sources must load');
  assert.equal(candidate.internal.rendering.missingOrbitFallbackFrames,0,'every Palace geographic travel frame needs its actual GPU or complete route atlas');
  assert.equal(candidate.photoSources?.qualified,true,'the natural film must close every original source submission and preserve its exact files after real resource closure');
  assert(candidate.internal.rendering.weather.frames>0,'Beijing weather layer must render');
  assert(candidate.internal.rendering.pointCloud.warmups>0,'point pipeline must be prewarmed before playback');
  assert(candidate.internal.rendering.pointCloud.gpuFrames===candidate.internal.rendering.pointCloud.directPointFrames+candidate.internal.rendering.pointCloud.pointCopyFrames,'preflight draws must not inflate displayed point frames');
  }catch(error){attemptLedger.validation(candidate.name,false,error);throw error;}
  attemptLedger.validation(candidate.name,true);
}
assertCandidateRendering(candidate);
const trials=[candidate];
for(let i=1;i<repeats;i++){
  const trial=await recordedFullPlayback(root,'candidate-'+(i+1));
  assertCandidateRendering(trial);trials.push(trial);
}
const performance={target,nativeRequested:native,requiredTrials:strict?3:1,trials:trials.map(d=>({name:d.name,gate:d.internal?.performanceGate||null,lifecycle:d.lifecycle,rendererIdentity:d.rendererIdentity,trialClosure:d.trialClosure})),accepted:trials.length>=(strict?3:1)&&trials.every(d=>d.internal?.performanceGate?.passed)};
writeFileSync(resolve(out,'performance-gate.json'),JSON.stringify(performance,null,2));
console.log('FRAME BUDGET AUDIT',JSON.stringify(performance));
const requiredVersions=[...(process.argv[2]?[baseline]:[]),...(process.argv[3]?[previous]:[]),candidate];
const comparisonQualification={
  descriptiveVersionComparisonEligible:Object.keys(referenceFailures).length===0&&requiredVersions.every(d=>d?.photoSources?.qualified===true&&d?.lifecycle?.qualified===true&&hasClosedFlightResources(d?.trialClosure)),
  photoSubmissionScope:'every recorded submission accounted; required complete source combinations observed at least once; not per-frame visual equivalence',
  sameArtworkWorkload:false,earthSourceEquivalence:'not established across these versions',causalPerformanceComparisonEligible:false,
  physicalHardwareAcceptance:false,releaseAcceptance:false,
  limitations:['The approved Palace artwork and journey differ from both reference versions.','Main99 uses a different native Earth raster policy; its version metrics do not establish an equal-workload optimization.','Observer work remains included. Physical GPU continuity, complete visual review and the original three-trial performance gate are separate requirements.']};
const saveVersionComparison=()=>writeFileSync(resolve(out,'comparison.json'),JSON.stringify({baseline,previous,candidate,referenceFailures,comparisonQualification},null,2));
saveVersionComparison();
// These separate, predeclared native full-film trials retain every natural
// lifecycle/source/performance gate. The main run owns the seek/mesh suite.
if(process.env.FLIGHT_FULL_ONLY!=='1'){
const nativeRendering=[];
nativeRendering.push(await seekChecks(root,{width:1440,height:900},2,'desktop'));
nativeRendering.push(await seekChecks(root,{width:390,height:844},3,'mobile'));
writeFileSync(resolve(out,'native-rendering-contract.json'),JSON.stringify({devices:nativeRendering,passed:nativeRendering.every(d=>d.passed)},null,2));
assert(nativeRendering.every(d=>d.passed),'Actual Earth/point surfaces must keep native DPR and every device must retain all 24579 points: '+nativeRendering.flatMap(d=>d.issues.map(issue=>d.device+':'+issue)).join(', '));
await orbitLightingCheck(root);
// Independent full-film regional-map A/B. Same assets and native buffer, same
// weather fixture, no changes to timelines, sampling resolution or captions.
if(process.env.FLIGHT_COMPARE_REGION==='1'){
  const crop=await recordedFullPlayback(root,'candidate-crop',{regionBackend:'crop'});
  assert(crop.internal.rendering.regionBackend==='crop'&&crop.internal.rendering.croppedRegionFrames>0,'visible source crop must actually render');
  const shots=['arrival','travel','departure'];
  const comparison={dom:candidate.frameMs,crop:crop.frameMs,scenes:Object.fromEntries(shots.map(n=>[n,{dom:candidate.scenes[n],crop:crop.scenes[n]}])),domClockLoss:candidate.internal.clockLostMs,cropClockLoss:crop.internal.clockLostMs};
  writeFileSync(resolve(out,'regional-backend-comparison.json'),JSON.stringify(comparison,null,2));
  console.log('REGIONAL BACKEND A/B',JSON.stringify(comparison));
}
}
saveVersionComparison();
assert(!process.argv[2]||baseline,'Deployed baseline must complete for a valid performance comparison');
assert(!process.argv[3]||previous,'Direct previous candidate must complete for a valid performance comparison');
console.log(process.env.FLIGHT_FULL_ONLY==='1'?'Natural full-film rendering and lifecycle checks passed; separate seek/lighting suite not requested.':'Real browser playback, native DPR, scene seeks, captions and skip passed.');
if(strict)assert(performance.accepted,'Native 60/120 FPS acceptance failed; see performance-gate.json');

}catch(error){workflowError=error;throw error;}
finally{attemptLedger.finish(workflowError);}
