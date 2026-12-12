import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {createHash} from 'node:crypto';
import {buildFlightSourceInit58,installFlightSourceObserver58} from '../build/flight-source-observer58.mjs';
import {installFlightLifecycle57} from '../build/flight-lifecycle-probe.mjs';
import {FLIGHT_LIFECYCLE_POLICY} from '../build/flight-lifecycle-contract.mjs';
import {assessFlightPhotoAccounting58,assessFlightPhotoSources58,expectedFlightPhotoSpec58,FLIGHT_PHOTO_HEADS58,FLIGHT_PHOTO_MANIFEST58_VERSION,readImageHeader58,readFlightPhotoManifest58,revalidateFlightPhotoManifest58} from '../build/flight-source-evidence58.mjs';

const origin='http://127.0.0.1:58123',viewport={width:1280,height:720,dpr:1},base='assets/atmosphere/',hd=base+'hd/';
const clone=x=>JSON.parse(JSON.stringify(x));
const plainProbe=function originalFullPlaybackProbe(){window.originalProbeCalls=(window.originalProbeCalls||0)+1;};

function fixture(options={}){
  let tick=0;const calls=[],markers={render:{kind:'render-result'},preview:{kind:'preview-result'},draw:{kind:'draw-result'},begin:{kind:'begin-result'},end:{kind:'end-result'},resize:{kind:'resize-result'},dispose:{kind:'dispose-result'}};
  class Element{remove(){calls.push({name:'remove',thisValue:this,args:[...arguments]});this.isConnected=false;}}
  const context=vm.createContext({performance:{timeOrigin:1234,now:()=>++tick},location:{origin},Element,setTimeout:function(){calls.push({name:'timer',thisValue:this,args:[...arguments]});return 7;}});
  context.window=context;if(options.beforeInstall)options.beforeInstall(context);
  vm.runInContext(buildFlightSourceInit58(plainProbe).content,context);
  let photo,renderer;
  const originalPhoto={
    resize:function(){calls.push({name:'resize',thisValue:this,args:[...arguments]});if(options.resizeThrow)throw options.resizeThrow;return markers.resize;},
    beginFrame:function(){calls.push({name:'begin',thisValue:this,args:[...arguments]});if(options.beginThrow)throw options.beginThrow;return markers.begin;},
    draw:function(planes){calls.push({name:'draw',thisValue:this,args:[...arguments]});if(options.drawThrow)throw options.drawThrow;return options.drawReturn?options.drawReturn(...arguments):Array.isArray(planes)&&planes.length?markers.draw:false;},
    endFrame:function(){calls.push({name:'end',thisValue:this,args:[...arguments]});if(options.endThrow)throw options.endThrow;return markers.end;},
    dispose:function(){calls.push({name:'photoDispose',thisValue:this,args:[...arguments]});if(options.photoDisposeThrow)throw options.photoDisposeThrow;return markers.dispose;}
  };
  let action=()=>{},previewAction=()=>{};
  const originalRenderer={
    render:function(t){calls.push({name:'render',thisValue:this,args:[...arguments]});if(options.renderThrow)throw options.renderThrow;photo.beginFrame();action(t);if(!options.omitEnd)photo.endFrame();return markers.render;},
    preview:function(){calls.push({name:'preview',thisValue:this,args:[...arguments]});if(options.previewThrow)throw options.previewThrow;previewAction();return markers.preview;},
    dispose:function(){calls.push({name:'rendererDispose',thisValue:this,args:[...arguments]});if(options.rendererDisposeThrow)throw options.rendererDisposeThrow;photo.dispose();return markers.dispose;}
  };
  const photosApi={create:function(){calls.push({name:'photoCreate',thisValue:this,args:[...arguments]});if(options.photoCreateThrow)throw options.photoCreateThrow;return originalPhoto;}};
  const atmosphereApi={create:function(){calls.push({name:'rendererCreate',thisValue:this,args:[...arguments]});if(options.createThrow)throw options.createThrow;photo=context.ZTPhotos.create('original-parent');return originalRenderer;}};
  const opening=new Element();opening.isConnected=true;
  const canvas={closest:function(selector){assert.equal(selector,'#opening');return opening;}},createArg={argument:'identity'};
  if(!options.noApis){context.ZTPhotos=photosApi;context.ZTAtmosphere=atmosphereApi;
    if(!options.noCreate){renderer=context.ZTAtmosphere.create(canvas,createArg);photo.resize(viewport.width,viewport.height);}}
  return {context,calls,markers,originalPhoto,originalRenderer,photosApi,atmosphereApi,canvas,createArg,opening,
    get photo(){return photo;},get renderer(){return renderer;},setAction(fn){action=fn;},setPreviewAction(fn){previewAction=fn;},
    snapshot(){return clone(context.__flightPhotoSources58?.snapshot());},life(){return clone(context.__flightLifecycle57?.snapshot());}};
}
function image(path,width=4096,height=2305){return {src:path,currentSrc:origin+'/'+path,naturalWidth:width,naturalHeight:height,complete:true,getAttribute(name){return name==='src'?this.src:null;}};}
function plane(im,extra={}){return {image:im,x:0,y:0,width:1280,height:720,...extra};}
function frame(f,t,entries){f.setAction(()=>{for(const [group,planes,options]of entries)f.photo.draw(planes,{key:group,...options});});f.renderer.render(t,0,0,true);}
function manifest(policy='palace58',vp=viewport){
  // Synthetic host fixtures test policy/accounting only. They are never passed
  // off as actual files or a successful original-byte read.
  const spec=expectedFlightPhotoSpec58(policy,vp),head=FLIGHT_PHOTO_HEADS58[policy]??'1234567890123456789012345678901234567890',files={};
  for(const [path,s]of Object.entries(spec.files)){const dims=s.expectedDisplay??[4096,2305],raw=s.expectedRaw??dims;files[path]={...s,width:dims[0],height:dims[1],rawWidth:raw[0],rawHeight:raw[1],orientation:s.expectedOrientation,bytes:s.expectedBytes??100,sha256:s.expectedSha256??'a'.repeat(64),gitBlob:s.expectedGitBlob??'b'.repeat(40),issues:[],qualified:true};}
  return {version:FLIGHT_PHOTO_MANIFEST58_VERSION,head,actualHead:head,policy,viewport:clone(vp),files,manifests:{},readErrors:[],qualified:true,selectedBeijing:spec.selectedBeijing,selectedVariant:spec.selectedVariant};
}
function sourceFixture(policy='palace58',vp=viewport){
  const m=manifest(policy,vp),f=fixture(),images=new Map();f.photo.resize(vp.width,vp.height);
  const p=(path,extra={})=>{const file=m.files[path];if(!images.has(path))images.set(path,image(path,file.width,file.height));return plane(images.get(path),{width:vp.width,height:vp.height,...extra});};
  const region=role=>Object.values(m.files).filter(x=>x.role===role).map(x=>p(x.path));
  frame(f,2,[['region',region('santiago-region')]]);
  const city=policy==='main99'?[p(hd+'santiago-p0-hd.webp'),p(hd+'santiago-p1-hd.webp'),p(base+'mist.webp',{mode:'mist',alpha:.16}),p(base+'mist.webp',{mode:'mist',alpha:.16}),p(hd+'santiago-p2-hd.webp')]:[p(hd+(policy==='snowline'?'santiago-alpenglow.jpg':'santiago-cinema.webp'))];
  frame(f,5,[['santiago',city]]);
  const andes=[p(hd+'andes-p0-hd.webp'),p(hd+'andes-p1-hd.webp'),p(hd+'andes-p2-hd.webp'),p(base+'mist.webp',{mode:'mist',alpha:.32}),p(base+'mist.webp',{mode:'mist',alpha:.32}),p(hd+'andes-p3-hd.webp')];
  frame(f,10,[['andes',andes]]);
  frame(f,16.5,[['region',region('beijing-region')]]);
  frame(f,19,[['beijing',[p(m.selectedBeijing)]]]);
  frame(f,32.6,[]);
  return {f,m,p,andes,region,raw:()=>f.snapshot(),assess:()=>assessFlightPhotoSources58(f.snapshot(),m,{viewport:vp,origin})};
}

