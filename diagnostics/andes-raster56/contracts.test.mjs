import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {metadataIssues,metadataPair,affinePair,disposeIssues} from './contracts.mjs';
import {INPUT_SHA,PARENT_SHA,CANDIDATE_PHOTOS_SHA,withTimeout} from './run.mjs';
import {exactDifferences,webpDimensions} from './generate-inputs.mjs';

const inputBytes=readFileSync(new URL('./inputs-01/draw-inputs.json',import.meta.url)),inputs=JSON.parse(inputBytes),origin='http://127.0.0.1:34567';
const clone=value=>structuredClone(value),frame=inputs.frames[0];
function fixture(arm){
  let id=0;
  const node=(className,childCount=0)=>({nodeId:++id,tag:className==='flight-photo-plane'?'IMG':'DIV',className,attributes:[['class',className]],inline:[],rawCssText:'',
    computed:{transform:'none','will-change':'auto'},rect:{x:0,y:0,left:0,top:0,right:1280,bottom:720,width:1280,height:720},childCount});
  const metadata={id:frame.id,query:arm==='A'?'':'?andesRasterHints=auto',viewport:{width:1280,height:720,dpr:1,visualWidth:1280,visualHeight:720,visualScale:1,viewportMeta:'width=device-width,initial-scale=1'},
    html:node('js is-opening'),body:node(''),stage:node('opening'),root:node('flight-photo-layer',3),canvases:[{...node('flight-stage'),width:1280,height:720}],
    sources:inputs.browserAssets.map(a=>({src:a.src,srcAttribute:a.src,absoluteSrc:new URL(a.src,origin+'/').href,currentSrc:new URL(a.src,origin+'/').href,srcset:null,complete:true,naturalWidth:a.width,naturalHeight:a.height,decoding:'async',expectedSha256:a.sha256})),
    groups:[],drawOutcomes:frame.draws.map(d=>d.returned),diagnostics:{directPhotoFrames:1},metadataPhase:'after-first-ordinary-native-PNG'};
  for(const warm of inputs.originalWarmCalls){
    const actual=frame.draws.find(d=>d.returned&&d.options.key===warm.key),planes=(actual||warm).planes;
    const g={...node('flight-photo-group',planes.length),key:warm.key,scene:warm.key,active:String(Boolean(actual)),planes:[]};
    for(const p of planes){
      const a=inputs.browserAssets.find(a=>a.src===p.src),target=warm.key==='andes'&&/andes-p[01]-hd\.webp$/.test(p.src);
      const matrix=[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1];
      const row={...node('flight-photo-plane'),srcAttribute:p.src,src:new URL(p.src,origin+'/').href,currentSrc:new URL(p.src,origin+'/').href,srcset:null,
        complete:true,naturalWidth:a.width,naturalHeight:a.height,decoding:'sync',matrix4x4:matrix,
        affineConditions:{matrix2D:true,parentTransformsNone:true,transformOriginZero:true,intrinsicCssSize:true,planeBoxEdgesZero:true,parentBoxEdgesZero:true},
        sourceToViewportAffine:[1,0,0,1,0,0],sourceToDeviceAffine:[1,0,0,1,0,0]};
      row.computed['will-change']=arm==='B'&&target?'auto':'transform';
      if(arm==='B'&&target){row.inline.push({property:'will-change',value:'auto',priority:''});row.rawCssText='will-change: auto;';}
      g.planes.push(row);
    }
    metadata.groups.push(g);
  }
  if(arm==='B')metadata.diagnostics.andesRasterHints={mode:'auto',guardCalls:20,sourceDeclines:10,externalDeclines:0,hintWrites:2,restoreWrites:0,ownedNodes:2,guardErrors:0,unresolvedRestores:0};
  return metadata;
}

