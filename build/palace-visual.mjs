// Independent native-DPR Forbidden City visual acceptance. No production edits,
// performance claim, source repair before screenshots, or automatic retries.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createServer} from 'node:http';
import {createReadStream,existsSync,mkdirSync,readFileSync,statSync,writeFileSync} from 'node:fs';
import {extname,resolve,sep} from 'node:path';
import {fileURLToPath} from 'node:url';
import {execFileSync,spawnSync} from 'node:child_process';
import {closeFlightTrial} from './flight-trial-close.mjs';

const sha256=bytes=>createHash('sha256').update(bytes).digest('hex');
export const PALACE_VISUAL_POLICY=Object.freeze({
  version:'palace58-native-visual-v2-height-budget',
  devices:[{name:'desktop',width:1440,height:900,dpr:2,key:'wide'},{name:'mobile',width:390,height:844,dpr:3,key:'axis'},
    {name:'desktop-compact',width:1280,height:720,dpr:1,key:'wide',fillPolicy:'height-budget-v1'},
    {name:'mobile-landscape',width:844,height:390,dpr:3,key:'wide',fillPolicy:'height-budget-v1'}],
  states:[{t:17.5,kind:'transition-earth'},{t:17.8,kind:'transition-photo'},{t:18.08,kind:'transition-photo'},
    {t:19.5,kind:'tableau'},{t:20.3,kind:'tableau'},{t:20.8,kind:'tableau'},
    {t:21.86,kind:'transition-photo'},{t:22.1,kind:'transition-photo'},{t:22.42,kind:'transition-earth'},{t:22.96,kind:'transition-earth'}],
  thresholds:{meanRgbDeltaExclusive:18,luminanceRatioMinExclusive:.86,luminanceRatioMaxExclusive:1.15,
    edgeRetentionMinExclusive:.70,sourceEdgeToleranceCss:.5,aspectErrorExclusive:.003,subjectMinimumNativePixels:180,
    photoMinimumViewportWidth:.97,captionGapMaximumViewportHeight:.09,colophonGapMaximumViewportHeight:.04,
    transitionSourceContributionMinExclusive:.5},
  heightLimitedFill:{version:'palace58-complete-source-height-budget-v1',deviceNames:['desktop-compact','mobile-landscape'],
    maximumSourceWidthFraction:.99,maximumSourceHeightFraction:.69,verticalFreeSpaceBias:.57,marginCss:12,pointerFraction:.004,revealTravelCss:16,
    titleViewBoxSize:[1917.333,1073.238],titleLineHeight:1.1,
    titleDesktop:{min:48,width:.07,height:.09,max:88},titleMobile:{min:38,width:.15,height:.074,max:74},
    englishDesktop:{min:18,width:.0165,max:28,lineHeight:1.38,letterSpacing:.19},englishMobile:{min:13,width:.039,max:18,lineHeight:1.45,letterSpacing:.115},
    englishAdvanceUpperBoundEm:1,englishWords:['BEIJING','·','FORBIDDEN','CITY'],captionWidthFraction:.9,
    ruleHeightCss:1,ruleMarginBottomCss:8,stackEnglishPaddingCss:8,columnGap:{min:16,width:.02,max:24},rowMaximumHeight:500,rowMinimumAspect:1,
    captionGap:{min:14,height:.018,max:20},noteGapCss:14,noteDesktop:{min:13,width:.0115,max:19},noteMobile:{min:12,height:.0185,max:17},noteLineHeight:1.65,secondaryNoteScale:.84,
    opticalPush:{startScale:.965,scaleDelta:.035,earlyFraction:.86,earlyStart:17.52,earlyEnd:18.08,lateStart:18.08,lateEnd:21.86},
    computedStyleToleranceCss:.01,
    meaning:'Additional short viewports must fill the independently calculated safe complete-source box at the original optical progress, with actual original-size text and exact pointer/reveal reserves. The original two devices retain the unchanged97% viewport-width requirement.'},
  title:{text:'北京',english:'BEIJING · FORBIDDEN CITY',path:'assets/atmosphere/title-art/beijing.svg',
    sha256:'fd63a43f7aded311991ffd3cf0bb1e3b274724e7aa462423ce60d068aac57231',notes:['故宫 · 中轴宫阙','山海共此一束光']},
  sources:{
    wide:{id:'beijing-palace-wide',path:'assets/atmosphere/hd/beijing-palace-wide.jpg',
      sha256:'b708b99654fc71ac405b256c60e2431c64ecce029e7b118a06be62992adadf23',raw:[7273,2937],display:[7273,2937],orientation:1,
      protection:[0,.265,1,.80],core:[.25,.32,.72,.67],
      environment:[{name:'left-palace-group',bounds:[.02,.32,.23,.56]},{name:'right-palace-group',bounds:[.76,.32,.98,.56]},{name:'courtyard',bounds:[.42,.63,.58,.80]}]},
    axis:{id:'beijing-palace-axis',path:'assets/atmosphere/hd/beijing-palace-axis.jpg',
      sha256:'54693884db93cbdee59c0567a0fad9f4f42ccdd9731232d94f8261e105eac6f8',raw:[4000,3000],display:[3000,4000],orientation:6,
      protection:[0,.05,1,.995],core:[.17,.17,.92,.60],
      environment:[{name:'upper-axis',bounds:[.31,.07,.70,.28]},{name:'courtyard',bounds:[.23,.60,.80,.76]},{name:'foreground-gate',bounds:[.18,.79,.90,.97]}]}
  },
  weather:[{city:'beijing',lat:39.915888888889,lon:116.39066666667,timezone:'Asia/Shanghai'},
    {city:'santiago',lat:-33.417,lon:-70.607,timezone:'America/Santiago'}],
  roiProvenance:'Root inspected full-composition derivatives and one native 1000x700 original crop per source. Bounds were fixed before browser execution; they must not change to make a failure pass.',
  geometryChange:'The original desktop1440x900 and mobile390x844 sources must still use >=97% viewport width at tableau times. Added1280x720 and844x390 cases use the separately frozen whole-source height budget; no arbitrary lower width percentage. Other original photographic thresholds and fixed ROIs are retained.',
  limitations:['Mobile is the complete original axial photograph; east/west outer palace wings are absent from its source.',
    'Distant small snow may cross protected architecture under the original weather design; medium/near snow and warm light must remain outside.',
    'A finite sequence of actual transition PNGs does not qualify continuous full playback, physical GPU performance, or human artistic acceptance.']
});

