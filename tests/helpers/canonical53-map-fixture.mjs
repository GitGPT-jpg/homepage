// New53 behavior fixture. Uses the unchanged real land decoder/data and the
// production map; it does not reconstruct the missing canonical39 test oracle.
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),core=require('../../assets/core.js');
require('../../assets/land.js');
const mapCode=readFileSync(new URL('../../assets/map.js',import.meta.url),'utf8');
export const geo=core.geo;

export class NullPath {moveTo(){} lineTo(){} arc(){} closePath(){}}
export function recordingContext(canvas){
  const calls=[],stack=[];
  const state={canvas,calls,globalAlpha:1,globalCompositeOperation:'source-over',fillStyle:'#000',imageSmoothingEnabled:true,imageSmoothingQuality:'high',
    save(){stack.push({globalAlpha:this.globalAlpha,globalCompositeOperation:this.globalCompositeOperation,fillStyle:this.fillStyle});},
    restore(){Object.assign(this,stack.pop());},
    fillRect(...args){calls.push({name:'fillRect',args,alpha:this.globalAlpha,operation:this.globalCompositeOperation,fillStyle:this.fillStyle});},
    drawImage(...args){calls.push({name:'drawImage',args,alpha:this.globalAlpha,operation:this.globalCompositeOperation});},
    createLinearGradient(){return {addColorStop(){}};},createRadialGradient(){return {addColorStop(){}};}};
  return new Proxy(state,{get:(o,k)=>k in o?o[k]:()=>{}});
}

export function mapFixture(width=1440,height=900,dpr=2,search=''){
  let rect={left:0,top:0,width,height},now=Date.UTC(2026,11,9,4),nextFrame=0;
  const pending=new Map(),base={id:'map-base'},fx={id:'map-fx'};
  for(const canvas of [base,fx]){const context=recordingContext(canvas);canvas.getContext=()=>context;}
  const label=()=>({offsetWidth:80,offsetHeight:28,style:{},classList:{toggle(){}}});
  const stage={style:{},getBoundingClientRect:()=>({...rect}),addEventListener(){}};
  class FixedDate extends Date {static now(){return now;}}
  const document={hidden:false,addEventListener(){},getElementById:id=>id==='map-base'?base:null};
  const window={ZT:core,devicePixelRatio:dpr,location:{search},ZT_openingReady:true};
  const context={window,document,Date:FixedDate,performance:{now:()=>100},Path2D:NullPath,
    requestAnimationFrame:callback=>{const id=++nextFrame;pending.set(id,callback);return id;},cancelAnimationFrame:id=>pending.delete(id),matchMedia:()=>({matches:false})};
  runInNewContext(mapCode,context);
  const map=window.ZTMap.create({stage,base,fx,land:core.createLand(globalThis.ZT_LAND),labels:{chile:label(),beijing:label(),tag:label()},wide:()=>rect.width>=800,reduced:()=>false});
  // Avoid sharing the mutable application map between fixtures.
  window.ZT={...core,map};
  return {map,window,document,context,base,fx,stage,
    resize(w,h,pixelRatio,left=0,top=0){rect={left,top,width:w,height:h};window.devicePixelRatio=pixelRatio;map.resize();},
    advance(ms){now+=ms;},
    frame(at){const jobs=Array.from(pending.values());pending.clear();jobs.forEach(fn=>fn(at));}
  };
}

export function coordinateBytes(snapshot){
  const coordinates=new Float32Array(snapshot.n*2);
  coordinates.set(snapshot.wx);coordinates.set(snapshot.wy,snapshot.n);
  return Buffer.from(coordinates.buffer);
}
