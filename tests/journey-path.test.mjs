import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const window={};
runInNewContext(readFileSync(new URL('../assets/atmosphere/journey-path.js',import.meta.url),'utf8'),{window});
const {route,greatCircleRoute,mountainCamera,travelLens,smooth,palace,santiago}=window.ZTPalaceJourney;
const {europe}=window.ZTPalaceJourney;
const dot=(a,b)=>a.reduce((v,x,i)=>v+x*b[i],0);
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const length=v=>Math.hypot(...v);
const angle=(a,b)=>Math.atan2(length(cross(a,b)),dot(a,b));

test('the route uses fixed city WGS84 endpoints and preserves their separate timezones',()=>{
  assert.deepEqual(Array.from(route.at(0)),[-33.417,-70.607]);
  assert.deepEqual(Array.from(route.at(1)),[39.915888888889,116.39066666667]);
  assert.equal(santiago.zone,'America/Santiago');assert.equal(palace.zone,'Asia/Shanghai');
  assert.notEqual(palace.lon,116.3972,'do not mistake an unverified shifted map coordinate for WGS84');
});
test('all 1001 samples remain on the same Earth great-circle plane with monotone angular travel',()=>{
  const start=route.vector(0),end=route.vector(1),normal=cross(start,end);
  let last=-1;
  for(let i=0;i<=1000;i++){
    const p=i/1000,v=route.vector(p),distance=angle(start,v);
    assert(Math.abs(length(v)-1)<2e-13,'route must remain on the unit sphere');
    assert(Math.abs(dot(normal,v))<2e-13,'route must remain in the endpoints great-circle plane');
    assert(distance>=last-1e-13);last=distance;
    assert(Math.abs(distance+angle(v,end)-route.angle)<2e-12,'no geographic detour or reversed segment');
    assert(route.at(p).every(Number.isFinite));
  }
});
test('longitude seam crossing does not jump world position or travel direction',()=>{
  let seams=0;
  for(let i=1;i<=2000;i++){
    const a=route.at((i-1)/2000),b=route.at(i/2000);
    if(Math.abs(a[1]-b[1])>180)seams++;
    assert(Math.abs(angle(route.vector((i-1)/2000),route.vector(i/2000))-route.angle/2000)<2e-12);
  }
  assert.equal(seams,1,'the Pacific crossing must handle its actual longitude seam');
});
test('ambiguous antipodal or invalid coordinates are observable instead of producing a guessed route',()=>{
  assert.throws(()=>greatCircleRoute({lat:0,lon:0},{lat:0,lon:180}),/non-antipodal/);
  assert.throws(()=>greatCircleRoute({lat:91,lon:0},{lat:0,lon:1}),/WGS84/);
  assert.throws(()=>greatCircleRoute({lat:0,lon:0},{lat:0,lon:0}),/Distinct/);
});
test('route endpoint records and vectors cannot diverge when the callers later change their objects',()=>{
  const from={lat:-33.417,lon:-70.607},to={lat:39.915888888889,lon:116.39066666667};
  const r=greatCircleRoute(from,to),a=Array.from(r.at(0)),b=Array.from(r.at(1));
  from.lat=0;from.lon=0;to.lat=90;to.lon=0;
  assert.deepEqual(Array.from(r.at(0)),a);assert.deepEqual(Array.from(r.at(1)),b);
  assert.equal(r.from.lat,a[0]);assert.equal(r.to.lon,b[1]);
  assert(Math.abs(angle(r.vector(0),r.vector(1))-r.angle)<2e-12);
});
test('all 201 Europe samples coincide with the map beam for the film endpoints',()=>{
  const sandbox={};runInNewContext(readFileSync(new URL('../assets/core.js',import.meta.url),'utf8'),sandbox);
  const beam=sandbox.ZT.geo.eastArc(santiago,palace,200,50);
  for(let i=0;i<=200;i++){
    const [lat,lon]=europe.at(i/200);
    assert(Math.abs(lat-beam[i].lat)<1e-10&&Math.abs(lon-beam[i].lon)<1e-10);
    if(i)assert(lon>beam[i-1].lon);
  }
});

test('European flight has no dwell or speed discontinuity and meets the regional descent exactly',()=>{
  const sample=t=>travelLens(t,1440,900,17,true).p;
  for(let i=0;i<1000;i++){
    const t=12.02+3.63*i/1000;
    assert(sample(t+3.63/1000)>sample(t));
  }
  const e=1e-6;
  for(const t of [12.02,14.44,15.65]){
    assert(Math.abs((sample(t+e)-2*sample(t)+sample(t-e))/e)<.00001);
  }
  assert.equal(sample(12.02),0);assert.equal(sample(15.65),1);
  assert.deepEqual(Array.from(europe.at(1)),[palace.lat,palace.lon]);
});

