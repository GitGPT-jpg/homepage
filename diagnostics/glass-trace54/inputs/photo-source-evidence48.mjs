import assert from 'node:assert/strict';

const originalAndesSizes=[[4096,2305],[4096,1691],[4096,1690],[3396,1698]];
const matchesAndes=(source,index)=>source.src.endsWith('/andes-p'+index+'-hd.webp')&&
  source.width===originalAndesSizes[index][0]&&source.height===originalAndesSizes[index][1];
const positiveSource=(record,source)=>record.groupOpacityPositive===true&&source.eligible===true;
const photoSource=(record,source)=>positiveSource(record,source)&&source.mode!=='mist';
const outcomeSchema='photo-draw-outcomes-v1-empty-array48';
const outcomeCapacity=16384;
const count=value=>Number.isSafeInteger(value)&&value>=0;
const serial=value=>Number.isSafeInteger(value)&&value>0;
const filmTime=value=>Number.isFinite(value)&&value>=0;
const strictFalse=value=>value?.type==='boolean'&&value.encoding==='literal'&&value.value===false;
function encodedFalsy(value){
  if(!value||typeof value!=='object')return false;
  if(value.type==='undefined')return value.encoding==='undefined'&&!Object.hasOwn(value,'value');
  if(value.type==='number'&&value.encoding==='NaN')return !Object.hasOwn(value,'value');
  if(value.type==='number'&&value.encoding==='negative-zero')return value.value===0;
  if(value.type==='bigint'&&value.encoding==='bigint-decimal')return value.value==='0';
  if(value.encoding!=='literal')return false;
  return value.type==='boolean'&&value.value===false||value.type==='string'&&value.value===''||
    value.type==='number'&&value.value===0||value.type==='object'&&value.value===null;
}
function knownGroup(event){
  const provenance=event.groupProvenance,input=provenance?.input;
  if(provenance?.resolution!=='options.key || scene'||typeof event.group!=='string'||!event.group)return false;
  if(input?.type==='string'&&input.encoding==='literal'&&typeof input.value==='string'&&input.value.length>0)return event.group===input.value;
  return event.group==='scene'&&encodedFalsy(input);
}

