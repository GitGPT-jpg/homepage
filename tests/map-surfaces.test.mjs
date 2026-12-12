import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const code=readFileSync(new URL('../assets/atmosphere/photos.js',import.meta.url),'utf8');
function fixture({context=true,delay}={}){
  const events=[],window={},src='assets/atmosphere/hd/palace-88-hd.webp';
  const url='https://example.test/'+src;
  const bitmap={width:4096,height:4096,close(){events.push('closed');}};
  window.createImageBitmap=async blob=>{
    assert.equal(blob,'encoded');
    await delay;
    return bitmap;
  };
  const document={createElement:()=>({
    dataset:{},style:{},children:[],setAttribute(){},
    appendChild(node){node.remove();node.parentNode=this;this.children.push(node);},
    insertBefore(node,sibling){
      node.remove();node.parentNode=this;
      this.children.splice(sibling?this.children.indexOf(sibling):this.children.length,0,node);
    },
    replaceChildren(){for(const child of [...this.children])child.remove();},
    remove(){
      if(!this.parentNode)return;
      this.parentNode.children.splice(this.parentNode.children.indexOf(this),1);
      this.parentNode=null;
    },
    getContext(type){
      assert.equal(type,'bitmaprenderer');
      return context?{transferFromImageBitmap(source){assert.equal(source,bitmap);events.push('transferred');}}:null;
    }
  })};
  const fetch=async file=>{
    assert.equal(file,src);events.push('request');
    return {ok:true,url,blob:async()=>'encoded'};
  };
  runInNewContext(code,{window,document,fetch});
  const parent=document.createElement('div'),photos=window.ZTPhotos.create({parentNode:parent});
  return {photos,events,src,url,root:parent.children[0]};
}

test('map backing retains the fetched URL and native dimensions and releases pixels on disposal',async()=>{
  const {photos,events,src,url}=fixture();
  const map=await photos.preparePlate(src);
  assert.equal(map.currentSrc,url);
  assert.equal(map.src,src);
  assert.equal(map.surface.width,map.naturalWidth);
  assert.equal(map.surface.height,4096);
  assert.deepEqual(events,['request','transferred','closed']);
  assert.equal(photos.diagnostics().nativePlates,1);
  photos.dispose();
  assert.equal(photos.diagnostics().nativePlates,0);
  assert.equal(map.surface.width,1);
});

test('a decode completing after skip closes the bitmap without presenting it',async()=>{
  let release;
  const {photos,events,src}=fixture({delay:new Promise(resolve=>{release=resolve;})});
  const pending=photos.preparePlate(src);
  await new Promise(resolve=>setImmediate(resolve));
  photos.dispose();release();
  assert.equal(await pending,null);
  assert.deepEqual(events,['request','closed']);
});

test('unsupported transfer falls back before spending any network bytes',async()=>{
  const {photos,events,src}=fixture({context:false});
  assert.equal(await photos.preparePlate(src),null);
  assert.deepEqual(events,[]);
});


test('only the opaque preview stages original bitmaps, released before the first film frame',async()=>{
  const {photos,src,root}=fixture();
  photos.beginStage();photos.beginStage();
  const map=await photos.preparePlate(src);
  const rack=root.children[0];
  assert.equal(root.children.length,1);
  assert.equal(rack.style.inset,'25%');
  assert.equal(rack.children[0],map.surface);
  assert.equal(map.surface.width,4096);
  assert.equal(photos.diagnostics().directPhotoFrames,0);
  photos.finishStage();
  assert.equal(root.children.length,0);
  assert.equal(rack.children.length,0);
  photos.beginStage();
  assert.equal(root.children.length,0,'a late high-res preview cannot reopen the staging layer');
  photos.beginFrame();
  assert(photos.draw([{image:map,x:-240,y:-120,width:1440,height:1440}],{key:'region'}));
  photos.endFrame();
  assert.equal(root.children[0].children[0],map.surface,'the movie uses the identical backing store');
  assert.equal(map.surface.style.width,'4096px');
  assert.equal(photos.diagnostics().staged,1);
  photos.dispose();
});

test('a late decode after the loading screen stays detached until its actual scene',async()=>{
  let resolve;
  const {photos,src,root}=fixture({delay:new Promise(r=>{resolve=r;})});
  photos.beginStage();
  const loading=photos.preparePlate(src);
  await new Promise(done=>setImmediate(done));
  photos.finishStage();resolve();
  const plate=await loading;
  assert.equal(root.children.length,0);
  assert.equal(photos.diagnostics().staged,0);
  assert.equal(plate.surface.height,4096);
  photos.dispose();
});

test('skipping during preflight drops staged nodes and releases their pixels',async()=>{
  const {photos,src,root}=fixture();
  photos.beginStage();
  const plate=await photos.preparePlate(src);
  photos.dispose();
  assert.equal(root.children.length,0);
  assert.equal(plate.surface.width,1);
  photos.beginStage();
  assert.equal(root.children.length,0);
});
