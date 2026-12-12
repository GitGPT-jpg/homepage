import test from 'node:test';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {createRequire} from 'node:module';

const read=name=>readFileSync(new URL('../assets/atmosphere/'+name,import.meta.url),'utf8');
const renderCode=read('render.js'),journeyCode=read('journey-path.js');
const weatherCode=read('beijing-weather.js'),unfoldCode=read('unfold.js');
const manifest=JSON.parse(read('palace-sources.json'));
const geo=createRequire(import.meta.url)('../assets/core.js').geo;
const palace={lat:39.915888888889,lon:116.39066666667,zone:'Asia/Shanghai'};
const temple={lat:39.8837,lon:116.4066,zone:'Asia/Shanghai'};
const originals=[
  {variant:'wide',src:'assets/atmosphere/hd/beijing-palace-wide.jpg',width:7273,height:2937,bounds:[0,.265,1,.80]},
  {variant:'axis',src:'assets/atmosphere/hd/beijing-palace-axis.jpg',width:3000,height:4000,bounds:[0,.05,1,.995]}
];
const oldHero='assets/atmosphere/hd/beijing-hero-cinema.webp';
const plain=value=>JSON.parse(JSON.stringify(value));
const near=(actual,expected,message)=>assert(Math.abs(actual-expected)<=1e-9*Math.max(1,Math.abs(expected)),message);
const geometryWindow={};runInNewContext(renderCode,{window:geometryWindow});
const {palaceFrame,palaceProgress}=geometryWindow.ZTAtmosphere;

// These are CPU geometry and call-boundary contracts. Image dimensions come
// from the pinned, EXIF-aware source manifest; mocked Image objects do not
// prove actual browser orientation, raster quality, glyphs or native pixels.
test('Palace fixtures retain the original wide and EXIF-oriented axial source contracts',()=>{
  for(const original of originals){
    const record=manifest.sources.find(source=>source.localPath===original.src);
    assert(record);assert.deepEqual(record.displayDimensions,[original.width,original.height]);
    assert.equal(record.originalBytesPreserved,true);assert.equal(record.pixelsTransformed,false);
  }
  const axial=manifest.sources.find(source=>source.localPath===originals[1].src);
  assert.deepEqual(axial.rawDimensions,[4000,3000]);assert.equal(axial.exifOrientation.effectiveValue,6);
  assert.equal(manifest.destinationAnchor.latitude,palace.lat);
  assert.equal(manifest.destinationAnchor.longitude,palace.lon);
  assert.equal(manifest.destinationAnchor.timezone,palace.zone);
});

test('all original photo edges and protected architecture remain inside the native viewport matrix',()=>{
  for(const [w,h,dpr] of [[1440,900,2],[1920,1080,2],[2560,1080,1.25],[768,1024,2],[390,844,3],[320,568,2],[600,700,1.25],[844,390,3],[1600,1200,4]]){
    for(const original of originals)for(const p of [-1,0,.25,.86,.93,1,2])for(const x of [-1,0,1])for(const y of [-1,0,1]){
      const f=palaceFrame(w,h,original.width,original.height,p,x,y),s=f.subject;
      const [l,t,r,b]=original.bounds;
      assert.equal(f.variant,original.variant);assert.equal(f.palace,true);assert.equal(f.panorama,true);
      assert([f.x,f.y,f.width,f.height,...Object.values(s)].every(Number.isFinite));
      assert(f.width>0&&f.height>0);
      assert(f.x*dpr>=-1e-8&&f.y*dpr>=-1e-8);
      assert((f.x+f.width)*dpr<=w*dpr+1e-8&&(f.y+f.height)*dpr<=h*dpr+1e-8);
      near(f.width/f.height,original.width/original.height,'source aspect ratio must not stretch');
      near(s.left,f.x+l*f.width);near(s.top,f.y+t*f.height);
      near(s.right,f.x+r*f.width);near(s.bottom,f.y+b*f.height);
      assert(s.left>=f.x-1e-8&&s.right<=f.x+f.width+1e-8);
      assert(s.top>=f.y-1e-8&&s.bottom<=f.y+f.height+1e-8);
      assert(s.right>s.left&&s.bottom>s.top);
    }
  }
});

