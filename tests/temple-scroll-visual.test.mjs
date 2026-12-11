import test from 'node:test';
import assert from 'node:assert/strict';
import {runInNewContext} from 'node:vm';
import {templeVisualSelection,readTempleScrollVisual,templeScrollVisualIssues} from '../build/temple-scroll-visual.mjs';

const expected={width:390,height:844,dpr:3};
function fixture(){
  const photoRect={left:1.95,top:261.64,right:388.05,bottom:510.2079,width:386.10,height:248.5679};
  const captionRect={left:23.3906,top:145.9631,right:235.5469,bottom:244.76,width:212.1563,height:98.7969};
  const noteRect={left:23.3906,top:527.0879,right:143.3906,bottom:574.4629,width:120,height:47.375};
  const record={kind:'scroll55-post-first-native-png-layout',querySelected:true,filmTime:19.5,viewport:{...expected},
    flag:'true',hero:'true',panorama:'true',captionScene:'beijing',captionShown:true,
    classes:{opening:'opening',caption:'flight-caption show',title:'flight-brush-title flight-yuwei-title',photoGroup:'flight-photo-group'},
    groupActive:'true',groupPanorama:'true',groupMatte:'true',
    predicates:{widthAtMost600:true,tallPhone:true,cssMediaMatches:true},photoRect,captionRect,noteRect,
    captionPhotoGap:16.88,photoNoteGap:16.88,
    computed:{captionPosition:'absolute',captionTop:'145.963px',captionBottom:'599.24px',captionGapDeclaration:'clamp(16px,2vh,20px)',
      matteBackgroundImage:'linear-gradient(rgb(244, 247, 248) 0%, rgb(244, 247, 248) 39.2%, rgb(210, 192, 175) 39.2%, rgb(210, 192, 175) 100%)',matteBackgroundColor:'rgba(0, 0, 0, 0)'}};
  return {record,info:{photoRect,caption:captionRect}};
}

test('temple visual opt-in is exact and leaves default and legacy URLs unchanged',()=>{
  assert.deepEqual(templeVisualSelection({}),{legacy:false,scroll:false,mode:'panorama',query:''});
  assert.deepEqual(templeVisualSelection({FLIGHT_TEMPLE_SCROLL:'1'}),{legacy:false,scroll:true,mode:'scroll',query:'&templeScroll=1'});
  for(const value of ['0','true','01','1 ',true,1])assert.equal(templeVisualSelection({FLIGHT_TEMPLE_SCROLL:value}).query,'');
  for(const scroll of [undefined,'0','1'])assert.deepEqual(templeVisualSelection({FLIGHT_TEMPLE_LEGACY:'1',FLIGHT_TEMPLE_SCROLL:scroll}),{legacy:true,scroll:false,mode:'legacy',query:'&templePanorama=0'});
});

test('scroll metadata gate accepts measured phone bounds and an unchanged desktop opt-in control',()=>{
  const {record,info}=fixture();assert.deepEqual(templeScrollVisualIssues(record,info,expected),[]);
  const desktop=structuredClone(record);
  desktop.viewport={width:1440,height:900,dpr:2};desktop.flag='false';
  desktop.predicates={widthAtMost600:false,tallPhone:false,cssMediaMatches:false};
  desktop.computed.matteBackgroundImage='linear-gradient(rgb(238, 245, 247), rgb(184, 170, 152))';
  desktop.captionPhotoGap=-380;
  assert.deepEqual(templeScrollVisualIssues(desktop,info,desktop.viewport),[],'desktop must remain the original visual control, with no mobile gap requirement');
});

test('a correct selection flag cannot conceal stale layout, wrong bounds, lost original group or palette',()=>{
  const cases=[
    ['scroll-query-not-selected',r=>{r.querySelected=false;}],
    ['scroll-viewport-not-native-target',r=>{r.viewport.dpr=1;}],
    ['scroll-selection-flag-does-not-match-device',r=>{r.flag='false';}],
    ['scroll-css-media-condition-mismatch',r=>{r.predicates.cssMediaMatches=false;}],
    ['scroll-original-photo-group-not-active',r=>{r.groupPanorama='false';}],
    ['scroll-caption-not-actually-selected',r=>{r.captionShown=false;}],
    ['scroll-caption-photo-gap-not-natural-content-anchor',r=>{r.captionPhotoGap=46.22;}],
    ['scroll-colophon-did-not-retain-original-photo-bottom-offset',r=>{r.photoNoteGap=47;}],
    ['scroll-caption-clipped',r=>{r.captionRect.top=-1;}],
    ['scroll-bottom-anchor-not-applied',r=>{r.computed.captionBottom='auto';}],
    ['scroll-existing-matte-palette-not-selected',r=>{r.computed.matteBackgroundImage='none';}]
  ];
  for(const [reason,change] of cases){const {record,info}=fixture();change(record);assert(templeScrollVisualIssues(record,info,expected).includes(reason),reason);}
  const {record,info}=fixture();info.caption={...info.caption,bottom:215.42};
  assert(templeScrollVisualIssues(record,info,expected).includes('scroll-gap-changed-after-native-png'));
});

test('post-PNG DOM reader records actual rectangles, classes and computed declarations without draws or GL',()=>{
  const {record}=fixture(),reads=[];
  const node=(name,box,extra={})=>({className:record.classes[name]||'',getBoundingClientRect(){reads.push(name+':rect');return {...box};},...extra});
  const title={className:record.classes.title};
  const caption=node('caption',record.captionRect,{dataset:{scene:'beijing'},classList:{contains:value=>value==='show'},querySelector:()=>title});
  const group={className:record.classes.photoGroup,dataset:{active:'true',templePanorama:'true',templeMatte:'true'}};
  const image=node('image',record.photoRect,{closest:()=>group}),note=node('note',record.noteRect);
  const opening={className:'opening',dataset:{beijingScroll:'true',beijingHero:'true',beijingPanorama:'true'}};
  const document={getElementById:()=>opening,querySelector(selector){
    if(selector==='.flight-caption')return caption;
    if(selector==='.flight-panorama-note')return note;
    if(selector==='#flight-time')return {value:'19.5'};
    if(selector.includes('beijing-hero-cinema.webp'))return image;
    throw Error('Unexpected DOM read '+selector);
  }};
  const state={document,innerWidth:390,innerHeight:844,devicePixelRatio:3,location:{search:'?flightProfile=1&templeScroll=1'},URLSearchParams,
    matchMedia(query){reads.push('media:'+query);return {matches:true};},
    getComputedStyle(element){reads.push(element===caption?'caption:style':'group:style');return element===caption?
      {position:'absolute',top:'145.963px',bottom:'599.24px',getPropertyValue:()=>record.computed.captionGapDeclaration}:
      {backgroundImage:record.computed.matteBackgroundImage,backgroundColor:'rgba(0, 0, 0, 0)'};}};
  const got=runInNewContext('('+readTempleScrollVisual.toString()+')()',state);
  assert(Math.abs(got.captionPhotoGap-16.88)<1e-9);assert(Math.abs(got.photoNoteGap-16.88)<1e-9);
  assert.equal(got.classes.caption,'flight-caption show');assert.equal(got.classes.photoGroup,'flight-photo-group');
  assert.equal(got.flag,'true');assert.equal(got.querySelected,true);
  assert.deepEqual(reads,['image:rect','caption:rect','note:rect','caption:style','group:style','media:(max-width:600px) and (max-aspect-ratio:21/25)']);
  assert.deepEqual(templeScrollVisualIssues(got,{photoRect:got.photoRect,caption:got.captionRect},expected),[]);
});