test('the eastbound trail follows the globe even when the pointer offsets the camera',()=>{
  const rad=Math.PI/180;
  for(let i=0;i<=100;i++){
    const p=i/100,[a,b]=europe.at(p),centre=[a-2.8,b+4.5];
    const project=europe.projectTrail(p,centre,20,30,400),v=centre[0]*rad;
    for(let j=0;j<=10;j++){
      const t=Math.max(0,p-.0255*j),[lat,lon]=europe.at(t),l=(lon-centre[1])*rad;
      const q=project(t),phi=lat*rad;
      assert(q.front);
      assert(Math.abs(q.x-(20+400*Math.cos(phi)*Math.sin(l)))<1e-9);
      assert(Math.abs(q.y-(30-400*(Math.sin(phi)*Math.cos(v)-Math.cos(phi)*Math.cos(l)*Math.sin(v))))<1e-9);
    }
  }
});

test('the mountain camera keeps moving through both original internal scene boundaries',()=>{
  for(const t of [9.73,12.02])for(const depth of [.08,.3,.56,1]){
    const e=1e-4,a=mountainCamera(t-e,depth),b=mountainCamera(t,depth),c=mountainCamera(t+e,depth);
    assert(c.zoom>a.zoom,'no static Andes tableau between original scenes');
    for(const k of ['fx','fy','zoom','truck','rise'])assert(Math.abs((b[k]-a[k])/e-(c[k]-b[k])/e)<.001,k+' velocity continuity');
  }
});
test('depth creates true near/far parallax and forward perspective without a blur or resolution parameter',()=>{
  for(let i=1;i<=120;i++){
    const t=7.55+(14.4-7.55)*i/120,far=mountainCamera(t,.08),near=mountainCamera(t,1);
    assert(near.zoom>far.zoom);assert(near.zoom<=2.1500000001);assert(far.zoom>=1.075);
    assert.deepEqual(Object.keys(near).sort(),['fx','fy','progress','rise','truck','zoom']);
  }
});
test('the orbital lens has continuous position and velocity at ridge exit and its climb/descent turning point',()=>{
  for(const [w,h] of [[1280,720],[1440,900],[390,844]])for(const t of [12.02,14.4,14.82,15.65,16.35,17.72]){
    const e=1e-4,aa=travelLens(t-2*e,w,h),a=travelLens(t-e,w,h),b=travelLens(t,w,h),c=travelLens(t+e,w,h),cc=travelLens(t+2*e,w,h);
    for(const k of ['side','cx','cy','p']){
      assert(Number.isFinite(b[k]));
      const scale=Math.max(1,Math.abs(b[k]));
      // First-order one-sided secants differ by e*f'' even for an analytic
      // exponential zoom. Use second-order one-sided derivatives with the
      // original step and threshold; the first failed measurement is retained.
      const left=(3*b[k]-4*a[k]+aa[k])/(2*e),right=(-3*b[k]+4*c[k]-cc[k])/(2*e);
      assert(Math.abs(left-right)/scale<.001,k+' velocity continuity at '+t);
    }
  }
});
test('the wide-globe turning point has no timed hold and the geographic endpoint precedes regional descent',()=>{
  const a=travelLens(14.72,1440,900),b=travelLens(14.82,1440,900),c=travelLens(14.92,1440,900);
  assert(a.side>b.side&&c.side>b.side);assert(a.p<b.p&&b.p<c.p);
  assert(a.side-b.side>5&&c.side-b.side>5,'the scale must visibly keep changing on both sides of the turn');
  for(const t of [14.72,14.76,14.80,14.82,14.84,14.88]){
    assert(Math.abs(travelLens(t+1/60,1440,900).side-travelLens(t,1440,900).side)>.04,'only the exact turning instant may approach a static frame');
  }
  assert.equal(travelLens(16.35,1440,900).p,1);
  assert(travelLens(15.64,1440,900).p<1);
  for(const [w,h] of [[1440,900],[390,844],[844,390],[900,900],[3440,1440]]){
    const end=travelLens(window.ZTPalaceJourney.orbitArrival,w,h);
    const cover=2*Math.max(end.cx,w-end.cx,end.cy,h-end.cy);
    assert.equal(end.p,1);
    assert(end.side*.45*2400/6371<cover*1.01,'the first satellite plate must enter from zero opacity');
  }
  assert(travelLens(17.72,1440,900).side>travelLens(16.35,1440,900).side);
  assert.equal(smooth(0,1,-1),0);assert.equal(smooth(0,1,2),1);
});

test('screen-space trail agrees with full geographic projection across the flight',()=>{
  const rad=Math.PI/180;
  for(let step=0;step<=100;step++){
    const p=step/100,centre=route.at(p),lat=centre[0]*rad;
    const project=route.projectTrail(p,centre,160,90,2000);
    for(let sample=0;sample<=32;sample++){
      const along=Math.max(0,p-.2*(1-sample/32)),point=project(along);
      const [latitude,longitude]=route.at(along),b=latitude*rad,l=(longitude-centre[1])*rad;
      assert(Math.abs(point.x-(160+2000*Math.cos(b)*Math.sin(l)))<1e-8);
      assert(Math.abs(point.y-(90-2000*(Math.sin(b)*Math.cos(lat)-Math.cos(b)*Math.cos(l)*Math.sin(lat))))<1e-8);
      assert.equal(point.front,true);
    }
  }
});
