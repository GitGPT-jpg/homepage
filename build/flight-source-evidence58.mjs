// Host-only source identity and pure submitted-source accounting. No pixels or
// GPU completion are inferred from a successful Photos.draw return.
import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {FLIGHT_SOURCE_OBSERVER58_VERSION} from './flight-source-observer58.mjs';

export const FLIGHT_PHOTO_MANIFEST58_VERSION='photo-manifest58-pinned-v1';
export const FLIGHT_PHOTO_HEADS58=Object.freeze({main99:'99be7266d6e8b814b43f40b27afd53c8a4e8e985',flight55:'f6036800d7db87f649fc7bcedfebfe82d4d1dbac'});
const base='assets/atmosphere/',hd=base+'hd/';
// These retained blob IDs were read from exact55 git ls-tree, and independently
// matched exact99 for their shared planes/mist/regions. They are not generated
// from a new candidate checkout. Git blob identity includes its byte length.
const retainedPins=Object.freeze({
  'andes-p0-hd.webp':'b3cec0820fad26c56c63e6dc611f88fe7cfcc0f8','andes-p1-hd.webp':'461bd1a2ff64aec9aca7e52329a6273da0577357',
  'andes-p2-hd.webp':'c729059e212120ba5fd0a6eba4b45fffe6132858','andes-p3-hd.webp':'53af1046d16cf0dd407b6801efd88eac105957e3',
  'santiago-cinema.webp':'9478771aef57ee029d6f3859618611cac47f1fc9',
  'santiago-p0-hd.webp':'4f1086a6d22d89470515f12137f7e6e23d9e90b3','santiago-p1-hd.webp':'369f08744bf508b358eebc3f9997fadf73806f4f','santiago-p2-hd.webp':'d75b2c18cc630911236eda85f43f7fedef39d492',
  'santiago-17-hd.webp':'4032aa7f187c319e552891f3309d8f7d64b0273c','santiago-88-hd.webp':'49dc68d8b8749f61ca802b29fa86edefaba5e3f9','santiago-460-hd.webp':'a114670041c13ca056fadacf3ab318108405fb5a','santiago-region-hd.webp':'27def640e10b9608f3851860949b6eeb95c58f25',
  'beijing-hero-cinema.webp':'01a7c154763cb4c9f47a7faa94f280cf9222c11a',
  'beijing-17-hd.webp':'0d49d7d6b669ff3657d18ae790d36c0f0ea5fde8','beijing-88-hd.webp':'bfc547e86cf2723f9ac6923ca99d6c585323a319','beijing-460-hd.webp':'b883d1e9204591d3b0fc867b54d2de85ff0e6ab3','beijing-region-hd.webp':'b58c25c40fedcf2d0ef08da018958adb9ca3d387'
});
const legacyPins=Object.freeze({'beijing-panorama-cinema.webp':'f6fe1aac4fca05c57342856bdb586bc85fbb731c','beijing-cinema.webp':'0bfab55c96da2dd2413a41507ae23d563c4333b7','beijing-tall-cinema.webp':'b36ac05630668e4b4c833f71d6a48385a9e5688c'});
const mistPin='62ced202021455355576dae4fe60eb6f3a930f3e';
const palacePins=Object.freeze({
  'santiago-alpenglow.jpg':{sha256:'bd5bd1833bb49df87e50437d564b466d618a47bcec670fd56445333438fa3c21',bytes:2448457,raw:[5760,3840],display:[5760,3840],orientation:1},
  'beijing-palace-snow.jpg':{sha256:'9c563b6b4c7bcaa80a0e3f758e0b80abc0bea6f6f8a41f3b0447e0611bf689d6',bytes:8920418,raw:[7291,4861],display:[7291,4861],orientation:1},
  'beijing-palace-corner.webp':{sha256:'a6393f31b3bfa6ebb38aafed0bb0e0ba4cf9c9699ce3c17b0156ff9d2c6d14e0',bytes:6249962,raw:[4752,3168],display:[4752,3168],orientation:1},
  'beijing-palace-wide.jpg':{sha256:'b708b99654fc71ac405b256c60e2431c64ecce029e7b118a06be62992adadf23',bytes:14306815,raw:[7273,2937],display:[7273,2937],orientation:1},
  'beijing-palace-axis.jpg':{sha256:'54693884db93cbdee59c0567a0fad9f4f42ccdd9731232d94f8261e105eac6f8',bytes:3761407,raw:[4000,3000],display:[3000,4000],orientation:6},
  'palace-17-hd.webp':{sha256:'197328a1a2eba0aa7cab28c9b7cf6e34662e42fd2ed49d024a8d8ebcec8c6d95',bytes:596446,raw:[1700,1700],display:[1700,1700],orientation:1},
  'palace-88-hd.webp':{sha256:'6977814ffa669059d1d7bfad99fdaf02539d7c4222777759e6a2dcf4d1c132d5',bytes:5739788,raw:[4096,4096],display:[4096,4096],orientation:1},
  'palace-460-hd.webp':{sha256:'ddaf2cd703fe44410e0483c543d2e198d5f4515921fc8c4493422acf1bee3e8c',bytes:6179712,raw:[4096,4096],display:[4096,4096],orientation:1},
  'palace-region-hd.webp':{sha256:'75ec1568f52208b4d71c34dff64d0645e8ed24b18eeaa02978d4f011ff7c4a2a',bytes:4913814,raw:[4096,4096],display:[4096,4096],orientation:1}
});
const expectedDimensions=Object.freeze({'andes-p0-hd.webp':[4096,2305],'andes-p1-hd.webp':[4096,1691],'andes-p2-hd.webp':[4096,1690],'andes-p3-hd.webp':[3396,1698],
  'santiago-cinema.webp':[3898,2041],'beijing-hero-cinema.webp':[5887,3790],'beijing-panorama-cinema.webp':[5040,1856],'beijing-cinema.webp':[3601,2783],'beijing-tall-cinema.webp':[2894,3835]});
