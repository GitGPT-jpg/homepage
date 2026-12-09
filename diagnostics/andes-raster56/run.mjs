// Static prepare, then one root-owned serial A/B. Importing this module does
// not prepare, launch or render. No retry mode and no browser --version probe.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync,spawn} from 'node:child_process';
import {createServer} from 'node:http';
import {accessSync,constants,existsSync,mkdirSync,readFileSync,statSync,writeFileSync} from 'node:fs';
import path from 'node:path';
import {createRequire} from 'node:module';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {metadataIssues,metadataPair,disposeIssues} from './contracts.mjs';

const here=path.dirname(fileURLToPath(import.meta.url));
export const PARENT_SHA='f6036800d7db87f649fc7bcedfebfe82d4d1dbac';
export const INPUT_SHA='70df80083cd8a6db8610c0a62c08571056dc24c172b55d6534fd4967a6d56fce';
export const ORIGINAL_PHOTOS_SHA='44689441a1ebffaa001a847eaa4b104592cacb6b3db6e7aed56c28922954b7dd';
export const CANDIDATE_PHOTOS_SHA='dc91b9095aab5f86bbcebe78a19ccf662fb654771339472d8f9a0730cd409ad8';
export const DEADLINES=Object.freeze({launch:30000,context:30000,navigation:30000,isolatedSourcePreparation:30000,operation:30000,screenshot:30000,browserClose:15000,serverClose:10000,compare:60000});
const BROWSER_ARGS=['--no-sandbox','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader'];
const sourceFiles=['run.mjs','page.mjs','fixture.html','contracts.mjs','contracts.test.mjs','compare.py','generate-inputs.mjs','README.md'];
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const json=value=>JSON.stringify(value,null,2)+'\n';
const readJson=file=>JSON.parse(readFileSync(file,'utf8'));
const save=(file,value,flag)=>writeFileSync(file,json(value),flag?{flag}:{});
const fileIdentity=file=>{const bytes=readFileSync(file);return {bytes:bytes.length,sha256:sha(bytes)};};
const executableIdentity=file=>{accessSync(file,constants.R_OK|constants.X_OK);const s=statSync(file);assert(s.isFile(),'Explicit executable must be a file');return {path:path.resolve(file),bytes:s.size,mtimeMs:s.mtimeMs};};
export function withTimeout(promise,ms,label){let timer;return Promise.race([promise,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error(label+' exceeded '+ms+'ms')),ms);})]).finally(()=>clearTimeout(timer));}
function sources(){return Object.fromEntries(sourceFiles.map(f=>[f,fileIdentity(path.join(here,f))]));}
function packages(repoRoot){
  const require=createRequire(path.join(repoRoot,'package.json')),pw=require.resolve('playwright/package.json'),core=require.resolve('playwright-core/package.json');
  const browserFile=path.join(path.dirname(core),'browsers.json'),browserData=readJson(browserFile);
  assert.equal(readJson(pw).version,'1.55.0','Pinned original CI Playwright');
  const shell=browserData.browsers.find(b=>b.name==='chromium-headless-shell');
  assert.equal(shell?.browserVersion,'140.0.7339.16','Pinned original CI headless-shell version');
  return {playwright:{path:pw,...fileIdentity(pw),version:readJson(pw).version},core:{path:core,...fileIdentity(core)},
    browsers:{path:browserFile,...fileIdentity(browserFile)},entry:path.join(path.dirname(pw),'index.mjs'),expectedBrowserVersion:shell.browserVersion,revision:shell.revision};
}
function pythonIdentity(executable){
  // Version imports only; no image open/decode, browser, or drawing activity.
  return JSON.parse(execFileSync(executable,['-c','import json,sys,numpy,PIL; print(json.dumps({"python":sys.version,"executable":sys.executable,"numpy":numpy.__version__,"pillow":PIL.__version__}))'],{encoding:'utf8',timeout:10000}));
}
function snapshotIdentity(out,manifest){
  return Object.fromEntries(Object.keys(manifest).map(file=>[file,fileIdentity(path.join(out,file))]));
}
export function prepare({outputDir,repoRoot,inputFile,candidateFile,chromiumPath,pythonPath}){
  outputDir=path.resolve(outputDir);repoRoot=path.resolve(repoRoot);inputFile=path.resolve(inputFile);candidateFile=path.resolve(candidateFile);
  assert.equal(process.versions.node,'22.23.5','Use the exact successful CI Node version');
  assert(!existsSync(outputDir),'Plan output must be new; existing attempts are immutable');
  const inputBytes=readFileSync(inputFile),inputs=JSON.parse(inputBytes);assert.equal(sha(inputBytes),INPUT_SHA,'Original qualified12 inputs');
  assert.equal(inputs.parent,PARENT_SHA);assert.deepEqual(inputs.viewport,{width:1280,height:720,dpr:1});assert.equal(inputs.frames.length,12);
  const candidateBytes=readFileSync(candidateFile);assert.equal(sha(candidateBytes),CANDIDATE_PHOTOS_SHA,'Reviewed hints-only candidate bytes');
  const git=(...args)=>execFileSync('git',['-C',repoRoot,...args],{maxBuffer:64*1024*1024});
  assert.equal(git('rev-parse',PARENT_SHA+'^{commit}').toString().trim(),PARENT_SHA);
  const originalPhotos=git('show',PARENT_SHA+':assets/atmosphere/photos.js');assert.equal(sha(originalPhotos),ORIGINAL_PHOTOS_SHA);
  for(const source of inputs.sourceManifest)assert.equal(sha(git('show',PARENT_SHA+':'+source.file)),source.sha256,'Original derivation source '+source.file);
  const dependencies={...packages(repoRoot),python:pythonIdentity(pythonPath)},executables={chromium:executableIdentity(chromiumPath),python:executableIdentity(pythonPath)};
  const files=new Map([['inputs/draw-inputs.json',inputBytes],['inputs/photos-A.js',originalPhotos],['inputs/photos-B.js',candidateBytes],['inputs/site.css',git('show',PARENT_SHA+':assets/site.css')]]);
  for(const asset of inputs.browserAssets){
    const bytes=git('show',PARENT_SHA+':'+asset.src);assert.equal(bytes.length,asset.bytes);assert.equal(sha(bytes),asset.sha256,'Original complete asset bytes '+asset.src);
    assert.equal(git('rev-parse',PARENT_SHA+':'+asset.src).toString().trim(),asset.gitBlob,'Original asset Git identity '+asset.src);
    files.set('inputs/'+asset.src,bytes);
  }
  const manifest=Object.fromEntries([...files].map(([file,bytes])=>[file,{bytes:bytes.length,sha256:sha(bytes)}]));
  const plan={version:1,kind:'andes-raster56-single-isolated-photos-dpr1-pixel-pair',parent:PARENT_SHA,
    originalPhotosSha256:ORIGINAL_PHOTOS_SHA,candidatePhotosSha256:CANDIDATE_PHOTOS_SHA,inputSha256:INPUT_SHA,
    node:{version:process.versions.node,path:process.execPath},repoRoot,inputFile,candidateFile,dependencies,executables,sources:sources(),manifest,
    browser:{expectedVersion:dependencies.expectedBrowserVersion,headless:true,args:BROWSER_ARGS,viewport:inputs.viewport,launches:2,armOrder:['A','B'],queries:{A:'',B:'?andesRasterHints=auto'}},
    cases:inputs.frames.map(({draws,...frame})=>frame),deadlines:DEADLINES,
    execution:{attempts:1,retries:0,firstOrdinaryPngBeforeMetadata:true,screenshotsPerState:1,caseCountPerArm:12,decodeEveryPngOnceAfterBothBrowsersAndServerClosed:true,
      stopAfterFirstExecutionOrMetadataFailure:true,pixelThreshold:{changedPixels:0,maxChannelDelta:0,alphaChangedPixels:0,maxAlphaDelta:0,sourceAffineError:0},
      pointerPositive:{reference:'05',positive:'11-pointer-positive',restore:'12-neutral-restore',x:.35,y:-.22,minChangedPixels:1},rootExclusiveBrowserWindow:true},
    scope:{isolatedOriginalPhotosOnly:true,originalFullImageBytes:true,originalCss:true,originalOrderedWarmAndDrawInputs:true,
      nativeDpr2Or3:false,fullFilm:false,weatherOrTitles:false,earthDraw:false,temporalRasterReadiness:false,hardware60Fps:false,performance:false,release:false},
    limitations:[
      'This is a fixed-state isolated Photos fixture with an original transparent stage canvas. Earth, two-dimensional effects, weather and captions are not drawn.',
      'Original three hidden warm groups precede12 selections; this is not a natural-film startup or complete frame history.',
      '30s isolated image preparation belongs only to this fixture. Original film startup12s, textures6500ms, photos2000ms,32.6s narrative,850ms cleanup and5s stop gates are not modified or claimed.',
      'Actual full RGBA and source-affine pair results use original-A serialized CSS transforms, retaining original toFixed rounding.',
      'SwiftShader is diagnostic only. No timing collected here is a performance or physical GPU acceptance result.'
    ]};
  const identitySha256=sha(JSON.stringify(plan));mkdirSync(outputDir,{recursive:false});
  for(const [file,bytes] of files){const destination=path.join(outputDir,file);mkdirSync(path.dirname(destination),{recursive:true});writeFileSync(destination,bytes,{flag:'wx'});}
  save(path.join(outputDir,'plan.json'),{...plan,identitySha256},'wx');
  return {outputDir,identitySha256,prepared:true,browserStarted:false,caseCount:12};
}
function assertFrozen(out,plan){
  assert.equal(process.versions.node,plan.node.version);assert.equal(process.execPath,plan.node.path);
  assert.deepEqual(sources(),plan.sources,'Harness source changed');assert.deepEqual({...packages(plan.repoRoot),python:pythonIdentity(plan.executables.python.path)},plan.dependencies,'Package metadata changed');
  assert.deepEqual(executableIdentity(plan.executables.chromium.path),plan.executables.chromium,'Explicit Chromium file changed');
  assert.deepEqual(executableIdentity(plan.executables.python.path),plan.executables.python,'Explicit Python file changed');
  assert.deepEqual(snapshotIdentity(out,plan.manifest),plan.manifest,'Frozen fixture/source/assets changed');
  assert.equal(sha(readFileSync(plan.candidateFile)),plan.candidatePhotosSha256,'Original candidate source changed after freeze');
}
async function comparePngs(out,plan){
  return await new Promise(resolve=>{
    const child=spawn(plan.executables.python.path,[path.join(here,'compare.py'),out],{stdio:['ignore','pipe','pipe']});
    const stdout=[],stderr=[];let spawnError=null,timedOut=false;
    const timer=setTimeout(()=>{timedOut=true;child.kill('SIGTERM');},plan.deadlines.compare);
    const killTimer=setTimeout(()=>{if(timedOut)child.kill('SIGKILL');},plan.deadlines.compare+10000);
    child.stdout.on('data',data=>stdout.push(data));child.stderr.on('data',data=>stderr.push(data));child.on('error',error=>{spawnError=String(error);});
    child.on('close',(exitCode,signal)=>{clearTimeout(timer);clearTimeout(killTimer);writeFileSync(path.join(out,'compare.stdout.txt'),Buffer.concat(stdout));writeFileSync(path.join(out,'compare.stderr.txt'),Buffer.concat(stderr));resolve({exitCode,signal,timedOut,spawnError});});
  });
}
export async function run(outputDir){
  const out=path.resolve(outputDir),stored=readJson(path.join(out,'plan.json')),{identitySha256,...plan}=stored;
  assert.equal(sha(JSON.stringify(plan)),identitySha256,'Frozen plan identity');assertFrozen(out,plan);
  save(path.join(out,'started.json'),{at:new Date().toISOString(),identitySha256,pid:process.pid,attempt:1},'wx');
  const result={version:1,identitySha256,parent:plan.parent,inputSha256:plan.inputSha256,scope:plan.scope,arms:[],serverErrors:[],requests:[],fatalErrors:[],closureErrors:[],
    serverClosed:false,allBrowsersClosed:false,sourceUnchanged:false,executionComplete:false,metadataQualified:false,pixelQualified:false,isolatedPixelQualified:false,
    performanceQualified:false,releaseQualified:false};
  const write=()=>save(path.join(out,'result.json'),result);write();
  const inputs=readJson(path.join(out,'inputs/draw-inputs.json')),routes=new Map([
    ['/fixture.html',{bytes:readFileSync(path.join(here,'fixture.html')),type:'text/html; charset=utf-8'}],
    ['/page.mjs',{bytes:readFileSync(path.join(here,'page.mjs')),type:'text/javascript; charset=utf-8'}],
    ['/draw-inputs.json',{bytes:readFileSync(path.join(out,'inputs/draw-inputs.json')),type:'application/json'}],
    ['/assets/site.css',{bytes:readFileSync(path.join(out,'inputs/site.css')),type:'text/css; charset=utf-8'}]
  ]);
  for(const asset of inputs.browserAssets)routes.set('/'+asset.src,{bytes:readFileSync(path.join(out,'inputs',asset.src)),type:'image/webp'});
  const photoBytes={A:readFileSync(path.join(out,'inputs/photos-A.js')),B:readFileSync(path.join(out,'inputs/photos-B.js'))};
  let server,currentArm=null,origin=null;
  try{
    server=createServer((request,response)=>{
      try{
        const url=new URL(request.url,'http://localhost'),entry=url.pathname==='/assets/atmosphere/photos.js'?{bytes:photoBytes[currentArm],type:'text/javascript; charset=utf-8'}:routes.get(url.pathname);
        if(!entry?.bytes){result.serverErrors.push({arm:currentArm,url:request.url,error:'Unexpected HTTP route'});response.writeHead(404).end();return;}
        result.requests.push({arm:currentArm,path:url.pathname,bytes:entry.bytes.length,sha256:sha(entry.bytes)});
        response.writeHead(200,{'Content-Type':entry.type,'Cache-Control':'no-store'});response.end(entry.bytes);
      }catch(error){result.serverErrors.push({arm:currentArm,error:String(error)});response.writeHead(500).end();}
    });
    server.on('error',error=>result.serverErrors.push({arm:currentArm,error:String(error)}));
    await withTimeout(new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve);}),10000,'HTTP listen');
    origin='http://127.0.0.1:'+server.address().port;result.origin=origin;
    const {chromium}=await import(pathToFileURL(plan.dependencies.entry).href);
    for(const label of plan.browser.armOrder){
      assert.equal(result.serverErrors.length,0,'No preceding server error');assertFrozen(out,plan);currentArm=label;
      const arm={label,query:plan.browser.queries[label],frames:[],pageErrors:[],requestFailures:[],httpErrors:[],unexpectedRequests:[],errors:[],browserLaunchReturned:false,browserClosed:false,complete:false};
      result.arms.push(arm);mkdirSync(path.join(out,label),{recursive:false});write();let browser=null;
      try{
        browser=await chromium.launch({headless:true,executablePath:plan.executables.chromium.path,args:plan.browser.args,timeout:plan.deadlines.launch});
        arm.browserLaunchReturned=true;
        const context=await withTimeout(browser.newContext({viewport:{width:1280,height:720},deviceScaleFactor:1}),plan.deadlines.context,'Fresh context');
        await context.route('**/*',route=>{
          const url=new URL(route.request().url());
          if(url.origin!==origin||!(routes.has(url.pathname)||url.pathname==='/assets/atmosphere/photos.js')){arm.unexpectedRequests.push({url:url.href});return route.abort();}
          return route.continue();
        });
        const page=await withTimeout(context.newPage(),plan.deadlines.context,'Fresh page');page.setDefaultTimeout(plan.deadlines.operation);
        page.on('pageerror',error=>arm.pageErrors.push(String(error)));
        page.on('requestfailed',request=>arm.requestFailures.push({url:request.url(),resourceType:request.resourceType(),failure:request.failure()}));
        page.on('response',response=>{if(response.status()>=400)arm.httpErrors.push({url:response.url(),status:response.status()});});
        await page.goto(origin+'/fixture.html'+arm.query,{waitUntil:'domcontentloaded',timeout:plan.deadlines.navigation});
        assert.equal(await withTimeout((async()=>{
          await page.waitForFunction(()=>Boolean(window.__andes56),null,{timeout:plan.deadlines.isolatedSourcePreparation});
          return await page.evaluate(()=>window.__andes56.ready);
        })(),plan.deadlines.isolatedSourcePreparation,'Isolated complete-source preparation'),true);
        for(const frame of inputs.frames){
          assert.equal(arm.pageErrors.length+arm.requestFailures.length+arm.httpErrors.length+arm.unexpectedRequests.length+result.serverErrors.length,0,'Existing error blocks further fixed states');
          const item={id:frame.id,rendered:false,png:null,metadata:null,metadataIssues:[],errors:[]};arm.frames.push(item);write();
          try{
            item.rendered=await withTimeout(page.evaluate(id=>window.__andes56.render(id),frame.id),plan.deadlines.operation,'Original fixed draw');assert.equal(item.rendered,true);
            // The first and only ordinary device-scale PNG is deliberately
            // before any computed style, DOMMatrix, source or layer metadata.
            const filename=label+'/'+frame.id+'.png';
            const png=await page.screenshot({path:path.join(out,filename),type:'png',fullPage:false,scale:'device',timeout:plan.deadlines.screenshot});
            item.png={file:filename,bytes:png.length,sha256:sha(png),ordinary:true,nativeScale:true,ordinal:1};write();
            if(arm.browserVersion===undefined){arm.browserVersion=browser.version();assert.equal(arm.browserVersion,plan.browser.expectedVersion,'Actual Chromium version after first ordinary PNG');}
            const metadata=await withTimeout(page.evaluate(id=>window.__andes56.metadataAfterFirstPng(id),frame.id),plan.deadlines.operation,'Post-first-PNG metadata');
            const metadataFile=label+'/'+frame.id+'.metadata.json';save(path.join(out,metadataFile),metadata,'wx');item.metadata={file:metadataFile,...fileIdentity(path.join(out,metadataFile))};
            item.metadataIssues=metadataIssues(metadata,frame,inputs,label,origin);write();assert.deepEqual(item.metadataIssues,[],'Native/source/actual hint metadata failed');
          }catch(error){item.errors.push({error:String(error),stack:error.stack});write();throw error;}
        }
        const disposal=await withTimeout(page.evaluate(()=>window.__andes56.dispose()),plan.deadlines.operation,'Original photo dispose');
        const disposalFile=label+'/dispose.metadata.json';save(path.join(out,disposalFile),disposal,'wx');
        arm.disposal={file:disposalFile,...fileIdentity(path.join(out,disposalFile)),issues:disposeIssues(disposal,label)};write();
        assert.deepEqual(arm.disposal.issues,[],'Original dispose and exact-zero hint ownership/errors');
        arm.complete=arm.frames.length===12;write();
      }catch(error){arm.errors.push({error:String(error),stack:error.stack});}
      finally{
        arm.pageErrorCountBeforeClose=arm.pageErrors.length;
        try{if(browser){await withTimeout(browser.close(),plan.deadlines.browserClose,'Browser '+label+' close');arm.browserClosed=true;}}
        catch(error){result.closureErrors.push({resource:'browser-'+label,error:String(error)});}
        arm.latePageErrors=arm.pageErrors.slice(arm.pageErrorCountBeforeClose);write();
      }
      const clean=arm.browserClosed&&arm.complete&&['pageErrors','requestFailures','httpErrors','unexpectedRequests','errors'].every(key=>arm[key].length===0)&&result.serverErrors.length===0&&result.closureErrors.length===0;
      assert(clean,'First arm execution/source/closure failure blocks expansion; no retry');
    }
  }catch(error){result.fatalErrors.push({error:String(error),stack:error.stack});}
  finally{
    try{if(server){await withTimeout(new Promise((resolve,reject)=>server.close(error=>error?reject(error):resolve())),plan.deadlines.serverClose,'HTTP server close');result.serverClosed=true;}}
    catch(error){result.closureErrors.push({resource:'server',error:String(error)});}
    result.allBrowsersClosed=result.arms.length===2&&result.arms.every(a=>a.browserLaunchReturned&&a.browserClosed);
    try{assertFrozen(out,plan);result.sourceUnchanged=true;}catch(error){result.fatalErrors.push({phase:'final-source-identity',error:String(error)});}
    result.executionComplete=result.arms.length===2&&result.arms.every(a=>a.complete&&a.frames.length===12);
    // Re-evaluate all errors only after both browser closes and HTTP close;
    // a late page error or failed close can never be hidden by prior success.
    result.browserErrorsAfterAllCloses=result.arms.flatMap(a=>['pageErrors','requestFailures','httpErrors','unexpectedRequests','errors'].flatMap(key=>a[key].map(value=>({arm:a.label,key,value}))));
    write();
  }
  const closedClean=result.executionComplete&&result.allBrowsersClosed&&result.serverClosed&&result.sourceUnchanged&&
    !result.fatalErrors.length&&!result.closureErrors.length&&!result.serverErrors.length&&!result.browserErrorsAfterAllCloses.length;
  if(closedClean){
    result.metadataPairs=[];
    for(let i=0;i<inputs.frames.length;i++){
      const a=readJson(path.join(out,result.arms[0].frames[i].metadata.file)),b=readJson(path.join(out,result.arms[1].frames[i].metadata.file));
      result.metadataPairs.push({id:inputs.frames[i].id,...metadataPair(a,b)});
    }
    result.metadataQualified=result.metadataPairs.length===12&&result.metadataPairs.every(p=>p.qualified);write();
    try{
      // Full-case pixels are still compared if completed metadata pairs differ;
      // both negative evidence sets are retained without rerunning a browser.
      result.comparison=await comparePngs(out,plan);
      result.pixelQualified=result.comparison.exitCode===0&&!result.comparison.timedOut&&!result.comparison.spawnError&&readJson(path.join(out,'pixel-comparison.json')).passed===true;
    }catch(error){result.fatalErrors.push({phase:'closed-browser-PNG-comparison',error:String(error),stack:error.stack});}
  }else result.comparison={notRun:true,reason:'Incomplete/failed first source, execution, close, late-error or frozen-identity gate'};
  try{assertFrozen(out,plan);}catch(error){result.sourceUnchanged=false;result.fatalErrors.push({phase:'post-comparator-source-identity',error:String(error)});}
  result.isolatedPixelQualified=closedClean&&result.sourceUnchanged&&result.metadataQualified&&result.pixelQualified&&!result.fatalErrors.length;
  result.finishedAt=new Date().toISOString();write();return result;
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const [mode,outputDir,repoRoot,inputFile,candidateFile,chromiumPath,pythonPath]=process.argv.slice(2);
  assert(['prepare','run'].includes(mode)&&outputDir,'Usage: node run.mjs prepare OUTPUT REPO INPUT_JSON CANDIDATE_PHOTOS CHROMIUM_ABSOLUTE PYTHON_ABSOLUTE | run OUTPUT');
  if(mode==='prepare')process.stdout.write(json(prepare({outputDir,repoRoot,inputFile,candidateFile,chromiumPath,pythonPath})));
  else{const result=await run(outputDir);process.stdout.write(json({identitySha256:result.identitySha256,executionComplete:result.executionComplete,allBrowsersClosed:result.allBrowsersClosed,serverClosed:result.serverClosed,metadataQualified:result.metadataQualified,pixelQualified:result.pixelQualified,isolatedPixelQualified:result.isolatedPixelQualified,fatalErrors:result.fatalErrors,performanceQualified:false,releaseQualified:false}));process.exitCode=result.isolatedPixelQualified?0:1;}
}
