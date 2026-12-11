// Candidate55 real CSSOM gate. Only CI may launch its one fresh browser.
// Original54 fixture/cases/comparator/oracle stay byte-identical. The fixture's
// historical /inputs/photos49.js URL is an alias for the CURRENT candidate.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createServer} from 'node:http';
import {readFileSync,writeFileSync,mkdirSync,existsSync,realpathSync,statSync,accessSync,constants} from 'node:fs';
import {dirname,resolve,basename,isAbsolute,extname} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {execFileSync} from 'node:child_process';
import {runInNewContext} from 'node:vm';

export const policy=Object.freeze({node:'22.23.5',playwright:'1.55.0',browser:'140.0.7339.16',revision:'1187',
  cases:66,launches:1,contexts:1,pages:1,retries:0,launchMs:30000,operationMs:10000,navigationMs:30000,
  browserCloseMs:15000,serverCloseMs:10000,outerProcessSeconds:180});
const here=dirname(fileURLToPath(import.meta.url));
const sha=value=>createHash('sha256').update(value).digest('hex');
const json=file=>JSON.parse(readFileSync(file,'utf8'));
const save=(file,value,options={})=>writeFileSync(file,JSON.stringify(value,null,2)+'\n',options);
const fingerprint=file=>{const data=readFileSync(file);return {bytes:data.length,sha256:sha(data)};};
const git=(repository,...args)=>execFileSync('git',args,{cwd:repository,encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim();
const errorText=error=>error?.stack||String(error);
const adapter54Sha='db15178935f732287c63749904db1c6324a7877b6d7cd6e5ff673c88ff758146';
const caseSha='7874f56449ec036aab71b61cc909cb231b22996b87cf3620dbc58031c6bdae5b';

export function assertCiIdentity(head,env=process.env,nodeVersion=process.versions.node){
  assert.equal(nodeVersion,policy.node,'Use the exact successful54 CI Node version');
  assert.equal(env.GITHUB_ACTIONS,'true','No local browser launch or retry');
  assert.equal(env.GITHUB_RUN_ATTEMPT,'1','The fixed gate refuses workflow reruns');
  assert(/^[0-9]+$/.test(env.GITHUB_RUN_ID||''),'Actual CI run identity missing');
  assert(/^[a-f0-9]{40}$/.test(head),'Invalid candidate HEAD');
  assert.equal(env.GITHUB_SHA,head,'Candidate checkout must be the actual GITHUB_SHA');
  return {sha:head,runId:env.GITHUB_RUN_ID,attempt:env.GITHUB_RUN_ATTEMPT};
}
export function candidateFactory(source){
  const window={};runInNewContext(source,{window},{timeout:1000});
  assert.equal(typeof window.ZTPhotos?.createStyleWriter,'function','Actual candidate has no exported style writer');
  const text=window.ZTPhotos.createStyleWriter.toString();
  assert(source.includes(text),'Candidate factory is not the declared source function');
  return {text,bytes:Buffer.byteLength(text),sha256:sha(text)};
}
export function fixtureRoutes(candidateFile,referenceRoot){
  return new Map([
    ['/',{file:resolve(referenceRoot,'fixture.html'),role:'unchanged54-fixture'}],
    ['/page.js',{file:resolve(referenceRoot,'page.js'),role:'unchanged54-comparator-page'}],
    ['/inputs/photos49.js',{file:resolve(candidateFile),role:'candidate55-actual-export',
      note:'Historical fixture-compatible URL only; bytes are the current candidate assets/atmosphere/photos.js, not49.'}],
    ['/inputs/legacy35-set.js',{file:resolve(referenceRoot,'inputs/legacy35-set.js'),role:'unchanged35-oracle'}]
  ]);
}
export function withTimeout(promise,ms,label){
  return new Promise((done,reject)=>{const timer=setTimeout(()=>reject(Error(label)),ms);
    promise.then(value=>{clearTimeout(timer);done(value);},error=>{clearTimeout(timer);reject(error);});});
}
export async function closeResources({browser,server,pageErrors},limits=policy){
  const result={browserClosed:false,serverClosed:false,pageErrorCountBeforeClose:pageErrors.length,closureErrors:[]};
  try{if(browser){await withTimeout(Promise.resolve().then(()=>browser.close()),limits.browserCloseMs,'Owned browser close timed out');result.browserClosed=true;}}
  catch(error){result.closureErrors.push({resource:'browser',error:errorText(error)});}
  finally{
    try{if(server){await withTimeout(new Promise((done,reject)=>server.close(error=>error?reject(error):done())),limits.serverCloseMs,'Owned HTTP server close timed out');result.serverClosed=true;}}
    catch(error){result.closureErrors.push({resource:'server',error:errorText(error)});}
  }
  result.latePageErrors=pageErrors.slice(result.pageErrorCountBeforeClose);
  return result;
}
export function completionIssues(result,summary){
  const issues=[];
  for(const [field,wanted] of [['browserLaunches',1],['contexts',1],['pages',1],['browserClosed',true],['serverClosed',true],['sourceUnchanged',true],['executionComplete',true],['browserIdentityMatched',true]]){
    if(result[field]!==wanted)issues.push('required-'+field);
  }
  if(summary?.qualified!==true||summary?.expectedCases!==66||summary?.observedCases!==66)issues.push('fixed66-cases-incomplete');
  if(summary?.semanticEquivalencePassed!==true)issues.push('semantic-counterexample-or-missing-equivalence');
  for(const field of ['pageErrors','requestFailures','httpErrors','unexpectedRequests','serverErrors','fatalErrors','closureErrors','latePageErrors']){
    if(!Array.isArray(result[field])||result[field].length)issues.push('errors-or-missing-'+field);
  }
  return issues;
}
function candidateIdentity(repository){
  const head=git(repository,'rev-parse','HEAD');assertCiIdentity(head);
  assert.equal(git(repository,'status','--porcelain','--','assets/atmosphere/photos.js'),'','Candidate photograph writer must be clean and committed');
  const file=resolve(repository,'assets/atmosphere/photos.js'),source=readFileSync(file,'utf8');
  return {repository:realpathSync(repository),head,file,...fingerprint(file),factory:candidateFactory(source)};
}
async function referenceIdentity(repository){
  const adapter=resolve(repository,'diagnostics/cinematic54-ci/writer.mjs');
  assert.equal(sha(readFileSync(adapter)),adapter54Sha,'Original54 adapter/source lock changed');
  const original=await import(pathToFileURL(adapter).href),directory=resolve(repository,'diagnostics/photo-writer54-semantics');
  const sources=original.verifyWriterFiles(directory);
  const {cases,validateCases}=await import(pathToFileURL(resolve(directory,'cases.mjs')).href);
  const {summarizeCases}=await import(pathToFileURL(resolve(directory,'results.mjs')).href);
  assert.deepEqual(validateCases(),[]);assert.equal(cases.length,66);assert.equal(sha(JSON.stringify(cases)),caseSha);
  return {identity:{directory,adapter:{file:adapter,sha256:adapter54Sha},sources,casesSha256:caseSha},cases,summarizeCases};
}
function runtimeIdentity(repository,browserPath){
  assert(isAbsolute(browserPath),'Select an explicit installed headless-shell path');
  const executable=realpathSync(browserPath),stat=statSync(executable);accessSync(executable,constants.X_OK);
  assert(stat.isFile()&&basename(executable)==='headless_shell'&&executable.includes('chromium_headless_shell-'+policy.revision),'Select the pinned Playwright Chromium headless shell');
  const paths=['playwright/package.json','playwright-core/package.json','playwright-core/browsers.json'];
  const packages=Object.fromEntries(paths.map(file=>[file,fingerprint(resolve(repository,'node_modules',file))]));
  for(const file of paths.slice(0,2))assert.equal(json(resolve(repository,'node_modules',file)).version,policy.playwright);
  const registry=json(resolve(repository,'node_modules/playwright-core/browsers.json')).browsers.find(row=>row.name==='chromium-headless-shell');
  assert.equal(registry?.revision,policy.revision);assert.equal(registry?.browserVersion,policy.browser);
  return {node:{version:process.versions.node,executable:realpathSync(process.execPath)},packages,
    browser:{path:executable,bytes:stat.size,mtimeMs:stat.mtimeMs,version:policy.browser,revision:policy.revision,
      args:['--no-sandbox'],headless:true,viewport:{width:800,height:600},deviceScaleFactor:1}};
}

async function main(){
  const [mode,outArg,repositoryArg,browserArg,...extra]=process.argv.slice(2);
  assert(['prepare','run'].includes(mode)&&outArg&&!extra.length,'Usage: run.mjs prepare OUTPUT REPOSITORY HEADLESS_SHELL | run OUTPUT');
  const out=resolve(outArg);
  if(mode==='prepare'){
    assert(repositoryArg&&browserArg,'Preparation requires the actual repository and installed headless shell');
    assert(!existsSync(out),'Use a new output directory; earlier evidence is never overwritten');
    const repository=realpathSync(resolve(repositoryArg)),candidate=candidateIdentity(repository),reference=await referenceIdentity(repository);
    const plan={kind:'photo-writer55-current-candidate-real-cssom',candidate,reference:reference.identity,cases:reference.cases,
      harness:{file:fileURLToPath(import.meta.url),...fingerprint(fileURLToPath(import.meta.url))},
      runtime:runtimeIdentity(repository,browserArg),policy,ci:assertCiIdentity(candidate.head),
      sourceRoles:{A:'current candidate actual exported createStyleWriter',B:'exact original35 set',
        compatibleRoute:'/inputs/photos49.js is an unchanged fixture URL alias, not a claim of49 source identity'},
      scope:{domSemantics:true,sourceCandidateExportExact:true,source35WriterExact:true,source49ExportExact:false,
        fontsLoaded:false,photosLoaded:false,canvasOrWebGL:false,fps:false,pixels:false,naturalFilm:false,hardwareAcceptance:false,performanceQualified:false,releaseQualified:false},
      execution:{order:'unchanged54 fixed66 order; fresh A/B nodes/cache per case in one fresh browser',retries:0,
        continueAfterSemanticDifference:true,continueAfterCaseError:true,gate:'Full movie may start only after semantic pass, confirmed resource closure, source identity and process exit0.'}};
    const identitySha256=sha(JSON.stringify(plan));mkdirSync(dirname(out),{recursive:true});mkdirSync(out);
    save(resolve(out,'plan.json'),{...plan,identitySha256},{flag:'wx'});
    console.log(JSON.stringify({prepared:true,identitySha256,candidate:plan.candidate.head,factorySha256:candidate.factory.sha256,cases:66,scope:plan.scope},null,2));
    return;
  }
  assert(!repositoryArg&&!browserArg,'Run uses only its frozen output plan');
  const {identitySha256,...plan}=json(resolve(out,'plan.json'));
  assert.equal(sha(JSON.stringify(plan)),identitySha256,'Prepared plan identity changed');assert.deepEqual(plan.policy,policy);
  assert.deepEqual(assertCiIdentity(plan.candidate.head),plan.ci);
  assert.equal(plan.harness.file,fileURLToPath(import.meta.url));assert.deepEqual(fingerprint(plan.harness.file),{bytes:plan.harness.bytes,sha256:plan.harness.sha256});
  const repository=plan.candidate.repository,reference=await referenceIdentity(repository);
  const verifySources=()=>{assert.deepEqual(candidateIdentity(repository),plan.candidate);assert.deepEqual(fingerprint(plan.harness.file),{bytes:plan.harness.bytes,sha256:plan.harness.sha256});};
  verifySources();assert.deepEqual(reference.identity,plan.reference);assert.deepEqual(reference.cases,plan.cases);assert.deepEqual(runtimeIdentity(repository,plan.runtime.browser.path),plan.runtime);
  save(resolve(out,'started.json'),{identitySha256,at:new Date().toISOString(),ci:plan.ci},{flag:'wx'});
  const result={identitySha256,candidate:plan.candidate,reference:plan.reference,scope:plan.scope,sourceRoles:plan.sourceRoles,
    startedAt:new Date().toISOString(),browserLaunches:0,contexts:0,pages:0,browserIdentityMatched:false,
    completedCases:[],servedSources:[],pageErrors:[],requestFailures:[],httpErrors:[],unexpectedRequests:[],serverErrors:[],fatalErrors:[],closureErrors:[],latePageErrors:[],
    browserClosed:false,serverClosed:false,sourceUnchanged:false,executionComplete:false,diagnosticQualified:false,semanticEquivalencePassed:false,fullPlaybackCanStart:false,
    performanceQualified:false,releaseQualified:false};
  const write=()=>save(resolve(out,'result.json'),result),observed=[];
  const routes=fixtureRoutes(plan.candidate.file,plan.reference.directory);
  for(const entry of routes.values())entry.fingerprint=fingerprint(entry.file);
  const legacyText=readFileSync(resolve(plan.reference.directory,'inputs/legacy35-set.js'),'utf8');
  let server,browser,page;
  write();
  try{
    server=createServer((request,response)=>{
      try{
        const pathname=new URL(request.url,'http://localhost').pathname,entry=routes.get(pathname);
        if(!entry){result.unexpectedRequests.push({path:pathname,phase:'server'});response.writeHead(404).end();return;}
        const bytes=readFileSync(entry.file);assert.deepEqual({bytes:bytes.length,sha256:sha(bytes)},entry.fingerprint,'Served source changed');
        result.servedSources.push({route:pathname,role:entry.role,file:entry.file,...entry.fingerprint});
        response.writeHead(200,{'Content-Type':extname(entry.file)==='.html'?'text/html; charset=utf-8':'text/javascript; charset=utf-8','Cache-Control':'no-store'});response.end(bytes);
      }catch(error){result.serverErrors.push(errorText(error));response.writeHead(500).end();}
    });
    server.on('error',error=>result.serverErrors.push(errorText(error)));
    await withTimeout(new Promise((done,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',done);}),policy.operationMs,'HTTP server did not listen');
    const origin='http://127.0.0.1:'+server.address().port;
    const {chromium}=await import(pathToFileURL(resolve(repository,'node_modules/playwright/index.mjs')).href);
    result.browserLaunches++;write();
    browser=await chromium.launch({headless:true,executablePath:plan.runtime.browser.path,args:plan.runtime.browser.args,timeout:policy.launchMs});
    result.browserVersion=browser.version();assert.equal(result.browserVersion,policy.browser);
    const context=await withTimeout(browser.newContext({viewport:plan.runtime.browser.viewport,deviceScaleFactor:plan.runtime.browser.deviceScaleFactor}),policy.operationMs,'Context unavailable');result.contexts++;
    await withTimeout(context.route('**/*',route=>{
      const url=new URL(route.request().url());
      if(url.origin!==origin||!routes.has(url.pathname)){result.unexpectedRequests.push({url:url.href,phase:'route'});return route.abort();}
      return route.continue();
    }),policy.operationMs,'Route setup unavailable');
    page=await withTimeout(context.newPage(),policy.operationMs,'Page unavailable');result.pages++;
    page.on('pageerror',error=>result.pageErrors.push(errorText(error)));
    page.on('requestfailed',request=>result.requestFailures.push({url:request.url(),resourceType:request.resourceType(),failure:request.failure()}));
    page.on('response',response=>{if(response.status()>=400)result.httpErrors.push({url:response.url(),status:response.status()});});
    await page.goto(origin+'/',{waitUntil:'domcontentloaded',timeout:policy.navigationMs});
    const readIdentity=async()=>{
      const actual=await withTimeout(page.evaluate(()=>window.__writer54.identity()),policy.operationMs,'Actual writer identity unavailable');
      assert.equal(actual.writerASource,plan.candidate.factory.text,'Browser A must be the exact CURRENT candidate factory');
      assert.equal(actual.writerBSource,legacyText,'Browser B must remain exact original35');assert.equal(actual.liveCaseHosts,0);
      assert.deepEqual(actual.viewport,{width:800,height:600,dpr:1});
      return {...actual,writerASource:undefined,writerBSource:undefined,writerASha256:sha(actual.writerASource),writerBSha256:sha(actual.writerBSource)};
    };
    result.initialBrowserIdentity=await readIdentity();write();
    for(let index=0;index<plan.cases.length;index++){
      const descriptor=plan.cases[index];let row;
      try{row=await withTimeout(page.evaluate(value=>window.__writer54.runCase(value),descriptor),policy.operationMs,'Case unavailable: '+descriptor.id);}
      catch(error){row={id:descriptor.id,kind:descriptor.kind,scenario:descriptor.scenario,family:descriptor.family.id,property:descriptor.family.css,
        productionForm:descriptor.family.productionForm,qualified:false,equivalent:null,differences:[],errors:[{stage:'page-evaluate',error:errorText(error)}]};}
      observed.push(row);const file='case-'+String(index+1).padStart(3,'0')+'-'+descriptor.id+'.json';save(resolve(out,file),row);
      result.completedCases.push({id:row.id,file,sha256:sha(readFileSync(resolve(out,file))),qualified:row.qualified,equivalent:row.equivalent,differenceStages:row.differences.length,positiveControlPassed:row.positiveControlPassed??null});write();
    }
    result.finalBrowserIdentity=await readIdentity();assert.deepEqual(result.finalBrowserIdentity,result.initialBrowserIdentity);
    result.browserIdentityMatched=true;result.executionComplete=observed.length===66;
  }catch(error){result.fatalErrors.push(errorText(error));}
  finally{
    Object.assign(result,await closeResources({browser,server,pageErrors:result.pageErrors}));
    try{verifySources();assert.deepEqual((await referenceIdentity(repository)).identity,plan.reference);assert.deepEqual(assertCiIdentity(plan.candidate.head),plan.ci);result.sourceUnchanged=true;}
    catch(error){result.fatalErrors.push(errorText(error));}
    const summary=reference.summarizeCases(plan.cases,observed);result.caseSummary=summary;
    save(resolve(out,'all-differences.json'),summary.counterexamples);
    result.completionIssues=completionIssues(result,summary);
    result.diagnosticQualified=result.completionIssues.every(issue=>issue==='semantic-counterexample-or-missing-equivalence');
    result.semanticEquivalencePassed=result.completionIssues.length===0;
    result.fullPlaybackCanStart=result.semanticEquivalencePassed;
    result.finishedAt=new Date().toISOString();write();
    console.log(JSON.stringify({identitySha256,candidate:plan.candidate.head,executionComplete:result.executionComplete,diagnosticQualified:result.diagnosticQualified,
      semanticEquivalencePassed:result.semanticEquivalencePassed,counterexampleCount:summary.counterexampleCount,browserClosed:result.browserClosed,
      serverClosed:result.serverClosed,sourceUnchanged:result.sourceUnchanged,fullPlaybackCanStart:result.fullPlaybackCanStart,completionIssues:result.completionIssues,performanceQualified:false,releaseQualified:false},null,2));
    if(!result.fullPlaybackCanStart)process.exitCode=1;
  }
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  main().catch(error=>{console.error(errorText(error));process.exitCode=1;});
}
