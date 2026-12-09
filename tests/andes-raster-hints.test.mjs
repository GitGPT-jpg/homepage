import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const sha=value=>createHash('sha256').update(value).digest('hex');
const bytes=readFileSync(new URL('./fixtures/photo-compositor55-reference.json',import.meta.url));
assert.equal(sha(bytes),'820ed20fedec0339c0abb9ab2e3fb5afe723509176695724d510332d11d87803');
const reference=JSON.parse(bytes),candidate=readFileSync(new URL('../assets/atmosphere/photos.js',import.meta.url),'utf8');
const base='https://example.test/homepage/',plain=value=>JSON.parse(JSON.stringify(value));
const p0='assets/atmosphere/hd/andes-p0-hd.webp',p1='assets/atmosphere/hd/andes-p1-hd.webp';

// A small inline-declaration/DOM model. Its oracle is the frozen actual55
// implementation, not another implementation of the new selection guard.
// These contracts do not simulate browser layers, rasterization or pixels.
function laboratory(source,{search='',cloneChange,denyBase=false,baseURI=base}={}){
  const events=[],reads=[],nodes=[],clones=[];let serial=0;
  function styleFor(owner){
    const values=new Map(),priority=new Map();
    const css=key=>key==='willChange'?'will-change':key==='zIndex'?'z-index':key==='clipPath'?'clip-path':key==='maskImage'?'mask-image':key;
    const write=(key,value,weight,kind)=>{values.set(key,String(value));priority.set(key,weight);events.push(['style',owner.id,key,String(value),weight,kind]);};
    const api={
      getPropertyValue(key){reads.push([owner.id,'value',key]);return values.get(key)||'';},
      getPropertyPriority(key){reads.push([owner.id,'priority',key]);return priority.get(key)||'';},
      setProperty(key,value,weight=''){write(key,value,weight,'setProperty');},
      removeProperty(key){const old=values.get(key)||'';values.delete(key);priority.delete(key);events.push(['style',owner.id,key,'','','removeProperty']);return old;}
    };
    const style=new Proxy({}, {get(_,key){if(Object.hasOwn(api,key))return api[key];return values.get(css(key))||'';},set(_,key,value){write(css(key),value,'','assign');return true;}});
    return {style,api,snapshot:()=>Object.fromEntries([...values].map(([key,value])=>[key,{value,priority:priority.get(key)||''}])),
      seed(data){for(const [key,value] of Object.entries(data)){values.set(key,value.value);priority.set(key,value.priority);}}};
  }
  class Element{
    constructor(tag){
      this.id=++serial;this.tagName=tag.toUpperCase();this.children=[];this.parentNode=null;this.attributes={};this.complete=false;this.naturalWidth=0;this.naturalHeight=0;this._currentSrc=undefined;
      this._style=styleFor(this);this.style=this._style.style;
      this.dataset=new Proxy({}, {set:(target,key,value)=>{target[key]=String(value);events.push(['dataset',this.id,key,String(value)]);return true;}});
      for(const key of ['className','alt','draggable','decoding']){let value='';Object.defineProperty(this,key,{get:()=>value,set:next=>{value=next;events.push(['property',this.id,key,next]);}});}
      nodes.push(this);events.push(['create',this.id,this.tagName]);
    }
    get src(){return this.attributes.src?new URL(this.attributes.src,base).href:'';}
    set src(value){this.attributes.src=String(value);events.push(['attribute',this.id,'src',String(value)]);}
    get currentSrc(){return this._currentSrc===undefined?(this.complete?this.src:''):this._currentSrc;}
    set currentSrc(value){this._currentSrc=value;}
    getAttribute(key){return Object.hasOwn(this.attributes,key)?this.attributes[key]:null;}
    setAttribute(key,value){this.attributes[key]=String(value);events.push(['attribute',this.id,key,String(value)]);}
    appendChild(node){return this.insertBefore(node,null);}
    insertBefore(node,before){
      if(node.parentNode){const i=node.parentNode.children.indexOf(node);node.parentNode.children.splice(i,1);}
      const index=before?this.children.indexOf(before):this.children.length;assert(index>=0);
      this.children.splice(index,0,node);node.parentNode=this;events.push(['insert',this.id,node.id,before?.id??null]);return node;
    }
    remove(){if(this.parentNode){const i=this.parentNode.children.indexOf(this);this.parentNode.children.splice(i,1);this.parentNode=null;}events.push(['remove',this.id]);}
    cloneNode(){
      const node=new Element(this.tagName);node.attributes={...this.attributes};node.complete=this.complete;node.naturalWidth=this.naturalWidth;node.naturalHeight=this.naturalHeight;node._currentSrc=this._currentSrc;node._style.seed(this._style.snapshot());
      clones.push(node);events.push(['clone',this.id,node.id]);cloneChange?.(node,this);return node;
    }
    getBoundingClientRect(){throw Error('The production hint must not read layout');}
  }
  const host=new Element('section'),before=new Element('canvas');host.appendChild(before);
  const document={createElement:tag=>{assert.equal(tag,'div','no additional application surface');return new Element(tag);}};
  Object.defineProperty(document,'baseURI',{get(){if(denyBase)throw Error('Default-off must not inspect URL identity');return baseURI;}});
  const window={location:{search,href:new URL(search||'',base).href},URL};
  runInNewContext(source,{window,document,getComputedStyle(){throw Error('No computed-style/layout read');},requestAnimationFrame(){throw Error('No new RAF');}});
  function newImage(src,width,height){const image=new Element('img');image.src=src;image.complete=true;image.naturalWidth=width;image.naturalHeight=height;return image;}
  const images=new Map();
  for(const item of reference.cases)for(const plane of item.planes)if(!images.has(plane.src)){
    images.set(plane.src,newImage(plane.src,plane.width,plane.height));
  }
  const photo=window.ZTPhotos.create(before);
  function planes(index){return reference.cases[index].planes.map(item=>({image:images.get(item.src),...(item.mode===null?{}:{mode:item.mode}),alpha:item.alpha,...item.geometry}));}
  function frame(indices){photo.beginFrame();for(const index of indices){const item=reference.cases[index];photo.draw(planes(index),{key:item.group,...item.options});}photo.endFrame();}
  function snapshot(){return {nodes:nodes.map(n=>({id:n.id,tag:n.tagName,className:n.className,alt:n.alt,draggable:n.draggable,decoding:n.decoding,attributes:{...n.attributes},dataset:{...n.dataset},style:n._style.snapshot(),children:n.children.map(q=>q.id),native:[n.naturalWidth,n.naturalHeight]})),diagnostics:plain(photo.diagnostics())};}
  return {photo,events,reads,nodes,clones,images,planes,frame,snapshot,host,before,newImage,api:window.ZTPhotos};
}
function exercise(lab){
  const states=[];lab.photo.resize(1280,720);lab.photo.warm(lab.planes(0),'andes');states.push(lab.snapshot());
  lab.frame([0]);states.push(lab.snapshot());lab.frame([1,2]);states.push(lab.snapshot());
  lab.photo.resize(1440,900);lab.frame([]);states.push(lab.snapshot());lab.frame([0]);states.push(lab.snapshot());
  lab.photo.dispose();states.push(lab.snapshot());
  return {events:plain(lab.events),states};
}
function withoutHint(result){
  const copy=plain(result);copy.events=copy.events.filter(event=>!(event[0]==='style'&&event[2]==='will-change'));
  for(const state of copy.states){delete state.diagnostics.andesRasterHints;for(const node of state.nodes)delete node.style['will-change'];}
  return copy;
}
function declaration(node){return {value:node.style.getPropertyValue('will-change'),priority:node.style.getPropertyPriority('will-change')};}
function firstP0(lab){return lab.clones.find(node=>node.getAttribute('src')===p0);}

