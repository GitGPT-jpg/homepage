import test from 'node:test';
import assert from 'node:assert/strict';
import {PALACE_VISUAL_POLICY as policy,palaceGeometryIssues,palaceHeightLimitedBudget,palaceWeatherIssues,palaceResourcesClosed} from '../build/palace-visual.mjs';

test('source rehash and pixel comparison require actual owned-resource closure, including failed trials',()=>{
  const closed={closure:{passed:false,closure:{browser:{closed:true},server:{closed:true}}}};
  assert.equal(palaceResourcesClosed([closed]),true,'a closed failed trial can retain diagnostic pixels');
  for(const trials of [[],null,[null],[{closure:{passed:true}}],[closed,{closure:{closure:{browser:{closed:true},server:{closed:false}}}}],
    [{closure:{closure:{browser:{closed:'true'},server:{closed:true}}}}]])assert.equal(palaceResourcesClosed(trials),false);
});

const rectangle=(left,top,width,height)=>({left,top,right:left+width,bottom:top+height,width,height});
function fixture(device){
  if(device.fillPolicy==='height-budget-v1')return heightFixture(device);
  const source=policy.sources[device.key],width=device.width*.99,height=width*source.display[1]/source.display[0];
  const p=rectangle((device.width-width)/2,(device.height-height)*.57,width,height),r=source.protection;
  const subject=rectangle(p.left+r[0]*p.width,p.top+r[1]*p.height,(r[2]-r[0])*p.width,(r[3]-r[1])*p.height);
  const caption=rectangle(24,p.top-112,device.name==='mobile'?300:400,96),note=rectangle(24,p.bottom+16,280,42);
  return {afterFirstPNG:true,filmTime:19.5,viewport:{width:device.width,height:device.height,dpr:device.dpr},scene:'palace',palace:true,
    stage:{width:device.width*device.dpr,height:device.height*device.dpr,rect:rectangle(0,0,device.width,device.height),connected:true,hidden:false,visibility:'visible',display:'block',opacity:1},
    photo:{pathname:'/'+source.path,currentPathname:'/'+source.path,sameOrigin:true,complete:true,srcset:'',naturalWidth:source.display[0],naturalHeight:source.display[1],layoutWidth:source.display[0],layoutHeight:source.display[1],orientation:'from-image',opacity:1,filter:'none',blend:'normal'},
    photoRect:p,protectedRect:subject,productionBounds:[...source.protection],
    group:{active:'true',palacePanorama:device.key,visibility:'visible',opacity:1,transform:'none',mask:'none',clip:'none'},
    caption,captionScene:'beijing',captionShown:true,captionOpacity:1,title:'北京',english:policy.title.english,englishSize:20,englishRect:rectangle(24,caption.bottom-24,280,24),actualArt:'yuwei-art',
    art:{loaded:true,sameOrigin:true,pathname:'/'+policy.title.path,currentPathname:'/'+policy.title.path,rect:rectangle(24,caption.top+4,120,60)},
    note,noteVisible:true,notes:[...policy.title.notes],weather:{kind:'snow',live:'true',protected:'true',gradeHidden:true,text:'北京 雪 · -3°C · 写意暖光 · Open-Meteo'}};
}
function heightFixture(device){
  // Frozen pre-browser production geometry at19.5; these fixture dimensions
  // are not obtained by calling the acceptance function under test.
  const row=device.name==='mobile-landscape',source=policy.sources.wide;
  const p=row?rectangle(153.46103317779915,90.08792312476177,537.0779336444017,216.88407687523824):rectangle(42.57757994717565,146.3056,1194.8448401056487,482.5050591764458);
  const titleSize=row?48:64.8,englishSize=row?18:21.12,noteSize=row?13:14.72;
  const titleHeight=titleSize*1.1,titleWidth=titleHeight*1917.333/1073.238,englishLineHeight=englishSize*1.38,noteHeight=noteSize*1.65*(1+.84),captionHeight=row?61.8:117.4256;
  const caption=rectangle(device.width*.05,p.top-14-captionHeight,row?device.width*.9:400,captionHeight),note=rectangle(device.width*.05,p.bottom+14,280,noteHeight),r=source.protection;
  return {afterFirstPNG:true,filmTime:19.5,viewport:{width:device.width,height:device.height,dpr:device.dpr},scene:'palace',palace:true,
    stage:{width:device.width*device.dpr,height:device.height*device.dpr,rect:rectangle(0,0,device.width,device.height),connected:true,hidden:false,visibility:'visible',display:'block',opacity:1},
    photo:{pathname:'/'+source.path,currentPathname:'/'+source.path,sameOrigin:true,complete:true,srcset:'',naturalWidth:source.display[0],naturalHeight:source.display[1],layoutWidth:source.display[0],layoutHeight:source.display[1],orientation:'from-image',opacity:1,filter:'none',blend:'normal'},
    photoRect:p,protectedRect:rectangle(p.left+r[0]*p.width,p.top+r[1]*p.height,(r[2]-r[0])*p.width,(r[3]-r[1])*p.height),productionBounds:[...source.protection],
    group:{active:'true',palacePanorama:device.key,visibility:'visible',opacity:1,transform:'none',mask:'none',clip:'none'},
    caption,captionScene:'beijing',captionShown:true,captionOpacity:1,title:'北京',english:policy.title.english,englishSize,
    englishRect:rectangle(row?caption.left+titleWidth+16.88:caption.left,row?caption.top+9+(titleHeight-englishLineHeight)/2:caption.bottom-englishLineHeight,row?caption.width-titleWidth-16.88:400,englishLineHeight),actualArt:'yuwei-art',
    art:{loaded:true,sameOrigin:true,pathname:'/'+policy.title.path,currentPathname:'/'+policy.title.path,rect:rectangle(caption.left,caption.top+9,titleWidth,titleHeight)},
    note,noteVisible:true,notes:[...policy.title.notes],weather:{kind:'snow',live:'true',protected:'true',gradeHidden:true,text:'北京 雪 · -3°C · 写意暖光 · Open-Meteo'},
    typography:{titleSize,titleLineHeight:titleHeight,englishSize,englishLineHeight,englishLetterSpacing:englishSize*.19,englishPaddingTop:row?0:8,ruleHeight:1,ruleMarginBottom:8,noteSize,noteLineHeight:noteSize*1.65,secondaryNoteSize:noteSize*.84,secondaryNoteLineHeight:noteSize*.84*1.65,captionDisplay:row?'grid':'block',columnGap:row?16.88:null,revealOffset:0}};
}
const state={t:19.5,kind:'tableau'};
test('independent palace contract accepts complete native desktop and EXIF-oriented mobile source fixtures',()=>{
  for(const device of policy.devices)assert.deepEqual(palaceGeometryIssues(fixture(device),device,state),[]);
  assert.deepEqual(policy.sources.axis.raw,[4000,3000]);assert.deepEqual(policy.sources.axis.display,[3000,4000]);assert.equal(policy.sources.axis.orientation,6);
});
test('retina backing reductions and missing DPR evidence cannot pass',()=>{
  for(const device of policy.devices){const a=fixture(device);a.stage.width=device.dpr===1?device.width/2:device.width;assert(palaceGeometryIssues(a,device,state).includes('non-native-stage-backing'));
    const b=fixture(device);b.viewport.dpr=undefined;assert(palaceGeometryIssues(b,device,state).includes('non-native-viewport'));}
});
test('unrotated mobile dimensions and wrong original origin fail even if an image loaded',()=>{
  const device=policy.devices[1],a=fixture(device);[a.photo.naturalWidth,a.photo.naturalHeight]=policy.sources.axis.raw;
  assert(palaceGeometryIssues(a,device,state).includes('browser-exif-display-dimensions'));
  const b=fixture(device);b.photo.sameOrigin=false;assert(palaceGeometryIssues(b,device,state).includes('wrong-original-photo'));
});
test('fixed original architecture and complete source edges cannot be cropped or replaced by a dynamic ROI',()=>{
  const device=policy.devices[0],a=fixture(device);a.photoRect.left=-1;
  assert(palaceGeometryIssues(a,device,state).includes('original-source-edges-cropped'));
  const b=fixture(device);b.productionBounds=[.1,.3,.9,.7];
  assert(palaceGeometryIssues(b,device,state).includes('production-protected-bounds-differ-from-fixed-original-review'));
});
test('protected architecture retains the original strict top and left viewport bounds',()=>{
  const device=policy.devices[0];
  for(const side of ['left','top']){
    const value=fixture(device);value.protectedRect[side]=-.001;
    assert(palaceGeometryIssues(value,device,state).includes('protected-palace-subject-cropped'),side+' cannot use the source-edge tolerance');
  }
});
test('real caption overlap, fallback glyph, and hidden foreground fail',()=>{
  const device=policy.devices[1],a=fixture(device);a.caption=rectangle(a.protectedRect.left,a.protectedRect.top,100,60);
  assert(palaceGeometryIssues(a,device,state).includes('caption-overlaps-protected-palace'));
  const b=fixture(device);b.actualArt='fallback';assert(palaceGeometryIssues(b,device,state).includes('actual-yuwei-art-not-selected'));
  const c=fixture(device);c.stage.opacity=0;assert(palaceGeometryIssues(c,device,state).includes('stage-not-visible'));
});
test('glyph metadata and beautiful-layout claims cannot bypass first-PNG ordering',()=>{
  const device=policy.devices[0],a=fixture(device);a.afterFirstPNG=false;
  assert(palaceGeometryIssues(a,device,state).includes('metadata-not-after-first-native-png'));
});
test('legacy temple source is not silently accepted as the new default scene',()=>{
  const device=policy.devices[0],a=fixture(device);a.scene='temple';a.photo.pathname='/assets/atmosphere/hd/beijing-hero-cinema.webp';
  const issues=palaceGeometryIssues(a,device,state);assert(issues.includes('default-palace-scene-not-selected'));assert(issues.includes('wrong-original-photo'));
});
test('cloud endpoints remain native scene evidence without pretending to be opaque photographic acceptance',()=>{
  const device=policy.devices[0],a=fixture(device);a.filmTime=17.5;a.palace=false;a.photo=null;a.photoRect=null;a.protectedRect=null;
  assert.deepEqual(palaceGeometryIssues(a,device,{t:17.5,kind:'transition-earth'}),[]);
  assert(palaceGeometryIssues(a,device,{t:17.5,kind:'tableau'}).length>0);
});
test('actual weather URLs must use the palace WGS84 anchor and each fixed city timezone',()=>{
  const urls=policy.weather.map(p=>'https://api.open-meteo.com/v1/forecast?latitude='+p.lat+'&longitude='+p.lon+'&timezone='+encodeURIComponent(p.timezone));
  assert.deepEqual(palaceWeatherIssues(urls),[]);
  assert(palaceWeatherIssues([urls[0].replace('116.39066666667','116.4066'),urls[1]]).length>0);
  assert(palaceWeatherIssues([urls[0],urls[1].replace('America%2FSantiago','Asia%2FShanghai')]).length>0);
  assert(palaceWeatherIssues([]).includes('missing-fixed-weather-request-beijing'));
});