test('the protected panorama keeps continuous subpixel pointer motion without changing source scale',()=>{
  for(const [w,h] of [[1440,900],[390,844]])for(const source of originals){
    const neutral=palaceFrame(w,h,source.width,source.height,.91,0,0);
    const left=palaceFrame(w,h,source.width,source.height,.91,-1,-1);
    const right=palaceFrame(w,h,source.width,source.height,.91,1,1);
    const fine=palaceFrame(w,h,source.width,source.height,.91,.00001,-.00001);
    assert(left.x>neutral.x&&neutral.x>right.x);assert(left.y>neutral.y&&neutral.y>right.y);
    assert.notEqual(fine.x,neutral.x);assert.notEqual(fine.y,neutral.y);
    for(const f of [left,right,fine]){assert.equal(f.width,neutral.width);assert.equal(f.height,neutral.height);}
    assert.deepEqual(plain(palaceFrame(w,h,source.width,source.height,.91,2,-2)),plain(palaceFrame(w,h,source.width,source.height,.91,1,-1)));
  }
});

test('the Palace optical push continues through the original scene and never becomes a crop',()=>{
  assert.equal(palaceProgress(17.52),0);near(palaceProgress(18.08),.86);assert.equal(palaceProgress(21.86),1);
  for(const source of originals){
    const frames=[17.52,18.08,19.5,20.8,21.86].map(t=>palaceFrame(1440,900,source.width,source.height,palaceProgress(t)));
    for(let i=1;i<frames.length;i++)assert(frames[i].width>frames[i-1].width,'the later tableau must retain its specified optical motion');
    assert(frames.at(-1).width/frames[0].width<1.04);
  }
});