test('the reference is exact55 and every original Andes/mist asset keeps its frozen bytes',()=>{
  assert.equal(reference.baseCommit,'f6036800d7db87f649fc7bcedfebfe82d4d1dbac');
  assert.equal(sha(reference.originalSource),'44689441a1ebffaa001a847eaa4b104592cacb6b3db6e7aed56c28922954b7dd');
  assert.equal(reference.cases.length,3);assert.deepEqual(reference.cases.map(item=>item.planes.length),[6,5,1]);
  for(const [path,item] of Object.entries(reference.assets)){
    const data=readFileSync(new URL('../'+path,import.meta.url));assert.equal(data.length,item.bytes,path);assert.equal(sha(data),item.sha256,path);
  }
});

test('absent and nonexact opt-ins preserve exact55 DOM writes, geometry, reuse and disposal',()=>{
  for(const search of ['', '?andesRasterHints=0','?andesRasterHints=Auto','?andesRasterHints=auto1','?other=andesRasterHints=auto','?andesRasterHints=%61uto']){
    const a=laboratory(reference.originalSource,{search,denyBase:true}),b=laboratory(candidate,{search,denyBase:true});
    assert.deepEqual(exercise(b),exercise(a),search||'query absent');
    assert.equal(b.reads.filter(read=>read[2]==='will-change').length,0,'off path does not inspect inline hint/priority');
  }
});