test('58 bootstrap uses exact original57 once, retains original probe bytes and adds no timer',()=>{
  const init=buildFlightSourceInit58(plainProbe),second=buildFlightSourceInit58(plainProbe),f=fixture();
  assert.equal(init.content,second.content);assert.ok(init.content.endsWith('('+plainProbe.toString()+')();'));
  assert.equal(init.lifecycleSourceSha256,createHash('sha256').update(installFlightLifecycle57.toString()).digest('hex'));
  assert.equal(f.context.originalProbeCalls,1);assert.equal(f.calls.filter(x=>x.name==='timer').length,0);
  const raw=f.snapshot();assert.equal(raw.installation,'installed');assert.equal(raw.lifecycleInstallerCalls,1);assert.equal(f.life().installations,1);assert.equal(raw.atmosphereOwned,true);assert.equal(raw.photosOwned,true);
  frame(f,32.6,[]);assert.equal(f.life().finalRenderCount,1);assert.ok(f.life().finalRenderReturnAt>0);assert.equal(assessFlightPhotoAccounting58(f.snapshot()).qualified,true);
});

test('original this, arguments, objects and all return identities are forwarded once',()=>{
  const f=fixture(),sentinel={same:'object'},im=image(hd+'andes-p0-hd.webp');
  assert.equal(f.calls.filter(x=>x.name==='rendererCreate').length,1);assert.equal(f.calls.find(x=>x.name==='rendererCreate').thisValue,f.atmosphereApi);assert.equal(f.calls.find(x=>x.name==='rendererCreate').args[1],f.createArg);
  assert.equal(f.calls.find(x=>x.name==='photoCreate').thisValue,f.photosApi);
  f.setAction(()=>{assert.equal(f.photo.draw.call(sentinel,[plane(im)],{key:'andes'},sentinel),f.markers.draw);});
  assert.equal(f.renderer.render.call(sentinel,10,7,8,true,sentinel),f.markers.render);
  assert.equal(f.calls.find(x=>x.name==='render').thisValue,sentinel);assert.equal(f.calls.find(x=>x.name==='render').args.at(-1),sentinel);
  assert.equal(f.calls.find(x=>x.name==='draw').thisValue,sentinel);assert.equal(f.calls.find(x=>x.name==='draw').args.at(-1),sentinel);
  assert.equal(f.renderer.preview.call(sentinel,1,sentinel),f.markers.preview);assert.equal(f.calls.find(x=>x.name==='preview').thisValue,sentinel);
  assert.equal(f.photo.resize.call(sentinel,1280,720,sentinel),f.markers.resize);assert.equal(f.calls.filter(x=>x.name==='resize').at(-1).thisValue,sentinel);
  assert.equal(f.renderer.dispose.call(sentinel,sentinel),f.markers.dispose);assert.equal(f.calls.find(x=>x.name==='rendererDispose').thisValue,sentinel);
  assert.equal(f.calls.filter(x=>x.name==='draw').length,1);assert.equal(f.calls.filter(x=>x.name==='photoDispose').length,1);
});