test('the original two device contracts and97% fill stay unchanged while two native short cases append',()=>{
  assert.deepEqual(policy.devices.slice(0,2),[{name:'desktop',width:1440,height:900,dpr:2,key:'wide'},{name:'mobile',width:390,height:844,dpr:3,key:'axis'}]);
  assert.equal(policy.thresholds.photoMinimumViewportWidth,.97);assert.equal(policy.devices.length,4);
  assert.deepEqual(policy.devices.slice(2).map(x=>[x.width,x.height,x.dpr]),[[1280,720,1],[844,390,3]]);
  for(const device of policy.devices.slice(0,2)){const a=fixture(device);a.photoRect.width=device.width*.96;assert(palaceGeometryIssues(a,device,state).includes('photo-does-not-use-available-width'));assert.equal(palaceHeightLimitedBudget(a,device,state).applicable,false);}
});

test('additional source sizes must fill the frozen text-height budget rather than an arbitrary lower percentage',()=>{
  for(const device of policy.devices.slice(2)){
    const a=fixture(device),result=palaceHeightLimitedBudget(a,device,state);assert.deepEqual(result.issues,[]);assert(a.photoRect.width<device.width*.97);
    assert.equal(result.englishLines,1);assert(result.availableHeight>0);assert.equal(result.row,device.name==='mobile-landscape');
    for(const delta of [-2,2]){const b=fixture(device);b.photoRect.width+=delta;assert(palaceGeometryIssues(b,device,state).includes('photo-does-not-fill-frozen-height-budget'));}
    const wrongTime=fixture(device);wrongTime.filmTime=20.8;assert(palaceGeometryIssues(wrongTime,device,{t:20.8,kind:'tableau'}).includes('photo-does-not-fill-frozen-height-budget'));
  }
});