export function palaceWeatherIssues(requests,policy=PALACE_VISUAL_POLICY){
  const issues=[],seen=new Set();
  for(const value of requests){
    try{const url=new URL(value),lat=Number(url.searchParams.get('latitude')),lon=Number(url.searchParams.get('longitude'));
      const place=policy.weather.find(x=>url.searchParams.has('latitude')&&url.searchParams.has('longitude')&&lat===x.lat&&lon===x.lon&&url.searchParams.get('timezone')===x.timezone);
      if(url.protocol!=='https:'||url.hostname!=='api.open-meteo.com'||!place)issues.push('weather-request-not-fixed-palace-or-santiago-coordinate-and-timezone');
      else seen.add(place.city);
    }catch{issues.push('invalid-weather-request-url');}
  }
  for(const city of policy.weather)if(!seen.has(city.city))issues.push('missing-fixed-weather-request-'+city.city);
  return issues;
}

const finiteRect=r=>r&&['left','top','right','bottom','width','height'].every(k=>Number.isFinite(r[k]))&&r.width>0&&r.height>0;
const overlap=(a,b)=>Math.max(0,Math.min(a.right,b.right)-Math.max(a.left,b.left))*Math.max(0,Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top));
const near=(a,b,e=1e-6)=>Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a-b)<=e;
export function palaceHeightLimitedBudget(info,device,state,policy=PALACE_VISUAL_POLICY){
  const rules=policy.heightLimitedFill,issues=[],need=(ok,label)=>{if(!ok)issues.push(label);},type=info?.typography;
  if(device.fillPolicy!=='height-budget-v1')return {applicable:false,issues:[]};
  need(rules?.version==='palace58-complete-source-height-budget-v1'&&Array.isArray(rules.deviceNames)&&rules.deviceNames.includes(device.name),'height-fill-policy-unknown');
  if(!rules||!type)return {applicable:true,issues:[...issues,'height-fill-actual-typography-missing']};
  const w=device.width,h=device.height,mobile=w<=600,row=h<=rules.rowMaximumHeight&&w/h>=rules.rowMinimumAspect;
  const cap=(value,limits)=>Math.max(limits.min,Math.min(limits.max,value)),nearStyle=(value,expected)=>near(value,expected,rules.computedStyleToleranceCss);
  const titleRule=mobile?rules.titleMobile:rules.titleDesktop,englishRule=mobile?rules.englishMobile:rules.englishDesktop,noteRule=mobile?rules.noteMobile:rules.noteDesktop;
  const titleSize=cap(Math.min(w*titleRule.width,h*titleRule.height),titleRule),englishSize=cap(w*englishRule.width,englishRule),noteSize=cap(mobile?h*noteRule.height:w*noteRule.width,noteRule);
  for(const [key,expected]of [['titleSize',titleSize],['titleLineHeight',titleSize*rules.titleLineHeight],['englishSize',englishSize],['englishLineHeight',englishSize*englishRule.lineHeight],['englishLetterSpacing',englishSize*englishRule.letterSpacing],
    ['englishPaddingTop',row?0:rules.stackEnglishPaddingCss],['ruleHeight',rules.ruleHeightCss],['ruleMarginBottom',rules.ruleMarginBottomCss],['noteSize',noteSize],['noteLineHeight',noteSize*rules.noteLineHeight],['secondaryNoteSize',noteSize*rules.secondaryNoteScale],['secondaryNoteLineHeight',noteSize*rules.secondaryNoteScale*rules.noteLineHeight]])need(nearStyle(type[key],expected),'height-fill-original-typography:'+key);
  need(near(info.englishSize,type.englishSize,rules.computedStyleToleranceCss)&&type.englishSize>=(mobile?13:18),'height-fill-english-size-missing-or-reduced');
  need(type.captionDisplay===(row?'grid':'block'),'height-fill-caption-layout-mode');
  const columnGap=cap(w*rules.columnGap.width,rules.columnGap);if(row)need(nearStyle(type.columnGap,columnGap)&&near(info.caption?.width,w*rules.captionWidthFraction,.5),'height-fill-actual-columns');
  need(Number.isFinite(type.revealOffset)&&type.revealOffset===0,'height-fill-tableau-reveal-not-settled');
  const observedNumbers=['titleSize','titleLineHeight','englishSize','englishLineHeight','englishLetterSpacing','englishPaddingTop','ruleHeight','ruleMarginBottom','noteSize','noteLineHeight','secondaryNoteSize','secondaryNoteLineHeight'];
  if(observedNumbers.some(key=>!Number.isFinite(type[key])||type[key]<0))return {applicable:true,issues:[...issues,'height-fill-actual-typography-nonfinite']};
  const titleHeight=type.titleSize*rules.titleLineHeight,titleWidth=titleHeight*rules.titleViewBoxSize[0]/rules.titleViewBoxSize[1],captionWidth=w*rules.captionWidthFraction;
  const englishWidth=row?captionWidth-titleWidth-columnGap:captionWidth,advance=type.englishSize*rules.englishAdvanceUpperBoundEm+type.englishLetterSpacing;
  if(!(englishWidth>0&&advance>0))return {applicable:true,issues:[...issues,'height-fill-english-column-invalid']};
  let lineWidth=0,englishLines=1;for(const word of rules.englishWords){const width=word.length*advance,gap=lineWidth?advance:0;if(lineWidth&&lineWidth+gap+width>englishWidth){englishLines++;lineWidth=0;}if(width>englishWidth){const lines=Math.ceil(width/englishWidth);englishLines+=lines-1;lineWidth=width-(lines-1)*englishWidth;}else lineWidth+=(lineWidth?advance:0)+width;}
  const englishHeight=englishLines*type.englishLineHeight,captionHeight=type.ruleHeight+type.ruleMarginBottom+(row?Math.max(titleHeight,englishHeight):titleHeight+type.englishPaddingTop+englishHeight);
  const noteHeight=type.noteLineHeight+type.secondaryNoteLineHeight,captionGap=cap(h*rules.captionGap.height,rules.captionGap),lookTravel=h*rules.pointerFraction;
  const top=rules.marginCss+captionHeight+captionGap,bottom=rules.marginCss+rules.noteGapCss+noteHeight+rules.revealTravelCss,availableHeight=h-top-bottom-2*lookTravel;
  const source=policy.sources[device.key],[iw,ih]=source.display;
  const smooth=(start,end,t)=>{const u=Math.max(0,Math.min(1,(t-start)/(end-start)));return u*u*(3-2*u);},push=rules.opticalPush;
  const progress=push.earlyFraction*smooth(push.earlyStart,push.earlyEnd,state.t)+(1-push.earlyFraction)*smooth(push.lateStart,push.lateEnd,state.t);
  const scale=Math.min(w*rules.maximumSourceWidthFraction/iw,h*rules.maximumSourceHeightFraction/ih,availableHeight/ih)*(push.startScale+push.scaleDelta*progress);
  const expectedWidth=iw*scale,expectedHeight=ih*scale,centerY=Math.max(top+lookTravel,Math.min(h-expectedHeight-bottom-lookTravel,(h-expectedHeight)*rules.verticalFreeSpaceBias)),p=info.photoRect,e=policy.thresholds.sourceEdgeToleranceCss;
  need(availableHeight>0&&expectedWidth>0&&expectedHeight>0,'height-fill-no-complete-source-space');
  need(near(p?.width,expectedWidth,e)&&near(p?.height,expectedHeight,e),'photo-does-not-fill-frozen-height-budget');
  need(Number.isFinite(p?.top)&&p.top>=centerY-lookTravel-e&&p.top<=centerY+lookTravel+e,'height-fill-pointer-safe-position');
  need(finiteRect(info.caption)&&info.caption.height<=captionHeight+e&&info.caption.top>=rules.marginCss-e,'height-fill-caption-budget');
  need(finiteRect(info.note)&&info.note.height<=noteHeight+e&&info.note.bottom+rules.revealTravelCss<=h-rules.marginCss+e,'height-fill-colophon-reveal-budget');
  need(near(info.art?.rect?.height,titleHeight,e)&&near(info.art?.rect?.width,titleWidth,e),'height-fill-actual-yuwei-size');
  for(const [label,rect]of [['caption',info.caption],['title-art',info.art?.rect],['english',info.englishRect]])need(finiteRect(rect)&&finiteRect(p)&&overlap(rect,p)===0,'height-fill-complete-photo-overlap:'+label);
  return {applicable:true,issues,row,englishLines,captionHeight,noteHeight,availableHeight,expectedWidth,expectedHeight,centerY,lookTravel,top,bottom,
    policyMeaning:'Complete original source fitted at the unchanged optical progress to actual original-size type and frozen pointer/reveal safety budgets; not a relaxed viewport-width percentage.'};
}
export function palaceGeometryIssues(info,device,state,policy=PALACE_VISUAL_POLICY){
  const issues=[],need=(ok,why)=>{if(!ok)issues.push(why);},source=policy.sources[device.key],p=info?.photoRect,s=info?.protectedRect;
  need(info?.afterFirstPNG===true,'metadata-not-after-first-native-png');
  need(info?.viewport?.width===device.width&&info?.viewport?.height===device.height&&info?.viewport?.dpr===device.dpr,'non-native-viewport');
  need(info?.stage?.width===device.width*device.dpr&&info?.stage?.height===device.height*device.dpr,'non-native-stage-backing');
  need(near(info?.stage?.rect?.width,device.width,.5)&&near(info?.stage?.rect?.height,device.height,.5),'stage-css-size');
  need(info?.stage?.connected===true&&info?.stage?.hidden===false&&info?.stage?.visibility==='visible'&&info?.stage?.display!=='none'&&info?.stage?.opacity===1,'stage-not-visible');
  need(near(info?.filmTime,state.t,.001),'wrong-film-time');
  need(info?.scene==='palace','default-palace-scene-not-selected');
  if(state.kind==='transition-earth')return issues;
  need(info?.palace===true&&info?.group?.active==='true'&&info?.group?.palacePanorama===device.key,'palace-photo-group-not-active');
  need(info?.photo?.pathname==='/'+source.path&&info?.photo?.currentPathname==='/'+source.path&&info?.photo?.sameOrigin===true&&info?.photo?.complete===true&&info?.photo?.srcset==='','wrong-original-photo');
  need(info?.photo?.naturalWidth===source.display[0]&&info?.photo?.naturalHeight===source.display[1],'browser-exif-display-dimensions');
  need(info?.photo?.layoutWidth===source.display[0]&&info?.photo?.layoutHeight===source.display[1],'source-layout-dimensions-reduced');
  need(info?.photo?.orientation==='from-image','browser-source-orientation-not-preserved');
  need(finiteRect(p)&&finiteRect(s),'photo-or-protection-geometry-missing');
  need(JSON.stringify(info?.productionBounds)===JSON.stringify(source.protection),'production-protected-bounds-differ-from-fixed-original-review');
  if(finiteRect(p)&&finiteRect(s)){
    const e=policy.thresholds.sourceEdgeToleranceCss;
    need(p.left>=-e&&p.top>=-e&&p.right<=device.width+e&&p.bottom<=device.height+e,'original-source-edges-cropped');
    need(s.left>=0&&s.top>=0&&s.right<=device.width+e&&s.bottom<=device.height+e,'protected-palace-subject-cropped');
    need(Math.abs(p.width/p.height-source.display[0]/source.display[1])<policy.thresholds.aspectErrorExclusive,'photo-distorted');
    need(s.width*device.dpr>=policy.thresholds.subjectMinimumNativePixels&&s.height*device.dpr>=policy.thresholds.subjectMinimumNativePixels,'protected-architecture-too-small-native');
    if(state.kind==='tableau'&&device.fillPolicy!=='height-budget-v1')need(p.width>=device.width*policy.thresholds.photoMinimumViewportWidth,'photo-does-not-use-available-width');
  }
  need(info?.group?.visibility==='visible'&&info?.group?.opacity===1&&info?.group?.transform==='none'&&info?.group?.mask==='none'&&info?.group?.clip==='none','photo-group-not-original-opaque-presentation');
  need(info?.photo?.opacity===1&&info?.photo?.filter==='none'&&info?.photo?.blend==='normal','photo-plane-styled-away-from-source');
  if(state.kind!=='tableau')return issues;
  issues.push(...palaceHeightLimitedBudget(info,device,state,policy).issues);
  const c=info?.caption,n=info?.note,a=info?.art;
  need(info?.captionScene==='beijing'&&info?.captionShown===true&&info?.captionOpacity===1,'beijing-caption-not-visible');
  need(info?.title===policy.title.text&&info?.english===policy.title.english,'caption-text-differs');
  need(info?.actualArt==='yuwei-art'&&a?.loaded===true&&a?.sameOrigin===true&&a?.pathname==='/'+policy.title.path&&a?.currentPathname==='/'+policy.title.path,'actual-yuwei-art-not-selected');
  need(Number.isFinite(info?.englishSize)&&info.englishSize>=(device.name==='mobile'?13:18),'english-subtitle-reduced');
  need(finiteRect(c)&&finiteRect(n)&&finiteRect(a?.rect),'caption-geometry-missing');
  for(const [label,r]of [['caption',c],['colophon',n],['title-art',a?.rect],['english',info?.englishRect]])
    {need(finiteRect(r)&&r.left>=-.5&&r.right<=device.width+.5&&r.top>=0&&r.bottom<=device.height+.5,label+'-outside-viewport');
      if(finiteRect(r)&&finiteRect(s))need(overlap(r,s)===0,label+'-overlaps-protected-palace');}
  need(info?.noteVisible===true&&JSON.stringify(info?.notes)===JSON.stringify(policy.title.notes),'colophon-missing-or-wrong');
  if(finiteRect(p)&&finiteRect(c)&&finiteRect(n)){
    need(c.bottom<=p.top+.5,'title-must-be-above-complete-photograph');
    need(n.top>=p.bottom,'colophon-must-be-below-complete-photograph');
    need(p.top-c.bottom<=device.height*policy.thresholds.captionGapMaximumViewportHeight,'excessive-title-photo-gap');
    need(n.top-p.bottom<=device.height*policy.thresholds.colophonGapMaximumViewportHeight,'excessive-photo-colophon-gap');
  }
  need(info?.weather?.kind==='snow'&&info?.weather?.live==='true'&&info?.weather?.protected==='true'&&info?.weather?.gradeHidden===true,'protected-snow-weather-not-present');
  need(info?.weather?.text?.includes('写意暖光')&&info?.weather?.text?.includes('Open-Meteo'),'weather-and-poetic-warm-light-disclosure');
  return issues;
}