test('original thrown objects are unchanged for create/render/preview/draw/begin/end/resize/dispose',()=>{
  for(const field of ['createThrow','photoCreateThrow']){const error={field},f=fixture({[field]:error,noCreate:true});assert.throws(()=>f.context.ZTAtmosphere.create(f.canvas),x=>x===error);assert.equal(f.snapshot().rendererCreateThrows,1);}
  for(const [field,invoke]of [
    ['renderThrow',f=>f.renderer.render(10)],['previewThrow',f=>f.renderer.preview()],['drawThrow',f=>frame(f,10,[['andes',[plane(image(hd+'andes-p0-hd.webp'))]]])],
    ['beginThrow',f=>f.renderer.render(10)],['endThrow',f=>f.renderer.render(10)],['rendererDisposeThrow',f=>f.renderer.dispose()],['photoDisposeThrow',f=>f.photo.dispose()]
  ]){const error={field},f=fixture({[field]:error});assert.throws(()=>invoke(f),x=>x===error);assert.equal(f.calls.filter(x=>x.name===({renderThrow:'render',previewThrow:'preview',drawThrow:'draw',beginThrow:'begin',endThrow:'end',rendererDisposeThrow:'rendererDispose',photoDisposeThrow:'photoDispose'}[field])).length,1);}
  const error={resize:true};assert.throws(()=>fixture({resizeThrow:error}),x=>x===error);
});