const centre=[39.915888888889,116.39066666667],regionPlan='7a02ffed1a61908179dbb59fc944b44a9c9221c5bd7eec3bf15de3f6929e5c0b';
const digest=(bytes,algorithm='sha256')=>createHash(algorithm).update(bytes).digest('hex');
const gitBlob=bytes=>createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex');
const uint=n=>Number.isSafeInteger(n)&&n>=0,positive=n=>Number.isFinite(n)&&n>0;
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const copy=value=>JSON.parse(JSON.stringify(value));

// Header-only parser. The original compressed bytes are never decoded,
// reoriented, downsampled or rasterized by the manifest reader.
export function readImageHeader58(bytes){
  if(!Buffer.isBuffer(bytes))throw new TypeError('Image bytes must be a Buffer');
  let width,height,orientation=1,format;
  if(bytes.length>=12&&bytes.toString('ascii',0,4)==='RIFF'&&bytes.toString('ascii',8,12)==='WEBP'){
    format='WEBP';if(bytes.readUInt32LE(4)+8!==bytes.length)throw Error('Invalid RIFF byte length');
    for(let at=12;at+8<=bytes.length;){const kind=bytes.toString('ascii',at,at+4),size=bytes.readUInt32LE(at+4),p=at+8;if(p+size>bytes.length)throw Error('Truncated WebP chunk');
      if(kind==='VP8X'&&size>=10){width=1+bytes.readUIntLE(p+4,3);height=1+bytes.readUIntLE(p+7,3);break;}
      if(kind==='VP8L'&&size>=5&&bytes[p]===0x2f){const v=bytes.readUInt32LE(p+1);width=1+(v&0x3fff);height=1+((v>>>14)&0x3fff);break;}
      if(kind==='VP8 '&&size>=10&&bytes[p+3]===0x9d&&bytes[p+4]===1&&bytes[p+5]===0x2a){width=bytes.readUInt16LE(p+6)&0x3fff;height=bytes.readUInt16LE(p+8)&0x3fff;break;}
      at=p+size+(size&1);
    }
  }else if(bytes.length>=4&&bytes[0]===0xff&&bytes[1]===0xd8){
    format='JPEG';let at=2;
    while(at+4<=bytes.length){if(bytes[at++]!==0xff)throw Error('Invalid JPEG marker');while(bytes[at]===0xff)at++;const marker=bytes[at++];if(marker===0xda||marker===0xd9)break;if(marker===0x01||(marker>=0xd0&&marker<=0xd7))continue;
      const size=bytes.readUInt16BE(at),p=at+2,end=at+size;if(size<2||end>bytes.length)throw Error('Truncated JPEG segment');
      if([0xc0,0xc1,0xc2,0xc3,0xc5,0xc6,0xc7,0xc9,0xca,0xcb,0xcd,0xce,0xcf].includes(marker)&&size>=8){height=bytes.readUInt16BE(p+1);width=bytes.readUInt16BE(p+3);}
      if(marker===0xe1&&size>=16&&bytes.toString('binary',p,p+6)==='Exif\0\0'){
        const t=p+6,le=bytes.toString('ascii',t,t+2)==='II',be=bytes.toString('ascii',t,t+2)==='MM';if(!le&&!be)throw Error('Unknown EXIF endian');
        const u16=o=>{if(o<t||o+2>end)throw Error('EXIF range');return le?bytes.readUInt16LE(o):bytes.readUInt16BE(o);},u32=o=>{if(o<t||o+4>end)throw Error('EXIF range');return le?bytes.readUInt32LE(o):bytes.readUInt32BE(o);};
        if(u16(t+2)!==42)throw Error('Invalid EXIF TIFF');const first=t+u32(t+4),count=u16(first);if(first+2+12*count>end)throw Error('EXIF IFD range');
        for(let n=0;n<count;n++){const q=first+2+12*n;if(u16(q)===274){if(u16(q+2)!==3||u32(q+4)!==1)throw Error('Unknown EXIF orientation representation');orientation=u16(q+8);}}
      }at=end;
    }
  }else throw Error('Unsupported image format');
  if(!Number.isInteger(width)||width<=0||!Number.isInteger(height)||height<=0||!Number.isInteger(orientation)||orientation<1||orientation>8)throw Error('Missing or invalid image dimensions/orientation');
  return {format,rawWidth:width,rawHeight:height,orientation,width:orientation>=5?height:width,height:orientation>=5?width:height};
}

