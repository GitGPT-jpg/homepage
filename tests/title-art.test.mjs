import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const labels={'santiago':'圣地亚哥','andes':'安第斯','beijing':'北京','digital':'一束光'};
for(const [key,title] of Object.entries(labels))test('fixed Yu Wei artwork: '+title,()=>{
  const svg=readFileSync(new URL('../assets/atmosphere/title-art/'+key+'.svg',import.meta.url),'utf8');
  assert(svg.includes('aria-label="'+title+'"'));
  assert(svg.includes('<title>'+title+'</title>'));
  assert(svg.includes('<path fill="#f5ecdb" d="'));
  assert(svg.length>8000&&svg.length<30000);
  assert(!/<(?:script|image|text|font|foreignObject)\b|https?:\/\/(?!www\.w3\.org\/2000\/svg)/i.test(svg));
  const box=svg.match(/viewBox="([^"]+)"/)[1].split(' ').map(Number);
  assert(box.every(Number.isFinite)&&box[2]>0&&box[3]>0);
});