test('opt-in changes only two existing image hints while every original draw mapping and write stays exact',()=>{
  const a=laboratory(reference.originalSource,{search:'?andesRasterHints=auto'}),b=laboratory(candidate,{search:'?flightProfile=1&andesRasterHints=auto'});
  const expected=exercise(a),actual=exercise(b);assert.deepEqual(withoutHint(actual),withoutHint(expected));
  const changes=actual.events.filter(e=>e[0]==='style'&&e[2]==='will-change');
  assert.equal(changes.filter(e=>e[5]==='setProperty').length,2);assert.equal(changes.filter(e=>e[5]==='removeProperty').length,2);
  const selected=b.clones.filter(node=>changes.some(e=>e[1]===node.id&&e[5]==='setProperty'));
  assert.deepEqual(selected.map(node=>node.getAttribute('src')).sort(),[p0,p1]);
  for(let i=0;i<actual.states.length;i++)for(const node of actual.states[i].nodes){
    const original=expected.states[i].nodes.find(n=>n.id===node.id),transform=node.style.transform?.value;
    if(node.tag!=='IMG'||!transform)continue;assert.equal(transform,original.style.transform.value);assert.equal(node.style.width.value,original.style.width.value);assert.equal(node.style.height.value,original.style.height.value);
    const numbers=transform.match(/[-+]?\d*\.?\d+(?:e[-+]?\d+)?/g).map(Number).slice(1);
    const old=original.style.transform.value.match(/[-+]?\d*\.?\d+(?:e[-+]?\d+)?/g).map(Number).slice(1);
    for(const [u,v] of [[0,0],[1,0],[0,1],[.37,.61],[1,1]]){
      const w=parseFloat(node.style.width.value),h=parseFloat(node.style.height.value);
      assert.equal((numbers[0]+u*w*numbers[3])-(old[0]+u*w*old[3]),0,'CPU source-to-screen x error');
      assert.equal((numbers[1]+v*h*numbers[4])-(old[1]+v*h*old[4]),0,'CPU source-to-screen y error');
    }
  }
  const diag=actual.states.at(-1).diagnostics.andesRasterHints;assert.equal(diag.guardErrors,0);assert.equal(diag.unresolvedRestores,0);assert.equal(diag.ownedNodes,0);
});

test('unknown source, wrong scene/mode, responsive source and mismatched clone never receive the hint',()=>{
  const cases=[
    ['different host',lab=>{lab.images.get(p0).src='https://elsewhere.test/homepage/'+p0;}],
    ['unknown query',lab=>{lab.images.get(p0).src=p0+'?v=unknown';}],
    ['wrong dimensions',lab=>{lab.images.get(p0).naturalWidth=2048;}],
    ['not loaded',lab=>{lab.images.get(p0).complete=false;}],
    ['selected currentSrc differs',lab=>{lab.images.get(p0).currentSrc=base+p1;}],
    ['responsive source',lab=>{lab.images.get(p0).setAttribute('srcset',p0+' 1x');}],
    ['explicit unexpected mode',()=>{},planes=>{planes[0].mode='mist';}],
    ['other group',()=>{},undefined,'andes-near'],
    ['unknown clone source',()=>{},undefined,'andes',node=>{if(node.getAttribute('src')===p0)node.src=p1;}],
    ['unknown clone currentSrc',()=>{},undefined,'andes',node=>{if(node.getAttribute('src')===p0)node.currentSrc=base+p1;}],
    ['wrong clone dimensions',()=>{},undefined,'andes',node=>{if(node.getAttribute('src')===p0)node.naturalHeight=17;}]
  ];
  for(const [label,change,changePlanes,key='andes',cloneChange] of cases){
    const lab=laboratory(candidate,{search:'?andesRasterHints=auto',cloneChange});change(lab);
    const planes=lab.planes(0).slice(0,1);changePlanes?.(planes);lab.photo.draw(planes,{key});
    assert.equal(lab.photo.diagnostics().andesRasterHints.hintWrites,0,label);assert(lab.clones.every(node=>declaration(node).value===''),label);
    lab.photo.dispose();
  }
});

test('existing inline declarations and priorities are not claimed even when their value is auto',()=>{
  for(const [value,priority] of [['transform',''],['transform','important'],['auto',''],['auto','important']]){
    const lab=laboratory(candidate,{search:'?andesRasterHints=auto'});lab.images.get(p0).style.setProperty('will-change',value,priority);
    lab.photo.draw(lab.planes(0).slice(0,1),{key:'andes'});const node=firstP0(lab);
    assert.deepEqual(declaration(node),{value,priority});assert.equal(lab.photo.diagnostics().andesRasterHints.hintWrites,0);
    lab.photo.dispose();assert.deepEqual(declaration(node),{value,priority});
  }
});