// Self-contained page functions. Both are called only after screenshot() has
// returned the first ordinary PNG; no source draw/readback occurs beforehand.
export function readPalaceVisual({device,state,source}){
  const bounds=n=>{const r=n?.getBoundingClientRect();return r?{left:r.left,top:r.top,right:r.right,bottom:r.bottom,width:r.width,height:r.height}:null;};
  const path=v=>{try{return new URL(v,location.href).pathname;}catch{return null;}};
  const local=v=>{try{return new URL(v,location.href).origin===location.origin;}catch{return false;}};
  const opening=document.getElementById('opening'),stage=document.querySelector('.flight-stage'),ss=stage?getComputedStyle(stage):null;
  const image=Array.from(document.querySelectorAll('.flight-photo-group[data-active="true"] img')).find(n=>path(n.getAttribute('src'))==='/'+source.path);
  const group=image?.closest('.flight-photo-group'),gs=group?getComputedStyle(group):null,is=image?getComputedStyle(image):null,p=bounds(image);
  const protection=p?{left:p.left+source.protection[0]*p.width,top:p.top+source.protection[1]*p.height,right:p.left+source.protection[2]*p.width,bottom:p.top+source.protection[3]*p.height,width:(source.protection[2]-source.protection[0])*p.width,height:(source.protection[3]-source.protection[1])*p.height}:null;
  const caption=document.querySelector('.flight-caption'),strong=caption?.querySelector('strong'),english=caption?.querySelector('small'),art=caption?.querySelector('.flight-yuwei-art'),note=caption?.querySelector('.flight-panorama-note');
  const cs=caption?getComputedStyle(caption):null,ts=strong?getComputedStyle(strong):null,es=english?getComputedStyle(english):null,ns=note?getComputedStyle(note):null,second=note?.children?.[1],n2s=second?getComputedStyle(second):null,rule=caption?getComputedStyle(caption,'::before'):null;
  const weather=document.querySelector('.flight-beijing-weather:not([hidden])'),grade=weather?.querySelector('.flight-weather-grade');
  return {afterFirstPNG:true,filmTime:Number(document.getElementById('flight-time')?.value),viewport:{width:innerWidth,height:innerHeight,dpr:devicePixelRatio},
    scene:opening?.dataset.beijingScene??null,palace:opening?.dataset.beijingPalace==='true',
    stage:stage?{width:stage.width,height:stage.height,rect:bounds(stage),connected:stage.isConnected,hidden:stage.hidden,visibility:ss.visibility,display:ss.display,opacity:Number(ss.opacity)}:null,
    photo:image?{pathname:path(image.getAttribute('src')),currentPathname:path(image.currentSrc),sameOrigin:local(image.currentSrc)&&local(image.src),complete:image.complete,srcset:image.getAttribute('srcset')||'',naturalWidth:image.naturalWidth,naturalHeight:image.naturalHeight,layoutWidth:parseFloat(image.style.width),layoutHeight:parseFloat(image.style.height),orientation:is.imageOrientation,opacity:Number(is.opacity),filter:is.filter,blend:is.mixBlendMode}:null,
    photoRect:p,protectedRect:protection,productionBounds:window.ZTAtmosphere?.palaceBounds?.[device.key]??null,
    group:group?{active:group.dataset.active,palacePanorama:group.dataset.palacePanorama,visibility:gs.visibility,opacity:Number(gs.opacity),transform:gs.transform,mask:gs.maskImage,clip:gs.clipPath}:null,
    caption:bounds(caption),captionScene:caption?.dataset.scene??null,captionShown:caption?.classList.contains('show')??false,captionOpacity:caption?Number(getComputedStyle(caption).opacity):null,
    title:strong?.textContent??null,english:english?.textContent??null,englishSize:english?parseFloat(getComputedStyle(english).fontSize):null,englishRect:bounds(english),actualArt:strong?.dataset.fontSource??null,
    typography:{titleSize:parseFloat(ts?.fontSize),titleLineHeight:parseFloat(ts?.lineHeight),englishSize:parseFloat(es?.fontSize),englishLineHeight:parseFloat(es?.lineHeight),englishLetterSpacing:parseFloat(es?.letterSpacing),englishPaddingTop:parseFloat(es?.paddingTop),
      ruleHeight:parseFloat(rule?.height),ruleMarginBottom:parseFloat(rule?.marginBottom),noteSize:parseFloat(ns?.fontSize),noteLineHeight:parseFloat(ns?.lineHeight),secondaryNoteSize:parseFloat(n2s?.fontSize),secondaryNoteLineHeight:parseFloat(n2s?.lineHeight),captionDisplay:cs?.display??null,columnGap:parseFloat(cs?.columnGap),revealOffset:parseFloat(cs?.getPropertyValue('--title-offset'))},
    art:art?{loaded:art.complete&&art.naturalWidth>0,pathname:path(art.getAttribute('src')),currentPathname:path(art.currentSrc),sameOrigin:local(art.currentSrc)&&local(art.src),naturalWidth:art.naturalWidth,naturalHeight:art.naturalHeight,rect:bounds(art),filter:getComputedStyle(art).filter}:null,
    note:bounds(note),noteVisible:!!note&&getComputedStyle(note).display!=='none',notes:note?Array.from(note.children,n=>n.textContent):[],
    weather:weather?{kind:weather.dataset.weather,live:weather.dataset.live,artistic:weather.dataset.artistic,protected:weather.dataset.templeProtected,gradeHidden:!!grade&&getComputedStyle(grade).display==='none',text:weather.querySelector('.flight-weather-meta')?.textContent??null}:null,
    requestedState:state};
}

