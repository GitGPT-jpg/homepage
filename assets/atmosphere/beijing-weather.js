// Beijing's current model weather, plus explicitly labelled seasonal art.
(function(global){
  'use strict';
  const url='https://api.open-meteo.com/v1/forecast?latitude=39.8837&longitude=116.4066&current=temperature_2m,weather_code,snowfall,cloud_cover,wind_speed_10m,wind_direction_10m&timezone=Asia%2FShanghai';
  const ttl=15*60*1000,key='zt-beijing-weather-v1';
  const snowCodes=new Set([71,73,75,77,85,86]);
  const rainCodes=new Set([51,53,55,56,57,61,63,65,66,67,80,81,82,95,96,99]);
  const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
  function winter(now=new Date()){
    const month=Number(new Intl.DateTimeFormat('en',{timeZone:'Asia/Shanghai',month:'numeric'}).format(now));
    return month===12||month<=2;
  }
  function classify(current,now=new Date()){
    const valid=Boolean(current&&Number.isFinite(current.weather_code)&&Number.isFinite(current.temperature_2m));
    const code=valid?current.weather_code:-1,snow=valid&&(snowCodes.has(code)||Number(current.snowfall)>0);
    const rain=valid&&rainCodes.has(code)&&!snow;
    const season=winter(now),kind=snow?'snow':rain?'rain':season?'snow':'clear';
    const artistic=kind==='snow'&&!snow;
    const condition=!valid?'天气暂不可用':snow?'雪':rain?'雨':code===45||code===48?'雾':code===3?'阴':code===1||code===2?'多云':'晴';
    return {kind,artistic,valid,season,condition,temperature:valid?Math.round(current.temperature_2m):null,
      intensity:snow?clamp(.60+(Number(current.snowfall)||0)*.24,.60,1):rain?.65:artistic?.48:0,
      wind:valid?clamp((Number(current.wind_speed_10m)||0)*.75,0,36):8,
      direction:valid&&Number.isFinite(current.wind_direction_10m)?Math.sin(current.wind_direction_10m*Math.PI/180):-.6,
      cloud:valid?clamp((Number(current.cloud_cover)||0)/100,0,1):season?.6:0,
      time:valid?String(current.time||''):''};
  }
  function cached(now=Date.now()){
    try{const x=JSON.parse(global.localStorage.getItem(key)||'null');if(x&&now-x.at>=0&&now-x.at<ttl&&Number.isFinite(x.current?.weather_code)&&Number.isFinite(x.current?.temperature_2m))return x.current;}catch(_){}
    return null;
  }
  async function currentWeather(){
    const hit=cached();if(hit)return hit;
    if(!global.fetch)return null;
    const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),2800);
    try{
      const response=await global.fetch(url,{signal:controller.signal,credentials:'omit',referrerPolicy:'no-referrer'});
      if(!response.ok)return null;
      const data=await response.json(),c=data.current;
      if(!Number.isFinite(c?.weather_code)||!Number.isFinite(c?.temperature_2m))return null;
      try{global.localStorage.setItem(key,JSON.stringify({at:Date.now(),current:c}));}catch(_){}
      return c;
    }catch(_){return null;}finally{clearTimeout(timer);}
  }
  function tile(seed,size,count,kind,depth){
    const rnd=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
    const shapes=[];
    for(let i=0;i<count;i++){
      const x=(rnd()*size).toFixed(2),y=(rnd()*size).toFixed(2),a=(.3+rnd()*.6).toFixed(2);
      if(kind==='rain'){
        const len=(6+depth*11+rnd()*8).toFixed(1);
        shapes.push('<path d="M'+x+' '+y+' l-3 '+len+'" stroke="#c4e0ef" stroke-opacity="'+a+'" stroke-width="'+(.6+depth*.4)+'" stroke-linecap="round"/>');
      }else{
        const r=(.45+depth*.90+rnd()*(.6+depth*.7)).toFixed(2);
        shapes.push('<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="'+(depth>1?'url(#flake)':'#edf6ff')+'" opacity="'+a+'"/>');
      }
    }
    const svg='<svg xmlns="http://www.w3.org/2000/svg" width="'+size+'" height="'+size+'" viewBox="0 0 '+size+' '+size+'"><defs><radialGradient id="flake"><stop stop-color="#f7fcff"/><stop offset=".5" stop-color="#eff8ff" stop-opacity=".8"/><stop offset="1" stop-color="#eff8ff" stop-opacity="0"/></radialGradient></defs>'+shapes.join('')+'</svg>';
    return 'url("data:image/svg+xml,'+encodeURIComponent(svg)+'")';
  }
  function create(before){
    if(!before?.parentNode)return null;
    const root=document.createElement('div');root.className='flight-beijing-weather';root.hidden=true;
    const grade=document.createElement('div');grade.className='flight-weather-grade';root.append(grade);
    const flakes=[0,1,2].map((_,i)=>{const n=document.createElement('div');n.className='flight-weather-particles';n.setAttribute('aria-hidden','true');root.append(n);return n;});
    const meta=document.createElement('div');meta.className='flight-weather-meta';
    const state=document.createElement('span'),credit=document.createElement('a');
    credit.target='_blank';credit.rel='noopener noreferrer';credit.hidden=true;meta.append(state,credit);root.append(meta);
    before.parentNode.insertBefore(root,before);
    let weather=classify(cached()),locked=null,alive=true,used=false,mode='',frames=0,requests=0,lastCredit='',lastMeta='';
    const set=(node,k,v)=>{if(node.style[k]!==v)node.style[k]=v;};
    const setData=(k,v)=>{if(root.dataset[k]!==v)root.dataset[k]=v;};
    const fetchPromise=currentWeather().then(c=>{if(alive&&c)weather=classify(c);return c;});requests++;
    function beginFrame(){used=false;}
    const sizes=[317,257,401],counts=[13,10,7],speeds=[21,48,89];
    function draw(t,strength,photo){
      if(strength<=.002)return;
      used=true;frames++;locked||=weather;
      const p=locked;
      setData('weather',p.kind);setData('artistic',String(p.artistic));setData('live',String(p.valid));
      set(root,'opacity',clamp(strength,0,1).toFixed(3));
      if(mode!==p.kind){
        mode=p.kind;
        for(let i=0;i<3;i++){
          flakes[i].style.backgroundImage=p.kind==='clear'?'none':tile(189+i*349,sizes[i],counts[i],p.kind,i);
          flakes[i].style.backgroundSize=sizes[i]+'px '+sizes[i]+'px';
          flakes[i].style.left=flakes[i].style.top=-sizes[i]+'px';
        }
        grade.style.opacity=String(p.kind==='snow'?.25+p.cloud*.16:p.kind==='rain'?.24:p.cloud*.10);
              }
      const label=(p.valid?'北京 '+p.condition+' · '+p.temperature+'°C':'北京天气暂不可用')+(p.artistic?' · 冬季意境飘雪':'')+(p.valid?' · Open-Meteo':'');
      if(label!==lastMeta){lastMeta=label;state.textContent=label;}
      const creditKey=photo?photo.source+'|'+photo.credit:'';
      if(creditKey!==lastCredit){lastCredit=creditKey;credit.hidden=!photo;if(photo){credit.textContent=photo.credit;credit.href=photo.source;}else credit.removeAttribute('href');}
      if(p.kind==='clear')return;
      const elapsed=t-17.52;
      for(let i=0;i<3;i++){
        const size=sizes[i],speed=speeds[i]*(p.kind==='rain'?4:1),drift=(p.direction*p.wind+(i-1)*4)*(1+i*.36);
        const wrap=v=>((v%size)+size)%size;
        set(flakes[i],'transform','translate3d('+wrap(elapsed*drift+Math.sin(elapsed*.8+i)*7).toFixed(2)+'px,'+wrap(elapsed*speed).toFixed(2)+'px,0)');
        set(flakes[i],'opacity',String(p.intensity*[.55,.8,.64][i]));
      }
    }
    function endFrame(){if(root.hidden===used)root.hidden=!used;}
    return {beginFrame,draw,endFrame,ready:fetchPromise,diagnostics:()=>({frames,requests,weather:locked||weather}),dispose(){alive=false;root.remove();}};
  }
  global.ZTBeijingWeather={create,classify,winter};
})(window);