// This is structural evidence validation, not a claim that arbitrary supplied
// JSON is cryptographically trustworthy. The browser runner also freezes the
// observer/source hashes. Never infer empty calls from an older aggregate log.
export function describeDrawOutcomeAccounting(observed){
  const schema=observed?.failureEventSchema||null;
  const hasNewOutcomeFields=observed&&['failureEventCapacity','emptyFalseDrawCalls','unresolvedFalseDrawCalls','failureEventsDropped','photoInstances'].some(key=>Object.hasOwn(observed,key));
  if(schema!==outcomeSchema&&(schema!==null||hasNewOutcomeFields||observed?.version==='photo-submission-v3-empty-array-outcomes-proposal48'))return {
    schema,mode:'unrecognized-outcome-schema',valid:false,sourceQualificationAllowed:false,issues:['unknown-or-missing-outcome-schema']
  };
  if(schema!==outcomeSchema)return {
    schema,mode:'legacy-no-empty-inference',valid:observed?.falseDrawCalls===0&&observed?.thrownDrawCalls===0,
    sourceQualificationAllowed:observed?.falseDrawCalls===0&&observed?.thrownDrawCalls===0,
    emptyFalseDrawCalls:null,unresolvedFalseDrawCalls:observed?.falseDrawCalls??null,
    issues:observed?.falseDrawCalls===0&&observed?.thrownDrawCalls===0?[]:['legacy-outcomes-must-all-be-zero']
  };
  const issues=[];
  const require=(condition,issue)=>{if(!condition&&!issues.includes(issue))issues.push(issue);};
  const events=Array.isArray(observed.failures)?observed.failures:[];
  const instances=Array.isArray(observed.photoInstances)?observed.photoInstances:[];
  const frames=Array.isArray(observed.frameObserverCosts)?observed.frameObserverCosts:[];
  for(const field of ['falseDrawCalls','emptyFalseDrawCalls','unresolvedFalseDrawCalls','thrownDrawCalls','failureEventsDropped','renderCalls'])require(count(observed[field]),'invalid-'+field);
  require(observed.failureEventCapacity===outcomeCapacity,'wrong-fixed-event-capacity');
  require(observed.failureEventsDropped===0&&!observed.truncated,'missing-or-truncated-events');
  require(observed.falseDrawCalls===observed.emptyFalseDrawCalls+observed.unresolvedFalseDrawCalls,'false-classification-count-mismatch');
  require(Array.isArray(observed.failures)&&events.length===observed.falseDrawCalls+observed.thrownDrawCalls&&events.length<=outcomeCapacity,'outcome-event-count-mismatch');
  require(Array.isArray(observed.frameObserverCosts)&&frames.length===observed.renderCalls,'frame-ledger-count-mismatch');
  const frameMap=new Map();
  for(const frame of frames){
    require(serial(frame?.serial)&&frame.serial<=observed.renderCalls&&filmTime(frame.t)&&Number.isFinite(frame.observerHostMs)&&frame.observerHostMs>=0,'invalid-frame-provenance');
    require(!frameMap.has(frame?.serial),'duplicate-frame-serial');frameMap.set(frame?.serial,frame);
  }
  const instanceMap=new Map();
  require(Array.isArray(observed.photoInstances)&&instances.length>0,'missing-instance-provenance');
  for(const instance of instances){
    require(serial(instance?.id)&&instance.origin==='ZTPhotos.create','invalid-instance-provenance');
    require(!instanceMap.has(instance?.id),'duplicate-instance-id');instanceMap.set(instance?.id,instance);
    require(instance?.createdAtRenderSerial===null&&instance.createdAtT===null||
      serial(instance?.createdAtRenderSerial)&&frameMap.get(instance.createdAtRenderSerial)?.t===instance.createdAtT,'invalid-instance-creation-frame');
  }
  let falsy=0,empty=0,unresolved=0,thrown=0;
  for(let index=0;index<events.length;index++){
    const event=events[index],frame=frameMap.get(event?.renderSerial),instance=instanceMap.get(event?.instance);
    require(event?.eventSerial===index+1,'outcome-serial-gap-or-duplicate');
    require(Boolean(instance)&&Number.isFinite(instance?.width)&&instance.width>0&&Number.isFinite(instance?.height)&&instance.height>0,'unknown-outcome-instance');
    require(serial(event?.renderSerial)&&filmTime(event?.t)&&Boolean(frame)&&event.t===frame.t&&event.beginFrameSerial===event.renderSerial,'unknown-outcome-frame');
    require(knownGroup(event||{}),'unknown-outcome-group');
    require(event?.planesIsArray===true&&count(event.planeCount)&&event.planeType==='object'||
      event?.planesIsArray===false&&event.planeCount===null&&typeof event.planeType==='string','unknown-plane-input');
    if(event?.kind==='draw-returned-false'){
      falsy++;
      require(encodedFalsy(event.originalReturn),'missing-or-nonfalsy-original-return');
      const noOp=strictFalse(event.originalReturn)&&event.planesIsArray===true&&event.planeCount===0;
      require(event.classification===(noOp?'empty-array-no-op':'unresolved'),'wrong-outcome-classification');
      if(noOp)empty++;else unresolved++;
    }else if(event?.kind==='draw-threw'){
      thrown++;require(typeof event.error==='string'&&!Object.hasOwn(event,'originalReturn')&&!Object.hasOwn(event,'classification'),'invalid-thrown-event');
    }else require(false,'unknown-outcome-kind');
  }
  require(falsy===observed.falseDrawCalls&&empty===observed.emptyFalseDrawCalls&&unresolved===observed.unresolvedFalseDrawCalls&&thrown===observed.thrownDrawCalls,'raw-outcome-count-mismatch');
  const valid=issues.length===0;
  return {schema,mode:'individual-original-outcomes',valid,sourceQualificationAllowed:valid&&unresolved===0&&thrown===0,
    emptyFalseDrawCalls:empty,unresolvedFalseDrawCalls:unresolved,thrownDrawCalls:thrown,
    eventCount:events.length,eventCapacity:outcomeCapacity,issues,
    interpretation:'Only recorded strict false returns for actual zero-length Arrays are source-free no-ops. They supply no required source or visible-pixel proof. Nonempty/unknown/falsy alternatives and thrown calls remain unqualified.'};
}