test('same-group additional truthy calls and multiple groups all close and retain final ownership',()=>{
  const f=fixture(),a=plane(image(hd+'andes-p0-hd.webp')),b=plane(image(hd+'andes-p1-hd.webp',4096,1691));
  frame(f,10,[['andes',[a]],['ridge-crest',[b]],['andes',[a]]]);frame(f,10.2,[['andes',[a]],['ridge-crest',[b]],['andes',[a]]]);
  const raw=f.snapshot(),check=assessFlightPhotoAccounting58(raw);assert.deepEqual(check.issues,[]);
  assert.equal(raw.successfulDrawCalls,6);assert.equal(raw.sameGroupAdditionalSuccesses,2);assert.equal(raw.records.reduce((n,r)=>n+r.count,0),6);
  assert.deepEqual(raw.successes.map(e=>e.finalAtEndFrame),[false,true,true,false,true,true]);assert.equal(raw.records.length,3);
});

test('a later empty false does not erase an earlier successful same-group submission',()=>{
  const f=fixture();frame(f,10,[['andes',[plane(image(hd+'andes-p0-hd.webp'))]],['andes',[]]]);
  const raw=f.snapshot();assert.equal(raw.successes[0].status,'committed');assert.equal(raw.successes[0].finalAtEndFrame,true);assert.equal(raw.emptyFalseDrawCalls,1);assert.deepEqual(assessFlightPhotoAccounting58(raw).issues,[]);
});

test('original99 preview empty draw has a closed separate ledger, never a movie source',()=>{
  const f=fixture();f.setPreviewAction(()=>{f.photo.beginFrame();f.photo.draw([],{key:'region'});f.photo.endFrame();});f.renderer.preview();frame(f,32.6,[]);
  const raw=f.snapshot();assert.deepEqual(assessFlightPhotoAccounting58(raw).issues,[]);assert.equal(raw.outcomes[0].contextKind,'preview');assert.equal(raw.outcomes[0].t,null);assert.equal(raw.previewCalls,1);assert.equal(raw.renderCalls,1);
  const m=manifest();assert.equal(assessFlightPhotoSources58(raw,m,{viewport,origin}).requiredMovieSources.andesComplete,false);
});

test('preview truthy sources cannot satisfy missing movie sources',()=>{
  const s=sourceFixture();s.f.setPreviewAction(()=>{s.f.photo.beginFrame();s.f.photo.draw(s.andes,{key:'andes'});s.f.photo.endFrame();});s.f.renderer.preview();
  const raw=s.raw(),movie=raw.records.find(r=>r.group==='andes'&&r.contextKind==='render');
  // A consistent event/record mutation is unnecessary for qualification: even
  // the intact preview-only ledger cannot supply required movie source evidence.
  const f=fixture();f.setPreviewAction(()=>{f.photo.beginFrame();f.photo.draw(s.andes,{key:'andes'});f.photo.endFrame();});f.renderer.preview();frame(f,32.6,[]);
  const checked=assessFlightPhotoSources58(f.snapshot(),s.m,{viewport,origin});assert.equal(checked.accounting.qualified,true);assert.equal(checked.requiredMovieSources.andesComplete,false);assert.ok(movie);
});

test('only strict false with actual empty Array is a known original no-op',()=>{
  const values=[undefined,null,0,-0,NaN,0n,''];
  for(const value of values){const f=fixture({drawReturn:()=>value});frame(f,10,[['andes',[]]]);const raw=f.snapshot();assert.equal(raw.falseDrawCalls,1);assert.equal(raw.emptyFalseDrawCalls,0);assert.equal(assessFlightPhotoAccounting58(raw).qualified,false);}
  for(const planes of [[plane(image(hd+'andes-p0-hd.webp'))],{length:0},null]){const f=fixture({drawReturn:()=>false});frame(f,10,[['andes',planes]]);assert.equal(f.snapshot().emptyFalseDrawCalls,0);assert.equal(assessFlightPhotoAccounting58(f.snapshot()).qualified,false);}
});

test('every unframed truthy and falsy call remains visible and disqualifies completeness',()=>{
  for(const planes of [[plane(image(hd+'andes-p0-hd.webp'))],[]]){const f=fixture();f.photo.draw(planes,{key:'andes'});const raw=f.snapshot();assert.equal(raw.unframedDrawCalls,1);assert.equal(raw.drawCalls,1);assert.equal(assessFlightPhotoAccounting58(raw).qualified,false);}
});