test('new cases reject missing or reduced actual fonts, spacing, lines and altered short-row layout',()=>{
  for(const device of policy.devices.slice(2)){
    const a=fixture(device);delete a.typography;assert(palaceGeometryIssues(a,device,state).includes('height-fill-actual-typography-missing'));
    for(const key of ['titleSize','englishSize','englishLineHeight','englishLetterSpacing','noteSize','secondaryNoteLineHeight']){const b=fixture(device);b.typography[key]*=.8;assert(palaceGeometryIssues(b,device,state).includes('height-fill-original-typography:'+key));}
    const c=fixture(device);c.typography.captionDisplay=device.name==='mobile-landscape'?'block':'grid';assert(palaceGeometryIssues(c,device,state).includes('height-fill-caption-layout-mode'));
    const d=fixture(device);d.typography.revealOffset=null;assert(palaceGeometryIssues(d,device,state).includes('height-fill-tableau-reveal-not-settled'));
  }
});

test('new cases keep complete-photo zero overlap and visible title/colophon safety',()=>{
  const device=policy.devices[3];
  const a=fixture(device);a.caption.top=-.01;a.caption.bottom=a.caption.top+a.caption.height;assert(palaceGeometryIssues(a,device,state).includes('caption-outside-viewport'));
  const b=fixture(device);b.englishRect=rectangle(b.photoRect.left,b.photoRect.top-.1,80,.2);assert(palaceGeometryIssues(b,device,state).includes('height-fill-complete-photo-overlap:english'));
  const c=fixture(device);c.note.bottom=device.height-10;c.note.height=c.note.bottom-c.note.top;assert(palaceGeometryIssues(c,device,state).includes('height-fill-colophon-reveal-budget'));
  const d=fixture(device);d.photoRect.top+=10;assert(palaceGeometryIssues(d,device,state).includes('height-fill-pointer-safe-position'));
});