test('external value, priority-only and removal changes relinquish ownership without later takeover',()=>{
  for(const [value,priority] of [['transform',''],['transform','important'],['auto','important'],['','']]){
    const lab=laboratory(candidate,{search:'?andesRasterHints=auto'}),planes=lab.planes(0).slice(0,1);
    lab.photo.draw(planes,{key:'andes'});const node=firstP0(lab);assert.deepEqual(declaration(node),{value:'auto',priority:''});
    if(value)node.style.setProperty('will-change',value,priority);else node.style.removeProperty('will-change');
    lab.photo.draw(planes,{key:'andes'});assert.deepEqual(declaration(node),{value,priority});
    node.style.setProperty('will-change','auto','');lab.photo.draw(planes,{key:'andes'});lab.photo.dispose();
    assert.deepEqual(declaration(node),{value:'auto',priority:''},'do not later remove the external owner\'s auto');
    assert.equal(lab.photo.diagnostics().andesRasterHints.hintWrites,1);
  }
});

test('unknown identity restores only the owned hint; hidden/resident reuse keeps the same original nodes',()=>{
  const lab=laboratory(candidate,{search:'?andesRasterHints=auto'}),planes=lab.planes(0);
  lab.photo.resize(1280,720);lab.photo.warm(planes,'andes');const node=firstP0(lab),image=lab.images.get(p0);
  assert.deepEqual(declaration(node),{value:'auto',priority:''});
  lab.frame([]);assert.deepEqual(declaration(node),{value:'auto',priority:''});
  lab.photo.draw(planes.slice(1),{key:'andes'});assert.equal(node.parentNode,null);assert.deepEqual(declaration(node),{value:'auto',priority:''});
  lab.photo.draw(planes,{key:'andes'});assert.equal(firstP0(lab),node);assert.equal(lab.clones.filter(n=>n.getAttribute('src')===p0).length,1);
  image.currentSrc=base+p1;lab.photo.draw(planes,{key:'andes'});assert.deepEqual(declaration(node),{value:'',priority:''});
  image.currentSrc=base+p0;lab.photo.draw(planes,{key:'andes'});assert.deepEqual(declaration(node),{value:'auto',priority:''});
  lab.photo.dispose();assert.deepEqual(declaration(node),{value:'',priority:''});assert.equal(lab.host.children.length,1);
  const diag=lab.photo.diagnostics().andesRasterHints;assert.equal(diag.hintWrites,3);assert.equal(diag.restoreWrites,3);assert.equal(diag.guardErrors,0);assert.equal(diag.unresolvedRestores,0);
});

test('the original resident limit is preserved and discarded nodes do not remain owned by the hint',()=>{
  const lab=laboratory(candidate,{search:'?andesRasterHints=auto'}),template=lab.planes(0)[0];
  for(let i=0;i<15;i++)lab.photo.draw([{...template,image:lab.newImage(p0,4096,2305)}],{key:'andes'});
  const before=lab.photo.diagnostics().andesRasterHints;
  assert.equal(before.hintWrites,15);assert.equal(before.ownedNodes,13,'twelve original resident slots plus the current original plane');
  assert.equal(before.restoreWrites,2,'restore and release nodes which the original cache discards');
  assert.equal(lab.clones.filter(node=>declaration(node).value==='auto').length,13);
  lab.photo.dispose();assert.equal(lab.photo.diagnostics().andesRasterHints.ownedNodes,0);assert(lab.clones.every(node=>declaration(node).value===''));
});

test('missing or untrusted inline style APIs and cross-origin base fail closed without new layout or image work',()=>{
  for(const kind of ['missing','unknown','throws','cross-origin-base','pending-clone']){
    const cloneChange=node=>{
      if(node.getAttribute('src')!==p0)return;
      if(kind==='missing')node._style.api.getPropertyPriority=undefined;
      if(kind==='unknown')node._style.api.getPropertyPriority=()=>undefined;
      if(kind==='throws')node._style.api.getPropertyPriority=()=>{throw Error('unavailable');};
      if(kind==='pending-clone'){node.complete=false;node.naturalWidth=0;node.naturalHeight=0;node.currentSrc='';}
    };
    const lab=laboratory(candidate,{search:'?andesRasterHints=auto',cloneChange,baseURI:kind==='cross-origin-base'?'https://elsewhere.test/homepage/':base});
    lab.photo.draw(lab.planes(0).slice(0,1),{key:'andes'});
    assert.equal(lab.photo.diagnostics().andesRasterHints.hintWrites,kind==='pending-clone'?1:0,kind);
    lab.photo.dispose();
    assert.equal(lab.clones.length,1,'no replacement image is created');
  }
});
