import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const source=readFileSync(new URL('../assets/atmosphere/render.js',import.meta.url),'utf8');
const hero='assets/atmosphere/hd/beijing-hero-cinema.webp';

// Exercise the real renderer's image selection, geometry and lifecycle. DOM
// compositing and natural caption layout still require native browser review.
async function setup({search='',width=390,height=844,dpr=3,direct=true,initialScroll}={}){
  const datasetWrites=[],data={};if(initialScroll!==undefined)data.beijingScroll=initialScroll;
  const dataset=new Proxy(data,{set(target,key,value){datasetWrites.push([key,value]);target[key]=value;return true;},deleteProperty(target,key){datasetWrites.push([key,null]);return delete target[key];}});
  const properties=new Map(),style={getPropertyValue:key=>properties.get(key)||'',setProperty:(key,value)=>properties.set(key,value)};
  const opening={dataset,style};
  const photos=[],weather=[],draws=[],gradients=[];let createdCanvases=0;
  const imageState=image=>({src:image.file,width:image.naturalWidth,height:image.naturalHeight});
  const context=new Proxy({
    createLinearGradient(...bounds){const result={bounds,stops:[],addColorStop(at,color){this.stops.push([at,color]);}};gradients.push(result);return result;},
    createRadialGradient(){return {addColorStop(){}};},
    drawImage(image,...args){draws.push({image:image.file?imageState(image):'canvas',args});}
  },{get:(target,key)=>key in target?target[key]:()=>{}});
  const canvas=()=>({width:1,height:1,getContext:()=>context});
  const stage={...canvas(),parentElement:opening};
  class Image{
    set src(file){this.file=file;this.naturalWidth=file===hero?5887:4096;this.naturalHeight=file===hero?3790:2048;queueMicrotask(()=>{if(!this.cancelled)this.onload?.();});}
    decode(){return Promise.resolve();}
    removeAttribute(){this.cancelled=true;}
  }
  const orbit={load:async()=>true,isReady:()=>true,canPresent:()=>true,draw:()=>true,resize(){},seal(){},dispose(){}};
  const photo={beginFrame(){},endFrame(){},warm(){return true;},resize(){},dispose(){},draw(planes,options){photos.push({planes:planes.map(p=>({...p,image:imageState(p.image)})),options:{...options}});return direct;}};
  const window={location:{search:search+(search?'&':'?')+'beijingScene=temple'},ZTOrbitHD:{create:()=>orbit},ZTPhotos:{create:()=>photo},ZTUnfold:{create:()=>({prepare(){},invalidate(){},dispose(){},draw(){},canPresent:()=>true})},
    ZTBeijingWeather:{create:(_canvas,city='beijing')=>({beginFrame(){},endFrame(){},dispose(){},draw(t,strength,source,anchor,_ctx,w,h,subject,panorama){weather.push({city,t,strength,source:source?{...source,image:imageState(source.image)}:null,anchor,w,h,subject,panorama});}})}};
  runInNewContext(source,{window,Image,document:{createElement(){createdCanvases++;return canvas();}},navigator:{deviceMemory:8},fetch:async()=>({ok:false}),queueMicrotask,setTimeout,clearTimeout});
  const renderer=window.ZTAtmosphere.create(stage,()=>{});
  renderer.resize(width,height,dpr);assert.equal(await renderer.ready(),true);
  const clear=()=>{photos.length=weather.length=draws.length=gradients.length=0;};clear();
  return {renderer,stage,opening,datasetWrites,photos,weather,draws,gradients,clear,createdCanvases:()=>createdCanvases};
}

test('scroll layout is exact-query opt-in and never writes its dataset on the original path',async()=>{
  for(const search of ['', '?templeScroll=0','?templeScroll=10','?xtempleScroll=1','?templeScroll=01']){
    const s=await setup({search,initialScroll:'host-owned'});
    try{
      s.renderer.render(19.5,0,0,false);
      assert.equal(s.opening.dataset.beijingScroll,'host-owned');
      assert.equal(s.datasetWrites.some(([key])=>key==='beijingScroll'),false);
    }finally{s.renderer.dispose();}
    assert.equal(s.opening.dataset.beijingScroll,'host-owned');
  }
});