async function rendererFixture({search='',width=1440,height=900,dpr=2,preview=false,deviceMemory=8,includeJourney=true,failPalace=false,orbitReady=true,holdAtlas=false,failAtlas=false}={}){
  const stages=[],requested=[],photos=[],weather=[],orbits=[],prewarm=[],pointOrigins=[],resizes=[],draws=[],pendingAtlas=[];
  const properties=new Map(),opening={dataset:{},style:{getPropertyValue:key=>properties.get(key)||'',setProperty:(key,value)=>properties.set(key,value)}};
  const ctx=new Proxy({globalAlpha:1,createLinearGradient:()=>({addColorStop(){}}),createRadialGradient:()=>({addColorStop(){}}),
    drawImage(image,...args){draws.push({src:image.file||'canvas',args});}
  },{get:(target,key)=>key in target?target[key]:()=>{}});
  const canvas=()=>({width:1,height:1,getContext:()=>ctx});
  const stage={...canvas(),parentElement:opening,getBoundingClientRect:()=>({width,height}),isConnected:true};
  class Image{
    set src(file){
      this.file=file;requested.push(file);
      const original=file.endsWith('/beijing-palace-snow.jpg')?{width:7291,height:4861}:
        file.endsWith('/santiago-alpenglow.jpg')?{width:5760,height:3840}:originals.find(source=>source.src===file);
      const atlas=/\/earth-(?:europe|palace)-turn-hd\.webp$/.test(file);
      this.naturalWidth=original?.width??(file===oldHero?5887:atlas?6144:4096);
      this.naturalHeight=original?.height??(file===oldHero?3790:atlas?6144:4096);
      const settle=()=>{if(!this.cancelled){if((failPalace&&original)||(failAtlas&&atlas))return this.onerror?.();return this.onload?.();}};
      if(holdAtlas&&atlas)pendingAtlas.push(settle);else queueMicrotask(settle);
    }
    get src(){return this.file;}
    getAttribute(key){return key==='src'?this.file:null;}
    decode(){return Promise.resolve();}
    removeAttribute(){this.cancelled=true;}
  }
  const orbit={load:async()=>orbitReady,isReady:()=>orbitReady,canPresent:()=>orbitReady,seal(){},dispose(){},
    resize(w,h,ratio){resizes.push({w,h,ratio});},
    draw(...args){orbits.push({cx:args[3],cy:args[4],radius:args[5],lat:args[6],lon:args[7]});return orbitReady;},
    prewarmStationary(w,h,origin){prewarm.push({w,h,origin:plain(origin)});return Promise.resolve({status:'completed'});}
  };
  const photo={beginStage(){stages.push("stage");},finishStage(){stages.push("finish");},beginFrame(){},endFrame(){},resize(){},dispose(){},warm:planes=>planes.length>0,
    draw(planes,options){photos.push({planes:planes.map(p=>({...p,image:{src:p.image.src,width:p.image.naturalWidth,height:p.image.naturalHeight}})),options:{...options}});return planes.length>0;}
  };
  const window={location:{search},ZTOrbitHD:{create:()=>orbit},ZTPhotos:{create:()=>photo},
    ZTUnfold:{create:(_callback,options)=>{pointOrigins.push(plain(options.origin));return {prepare(){},prewarm(){},invalidate(){},dispose(){},draw(){},canPresent:()=>true};}},
    ZTBeijingWeather:{create:(_canvas,city='beijing')=>({beginFrame(){},endFrame(){},dispose(){},draw(t,strength,source,anchor,_ctx,w,h,subject,panorama){weather.push({city,t,strength,source:source?.image.src,anchor,w,h,subject,panorama});}})}
  };
  const context={window,Image,document:{createElement:()=>canvas()},navigator:{deviceMemory},fetch:async()=>({ok:false}),queueMicrotask,setTimeout,clearTimeout};
  if(includeJourney)runInNewContext(journeyCode,context);
  runInNewContext(renderCode,context);
  const renderer=window.ZTAtmosphere.create(stage,()=>{if(preview)renderer.preview();});
  renderer.resize(width,height,dpr);assert.equal(await renderer.ready(),true);
  photos.length=weather.length=orbits.length=draws.length=0;
  return {renderer,stage,opening,stages,requested,photos,weather,orbits,prewarm,pointOrigins,resizes,draws,
    loseEarth(){orbitReady=false;},resolveAtlas(){return Promise.all(pendingAtlas.splice(0).map(settle=>settle()));}};
}

test('the new city shots keep their original aspect, central subject and full cover in motion',async()=>{
  for(const [width,height] of [[1440,900],[390,844],[844,390],[2560,1080]]){
    const s=await rendererFixture({width,height});
    try{
      for(const [variant,file,shots,x,y] of [
        ['alpenglow','santiago-alpenglow.jpg',[4.6,5.5,7.5],.772,.32],
        ['snow','beijing-palace-snow.jpg',[17.8,19.5,21.8],.496,.462]
      ]){
        let previousWidth=0;
        for(const [i,t] of shots.entries()){
          s.renderer.render(t,i-1,1-i,false);
          const p=s.photos.at(-1).planes[0];
          assert.equal(p.variant,variant);
          assert(p.image.src.endsWith('/'+file));
          near(p.width/p.height,p.image.width/p.image.height);
          assert(p.x<=0&&p.y<=0&&p.x+p.width>=width-.01&&p.y+p.height>=height-.01);
          assert(p.x+p.width*x>width*.35&&p.x+p.width*x<width*.90);
          assert(p.y+p.height*y>height*.15&&p.y+p.height*y<height*.65);
          assert(p.width>previousWidth);
          previousWidth=p.width;
        }
      }
    }finally{s.renderer.dispose();}
  }
});

