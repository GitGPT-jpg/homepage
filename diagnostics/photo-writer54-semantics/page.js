// Real DOM/CSSOM observations only. No fonts, photos, canvas, WebGL, timers,
// animation playback, performance sampling, screenshots or image readback.
(function(){
  'use strict';
  const fields=['serialized','idlSerialized','priority','computed'];
  const setupStyle='position:absolute;left:0;top:0;width:160px;height:100px;';
  function compare(a,b){return fields.filter(field=>a[field]!==b[field]).map(field=>({field,A:a[field],B:b[field]}));}
  function observe(node,family){
    const style=node.style;
    return {serialized:style.getPropertyValue(family.css),idlSerialized:style[family.idl],priority:style.getPropertyPriority(family.css),
      computed:getComputedStyle(node).getPropertyValue(family.css),cssText:style.cssText};
  }
  function identity(){return {writerA:typeof window.ZTPhotos?.createStyleWriter,writerB:typeof window.set,
    writerASource:window.ZTPhotos?.createStyleWriter?.toString(),writerBSource:window.set?.toString(),
    userAgent:navigator.userAgent,viewport:{width:innerWidth,height:innerHeight,dpr:devicePixelRatio},liveCaseHosts:document.querySelectorAll('.writer54-case').length};}

  function runCase(descriptor){
    const {family:f,scenario}=descriptor;
    const result={id:descriptor.id,kind:descriptor.kind,scenario,family:f.id,property:f.css,productionForm:f.productionForm,
      requested:f.requested,alternate:f.alternate,external:f.external,competing:f.competing,observations:[],differences:[],errors:[],mutationChecks:[],
      supported:[],canonicalizationObserved:false,returnedValuesCompared:false,equivalent:null,positiveControlPassed:null,hostRemoved:false};
    const host=document.createElement('div');host.className='writer54-case';host.dataset.case=descriptor.id;
    const a=document.createElement('div'),b=document.createElement('div');
    for(const node of [a,b]){node.className='writer54-probe';node.style.cssText=setupStyle;host.appendChild(node);}
    const nodes={A:a,B:b};let writer;
    function capture(stage,returns={}){
      const A=observe(a,f),B=observe(b,f),differences=compare(A,B);
      const row={stage,A,B,returns,differences};result.observations.push(row);
      if(differences.length)result.differences.push({stage,differences});
      if(A.serialized!==A.idlSerialized||B.serialized!==B.idlSerialized)result.errors.push({stage,error:'IDL and named-property reads disagree'});
      return row;
    }
    function write(value,stage){
      const returns={};
      for(const [arm,node] of Object.entries(nodes)){
        try{const returned=arm==='A'?writer.set(node,f.idl,value):window.set(node,f.idl,value);returns[arm]={type:typeof returned,value:returned===undefined?null:returned};}
        catch(error){result.errors.push({stage,arm,error:String(error)});}
      }
      return capture(stage,returns);
    }
    function mutate(operation,stage){
      const before={A:observe(a,f),B:observe(b,f)};
      for(const [arm,node] of Object.entries(nodes))try{operation(node,arm);}catch(error){result.errors.push({stage,arm,error:String(error)});}
      const row=capture(stage);
      if(['priority-only','priority-only-with-competing-rule','external-css-text-same-important'].includes(scenario)){
        for(const arm of ['A','B'])result.mutationChecks.push({arm,stage,kind:'same-value-priority-only',
          passed:before[arm].serialized!==''&&before[arm].priority===''&&row[arm].serialized===before[arm].serialized&&row[arm].priority==='important'});
      }
      return row;
    }
    try{
      if(document.querySelector('.writer54-case'))throw new Error('previous case host still present');
      if(scenario==='priority-only-with-competing-rule'){
        const style=document.createElement('style');style.textContent='.writer54-case[data-case="'+descriptor.id+'"] .writer54-probe{'+f.css+':'+f.competing+'!important}';host.prepend(style);
      }
      document.body.appendChild(host);
      for(const [label,value] of Object.entries({requested:f.requested,alternate:f.alternate,external:f.external,competing:f.competing})){
        result.supported.push({label,value,supported:value===''||CSS.supports(f.css,value)});
      }
      writer=window.ZTPhotos.createStyleWriter();
      capture('initial');
      const prime=write(f.requested,'prime');
      result.canonicalizationObserved=prime.A.serialized!==f.requested&&prime.B.serialized!==f.requested;
      if(descriptor.kind==='positive-control'){
        if(scenario==='positive-value')mutate((node,arm)=>{if(arm==='B')node.style.setProperty(f.css,f.external);},'positive-mutation');
        else if(scenario==='positive-priority')mutate((node,arm)=>{if(arm==='B')node.style.setProperty(f.css,node.style[f.idl],'important');},'positive-mutation');
        else throw new Error('unknown positive control');
        const observed=result.observations.at(-1).differences.map(d=>d.field);
        result.positiveControlPassed=JSON.stringify(observed)===JSON.stringify(descriptor.expectedFields);
      }else if(scenario==='repeat-and-change'){
        for(let i=1;i<=4;i++)write(f.requested,'repeat-'+i);
        write(f.alternate,'changed-request');write(f.requested,'restored-request');
      }else{
        if(scenario==='external-different')mutate(node=>node.style.setProperty(f.css,f.external),'external-mutation');
        else if(scenario==='external-remove')mutate(node=>node.style.removeProperty(f.css),'external-mutation');
        else if(scenario==='external-css-text-different')mutate(node=>{node.style.cssText=setupStyle+f.css+':'+f.external+';';},'external-mutation');
        else if(scenario==='priority-only'||scenario==='priority-only-with-competing-rule')mutate(node=>node.style.setProperty(f.css,node.style[f.idl],'important'),'external-mutation');
        else if(scenario==='external-different-important')mutate(node=>node.style.setProperty(f.css,f.external,'important'),'external-mutation');
        else if(scenario==='external-css-text-same-important')mutate(node=>{const actual=node.style[f.idl];node.style.cssText=setupStyle+f.css+':'+actual+'!important;';},'external-mutation');
        else throw new Error('unknown semantic scenario');
        write(f.requested,'request-after-external');write(f.requested,'repeat-after-external');
      }
      result.writerADiagnostics=writer.diagnostics();
      result.equivalent=result.differences.length===0;
    }catch(error){result.errors.push({stage:'case',error:String(error)});}
    finally{host.remove();result.hostRemoved=!host.isConnected;result.remainingCaseHosts=document.querySelectorAll('.writer54-case').length;}
    result.qualified=result.errors.length===0&&result.supported.length===4&&result.supported.every(s=>s.supported)&&result.mutationChecks.every(c=>c.passed)&&result.hostRemoved&&result.remainingCaseHosts===0;
    return result;
  }
  window.__writer54={identity,runCase};
})();