test('single frozen input identity retains exact parent,12 cases and fixed pointer/restore',()=>{
  assert.equal(createHash('sha256').update(inputBytes).digest('hex'),INPUT_SHA);assert.equal(inputs.parent,PARENT_SHA);assert.equal(inputs.frames.length,12);
  assert.deepEqual(inputs.frames.at(-2).pointerX,.35);assert.deepEqual(inputs.frames.at(-2).pointerY,-.22);
  assert.deepEqual(inputs.frames[4].draws,inputs.frames.at(-1).draws);
  assert.equal(CANDIDATE_PHOTOS_SHA,'dc91b9095aab5f86bbcebe78a19ccf662fb654771339472d8f9a0730cd409ad8');
});
test('metadata gate accepts only complete original sources and exactly two actual owned hints',()=>{
  assert.deepEqual(metadataIssues(fixture('A'),frame,inputs,'A',origin),[]);
  assert.deepEqual(metadataIssues(fixture('B'),frame,inputs,'B',origin),[]);
  assert.equal(metadataPair(fixture('A'),fixture('B')).qualified,true);
});
test('missing DOM, missing matrix and nonfinite affine evidence never pass',()=>{
  for(const corrupt of [m=>delete m.root,m=>delete m.groups[1].planes[0].matrix4x4,m=>m.groups[1].planes[0].sourceToDeviceAffine[2]=NaN]){
    const m=fixture('B');corrupt(m);assert(metadataIssues(m,frame,inputs,'B',origin).length>0);
  }
  assert.equal(affinePair([1,0,0,1,0,0],[1,0,NaN,1,0,0]).qualified,false);
  assert.equal(affinePair([0,0,0,0,0,0],[0,0,0,0,0,0]).qualified,false);
});
test('actual p0/p1 hint omission, important override and unselected p2 changes fail',()=>{
  for(const corrupt of [m=>m.groups[1].planes[0].inline=[],m=>m.groups[1].planes[0].inline[0].priority='important',m=>m.groups[1].planes[2].inline.push({property:'will-change',value:'auto',priority:''})]){
    const m=fixture('B');corrupt(m);assert(metadataIssues(m,frame,inputs,'B',origin).length>0);
  }
});
test('cross-arm comparison cannot hide group, mask, geometry or ordinary diagnostic differences',()=>{
  const a=fixture('A');
  for(const corrupt of [m=>m.groups[1].inline.push({property:'mask-image',value:'none',priority:''}),m=>m.groups[1].planes[0].sourceToDeviceAffine[4]=.00001,m=>m.diagnostics.directPhotoFrames=2,m=>m.groups[1].planes[2].computed['will-change']='auto']){
    const b=fixture('B');corrupt(b);assert.equal(metadataPair(a,b).qualified,false);
  }
  const pair=affinePair([.338,0,0,.337,-103,-58],[.338,0,0,.337,-103,-58]);assert.equal(pair.qualified,true);assert.equal(pair.maxSourceCoordinateError,0);
});
test('unknown or altered source/native/hint-counter and metadata-before-PNG evidence fail',()=>{
  for(const corrupt of [m=>m.sources[0].naturalWidth--,m=>m.sources[0].expectedSha256='0'.repeat(64),m=>m.groups[1].planes[0].currentSrc='https://elsewhere.test/p0.webp',m=>m.diagnostics.andesRasterHints.guardErrors=1,m=>m.diagnostics.andesRasterHints.guardCalls=Infinity,m=>m.metadataPhase='before-PNG']){
    const m=fixture('B');corrupt(m);assert(metadataIssues(m,frame,inputs,'B',origin).length>0);
  }
});
test('exact independent JSON comparison does not round tiny camera/mask differences',()=>{
  assert.deepEqual(exactDifferences({x:1,mask:'none'},{x:1,mask:'none'}),[]);
  assert.equal(exactDifferences({x:1},{x:1+Number.EPSILON}).length,1);
  assert.equal(exactDifferences({x:0},{x:-0}).length,1);
  assert.equal(exactDifferences({x:1},{}).length,1);
});
test('native WebP dimensions come from original RIFF headers with length validation',()=>{
  const b=Buffer.alloc(30);b.write('RIFF');b.writeUInt32LE(22,4);b.write('WEBP',8);b.write('VP8X',12);b.writeUInt32LE(10,16);b.writeUIntLE(4095,24,3);b.writeUIntLE(2304,27,3);
  assert.deepEqual(webpDimensions(b),{width:4096,height:2305,headerKind:'VP8X'});
  const bad=Buffer.from(b);bad.writeUInt32LE(1,4);assert.throws(()=>webpDimensions(bad));
});
test('fixed bounded operations preserve original rejection and reject a stalled operation',async()=>{
  const error=Error('original close error');await assert.rejects(withTimeout(Promise.reject(error),100,'close'),actual=>actual===error);
  await assert.rejects(withTimeout(new Promise(()=>{}),1,'close'),/close exceeded 1ms/);
});
test('post-dispose requires real finite zero ownership/errors and preserves cleanup failures',()=>{
  const hints={...fixture('B').diagnostics.andesRasterHints,ownedNodes:0,restoreWrites:2};
  const good={disposed:true,remainingPhotoRoots:0,diagnostics:{activePlanes:0,andesRasterHints:hints}};
  assert.deepEqual(disposeIssues(good,'B'),[]);
  assert.deepEqual(disposeIssues({disposed:true,remainingPhotoRoots:0,diagnostics:{activePlanes:0}},'A'),[]);
  for(const key of ['guardErrors','unresolvedRestores','ownedNodes'])for(const invalid of [undefined,null,NaN,Infinity,1]){
    const bad=clone(good);bad.diagnostics.andesRasterHints[key]=invalid;assert(disposeIssues(bad,'B').length>0);
  }
  for(const corrupt of [v=>v.disposed=false,v=>v.remainingPhotoRoots=1,v=>v.diagnostics.activePlanes=1,v=>delete v.diagnostics.andesRasterHints]){
    const bad=clone(good);corrupt(bad);assert(disposeIssues(bad,'B').length>0);
  }
});