test('the archived corner-tower shot fills the screen and keeps its roof visible while the camera moves',async()=>{
  for(const [width,height] of [[1440,900],[390,844],[844,390]]){
    const s=await rendererFixture({width,height,search:'?cut=classic'});
    try{
      for(const [t,look] of [[17.8,-1],[19.5,0],[21.8,1]]){
        s.renderer.render(t,look,look,false);
        const p=s.photos.flatMap(group=>group.planes).filter(p=>p.variant==='corner').at(-1);
        assert(p?.image.src.endsWith('/beijing-palace-corner.webp'));
        assert(p.fullBleed&&p.x<=0&&p.y<=0&&p.x+p.width>=width-.01&&p.y+p.height>=height-.01);
        assert(p.subject.top>=0&&p.subject.bottom<height);
      }
    }finally{s.renderer.dispose();}
  }
});

test('the archive album selects the exact original photographs and one consistent Palace origin at native DPR',async()=>{
  for(const [width,height,dpr,original] of [[1440,900,2,originals[0]],[390,844,3,originals[1]],[844,390,3,originals[0]]]){
    const s=await rendererFixture({width,height,dpr,search:'?palaceLayout=album'});
    try{
      assert.equal(s.renderer.duration,32.6);assert.equal(s.stage.width,Math.round(width*dpr));assert.equal(s.stage.height,Math.round(height*dpr));
      assert.equal(s.resizes.at(-1).ratio,dpr);
      assert.deepEqual(s.pointOrigins,[palace]);assert.deepEqual(s.prewarm.map(item=>item.origin),[palace]);
      s.renderer.render(19.5,.37,-.28,false);
      const p=s.photos.flatMap(group=>group.planes).find(p=>p.image.src===original.src);assert(p);
      assert.equal(p.image.width,original.width);assert.equal(p.image.height,original.height);assert.equal(p.variant,original.variant);
      const expected=palaceFrame(width,height,original.width,original.height,palaceProgress(19.5),.37,-.28);
      for(const key of ['x','y','width','height'])near(p[key],expected[key]);
      const localWeather=s.weather.find(record=>record.city==='beijing');assert(localWeather);
      assert.deepEqual(plain(localWeather.subject),plain(expected.subject));assert.equal(localWeather.panorama,true);
      assert.equal(s.opening.dataset.beijingPalace,'true');
      assert.equal(s.renderer.diagnostics().beijingScene,'palace');assert.deepEqual(plain(s.renderer.diagnostics().destination),palace);
      for(const band of ['region','460','88','17'])assert(s.requested.includes('assets/atmosphere/hd/palace-'+band+'-hd.webp'));
      assert(!s.requested.includes(oldHero));assert(!s.requested.includes('assets/atmosphere/beijing.webp'));
      s.renderer.render(25.32,0,0,false);
      const endpoint=s.orbits.at(-1);assert(endpoint);near(endpoint.lat,palace.lat);near(endpoint.lon,palace.lon);
      near(endpoint.radius,Math.min(width,height)*.432);near(endpoint.cx,width*.5);near(endpoint.cy,height*.49);
    }finally{s.renderer.dispose();}
  }
});

test('only an explicit complete legacy selector uses the historical Temple source and origin',async()=>{
  for(const includeJourney of [true,false]){
    const s=await rendererFixture({search:'?flightProfile=1&beijingScene=temple',includeJourney});
    try{
      s.renderer.render(19.5,0,0,false);
      assert(s.photos.flatMap(group=>group.planes).some(p=>p.image.src===oldHero));
      assert.deepEqual(s.pointOrigins,[temple]);assert.deepEqual(s.prewarm.map(item=>item.origin),[temple]);
      assert.equal(s.renderer.diagnostics().beijingScene,'temple');
      assert(!s.requested.some(file=>file.includes('beijing-palace-')||file.includes('/palace-')));
    }finally{s.renderer.dispose();}
  }
  for(const search of ['?beijingScene=templex','?xbeijingScene=temple','?beijingScene=palace']){
    const s=await rendererFixture({search});try{assert.equal(s.renderer.diagnostics().beijingScene,'palace');}finally{s.renderer.dispose();}
  }
});

