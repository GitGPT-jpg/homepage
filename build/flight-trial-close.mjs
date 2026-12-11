// Close both owned resources before taking the final error snapshot. No waits,
// retries or screenshot changes: event handlers remain attached through close.
export function hasClosedFlightResources(report){
  return report?.closure?.browser?.closed===true&&report?.closure?.server?.closed===true;
}
export async function closeFlightTrial({browser,site,pageErrors,primaryError=null,persist}){
  const beforeClose=pageErrors.length,failures=[];
  const state=()=>({attempted:false,closed:false,error:null});
  const closure={browser:state(),server:state()};
  async function close(resource,result,label){
    if(!resource){result.error=label+' was not created';return;}
    result.attempted=true;
    try{await resource.close();result.closed=true;}
    catch(error){result.error=String(error);failures.push(error);}
  }
  // A browser close rejection must not prevent the server close attempt.
  try{await close(browser,closure.browser,'browser');}
  finally{await close(site,closure.server,'server');}
  const finalErrors=pageErrors.map(String),latePageErrors=finalErrors.slice(beforeClose);
  const report={primaryError:primaryError===null?null:String(primaryError),pageErrors:finalErrors,latePageErrors,closure,
    passed:primaryError===null&&finalErrors.length===0&&closure.browser.closed&&closure.server.closed};
  try{await persist(report);}catch(error){failures.push(error);}
  if(finalErrors.length&&(primaryError===null||latePageErrors.length)){
    failures.push(new Error('Page errors after trial closure: '+finalErrors.join('\n')));
  }
  if(primaryError===null&&(!closure.browser.attempted||!closure.server.attempted))failures.push(new Error('Trial resources were not created'));
  if(failures.length){
    const all=primaryError===null?failures:[primaryError,...failures];
    throw new AggregateError(all,'Trial failed: '+all.map(String).join('; '),primaryError===null?{}:{cause:primaryError});
  }
  // The caller's pending throw retains the original failure when cleanup added
  // no new error. The final record still preserves that failure explicitly.
  return report;
}
