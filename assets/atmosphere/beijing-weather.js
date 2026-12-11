// Beijing's current model weather, plus explicitly labelled seasonal art.
(function(global){
  'use strict';
  const palaceScene=!/(?:[?&])beijingScene=temple(?:&|$)/.test(global.location?.search||'');
  if(palaceScene&&!global.ZTPalaceJourney)throw new Error('Forbidden City coordinates must load before its weather model');
  const cities={
    beijing:palaceScene?{name:'北京',...global.ZTPalaceJourney.palace}:{name:'北京',lat:39.8837,lon:116.4066,zone:'Asia/Shanghai'},
    santiago:{name:'圣地亚哥',lat:-33.417,lon:-70.607,zone:'America/Santiago'}
  };
  const ttl=15*60*1000;
  // A cached observation for the old temple coordinate is not a palace report.
  const key=city=>'zt-'+city+'-weather-'+(city==='beijing'&&palaceScene?'palace-v1':'v2');
  function url(city){
    const p=cities[city];
    return 'https://api.open-meteo.com/v1/forecast?latitude='+p.lat+'&longitude='+p.lon+'&current=temperature_2m,weather_code,snowfall,cloud_cover,wind_speed_10m,wind_direction_10m,is_day&timezone='+encodeURIComponent(p.zone);
  }
  const snowCodes=new Set([71,73,75,77,85,86]);
  const rainCodes=new Set([51,53,55,56,57,61,63,65,66,67,80,81,82,95,96,99]);
  const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
  function monthAt(now,city){return Number(new Intl.DateTimeFormat('en',{timeZone:cities[city].zone,month:'numeric'}).format(now));}
  function winter(now=new Date(),city='beijing'){
    const month=monthAt(now,city);
    return city==='santiago'?month>=6&&month<=8:month===12||month<=2;
  }
  function summer(now=new Date(),city='beijing'){
    const month=monthAt(now,city);
    return city==='santiago'?month===12||month<=2:month>=6&&month<=8;
  }
  function classify(current,now=new Date(),city='beijing'){
    const valid=Boolean(current&&Number.isFinite(current.weather_code)&&Number.isFinite(current.temperature_2m));
    const code=valid?current.weather_code:-1,snow=valid&&(snowCodes.has(code)||Number(current.snowfall)>0);
    const rain=valid&&rainCodes.has(code)&&!snow;
    const season=winter(now,city),warm=summer(now,city),day=valid?current.is_day!==0:true;
    const seasonalSnow=city==='beijing'&&season;
    const dust=city==='santiago'&&warm&&day&&(!valid||code<=2);
    const kind=snow?'snow':rain?'rain':seasonalSnow?'snow':dust?'dust':'clear';
    const artistic=(kind==='snow'&&!snow)||kind==='dust';
    const condition=!valid?'天气暂不可用':snow?'雪':rain?'雨':code===45||code===48?'雾':code===3?'阴':code===1||code===2?'多云':'晴';
    return {city,kind,artistic,valid,season,warm,day,condition,temperature:valid?Math.round(current.temperature_2m):null,
      intensity:snow?clamp(.60+(Number(current.snowfall)||0)*.24,.60,1):rain?.65:dust?.30:artistic?.48:0,
      wind:valid?clamp((Number(current.wind_speed_10m)||0)*.75,0,36):8,
      direction:valid&&Number.isFinite(current.wind_direction_10m)?Math.sin(current.wind_direction_10m*Math.PI/180):-.6,
      cloud:valid?clamp((Number(current.cloud_cover)||0)/100,0,1):season?.6:0,
      time:valid?String(current.time||''):''};
  }
  function cached(city,now=Date.now()){
    try{const x=JSON.parse(global.localStorage.getItem(key(city))||'null');if(x&&now-x.at>=0&&now-x.at<ttl&&Number.isFinite(x.current?.weather_code)&&Number.isFinite(x.current?.temperature_2m))return x.current;}catch(_){}
    return null;
  }
  async function currentWeather(city){
    const hit=cached(city);if(hit)return hit;
    if(!global.fetch)return null;
    // Texture preparation can occupy the cold-start main thread for several
    // seconds. Keep the already non-blocking observation alive long enough to
    // survive that first compilation burst instead of falling back forever.
    const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),12000);
    try{
      const response=await global.fetch(url(city),{signal:controller.signal,credentials:'omit',referrerPolicy:'no-referrer'});
      if(!response.ok)return null;
      const data=await response.json(),c=data.current;
      if(!Number.isFinite(c?.weather_code)||!Number.isFinite(c?.temperature_2m))return null;
      try{global.localStorage.setItem(key(city),JSON.stringify({at:Date.now(),current:c}));}catch(_){}
      return c;
    }catch(_){return null;}finally{clearTimeout(timer);}
  }
  // The same seeded tile layout as the DOM backend. Draw visible particles
  // in batches into the existing full-resolution effects canvas rather than
  // promoting three viewport-sized repeating surfaces and two light surfaces.
  function particleLayout(seed,size,count,kind,depth){
    const rnd=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
    return Array.from({length:count},()=>{
      const x=rnd()*size,y=rnd()*size,a=.3+rnd()*.6;
      const r=kind==='rain'?6+depth*11+rnd()*8:kind==='dust'?.35+depth*.48+rnd()*.7:.45+depth*.90+rnd()*(.6+depth*.7);
      return {x,y,a,r};
    });
  }
  function paintParticles(c,p,t,w,h,layouts,sizes,speeds,strength,protectedRect=null,panorama=false){
    if(p.kind==='clear')return 0;
    let count=0;c.save();c.lineCap='round';
    const wrap=(v,size)=>((v%size)+size)%size;
    for(let i=0;i<3;i++){
      const size=sizes[i],speed=speeds[i]*(p.kind==='rain'?4:p.kind==='dust'?-.21:1),drift=(p.direction*p.wind+(i-1)*4)*(1+i*.36);
      const dx=wrap(t*drift+Math.sin(t*.8+i)*7,size),dy=wrap(t*speed,size),alpha=strength*p.intensity*[.55,.8,.64][i];
      c.lineWidth=.6+i*.4;c.fillStyle=p.kind==='dust'?'#ffe3a7':panorama&&p.kind==='snow'&&i===1?'#91aabd':'#edf6ff';c.strokeStyle='#c4e0ef';
      for(let b=0;b<4;b++){
        c.globalAlpha=alpha*(.3+(b+.5)*.15);c.beginPath();
        for(const q of layouts[i]){
          if(Math.min(3,Math.floor((q.a-.3)/.15))!==b)continue;
          const x0=wrap(q.x+dx,size)-size,y0=wrap(q.y+dy,size)-size;
          for(let x=x0;x<=w+q.r;x+=size)for(let y=y0;y<=h+q.r;y+=size){
            if(x+q.r<0||y+q.r<0)continue;
            // The finial, three roof tiers, plaque and facade remain legible:
            // only the tiny distant layer can cross the protected subject.
            if(protectedRect&&i>0&&x+q.r+3>=protectedRect.left&&x-q.r-3<=protectedRect.right&&y+q.r+3>=protectedRect.top&&y-q.r-3<=protectedRect.bottom)continue;
            if(p.kind==='rain'){c.moveTo(x,y);c.lineTo(x-3,y+q.r);}
            else{c.moveTo(x+q.r,y);c.arc(x,y,q.r,0,Math.PI*2);}
            count++;
          }
        }
        if(p.kind==='rain')c.stroke();else c.fill();
      }
    }
    c.restore();return count;
  }
  function tile(seed,size,count,kind,depth){
    const rnd=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
    const shapes=[];
    for(let i=0;i<count;i++){
      const x=(rnd()*size).toFixed(2),y=(rnd()*size).toFixed(2),a=(.3+rnd()*.6).toFixed(2);
      if(kind==='rain'){
        const len=(6+depth*11+rnd()*8).toFixed(1);
        shapes.push('<path d="M'+x+' '+y+' l-3 '+len+'" stroke="#c4e0ef" stroke-opacity="'+a+'" stroke-width="'+(.6+depth*.4)+'" stroke-linecap="round"/>');
      }else if(kind==='dust'){
        const r=(.35+depth*.48+rnd()*.7).toFixed(2);
        shapes.push('<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="#ffe3a7" opacity="'+a+'"/>');
      }else{
        const r=(.45+depth*.90+rnd()*(.6+depth*.7)).toFixed(2);
        shapes.push('<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="'+(depth>1?'url(#flake)':'#edf6ff')+'" opacity="'+a+'"/>');
      }
    }
    const svg='<svg xmlns="http://www.w3.org/2000/svg" width="'+size+'" height="'+size+'" viewBox="0 0 '+size+' '+size+'"><defs><radialGradient id="flake"><stop stop-color="#f7fcff"/><stop offset=".5" stop-color="#eff8ff" stop-opacity=".8"/><stop offset="1" stop-color="#eff8ff" stop-opacity="0"/></radialGradient></defs>'+shapes.join('')+'</svg>';
    return 'url("data:image/svg+xml,'+encodeURIComponent(svg)+'")';
  }
  function create(before,city='beijing',observation){
    if(!before?.parentNode)return null;
    const root=document.createElement('div');root.className='flight-city-weather flight-'+city+'-weather';root.hidden=true;
    const light=document.createElement('div');light.className='flight-city-light';light.setAttribute('aria-hidden','true');
    const sweep=document.createElement('div');sweep.className='flight-city-sweep';sweep.setAttribute('aria-hidden','true');
    const grade=document.createElement('div');grade.className='flight-weather-grade';root.append(grade);
    const flakes=[0,1,2].map((_,i)=>{const n=document.createElement('div');n.className='flight-weather-particles';n.setAttribute('aria-hidden','true');root.append(n);return n;});
    root.append(light,sweep);
    const meta=document.createElement('div');meta.className='flight-weather-meta';
    const state=document.createElement('span'),credit=document.createElement('a');
    credit.target='_blank';credit.rel='noopener noreferrer';meta.append(state,credit);root.append(meta);
    before.parentNode.insertBefore(root,before);
    let weather=classify(cached(city),new Date(),city),locked=null,observationSettled=false,alive=true,used=false,mode='',frames=0,requests=0,lightFrames=0,canvasFrames=0,particleCount=0,layouts=[];
    const preferCanvas=!/(?:[?&])weatherBackend=dom(?:&|$)/.test(global.location?.search||'');
    const fetchPromise=(observation||currentWeather(city)).then(c=>{if(alive&&c)weather=classify(c,new Date(),city);return c;}).finally(()=>{observationSettled=true;});requests++;
    function beginFrame(){used=false;}
    const sizes=[317,257,401],counts=[13,10,7],speeds=[21,48,89];
    const ease=(a,b,t)=>{const u=clamp((t-a)/(b-a),0,1);return u*u*(3-2*u);};
    function draw(t,strength,photo,anchor,c,w,h,protectedRect=null,panorama=false){
      if(strength<=.002)return;
      used=true;frames++;
      // A fast first draw must not freeze the seasonal fallback before the
      // already-started current observation settles.
      const p=observationSettled?(locked||=weather):weather;
      root.dataset.weather=p.kind;root.dataset.artistic=String(p.artistic);root.dataset.live=String(p.valid);root.dataset.day=String(p.day);
      root.style.opacity=String(clamp(strength,0,1));
      const compact=Boolean((preferCanvas||protectedRect)&&c&&w>0&&h>0),next=p.kind+'|'+compact+'|'+Boolean(protectedRect)+'|'+panorama;
      if(mode!==next){
        mode=next;root.dataset.backend=compact?'canvas':'dom';root.dataset.templeProtected=String(Boolean(protectedRect));root.dataset.templePanorama=String(panorama);grade.hidden=Boolean(protectedRect);
        for(const n of [...flakes,light,sweep])n.hidden=compact;
        layouts=sizes.map((s,i)=>particleLayout(189+i*349,s,counts[i],p.kind,i));
        for(let i=0;i<3;i++){
          flakes[i].style.backgroundImage=compact||p.kind==='clear'?'none':tile(189+i*349,sizes[i],counts[i],p.kind,i);
          flakes[i].style.backgroundSize=sizes[i]+'px '+sizes[i]+'px';
          flakes[i].style.left=flakes[i].style.top=-sizes[i]+'px';
        }
        grade.style.opacity=String(p.kind==='snow'?.25+p.cloud*.16:p.kind==='rain'?.24:city==='santiago'?(p.day?.22+p.cloud*.16:.44):p.cloud*.10);
        state.textContent=(p.valid?cities[city].name+' '+p.condition+' · '+p.temperature+'°C':cities[city].name+'天气暂不可用')+(p.artistic?(p.kind==='snow'?' · 冬季意境飘雪':' · 夏日光尘'):'')+(panorama?' · 写意暖光':'')+(p.valid?' · Open-Meteo':'');
      }
      if(photo){if(credit.hidden)credit.hidden=false;if(credit.textContent!==photo.credit)credit.textContent=photo.credit;if(credit.getAttribute('href')!==photo.source)credit.href=photo.source;}
      else if(!credit.hidden){credit.hidden=true;credit.removeAttribute('href');}
      // One restrained, geography-anchored lens light and a moving light field.
      // Their textures are static; only position and opacity change with the film clock.
      const elapsed=t-(city==='santiago'?3.02:17.52);
      if(compact){
        canvasFrames++;
        // Bounded light sprite on the existing transparent stage. The gentle
        // sweep is one gradient fill, not an additional promoted DOM surface.
        if(anchor){
          const reveal=city==='santiago'?ease(0,2.7,elapsed):ease(.3,2.8,elapsed);
          const exit=city==='santiago'?1-ease(4.65,6.4,elapsed):1-ease(4.5,4.9,elapsed);
          const weatherLight=panorama&&protectedRect?.55:p.day?(1-.55*p.cloud):.30,power=(.18+.42*reveal)*exit*weatherLight;
          const radius=(panorama&&protectedRect?Math.min(180,Math.max(36,w*.16),h*.18):protectedRect?Math.min(70,Math.max(22,w*.045)):Math.min(215,Math.max(60,w*(city==='santiago'?.16:.13))))*(.64+.36*Math.sin(Math.PI*ease(0,5.2,elapsed)));
          // Poetic warm light, never a claim about the current weather.
          // Keep its entire support above the protected architecture.
          const lightX=panorama&&protectedRect?anchor.x-w*.09:anchor.x;
          const lightY=panorama&&protectedRect?protectedRect.top-radius-3:protectedRect?anchor.y-radius*.5:anchor.y;
          c.save();c.globalAlpha=strength*power*(protectedRect?(panorama?.90:.35):1);
          const g=c.createRadialGradient(lightX,lightY,0,lightX,lightY,radius);
          g.addColorStop(0,'rgba(255,245,207,.70)');g.addColorStop(.04,'rgba(255,196,106,.49)');g.addColorStop(.19,'rgba(255,193,107,.20)');g.addColorStop(1,'rgba(255,188,98,0)');
          c.fillStyle=g;c.fillRect(lightX-radius,lightY-radius,radius*2,radius*2);
          const u=ease(.5,4.1,elapsed),x=w*(-.35+1.7*u),span=w*.34;
          c.globalAlpha=strength*Math.sin(Math.PI*u)*(city==='santiago'?.36:.27)*weatherLight;
          if(!protectedRect&&c.globalAlpha>.002){const beam=c.createLinearGradient(x-span,h*.1,x+span,h*.85);beam.addColorStop(0,'rgba(255,220,151,0)');beam.addColorStop(.5,'rgba(255,222,159,.34)');beam.addColorStop(1,'rgba(255,220,151,0)');c.fillStyle=beam;c.fillRect(0,0,w,h);}
          c.restore();lightFrames++;
        }
        particleCount+=paintParticles(c,p,elapsed,w,h,layouts,sizes,speeds,strength,protectedRect,panorama);
        return;
      }
      if(anchor){
        light.style.transform='translate3d('+anchor.x.toFixed(2)+'px,'+anchor.y.toFixed(2)+'px,0) translate(-50%,-50%) scale('+(.64+.36*Math.sin(Math.PI*ease(0,5.2,elapsed))).toFixed(3)+')';
        const reveal=city==='santiago'?ease(0,2.7,elapsed):ease(.3,2.8,elapsed);
        const exit=city==='santiago'?1-ease(4.65,6.4,elapsed):1-ease(4.5,4.9,elapsed);
        const weatherLight=p.day?(1-.55*p.cloud):.30;
        const power=(.18+.42*reveal)*exit*weatherLight;
        light.style.opacity=String(clamp(power,0,1));
        sweep.style.opacity=String(clamp(Math.sin(Math.PI*ease(.5,4.1,elapsed))*(city==='santiago'?.36:.27)*weatherLight,0,1));
        sweep.style.transform='translate3d('+(-45+90*ease(.5,4.1,elapsed)).toFixed(2)+'%,0,0)';
        lightFrames++;
      }else{light.style.opacity=sweep.style.opacity='0';}
      if(p.kind==='clear')return;
      for(let i=0;i<3;i++){
        const size=sizes[i],speed=speeds[i]*(p.kind==='rain'?4:p.kind==='dust'?-.21:1),drift=(p.direction*p.wind+(i-1)*4)*(1+i*.36);
        const wrap=v=>((v%size)+size)%size;
        flakes[i].style.transform='translate3d('+wrap(elapsed*drift+Math.sin(elapsed*.8+i)*7).toFixed(2)+'px,'+wrap(elapsed*speed).toFixed(2)+'px,0)';
        flakes[i].style.opacity=String(p.intensity*[.55,.8,.64][i]);
      }
    }
    function endFrame(){if(root.hidden===used)root.hidden=!used;}
    return {beginFrame,draw,endFrame,ready:fetchPromise,diagnostics:()=>({frames,requests,lightFrames,canvasFrames,particleCount,weather:locked||weather}),dispose(){alive=false;root.remove();}};
  }
  global.ZTBeijingWeather={create,currentWeather,classify,winter,summer,particleLayout};
})(window);