test('the production camera crosses the Atlantic and Europe before reaching the Palace',async()=>{
  const s=await rendererFixture();
  try{
    for(const [t,minLon,maxLon,minLat,maxLat] of [
      [13.2,-42,-36,1,7],[14.2,4,8,43,47],[14.4,12,16,47,51],[14.6,22,27,51,56],[15,64,68,55,60]
    ]){
      s.renderer.render(t,0,0,false);
      const {lat,lon}=s.orbits.at(-1);
      assert(lon>minLon&&lon<maxLon&&lat>minLat&&lat<maxLat,'wrong hemisphere at '+t);
    }
    assert.equal(s.renderer.diagnostics().route,'europe');
  }finally{s.renderer.dispose();}
});

test('the classic cut still uses its original Pacific orbit and registered atlas',async()=>{
  const s=await rendererFixture({search:'?cut=classic',orbitReady:false});
  try{
    s.renderer.render(14.4,0,0,false);
    assert.equal(s.renderer.diagnostics().route,'pacific');
    assert(s.draws.some(draw=>draw.src.endsWith('/earth-palace-turn-hd.webp')));
  }finally{s.renderer.dispose();}
});

test('the shipped 64-view Europe atlas is the reviewed 6144 × 6144 WebP',()=>{
  const data=readFileSync(new URL('../assets/atmosphere/hd/earth-europe-turn-hd.webp',import.meta.url));
  assert.equal(data.subarray(8,16).toString(),'WEBPVP8X');
  assert.equal(data.readUIntLE(24,3)+1,6144);
  assert.equal(data.readUIntLE(27,3)+1,6144);
  assert.equal(createHash('sha256').update(data).digest('hex'),'3dfc3dc95d9a6e7cd5c84b6aee224e8a1da4b374382fbff5af4b255f1f8518d5');
});

test('the unavailable-WebGL route uses the full-size eastbound atlas and Palace endpoint',async()=>{
  const s=await rendererFixture({orbitReady:false});
  try{
    assert(s.requested.includes('assets/atmosphere/hd/earth-europe-turn-hd.webp'));
    assert(s.requested.includes('assets/atmosphere/hd/earth-palace-4k.webp'));
    assert(!s.requested.some(file=>/earth-(?:east|turn)(?:[-.])/.test(file)));
    s.renderer.render(15,0,0,false);
    assert(s.draws.some(draw=>draw.src==='assets/atmosphere/hd/earth-europe-turn-hd.webp'));
    s.draws.length=0;s.renderer.render(25.32,0,0,false);
    assert(s.draws.some(draw=>draw.src==='assets/atmosphere/hd/earth-palace-4k.webp'));
  }finally{s.renderer.dispose();}
});

test('a later Earth context loss waits for the actual new atlas and never substitutes two endpoint plates',async()=>{
  const s=await rendererFixture({holdAtlas:true});
  try{
    assert(!s.requested.some(file=>file.endsWith('/earth-europe-turn-hd.webp')));
    s.loseEarth();assert.equal(s.renderer.canRender(15),false);
    await Promise.resolve();assert(s.requested.includes('assets/atmosphere/hd/earth-europe-turn-hd.webp'));
    assert.equal(s.renderer.canRender(15),false);
    await s.resolveAtlas();
    assert.equal(s.renderer.canRender(15),true);
    s.renderer.render(15,0,0,false);
    assert(s.draws.some(draw=>draw.src==='assets/atmosphere/hd/earth-europe-turn-hd.webp'));
    assert.equal(s.renderer.diagnostics().missingOrbitFallbackFrames,0);
  }finally{s.renderer.dispose();}
});

