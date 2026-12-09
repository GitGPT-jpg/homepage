// Pure validation of metadata collected only after ordinary screenshots.
import {isDeepStrictEqual} from 'node:util';
const selectedSources=new Map([
  ['assets/atmosphere/hd/andes-p0-hd.webp',[4096,2305]],
  ['assets/atmosphere/hd/andes-p1-hd.webp',[4096,1691]]
]);
const hintKeys=['mode','guardCalls','sourceDeclines','externalDeclines','hintWrites','restoreWrites','ownedNodes','guardErrors','unresolvedRestores'];
const same=(a,b)=>isDeepStrictEqual(a,b);
const finiteArray=(a,n)=>Array.isArray(a)&&a.length===n&&a.every(Number.isFinite);
const rectKeys=['x','y','left','top','right','bottom','width','height'];
function nodeComplete(node){
  return node&&Number.isSafeInteger(node.nodeId)&&node.nodeId>0&&typeof node.tag==='string'&&typeof node.className==='string'&&
    Array.isArray(node.attributes)&&node.attributes.every(a=>Array.isArray(a)&&a.length===2&&a.every(v=>typeof v==='string'))&&
    Array.isArray(node.inline)&&node.inline.every(d=>typeof d.property==='string'&&typeof d.value==='string'&&typeof d.priority==='string')&&
    typeof node.rawCssText==='string'&&node.computed&&typeof node.computed.transform==='string'&&typeof node.computed['will-change']==='string'&&
    node.rect&&rectKeys.every(k=>Number.isFinite(node.rect[k]))&&Number.isSafeInteger(node.childCount)&&node.childCount>=0;
}
export function metadataIssues(metadata,frame,inputs,arm,origin){
  const issues=[],fail=(condition,message)=>{if(!condition)issues.push(message);};
  if(!metadata||typeof metadata!=='object')return ['Metadata is missing'];
  fail(metadata.id===frame.id,'Fixed state ID');fail(metadata.metadataPhase==='after-first-ordinary-native-PNG','First ordinary PNG must precede metadata');
  fail(metadata.query===(arm==='A'?'':'?andesRasterHints=auto'),'Only the exact experimental query differs');
  const v=metadata.viewport||{};
  fail(v.width===1280&&v.height===720&&v.dpr===1&&v.visualWidth===1280&&v.visualHeight===720&&v.visualScale===1,'Actual native 1280x720 DPR1 viewport');
  fail(v.viewportMeta==='width=device-width,initial-scale=1','Native viewport meta');
  for(const name of ['html','body','stage','root'])fail(nodeComplete(metadata[name]),'Complete actual DOM metadata '+name);
  fail(metadata.root?.className==='flight-photo-layer'&&metadata.stage?.className==='opening','Original Photos root and isolated stage');
  fail(metadata.root?.rect?.width===1280&&metadata.root?.rect?.height===720&&metadata.root?.rect?.left===0&&metadata.root?.rect?.top===0,'Original full-viewport Photos root');
  fail(metadata.canvases?.length===1&&metadata.canvases[0].width===1280&&metadata.canvases[0].height===720,'Only original transparent stage canvas at native backing');
  fail(metadata.canvases?.every(nodeComplete),'Complete original stage canvas metadata');
  fail(same(metadata.drawOutcomes,frame.draws.map(d=>d.returned)),'Original ordered draw return values');
  fail(metadata.sources?.length===inputs.browserAssets.length,'Complete original source list');
  for(const asset of inputs.browserAssets){
    const rows=metadata.sources?.filter(s=>s.src===asset.src)||[],url=new URL(asset.src,origin+'/').href;
    fail(rows.length===1,'Unique source '+asset.src);if(rows.length!==1)continue;
    const s=rows[0];fail(s.srcAttribute===asset.src&&s.absoluteSrc===url&&s.currentSrc===url&&s.srcset===null,'Unambiguous original source URL '+asset.src);
    fail(s.complete===true&&s.naturalWidth===asset.width&&s.naturalHeight===asset.height,'Original native source dimensions '+asset.src);
    fail(s.expectedSha256===asset.sha256,'Original served-byte manifest mapping '+asset.src);
  }
  const active=new Map(frame.draws.filter(d=>d.returned).map(d=>[d.options.key||'scene',d]));
  const frameIndex=inputs.frames.findIndex(f=>f.id===frame.id),keys=inputs.originalWarmCalls.map(w=>w.key);
  for(const previous of inputs.frames.slice(0,frameIndex+1))for(const draw of previous.draws)if(draw.returned&&!keys.includes(draw.options.key||'scene'))keys.push(draw.options.key||'scene');
  fail(same(metadata.groups?.map(g=>g.key),keys),'Complete original persistent group order/history');
  fail(metadata.root?.childCount===metadata.groups?.length,'No extra or missing photo group');
  let selected=0;
  for(const group of metadata.groups||[]){
    fail(nodeComplete(group),'Complete group DOM metadata '+group.key);
    fail(group.childCount===group.planes?.length,'Complete group plane DOM list '+group.key);
    fail(group.key===group.scene,'Original group key/scene agreement');
    fail(group.active===String(active.has(group.key)),'Original active-group state '+group.key);
    const expected=active.get(group.key);
    if(expected)fail(group.planes?.length===expected.planes.length,'Original plane count '+group.key);
    for(let i=0;i<(group.planes||[]).length;i++){
      const p=group.planes[i],src=p.srcAttribute,asset=inputs.browserAssets.find(a=>a.src===src),url=asset?new URL(asset.src,origin+'/').href:null;
      fail(nodeComplete(p),'Complete clone DOM metadata '+group.key+'/'+i);
      fail(Boolean(asset),'Unchanged known clone '+group.key+'/'+i);if(!asset)continue;
      fail(p.complete===true&&p.naturalWidth===asset.width&&p.naturalHeight===asset.height,'Clone has original native dimensions '+group.key+'/'+src);
      fail(p.src===url&&p.currentSrc===url&&p.srcset===null,'Clone source identity '+group.key+'/'+src);
      fail(p.decoding==='sync','Original atomic visible-clone decode route '+group.key+'/'+src);
      if(expected)fail(src===expected.planes[i]?.src,'Original ordered plane source '+group.key+'/'+i);
      fail(finiteArray(p.matrix4x4,16)&&finiteArray(p.sourceToViewportAffine,6)&&finiteArray(p.sourceToDeviceAffine,6),'Finite actual full affine metadata '+group.key+'/'+src);
      fail(p.affineConditions&&Object.keys(p.affineConditions).length===6&&Object.values(p.affineConditions).every(v=>v===true),'Validated actual CSS source-affine assumptions '+group.key+'/'+src);
      const target=group.key==='andes'&&selectedSources.has(src),inline=p.inline?.find(s=>s.property==='will-change');
      if(target){
        selected++;const dimensions=selectedSources.get(src);
        fail(p.naturalWidth===dimensions[0]&&p.naturalHeight===dimensions[1],'Selected original p0/p1 native identity');
        fail(arm==='A'?inline===undefined:inline?.value==='auto'&&inline?.priority==='','Actual selected hint '+arm+'/'+src);
        fail(p.computed?.['will-change']===(arm==='A'?'transform':'auto'),'Computed selected hint '+arm+'/'+src);
      }else{
        fail(inline===undefined,'No inline hint on unselected '+group.key+'/'+src);
        fail(p.computed?.['will-change']==='transform','Original unselected will-change '+group.key+'/'+src);
      }
    }
  }
  for(const key of active.keys())fail(metadata.groups?.some(g=>g.key===key),'Every active original group exists '+key);
  fail(selected===2,'Exactly the original Andes p0/p1 clones selected, including hidden/reentry states');
  const hints=metadata.diagnostics?.andesRasterHints;
  if(arm==='A')fail(hints===undefined,'Default original diagnostic shape');
  else{
    fail(hints&&same(Object.keys(hints).sort(),hintKeys.slice().sort()),'Only declared diagnostic hint counters');
    if(hints){
      fail(hints.mode==='auto'&&hints.ownedNodes===2&&hints.hintWrites===2&&hints.restoreWrites===0&&hints.guardErrors===0&&hints.unresolvedRestores===0,'Actual ownership, exactly two initial hints, no guard/restore failure');
      for(const k of hintKeys.filter(k=>k!=='mode'))fail(Number.isSafeInteger(hints[k])&&hints[k]>=0,'Finite nonnegative hint counter '+k);
      fail(hints.guardCalls>0,'Hint guard actually executed');
    }
  }
  return issues;
}
function comparable(value,selected=false){
  if(Array.isArray(value))return value.map(v=>comparable(v));
  if(!value||typeof value!=='object')return value;
  const out={};
  for(const [key,v] of Object.entries(value)){
    if(key==='rawCssText'||key==='query'||key==='andesRasterHints')continue;
    // Raw CSS text is retained in evidence; its complete ordered declarations
    // are compared instead, allowing exactly one validated added declaration.
    if(key==='inline'&&selected){out[key]=v.filter(d=>d.property!=='will-change').map(d=>({...d}));continue;}
    if(key==='computed'&&selected){const copy={...v};delete copy['will-change'];out[key]=copy;continue;}
    if(key==='groups'){
      out[key]=v.map(g=>({...comparable(Object.fromEntries(Object.entries(g).filter(([k])=>k!=='planes'))),
        planes:g.planes.map(p=>comparable(p,g.key==='andes'&&selectedSources.has(p.srcAttribute)))}));continue;
    }
    out[key]=comparable(v);
  }
  return out;
}
export function affinePair(a,b){
  if(!finiteArray(a,6)||!finiteArray(b,6))return {qualified:false,maxSourceCoordinateError:null,error:'Missing/nonfinite source affine'};
  const determinant=a[0]*a[3]-a[1]*a[2];
  if(!Number.isFinite(determinant)||determinant===0)return {qualified:false,maxSourceCoordinateError:null,error:'Original source affine is singular/nonfinite'};
  const coefficientDeltas=b.map((v,i)=>v-a[i]);
  return {qualified:coefficientDeltas.every(v=>v===0),coefficientDeltas,maxSourceCoordinateError:coefficientDeltas.every(v=>v===0)?0:null,
    error:coefficientDeltas.every(v=>v===0)?null:'Nonzero actual affine difference; zero-source-error gate failed'};
}
export function metadataPair(a,b){
  const issues=[],affines=[];
  if(!same(comparable(a),comparable(b)))issues.push('DOM/source/style/geometry differs beyond the two validated hints and their diagnostic counters');
  if(!Array.isArray(a?.groups)||!Array.isArray(b?.groups)||a.groups.length!==b.groups.length)return {qualified:false,issues:[...issues,'Group correspondence missing'],affines};
  for(let g=0;g<a.groups.length;g++){
    const left=a.groups[g],right=b.groups[g];
    if(left.key!==right.key||left.planes.length!==right.planes.length){issues.push('Group/plane correspondence mismatch '+g);continue;}
    for(let p=0;p<left.planes.length;p++){
      const first=left.planes[p],second=right.planes[p],pair=affinePair(first.sourceToDeviceAffine,second.sourceToDeviceAffine);
      affines.push({group:left.key,index:p,src:first.srcAttribute,...pair});if(!pair.qualified)issues.push('Actual source affine differs '+left.key+'/'+p);
    }
  }
  return {qualified:issues.length===0,issues,affines,maxSourceCoordinateError:affines.length&&affines.every(p=>p.qualified)?0:null,
    reference:'Actual original-A serialized CSS matrices, not unrounded input-camera doubles; original production toFixed serialization remains unchanged.'};
}
export function disposeIssues(value,arm){
  const issues=[],fail=(condition,message)=>{if(!condition)issues.push(message);};
  fail(value?.disposed===true,'Original Photos dispose returned');
  fail(value?.remainingPhotoRoots===0,'Original Photos root removed');
  fail(value?.diagnostics?.activePlanes===0,'Original Photos groups cleared');
  const hints=value?.diagnostics?.andesRasterHints;
  if(arm==='A')fail(hints===undefined,'Original A retains no experimental diagnostics');
  else{
    fail(hints&&same(Object.keys(hints).sort(),hintKeys.slice().sort()),'Complete actual post-dispose hint diagnostics');
    if(hints){
      fail(hints.mode==='auto','Original enabled experiment remains identified');
      for(const key of hintKeys.filter(k=>k!=='mode'))fail(Number.isSafeInteger(hints[key])&&hints[key]>=0,'Finite actual post-dispose '+key);
      for(const key of ['guardErrors','unresolvedRestores','ownedNodes'])fail(hints[key]===0,'Post-dispose '+key+' must be exactly zero');
    }
  }
  return issues;
}
