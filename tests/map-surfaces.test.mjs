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
    dataset:{},setAttribute(){},remove(){},getContext(type){
      assert.equal(type,'bitmaprenderer');
      return context?{transferFromImageBitmap(source){assert.equal(source,bitmap);events.push('transferred');}}:null;
    }
  })};
  const fetch=async file=>{
    assert.equal(file,src);events.push('request');
    return {ok:true,url,blob:async()=>'encoded'};
  };
  runInNewContext(code,{window,document,fetch});
  const photos=window.ZTPhotos.create({parentNode:{insertBefore(){}}});
  return {photos,events,src,url};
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