test('an unavailable route atlas remains a visible source failure rather than qualifying an endpoint dissolve',async()=>{
  const s=await rendererFixture({orbitReady:false,failAtlas:true});
  try{
    assert.equal(s.renderer.canRender(15),false);
    assert(s.renderer.diagnostics().failedImages.includes('hd/earth-europe-turn-hd.webp'));
    s.renderer.render(15,0,0,false); // Deliberate guard bypass must remain disqualifying evidence.
    assert.equal(s.renderer.diagnostics().missingOrbitFallbackFrames,1);
    assert(!s.draws.some(draw=>/earth-(?:west|palace-4k)/.test(draw.src)));
  }finally{s.renderer.dispose();}
});

test('a missing default journey is observable and cannot silently select Temple imagery or weather',()=>{
  const window={location:{search:''}};runInNewContext(renderCode,{window});
  assert.throws(()=>window.ZTAtmosphere.create({}),/Forbidden City journey/);
  assert.throws(()=>runInNewContext(weatherCode,{window:{location:{search:''}},Intl,Date}),/Forbidden City coordinates/);
});

test('high-density phone landscape paints the opaque departure crop in the same frame',async()=>{
  const s=await rendererFixture({width:844,height:390,dpr:3});
  try{
    s.renderer.render(22.96,0,0,false);
    const crop=s.draws.find(draw=>draw.src.endsWith('/palace-88-hd.webp'));
    assert(crop,'the 88 km registered original reaches the output canvas');
    assert.deepEqual(crop.args.slice(4),[0,0,844,390]);
  }finally{s.renderer.dispose();}
});

test('failed Palace photography is recorded and uses Palace geography without requesting old landmark images',async()=>{
  const s=await rendererFixture({failPalace:true,search:'?palaceLayout=album'});
  try{
    assert.equal(s.renderer.canRender(19.5),true);
    s.renderer.render(19.5,0,0,false);
    assert(s.renderer.diagnostics().failedImages.includes('hd/beijing-palace-wide.jpg'));
    assert.equal(s.renderer.diagnostics().beijingScene,'palace');
    assert.equal(s.opening.dataset.beijingPalace,'false');
    assert(s.photos.some(group=>group.options.key==='region'&&group.planes.some(p=>p.image.src.includes('/palace-'))));
    assert(!s.requested.includes(oldHero));assert(!s.requested.includes('assets/atmosphere/beijing.webp'));
    assert(!s.draws.some(draw=>draw.src===oldHero||draw.src==='assets/atmosphere/beijing.webp'));
  }finally{s.renderer.dispose();}
});

async function weatherFixture(search,city='beijing',oldCache=false){
  const calls=[],keys=[],storage=new Map();
  if(oldCache)storage.set('zt-beijing-weather-v2',JSON.stringify({at:Date.now(),current:{weather_code:73,temperature_2m:-7}}));
  const node=()=>({style:{},dataset:{},append(){},setAttribute(){},remove(){}});
  const before={parentNode:{insertBefore(){}}};
  const window={location:{search},localStorage:{getItem:key=>{keys.push(key);return storage.get(key)||null;},setItem:(key,value)=>storage.set(key,value)},
    fetch:async(url,options)=>{calls.push({url,options});return {ok:true,json:async()=>({current:{weather_code:0,temperature_2m:4,is_day:1}})};}
  };
  const context={window,document:{createElement:node},Intl,Date,AbortController,setTimeout,clearTimeout};
  runInNewContext(journeyCode,context);runInNewContext(weatherCode,context);
  const weather=window.ZTBeijingWeather.create(before,city);await weather.ready;
  return {calls,keys,weather,storage};
}