export async function readPalacePixels({encoded,info,source,state}){
  const shot=new Image();shot.src='data:image/png;base64,'+encoded;await shot.decode();
  const make=(w,h)=>{const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;return {canvas,c:canvas.getContext('2d',{willReadFrequently:true})};};
  const png=canvas=>canvas.toDataURL('image/png').split(',')[1];
  const stage=document.querySelector('.flight-stage'),dpr=devicePixelRatio,patches=[];
  const image=Array.from(document.querySelectorAll('.flight-photo-group[data-active="true"] img')).find(n=>new URL(n.src,location.href).pathname==='/'+source.path);
  if(state.kind!=='transition-earth'){
    if(!image||!info.photoRect)throw Error('Original palace source unavailable after first PNG');
    for(const spec of [{name:'core',bounds:source.core,width:180,height:140},...source.environment.map(x=>({...x,width:72,height:52}))]){
      const [l,t,r,b]=spec.bounds,p=info.photoRect,rect={left:p.left+l*p.width,top:p.top+t*p.height,width:(r-l)*p.width,height:(b-t)*p.height};
      const ref=make(spec.width,spec.height),actual=make(spec.width,spec.height),foreground=make(spec.width,spec.height);
      ref.c.drawImage(image,l*image.naturalWidth,t*image.naturalHeight,(r-l)*image.naturalWidth,(b-t)*image.naturalHeight,0,0,spec.width,spec.height);
      foreground.c.drawImage(stage,rect.left*dpr,rect.top*dpr,rect.width*dpr,rect.height*dpr,0,0,spec.width,spec.height);
      const fg=foreground.c.getImageData(0,0,spec.width,spec.height).data;let contribution=0;
      for(let i=3;i<fg.length;i+=4)contribution+=1-fg[i]/255;
      if(state.kind==='transition-photo')ref.c.drawImage(foreground.canvas,0,0);
      actual.c.drawImage(shot,rect.left*dpr,rect.top*dpr,rect.width*dpr,rect.height*dpr,0,0,spec.width,spec.height);
      patches.push({...spec,rect,reference:png(ref.canvas),actual:png(actual.canvas),sourceContribution:contribution/(spec.width*spec.height),referenceKind:state.kind==='tableau'?'unmodified-original':'unmodified-original-plus-actual-stage-after-first-png'});
    }
  }
  let glyph=null;
  if(state.kind==='tableau'){
    const art=document.querySelector('.flight-caption .flight-yuwei-art'),r=info.art?.rect;
    if(!art?.complete||!r)throw Error('Actual YuWei title unavailable after first PNG');
    const width=Math.max(1,Math.round(r.width*dpr)),height=Math.max(1,Math.round(r.height*dpr));
    const ref=make(width,height),mask=make(width,height),actual=make(width,height);
    mask.c.drawImage(art,0,0,width,height);
    ref.c.filter=getComputedStyle(art).filter;ref.c.drawImage(art,0,0,width,height);
    actual.c.drawImage(shot,r.left*dpr,r.top*dpr,r.width*dpr,r.height*dpr,0,0,width,height);
    glyph={width,height,rect:r,reference:png(ref.canvas),mask:png(mask.canvas),actual:png(actual.canvas),filter:getComputedStyle(art).filter};
  }
  return {screenshot:{width:shot.naturalWidth,height:shot.naturalHeight},patches,glyph,stage:png(stage)};
}

