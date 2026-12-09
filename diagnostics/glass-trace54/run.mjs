// Only static `prepare` is allowed locally. The unique `run` executes in the
// explicitly selected GitHub CI environment, after writer54 resources close.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createServer} from 'node:http';
import {createReadStream,existsSync,mkdirSync,readFileSync,writeFileSync,openSync,writeSync,closeSync,statSync,realpathSync,readdirSync} from 'node:fs';
import {dirname,extname,resolve,sep,relative} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {execFileSync,spawnSync} from 'node:child_process';
import {planTemplate} from './plan.mjs';
import {installGlassTrace54} from './page.mjs';
import {lifecycleIssues,captionIssues} from './contracts.mjs';
import {describePhotoSourceEvidence,assertCandidatePhotoSources} from './inputs/photo-source-evidence48.mjs';
import {describeEarthWorkload} from './inputs/earth-workload48.mjs';

const here=dirname(fileURLToPath(import.meta.url));
const [mode,outArg,repoArg,writerArg,browserArg]=process.argv.slice(2),out=outArg?resolve(outArg):null;
assert(['prepare','run'].includes(mode)&&out,'Usage: run.mjs prepare OUTPUT REPOSITORY WRITER_ADAPTER_STATE CHROMIUM_HEADLESS_SHELL | run OUTPUT');
const sha=value=>createHash('sha256').update(value).digest('hex');
const json=file=>JSON.parse(readFileSync(file,'utf8'));
const save=(file,value,options={})=>writeFileSync(file,JSON.stringify(value,null,2)+'\n',options);
const identity=file=>{const value=readFileSync(file);return {bytes:value.length,sha256:sha(value)};};
const git=(repo,...args)=>execFileSync('git',args,{cwd:repo,encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim();
const errorText=error=>error?.stack||String(error);
const files=['run.mjs','page.mjs','plan.mjs','contracts.mjs','contracts.test.mjs','analyze.py','README.md','source-provenance.json',
  'inputs/photo-source-observer48.js','inputs/photo-source-evidence48.mjs','inputs/earth-workload48.mjs',
  'inputs/cleanup-prelude48.js','inputs/assert-candidate-rendering53.source.js'];
function frozenSources(){
  const sources=Object.fromEntries(files.map(file=>[file,identity(resolve(here,file))])),provenance=json(resolve(here,'source-provenance.json'));
  for(const [file,original] of Object.entries(provenance.files))assert.deepEqual(sources['inputs/'+file],{bytes:original.bytes,sha256:original.sha256},'Recovered original helper changed: '+file);
  assert.deepEqual(sources['inputs/'+provenance.candidateContract.file],{bytes:provenance.candidateContract.bytes,sha256:provenance.candidateContract.sha256},'Original53 rendering gate changed');
  return sources;
}
function productionIdentity(repo){
  const base=planTemplate.baseCommit;
  git(repo,'merge-base','--is-ancestor',base,'HEAD');
  const protectedFiles=git(repo,'ls-tree','-r','--name-only',base).split('\n').filter(file=>file&&!file.startsWith('.github/')&&!file.startsWith('diagnostics/'));
  git(repo,'diff','--exit-code',base,'--',...protectedFiles);
  assert.equal(git(repo,'status','--porcelain','--untracked-files=normal','--','assets','index.html','build'),'','production source/asset/helper tree must be clean');
  const fixture=readFileSync(resolve(repo,'build/flight-e2e.mjs'),'utf8');
  const start=fixture.indexOf('function assertCandidateRendering(candidate){'),end=fixture.indexOf('\nassertCandidateRendering(candidate);',start);
  assert(start>=0&&end>start);
  assert.equal(fixture.slice(start,end)+'\n',readFileSync(resolve(here,'inputs/assert-candidate-rendering53.source.js'),'utf8'),'exact53 full-rendering gate changed');
  return {repository:realpathSync(repo),head:git(repo,'rev-parse','HEAD'),base,baseTree:git(repo,'rev-parse',base+'^{tree}'),
    protectedFileCount:protectedFiles.length,productionDiffEmpty:true,protectedPathListSha256:sha(protectedFiles.join('\n'))};
}
function packages(repo){
  const names=['playwright/package.json','playwright-core/package.json','playwright-core/browsers.json','playwright-core/types/protocol.d.ts'];
  const result=Object.fromEntries(names.map(name=>[name,identity(resolve(repo,'node_modules',name))]));
  for(const name of names.slice(0,2))assert.equal(json(resolve(repo,'node_modules',name)).version,planTemplate.playwrightVersion);
  const browsers=json(resolve(repo,'node_modules/playwright-core/browsers.json')).browsers;
  for(const name of ['chromium','chromium-headless-shell']){
    const browser=browsers.find(row=>row.name===name);assert(browser,'missing browser registry entry '+name);
    assert.equal(browser.revision,planTemplate.browserRevision);assert.equal(browser.browserVersion,planTemplate.browserVersion);
  }
  return result;
}
function executable(path){const actual=realpathSync(path),s=statSync(actual);assert(s.isFile()&&(s.mode&0o111),'executable missing or not executable');return {path:actual,size:s.size,mode:s.mode,mtimeMs:s.mtimeMs};}
function environment(){
  const allowed=['LANG','LC_ALL','LC_CTYPE','FONTCONFIG_FILE','FONTCONFIG_PATH','FONTCONFIG_SYSROOT','FC_FONTATIONS','PLAYWRIGHT_BROWSERS_PATH'];
  const fontFiles=['/etc/fonts/fonts.conf'];
  if(existsSync('/etc/fonts/conf.d'))for(const name of readdirSync('/etc/fonts/conf.d').filter(name=>name.endsWith('.conf')).sort())fontFiles.push('/etc/fonts/conf.d/'+name);
  return {variables:Object.fromEntries(allowed.map(key=>[key,process.env[key]??null])),
    fontConfig:Object.fromEntries(fontFiles.map(file=>[file,identity(file)])),
    policy:'CI original system font configuration; no local font52 repair, new font installation or private FontConfig substitution by this harness'};
}
function initProgram(){
  const observer=readFileSync(resolve(here,'inputs/photo-source-observer48.js'),'utf8');
  assert.equal((observer.match(/^export function installPhotoSourceObserver\(/gm)||[]).length,1);
  return readFileSync(resolve(here,'inputs/cleanup-prelude48.js'),'utf8')+'\n;'+observer.replace(/^export function /m,'function ')+'\n;installPhotoSourceObserver();\n;('+installGlassTrace54.toString()+')('+JSON.stringify({duration:planTemplate.protocol.filmDuration})+');\n';
}
function verifyWriter(file){const record=json(file);assert.equal(record.traceCanStart,true,'writer54 has not proved resource closure');return {path:realpathSync(file),...identity(file),traceCanStart:record.traceCanStart,original:record};}
const withTimeout=(promise,ms,label)=>new Promise((done,reject)=>{const timer=setTimeout(()=>reject(Error(label)),ms);promise.then(value=>{clearTimeout(timer);done(value);},error=>{clearTimeout(timer);reject(error);});});

if(mode==='prepare'){
  assert(repoArg&&writerArg&&browserArg,'Preparation requires repository, writer adapter state and explicit headless shell executable');
  assert(!existsSync(out),'Use a new output directory; no plan overwrite');
  assert.equal(process.versions.node,planTemplate.nodeVersion,'Use the exact successful53 CI Node version');
  const repo=resolve(repoArg),production=productionIdentity(repo),sources=frozenSources();
  const plan={...planTemplate,production,sources,packages:packages(repo),node:executable(process.execPath),
    executable:executable(resolve(browserArg)),environment:environment(),writer:verifyWriter(resolve(writerArg)),
    initProgram:{bytes:Buffer.byteLength(initProgram()),sha256:sha(initProgram())},
    github:{runId:process.env.GITHUB_RUN_ID??null,runAttempt:process.env.GITHUB_RUN_ATTEMPT??null,sha:process.env.GITHUB_SHA??null}};
  const identitySha256=sha(JSON.stringify(plan));mkdirSync(out,{recursive:true});
  save(resolve(out,'plan.json'),{...plan,identitySha256},{flag:'wx'});
  writeFileSync(resolve(out,'init-program.js'),initProgram(),{flag:'wx'});
  console.log(JSON.stringify({prepared:true,identitySha256,output:out,production,scope:plan.scope},null,2));
}else{
  const {identitySha256,...plan}=json(resolve(out,'plan.json')),repo=plan.production.repository;
  assert.equal(sha(JSON.stringify(plan)),identitySha256,'Frozen plan identity mismatch');
  assert.equal(process.env.GITHUB_ACTIONS,'true','This plan only runs in the selected CI; no local browser retry');
  assert.equal(process.env.GITHUB_RUN_ATTEMPT,'1','This diagnostic refuses workflow reruns');
  assert.equal(process.env.GITHUB_RUN_ID,plan.github.runId,'The prepared plan belongs to another CI run');
  assert.equal(process.versions.node,plan.nodeVersion);assert.deepEqual(executable(process.execPath),plan.node);
  assert.deepEqual(executable(plan.executable.path),plan.executable);assert.deepEqual(productionIdentity(repo),plan.production);
  assert.deepEqual(frozenSources(),plan.sources);assert.deepEqual(packages(repo),plan.packages);assert.deepEqual(environment(),plan.environment);
  assert.deepEqual(verifyWriter(plan.writer.path),plan.writer);assert.equal(sha(initProgram()),plan.initProgram.sha256);
  save(resolve(out,'started.json'),{identitySha256,at:new Date().toISOString(),pid:process.pid,github:plan.github},{flag:'wx'});
  const result={identitySha256,baseCommit:plan.baseCommit,startedAt:new Date().toISOString(),scope:plan.scope,
    browserLaunches:0,pageErrors:[],console:[],requestFailures:[],httpErrors:[],unexpectedRequests:[],serverErrors:[],fatalErrors:[],closureErrors:[],
    clockSyncCommands:[],bufferUsage:[],traceStarted:false,traceEndSent:false,traceIntegrityQualified:false,
    browserClosed:false,serverClosed:false,sourceUnchanged:false,filmQualified:false,diagnosticQualified:false,
    performanceQualified:false,physicalGpuQualified:false,releaseQualified:false};
  let server,browser,page,cdp,traceCompleteResolve,traceCompletion,stoppingTimer,safetyTimer,lifecycleResolve,lifecycleReject;
  let streamHandle=null,streamDescriptor=null;
  const write=()=>save(resolve(out,'result.json'),result);
  const hostNow=()=>performance.now();
  const send=(method,params={},timeoutMs=plan.protocol.cdpCommandTimeoutMs)=>withTimeout(cdp.send(method,params),timeoutMs,'CDP command timeout: '+method);
  const lifecycle=new Promise((done,reject)=>{lifecycleResolve=done;lifecycleReject=reject;});
  // Attach immediately: a crash can reject this before the main await begins.
  lifecycle.catch(()=>{});write();
  async function clockSync(label){
    const command={syncId:'flight54-'+label,hostSentMs:hostNow()};result.clockSyncCommands.push(command);
    try{await send('Tracing.recordClockSyncMarker',{syncId:command.syncId});command.hostAcknowledgedMs=hostNow();}
    catch(error){command.error=errorText(error);throw error;}
  }
  async function endTrace(){
    if(!result.traceStarted||result.traceEndSent)return;
    result.traceEndSent=true;result.traceEndHostMs=hostNow();write();
    await send('Tracing.end');
    const complete=await withTimeout(traceCompletion,plan.protocol.traceCompleteTimeoutMs,'Tracing.tracingComplete was not received');
    result.tracingComplete=complete;write();
    // Preserve an available raw stream even when Chrome already reports loss.
    // Negative traces are evidence and may not disappear behind an assertion.
    assert.equal(typeof complete.stream,'string','Trace completion supplied no stream');streamHandle=complete.stream;
    const file=resolve(out,'trace.json'),digest=createHash('sha256');let bytes=0,eof=false,chunks=0,streamError=null;
    const streamDeadline=hostNow()+plan.protocol.streamTotalTimeoutMs;
    streamDescriptor=openSync(file,'wx');
    try{
      while(!eof){
        const remaining=streamDeadline-hostNow();assert(remaining>0,'Fixed post-trace stream budget expired; saved prefix retained');
        const response=await send('IO.read',{handle:streamHandle,size:1048576},Math.min(plan.protocol.streamReadTimeoutMs,remaining));
        assert.equal(typeof response.data,'string');assert.equal(typeof response.eof,'boolean');
        const chunk=Buffer.from(response.data,response.base64Encoded?'base64':'utf8');
        assert(bytes+chunk.length<=plan.protocol.streamMaximumBytes,'Raw trace exceeded fixed maximum bytes; saved prefix retained');
        let offset=0;
        while(offset<chunk.length){
          const written=writeSync(streamDescriptor,chunk,offset,chunk.length-offset);
          assert(written>0,'Raw trace file write made no progress');
          digest.update(chunk.subarray(offset,offset+written));bytes+=written;offset+=written;
        }
        chunks++;eof=response.eof;
      }
    }catch(error){streamError=errorText(error);}
    finally{
      closeSync(streamDescriptor);streamDescriptor=null;
      const closingHandle=streamHandle;streamHandle=null;
      try{await send('IO.close',{handle:closingHandle},plan.protocol.streamCloseTimeoutMs);result.streamClosed=true;}
      catch(error){result.streamClosed=false;streamError=(streamError?streamError+'\n':'')+errorText(error);}
    }
    const receipt={file:'trace.json',bytes,chunks,eof,sha256:digest.digest('hex'),format:complete.traceFormat??null,
      compression:complete.streamCompression??null,dataLossOccurred:complete.dataLossOccurred,streamError,
      actualDiskBytesAfterClose:statSync(file).size,diskHashVerifiedAfterBrowserClose:false};
    save(resolve(out,'trace-receipt.json'),receipt);result.traceReceipt=receipt;
    const full=result.bufferUsage.some(row=>[row.percentFull,row.value].some(value=>Number.isFinite(value)&&value>=.999));
    result.traceIntegrityQualified=bytes>0&&receipt.actualDiskBytesAfterClose===bytes&&eof&&!full&&!streamError&&complete.dataLossOccurred===false&&complete.traceFormat==='json'&&complete.streamCompression==='none';
    assert(result.traceIntegrityQualified,'Trace incomplete/lost/full, unqualified format or stream error; available raw bytes retained');
  }
  try{
    const types={'.html':'text/html','.js':'application/javascript','.css':'text/css','.json':'application/json','.webp':'image/webp','.jpg':'image/jpeg','.woff':'font/woff','.woff2':'font/woff2','.svg':'image/svg+xml','.mp4':'video/mp4'};
    server=createServer((request,response)=>{
      try{
        const pathname=decodeURIComponent(new URL(request.url,'http://localhost').pathname),file=resolve(repo,'.'+(pathname==='/'?'/index.html':pathname));
        if(!file.startsWith(repo+sep)||!statSync(file).isFile()){response.writeHead(404).end();return;}
        response.writeHead(200,{'Content-Type':types[extname(file)]||'application/octet-stream','Cache-Control':'no-store'});
        const input=createReadStream(file);input.on('error',error=>{result.serverErrors.push(errorText(error));response.destroy(error);});input.pipe(response);
      }catch(error){result.serverErrors.push(errorText(error));response.writeHead(404).end();}
    });
    server.on('error',error=>result.serverErrors.push(errorText(error)));
    await withTimeout(new Promise((done,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',done);}),10000,'HTTP server did not listen');
    const origin='http://127.0.0.1:'+server.address().port;
    const {chromium}=await import(pathToFileURL(resolve(repo,'node_modules/playwright/index.mjs')).href);
    result.browserLaunches++;write();
    browser=await chromium.launch({headless:true,executablePath:plan.executable.path,args:plan.browserArgs,timeout:30000});
    result.browserVersion=browser.version();assert.equal(result.browserVersion,plan.browserVersion);
    browser.on('disconnected',()=>{result.browserDisconnectedHostMs=hostNow();});
    cdp=await withTimeout(browser.newBrowserCDPSession(),plan.protocol.cdpCommandTimeoutMs,'Browser CDP session unavailable');
    result.browserMetadata=await send('Browser.getVersion');
    result.browserCommandLine=await send('Browser.getBrowserCommandLine');
    assert.equal(realpathSync(result.browserCommandLine.arguments[0]),plan.executable.path);
    for(const argument of plan.browserArgs)assert(result.browserCommandLine.arguments.includes(argument),'Missing original launch flag '+argument);
    const context=await withTimeout(browser.newContext({viewport:{width:plan.viewport.width,height:plan.viewport.height},deviceScaleFactor:plan.viewport.dpr}),30000,'Browser context unavailable');
    await context.route('**/*',route=>{
      const url=new URL(route.request().url());
      if(url.origin===origin)return route.continue();
      if(url.origin==='https://api.open-meteo.com'){
        const latitude=url.searchParams.get('latitude'),city=latitude==='-33.417'?'santiago':latitude==='39.8837'?'beijing':null;
        if(!city){result.unexpectedRequests.push({url:url.href,reason:'unexpected weather coordinate'});return route.abort();}
        const expected=city==='santiago'?{longitude:'-70.607',timezone:'America/Santiago'}:{longitude:'116.4066',timezone:'Asia/Shanghai'};
        if(Object.entries(expected).some(([key,value])=>url.searchParams.get(key)!==value)){result.unexpectedRequests.push({url:url.href,reason:'unexpected city longitude/timezone'});return route.abort();}
        (result.weatherRequests||=[]).push({city,url:url.href,source:'fixed53-ci-fixture'});
        return route.fulfill({contentType:'application/json',body:JSON.stringify({current:plan.weather[city]})});
      }
      result.unexpectedRequests.push({url:url.href,reason:'unexpected external request'});return route.abort();
    });
    page=await withTimeout(context.newPage(),30000,'Browser page unavailable');
    page.on('pageerror',error=>result.pageErrors.push({hostAtMs:hostNow(),error:errorText(error)}));
    page.on('crash',()=>{const error=Error('Page crashed');result.fatalErrors.push(errorText(error));lifecycleReject(error);});
    page.on('requestfailed',request=>result.requestFailures.push({url:request.url(),resourceType:request.resourceType(),failure:request.failure()}));
    page.on('response',response=>{if(response.status()>=400)result.httpErrors.push({url:response.url(),status:response.status()});});
    page.on('console',message=>{
      const text=message.text(),at=hostNow();result.console.push({type:message.type(),text,hostAtMs:at});
      if(text.startsWith('Flight profile')&&result.originalProfileConsoleHostMs===undefined){
        result.originalProfileConsoleHostMs=at;
        stoppingTimer=setTimeout(()=>lifecycleReject(Error('Secondary host watchdog: original opening not observed removed within 5s after original profile message')),plan.protocol.postProfileHostWatchdogMs);
      }
      if(text==='TRACE54_OPENING_REMOVED'){result.originalRemovalNoticeHostMs=at;clearTimeout(stoppingTimer);clearTimeout(safetyTimer);lifecycleResolve();}
    });
    await withTimeout(page.addInitScript({content:initProgram()}),plan.protocol.cdpCommandTimeoutMs,'Trace init script unavailable');
    const available=(await send('Tracing.getCategories')).categories;
    result.traceCategories={requested:plan.tracing.traceConfig.includedCategories,available,
      missingRequested:plan.tracing.traceConfig.includedCategories.filter(category=>!available.includes(category)),
      missingRequired:plan.tracing.requiredCategories.filter(category=>!available.includes(category))};
    assert.equal(result.traceCategories.missingRequired.length,0,'Required trace categories unavailable; no adaptive retry');
    traceCompletion=new Promise(done=>{traceCompleteResolve=done;});
    cdp.on('Tracing.tracingComplete',event=>traceCompleteResolve(event));
    cdp.on('Tracing.bufferUsage',event=>result.bufferUsage.push({hostObservedMs:hostNow(),...event}));
    const {requiredCategories,...traceConfig}=plan.tracing;
    await send('Tracing.start',traceConfig);result.traceStarted=true;result.traceStartHostMs=hostNow();write();
    await clockSync('before-navigation');
    safetyTimer=setTimeout(()=>lifecycleReject(Error('Outer host safety deadline; no completed natural trial')),plan.protocol.hostSafetyMs);
    await page.goto(origin+'/'+plan.urlQuery,{waitUntil:'domcontentloaded',timeout:30000});
    await lifecycle;
    await clockSync('after-original-removal');
  }catch(error){result.fatalErrors.push(errorText(error));}
  finally{
    clearTimeout(stoppingTimer);clearTimeout(safetyTimer);
    try{await endTrace();}catch(error){result.fatalErrors.push(errorText(error));}
    // Metadata and coordinate hashing happen only after trace collection ends.
    // They cannot be silently counted as part of the glass interval.
    if(page&&!page.isClosed()){
      try{
        const evidence=await withTimeout(page.evaluate(()=>window.__glassTrace54?.snapshot?.()??null),10000,'Post-trace metadata unavailable');
        save(resolve(out,'page-evidence.json'),evidence);result.pageEvidenceAvailable=Boolean(evidence);
        if(evidence){
          result.lifecycle=lifecycleIssues(evidence,plan.protocol);result.captionIssues=captionIssues(evidence.captions,plan.viewport);
          const native=await import(pathToFileURL(resolve(repo,'build/native-rendering-contract.mjs')).href);
          const terminal=await import(pathToFileURL(resolve(repo,'build/terminal-native-contract.mjs')).href);
          const pointSource=await withTimeout(page.evaluate(native.readCanonicalPointIdentity),10000,'Post-trace canonical source identity unavailable');
          save(resolve(out,'canonical-point-source.json'),pointSource);
          const sourceEvidence=describePhotoSourceEvidence(evidence.photoSources,evidence.profile?.rendering?.preparedScenes||[]);
          save(resolve(out,'photo-source-evidence.json'),sourceEvidence);result.photoSourcesQualified=sourceEvidence.sourceEvidenceComplete===true;
          const earth=describeEarthWorkload(evidence.profile,plan.viewport,result.browserVersion);
          save(resolve(out,'earth-workload.json'),earth);result.earthSourcesQualified=earth.qualified;
          const contract=Function('assert','terminalNativeIssues','canonicalSourceIssues','canonicalPointIssues','testWidth','testHeight','testDpr',
            'return ('+readFileSync(resolve(here,'inputs/assert-candidate-rendering53.source.js'),'utf8')+');')(
              assert,terminal.terminalNativeIssues,native.canonicalSourceIssues,native.canonicalPointIssues,plan.viewport.width,plan.viewport.height,plan.viewport.dpr);
          const gateFailures=[];
          for(const [name,check] of [
            ['exact53-full-rendering',()=>contract({internal:evidence.profile,pointSource})],
            ['original-source-submissions',()=>assertCandidatePhotoSources(sourceEvidence)],
            ['earth-original-workload',()=>assert(earth.qualified,earth.failures.join('; '))],
            ['original-lifecycle',()=>assert(result.lifecycle.qualified,result.lifecycle.issues.join('; '))],
            ['actual-title-dom',()=>assert.deepEqual(result.captionIssues,[])],
            ['native-host-wrapper',()=>assert.deepEqual(evidence.nativeCleanup?.instrumentationErrors,[])]]
          ){try{check();}catch(error){gateFailures.push({name,error:errorText(error)});}}
          result.gateFailures=gateFailures;result.filmQualified=gateFailures.length===0;
          result.originalStrict60Gate=evidence.profile?.performanceGate??null;
          result.originalAllSceneStats=evidence.profile?.scenes??null;
        }
      }catch(error){result.fatalErrors.push(errorText(error));}
    }
    if(streamDescriptor!==null){try{closeSync(streamDescriptor);}catch(error){result.closureErrors.push({resource:'trace-file',error:errorText(error)});}}
    if(streamHandle&&cdp){try{await send('IO.close',{handle:streamHandle},plan.protocol.streamCloseTimeoutMs);streamHandle=null;}catch(error){result.closureErrors.push({resource:'trace-stream',error:errorText(error)});}}
    result.pageErrorCountBeforeClose=result.pageErrors.length;
    try{if(browser){result.browserCloseStartedHostMs=hostNow();await withTimeout(browser.close(),plan.protocol.browserCloseTimeoutMs,'Owned browser close did not complete');result.browserClosed=true;result.browserCloseFinishedHostMs=hostNow();}}
    catch(error){result.closureErrors.push({resource:'browser',error:errorText(error)});}
    finally{
      try{if(server){await withTimeout(new Promise((done,reject)=>server.close(error=>error?reject(error):done())),plan.protocol.serverCloseTimeoutMs,'Owned server close did not complete');result.serverClosed=true;}}
      catch(error){result.closureErrors.push({resource:'server',error:errorText(error)});}
    }
    result.latePageErrors=result.pageErrors.slice(result.pageErrorCountBeforeClose);
    try{assert.deepEqual(productionIdentity(repo),plan.production);assert.deepEqual(frozenSources(),plan.sources);result.sourceUnchanged=true;}
    catch(error){result.fatalErrors.push(errorText(error));}
    if(result.browserClosed&&result.serverClosed&&result.traceReceipt){
      try{
        const digest=createHash('sha256');let actualBytes=0;
        for await(const chunk of createReadStream(resolve(out,'trace.json'))){digest.update(chunk);actualBytes+=chunk.length;}
        const actualSha256=digest.digest('hex');
        result.traceReceipt.actualDiskSha256=actualSha256;result.traceReceipt.actualDiskBytes=actualBytes;
        result.traceReceipt.diskHashVerifiedAfterBrowserClose=actualSha256===result.traceReceipt.sha256&&actualBytes===result.traceReceipt.bytes;
        save(resolve(out,'trace-receipt.json'),result.traceReceipt);
        assert(result.traceReceipt.diskHashVerifiedAfterBrowserClose,'Raw trace disk SHA/bytes do not match streamed bytes');
      }catch(error){result.traceIntegrityQualified=false;result.fatalErrors.push(errorText(error));}
    }
    if(result.browserClosed&&result.serverClosed&&existsSync(resolve(out,'trace.json'))&&existsSync(resolve(out,'page-evidence.json'))){
      const analysis=spawnSync('python3',[resolve(here,'analyze.py'),out],{encoding:'utf8',timeout:60000,maxBuffer:8*1024*1024});
      writeFileSync(resolve(out,'analysis.stdout.txt'),analysis.stdout||'');writeFileSync(resolve(out,'analysis.stderr.txt'),analysis.stderr||'');
      result.analysisProcess={status:analysis.status,signal:analysis.signal,error:analysis.error?errorText(analysis.error):null};
      if(existsSync(resolve(out,'analysis.json')))result.analysis=json(resolve(out,'analysis.json'));
    }
    result.diagnosticQualified=result.browserLaunches===1&&result.browserClosed&&result.serverClosed&&result.sourceUnchanged&&
      result.filmQualified&&result.traceIntegrityQualified&&result.traceReceipt?.diskHashVerifiedAfterBrowserClose===true&&result.analysisProcess?.status===0&&result.analysis?.observationQualified===true&&
      ['pageErrors','requestFailures','httpErrors','unexpectedRequests','serverErrors','fatalErrors','closureErrors'].every(key=>result[key].length===0);
    result.finishedAt=new Date().toISOString();write();
    console.log(JSON.stringify({identitySha256,filmQualified:result.filmQualified,traceIntegrityQualified:result.traceIntegrityQualified,
      diagnosticQualified:result.diagnosticQualified,browserClosed:result.browserClosed,serverClosed:result.serverClosed,
      sourceUnchanged:result.sourceUnchanged,originalStrict60Gate:result.originalStrict60Gate??null,
      causalAttribution:result.analysis?.causalAttribution??'unresolved',performanceQualified:false,physicalGpuQualified:false,releaseQualified:false},null,2));
    if(!result.diagnosticQualified)process.exitCode=1;
  }
}
