import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const source=readFileSync(new URL('../assets/atmosphere/orbit.js',import.meta.url),'utf8');
function setup({failed=[],float=true,options={}}={}){
  const events=[],programs=[],shaders=[];
  let next=0,clock=0,lost=false;
  const name=source=>source.includes('cachedEarth')?'cache':source.includes('in vec2 meshUv')?'mesh':source.includes('lightingWidth')?'analytic':'day';
  const gl=new Proxy({
    VERTEX_SHADER:'vertex',FRAGMENT_SHADER:'fragment',LINK_STATUS:'link',COMPILE_STATUS:'compile',NO_ERROR:0,FRAMEBUFFER_COMPLETE:1,
    createShader(type){const shader={id:next++,type};shaders.push(shader);return shader;},
    shaderSource(shader,source){shader.source=source;},
    compileShader(shader){events.push(['compile',shader.id]);},
    createProgram(){const program={id:next++,shaders:[]};programs.push(program);return program;},
    attachShader(program,shader){program.shaders.push(shader);if(shader.type==='fragment')program.name=name(shader.source);},
    linkProgram(program){events.push(['link',program.name]);program.submitted=true;},
    getProgramParameter(program,key){assert.equal(key,'link');events.push(['status',program.name]);return !failed.includes(program.name);},
    getProgramInfoLog(program){return program.name+' link failed';},
    getShaderParameter(shader,key){assert.equal(key,'compile');events.push(['shader-status',shader.id]);return shader.type==='vertex';},
    getShaderInfoLog(){return 'fragment failed';},
    deleteShader(shader){shader.deleted=true;},
    deleteProgram(program){program.deleted=true;},
    getUniformLocation(program,n){assert(program.submitted);assert(!failed.includes(program.name));return {program,n};},
    getAttribLocation:()=>0,
    getParameter:()=>16384,
    getError:()=>0,
    checkFramebufferStatus:()=>1,
    getExtension(ext){if(ext==='EXT_color_buffer_float')return float?{}:null;if(ext==='WEBGL_lose_context')return {loseContext(){lost=true;}};return null;}
  },{get:(o,k)=>k in o?o[k]:typeof k==='string'&&k===k.toUpperCase()?2:()=>({})});
  const canvas={width:1,height:1,style:{},setAttribute(){},remove(){},getContext:()=>gl,addEventListener(){}};
  const window={performance:{now:()=>clock++}};
  runInNewContext(source,{window,document:{createElement:()=>canvas},navigator:{deviceMemory:8}});
  return {create:()=>window.ZTOrbitHD.create(null,options),events,programs,shaders,get lost(){return lost;}};
}

test('all enabled programs link before the first blocking result query; resize never compiles',()=>{
  const s=setup(),orbit=s.create();
  const firstStatus=s.events.findIndex(e=>e[0]==='status');
  assert.equal(s.events.slice(0,firstStatus).filter(e=>e[0]==='link').length,3);
  assert(!s.events.some(e=>e[0]==='shader-status'),'successful links do not need per-shader synchronization');
  assert.equal(s.shaders.filter(x=>x.type==='vertex').length,1,'identical fullscreen vertex is shared');
  assert(s.shaders.every(x=>x.deleted),'shader handles released after linking');
  const submitted=s.events.filter(e=>e[0]==='link'||e[0]==='compile').length;
  orbit.resize(1440,900,2);orbit.resize(390,844,3);
  assert.equal(s.events.filter(e=>e[0]==='link'||e[0]==='compile').length,submitted);
  const d=orbit.diagnostics();
  assert.equal(d.staticCache.supported,true);
  assert.equal(d.dayOptimization.supported,true);
  assert.equal(d.meshOptimization.supported,false);
  assert(d.shaderPreparation.totalMs>=d.shaderPreparation.linkedMs);
  assert(d.shaderPreparation.linkedMs>=d.shaderPreparation.submittedMs);
  orbit.dispose();
  assert(s.programs.every(x=>x.deleted),'all linked programs disposed');
});

test('failed optional links preserve analytic Earth and do not retry compilation at resize',()=>{
  const s=setup({failed:['day','cache']}),orbit=s.create();
  orbit.resize(1440,900,2);
  const d=orbit.diagnostics();
  assert.equal(d.dayOptimization.supported,false);assert.equal(d.staticCache.supported,false);
  assert.equal(s.events.filter(e=>e[0]==='link').length,3);
  assert(d.shaderPreparation.programs.filter(p=>!p.linked).every(p=>p.error.includes('link failed')));
  assert(!s.programs.find(p=>p.name==='analytic').deleted);
  assert.equal(s.lost,false);
  orbit.dispose();
});

test('main program failure releases every submitted object and reports shader diagnostics',()=>{
  const s=setup({failed:['analytic']});
  assert.throws(s.create,/analytic link failed; fragment failed/);
  assert(s.shaders.every(x=>x.deleted));assert(s.programs.every(x=>x.deleted));assert.equal(s.lost,true);
});

test('disabled optional programs stay absent; explicit mesh remains in the preparation batch',()=>{
  const disabled=setup({float:false,options:{day:false}}),a=disabled.create();
  assert.deepEqual(disabled.programs.map(p=>p.name),['analytic']);a.dispose();
  const experiment=setup({options:{mesh:true}}),b=experiment.create();
  assert.deepEqual(experiment.programs.map(p=>p.name),['analytic','day','mesh','cache']);
  const firstStatus=experiment.events.findIndex(e=>e[0]==='status');
  assert.equal(experiment.events.slice(0,firstStatus).filter(e=>e[0]==='link').length,4);
  b.dispose();
});


test('the title may reuse only a still, directly displayed Earth with unchanged material and camera',async()=>{
  const prefetch={request:async()=>({naturalWidth:4096,naturalHeight:2048}),elapsed:()=>1,
    retain(){},dispose(){},diagnostics(){return {};}};
  const orbit=setup({options:{prefetch}}).create();
  try{
    orbit.resize(800,500,1);
    assert(orbit.mount({parentNode:{insertBefore(){}}}));
    assert(await orbit.load());
    function frame(lon=-70.607,digital=0){
      orbit.beginFrame();
      assert(orbit.draw(null,800,500,516,250,225,-33.417,lon,digital,true));
      orbit.endFrame();
      return orbit.diagnostics().reusedFrames;
    }
    assert.equal(frame(),0);
    assert.equal(frame(),1);
    assert.equal(frame(-70.60699),1,'even a tiny pointer movement changes the view');
    assert.equal(frame(),1);
    assert.equal(frame(),2);
    orbit.beginFrame();orbit.endFrame();
    assert.equal(frame(),2,'re-entering the opening must present a fresh frame');
    orbit.resize(800,500,2);
    assert.equal(frame(),2,'resize clears the canvas');
    orbit.setLightingMode('lut');
    assert.equal(frame(),2,'a different lighting program needs a draw');
    assert.equal(frame(-70.607,.2),2,'the digital transition keeps drawing');
    assert.equal(frame(),2);
    assert.equal(frame(),3);
  }finally{orbit.dispose();}
});
