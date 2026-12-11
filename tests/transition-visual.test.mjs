import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {inflateSync} from 'node:zlib';
import {compareTransitionPixels,assertAndesTransition} from '../build/transition-visual.mjs';

// Recorded native-DPR first screenshots are replayed against independent source
// projections, not against another screenshot of the same faulty compositor.
const fixture=JSON.parse(readFileSync(new URL('./fixtures/andes-transition-pixels.json',import.meta.url)));
const pixels=(sample,version)=>({width:sample.width,height:sample.height,
  reference:inflateSync(Buffer.from(sample.reference,'base64')),
  actual:inflateSync(Buffer.from(sample[version].pixels,'base64')),
  eligible:inflateSync(Buffer.from(sample.eligible,'base64'))});

test('transition pixel fixtures use the unchanged original HD source planes',()=>{
  for(const [file,expected] of Object.entries(fixture.sourceSha256)){
    const bytes=readFileSync(new URL('../assets/atmosphere/'+file,import.meta.url));
    assert.equal(createHash('sha256').update(bytes).digest('hex'),expected,file);
  }
});

for(const sample of fixture.cases){
  test(sample.name+' native-DPR accepted Andes frame matches source projection',()=>{
    const result=compareTransitionPixels(pixels(sample,'positive'));
    assertAndesTransition(result);
    assert(result.meanRgbDelta<2,'the accepted photographic frame has small source projection error');
  });
  test(sample.name+' bright but missing Andes frame is rejected',()=>{
    const result=compareTransitionPixels(pixels(sample,'negative'));
    assert(result.meanRgbDelta>50,'the outgoing city is not the incoming mountain photograph');
    assert.throws(()=>assertAndesTransition(result),/projected HD source colors/);
  });
}

test('light and particle exclusion cannot remove most mountain evidence',()=>{
  const sample=pixels(fixture.cases[0],'positive');
  sample.eligible.fill(0,Math.floor(sample.eligible.length*.4));
  assert.throws(()=>assertAndesTransition(compareTransitionPixels(sample)),/enough unobscured mountain pixels/);
});

test('a flat bright substitute does not satisfy photographic detail acceptance',()=>{
  const sample=pixels(fixture.cases[0],'positive');
  for(let i=0;i<sample.actual.length;i+=4){sample.actual[i]=sample.actual[i+1]=sample.actual[i+2]=135;sample.actual[i+3]=255;}
  assert.throws(()=>assertAndesTransition(compareTransitionPixels(sample)));
});
