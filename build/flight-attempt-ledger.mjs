// Host bookkeeping only. The caller retains its original sequence and all
// assertions; performance-gate=false is recorded, never used to retry or skip.
export function createFlightAttemptLedger(names,{persist,evidenceFor=()=>null}){
  const entries=names.map((name,index)=>({name,index,status:'not-run',playbackCalls:0,candidateValidation:'not-run',error:null,evidence:null}));
  let finished=false,workflowError=null;
  function snapshot(){return {version:'flight-attempt-ledger57-v1',finished,workflowError,hostClockIsStopAnchor:false,attempts:entries.map(row=>({...row}))};}
  function save(){persist(snapshot());}
  function describe(error){try{return String(error);}catch(_){return 'unprintable original error';}}
  function entry(name){const row=entries.find(row=>row.name===name);if(!row)throw Error('Unplanned full-playback trial: '+name);return row;}
  save();
  return {snapshot,
    async run(name,invoke){
      const row=entry(name);if(row.status!=='not-run')throw Error('Trial cannot be retried: '+name);
      row.status='started';save();row.playbackCalls++;
      try{
        const result=await invoke();row.status='returned';row.evidence=evidenceFor(name)??{
          originalGate:result?.internal?.performanceGate??null,lifecycle:result?.lifecycle??null,rendererIdentity:result?.rendererIdentity??null,trialClosure:result?.trialClosure??null};
        save();return result;
      }catch(error){
        row.status='threw';row.error=describe(error);row.evidence=evidenceFor(name);
        // Keep the exact original throw even when saving the failed attempt also
        // fails. That write failure remains visible to the outer run/CI log.
        try{save();}catch(writeError){console.error('Attempt ledger save failed after original error:',describe(writeError));}
        throw error;
      }
    },
    validation(name,passed,error=null){
      const row=entry(name);row.candidateValidation=passed?'passed':'failed';
      if(error===null)save();else{
        row.validationError=describe(error);
        try{save();}catch(writeError){console.error('Attempt validation save failed after original error:',describe(writeError));}
      }
    },
    finish(error=null){
      finished=true;workflowError=error===null?null:describe(error);
      for(const row of entries)if(row.status==='not-run')row.notRunReason=error===null?'not invoked by original control flow':'original control flow stopped before invocation';
      if(error===null)save();else try{save();}catch(writeError){console.error('Attempt ledger final save failed after original error:',describe(writeError));}
    }
  };
}