test('successful-source metadata getter failure does not change original return or invent a record',()=>{
  const f=fixture(),im=image(hd+'andes-p0-hd.webp');Object.defineProperty(im,'currentSrc',{get(){throw Error('metadata fault');}});
  f.setAction(()=>assert.equal(f.photo.draw([plane(im)],{key:'andes'}),f.markers.draw));f.renderer.render(10);
  const raw=f.snapshot();assert.equal(raw.successfulDrawCalls,1);assert.equal(raw.successes[0].status,'metadata-pending');assert.ok(raw.observerErrorCount>0);assert.equal(assessFlightPhotoAccounting58(raw).qualified,false);
});

test('missing, duplicate and throwing endFrame preserve abandoned successes and fail',()=>{
  for(const kind of ['missing','duplicate','throw']){const error={kind},f=fixture({omitEnd:kind==='missing',endThrow:kind==='throw'?error:null});f.setAction(()=>{f.photo.draw([plane(image(hd+'andes-p0-hd.webp'))],{key:'andes'});if(kind==='duplicate')f.photo.endFrame();});
    if(kind==='throw')assert.throws(()=>f.renderer.render(10),x=>x===error);else f.renderer.render(10);
    const raw=f.snapshot();assert.equal(raw.successfulDrawCalls,1);assert.equal(raw.successes.length,1);assert.equal(assessFlightPhotoAccounting58(raw).qualified,false);
    if(kind!=='duplicate')assert.equal(raw.pendingDropped,1);
  }
});

test('reentrant original render is forwarded but never qualifies a closed source ledger',()=>{
  const f=fixture();let nested=false;f.setAction(()=>{if(!nested){nested=true;f.renderer.render(10.1);}});f.renderer.render(10);
  assert.equal(f.calls.filter(x=>x.name==='render').length,2);assert.equal(f.snapshot().reentrantContexts,1);assert.equal(assessFlightPhotoAccounting58(f.snapshot()).qualified,false);
});

test('foreign accessors, preexisting57 and replaced owned descriptors fail closed',()=>{
  for(const beforeInstall of [c=>Object.defineProperty(c,'ZTAtmosphere',{configurable:true,get(){return undefined;},set(){}}),c=>Object.defineProperty(c,'__flightLifecycle57',{value:{version:'flight-lifecycle57-v1'}})]){
    const f=fixture({beforeInstall,noApis:true});assert.equal(f.snapshot().installation,'blocked');assert.equal(f.snapshot().lifecycleInstallerCalls,0);assert.equal(assessFlightPhotoAccounting58(f.snapshot()).qualified,false);
  }
  for(const name of ['ZTAtmosphere','ZTPhotos']){const f=fixture();frame(f,32.6,[]);Object.defineProperty(f.context,name,{configurable:true,value:f.context[name]});assert.equal(assessFlightPhotoAccounting58(f.snapshot()).qualified,false);}
});

test('duplicate58 installation does not reinstall57 and cannot qualify',()=>{
  const f=fixture();vm.runInContext('('+installFlightSourceObserver58.toString()+')('+installFlightLifecycle57.toString()+','+JSON.stringify(FLIGHT_LIFECYCLE_POLICY)+')',f.context);
  assert.equal(f.snapshot().installations,2);assert.equal(f.life().installations,1);assert.equal(assessFlightPhotoAccounting58(f.snapshot()).qualified,false);
});

test('record cap records truncation and abandoned success instead of silently dropping it',()=>{
  const f=fixture(),im=image(hd+'andes-p0-hd.webp');f.setAction(()=>{for(let i=0;i<513;i++)f.photo.draw([plane(im)],{key:'fixed-cap-'+i});});f.renderer.render(10);
  const raw=f.snapshot();assert.equal(raw.successfulDrawCalls,513);assert.equal(raw.successes.length,513);assert.equal(raw.records.length,512);assert.equal(raw.pendingDropped,1);assert.equal(raw.truncated,true);assert.equal(assessFlightPhotoAccounting58(raw).qualified,false);
});

