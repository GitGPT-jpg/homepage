// `prepare` is static. Only root may run the frozen plan once in its exclusive
// browser window. A semantic counterexample does not stop later fixed cases.
import {readFileSync,writeFileSync,mkdirSync,existsSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {createServer} from 'node:http';
import {dirname,resolve,extname} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
import {cases,validateCases} from './cases.mjs';
import {summarizeCases} from './results.mjs';

const here=dirname(fileURLToPath(import.meta.url)),workspace=resolve(here,'../..');
const [mode,outputArg]=process.argv.slice(2),out=outputArg?resolve(outputArg):null;
assert(['prepare','run'].includes(mode)&&out,'Usage: node run.mjs prepare|run OUTPUT');
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const readJson=file=>JSON.parse(readFileSync(file,'utf8'));
const save=(file,data,options={})=>writeFileSync(file,JSON.stringify(data,null,2)+'\n',options);
const expectedInputs={
  'photos35.js':'e9611ab5c5462d15f83db0e20721923ec71a717fc759cbc4ef87a053ac673c04',
  'photos49.js':'1b675a7d16289aabad089805d868ca736e52c480e5d49bd39e4106a6d947fe9a',
  'render49.js':'dfe8f7a23949ef285c5684828bdaef9541155e4c6cc6d44680763efbc4fda23d',
  'legacy35-set.js':'73f4e247b1e42bb88ad08dc6f9ca5084e8a4b60316f9efc3e34734808fa62a73',
  'factory49-source.txt':'c44993dd6f348427dc52555db856ce3a7d0b152fca498b395028c9d39e9c3cab'
};
const frozenFiles=['run.mjs','page.js','cases.mjs','results.mjs','cases.test.mjs','fixture.html','README.md','source-provenance.json',...Object.keys(expectedInputs).map(f=>'inputs/'+f)];
const dependencies={
  playwright:resolve(workspace,'homepage/node_modules/playwright/package.json'),
  browsers:resolve(workspace,'homepage/node_modules/playwright-core/browsers.json')
};
function frozen(){
  assert.deepEqual(validateCases(),[]);
  for(const [file,expected] of Object.entries(expectedInputs))assert.equal(sha(readFileSync(resolve(here,'inputs',file))),expected,'original input changed: '+file);
  return Object.fromEntries(frozenFiles.map(file=>{const bytes=readFileSync(resolve(here,file));return [file,{sha256:sha(bytes),bytes:bytes.length}];}));
}
function packageIdentity(){return Object.fromEntries(Object.entries(dependencies).map(([name,path])=>[name,{path,sha256:sha(readFileSync(path))}]));}

if(mode==='prepare'){
  assert(!existsSync(out),'Preparation must use a new output directory');
  const packages=packageIdentity(),browserData=readJson(dependencies.browsers);
  const expectedBrowserVersion=browserData.browsers.find(b=>b.name==='chromium')?.browserVersion;
  assert(expectedBrowserVersion,'Playwright Chromium version metadata missing');
  const plan={kind:'photo-writer54-real-cssom-semantics',sources:frozen(),packages,cases,
    node:{version:process.versions.node,executable:process.execPath},playwrightVersion:readJson(dependencies.playwright).version,
    browser:{expectedVersion:expectedBrowserVersion,headless:true,args:['--no-sandbox'],executablePath:process.env.WRITER54_EXECUTABLE_PATH||null,
      viewport:{width:800,height:600},deviceScaleFactor:1,launches:1,contexts:1,pages:1},
    scope:{domSemantics:true,source35WriterExact:true,source49ExportExact:true,fontsLoaded:false,photosLoaded:false,canvasOrWebGL:false,
      fps:false,pixels:false,naturalFilm:false,hardwareAcceptance:false,performanceQualified:false,releaseQualified:false},
    execution:{order:'fixed cases in declared order; A and B use fresh nodes/cache per case inside one fresh browser',retries:0,
      continueAfterSemanticDifference:true,continueAfterCaseError:true,rootExclusiveBrowserWindowRequired:true,
      exitPolicy:'0 only when all qualified cases are equivalent and controls pass; 1 also reports completed semantic counterexamples. Never retry to seek zero.'}};
  const identitySha256=sha(JSON.stringify(plan));mkdirSync(out,{recursive:true});
  save(resolve(out,'plan.json'),{...plan,identitySha256},{flag:'wx'});
  console.log(JSON.stringify({prepared:true,identitySha256,output:out,cases:cases.length,node:plan.node,browser:plan.browser},null,2));
}else{
  const stored=readJson(resolve(out,'plan.json')),{identitySha256,...input}=stored;
  assert.equal(sha(JSON.stringify(input)),identitySha256,'plan identity mismatch');
  assert.deepEqual(frozen(),input.sources,'frozen source changed');assert.deepEqual(packageIdentity(),input.packages,'Playwright package identity changed');
  assert.deepEqual(cases,input.cases);assert.equal(process.versions.node,input.node.version,'use the frozen Node executable');
  save(resolve(out,'started.json'),{at:new Date().toISOString(),identitySha256,pid:process.pid},{flag:'wx'});
  const result={identitySha256,scope:input.scope,startedAt:new Date().toISOString(),browserLaunches:0,completedCases:[],
    pageErrors:[],requestFailures:[],httpErrors:[],unexpectedRequests:[],serverErrors:[],fatalErrors:[],closureErrors:[],
    browserClosed:false,serverClosed:false,sourceUnchanged:false,executionComplete:false,diagnosticQualified:false,semanticEquivalencePassed:false,performanceQualified:false,releaseQualified:false};
  const observed=[];let server,browser,page;
  const write=()=>save(resolve(out,'result.json'),result);
  const routes=new Map([['/','fixture.html'],['/page.js','page.js'],['/inputs/photos49.js','inputs/photos49.js'],['/inputs/legacy35-set.js','inputs/legacy35-set.js']]);
  const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8'};
  write();
  try{
    server=createServer((request,response)=>{
      try{
        const pathname=new URL(request.url,'http://localhost').pathname;
        const file=routes.get(pathname);
        if(!file){result.unexpectedRequests.push({path:pathname,phase:'server'});response.writeHead(404).end();return;}
        const bytes=readFileSync(resolve(here,file));assert.equal(sha(bytes),input.sources[file].sha256,'served source changed');
        response.writeHead(200,{'Content-Type':types[extname(file)],'Cache-Control':'no-store'});response.end(bytes);
      }catch(error){result.serverErrors.push(String(error));response.writeHead(500).end();}
    });
    server.on('error',error=>result.serverErrors.push(String(error)));
    await new Promise((done,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',done);});
    const origin='http://127.0.0.1:'+server.address().port;
    const {chromium}=await import(pathToFileURL(resolve(workspace,'homepage/node_modules/playwright/index.mjs')).href);
    result.executablePath=input.browser.executablePath||chromium.executablePath();
    result.browserLaunches++;
    browser=await chromium.launch({headless:input.browser.headless,args:input.browser.args,...(input.browser.executablePath?{executablePath:input.browser.executablePath}:{})});
    result.browserVersion=browser.version();assert.equal(result.browserVersion,input.browser.expectedVersion);
    const context=await browser.newContext({viewport:input.browser.viewport,deviceScaleFactor:input.browser.deviceScaleFactor});
    await context.route('**/*',route=>{
      const url=new URL(route.request().url());
      if(url.origin!==origin||!routes.has(url.pathname)){result.unexpectedRequests.push({url:url.href,phase:'route'});return route.abort();}
      return route.continue();
    });
    page=await context.newPage();
    page.on('pageerror',error=>result.pageErrors.push(String(error)));
    page.on('requestfailed',request=>result.requestFailures.push({url:request.url(),resourceType:request.resourceType(),failure:request.failure()}));
    page.on('response',response=>{if(response.status()>=400)result.httpErrors.push({url:response.url(),status:response.status()});});
    await page.goto(origin+'/',{waitUntil:'domcontentloaded'});
    const identity=await page.evaluate(()=>window.__writer54.identity());
    result.initialBrowserIdentity={...identity,writerASource:undefined,writerBSource:undefined,
      writerASha256:typeof identity.writerASource==='string'?sha(identity.writerASource):null,writerBSha256:typeof identity.writerBSource==='string'?sha(identity.writerBSource):null};
    write();
    assert.equal(identity.writerASource,readFileSync(resolve(here,'inputs/factory49-source.txt'),'utf8'));
    assert.equal(identity.writerBSource,readFileSync(resolve(here,'inputs/legacy35-set.js'),'utf8'));
    assert.equal(identity.liveCaseHosts,0);write();
    for(let index=0;index<input.cases.length;index++){
      const descriptor=input.cases[index];let row;
      try{row=await page.evaluate(descriptor=>window.__writer54.runCase(descriptor),descriptor);}
      catch(error){row={id:descriptor.id,kind:descriptor.kind,scenario:descriptor.scenario,family:descriptor.family.id,
        property:descriptor.family.css,productionForm:descriptor.family.productionForm,qualified:false,equivalent:null,differences:[],errors:[{stage:'page-evaluate',error:String(error)}]};}
      observed.push(row);
      const file='case-'+String(index+1).padStart(3,'0')+'-'+descriptor.id+'.json';save(resolve(out,file),row);
      result.completedCases.push({id:row.id,file,sha256:sha(readFileSync(resolve(out,file))),qualified:row.qualified,equivalent:row.equivalent,
        differenceStages:row.differences.length,positiveControlPassed:row.positiveControlPassed??null});write();
    }
    const finalIdentity=await page.evaluate(()=>window.__writer54.identity());
    result.finalBrowserIdentity={...finalIdentity,writerASource:undefined,writerBSource:undefined,
      writerASha256:typeof finalIdentity.writerASource==='string'?sha(finalIdentity.writerASource):null,writerBSha256:typeof finalIdentity.writerBSource==='string'?sha(finalIdentity.writerBSource):null};
    write();
    assert.equal(finalIdentity.writerASource,identity.writerASource);assert.equal(finalIdentity.writerBSource,identity.writerBSource);assert.equal(finalIdentity.liveCaseHosts,0);
    result.executionComplete=observed.length===input.cases.length;
  }catch(error){result.fatalErrors.push(String(error));}
  finally{
    result.pageErrorCountBeforeClose=result.pageErrors.length;
    try{if(browser){await browser.close();result.browserClosed=true;}}
    catch(error){result.closureErrors.push({resource:'browser',error:String(error)});}
    finally{
      try{if(server){await new Promise((done,reject)=>server.close(error=>error?reject(error):done()));result.serverClosed=true;}}
      catch(error){result.closureErrors.push({resource:'server',error:String(error)});}
    }
    result.latePageErrors=result.pageErrors.slice(result.pageErrorCountBeforeClose);
    try{assert.deepEqual(frozen(),input.sources);result.sourceUnchanged=true;}catch(error){result.fatalErrors.push(String(error));}
    const summary=summarizeCases(input.cases,observed);result.caseSummary=summary;
    save(resolve(out,'all-differences.json'),summary.counterexamples);
    result.diagnosticQualified=result.executionComplete&&summary.qualified&&result.browserLaunches===1&&result.browserClosed&&result.serverClosed&&result.sourceUnchanged&&
      ['pageErrors','requestFailures','httpErrors','unexpectedRequests','serverErrors','fatalErrors','closureErrors'].every(key=>result[key].length===0);
    result.semanticEquivalencePassed=result.diagnosticQualified&&summary.semanticEquivalencePassed;
    result.finishedAt=new Date().toISOString();write();
    console.log(JSON.stringify({identitySha256,executionComplete:result.executionComplete,diagnosticQualified:result.diagnosticQualified,
      semanticEquivalencePassed:result.semanticEquivalencePassed,counterexampleCount:summary.counterexampleCount,
      browserClosed:result.browserClosed,serverClosed:result.serverClosed,performanceQualified:false,releaseQualified:false},null,2));
    if(!result.semanticEquivalencePassed)process.exitCode=1;
  }
}
