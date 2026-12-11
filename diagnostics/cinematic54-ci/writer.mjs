// CI-only launcher adapter. The writer54 sources and66 cases are copied
// byte-for-byte. This file never installs a runtime or probes a browser.
// Usage (Node22.23.5): node writer.mjs --repo-root /work/homepage
//   --workspace-root /work --out /artifacts/writer54 --browser /absolute/chromium
// The checkout must be WORKSPACE/homepage so the unchanged writer runner can
// resolve its already-installed Playwright package. Root owns the workflow.
import {readFileSync,writeFileSync,mkdirSync,existsSync,lstatSync,realpathSync,accessSync,constants,copyFileSync,openSync,closeSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {resolve,dirname,basename,isAbsolute,relative,sep} from 'node:path';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';

export const expectedNode='22.23.5';
export const upstreamPlanIdentity='caba6f88be93ed17f873a62c70c5bbf6655299df62ca030a3069f3aa7bae149f';
export const expectedCaseSha256='7874f56449ec036aab71b61cc909cb231b22996b87cf3620dbc58031c6bdae5b';
export const expectedSources=Object.freeze({
  'run.mjs':{sha256:'aadba6891c2f52da30e6cf7c505bbd7ad6c30b40ec295c8667eb4863470100a1',bytes:11822},
  'page.js':{sha256:'3ea0fe9114fddf91643e81a9f5a94a7916792eb6b072ab5047313cc8cf53505a',bytes:6826},
  'cases.mjs':{sha256:'06cf4453372a589fb8b92aac4cf8d992b1e936884e9da07c6cc5c38acf11566f',bytes:4277},
  'results.mjs':{sha256:'cb02df26ef9bbc3f2fa9ad863d35917faeaff32e485df39036598a071a393723',bytes:1870},
  'cases.test.mjs':{sha256:'db7f8a3594c04b509003e8afd9291998c6c3e49c7bd1427985712f20aa3cad5f',bytes:4433},
  'fixture.html':{sha256:'424ad395a1dd837bf796f025ec2ba0c203d05ea8483ee30662badbef170daf09',bytes:462},
  'README.md':{sha256:'fa6792bec81ff2b2552654abd1bb21734834594259dc5afa2af255bdfcfe9682',bytes:5532},
  'source-provenance.json':{sha256:'798af4beef3fe5c5a275bec2370b7ee1dd99c7ea2f16e95520942909ab8124b4',bytes:1759},
  'inputs/photos35.js':{sha256:'e9611ab5c5462d15f83db0e20721923ec71a717fc759cbc4ef87a053ac673c04',bytes:5878},
  'inputs/photos49.js':{sha256:'1b675a7d16289aabad089805d868ca736e52c480e5d49bd39e4106a6d947fe9a',bytes:7163},
  'inputs/render49.js':{sha256:'dfe8f7a23949ef285c5684828bdaef9541155e4c6cc6d44680763efbc4fda23d',bytes:54607},
  'inputs/legacy35-set.js':{sha256:'73f4e247b1e42bb88ad08dc6f9ca5084e8a4b60316f9efc3e34734808fa62a73',bytes:61},
  'inputs/factory49-source.txt':{sha256:'c44993dd6f348427dc52555db856ce3a7d0b152fca498b395028c9d39e9c3cab',bytes:715}
});
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const json=file=>JSON.parse(readFileSync(file,'utf8'));
const save=(file,value,options={})=>writeFileSync(file,JSON.stringify(value,null,2)+'\n',options);

export function parseArgs(argv){
  const names={'--repo-root':'repoRoot','--workspace-root':'workspaceRoot','--out':'outputDir','--browser':'browserBinary'},options={};
  assert.equal(argv.length,8,'Supply exactly --repo-root, --workspace-root, --out and --browser');
  for(let i=0;i<argv.length;i+=2){
    const key=names[argv[i]],value=argv[i+1];
    assert(key&&!Object.hasOwn(options,key),'Unknown or duplicate argument: '+argv[i]);
    assert(typeof value==='string'&&isAbsolute(value),'Argument must be an absolute path: '+argv[i]);
    options[key]=resolve(value);
  }
  return options;
}
export function assertRuntime(version,attempt){
  assert.equal(version,expectedNode,'CI writer adapter requires the already-qualified Node22.23.5 runtime');
  assert(attempt===undefined||attempt==='1','A GitHub rerun attempt must not repeat the fixed writer experiment');
}
export function verifyWriterFiles(directory){
  const observed={};
  for(const [file,expected] of Object.entries(expectedSources)){
    const path=resolve(directory,file),stat=lstatSync(path);assert(stat.isFile()&&!stat.isSymbolicLink(),'Expected a regular frozen file: '+file);
    const bytes=readFileSync(path),entry={sha256:sha(bytes),bytes:bytes.length};
    assert.deepEqual(entry,expected,'Frozen writer source mismatch: '+file);observed[file]=entry;
  }
  return observed;
}
export function copyFrozenWriter(source,destination){
  const verified=verifyWriterFiles(source);
  assert(!existsSync(destination),'Writer staging directory already exists; do not overwrite a parallel or earlier experiment');
  mkdirSync(dirname(destination),{recursive:true});mkdirSync(destination);
  for(const file of Object.keys(expectedSources)){
    const target=resolve(destination,file);mkdirSync(dirname(target),{recursive:true});copyFileSync(resolve(source,file),target,constants.COPYFILE_EXCL);
  }
  assert.deepEqual(verifyWriterFiles(destination),verified);return verified;
}
export function assertFreshOutput(outputDir){
  assert(!existsSync(resolve(outputDir,'plan/started.json')),'Writer plan has already started; retry refused');
  assert(!existsSync(resolve(outputDir,'adapter-started.json')),'Writer adapter has already started; retry refused');
  assert(!existsSync(outputDir),'Output directory already exists; preserving its prior evidence');
}
export function buildCommands(nodeExecutable,stagedDirectory,planDirectory){
  const runner=resolve(stagedDirectory,'run.mjs');
  return {
    prepare:{file:nodeExecutable,args:[runner,'prepare',planDirectory],cwd:stagedDirectory,shell:false},
    run:{file:nodeExecutable,args:[runner,'run',planDirectory],cwd:stagedDirectory,shell:false}
  };
}
export function validatePreparedPlan(plan,browserBinary){
  const {identitySha256,...body}=plan;
  assert.equal(sha(JSON.stringify(body)),identitySha256,'Prepared CI plan identity mismatch');
  assert.deepEqual(plan.sources,expectedSources,'CI source lock differs from the local frozen source lock');
  assert.equal(plan.cases.length,66);assert.equal(sha(JSON.stringify(plan.cases)),expectedCaseSha256,'The fixed66-case content/order changed');
  assert.equal(plan.node.version,expectedNode);assert.equal(plan.playwrightVersion,'1.55.0');
  assert.equal(plan.browser.expectedVersion,'140.0.7339.16');assert.equal(plan.browser.executablePath,browserBinary);
  assert.equal(plan.browser.launches,1);assert.equal(plan.browser.contexts,1);assert.equal(plan.browser.pages,1);assert.equal(plan.execution.retries,0);
  assert.equal(plan.scope.performanceQualified,false);assert.equal(plan.scope.releaseQualified,false);
  return identitySha256;
}
export function traceCanStart(result){
  return result?.browserClosed===true&&result?.serverClosed===true&&result?.sourceUnchanged===true;
}
export function summarizeRun(rawExit,result,currentIdentity){
  const identityMatches=typeof currentIdentity==='string'&&result?.identitySha256===currentIdentity;
  const flags={browserClosed:identityMatches&&result.browserClosed===true,serverClosed:identityMatches&&result.serverClosed===true,sourceUnchanged:identityMatches&&result.sourceUnchanged===true};
  const semanticCounterexample=identityMatches&&result.diagnosticQualified===true&&result.semanticEquivalencePassed===false;
  const issues=[];
  if(!identityMatches)issues.push('missing-or-stale-current-result');
  if(rawExit===0&&result?.semanticEquivalencePassed!==true)issues.push('zero-exit-without-equivalence');
  const exitCode=issues.length?1:Number.isInteger(rawExit)?rawExit:1;
  return {rawExitCode:rawExit??null,identityMatches,...flags,traceCanStart:traceCanStart(flags),semanticCounterexample,issues,exitCode};
}

function spawnLogged(command,stdoutFile,stderrFile,env){
  const stdout=openSync(stdoutFile,'wx');let stderr;
  try{
    stderr=openSync(stderrFile,'wx');
    const child=spawnSync(command.file,command.args,{cwd:command.cwd,shell:false,env,stdio:['ignore',stdout,stderr]});
    return {...command,status:child.status,signal:child.signal,error:child.error?String(child.error):null,stdout:stdoutFile,stderr:stderrFile};
  }finally{closeSync(stdout);if(stderr!==undefined)closeSync(stderr);}
}
function readGitHead(repository){
  const child=spawnSync('git',['-C',repository,'rev-parse','HEAD'],{shell:false,encoding:'utf8'});
  assert.equal(child.status,0,'Cannot read exact checkout HEAD: '+child.stderr);
  const value=child.stdout.trim();assert(/^[0-9a-f]{40}$/.test(value),'Invalid checkout SHA');return value;
}
function runtimeMetadata(options){
  const {repoRoot,workspaceRoot,browserBinary}=options;
  assert.equal(realpathSync(repoRoot),realpathSync(resolve(workspaceRoot,'homepage')),'Expected checkout at WORKSPACE/homepage');
  const stat=lstatSync(browserBinary);assert(stat.isFile()&&!stat.isSymbolicLink(),'Chromium must be an explicit regular executable');accessSync(browserBinary,constants.X_OK);
  const packageFiles={playwright:resolve(repoRoot,'node_modules/playwright/package.json'),core:resolve(repoRoot,'node_modules/playwright-core/package.json'),browsers:resolve(repoRoot,'node_modules/playwright-core/browsers.json')};
  const playwright=json(packageFiles.playwright),core=json(packageFiles.core),registry=json(packageFiles.browsers);
  assert.equal(playwright.version,'1.55.0');assert.equal(core.version,'1.55.0');
  const binaryName=basename(browserBinary),kind=binaryName==='headless_shell'?'chromium-headless-shell':binaryName==='chrome'?'chromium':null;
  assert(kind,'The explicit executable must be installed Chromium or Chromium headless shell');
  const record=registry.browsers.find(b=>b.name===kind);assert(record,'Missing installed-browser metadata');
  assert.equal(String(record.revision),'1187');assert.equal(record.browserVersion,'140.0.7339.16');
  const packageSegment=(kind==='chromium-headless-shell'?'chromium_headless_shell':'chromium')+'-'+record.revision;
  assert(browserBinary.split(sep).includes(packageSegment),'Executable path does not match the pinned Playwright revision');
  const head=readGitHead(repoRoot);
  if(process.env.GITHUB_SHA)assert.equal(head,process.env.GITHUB_SHA,'Checkout differs from the exact CI commit');
  return {head,node:{version:process.versions.node,executable:process.execPath},playwrightVersion:playwright.version,
    packageFiles:Object.fromEntries(Object.entries(packageFiles).map(([name,path])=>[name,{path,sha256:sha(readFileSync(path))}])),
    browser:{path:browserBinary,bytes:stat.size,executable:true,metadata:record,
      verification:'Static path/executable/package metadata only. No --version or launch probe; the actual version is checked by the sole writer launch.'},
    ci:Object.fromEntries(['GITHUB_REPOSITORY','GITHUB_SHA','GITHUB_RUN_ID','GITHUB_RUN_ATTEMPT','GITHUB_JOB','RUNNER_OS','RUNNER_ARCH'].map(key=>[key,process.env[key]??null])),
    environment:Object.fromEntries(['PLAYWRIGHT_BROWSERS_PATH','FONTCONFIG_FILE','FONTCONFIG_PATH','FONTCONFIG_SYSROOT','XDG_CACHE_HOME'].map(key=>[key,process.env[key]??null]))};
}
export function runAdapter(options){
  const {repoRoot,workspaceRoot,outputDir,browserBinary}=options;
  const source=resolve(repoRoot,'diagnostics/photo-writer54-semantics'),staged=resolve(workspaceRoot,'diagnostics/photo-writer54-semantics'),planDirectory=resolve(outputDir,'plan');
  assertFreshOutput(outputDir);
  assert(source!==staged,'Source and staging directory must be independent');
  assert(relative(source,outputDir).startsWith('..'+sep)||isAbsolute(relative(source,outputDir)),'Output must not be inside the frozen source directory');
  assert(relative(staged,outputDir).startsWith('..'+sep)||isAbsolute(relative(staged,outputDir)),'Output must not be inside the staging directory');
  mkdirSync(outputDir,{recursive:true});
  save(resolve(outputDir,'adapter-started.json'),{at:new Date().toISOString(),upstreamPlanIdentity,pid:process.pid},{flag:'wx'});
  const state={kind:'writer54-ci-adapter',upstreamPlanIdentity,upstreamDisposition:'The local plan failed at environment launch before any of66 cases; it is preserved and not retried locally.',
    adapterSha256:sha(readFileSync(fileURLToPath(import.meta.url))),options,sourceDirectory:source,stagedDirectory:staged,planDirectory,
    writerResultPath:resolve(planDirectory,'result.json'),writerStartedPath:resolve(planDirectory,'started.json'),
    sourcesVerifiedBeforeCopy:false,sourcesVerifiedAfterRun:false,prepare:null,run:null,writerRawExitCode:null,writerRawSignal:null,
    browserClosed:false,serverClosed:false,sourceUnchanged:false,traceCanStart:false,errors:[],adapterExitCode:1,
    browserProbePerformed:false,dependenciesInstalled:false,fontEnvironmentChanged:false,performanceQualified:false,releaseQualified:false};
  const write=()=>save(resolve(outputDir,'adapter-state.json'),state);write();
  try{
    assertRuntime(process.versions.node,process.env.GITHUB_RUN_ATTEMPT);
    state.metadata=runtimeMetadata(options);write();
    state.sourceLock=copyFrozenWriter(source,staged);state.sourcesVerifiedBeforeCopy=true;write();
    const commands=buildCommands(process.execPath,staged,planDirectory);
    const env={...process.env,WRITER54_EXECUTABLE_PATH:browserBinary};
    state.prepare=spawnLogged(commands.prepare,resolve(outputDir,'prepare.stdout.log'),resolve(outputDir,'prepare.stderr.log'),env);write();
    assert.equal(state.prepare.status,0,'Writer preparation failed; run is not attempted');
    const plan=json(resolve(planDirectory,'plan.json'));state.ciPlanIdentity=validatePreparedPlan(plan,browserBinary);write();
    assert(!existsSync(resolve(planDirectory,'started.json')),'Prepared plan already started; run refused');
    state.run=spawnLogged(commands.run,resolve(outputDir,'run.stdout.log'),resolve(outputDir,'run.stderr.log'),env);
    state.writerRawExitCode=state.run.status;state.writerRawSignal=state.run.signal;write();
    const started=json(resolve(planDirectory,'started.json'));assert.equal(started.identitySha256,state.ciPlanIdentity,'Started identity mismatch');
    const result=json(resolve(planDirectory,'result.json'));
    const outcome=summarizeRun(state.run.status,result,state.ciPlanIdentity);state.writerOutcome=outcome;
    state.browserClosed=outcome.browserClosed;state.serverClosed=outcome.serverClosed;
    state.resultSummary={identitySha256:result.identitySha256,diagnosticQualified:result.diagnosticQualified,semanticEquivalencePassed:result.semanticEquivalencePassed,
      expectedCases:result.caseSummary?.expectedCases??null,observedCases:result.caseSummary?.observedCases??null,counterexampleCount:result.caseSummary?.counterexampleCount??null};
    assert.deepEqual(verifyWriterFiles(source),expectedSources);assert.deepEqual(verifyWriterFiles(staged),expectedSources);
    state.sourcesVerifiedAfterRun=true;state.sourceUnchanged=outcome.sourceUnchanged;
    state.traceCanStart=traceCanStart(state);
    state.errors.push(...outcome.issues);state.adapterExitCode=outcome.exitCode;
  }catch(error){
    state.errors.push(String(error));state.traceCanStart=false;
    state.adapterExitCode=Number.isInteger(state.writerRawExitCode)&&state.writerRawExitCode!==0?state.writerRawExitCode:
      Number.isInteger(state.prepare?.status)&&state.prepare.status!==0?state.prepare.status:1;
  }finally{state.finishedAt=new Date().toISOString();write();}
  return state;
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  try{
    const state=runAdapter(parseArgs(process.argv.slice(2)));
    console.log(JSON.stringify({ciPlanIdentity:state.ciPlanIdentity??null,writerRawExitCode:state.writerRawExitCode,writerRawSignal:state.writerRawSignal,
      adapterExitCode:state.adapterExitCode,traceCanStart:state.traceCanStart,resultSummary:state.resultSummary??null,errors:state.errors},null,2));
    process.exitCode=state.adapterExitCode;
  }catch(error){console.error(String(error));process.exitCode=1;}
}