export function expectedFlightPhotoSpec58(policy,viewport){
  if(!['main99','flight55','palace58','corner63','snowline'].includes(policy))throw Error('Unknown exact source policy');
  if(!positive(viewport?.width)||!positive(viewport?.height)||!positive(viewport?.dpr))throw Error('Missing actual intended native viewport');
  const files={},add=(name,role)=>{const path=hd+name,p=palacePins[name];files[path]={path,role,expectedGitBlob:retainedPins[name]??legacyPins[name]??null,expectedSha256:p?.sha256??null,expectedBytes:p?.bytes??null,expectedDisplay:p?.display??expectedDimensions[name]??(/-(17|88|460|region)-hd\.webp$/.test(name)?name.includes('-17-')?[1700,1700]:[4096,4096]:null),expectedRaw:p?.raw??null,expectedOrientation:p?.orientation??1};};
  for(let i=0;i<4;i++)add('andes-p'+i+'-hd.webp','andes');
  files[base+'mist.webp']={path:base+'mist.webp',role:'mist',expectedGitBlob:mistPin,expectedSha256:null,expectedBytes:null,expectedDisplay:[640,180],expectedRaw:null,expectedOrientation:1};
  for(const level of ['17','88','460','region'])add('santiago-'+level+'-hd.webp','santiago-region');
  if(policy==='main99')for(let i=0;i<3;i++)add('santiago-p'+i+'-hd.webp','santiago');else add(policy==='snowline'?'santiago-alpenglow.jpg':'santiago-cinema.webp','santiago');
  const tall=viewport.width/viewport.height<.84;
  let selected;
  if((policy==='palace58'||policy==='corner63'||policy==='snowline')){
    selected=policy==='snowline'?'beijing-palace-snow.jpg':policy==='corner63'?'beijing-palace-corner.webp':'beijing-palace-'+(tall?'axis':'wide')+'.jpg';add(selected,'beijing');
    for(const level of ['17','88','460','region'])add('palace-'+level+'-hd.webp','beijing-region');
  }else{
    selected=policy==='flight55'?'beijing-hero-cinema.webp':tall?'beijing-tall-cinema.webp':'beijing-panorama-cinema.webp';add(selected,'beijing');
    if(policy==='main99'&&!tall)add('beijing-cinema.webp','legacy-declared-fallback');
    for(const level of ['17','88','460','region'])add('beijing-'+level+'-hd.webp','beijing-region');
  }
  return {files,selectedBeijing:hd+selected,selectedVariant:tall?'portrait':'landscape'};
}