async function serve(root,errors){
  const types={'.html':'text/html','.js':'application/javascript','.css':'text/css','.json':'application/json','.webp':'image/webp','.jpg':'image/jpeg','.woff':'font/woff','.woff2':'font/woff2','.svg':'image/svg+xml','.mp4':'video/mp4'};
  const server=createServer((req,res)=>{try{
    const pathname=decodeURIComponent(new URL(req.url,'http://localhost').pathname),file=resolve(root,'.'+(pathname==='/'?'/index.html':pathname));
    if(!file.startsWith(root+sep)||!statSync(file).isFile()){res.writeHead(404).end();return;}
    res.writeHead(200,{'Content-Type':types[extname(file)]||'application/octet-stream','Cache-Control':'no-store'});
    const stream=createReadStream(file);stream.on('error',error=>{errors.push(String(error));res.destroy(error);});stream.pipe(res);
  }catch(error){if(error.code!=='ENOENT')errors.push(String(error));res.writeHead(404).end();}});
  server.on('error',error=>errors.push(String(error)));
  await new Promise((done,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',done);});
  return {url:'http://127.0.0.1:'+server.address().port,close:()=>new Promise((done,reject)=>server.close(error=>error?reject(error):done()))};
}
function persist(path,value){writeFileSync(path,JSON.stringify(value,null,2)+'\n');}
export function palaceResourcesClosed(trials){
  return Array.isArray(trials)&&trials.length>0&&trials.every(trial=>trial?.closure?.closure?.browser?.closed===true&&trial?.closure?.closure?.server?.closed===true);
}
function writePixelFiles(directory,pixels){
  const write=(name,encoded)=>{const bytes=Buffer.from(encoded,'base64'),file=name+'.png';writeFileSync(resolve(directory,file),bytes);return {file,bytes:bytes.length,sha256:sha256(bytes)};};
  const record={...pixels,stage:write('stage-after-first-png',pixels.stage),patches:pixels.patches.map(p=>({...p,reference:write(p.name+'-reference',p.reference),actual:write(p.name+'-actual',p.actual)}))};
  if(pixels.glyph)record.glyph={...pixels.glyph,reference:write('yuwei-reference',pixels.glyph.reference),mask:write('yuwei-mask',pixels.glyph.mask),actual:write('yuwei-actual',pixels.glyph.actual)};
  return record;
}
function sourcePreflight(root){
  const manifestBytes=readFileSync(resolve(root,'assets/atmosphere/palace-sources.json')),manifest=JSON.parse(manifestBytes),files=[];
  for(const expected of Object.values(PALACE_VISUAL_POLICY.sources)){
    const source=manifest.sources.find(x=>x.id===expected.id),raw=readFileSync(resolve(root,expected.path));
    assert(source,'pinned palace manifest entry');assert.equal(source.originalSha256,expected.sha256);assert.equal(sha256(raw),expected.sha256);
    assert.equal(raw.length,source.originalBytes);assert.equal(createHash('sha1').update(raw).digest('hex'),source.originalSha1);
    assert.deepEqual(source.rawDimensions,expected.raw);assert.deepEqual(source.displayDimensions,expected.display);assert.equal(source.exifOrientation.effectiveValue,expected.orientation);
    files.push({path:expected.path,bytes:raw.length,sha1:source.originalSha1,sha256:expected.sha256,raw:expected.raw,display:expected.display,exifOrientation:source.exifOrientation});
  }
  const art=readFileSync(resolve(root,PALACE_VISUAL_POLICY.title.path));assert.equal(sha256(art),PALACE_VISUAL_POLICY.title.sha256,'actual approved YuWei glyph bytes');
  const code=['index.html','assets/site.css','assets/opening.js','assets/atmosphere/render.js','assets/atmosphere/photos.js','assets/atmosphere/beijing-weather.js','assets/atmosphere/titles.js','assets/atmosphere/journey-path.js'].map(path=>({path,sha256:sha256(readFileSync(resolve(root,path)))}));
  return {manifestSha256:sha256(manifestBytes),files,title:{path:PALACE_VISUAL_POLICY.title.path,sha256:sha256(art)},code,sourceBytesVerified:true};
}

export async function runPalaceVisual(root,output){
  root=resolve(root);output=resolve(output);mkdirSync(output,{recursive:true});
  assert(!existsSync(resolve(output,'started.json')),'This unique visual attempt has already started; do not retry it');
  const policy=PALACE_VISUAL_POLICY,sources=sourcePreflight(root),native=process.env.FLIGHT_NATIVE_GPU==='1';
  const launch={headless:process.env.FLIGHT_HEADLESS!=='0',...(process.env.FLIGHT_CHANNEL?{channel:process.env.FLIGHT_CHANNEL}:{}),args:native?['--no-sandbox']:['--no-sandbox','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']};
  const head=execFileSync('git',['-C',root,'rev-parse','HEAD'],{encoding:'utf8'}).trim();
  if(process.env.GITHUB_SHA)assert.equal(head,process.env.GITHUB_SHA,'Visual checkout must match the exact candidate SHA');
  const plan={policy,sources,root,output,launch,github:{sha:process.env.GITHUB_SHA??null,head,attempt:process.env.GITHUB_RUN_ATTEMPT??null},
    scriptSha256:sha256(readFileSync(fileURLToPath(import.meta.url))),comparatorSha256:sha256(readFileSync(resolve(root,'build/compare-palace-visual.py'))),
    captureOrder:'ordinary native PNG -> DOM metadata -> original-source and actual-stage pixel references; comparisons only after browser/server closure',retries:0};
  if(process.env.GITHUB_RUN_ATTEMPT)assert.equal(process.env.GITHUB_RUN_ATTEMPT,'1','No automatic same-candidate visual retry');
  persist(resolve(output,'plan.json'),plan);writeFileSync(resolve(output,'started.json'),JSON.stringify({at:new Date().toISOString(),planSha256:sha256(readFileSync(resolve(output,'plan.json')))}),{flag:'wx'});
  const {chromium}=await import('playwright'),trials=[];
  for(const device of policy.devices){
    const errors=[],serverErrors=[],frames=[],weatherRequests=[],directory=resolve(output,device.name);mkdirSync(directory,{recursive:true});
    let site,b,page,primaryError=null,closure=null;
    try{
      site=await serve(root,serverErrors);b=await chromium.launch(launch);page=await b.newPage({viewport:{width:device.width,height:device.height},deviceScaleFactor:device.dpr,hasTouch:device.name==='mobile'||device.name==='mobile-landscape'});
      page.on('pageerror',error=>errors.push(String(error)));
      await page.route('https://api.open-meteo.com/**',route=>{const url=new URL(route.request().url()),chile=url.searchParams.get('latitude')==='-33.417';weatherRequests.push(url.href);
        return route.fulfill({contentType:'application/json',body:JSON.stringify({current:chile?{temperature_2m:28,weather_code:0,snowfall:0,cloud_cover:12,wind_speed_10m:11,wind_direction_10m:220,is_day:1,time:'2026-12-08T15:00'}:{temperature_2m:-3,weather_code:73,snowfall:.2,cloud_cover:90,wind_speed_10m:12,wind_direction_10m:290,is_day:0,time:'2026-12-08T19:00'}})});});
      await page.goto(site.url+'/?flightProfile=1&palaceLayout=album',{waitUntil:'domcontentloaded'});
      await page.waitForFunction(()=>Number(document.querySelector('#flight-time')?.value)>.15,{},{timeout:18000});
      await page.locator('#flight-pause').click();
      for(const state of policy.states){
        const frameDir=resolve(directory,String(state.t).replace('.','_'));mkdirSync(frameDir,{recursive:true});
        const frame={state,device,events:[],issues:[]};frames.push(frame);persist(resolve(frameDir,'frame.json'),frame);
        await page.evaluate(t=>{const slider=document.getElementById('flight-time');slider.value=String(t);slider.dispatchEvent(new Event('input',{bubbles:true}));},state.t);
        await page.waitForFunction(()=>!!document.getElementById('opening')&&!document.getElementById('opening').classList.contains('is-waiting'),{},{timeout:20000});
        await page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))));
        const shot=await page.screenshot({path:resolve(frameDir,'first-native.png')});
        frame.firstPNG={file:'first-native.png',bytes:shot.length,sha256:sha256(shot)};frame.events.push('first-native-png');persist(resolve(frameDir,'frame.json'),frame);
        frame.info=await page.evaluate(readPalaceVisual,{device,state,source:policy.sources[device.key]});frame.events.push('metadata');
        frame.issues=palaceGeometryIssues(frame.info,device,state,policy);persist(resolve(frameDir,'frame.json'),frame);
        const pixels=await page.evaluate(readPalacePixels,{encoded:shot.toString('base64'),info:frame.info,source:policy.sources[device.key],state});
        frame.pixels=writePixelFiles(frameDir,pixels);frame.events.push('source-pixel-evidence');persist(resolve(frameDir,'frame.json'),frame);
      }
      // Keep the original stop/cleanup route. This is seek-only evidence, not
      // a completed-film record or a replacement for the original 5s gate.
      await page.locator('#opening-skip').click();
      await page.waitForFunction(()=>!document.querySelector('#opening'),{},{timeout:5000});
      const profile=await page.evaluate(()=>window.ZTFlightProfile??null);persist(resolve(directory,'profile-after-stop.json'),profile);
      assert(Number.isFinite(profile?.rendering?.palaceFrames)&&profile.rendering.palaceFrames>0,'actual palace scene must have drawn');
      assert.deepEqual(palaceWeatherIssues(weatherRequests,policy),[],'both actual weather requests must retain fixed coordinates and their own timezones');
    }catch(error){primaryError=error;persist(resolve(directory,'primary-error.json'),{error:String(error),stack:error?.stack??null});}
    finally{
      try{await closeFlightTrial({browser:b,site,pageErrors:errors,primaryError,persist:final=>{closure={...final,serverErrors:[...serverErrors]};closure.passed&&=serverErrors.length===0;persist(resolve(directory,'closure.json'),closure);}});}
      catch(error){if(primaryError===null)primaryError=error;persist(resolve(directory,'close-error.json'),{error:String(error),stack:error?.stack??null});}
    }
    trials.push({device,frames:frames.map(f=>({state:f.state,issues:f.issues,events:f.events})),primaryError:primaryError===null?null:String(primaryError),closure,weatherRequests});persist(resolve(output,'trials.json'),trials);
    // Never start another browser when the preceding owned resources did not
    // actually close. A normal closed failed trial remains in the evidence.
    if(closure?.closure?.browser?.closed!==true||closure?.closure?.server?.closed!==true)break;
  }
  // Do not even re-hash the original photographs while an owned browser or
  // server may still be alive. The Python closure check remains a second gate.
  if(!palaceResourcesClosed(trials)){
    const result={planSha256:sha256(readFileSync(resolve(output,'plan.json'))),trials,sourceUnchanged:null,
      comparisonExit:null,comparisonSignal:null,comparisonError:null,comparisonBlockedReason:'owned-resources-not-confirmed-closed',
      numericalVisualPassed:false,artisticAcceptance:'HOLD for actual native PNG human review',continuousPlaybackAcceptance:false,physicalGPU60FPSAcceptance:false};
    persist(resolve(output,'result.json'),result);console.log(JSON.stringify(result));return result;
  }
  const unchanged=JSON.stringify(sourcePreflight(root))===JSON.stringify(sources);
  const comparison=spawnSync(process.env.PYTHON||'python',['build/compare-palace-visual.py',output],{cwd:root,encoding:'utf8'});
  writeFileSync(resolve(output,'comparison.stdout.json'),comparison.stdout??'');writeFileSync(resolve(output,'comparison.stderr.txt'),comparison.stderr??'');
  const result={planSha256:sha256(readFileSync(resolve(output,'plan.json'))),trials,sourceUnchanged:unchanged,comparisonExit:comparison.status,comparisonSignal:comparison.signal??null,
    comparisonError:comparison.error?String(comparison.error):null,numericalVisualPassed:unchanged&&trials.length===policy.devices.length&&trials.every(t=>t.closure?.passed&&t.primaryError===null)&&comparison.status===0,
    artisticAcceptance:'HOLD for actual native PNG human review',continuousPlaybackAcceptance:false,physicalGPU60FPSAcceptance:false};
  persist(resolve(output,'result.json'),result);console.log(JSON.stringify(result));return result;
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  try{const result=await runPalaceVisual(process.argv[2]||'.',process.argv[3]||process.env.PALACE_ARTIFACT_DIR||'palace-artifacts');process.exitCode=result.numericalVisualPassed?0:1;}
  catch(error){console.error(error.stack||String(error));process.exitCode=1;}
}
