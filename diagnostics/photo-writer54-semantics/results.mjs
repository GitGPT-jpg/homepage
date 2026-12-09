// Pure completeness/qualification reduction, shared with the runner tests.
export function summarizeCases(expected,observed){
  const issues=[];
  if(observed.length!==expected.length)issues.push('incomplete-case-count');
  if(new Set(observed.map(c=>c.id)).size!==observed.length)issues.push('duplicate-observed-case');
  for(let i=0;i<expected.length;i++){
    const want=expected[i],got=observed[i];
    if(!got||got.id!==want.id||got.kind!==want.kind||got.scenario!==want.scenario||got.family!==want.family.id)issues.push(want.id+':missing-or-order-identity-mismatch');
    if(got?.qualified!==true)issues.push(want.id+':unqualified-observation');
    if(want.kind==='positive-control'){
      const actualFields=got?.differences?.at(-1)?.differences?.map(d=>d.field);
      if(got?.positiveControlPassed!==true||JSON.stringify(actualFields)!==JSON.stringify(want.expectedFields))issues.push(want.id+':positive-control-failed');
    }
    if(want.kind==='semantic'&&typeof got?.equivalent!=='boolean')issues.push(want.id+':missing-equivalence-result');
    if(got?.equivalent===true&&got?.differences?.length)issues.push(want.id+':contradictory-equivalence');
    if(want.kind==='semantic'&&got?.equivalent===false&&!got?.differences?.length)issues.push(want.id+':missing-counterexample-evidence');
  }
  const counterexamples=observed.filter(c=>c.kind==='semantic'&&Array.isArray(c.differences)&&c.differences.length).map(c=>({id:c.id,family:c.family,property:c.property,productionForm:c.productionForm,qualified:c.qualified,
    differences:c.differences}));
  const qualified=issues.length===0;
  return {expectedCases:expected.length,observedCases:observed.length,issues,qualified,
    semanticEquivalencePassed:qualified&&observed.filter(c=>c.kind==='semantic').every(c=>c.equivalent===true),
    counterexampleCount:counterexamples.length,counterexamples};
}