test('source currentSrc and intrinsic changes create separate source revisions',()=>{
  const f=fixture(),im=image(hd+'andes-p0-hd.webp');frame(f,10,[['andes',[plane(im)]]]);im.src=hd+'andes-p1-hd.webp';im.currentSrc=origin+'/'+im.src;im.naturalHeight=1691;frame(f,10.1,[['andes',[plane(im)]]]);
  const raw=f.snapshot();assert.equal(raw.sources.length,2);assert.equal(raw.sources[0].id,raw.sources[1].id);assert.deepEqual(raw.sources.map(x=>x.revision),[0,1]);assert.deepEqual(assessFlightPhotoAccounting58(raw).issues,[]);
});

test('accounting tampering cannot pass by retaining only total compressed count',()=>{
  const f=fixture();frame(f,10,[['andes',[plane(image(hd+'andes-p0-hd.webp'))]],['ridge-crest',[plane(image(hd+'andes-p3-hd.webp',3396,1698))]]]);const original=f.snapshot();
  const mutations=[r=>{r.records[0].count=2;r.records[1].count=0;},r=>r.successes.pop(),r=>r.contexts[0].drawSerials.pop(),r=>r.records[0].firstT=11,r=>r.successes[0].finalAtEndFrame=false,r=>r.successfulDrawCalls=NaN,r=>r.drawCalls=Infinity,r=>delete r.pendingDropped,r=>r.records.push(null),r=>r.records[0].sources=null];
  for(const mutate of mutations){const raw=clone(original);mutate(raw);assert.equal(assessFlightPhotoAccounting58(raw).qualified,false);}
});

test('three exact version policies retain distinct original source workloads',()=>{
  for(const policy of ['main99','flight55','palace58']){const s=sourceFixture(policy),checked=s.assess();assert.deepEqual(checked.issues,[]);assert.equal(checked.qualified,true);assert.equal(checked.fullFilmAcceptance,false);assert.equal(checked.visiblePixelAcceptance,false);assert.equal(checked.physicalGpuFpsAcceptance,false);assert.equal(checked.domain.otherOrientationNaturalFilm,'unverified');}
});

test('snowline evidence binds both native photographs and rejects altered source hashes',()=>{
  for(const vp of [viewport,{width:390,height:844,dpr:2}]){
    for(const [file,width,height] of [['santiago-alpenglow.jpg',5760,3840],['beijing-palace-snow.jpg',7291,4861]]){
      const s=sourceFixture('snowline',vp),photo=s.m.files[hd+file];
      assert.equal(s.assess().qualified,true);
      assert.deepEqual([photo.width,photo.height],[width,height]);
      photo.sha256='f'.repeat(64);
      assert.equal(s.assess().qualified,false);
    }
  }
});

test('portrait policy requires EXIF-oriented axis dimensions and cannot borrow wide-film evidence',()=>{
  const vp={width:390,height:844,dpr:3},s=sourceFixture('palace58',vp),checked=s.assess();assert.deepEqual(checked.issues,[]);assert.equal(checked.domain.selectedBeijing,hd+'beijing-palace-axis.jpg');
  const wide=sourceFixture();assert.equal(assessFlightPhotoSources58(wide.raw(),wide.m,{viewport:vp,origin}).qualified,false);
  s.m.files[s.m.selectedBeijing].width=4000;s.m.files[s.m.selectedBeijing].height=3000;assert.equal(s.assess().qualified,false);
});

test('transient same-group selected photo cannot satisfy a later nonpositive final source',()=>{
  const s=sourceFixture();const f=fixture();for(const c of s.raw().contexts){if(c.t===19)continue;if(c.t===2)frame(f,2,[['region',s.region('santiago-region')]]);if(c.t===5)frame(f,5,[['santiago',[s.p(hd+'santiago-cinema.webp')]]]);if(c.t===10)frame(f,10,[['andes',s.andes]]);if(c.t===16.5)frame(f,16.5,[['region',s.region('beijing-region')]]);}
  frame(f,19,[['beijing',[s.p(s.m.selectedBeijing)]],['beijing',[s.p(s.m.selectedBeijing,{alpha:0})]]]);
  const checked=assessFlightPhotoSources58(f.snapshot(),s.m,{viewport,origin});assert.equal(checked.accounting.qualified,true);assert.equal(checked.requiredMovieSources.beijingComplete,false);assert.equal(checked.qualified,false);
});