export async function readFlightPhotoManifest58(root,{head,policy,viewport}={}){
  const result={version:FLIGHT_PHOTO_MANIFEST58_VERSION,head,policy,viewport:copy(viewport??{}),actualHead:null,files:{},manifests:{},readErrors:[],qualified:false,
    pixelDecodePerformed:false,sourceIdentityOnly:true};
  try{
    if(typeof head!=='string'||!(/^[0-9a-f]{40}$/).test(head))throw Error('Expected exact full Git SHA');
    if(policy!=='palace58'&&policy!=='corner63'&&policy!=='snowline'&&head!==FLIGHT_PHOTO_HEADS58[policy])throw Error('Policy does not match exact historical HEAD');
    if((policy==='palace58'||policy==='corner63'||policy==='snowline')&&Object.values(FLIGHT_PHOTO_HEADS58).includes(head))throw Error('Historical HEAD cannot acquire palace candidate policy');
    result.actualHead=execFileSync('git',['-C',resolve(root),'rev-parse','HEAD'],{encoding:'utf8'}).trim();if(result.actualHead!==head)throw Error('Actual checkout HEAD mismatch');
    const spec=expectedFlightPhotoSpec58(policy,viewport);Object.assign(result,{selectedBeijing:spec.selectedBeijing,selectedVariant:spec.selectedVariant});
    for(const [path,expected]of Object.entries(spec.files)){
      try{const bytes=await readFile(resolve(root,path)),header=readImageHeader58(bytes),sha256=digest(bytes),blob=gitBlob(bytes),issues=[];
        if(expected.expectedGitBlob&&blob!==expected.expectedGitBlob)issues.push('retained-git-blob-mismatch');
        if(expected.expectedSha256&&sha256!==expected.expectedSha256)issues.push('pinned-original-sha256-mismatch');
        if(expected.expectedBytes!==null&&bytes.length!==expected.expectedBytes)issues.push('pinned-original-byte-count-mismatch');
        if(expected.expectedDisplay&&!same([header.width,header.height],expected.expectedDisplay))issues.push('native-display-dimensions-mismatch');
        if(expected.expectedRaw&&!same([header.rawWidth,header.rawHeight],expected.expectedRaw))issues.push('raw-dimensions-mismatch');
        if(header.orientation!==expected.expectedOrientation)issues.push('source-orientation-mismatch');
        result.files[path]={...expected,...header,bytes:bytes.length,sha256,gitBlob:blob,issues,qualified:issues.length===0};
        result.readErrors.push(...issues.map(issue=>path+':'+issue));
      }catch(error){result.readErrors.push(path+':'+String(error));}
    }
    if((policy==='palace58'||policy==='corner63'||policy==='snowline')){
      for(const path of [base+'palace-sources.json',hd+'palace-regions.json']){
        const bytes=await readFile(resolve(root,path));result.manifests[path]={sha256:digest(bytes),bytes:bytes.length};const manifest=JSON.parse(bytes);
        if(path.endsWith('palace-sources.json')){
          const p=manifest.sources?.find(x=>x.localPath===spec.selectedBeijing),pin=palacePins[spec.selectedBeijing.slice(hd.length)];
          if(policy==='palace58'&&(p?.originalSha256!==pin.sha256||p?.originalBytes!==pin.bytes||!same(p?.displayDimensions,pin.display)||!same(p?.rawDimensions,pin.raw)||p?.exifOrientation?.effectiveValue!==pin.orientation||p?.originalBytesPreserved!==true||p?.pixelsTransformed!==false))throw Error('Original Palace photo manifest mismatch');
          if(manifest.destinationAnchor?.crs!=='WGS84'||!same([manifest.destinationAnchor?.latitude,manifest.destinationAnchor?.longitude],centre))throw Error('Palace destination provenance mismatch');
        }else{
          if(manifest.version!=='palace58-registered-regions-v1'||!same(manifest.centreLatLon,centre)||manifest.preparationPlanSha256!==regionPlan||manifest.centreAccuracyMetres!==null||manifest.regions?.length!==4)throw Error('Palace region manifest provenance mismatch');
          const seen=new Set();for(const region of manifest.regions){const pin=palacePins[region.file];if(!region.file?.startsWith('palace-')||!pin||seen.has(region.file)||region.sha256!==pin.sha256||region.bytes!==pin.bytes||!same([region.width,region.height],pin.display)||!same(region.centreLatLon,centre)||region.serverCRS!=='EPSG:3857'||region.projection!=='Orthographic, sphere R=6371 km, north up')throw Error('Palace registered level mismatch');seen.add(region.file);}
        }
      }
    }
  }catch(error){result.readErrors.push(String(error));}
  result.qualified=result.readErrors.length===0&&Object.keys(result.files).length>0;
  return result;
}

export async function revalidateFlightPhotoManifest58(root,manifest,trialClosure){
  const issues=[];
  if(trialClosure?.browserClosed!==true||trialClosure?.serverClosed!==true)return {qualified:false,blocked:true,issues:['source-revalidation-requires-actual-browser-and-server-closure'],filesRead:0};
  if(manifest?.qualified!==true||manifest?.version!==FLIGHT_PHOTO_MANIFEST58_VERSION)return {qualified:false,blocked:true,issues:['source-manifest-not-qualified'],filesRead:0};
  let filesRead=0;
  for(const [path,record]of Object.entries({...manifest.files,...manifest.manifests}))try{const bytes=await readFile(resolve(root,path));filesRead++;if(bytes.length!==record.bytes||digest(bytes)!==record.sha256)issues.push('post-close-source-changed:'+path);}catch(error){issues.push('post-close-source-read:'+path+':'+String(error));}
  try{if(execFileSync('git',['-C',resolve(root),'rev-parse','HEAD'],{encoding:'utf8'}).trim()!==manifest.head)issues.push('post-close-head-changed');}catch(error){issues.push('post-close-head-read:'+String(error));}
  return {qualified:issues.length===0,blocked:false,issues,filesRead};
}

const zeroCounters=['rendererCreateThrows','photoCreateThrows','renderThrows','previewThrows','reentrantContexts','unresolvedFalseDrawCalls','thrownDrawCalls','unframedDrawCalls','unframedSuccessfulDrawCalls','unframedBeginFrames','unframedEndFrames','beginFrameThrows','endFrameThrows','duplicateBeginFrames','duplicateEndFrames','mismatchedEndFrames','missingEndFrames','pendingDropped','unrecordedSuccesses','unknownViewportCalls','successEventsDropped','outcomeEventsDropped','contextEventsDropped','observerErrorCount'];
const countCounters=['installations','lifecycleInstallerCalls','atmosphereAssignments','photoAssignments','rendererCreates','rendererCreateReturns','wrappedRenderers','photoCreates','photoCreateReturns','wrappedPhotos','renderCalls','renderReturns','previewCalls','previewReturns','drawCalls','drawReturns','successfulDrawCalls','falseDrawCalls','emptyFalseDrawCalls','beginFrameCalls','beginFrameReturns','endFrameCalls','endFrameReturns','sameGroupAdditionalSuccesses','recordedSuccesses','finalGroupSubmissions',...zeroCounters];

