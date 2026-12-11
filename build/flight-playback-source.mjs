import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {resolve} from 'node:path';

// Host-only, before creating the browser. This authenticates the one historical
// baseline schema exemption; neither a trial label nor an env flag can opt in.
// It performs local reads, never a fetch, runner query or page/GPU probe.
export function readPlaybackSourceIdentity(root){
  const identity={head:null,openingSha256:null,openingBytes:null,readErrors:[]};
  try{
    const head=execFileSync('git',['rev-parse','HEAD'],{cwd:resolve(root),encoding:'utf8',stdio:['ignore','pipe','pipe'],timeout:10000}).trim();
    if(!/^[0-9a-f]{40}$/.test(head))throw Error('Git HEAD was not a full commit SHA');
    identity.head=head;
  }catch(error){identity.readErrors.push({phase:'git-head',error:String(error)});}
  try{
    const bytes=readFileSync(resolve(root,'assets/opening.js'));
    identity.openingSha256=createHash('sha256').update(bytes).digest('hex');identity.openingBytes=bytes.length;
  }catch(error){identity.readErrors.push({phase:'opening-source',error:String(error)});}
  return identity;
}