test('actual weather request coordinates and cache namespace follow the selected destination and local timezone',async()=>{
  for(const [search,city,expected,cacheKey] of [
    ['', 'beijing',palace,'zt-beijing-weather-palace-v1'],
    ['?beijingScene=temple','beijing',temple,'zt-beijing-weather-v2'],
    ['', 'santiago',{lat:-33.417,lon:-70.607,zone:'America/Santiago'},'zt-santiago-weather-v2']
  ]){
    const s=await weatherFixture(search,city,city==='beijing'&&!search);
    try{
      assert.equal(s.calls.length,1,'an old Temple cache must not satisfy the new Palace coordinate');
      const url=new URL(s.calls[0].url);near(Number(url.searchParams.get('latitude')),expected.lat);near(Number(url.searchParams.get('longitude')),expected.lon);
      assert.equal(url.searchParams.get('timezone'),expected.zone);assert.equal(s.calls[0].options.credentials,'omit');
      assert(s.keys.every(key=>key===cacheKey));assert(s.storage.has(cacheKey));
    }finally{s.weather.dispose();}
  }
});

test('actual unfold prewarm, real sphere and digital points share one immutable Palace origin',()=>{
  const width=1440,height=900,prewarmed=[],pointDraws=[],sphereDraws=[];
  const samples=[[-70.607,-33.417],[palace.lon,palace.lat],[0,0]];
  const data={n:samples.length,projection:{x:23,y:5,k:width/400,ax:width/2,ay:height/2},rect:{left:13,top:19,width:width-26,height:height-38},
    wx:samples.map(p=>p[0]),wy:samples.map(p=>geo.millerY(p[1])),r:samples.map(()=>1.25),a:samples.map(()=>1),x:[],y:[]};
  const window={ZT:{geo,map:{dots:()=>data}},ZTPoints:{create:()=>({prepare:()=>true,prewarm:p=>{prewarmed.push(p);return {status:'completed'};},draw:(_c,p)=>{pointDraws.push(p);return true;},dispose(){}})}};
  const context=new Proxy({canvas:{width:width*2,height:height*2},createLinearGradient:()=>({addColorStop(){}})},{get:(target,key)=>key in target?target[key]:()=>{}});
  class Path2D{moveTo(){}lineTo(){}arc(){}}
  runInNewContext(unfoldCode,{window,document:{getElementById:()=>({id:'map-base'})},Path2D});
  const origin={...palace},renderer=window.ZTUnfold.create(undefined,{origin});origin.lat=0;origin.lon=0;
  try{
    renderer.prewarm(width,height,width*2,height*2);
    const orbit={draw(...args){sphereDraws.push(args);return true;}};
    renderer.draw(context,25.4,width,height,orbit,null);
    renderer.draw(context,26.5,width,height,orbit,null);
    assert.equal(prewarmed.length,1);assert(pointDraws.length>0);assert(sphereDraws.length>0);
    for(const p of [prewarmed[0],...pointDraws]){
      near(p.lonRad,palace.lon*Math.PI/180);near(p.sinLatitude,Math.sin(palace.lat*Math.PI/180));near(p.cosLatitude,Math.cos(palace.lat*Math.PI/180));
      assert.equal(p.pixelWidth,width*2);assert.equal(p.pixelHeight,height*2);
    }
    for(const args of sphereDraws){near(args[6],palace.lat);near(args[7],palace.lon);near(args[5],Math.min(width,height)*.432);}
  }finally{renderer.dispose();}
});


test('only a visible loading preview with headroom stages photos, without reducing physical pixels',async()=>{
  for(const [dpr,deviceMemory,preview,search,expected] of [
    [1,8,true,'',true],[1.5,8,true,'',true],[2,8,true,'',false],
    [1,4,true,'',false],[1,8,false,'',false],[1,8,true,'?cut=classic',false]
  ]){
    const film=await rendererFixture({width:1280,height:720,dpr,preview,deviceMemory,search});
    try{
      assert.equal(film.stages.includes('stage'),expected);
      assert.equal(film.stages.at(-1),'finish');
      assert.equal(film.stage.width,1280*dpr);
      assert.equal(film.stage.height,720*dpr);
      const first='assets/atmosphere/hd/palace-region-hd.webp';
      assert.equal(film.requested.filter(f=>f===first).length,1);
    }finally{film.renderer.dispose();}
  }
});
