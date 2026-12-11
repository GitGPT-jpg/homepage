// CPU/file-only tests. Importing the adapter never runs its CLI or launches a
// child; no browser binary, Playwright runtime or network is used here.
import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,mkdirSync,writeFileSync,copyFileSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {parseArgs,assertRuntime,verifyWriterFiles,copyFrozenWriter,assertFreshOutput,buildCommands,traceCanStart,summarizeRun,validatePreparedPlan,expectedSources,expectedCaseSha256} from './writer.mjs';
import {cases} from '../photo-writer54-semantics/cases.mjs';
const original=resolve(dirname(fileURLToPath(import.meta.url)),'../photo-writer54-semantics');
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
function temporary(t){const directory=mkdtempSync(resolve(tmpdir(),'writer54-adapter-cpu-'));t.after(()=>rmSync(directory,{recursive:true,force:true}));return directory;}

test('CLI accepts only the four explicit absolute paths and enforces exact runtime/first attempt',()=>{
  const args=['--repo-root','/work/homepage','--workspace-root','/work','--out','/artifacts/writer54','--browser','/browsers/chromium_headless_shell-1187/chrome-linux/headless_shell'];
  assert.equal(parseArgs(args).repoRoot,'/work/homepage');assert.equal(parseArgs(args).outputDir,'/artifacts/writer54');
  assert.throws(()=>parseArgs(args.slice(2)));assert.throws(()=>parseArgs([...args.slice(0,6),'--out','/elsewhere']));
  assert.throws(()=>parseArgs(args.map(v=>v==='/work'?'relative':v)));
  assert.doesNotThrow(()=>assertRuntime('22.23.5','1'));assert.doesNotThrow(()=>assertRuntime('22.23.5',undefined));
  assert.throws(()=>assertRuntime('24.22.3','1'));assert.throws(()=>assertRuntime('22.23.5','2'));
});

test('all13 frozen writer files copy byte-for-byte and cannot overwrite an earlier staging directory',t=>{
  const directory=temporary(t),dest=resolve(directory,'work/diagnostics/photo-writer54-semantics');
  assert.equal(Object.keys(expectedSources).length,13);assert.deepEqual(verifyWriterFiles(original),expectedSources);
  assert.deepEqual(copyFrozenWriter(original,dest),expectedSources);assert.deepEqual(verifyWriterFiles(dest),expectedSources);
  for(const file of Object.keys(expectedSources))assert.deepEqual(readFileSync(resolve(dest,file)),readFileSync(resolve(original,file)));
  assert.throws(()=>copyFrozenWriter(original,dest),/already exists/);
  writeFileSync(resolve(dest,'cases.mjs'),'changed');assert.throws(()=>verifyWriterFiles(dest),/mismatch/);
});

test('missing or tampered source fails before a copy can qualify',t=>{
  const directory=temporary(t),source=resolve(directory,'source');mkdirSync(source);
  for(const file of Object.keys(expectedSources)){mkdirSync(dirname(resolve(source,file)),{recursive:true});copyFileSync(resolve(original,file),resolve(source,file));}
  writeFileSync(resolve(source,'inputs/legacy35-set.js'),'function set(){}');assert.throws(()=>verifyWriterFiles(source),/mismatch/);
  rmSync(resolve(source,'cases.mjs'));assert.throws(()=>verifyWriterFiles(source));
});

test('started or previously allocated output is never reused',t=>{
  const directory=temporary(t),out=resolve(directory,'output');assert.doesNotThrow(()=>assertFreshOutput(out));
  mkdirSync(resolve(out,'plan'),{recursive:true});writeFileSync(resolve(out,'plan/started.json'),'{}');
  assert.throws(()=>assertFreshOutput(out),/already started/);
  rmSync(resolve(out,'plan/started.json'));writeFileSync(resolve(out,'adapter-started.json'),'{}');assert.throws(()=>assertFreshOutput(out),/already started/);
  rmSync(resolve(out,'adapter-started.json'));assert.throws(()=>assertFreshOutput(out),/already exists/);
});

test('prepare/run use literal argv with shell disabled and exactly one command each',()=>{
  const path='/work/a space/$(no-substitution)',out='/out/`literal`';
  const commands=buildCommands('/absolute/node',path,out);
  assert.deepEqual(Object.keys(commands),['prepare','run']);
  assert.deepEqual(commands.prepare.args,[resolve(path,'run.mjs'),'prepare',out]);assert.deepEqual(commands.run.args,[resolve(path,'run.mjs'),'run',out]);
  assert.equal(commands.prepare.shell,false);assert.equal(commands.run.shell,false);assert.equal(commands.run.file,'/absolute/node');
});

test('trace permission requires all three current-plan closure/source booleans, independently of semantic pass',()=>{
  const identity='a'.repeat(64),result={identitySha256:identity,browserClosed:true,serverClosed:true,sourceUnchanged:true,diagnosticQualified:true,semanticEquivalencePassed:false};
  const outcome=summarizeRun(1,result,identity);
  assert.equal(outcome.rawExitCode,1);assert.equal(outcome.exitCode,1);assert.equal(outcome.semanticCounterexample,true);assert.equal(outcome.traceCanStart,true);
  for(const key of ['browserClosed','serverClosed','sourceUnchanged'])for(const value of [false,undefined,1,'true']){
    const altered={...result,[key]:value};assert.equal(traceCanStart(altered),false);assert.equal(summarizeRun(1,altered,identity).traceCanStart,false);
  }
  assert.equal(summarizeRun(1,result,'b'.repeat(64)).traceCanStart,false);assert.equal(summarizeRun(null,null,identity).traceCanStart,false);
  assert.equal(summarizeRun(0,result,identity).exitCode,1,'a semantic failure cannot become a green zero exit');
});

test('new CI plan preserves exact66 cases and frozen hashes while changing only declared runtime metadata',()=>{
  const casesModule=readFileSync(resolve(original,'cases.mjs'));
  assert.equal(sha(casesModule),expectedSources['cases.mjs'].sha256);
  assert.equal(sha(JSON.stringify(cases)),expectedCaseSha256);
  const body={sources:structuredClone(expectedSources),cases:structuredClone(cases),node:{version:'22.23.5',executable:'/ci/node'},playwrightVersion:'1.55.0',
    browser:{expectedVersion:'140.0.7339.16',executablePath:'/ci/chromium',launches:1,contexts:1,pages:1},execution:{retries:0},scope:{performanceQualified:false,releaseQualified:false}};
  const plan={...body,identitySha256:sha(JSON.stringify(body))};
  assert.equal(validatePreparedPlan(plan,'/ci/chromium'),plan.identitySha256);
  const changed=structuredClone(body);changed.cases.pop();
  assert.throws(()=>validatePreparedPlan({...changed,identitySha256:sha(JSON.stringify(changed))},'/ci/chromium'));
  const changedWriter=structuredClone(body);changedWriter.sources['run.mjs'].sha256='0'.repeat(64);
  assert.throws(()=>validatePreparedPlan({...changedWriter,identitySha256:sha(JSON.stringify(changedWriter))},'/ci/chromium'));
});