test('missing mist multiplicity, regional level, original bytes or server origin never qualify',()=>{
  const s=sourceFixture();const original=s.raw();
  for(const mutation of [r=>{const x=r.records.find(x=>x.group==='andes').sources;x[4].eligible=false;},r=>{const x=r.records.find(x=>x.group==='region'&&x.firstT===16.5).sources;x[0].eligible=false;}]){const raw=clone(original);mutation(raw);assert.equal(assessFlightPhotoSources58(raw,s.m,{viewport,origin}).qualified,false);}
  const changed=clone(s.m);changed.files[hd+'andes-p0-hd.webp'].gitBlob='0'.repeat(40);assert.equal(assessFlightPhotoSources58(original,changed,{viewport,origin}).qualified,false);
  assert.equal(assessFlightPhotoSources58(original,s.m,{viewport,origin:'https://foreign.invalid'}).qualified,false);
});

test('image header reader accepts native WebP variants and JPEG EXIF6 without pixel decoding',()=>{
  const riff=(kind,payload)=>{const b=Buffer.alloc(20+payload.length+(payload.length&1));b.write('RIFF');b.writeUInt32LE(b.length-8,4);b.write('WEBP',8);b.write(kind,12);b.writeUInt32LE(payload.length,16);payload.copy(b,20);return b;};
  const vp8x=Buffer.alloc(10);vp8x.writeUIntLE(4095,4,3);vp8x.writeUIntLE(2304,7,3);assert.deepEqual(readImageHeader58(riff('VP8X',vp8x)),{format:'WEBP',rawWidth:4096,rawHeight:2305,orientation:1,width:4096,height:2305});
  const vp8l=Buffer.alloc(5);vp8l[0]=0x2f;vp8l.writeUInt32LE((1690<<14)|4095,1);assert.equal(readImageHeader58(riff('VP8L',vp8l)).height,1691);
  const vp8=Buffer.alloc(10);vp8.set([0x9d,1,0x2a],3);vp8.writeUInt16LE(640,6);vp8.writeUInt16LE(180,8);assert.equal(readImageHeader58(riff('VP8 ',vp8)).width,640);
  const exif=Buffer.alloc(32);exif.write('Exif\0\0',0,'binary');exif.write('II',6);exif.writeUInt16LE(42,8);exif.writeUInt32LE(8,10);exif.writeUInt16LE(1,14);exif.writeUInt16LE(274,16);exif.writeUInt16LE(3,18);exif.writeUInt32LE(1,20);exif.writeUInt16LE(6,24);
  const segment=(marker,payload)=>{const b=Buffer.alloc(payload.length+4);b[0]=255;b[1]=marker;b.writeUInt16BE(payload.length+2,2);payload.copy(b,4);return b;};
  const sof=Buffer.alloc(6);sof[0]=8;sof.writeUInt16BE(3000,1);sof.writeUInt16BE(4000,3);sof[5]=3;
  const jpeg=Buffer.concat([Buffer.from([255,216]),segment(225,exif),segment(192,sof),Buffer.from([255,217])]);assert.deepEqual(readImageHeader58(jpeg),{format:'JPEG',rawWidth:4000,rawHeight:3000,orientation:6,width:3000,height:4000});
  assert.throws(()=>readImageHeader58(jpeg.subarray(0,20)));assert.throws(()=>readImageHeader58(Buffer.from('not an image')));
});

test('manifest reader fails wrong exact policy before any asset read; recheck refuses open browser',async()=>{
  const invalid=await readFlightPhotoManifest58('/path-that-does-not-exist',{head:FLIGHT_PHOTO_HEADS58.main99,policy:'flight55',viewport});assert.equal(invalid.qualified,false);assert.match(invalid.readErrors[0],/Policy does not match/);assert.deepEqual(invalid.files,{});
  const blocked=await revalidateFlightPhotoManifest58('/path-that-does-not-exist',manifest(),{browserClosed:false,serverClosed:true});assert.equal(blocked.qualified,false);assert.equal(blocked.blocked,true);assert.equal(blocked.filesRead,0);
  const missing=await revalidateFlightPhotoManifest58('/path-that-does-not-exist',manifest(),{browserClosed:true});assert.equal(missing.blocked,true);assert.equal(missing.filesRead,0);
});
