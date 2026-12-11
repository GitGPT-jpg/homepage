import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {dirname,resolve} from 'node:path';

test('Palace58 satellite preparation retains original geometry and isolated resource plan (14 pure CPU contracts)',()=>{
  const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
  const run=spawnSync('python3',['tests/palace-region-preparation.test.py'],{cwd:root,encoding:'utf8',timeout:30000,
    env:{...process.env,PYTHONDONTWRITEBYTECODE:'1'}});
  assert.equal(run.error,undefined,run.error?.message);
  assert.equal(run.status,0,run.stdout+'\n'+run.stderr);
  assert.match(run.stderr,/Ran 14 tests/);
  assert.match(run.stderr,/\bOK\s*$/);
});