export function assessFlightPhotoAccounting58(raw){
  const issues=[],need=(ok,label)=>{if(!ok)issues.push(label);};
  need(raw?.version===FLIGHT_SOURCE_OBSERVER58_VERSION,'observer-schema');
  for(const key of countCounters)need(uint(raw?.[key]),'counter-missing-or-nonfinite:'+key);
  for(const key of ['installations','lifecycleInstallerCalls','atmosphereAssignments','photoAssignments','rendererCreates','rendererCreateReturns','wrappedRenderers','photoCreates','photoCreateReturns','wrappedPhotos'])need(raw?.[key]===1,'single-owned-instance:'+key);
  need(raw?.installation==='installed'&&raw?.lifecycleOwned===true&&raw?.atmosphereOwned===true&&raw?.photosOwned===true,'source-hooks-not-owned');
  for(const key of zeroCounters)need(raw?.[key]===0,'source-incomplete:'+key);
  need(raw?.truncated===false&&Array.isArray(raw?.errors)&&raw.errors.length===0,'source-errors-or-truncation');
  need(Number.isFinite(raw?.observerHostMs)&&raw.observerHostMs>=0,'observer-host-time-unknown');
  need(raw?.drawCalls===raw?.successfulDrawCalls+raw?.falseDrawCalls+raw?.thrownDrawCalls,'draw-entry-partition');
  need(raw?.drawReturns===raw?.successfulDrawCalls+raw?.falseDrawCalls,'draw-return-partition');
  need(raw?.falseDrawCalls===raw?.emptyFalseDrawCalls+raw?.unresolvedFalseDrawCalls,'falsy-partition');
  need(raw?.beginFrameCalls===raw?.beginFrameReturns+raw?.beginFrameThrows&&raw?.endFrameCalls===raw?.endFrameReturns+raw?.endFrameThrows,'frame-call-partition');
  for(const key of ['render','preview'])need(raw?.[key+'Calls']===raw?.[key+'Returns']+raw?.[key+'Throws'],'context-partition:'+key);
  const arrays=['records','successes','outcomes','contexts','sources','instances'];for(const key of arrays)need(Array.isArray(raw?.[key]),'ledger-missing:'+key);
  if(arrays.some(key=>!Array.isArray(raw?.[key])))return {qualified:false,issues};
  const {records,successes,outcomes,contexts,sources,instances}=raw,contextMap=new Map(),sourceMap=new Map(),recordCounts=new Map(),serials=new Set();
  if(arrays.some(key=>raw[key].some(row=>!row||typeof row!=='object'))||records.some(r=>!Array.isArray(r.sources)||r.sources.some(s=>!s||typeof s!=='object'))){issues.push('malformed-ledger-row');return {qualified:false,issues};}
  need(instances.length===1&&instances[0]?.id===1&&positive(instances[0]?.width)&&positive(instances[0]?.height)&&instances[0]?.pending===0&&instances[0]?.activeContext===null,'photo-instance-not-closed');
  need(contexts.length===raw.renderCalls+raw.previewCalls,'context-count-closure');
  const ordinals={render:0,preview:0},beginSerials=[];let beginCount=0,endCount=0,finalCount=0,sameGroupCount=0,previousRenderT=-Infinity;
  for(let i=0;i<contexts.length;i++){
    const c=contexts[i],validKind=c?.kind==='render'||c?.kind==='preview';need(c?.serial===i+1&&validKind,'context-serial-or-kind:'+i);if(!validKind)continue;
    need(c.ordinal===++ordinals[c.kind],'context-ordinal:'+c.serial);need(c.returned===true&&c.threw===false,'original-context-failed:'+c.serial);
    need(c.kind==='render'?Number.isFinite(c.t)&&c.t>=0&&c.t<=32.6:c.t===null,'context-time:'+c.serial);
    if(c.kind==='render'){need(c.t>=previousRenderT,'movie-submission-clock-order:'+c.serial);previousRenderT=c.t;}
    need(Number.isFinite(c.observerHostMs)&&c.observerHostMs>=0,'context-cost:'+c.serial);contextMap.set(c.serial,c);
    for(const name of ['begins','ends','drawSerials','committedDrawSerials'])need(Array.isArray(c[name]),'context-array:'+c.serial+':'+name);
    if(!['begins','ends','drawSerials','committedDrawSerials'].every(name=>Array.isArray(c[name])))continue;
    beginCount+=c.begins.length;endCount+=c.ends.length;
    beginSerials.push(...c.begins.map(x=>x?.beginSerial));
    need(c.begins.length===c.ends.length&&c.begins.length<2&&(c.kind==='preview'||c.begins.length===1),'context-frame-closure:'+c.serial);
    need(same(c.begins,c.ends)&&c.begins.every(x=>x.instance===1&&uint(x.beginSerial)&&x.beginSerial>0),'context-frame-identity:'+c.serial);
    need(new Set(c.drawSerials).size===c.drawSerials.length&&new Set(c.committedDrawSerials).size===c.committedDrawSerials.length,'context-duplicate-call:'+c.serial);
  }
  need(beginCount===raw.beginFrameCalls&&endCount===raw.endFrameCalls,'frame-ledger-totals');
  need(beginSerials.every((n,i)=>n===i+1),'original-begin-frame-serial-closure');
  for(const s of sources){const key=s?.id+':'+s?.revision;need(uint(s?.id)&&s.id>0&&uint(s?.revision)&&!sourceMap.has(key),'source-revision-identity:'+key);sourceMap.set(key,s);}
  const linked=(e,label)=>{
    need(uint(e?.drawSerial)&&e.drawSerial>0&&e.drawSerial<=raw.drawCalls&&!serials.has(e.drawSerial),'draw-serial:'+label);serials.add(e?.drawSerial);
    const c=contextMap.get(e?.contextSerial);need(!!c&&e.instance===1&&e.contextKind===c.kind&&e.t===c.t,'draw-context:'+label);
    need(typeof e.group==='string'&&e.group.length>0,'draw-group:'+label);
    if(c){need(c.drawSerials?.includes(e.drawSerial)===true,'draw-context-entry:'+label);need(c.begins?.some(x=>x.instance===e.instance&&x.beginSerial===e.beginFrameSerial)===true,'draw-frame-entry:'+label);}
    return c;
  };
  need(successes.length===raw.successfulDrawCalls&&outcomes.length===raw.falseDrawCalls+raw.thrownDrawCalls,'individual-outcome-totals');
  for(const e of successes){const label='success:'+e?.drawSerial,c=linked(e,label),r=records[e?.recordIndex];
    need(e.status==='committed'&&uint(e.recordIndex)&&!!r&&r.index===e.recordIndex,'success-not-committed:'+e?.drawSerial);
    need(e.endFrameSerial===e.beginFrameSerial&&c?.ends?.some(x=>x.instance===e.instance&&x.beginSerial===e.endFrameSerial)===true,'success-end-frame:'+e?.drawSerial);
    need(c?.committedDrawSerials?.includes(e.drawSerial)===true,'success-context-commit:'+e?.drawSerial);
    if(r){need(r.instance===e.instance&&r.group===e.group&&r.contextKind===e.contextKind&&r.finalAtEndFrame===e.finalAtEndFrame,'success-record-link:'+e.drawSerial);recordCounts.set(e.recordIndex,(recordCounts.get(e.recordIndex)??0)+1);}
    if(e.finalAtEndFrame===true)finalCount++;else need(e.finalAtEndFrame===false,'success-final-unknown:'+e.drawSerial);
  }
  for(let i=0;i<outcomes.length;i++){const e=outcomes[i];linked(e,'outcome:'+i);need(e.eventSerial===i+1,'outcome-serial:'+i);
    need(e.kind==='falsy'&&e.classification==='empty-array-no-op'&&e.planesIsArray===true&&e.planeCount===0&&e.originalReturn?.type==='boolean'&&e.originalReturn?.encoding==='literal'&&e.originalReturn?.value===false,'unqualified-original-outcome:'+i);
  }
  need(serials.size===raw.drawCalls&&[...serials].sort((a,b)=>a-b).every((n,i)=>n===i+1),'all-original-draws-accounted');
  let recordSum=0;
  for(let i=0;i<records.length;i++){const r=records[i],events=successes.filter(e=>e.recordIndex===i);need(r?.index===i&&uint(r.count)&&r.count>0&&r.count===recordCounts.get(i),'compressed-record-count:'+i);recordSum+=r.count||0;
    need(events.length>0&&r.firstDrawSerial===events[0]?.drawSerial&&r.lastDrawSerial===events.at(-1)?.drawSerial&&r.firstT===events[0]?.t&&r.lastT===events.at(-1)?.t&&r.firstContextSerial===events[0]?.contextSerial&&r.lastContextSerial===events.at(-1)?.contextSerial,'compressed-record-boundaries:'+i);
    need(r.knownViewport===true&&positive(r.viewport?.width)&&positive(r.viewport?.height)&&typeof r.groupOpacityPositive==='boolean'&&Array.isArray(r.sources)&&r.sources.length>0,'record-metadata:'+i);
    for(const s of r.sources??[]){const original=sourceMap.get(s.id+':'+s.revision);need(!!original&&['src','currentSrc','width','height','complete'].every(k=>s[k]===original[k]),'record-source-revision:'+i);
      need(s.complete===true&&typeof s.src==='string'&&s.src.length>0&&typeof s.currentSrc==='string'&&s.currentSrc.length>0&&Number.isInteger(s.width)&&s.width>0&&Number.isInteger(s.height)&&s.height>0,'source-not-native-complete:'+i);
      need(s.geometryKnown===true&&s.alphaKnown===true&&Number.isFinite(s.firstAlpha)&&['x','y','width','height'].every(k=>Number.isFinite(s.firstGeometry?.[k]))&&typeof s.eligible==='boolean','source-geometry-or-alpha-unknown:'+i);
    }
  }
  for(const c of contexts){const events=successes.filter(e=>e.contextSerial===c.serial),calls=[...events,...outcomes.filter(e=>e.contextSerial===c.serial)].sort((a,b)=>a.drawSerial-b.drawSerial),groups=new Map();
    need(same(c.drawSerials,calls.map(e=>e.drawSerial))&&same(c.committedDrawSerials,events.map(e=>e.drawSerial)),'context-call-ledger-closure:'+c.serial);
    for(const e of events){const previous=groups.get(e.group);if(previous){sameGroupCount++;need(previous.finalAtEndFrame===false,'same-group-transient-not-marked:'+previous.drawSerial);}groups.set(e.group,e);}
    for(const e of groups.values())need(e.finalAtEndFrame===true,'last-group-submission-not-final:'+e.drawSerial);
  }
  need(recordSum===raw.successfulDrawCalls&&raw.recordedSuccesses===raw.successfulDrawCalls,'all-successful-record-count-closure');
  need(finalCount===raw.finalGroupSubmissions&&sameGroupCount===raw.sameGroupAdditionalSuccesses,'same-group-final-count-closure');
  need(raw.addedCalls&&Object.keys(raw.addedCalls).length===9&&Object.values(raw.addedCalls).every(x=>x===0),'probe-added-calls-not-zero');
  return {qualified:issues.length===0,issues,successfulDrawCalls:raw.successfulDrawCalls,compressedCount:recordSum,finalGroupSubmissions:finalCount,
    movieSuccesses:successes.filter(e=>e.contextKind==='render').length,previewSuccesses:successes.filter(e=>e.contextKind==='preview').length};
}

