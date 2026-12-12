// Continuous geographic and optical motion for the Santiago → Palace film.
// This changes the requested composition, not pixel density or the film clock.
(function(global){
  'use strict';
  const rad=Math.PI/180,clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
  const mix=(a,b,u)=>a+(b-a)*u;
  const smooth=(a,b,t)=>{
    const u=clamp((t-a)/(b-a),0,1);
    return u*u*u*(10+u*(-15+6*u));
  };
  const ease=(a,b,t)=>{
    const u=clamp((t-a)/(b-a),0,1);
    return u*u*(3-2*u);
  };
  const santiago=Object.freeze({lat:-33.417,lon:-70.607,zone:'America/Santiago'});
  // WGS84: Hall of Supreme Harmony, Wikidata Q3393365, P625.
  // Decimal digits reproduce the source record; they are not survey accuracy.
  const palace=Object.freeze({lat:39.915888888889,lon:116.39066666667,zone:'Asia/Shanghai'});
  const unit=p=>{
    const latitude=p.lat*rad,longitude=p.lon*rad,c=Math.cos(latitude);
    return [c*Math.cos(longitude),Math.sin(latitude),c*Math.sin(longitude)];
  };
  function greatCircleRoute(from,to){
    for(const p of [from,to])if(!Number.isFinite(p?.lat)||!Number.isFinite(p?.lon)||Math.abs(p.lat)>90||Math.abs(p.lon)>180)throw new RangeError('Finite WGS84 route endpoints required');
    const start=Object.freeze({...from}),end=Object.freeze({...to});
    const a=unit(start),b=unit(end),dot=clamp(a.reduce((sum,x,i)=>sum+x*b[i],0),-1,1);
    const angle=Math.acos(dot),sine=Math.sin(angle);
    if(angle<1e-8||Math.abs(sine)<1e-8)throw new RangeError('Distinct, non-antipodal route endpoints required');
    const tangent=b.map((x,i)=>(x-dot*a[i])/sine);
    function vector(progress){
      const p=clamp(progress,0,1);
      if(p===0)return a.slice();if(p===1)return b.slice();
      const theta=angle*p,c=Math.cos(theta),s=Math.sin(theta);
      return a.map((x,i)=>x*c+tangent[i]*s);
    }
    function at(progress){
      const p=clamp(progress,0,1);
      if(p===0)return [start.lat,start.lon];if(p===1)return [end.lat,end.lon];
      const v=vector(p);
      return [Math.asin(clamp(v[1],-1,1))/rad,Math.atan2(v[2],v[0])/rad];
    }
    // A great circle projects onto the tangent through the view centre.
    // Compute that tangent once per frame, including at the longitude seam.
    function projectTrail(progress,centre,x,y,radius){
      const theta=progress*angle,s=Math.sin(theta),c=Math.cos(theta);
      const tx=tangent[0]*c-a[0]*s,ty=tangent[1]*c-a[1]*s,tz=tangent[2]*c-a[2]*s;
      const lat=centre[0]*rad,lon=centre[1]*rad,sl=Math.sin(lon),cl=Math.cos(lon);
      const east=radius*(-tx*sl+tz*cl);
      const north=radius*(ty*Math.cos(lat)-(tx*cl+tz*sl)*Math.sin(lat));
      return along=>{
        const delta=(along-progress)*angle,offset=Math.sin(delta);
        return {x:x+east*offset,y:y-north*offset,front:Math.abs(delta)<Math.PI/2};
      };
    }
    return Object.freeze({from:start,to:end,angle,vector,at,projectTrail});
  }
  // Keep the old geodesic for archived cuts and their registered atlas.
  const route=greatCircleRoute(santiago,palace);

  // Match the beam on the final map (geo.eastArc, 50° bow), with the film's
  // precise camera endpoints. This eastbound path is not a single geodesic.
  function eastbound(progress){
    const p=clamp(progress,0,1);
    if(p===0)return [santiago.lat,santiago.lon];
    if(p===1)return [palace.lat,palace.lon];
    return [mix(santiago.lat,palace.lat,p)+50*Math.sin(Math.PI*p),
      mix(santiago.lon,palace.lon,p)];
  }
  const europe=Object.freeze({
    at:eastbound,
    projectTrail(progress,centre,x,y,radius){
      // Project each geographic sample onto the current globe. The tangent
      // shortcut for a great circle would produce a straight, detached tail.
      const lat=centre[0]*rad,lon=centre[1]*rad,sl=Math.sin(lat),cl=Math.cos(lat);
      return along=>{
        const [a,b]=eastbound(along),phi=a*rad,delta=b*rad-lon;
        const north=Math.sin(phi),forward=Math.cos(phi)*Math.cos(delta);
        return {x:x+radius*Math.cos(phi)*Math.sin(delta),
          y:y-radius*(cl*north-sl*forward),front:sl*north+cl*forward>0};
      };
    }
  });
  // A continuous velocity through the European leg. Avoid putting all of
  // Western Europe behind the ridge while it still covers the camera.
  function europeProgress(t){
    const mid=14.44,crossing=.46,speed=.188;
    if(t<=mid){
      const u=clamp((t-12.02)/(mid-12.02),0,1);
      return crossing*u*u*(3-2*u)+speed*(mid-12.02)*u*u*(u-1);
    }
    const u=clamp((t-mid)/(orbitArrival-mid),0,1);
    return crossing+(1-crossing)*u*u*(3-2*u)+speed*(orbitArrival-mid)*u*(1-u)*(1-u);
  }

  function mountainCamera(t,depth=.4){
    // One motion spans glass entrance, valley flight and ridge exit. The
    // foreground approaches faster because its perspective depth is nearer.
    const u=smooth(7.55,14.4,t),d=clamp(depth,0,1);
    return {progress:u,fx:mix(.59,.535,u),fy:mix(.59,.435,u),
      zoom:1.075/(1-.50*u*(.22+.78*d)),truck:mix(.11,-.14,u),rise:mix(-.055,.105,u)};
  }
  const orbitArrival=15.65;
  function travelLens(t,w,h,nearest=17,viaEurope=false){
    if(!(w>0&&h>0&&nearest>0))throw new RangeError('Positive film viewport and geographic span required');
    const small=Math.min(w,h),big=Math.max(w,h),orbitSide=small*.96;
    const groundSide=big*6371/nearest/.45*2;
    // Keep one continuous turning point, while avoiding the long nearly-static
    // shoulder created by the flatter quintic curve on both sides of it.
    const rise=ease(12.02,14.82,t),dive=ease(14.82,17.72,t);
    // Centre on Beijing before its widest plate starts to fade in.
    const p=viaEurope?europeProgress(t):smooth(12.02,orbitArrival,t);
    const side=orbitSide*Math.exp((1-rise)*Math.log(big*3/orbitSide)+dive*Math.log(groundSide/orbitSide));
    const cx=w*(.535-.07*p),cy=mix(side*.45+h*.35,h*.48+.035*Math.sin(Math.PI*p)*h,rise);
    return {p,side,cx,cy,rise,dive,trail:rise*(1-smooth(.11,.43,dive))};
  }
  global.ZTPalaceJourney=Object.freeze({santiago,palace,route,europe,greatCircleRoute,mountainCamera,travelLens,orbitArrival,smooth});
})(window);
