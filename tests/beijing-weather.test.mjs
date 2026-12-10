import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const window={location:{search:'?beijingScene=temple'}};
runInNewContext(readFileSync(new URL('../assets/atmosphere/beijing-weather.js',import.meta.url),'utf8'),{window,Intl,Date});
const {classify,winter}=window.ZTBeijingWeather;
const cold=new Date('2026-12-08T12:00:00Z'),hot=new Date('2026-07-08T12:00:00Z');
test('Beijing local winter boundaries are timezone correct',()=>{
  assert(winter(new Date('2026-11-30T16:01:00Z')));
  assert(!winter(new Date('2026-11-30T15:59:00Z')));
});
test('snow codes, snowfall, rain and seasonal art are distinguished',()=>{
  assert.equal(classify({weather_code:73,temperature_2m:-3},cold).artistic,false);
  assert.equal(classify({weather_code:3,temperature_2m:-2,snowfall:.1},cold).kind,'snow');
  const clear=classify({weather_code:0,temperature_2m:1},cold);
  assert.equal(clear.kind,'snow');assert(clear.artistic);assert.equal(clear.condition,'晴');
  assert.equal(classify({weather_code:61,temperature_2m:5},cold).kind,'rain');
  assert.equal(classify({weather_code:0,temperature_2m:27},hot).kind,'clear');
});
test('network failure cannot be falsely reported as live snow',()=>{
  const p=classify(null,cold);assert(!p.valid);assert(p.artistic);assert.equal(p.temperature,null);
  assert.equal(classify(null,hot).kind,'clear');
});

test('December is summer in Santiago, never Beijing-style artificial snowfall',()=>{
  const chile=classify({weather_code:0,temperature_2m:28,is_day:1,cloud_cover:12},cold,'santiago');
  assert(chile.warm);assert(!chile.season);assert(chile.artistic);assert.equal(chile.kind,'dust');
  assert.equal(classify({weather_code:0,temperature_2m:20,is_day:0},cold,'santiago').kind,'clear');
  assert.equal(classify({weather_code:61,temperature_2m:15},cold,'santiago').kind,'rain');
  assert.equal(classify({weather_code:73,temperature_2m:-1},cold,'santiago').kind,'snow');
  assert(winter(hot,'santiago'));assert.equal(classify(null,hot,'santiago').kind,'clear');
});

test('compact weather preserves reproducible three-depth particle geometry',()=>{
  const layout=window.ZTBeijingWeather.particleLayout;
  for(const kind of ['snow','rain','dust'])for(let i=0;i<3;i++){
    const a=layout(189+i*349,317,13,kind,i),b=layout(189+i*349,317,13,kind,i);
    assert.equal(a.length,13);assert.equal(JSON.stringify(a),JSON.stringify(b));
    assert(a.every(p=>p.x>=0&&p.x<317&&p.y>=0&&p.y<317&&p.r>0&&p.a>=.3&&p.a<=.9));
  }
});