function observedPath(source,origin){
  try{const url=new URL(source.currentSrc);if(url.origin!==origin||url.search||url.hash||url.username||url.password)return null;const literal=new URL(source.src,origin+'/');if(literal.href!==url.href)return null;return decodeURIComponent(url.pathname).replace(/^\//,'');}catch{return null;}
}
export function assessFlightPhotoSources58(raw,manifest,{viewport,origin}={}){
  const accounting=assessFlightPhotoAccounting58(raw),issues=[...accounting.issues],need=(ok,label)=>{if(!ok)issues.push(label);};
  need(manifest?.version===FLIGHT_PHOTO_MANIFEST58_VERSION&&manifest.qualified===true&&Array.isArray(manifest.readErrors)&&manifest.readErrors.length===0,'manifest-unqualified');
  need(typeof origin==='string'&&raw?.pageOrigin===origin,'actual-server-origin-mismatch');
  need(same(manifest?.viewport,viewport)&&positive(viewport?.width)&&positive(viewport?.height)&&positive(viewport?.dpr),'frozen-viewport-mismatch');
  let spec;try{spec=expectedFlightPhotoSpec58(manifest?.policy,viewport);}catch(error){issues.push(String(error));}
  if(!spec)return {qualified:false,issues,accounting,fullFilmAcceptance:false,visiblePixelAcceptance:false,physicalGpuFpsAcceptance:false};
  need(manifest.selectedBeijing===spec.selectedBeijing&&manifest.selectedVariant===spec.selectedVariant,'selected-native-source-mismatch');
  need(typeof manifest.head==='string'&&/^[0-9a-f]{40}$/.test(manifest.head)&&manifest.actualHead===manifest.head&&((manifest.policy==='palace58'||manifest.policy==='corner63'||manifest.policy==='snowline')?!Object.values(FLIGHT_PHOTO_HEADS58).includes(manifest.head):manifest.head===FLIGHT_PHOTO_HEADS58[manifest.policy]),'exact-version-head-policy');
  for(const [path,expected]of Object.entries(spec.files)){
    const f=manifest.files?.[path];need(f?.qualified===true&&Array.isArray(f?.issues)&&f.issues.length===0&&f.path===path&&positive(f.width)&&positive(f.height)&&uint(f.bytes)&&f.bytes>0&&/^[0-9a-f]{64}$/.test(f.sha256),'file-manifest-incomplete:'+path);
    if(expected.expectedGitBlob)need(f?.gitBlob===expected.expectedGitBlob,'file-retained-identity:'+path);
    if(expected.expectedSha256)need(f?.sha256===expected.expectedSha256&&f?.bytes===expected.expectedBytes,'file-original-identity:'+path);
    if(expected.expectedDisplay)need(same([f?.width,f?.height],expected.expectedDisplay),'file-native-dimensions:'+path);
    if(expected.expectedRaw)need(same([f?.rawWidth,f?.rawHeight],expected.expectedRaw),'file-encoded-dimensions:'+path);
    need(f?.orientation===expected.expectedOrientation,'file-orientation:'+path);
  }
  if(!Array.isArray(raw?.records)||raw.records.some(r=>!r||!Array.isArray(r.sources)||r.sources.some(s=>!s||typeof s!=='object'))||!Array.isArray(raw?.successes))return {qualified:false,issues:[...issues,'source-ledger-unavailable'],accounting,fullFilmAcceptance:false,visiblePixelAcceptance:false,physicalGpuFpsAcceptance:false};
  const films=[],requiredPaths=new Set(),seenRegional=new Set();let andesComplete=false,santiagoComplete=false,beijingComplete=false;
  for(const r of raw?.records??[]){
    need(r.viewport?.width===viewport.width&&r.viewport?.height===viewport.height,'record-native-viewport:'+r.index);
    const entries=(r.sources??[]).map(s=>({source:s,path:observedPath(s,origin)}));
    for(const {source:s,path}of entries){const f=manifest?.files?.[path],expected=spec.files[path];need(!!expected&&f?.qualified===true&&f?.path===path&&s.width===f.width&&s.height===f.height,'submitted-source-identity:'+r.index+':'+path);}
    if(r.contextKind!=='render')continue;
    const events=(raw.successes??[]).filter(e=>e.recordIndex===r.index),positiveEntries=entries.filter(x=>r.groupOpacityPositive===true&&x.source.eligible===true),paths=positiveEntries.map(x=>x.path);
    films.push({recordIndex:r.index,group:r.group,finalAtEndFrame:r.finalAtEndFrame,positivePaths:paths,eventCount:events.length,firstT:r.firstT,lastT:r.lastT});
    const tAllowed=t=>r.group==='region'?(entries.every(x=>spec.files[x.path]?.role==='santiago-region')?t>=0&&t<4.55:entries.every(x=>spec.files[x.path]?.role==='beijing-region')&&t>=12.02&&t<=25.4):r.group==='santiago'?t>=3.02&&t<9.73:(r.group==='andes'||r.group==='ridge-crest')?t>=7.55&&t<14.4:(r.group==='beijing'||r.group==='beijing-tall')?t>=16.96&&t<22.96:false;
    need(events.every(e=>tAllowed(e.t)),'source-movie-phase:'+r.index);
    for(const {path,source:s}of entries){const role=spec.files[path]?.role;
      const allowed=r.group==='region'?role==='santiago-region'||role==='beijing-region':r.group==='santiago'?role==='santiago'||role==='mist':r.group==='andes'?role==='andes'||role==='mist':r.group==='ridge-crest'?path===hd+'andes-p3-hd.webp':(r.group==='beijing'||r.group==='beijing-tall')?role==='beijing'||role==='legacy-declared-fallback':false;
      need(allowed,'source-group-mismatch:'+r.index+':'+path);
      if(path===base+'mist.webp')need(s.mode==='mist','mist-original-mode:'+r.index);
    }
    if(r.finalAtEndFrame!==true)continue;
    if(r.group==='andes'&&entries.length===6&&paths.length===6&&[0,1,2,3].every(i=>paths.filter(p=>p===hd+'andes-p'+i+'-hd.webp').length===1)&&paths.filter(p=>p===base+'mist.webp').length===2)andesComplete=true;
    if(r.group==='santiago'){
      if(manifest.policy==='main99'){if(entries.length===5&&paths.length===5&&[0,1,2].every(i=>paths.filter(p=>p===hd+'santiago-p'+i+'-hd.webp').length===1)&&paths.filter(p=>p===base+'mist.webp').length===2)santiagoComplete=true;}
      else if(entries.length===1&&paths[0]===hd+(manifest.policy==='snowline'?'santiago-alpenglow.jpg':'santiago-cinema.webp'))santiagoComplete=true;
    }
    if((r.group==='beijing'||r.group==='beijing-tall')&&entries.length===1&&paths.length===1&&paths[0]===spec.selectedBeijing)beijingComplete=true;
    if(r.group==='region')for(const path of paths)if(['santiago-region','beijing-region'].includes(spec.files[path]?.role))seenRegional.add(path);
    for(const path of paths)requiredPaths.add(path);
  }
  need(andesComplete,'missing-actual-andes-four-plus-two-positive-mist-submission');need(santiagoComplete,'missing-actual-version-specific-santiago-submission');need(beijingComplete,'missing-actual-selected-beijing-source-submission');
  const regionPaths=Object.values(spec.files).filter(x=>x.role.endsWith('-region')).map(x=>x.path);for(const path of regionPaths)need(seenRegional.has(path),'missing-actual-regional-level:'+path);
  return {qualified:issues.length===0,issues,accounting,requiredMovieSources:{andesComplete,santiagoComplete,beijingComplete,regionLevels:regionPaths.map(path=>({path,observed:seenRegional.has(path)}))},movieRecords:films,
    domain:{viewport:copy(viewport),selectedBeijing:spec.selectedBeijing,selectedVariant:spec.selectedVariant,otherOrientationNaturalFilm:'unverified'},
    metadataMeaning:'Original truthy source submissions closed by original endFrame. Geometry/options/alpha are first-only within each compressed record.',
    sourcePresenceAloneQualifies:false,visiblePixelAcceptance:false,fullFilmAcceptance:false,physicalGpuFpsAcceptance:false,
    comparison:'Product versions have different camera and photography workloads; source qualification does not establish single-variable or equal-workload performance.',
    earthWorkload:'Separate original Earth metadata required; missing baseline99 texturePreparation/preflight remains unverified.'};
}