test('opt-in keeps the exact native photo, camera, pointer and weather drawing inputs',async()=>{
  for(const [width,height,dpr] of [[390,844,3],[320,568,2],[600,1000,2],[1440,900,2]]){
    const a=await setup({width,height,dpr}),b=await setup({search:'?templeScroll=1',width,height,dpr});
    try{
      for(const [t,x,y] of [[17.52,0,0],[17.80,.73,-.41],[18.08,0,0],[19.5,-.8,.9],[20.8,.8,-.9],[21.9,0,0]]){
        a.clear();b.clear();a.renderer.render(t,x,y,false);b.renderer.render(t,x,y,false);
        assert.equal(JSON.stringify(b.photos),JSON.stringify(a.photos),'photo planes/options must retain all source and camera values');
        assert.equal(JSON.stringify(b.weather),JSON.stringify(a.weather),'snow/light inputs and protected architecture must not change');
        assert.equal(JSON.stringify(b.draws),JSON.stringify(a.draws),'existing canvas image work must not change');
        assert.equal(b.stage.width,Math.round(width*dpr));assert.equal(b.stage.height,Math.round(height*dpr));
        assert.equal(b.createdCanvases(),a.createdCanvases(),'no additional explicit canvas');
      }
    }finally{a.renderer.dispose();b.renderer.dispose();}
  }
});

test('scene exit, old-hero opt-out, resize and disposal restore the original CSS path',async()=>{
  const s=await setup({search:'?flightProfile=1&templeScroll=1'});
  try{
    assert.equal(s.opening.dataset.beijingScroll,'false');
    s.renderer.render(19.5,0,0,false);assert.equal(s.opening.dataset.beijingScroll,'true');
    s.renderer.render(22.41,0,0,false);assert.equal(s.opening.dataset.beijingScroll,'false');
    s.renderer.render(19.5,0,0,false);assert.equal(s.opening.dataset.beijingScroll,'true');
    s.renderer.resize(844,390,3);assert.equal(s.opening.dataset.beijingScroll,'false');
    s.renderer.render(19.5,0,0,false);assert.equal(s.opening.dataset.beijingScroll,'false');
    s.renderer.resize(390,844,3);assert.equal(s.opening.dataset.beijingScroll,'false');
    s.renderer.render(19.5,0,0,false);assert.equal(s.opening.dataset.beijingScroll,'true');
    s.renderer.resize(768,1024,2);s.renderer.render(19.5,0,0,false);assert.equal(s.opening.dataset.beijingScroll,'false','tablet retains original layout in this mobile-only trial');
    s.renderer.resize(600,700,2);s.renderer.render(19.5,0,0,false);assert.equal(s.opening.dataset.beijingScroll,'false','wide phone retains the original matte instead of exposing a large two-color side margin');
  }finally{s.renderer.dispose();}
  assert.equal(Object.hasOwn(s.opening.dataset,'beijingScroll'),false);
  const old=await setup({search:'?templeScroll=1&templePanorama=0'});
  try{old.renderer.render(19.5,0,0,false);assert.equal(old.opening.dataset.beijingScroll,'false');}finally{old.renderer.dispose();}
});

test('owned dataset restoration preserves prior state and a later external owner',async()=>{
  const prior=await setup({search:'?templeScroll=1',initialScroll:'previous'});
  prior.renderer.render(19.5,0,0,false);prior.renderer.dispose();
  assert.equal(prior.opening.dataset.beijingScroll,'previous');
  const changed=await setup({search:'?templeScroll=1'});
  changed.renderer.render(19.5,0,0,false);changed.opening.dataset.beijingScroll='external';changed.renderer.dispose();
  assert.equal(changed.opening.dataset.beijingScroll,'external');
});

test('canvas fallback changes only the existing mobile panorama matte, not image pixels or geometry',async()=>{
  for(const [width,height] of [[390,844],[600,700],[1440,900]]){
    const a=await setup({width,height,direct:false}),b=await setup({search:'?templeScroll=1',width,height,direct:false});
    try{
      a.renderer.render(19.5,.43,-.27,false);b.renderer.render(19.5,.43,-.27,false);
      assert.equal(JSON.stringify(b.draws),JSON.stringify(a.draws));
      assert.equal(a.draws.filter(d=>d.image.src===hero).length,1);
      if(width<=600&&width/height<.84){
        assert.deepEqual(b.gradients[0].stops,[[0,'#f4f7f8'],[.392,'#f4f7f8'],[.392,'#d2c0af'],[1,'#d2c0af']]);
        assert.notEqual(JSON.stringify(b.gradients[0].stops),JSON.stringify(a.gradients[0].stops));
      }else assert.equal(JSON.stringify(b.gradients),JSON.stringify(a.gradients));
      assert.equal(b.gradients.length,a.gradients.length,'recolor existing background without a new gradient or canvas');
    }finally{a.renderer.dispose();b.renderer.dispose();}
  }
});