// This summary is about observed original submissions. It deliberately never
// promotes the early preparedScenes snapshot into a playback/source gate.
export function describePhotoSourceEvidence(observed,preparedScenes=[]){
  const records=observed?.records||[];
  const andes=records.filter(record=>record.group==='andes'||record.group==='ridge-crest');
  const submittedAndes=andes.flatMap(record=>record.sources.filter(source=>photoSource(record,source)));
  const originalAndes=submittedAndes.filter(source=>originalAndesSizes.some((_,index)=>matchesAndes(source,index)));
  const positiveSources=records.flatMap(record=>record.sources.filter(source=>photoSource(record,source)));
  const drawOutcomeAccounting=describeDrawOutcomeAccounting(observed);
  const sourceEvidenceComplete=Boolean(observed?.observationComplete&&observed.renderCalls>0&&observed.endFrameCalls>0&&
    observed.successfulDrawCalls>0&&drawOutcomeAccounting.sourceQualificationAllowed&&observed.thrownDrawCalls===0&&
    observed.unknownViewportCalls===0&&observed.observerErrorCount===0&&!observed.truncated&&records.length>0);
  return {
    sourceEvidenceComplete,
    drawOutcomeAccounting,
    evidence:'Successful original draw calls followed by successful original endFrame, with positive group/plane opacity and original viewport eligibility; not visible-pixel proof',
    fullFilmAcceptance:false,visiblePixelAcceptance:false,physicalGpuFpsAcceptance:false,
    observedPositiveSourceSet:[...new Map(positiveSources.map(source=>[source.src+'|'+source.width+'x'+source.height,{src:source.src,width:source.width,height:source.height}])).values()].sort((a,b)=>a.src.localeCompare(b.src)),
    andesSourceChanges:andes,
    completeOriginalAndesSubmissions:sourceEvidenceComplete&&originalAndes.length>0&&
      submittedAndes.length===originalAndes.length&&originalAndesSizes.every((_,index)=>originalAndes.some(source=>matchesAndes(source,index))),
    templeHeroSubmittedPositive:sourceEvidenceComplete&&positiveSources.some(source=>source.src.endsWith('/beijing-hero-cinema.webp')&&source.width===5887&&source.height===3790),
    santiagoCinemaSubmittedPositive:sourceEvidenceComplete&&positiveSources.some(source=>source.src.endsWith('/santiago-cinema.webp')&&source.width===3898&&source.height===2041),
    preparedScenes,
    preparedScenesUse:'Early startup snapshot only, retained as context and never a gate or proof of subsequent frame sources. A flat preflight does not prove a later frame used flat photography.',
    instrumentation:{enabled:Boolean(observed),version:observed?.version||null,observerHostMs:observed?.observerHostMs??null,
      frameObserverCosts:observed?.frameObserverCosts||[],
      interpretation:'Guarded metadata time is a partial observation of overhead, not total observer cost. All recorded film/frame timings include instrumentation and are never corrected by subtraction. All comparison arms must use this same observer.'},
    limitations:[
      'A positive eligible submission may still be hidden by clipping, masking, occlusion, optical fade or GPU readiness; retain the independent first-image source ROI oracles.',
      'Source-set equality alone does not establish equal timing/workload: source transitions, frame coverage, point count, dimensions and source-pixel acceptance still matter.',
      'Missing, truncated, fallback or observer-fault data is incomplete evidence, never proof of successful source presentation.',
      'Historical main and previous candidates keep their actual asset identities; new temple identity is asserted only for the exact candidate.'
    ]
  };
}

export function assertCandidatePhotoSources(evidence){
  assert(evidence?.sourceEvidenceComplete,'Candidate source submission evidence is incomplete; inspect observer errors, fallback and truncation');
  assert(evidence.completeOriginalAndesSubmissions,'All four original native HD Andes sources must be observed in successful positive-opacity movie submissions, including the original ridge split');
  assert(evidence.templeHeroSubmittedPositive,'The original 5887×3790 frontal temple must have a successful positive-opacity movie submission');
  assert(evidence.santiagoCinemaSubmittedPositive,'The original 3898×2041 Santiago photo must have a successful positive-opacity movie submission');
}
