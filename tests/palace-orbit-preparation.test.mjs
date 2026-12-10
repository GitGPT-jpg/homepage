import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

test('Palace orbit preparation pure geometry/source/path contracts',()=>{
  const file=fileURLToPath(new URL('./palace-orbit-preparation.test.py',import.meta.url));
  const output=execFileSync(process.env.PYTHON||'python3',['-B',file],{
    encoding:'utf8',timeout:20000,env:{...process.env,NODE_BINARY:process.execPath},stdio:['ignore','pipe','pipe']
  });
  assert.equal(typeof output,'string');
});
