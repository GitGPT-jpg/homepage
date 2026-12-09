// Fixed source-derived inputs, not captured film-frame values. No case is
// removed or rewritten after observing a browser result.
export const families=[
  {id:'display',idl:'display',css:'display',requested:'none',alternate:'',external:'block',competing:'block',productionForm:true,
    producer:{file:'photos49.js',text:"set(q.node,'display',visible?'':'none');"}},
  {id:'plane-transform',idl:'transform',css:'transform',requested:'translate3d(10.000px,20.000px,0) scale(0.5000000,1.0000000)',alternate:'translate3d(11.000px,21.000px,0) scale(0.7500000,1.0000000)',external:'none',competing:'none',productionForm:true,
    producer:{file:'photos49.js',text:"set(q.node,'transform','translate3d('+p.x.toFixed(3)+'px,'+p.y.toFixed(3)+'px,0) scale('+((p.width/p.image.naturalWidth).toFixed(7))+','+((p.height/p.image.naturalHeight).toFixed(7))+')');"}},
  {id:'opacity-production',idl:'opacity',css:'opacity',requested:'0.5',alternate:'1',external:'0.25',competing:'0.25',productionForm:true,
    producer:{file:'photos49.js',text:"set(q.node,'opacity',String(p.alpha??1));"}},
  {id:'z-index',idl:'zIndex',css:'z-index',requested:'2',alternate:'3',external:'7',competing:'7',productionForm:true,
    producer:{file:'photos49.js',text:"set(g.node,'zIndex',String(options.z??0));"}},
  {id:'clip-polygon',idl:'clipPath',css:'clip-path',requested:'polygon(0.00px 0.00px,120.00px 0.00px,120.00px 80.00px,0.00px 80.00px)',alternate:'polygon(2.00px 0.00px,118.00px 0.00px,118.00px 78.00px,2.00px 78.00px)',external:'none',competing:'none',productionForm:true,
    producer:{file:'render49.js',text:"clip='polygon('+corners.map(p=>p.x.toFixed(2)+'px '+p.y.toFixed(2)+'px').join(',')+')'"}},
  {id:'mask-gradient',idl:'maskImage',css:'mask-image',requested:'radial-gradient(circle at 60px 40px,black 0px,rgba(0,0,0,.75) 33.6px,transparent 80px)',alternate:'linear-gradient(184deg,transparent 0.00px,black 80.00px)',external:'none',competing:'none',productionForm:true,
    producer:{file:'render49.js',text:"'radial-gradient(circle at '+anchor.x+'px '+anchor.y+'px,black '+inner+'px,rgba(0,0,0,.75) '+mix(inner,outer,.42)+'px,transparent '+outer+'px)'"}},
  {id:'visibility',idl:'visibility',css:'visibility',requested:'visible',alternate:'hidden',external:'hidden',competing:'hidden',productionForm:true,
    producer:{file:'photos49.js',text:"set(g.node,'visibility',g.used?'visible':'hidden');"}},
  {id:'opacity-noncanonical-control',idl:'opacity',css:'opacity',requested:'0.500',alternate:'1.000',external:'0.25',competing:'0.25',productionForm:false,
    note:"Required extra API-level control. Production opacity uses String(number), so numeric 0.5 produces '0.5', not '0.500'. This is not a recorded production opacity request.",
    producer:{file:'photos49.js',text:"set(g.node,'opacity',String(options.opacity??1));"}}
];
export const scenarios=[
  'repeat-and-change',
  'external-different',
  'external-remove',
  'external-css-text-different',
  'priority-only',
  'priority-only-with-competing-rule',
  'external-different-important',
  'external-css-text-same-important'
];
export const cases=families.flatMap(family=>scenarios.map(scenario=>({id:family.id+'--'+scenario,kind:'semantic',family,scenario}))).concat([
  {id:'comparator-positive-value',kind:'positive-control',family:families.find(f=>f.id==='opacity-production'),scenario:'positive-value',expectedFields:['serialized','idlSerialized','computed']},
  {id:'comparator-positive-priority',kind:'positive-control',family:families.find(f=>f.id==='opacity-production'),scenario:'positive-priority',expectedFields:['priority']}
]);

export function validateCases(input=cases){
  const issues=[];
  if(input.length!==66)issues.push('expected-fixed-66-cases');
  if(new Set(input.map(c=>c.id)).size!==input.length)issues.push('duplicate-case-id');
  const semantic=input.filter(c=>c.kind==='semantic');
  if(semantic.length!==64)issues.push('expected-64-semantic-cases');
  for(const family of families)for(const scenario of scenarios){
    if(semantic.filter(c=>c.family?.id===family.id&&c.scenario===scenario).length!==1)issues.push(family.id+':'+scenario+':missing-or-duplicate');
  }
  if(input.filter(c=>c.kind==='positive-control').length!==2)issues.push('missing-positive-controls');
  return issues;
}
