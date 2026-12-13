// A single film clock drives the multipane camera, the moving light and every transition.
(function (global) {
  'use strict';

  const directory = 'assets/atmosphere/';
  const duration = 32.6;
  const beats = [0, 4.7, 10.05, 14.7, 18.7, 23.5, 26.5, 28.1, 30.3];
  const mix = (a, b, u) => a + (b - a) * u;
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const smooth = (a, b, x) => {
    const u = clamp((x - a) / (b - a), 0, 1);
    return u * u * (3 - 2 * u);
  };
  const rad = Math.PI / 180;
  const space = '#060a12';
  const mapLevels = [2400,460,88,17];
  // Measured on the verified Daniel Case photograph, including the finial,
  // all three eaves and red facade, with a small safety margin.
  const templeBounds=Object.freeze([.335,.282,.598,.686]);
  function templeFrame(w,h,iw,ih,progress=0,lookX=0,lookY=0){
    const [l,t,r,b]=templeBounds,split=w/h>=1.20;
    const safe=split?{left:w*.39,right:w*.965,top:h*.075,bottom:h*.805}:{left:w*.035,right:w*.965,top:h*.25,bottom:h*.79};
    const bw=(r-l)*iw,bh=(b-t)*ih,u=clamp(progress,0,1);
    const maxScale=Math.min((safe.right-safe.left)/bw,(safe.bottom-safe.top)/bh);
    const cover=Math.max(w/iw,h/ih);
    const desired=split?h*(.60+.055*u)/bh:Math.min(w*(.88+.04*u)/bw,h*.53/bh);
    const scale=Math.min(maxScale,Math.max(Math.min(cover,maxScale),desired));
    const width=iw*scale,height=ih*scale;
    const axis=(size,viewport,a,b,lo,hi,aim)=>{
      const lower=lo-a*size,upper=hi-b*size;
      const coverLo=Math.min(0,viewport-size),coverHi=Math.max(0,viewport-size);
      const from=Math.max(lower,coverLo),to=Math.min(upper,coverHi);
      return from<=to?clamp(aim,from,to):clamp(aim,lower,upper);
    };
    const x=axis(width,w,l,r,safe.left,safe.right,(safe.left+safe.right)*.5-(l+r)*width*.5-clamp(lookX,-1,1)*w*.012);
    const y=axis(height,h,t,b,safe.top,safe.bottom,(safe.top+safe.bottom)*.5-(t+b)*height*.5-clamp(lookY,-1,1)*h*.008);
    return {x,y,width,height,fullBleed:x<=.5&&y<=.5&&x+width>=w-.5&&y+height>=h-.5,
      subject:{left:x+l*width,top:y+t*height,right:x+r*width,bottom:y+b*height},split};
  }
  // Full photographed panorama, composed as a Chinese album leaf on wide
  // screens and a hanging scroll on portrait screens. Every source edge is
  // visible; the original native image and exact aspect ratio are retained.
  function templePanoramaFrame(w,h,iw,ih,progress=0,lookX=0,lookY=0){
    const [l,t,r,b]=templeBounds,split=w/h>=1.20,u=clamp(progress,0,1);
    const fit=Math.min(w*.99/iw,h*(split?.99:.54)/ih);
    const scale=fit*(.965+.035*u),width=iw*scale,height=ih*scale;
    const x=clamp((w-width)*.5-clamp(lookX,-1,1)*w*.004,0,w-width);
    // Give the bilingual title and complete photograph a continuous reading
    // rhythm, instead of a large blank gap followed by a small framed image.
    const aimY=(split?(h-height)*.5:h*.31)-clamp(lookY,-1,1)*h*.004;
    const lower=split?0:Math.max(0,h*.392-t*height),upper=split?h-height:Math.min(h-height,h*.81-b*height);
    const y=clamp(aimY,lower,upper);
    return {x,y,width,height,fullBleed:false,panorama:true,split,
      subject:{left:x+l*width,top:y+t*height,right:x+r*width,bottom:y+b*height}};
  }
  // The photo completes its optical push during the existing cloud entrance.
  // Throughout the panoramic tableau the original clock, title, snowfall,
  // light and exact pointer-derived camera response continue on every frame.
  function templePanoramaProgress(t){return smooth(17.52,18.08,t);}
  // Bounds measured on the original, EXIF-oriented photographs. The portrait
  // is an axial view; its photographer did not include the outer side wings.
  const palaceBounds=Object.freeze({wide:Object.freeze([0,.265,1,.80]),axis:Object.freeze([0,.05,1,.995])});
  // Matches the Palace-only CSS below: original YuWei SVG viewBox, unchanged
  // responsive type sizes, and two-line colophon. The Latin advance uses a
  // conservative 1em per character plus actual letter-spacing; this reserves
  // wrapping space without querying layout or shrinking the English title.
  const palaceTitleAspect=1917.333/1073.238;
  const palaceEnglishWords=Object.freeze(['BEIJING','·','FORBIDDEN','CITY']);
  function palaceLayout(w,h){
    const mobile=w<=600,row=h<=500&&w>=h;
    const titleSize=mobile?clamp(Math.min(w*.15,h*.074),38,74):clamp(Math.min(w*.07,h*.09),48,88);
    const titleHeight=titleSize*1.1,titleWidth=titleHeight*palaceTitleAspect;
    const englishSize=mobile?clamp(w*.039,13,18):clamp(w*.0165,18,28);
    const englishLineHeight=englishSize*(mobile?1.45:1.38),englishSpacing=mobile?.115:.19;
    const columnGap=clamp(w*.02,16,24),captionWidth=w*.9;
    const englishWidth=row?Math.max(1,captionWidth-titleWidth-columnGap):captionWidth;
    const advance=englishSize*(1+englishSpacing);let englishLines=1,lineWidth=0;
    for(const word of palaceEnglishWords){
      const width=word.length*advance,gap=lineWidth?advance:0;
      if(lineWidth&&lineWidth+gap+width>englishWidth){englishLines++;lineWidth=0;}
      if(width>englishWidth){const lines=Math.ceil(width/englishWidth);englishLines+=lines-1;lineWidth=width-(lines-1)*englishWidth;}
      else lineWidth+=(lineWidth?advance:0)+width;
    }
    const englishHeight=englishLines*englishLineHeight;
    const captionHeight=9+(row?Math.max(titleHeight,englishHeight):titleHeight+8+englishHeight);
    const captionGap=clamp(h*.018,14,20),noteGap=14;
    const noteSize=mobile?clamp(h*.0185,12,17):clamp(w*.0115,13,19);
    const noteHeight=noteSize*1.65*(1+.84),margin=12,revealTravel=16,lookTravel=h*.004;
    // The original reveal translates the caption and its colophon by up to
    // 16px. CSS keeps a positive photo gap during that translation; reserve
    // its full bottom excursion as well as exact pointer travel in both axes.
    const top=margin+captionHeight+captionGap,bottom=margin+noteGap+noteHeight+revealTravel;
    return {row,mobile,titleSize,titleHeight,titleWidth,englishSize,englishLineHeight,englishSpacing,englishLines,englishHeight,englishWidth,columnGap,captionWidth,captionHeight,captionGap,noteSize,noteHeight,noteGap,margin,revealTravel,lookTravel,top,bottom,
      photoHeightLimit:Math.max(1,h-top-bottom-2*lookTravel)};
  }
  function palaceFrame(w,h,iw,ih,progress=0,lookX=0,lookY=0){
    const variant=iw/ih<1?'axis':'wide',[l,t,r,b]=palaceBounds[variant],layout=palaceLayout(w,h);
    const fit=Math.min(w*.99/iw,h*.69/ih,layout.photoHeightLimit/ih),scale=fit*(.965+.035*clamp(progress,0,1));
    const width=iw*scale,height=ih*scale;
    const x=clamp((w-width)*.5-clamp(lookX,-1,1)*w*.004,0,w-width);
    const centreY=clamp((h-height)*.57,layout.top+layout.lookTravel,h-height-layout.bottom-layout.lookTravel);
    const y=centreY-clamp(lookY,-1,1)*layout.lookTravel;
    return {x,y,width,height,variant,fullBleed:false,panorama:true,palace:true,split:variant==='wide',
      subject:{left:x+l*width,top:y+t*height,right:x+r*width,bottom:y+b*height}};
  }
  // The roof and its reflection share one optical axis in the moat photograph.
  function cornerFrame(w,h,iw,ih,t,lookX,lookY){
    const portrait=w<h;
    const push=smooth(17.52,21.80,t);
    const scale=Math.max(w/iw,h/ih)*((portrait?1.012:1.10)+.045*push);
    const width=iw*scale,height=ih*scale;
    const x=clamp(w*(portrait?.51-.010*push:.58-.022*push)-width*.528-clamp(lookX,-1,1)*w*.006,w-width,0);
    const y=clamp(h*((portrait?.44:.45)-.017*push)-height*.435-clamp(lookY,-1,1)*h*.005,h-height,0);
    return {x,y,width,height,variant:'corner',palace:true,fullBleed:true,
      subject:{left:x+width*.408,top:y+height*.307,right:x+width*.651,bottom:y+height*.588}};
  }
  palaceFrame.layout=palaceLayout;
  function palaceProgress(t){return .86*smooth(17.52,18.08,t)+.14*smooth(18.08,21.86,t);}
  function palaceMatte(variant){return variant==='axis'?[[0,'#e3e6e6'],[.45,'#d5d6d2'],[1,'#b9b8ad']]:[[0,'#c8d8e1'],[.34,'#ead8bc'],[.78,'#818970'],[1,'#53624e']];}

  // A single push through the city. The tilt towards the high ridge starts
  // before the skyline leaves, so the next shot inherits the camera motion.
  function glassFrame(w,h,iw,ih,t,lookX=0,lookY=0){
    const push=smooth(3.48,9.12,t),lift=smooth(6.38,9.2,t);
    const scale=Math.max(w/iw,h/ih)*(1.036+.138*push+.138*lift);
    const width=iw*scale,height=ih*scale;
    const target=w*(.508+(.027+.043*lift)*push);
    const x=clamp(target-.524*width-lookX*w*.010,w-width,0);
    const y=clamp((h-height)*(.43+.33*lift)-lookY*h*.008,h-height,0);
    return {x,y,width,height,variant:'glass',time:t};
  }
  function glassHighlight(t){
    const u=smooth(3.56,7.89,t);
    return [.519+.009*u,.568-.202*u];
  }
  function lensMist(u,rising,x,y){
    const f=1-Math.abs(2*u-1);
    return {opacity:smooth(.035,.98,f),vapor:[u,rising?-1:1,x,y]};
  }
  // Match the global texture to the visible sphere. On a 1674px short
  // edge, a complete turn at the opening radius spans ~4544px. Reserve
  // 50% headroom before requesting the 16K surface alongside the photos.
  // Close views always use the original registered satellite tiers.
  function surfaceBudget(w,h,dpr,gpu,search=''){
    if(/(?:[?&])orbitLimit=8192(?:&|$)/.test(search))return 8192;
    if(!gpu||/(?:[?&])orbitLimit=16384(?:&|$)/.test(search))return undefined;
    const circumference=2*Math.PI*.432*Math.min(w,h)*dpr;
    return circumference*1.5<=8192?8192:undefined;
  }
  // Draw the same georegistered tile sequence as square(), including its
  // two short blends to the higher resolution start and end photographs.
  function atlasViews(west,east,atlas,p,cx,cy,side){
    const views=[],box={x:cx-side/2,y:cy-side/2,width:side,height:side};
    const layer=(image,alpha=1,cell=-1)=>{if(image&&alpha>.001)views.push({...box,image,alpha,cell});};
    if(p<=.00001||p>=.99999){
      const endpoint=p<.5?west:east;
      if(endpoint)layer(endpoint);else layer(atlas,1,p<.5?0:63);
    }else if(atlas){
      const frame=p*63,k=Math.floor(frame);
      layer(atlas,1,k);layer(atlas,frame-k,Math.min(63,k+1));
      if(p<.045)layer(west,1-smooth(0,.045,p));
      if(p>.955)layer(east,smooth(.955,1,p));
    }
    return views;
  }

  // All landmark coordinates are in their source image, before the camera transform.
  const sites = {
    santiago: {
      focus: [.585, .49],
      glass: [[.607,.133],[.624,.131],[.641,.503],[.597,.503]],
      edge: [[.58732,.43464],[.58792,.36876],[.58852,.28162],[.59031,.23911],[.59211,.20404],[.59569,.16472],[.59988,.1254]],
      river: [[.199,.713],[.181,.759],[.237,.804],[.311,.854],[.420,.904],[.463,.963]]
    },
    beijing: {focus: [.523,.53], gold: [.51448,.183], plaque: [878/1672,331/941,12.5], eaves: [
      [[.421,.348],[.521,.295],[.627,.351]], [[.386,.457],[.524,.401],[.664,.460]],
      [[.359,.560],[.524,.518],[.692,.560]]
    ]},
    'beijing-tall': {focus:[.50,.53], gold:[.494,.396], plaque: [478/941,788/1672,10.5], eaves: [
      [[.376,.470],[.506,.449],[.634,.470]], [[.330,.517],[.506,.495],[.678,.517]],
      [[.294,.559],[.506,.540],[.716,.559]]
    ]}
  };

  function track(p) {
    const u = smooth(0, 1, p);
    return [-33.417 + 73.3007*u + 37*Math.sin(Math.PI*u)**2, -70.607 + 187.0136*u];
  }

  function projectGeo(place, centre, x, y, radius) {
    const b = place[0]*rad, c = centre[0]*rad, l = (place[1]-centre[1])*rad;
    return {
      x: x + radius * Math.cos(b)*Math.sin(l),
      y: y - radius * (Math.sin(b)*Math.cos(c) - Math.cos(b)*Math.cos(l)*Math.sin(c)),
      front: Math.sin(b)*Math.sin(c) + Math.cos(b)*Math.cos(c)*Math.cos(l) > 0
    };
  }

  function glow(ctx, x, y, radius, strength, cool) {
    if (radius < .2 || strength < .003) return;
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    ctx.globalAlpha *= clamp(strength,0,1);
    const g = ctx.createRadialGradient(x,y,0,x,y,radius);
    g.addColorStop(0, cool ? '#e2f6ff' : '#fff5d2');
    g.addColorStop(.045, cool ? 'rgba(175,221,254,.97)' : 'rgba(255,215,145,.97)');
    g.addColorStop(.22, cool ? 'rgba(119,181,234,.39)' : 'rgba(250,166,84,.43)');
    g.addColorStop(1, cool ? 'rgba(68,125,190,0)' : 'rgba(255,156,82,0)');
    ctx.fillStyle=g;
    ctx.fillRect(x-radius,y-radius,2*radius,2*radius);
    ctx.restore();
  }

  function starField() {
    let seed = 139;
    function random() { seed = (Math.imul(seed,1664525) + 1013904223) >>> 0; return seed/4294967296; }
    return Array.from({length:110}, () => [random(),random(),random(),random()]);
  }

  function create(canvas, onImageReady) {
    const journey=global.ZTPalaceJourney;
    const zoomProgress=journey?.zoomProgress || smooth;
    const palaceScene=!/(?:[?&])beijingScene=temple(?:&|$)/.test(global.location?.search||'');
    const palaceAlbum=/(?:[?&])palaceLayout=album(?:&|$)/.test(global.location?.search||'');
    if(canvas.parentElement?.dataset)canvas.parentElement.dataset.palaceLayout=palaceAlbum?'album':'cinema';
    if(palaceScene&&!journey)throw new Error('Forbidden City journey module is required for the default film');
    const destination=palaceScene?journey.palace:{lat:39.8837,lon:116.4066,zone:'Asia/Shanghai'};
    if(canvas.parentElement?.dataset)canvas.parentElement.dataset.beijingScene=palaceScene?'palace':'temple';
    const routeAt=palaceScene?journey.route.at:track;
    const regionalFile=(city,km)=>palaceScene&&city==='beijing'?'hd/palace-'+(km===2400?'region':km)+'-hd.webp':city+'-'+(km===2400?'region':km)+'.webp';
    const eastPlateFile=palaceScene?'hd/earth-palace-4k.webp':'earth-east.webp';
    const eastHighPlateFile=palaceScene?eastPlateFile:'hd/earth-east-4k.webp';
    const preflightStages={},preparedScenes=[],now=()=>global.performance?.now?.()??Date.now(),preparationStart=now();
    function markPreparation(name){preflightStages[name]=Math.round(now()-preparationStart);}
    markPreparation('rendererStarted');
    const ctx = canvas.getContext('2d', {alpha:true});
    if (!ctx) throw new Error('Canvas unavailable');
    const incoming = document.createElement('canvas');
    const inc = incoming.getContext('2d');
    let incomingGeneration=0;
    const images = new Map(), loads = new Map(), failed = new Set(), retiredImages = new Map(), stars = starField();
    const eastPlate=()=>images.get(eastHighPlateFile)||images.get(eastPlateFile);
    const turnAtlas=()=>palaceScene?images.get('hd/earth-palace-turn-hd.webp'):
      images.get('hd/earth-turn-hd.webp')||images.get('earth-turn.webp')||images.get('earth-turn-small.webp');
    const queue=[],jobs=new Map(),active=new Set();
    const saver=Boolean(navigator.connection?.saveData);
    let pumping=false,preflightTimer=0,releasePreflight,phase=-1,previewed=0;
    let spec = {}, hdSpec = {}, alive = true, w=1, h=1, density=1, px=0, py=0;
    let orbit=null,plates=null,finale=null,photo=null,weather=null,santiagoWeather=null,prefetchPool=null,preparation;
    let beijingObservation,santiagoObservation;
    function initializeLayers(){
      const surfaceLimit=surfaceBudget(w,h,density,regionBackend==='gpu',global.location?.search||'');
      try { orbit=global.ZTOrbitHD?.create(onImageReady,{mesh:/(?:[?&])orbitMesh=1(?:&|$)/.test(global.location?.search||''),regions:regionBackend==='gpu',surfaceLimit,prefetch:prefetchPool}); } catch (_) { /* The 4K orthographic plates remain available. */ }
      if(!orbit)prefetchPool?.dispose();
      plates=orbit?.projection||null;
      if(plates)for(const [file,image] of images)prime(file,image);
      markPreparation('orbitCreated');
      finale=global.ZTUnfold?.create(onImageReady,{handoffCanvas:incoming,handoffGeneration:()=>incomingGeneration,origin:destination});markPreparation('pointsCreated');
      // Preserve the original stacking order when the GPU contexts arrive.
      orbit?.mount?.(canvas);photo=global.ZTPhotos?.create(canvas);finale?.mount?.(canvas);
      weather=global.ZTBeijingWeather?.create(canvas,'beijing',beijingObservation);santiagoWeather=global.ZTBeijingWeather?.create(canvas,'santiago',santiagoObservation);
      orbit?.resize(w,h,density);photo?.resize?.(w,h);finale?.invalidate();
      markPreparation('layersCreated');
    }
    let renderQuality='medium',canvasPhotoFrames=0,preloadTimer=0,coveredGlassFrames=0,hiddenRidgeFrames=0;
    const lockedScenes=new Map(),cinemaLocks=new Map();
    const cinemaSources={santiago:{file:'hd/santiago-cinema.webp',credit:'Photo by Melnavala · CC BY-SA 4.0',source:'https://commons.wikimedia.org/wiki/File:Sky_Costanera_2024.jpg'},beijing:{file:'hd/beijing-hero-cinema.webp',credit:'Photo by Daniel Case · CC BY-SA 3.0',source:'https://commons.wikimedia.org/wiki/File:Hall_of_Prayer_for_Good_Harvest_full_exterior_view.jpg',hero:true},'beijing-tall':{file:'hd/beijing-hero-cinema.webp',credit:'Photo by Daniel Case · CC BY-SA 3.0',source:'https://commons.wikimedia.org/wiki/File:Hall_of_Prayer_for_Good_Harvest_full_exterior_view.jpg',hero:true}};
    if(palaceScene){
      cinemaSources.beijing={file:'hd/beijing-palace-wide.jpg',credit:'Photo by Picrazy2 · 2017 · CC BY-SA 4.0',source:'https://commons.wikimedia.org/wiki/File:Forbidden_City,_as_viewed_from_Jingshan.jpg',palace:true};
      cinemaSources['beijing-tall']={file:'hd/beijing-palace-axis.jpg',credit:'Photo by Another Believer · 2016 · CC BY-SA 4.0',source:'https://commons.wikimedia.org/wiki/File:Beijing_(November_2016)_-_110.jpg',palace:true};
    }
    if(palaceScene&&!palaceAlbum){
      const corner={file:'hd/beijing-palace-corner.webp',credit:'Photo by Czzhermit · CC BY-SA 4.0',source:'https://commons.wikimedia.org/wiki/File:Corner_Tower_of_Forbidden_City.jpg',palace:true,corner:true};
      cinemaSources.beijing=corner;cinemaSources['beijing-tall']=corner;
    }
    const requestedBackend=/(?:[?&])regionBackend=(gpu|dom|crop)(?:&|$)/.exec(global.location?.search||'')?.[1];
    const roomy=(navigator.deviceMemory||8)>=8&&!global.matchMedia?.('(pointer: coarse)')?.matches;
    const gpuEligible=palaceScene&&!palaceAlbum&&!saver&&global.ZTZoom&&roomy;
    const regionBackend=requestedBackend==='crop'?'crop':gpuEligible&&requestedBackend!=='dom'?'gpu':'dom';
    let preparing=true,composited=false,baked=false;
    const atlasOnly=regionBackend==='gpu'&&/(?:[?&])orbitLimit=atlas(?:&|$)/.test(global.location?.search||'');
    function prime(file,image){
      if(!plates||!preparing||now()-preparationStart>10000)return;
      if(baked&&(file==='hd/earth-west-4k.webp'||file===eastPlateFile||file==='hd/earth-palace-turn-hd.webp')){
        plates.upload(image,w,h,false,true);return;
      }
      const regional=/^hd\/(?:santiago|palace)-(?:17|88|460|region)-hd\.webp$/.test(file);
      if(regional||file==='mist.webp'||/^hd\/(?:andes-p[0-3]-hd|santiago-cinema|beijing-palace-corner)\.webp$/.test(file)){
        plates.upload(image,w,h,regional);
      }
    }
    const templePanorama=!/(?:[?&])templePanorama=0(?:&|$)/.test(global.location?.search||'');
    // Isolated, default-off visual experiment. Reuse the existing photograph
    // bounds and caption content height; no layout read or new surface.
    const templeScroll=/(?:[?&])templeScroll=1(?:&|$)/.test(global.location?.search||'');
    const scrollHost=templeScroll?canvas.parentElement:null,scrollPrevious=scrollHost?.dataset?.beijingScroll;
    let scrollWritten;
    function setTempleScroll(active){
      if(!scrollHost?.dataset)return;
      const value=String(active);
      if(scrollHost.dataset.beijingScroll!==value)scrollHost.dataset.beijingScroll=value;
      scrollWritten=value;
    }
    function restoreTempleScroll(){
      if(!scrollHost?.dataset||scrollWritten===undefined||scrollHost.dataset.beijingScroll!==scrollWritten)return;
      if(scrollPrevious===undefined)delete scrollHost.dataset.beijingScroll;
      else scrollHost.dataset.beijingScroll=scrollPrevious;
      scrollWritten=undefined;
    }
    let croppedRegionFrames=0,cinemaFrames=0,santiagoCinemaFrames=0,santiagoPortalFrames=0,templeHeroFrames=0,palaceFrames=0,missingOrbitFallbackFrames=0;
    function cinemaFor(name){if(cinemaLocks.has(name))return cinemaLocks.get(name);const p=cinemaSources[name],image=p&&images.get(p.file);return image?{...p,image}:null;}
    const enhanced = file => file.startsWith('hd/')?file:'hd/'+file.replace('.webp','-hd.webp');
    const imageFor = file => images.get(enhanced(file)) || images.get(file);
    function planesFor(name) {
      if(lockedScenes.has(name))return lockedScenes.get(name);
      const high = hdSpec[name];
      return high && high.planes.every(p=>images.has('hd/'+p.file)) ? high : spec[name];
    }

    function retireImage(file) {
      const image=images.get(file);
      if(!image)return;
      // Release this owner's reference only. A photo group can still be using
      // a clone of the old source until its next update; do not clear its src.
      images.delete(file);
      // Source-pixel equivalent, not a measurement of browser or GPU memory.
      retiredImages.set(file,{file,width:image.naturalWidth,height:image.naturalHeight,rgbaBytes:image.naturalWidth*image.naturalHeight*4});
    }
    function retireSupersededImages() {
      for(const side of ['west','east'])if(images.has('hd/earth-'+side+'-4k.webp'))retireImage('earth-'+side+'.webp');
      for(const city of ['santiago','beijing'])for(const km of mapLevels){
        const file=regionalFile(city,km);
        if(enhanced(file)!==file&&images.has(enhanced(file)))retireImage(file);
      }
      for(const name of Object.keys(cinemaSources))if(cinemaFor(name))retireImage(name+'.webp');
      for(const [name,high] of Object.entries(hdSpec)){
        // A scene locked before its detailed planes arrived must keep its
        // original fallback. Selection and the camera's manifest stay intact.
        if(spec[name]&&planesFor(name)===high&&high.planes.every(p=>images.has('hd/'+p.file))){
          retireImage(name+'.webp');retireImage('hd/'+high.file);
        }
      }
    }

    // Bounded, reprioritizable queue: a seek can promote the next essential
    // image without starting dozens of simultaneous heavyweight image decodes.
    const originalRequests=global.AbortController?new global.AbortController():null;
    let wideOriginalUrl=null;
    async function restoreWideOriginal(file){
      const parts=await Promise.all([1,2].map(async index=>{
        const response=await fetch(directory+file+'.part'+index,{signal:originalRequests?.signal});
        if(!response.ok)throw new Error('Missing original panorama part');
        return response.arrayBuffer();
      }));
      const jpeg=new Blob(parts,{type:'image/jpeg'});
      if(jpeg.size!==14306815)throw new Error('Incomplete original panorama');
      const bytes=await jpeg.arrayBuffer();
      const digest=await crypto.subtle.digest('SHA-256',bytes);
      const hash=Array.from(new Uint8Array(digest),byte=>byte.toString(16).padStart(2,'0')).join('');
      if(hash!=='b708b99654fc71ac405b256c60e2431c64ecce029e7b118a06be62992adadf23'||!alive)throw new Error('Original panorama unavailable');
      wideOriginalUrl=URL.createObjectURL(jpeg);
      return wideOriginalUrl;
    }
    function pump() {
      if(pumping || !alive) return;
      pumping=true;
      queueMicrotask(()=>{
        pumping=false;
        if(!alive)return;
        queue.sort((a,b)=>a.priority-b.priority);
        while(active.size<3 && queue.length) {
          const job=queue.shift(), image=new Image();
          active.add(job);job.image=image;
          image.decoding='async';
          image.fetchPriority=job.priority<=5?'high':'auto';
          const settle=ok=>{
            if(!active.delete(job))return;
            jobs.delete(job.file);
            if(alive) {
              if(ok){images.set(job.file,image);prime(job.file,image);retireSupersededImages();}
              else failed.add(job.file);
            }
            job.resolve(ok&&alive);
            if(alive){
              if(!ok && job.file.startsWith('hd/') && /(?:-p\d+-hd|-cinema)\.webp$/.test(job.file))warmScenes();
              onImageReady?.();pump();
            }
          };
          let decoded=Promise.resolve();
          image.onload=async()=>{
            await decoded;
            settle(true);
          };
          image.onerror=async()=>{
            image.onerror=()=>settle(false);
            if(job.file!=='hd/beijing-palace-wide.jpg'){settle(false);return;}
            try{
              const url=await restoreWideOriginal(job.file);
              if(alive){image.src=url;decoded=image.decode().catch(()=>{});}
            }catch(_){settle(false);}
          };
          image.src=directory+job.file;
          // Request the same source decode now, so it can run while the GPU
          // context initializes; do not defer it behind an onload JS callback.
          try{decoded=image.decode().catch(()=>{});}catch(_){}
        }
      });
    }
    function load(file,priority=30) {
      if(!alive)return Promise.resolve(false);
      if(loads.has(file)) {
        const job=jobs.get(file);
        if(job && priority<job.priority){job.priority=priority;pump();}
        return loads.get(file);
      }
      let resolve;
      const promise=new Promise(done=>{resolve=done;});
      const job={file,priority,resolve};
      jobs.set(file,job);loads.set(file,promise);queue.push(job);pump();
      return promise;
    }

    let details,earliest=0;
    async function loadDetail() {
      const read=async file=>{
        try{const response=await fetch(directory+file+'?v=7');return response.ok?await response.json():{};}
        catch(_){return {};}
      };
      // Decide which resolution to load before queuing either set of planes.
      const [standard,high]=await Promise.all([read('planes.json'),saver?Promise.resolve({}):read('hd/planes.json')]);
      if(!alive)return;
      spec=standard;hdSpec=high;retireSupersededImages();warmScenes();
    }

    function warmScene(name,priority) {
      // A failed new palace original must not silently select a photograph or
      // illustration of a different landmark. The registered Earth remains the
      // failure fallback, and the missing source stays visible in diagnostics.
      if(palaceScene&&name.startsWith('beijing')){load(cinemaSources[name].file,priority-1);return;}
      load(name+'.webp',priority);
      if(saver)return;
      // Load a small base fallback, but never decode superseded high-res
      // depth planes in parallel with a replacement. Queue them only if its
      // verified photograph actually fails to load.
      if(cinemaSources[name]&&!failed.has(cinemaSources[name].file)){load(cinemaSources[name].file,priority-1);return;}
      const high=hdSpec[name];
      if(high && !high.planes.some(p=>failed.has('hd/'+p.file))) {
        // The base image already covers slow or failed plane decodes.
        // On the palace route, prioritize the four actual mountain planes.
        if(!palaceScene||name!=='andes')load('hd/'+high.file,priority+1);
        high.planes.forEach((p,i)=>load('hd/'+p.file,priority+2+i));
      } else if(spec[name])spec[name].planes.forEach((p,i)=>load(p.file,priority+7+i));
    }
    function warmScenes() {
      if(!alive)return;
      // Chapter links can start after an entire city. Decode its photos only
      // if the user then seeks back into that part of the film.
      if(earliest<9.73)warmScene('santiago',3);
      if(earliest<14.4)warmScene('andes',palaceScene?5:18);
      const name=temple(),hero=cinemaSources[name].file;
      if(earliest<22.41)warmScene(name,34);
      // Keep arrival and Andes (through priority 23) ahead of the full temple,
      // but decode it before Beijing's regional plates at priorities 25–32.
      if(earliest<22.41&&!saver&&!failed.has(hero))load(hero,24);
      if(phase>=0)prioritize(phase);
    }
    function warmRegion(city,priority) {
      const levels=saver?[2400,88]:mapLevels;
      levels.forEach((km,i)=>{
        const file=regionalFile(city,km),high=enhanced(file);
        if(palaceScene&&!saver&&file!==high){
          load(high,priority+i*2).then(ok=>{if(!ok&&alive)load(file,priority+i*2);});
        }else{
          load(file,priority+i*2);
          if(!saver)load(high,priority+i*2+1);
        }
      });
    }
    function prioritize(stage) {
      // Future scenes are queued from the start; seeking promotes the target.
      if(stage===0){warmScene('santiago',3);if(earliest<4.55)warmRegion('santiago',4);}
      if(stage===1)warmScene('andes',-4);
      if(stage===2){warmRegion('beijing',-4);warmScene(temple(),-5);load(eastPlateFile,-3);}
      if(stage===3)load(eastPlateFile,-5);
    }
    function ready(start=0){return preparation ||= prepare(start);}
    async function prepare(start) {
      earliest=start;
      markPreparation('readyStarted');
      // Start the city observations before GPU context creation and texture uploads.
      beijingObservation=global.ZTBeijingWeather?.currentWeather?.('beijing');
      santiagoObservation=global.ZTBeijingWeather?.currentWeather?.('santiago');
      const first=load('earth-west.webp',-30);
      const remaining=limit=>Math.max(0,limit-(now()-preparationStart));
      const high=saver?Promise.resolve(false):load('hd/earth-west-4k.webp',-29);
      if(start>=17.52&&start<22.41)warmScene(temple(),-40);
      if(start>=9.73&&start<14.4)warmScene('andes',-40);
      warmScenes();
      if(start<4.55)warmRegion('santiago',4);
      if(start<25.4)warmRegion('beijing',regionBackend==='gpu'?11:25);
      if(regionBackend==='gpu'&&start<22.41)load(cinemaSources[temple()].file,12);
      load(eastPlateFile,start>=14.4?-31:20);
      if(!saver)load(eastHighPlateFile,24);
      if(saver&&start<15.65)load(palaceScene?'hd/earth-palace-turn-hd.webp':'earth-turn-small.webp',17);
      load('mist.webp',9);
      details=loadDetail();
      if(!saver&&!atlasOnly)prefetchPool=global.ZTOrbitHD?.prefetch?.({width:w,height:h,ratio:density})||null;
      // Image src/decode microtasks must run before synchronous context creation.
      // A task yield overlaps existing bounded I/O with GPU initialization; it
      // does not change the preparation deadlines or the movie clock.
      await new Promise(resolve=>setTimeout(resolve,0));
      if(!alive)return false;
      markPreparation('requestsStarted');initializeLayers();
      const orbitLoad=(!saver&&!atlasOnly&&orbit?orbit.load().catch(()=>false):Promise.resolve(false)).then(ok=>{markPreparation('orbitSettled');return ok;});
      // Prepare sharp starting images and GPU textures before the first frame.
      // Slow devices/network keep the bundled plates rather than uploading a
      // giant texture while playing. The 16K source is never removed.
      await Promise.race([Promise.allSettled([first,high,orbitLoad]),
        new Promise(resolve=>{releasePreflight=resolve;preflightTimer=setTimeout(resolve,remaining(plates?8700:6500));})]);
      clearTimeout(preflightTimer);orbit?.seal?.();
      markPreparation('textureDeadline');
      // Give slow transfers the same preflight window as the photos. A missed
      // surface deadline must not disable the independent map and city programs.
      baked=Boolean(plates&&!orbit?.isReady());
      if(baked){
        if(start<15.65)load('hd/earth-palace-turn-hd.webp',-32);
        for(const [key,value] of images)prime(key,value);
      }
      if(!saver && !orbit?.isReady() && start<15.65){
        if(palaceScene)load('hd/earth-palace-turn-hd.webp',17);
        else{load('earth-turn.webp',16);load('hd/earth-turn-hd.webp',17);}
      }
      if(!images.has('earth-west.webp') && !images.has('hd/earth-west-4k.webp') && !orbit?.isReady()) {
        await Promise.allSettled([first,high]);
      }
      if(!alive)return false;
      markPreparation('initialPlateReady');
      // Decode and stage forthcoming scenes while the opening plate is visible.
      // Do not block slow connections indefinitely. Geometry and image assets
      // are unchanged, and missed deadlines remain observable in telemetry.
      if(photo?.warm){
        await Promise.race([Promise.resolve(details).then(()=>Promise.allSettled([...loads.values()])),new Promise(resolve=>{preloadTimer=setTimeout(resolve,plates?remaining(10000):Math.min(2000,remaining(8500)));})]);
        clearTimeout(preloadTimer);
        if(!alive)return false;
        preparing=false;plates?.seal();
        for(const [name,t] of [['santiago',5.5],['andes',10.7],[temple(),19.5]]){
          if(earliest>=(name==='santiago'?9.73:name==='andes'?14.4:22.41))continue;
          const planes=photoPlanes(name,t),staged=Boolean(plates?.supports(planes,w,h,name==='andes')||photo.warm(planes,name));
          if(name==='andes')plates?.stageValley(planes,w,h);
          preparedScenes.push({name,staged,images:planes.map(p=>({src:p.image?.getAttribute?.('src')||p.image?.src||'',width:p.image?.naturalWidth,height:p.image?.naturalHeight}))});
        }
      }
      if(preparing){preparing=false;plates?.seal();}
      markPreparation('photosPrepared');
      finale?.prepare?.();
      markPreparation('pointsPrepared');
      // Move the first cache fill and point-pipeline draw out of the movie.
      // Both waits run concurrently and have their own bounded deadline. Slow
      // or unsupported drivers retain the full-quality normal rendering path.
      if(!saver && remaining(10500)>0){
        await Promise.allSettled([
          Promise.resolve().then(()=>orbit?.prewarmStationary?.(w,h,destination)),
          Promise.resolve().then(()=>finale?.prewarm?.(w,h,canvas.width,canvas.height))
        ]);
      }
      if(!alive)return false;
      markPreparation('ready');
      return Boolean(images.has('earth-west.webp') || images.has('hd/earth-west-4k.webp') || orbit?.isReady());
    }

    function temple() { return w/h < .84 ? 'beijing-tall' : 'beijing'; }

    function resize(width,height,dpr) {
      // Native DPR is a rendering contract, including fractional browser zoom.
      // Unsupported allocation must remain an observable failure or fallback;
      // never silently substitute a pixel budget for the requested density.
      const nextDensity=Number.isFinite(dpr)&&dpr>0?dpr:1;
      if(width===w && height===h && nextDensity===density && canvas.width===Math.round(width*nextDensity) && canvas.height===Math.round(height*nextDensity))return;
      w=width;h=height;density=nextDensity;previewed=0;lockedScenes.clear();cinemaLocks.clear();photo?.resize?.(w,h);
      if(templeScroll)setTempleScroll(false);
      retireSupersededImages();
      orbit?.resize(w,h,density);
      finale?.invalidate();
      for (const [el,c] of [[canvas,ctx],[incoming,inc]]) {
        el.width = Math.max(1,Math.round(w*density));
        el.height = Math.max(1,Math.round(h*density));
        c.setTransform(el.width/w,0,0,el.height/h,0,0);
        c.imageSmoothingEnabled=true; c.imageSmoothingQuality=renderQuality;
      }
      incomingGeneration++;
      if(canvas.parentElement?.style){
        const svg='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 '+w+' '+h+'"><rect width="100%" height="100%" fill="'+space+'"/>'+stars.map(([x,y,light,size])=>'<rect x="'+(x*w).toFixed(2)+'" y="'+(y*h).toFixed(2)+'" width="'+(.55+size*.57).toFixed(2)+'" height="'+(.55+size*.57).toFixed(2)+'" fill="#c1d1df" opacity="'+(.14+.4*light).toFixed(3)+'"/>').join('')+'</svg>';
        canvas.parentElement.style.backgroundImage='url("data:image/svg+xml,'+encodeURIComponent(svg)+'")';
      }
      if (details) warmScenes();
      markPreparation('resized');
    }

    function background(c,t,direct=false) {
      if(direct){c.clearRect(0,0,w,h);return;}
      c.fillStyle=space; c.fillRect(0,0,w,h);
      c.fillStyle='#c1d1df';
      for (const [x,y,light,size] of stars) {
        c.globalAlpha=.14+.40*light;
        const a=.55+size*.57;
        c.fillRect(x*w+Math.sin(t*.08)*1.6+px*(1+size),y*h+py*(1+size),a,a);
      }
      c.globalAlpha=1;
    }

    // Draw only the visible crop when a regional plate grows to thousands of screen widths.
    function square(c,image,cx,cy,side,alpha=1,cell=-1) {
      if (!image || alpha<=.001) return;
      const raw = cell < 0 ? image.naturalWidth : image.naturalWidth/8;
      const ox = cell < 0 ? 0 : (cell%8)*raw;
      const oy = cell < 0 ? 0 : Math.floor(cell/8)*raw;
      const x=cx-side/2,y=cy-side/2;
      const dx=Math.max(0,x),dy=Math.max(0,y),dw=Math.min(w,x+side)-dx,dh=Math.min(h,y+side)-dy;
      if (dw<=0 || dh<=0) return;
      c.save(); c.globalAlpha*=alpha;
      c.drawImage(image,ox+(dx-x)*raw/side,oy+(dy-y)*raw/side,dw*raw/side,dh*raw/side,dx,dy,dw,dh);
      c.restore();
    }

    function earth(c,t,mode,anchor,visibleHeight=h) {
      const small=Math.min(w,h), big=Math.max(w,h);
      const nearest=navigator.connection?.saveData ? 88 : 17;
      const orbitSide=small*.96, groundSide=big*6371/nearest/.45*2;
      let p=0,side=orbitSide,cx=w*.5,cy=h*.48,regional='',trail=1;
      if (mode==='arrival') {
        const d=zoomProgress(.95,4.03,t);
        side*=Math.exp(d*Math.log(groundSide/orbitSide));
        cx+=mix(.035,0,d)*w; cy+=mix(.02,0,d)*h;
        regional='santiago';
      } else if (mode==='travel') {
        if(palaceScene){({p,side,cx,cy,trail}=journey.travelLens(t,w,h,nearest));}
        else{
          p=clamp((t-12.65)/3.70,0,1);
          const rise=smooth(12.24,14.46,t), dive=smooth(15.6,17.72,t);
          side*=Math.exp((1-rise)*Math.log(big*3/orbitSide)+dive*Math.log(groundSide/orbitSide));
          cx+=(.035-.07*p)*w;
          cy=mix(side*.45+h*.35,cy+.035*Math.sin(Math.PI*p)*h,rise);
          trail=rise*(1-smooth(.11,.43,dive));
        }
        if (p===1) regional='beijing';
      } else {
        p=1;
        const pull=zoomProgress(22.18,25.32,t), centre=smooth(21.92,23.38,t);
        side*=Math.exp((1-pull)*Math.log(groundSide/orbitSide));
        cx=mix(anchor.x,w*.50,centre);cy=mix(anchor.y,h*.49,centre);
        regional='beijing';
      }
      const atlas = turnAtlas();
      const west=images.get('hd/earth-west-4k.webp') || images.get('earth-west.webp');
      const east=eastPlate();
      const centre=routeAt(p);
      const look=(mode==='arrival' ? 1-smooth(.55,1.25,t) : mode==='travel' ? smooth(14,14.5,t)*(1-smooth(15.1,15.7,t)) : 0);
      // Once an opaque registered regional plate covers the view, the Earth pass
      // would be completely hidden. Avoid its full-screen GPU/Canvas transfer.
      const coverage=2*Math.max(cx,w-cx,cy,h-cy);
      let opaqueLevel=-1;
      if(regional) for(let i=0;i<mapLevels.length;i++) {
        const km=mapLevels[i],size=side*.45*km/6371;
        if(size>=coverage*1.45 && imageFor(regionalFile(regional,km))) opaqueLevel=i;
      }
      const alternate=baked&&opaqueLevel<0&&c===ctx?atlasViews(west,east,atlas,p,cx,cy,side):null;
      const gpuViews=alternate&&plates.supports(alternate,w,h);
      const direct=c===ctx && opaqueLevel<0 && Boolean(gpuViews||orbit?.canPresent?.());
      const regionPlanes=[];
      if(regional)for(const km of mapLevels.slice(Math.max(0,opaqueLevel))){
        const size=side*.45*km/6371,alpha=smooth(1.01,1.45,size/coverage),image=imageFor(regionalFile(regional,km));
        if(alpha>.001&&image)regionPlanes.push({image,x:cx-size/2,y:cy-size/2,width:size,height:size,alpha});
      }
      // On departure the first opaque satellite image can acquire a new
      // compositor tile one presentation late, leaving only stars and the
      // glint. Paint the visible native-source crop into this frame until the
      // selected region stops covering the viewport and the globe emerges.
      const cropDeparture=palaceScene&&mode==='departure'&&t>=22.41&&opaqueLevel>=0&&density>=2&&w>h&&h<=500;
      const usePlates=c===ctx&&(direct||opaqueLevel>=0)&&plates?.supports(regionPlanes,w,h);
      const directRegion=usePlates||(!cropDeparture&&regionBackend!=='crop'&&c===ctx&&(direct||opaqueLevel>=0)&&photo?.draw(regionPlanes,{key:'region',z:0}));
      if(c===ctx)composited=Boolean(directRegion&&!usePlates);
      if(!usePlates&&(regionBackend==='crop'||cropDeparture)&&c===ctx&&regionPlanes.length)croppedRegionFrames++;
      // A full opaque crop overwrites every pixel, including the star field.
      if(directRegion||opaqueLevel<0)background(c,t,direct||directRegion);
      const realTime=opaqueLevel>=0 || (gpuViews&&plates.draw(alternate,w,h,{baked:true})) ||
        orbit?.draw(c,w,h,cx,cy,side*.45,centre[0]-py*2.8*look,centre[1]+px*4.5*look,0,direct,false,false,visibleHeight);
      if (!realTime) {
      if(direct)background(c,t);
      if (p<=.00001 || p>=.99999 || !atlas) {
        if (!atlas && p>.00001 && p<.99999) {
          if(palaceScene){
            // Normal playback waits in canRender for the real route atlas.
            // A caller bypassing that guard must not masquerade a two-plate
            // dissolve as a geographic flight; retain an explicit failure.
            missingOrbitFallbackFrames++;load('hd/earth-palace-turn-hd.webp',-30);
          }else{square(c,west,cx,cy,side);square(c,east,cx,cy,side,smooth(.32,.68,p));}
        } else {
          const endpoint=p<.5 ? west : east;
          if (endpoint) square(c,endpoint,cx,cy,side);
          else square(c,atlas,cx,cy,side,1,p<.5 ? 0 : 63);
        }
      } else {
        const frame=p*63, k=Math.floor(frame);
        square(c,atlas,cx,cy,side,1,k);
        square(c,atlas,cx,cy,side,frame-k,Math.min(63,k+1));
        if (p<.045) square(c,west,cx,cy,side,1-smooth(0,.045,p));
        if (p>.955) square(c,east,cx,cy,side,smooth(.955,1,p));
      }
      }
      if(usePlates)plates.draw(regionPlanes,w,h,{region:true});
      const r=side*.45;
      if (regional && !directRegion) {
        for (const km of mapLevels.slice(Math.max(0,opaqueLevel))) {
          const size=r*km/6371, opacity=smooth(1.01,1.45,size/coverage);
          square(c,imageFor(regionalFile(regional,km)),cx,cy,size,opacity);
        }
      }
      if (mode==='travel') {
        if(trail===0){
          if(palaceScene)glow(c,cx,cy,small*.021,.66*smooth(15.98,16.53,t)*(1-smooth(17.07,17.52,t)));
          return;
        }
        c.save(); c.lineCap='round';c.globalAlpha=trail;
        const projection=palaceScene ? journey.route.projectTrail(p,centre,cx,cy,r*1.005) : null;
        let last;
        for (let i=0;i<=32;i++) {
          const along=clamp(p-.20*(1-i/32),0,1);
          const point=projection ? projection(along) : projectGeo(routeAt(along),centre,cx,cy,r*1.005);
          if (last && point.front && last.front) {
            c.strokeStyle='rgba(255,215,153,'+((i/32)**1.65*.83)+')';
            c.lineWidth=.7+i/32;
            c.beginPath();c.moveTo(last.x,last.y);c.lineTo(point.x,point.y);c.stroke();
          }
          last=point;
        }
        c.restore();
        glow(c,cx,cy,small*.020,.86*trail);
      } else {
        const a=mode==='arrival' ? smooth(.65,1.55,t)*(1-smooth(3.1,4.1,t)) : smooth(21.9,22.95,t)*(1-.5*smooth(24.15,25.4,t));
        glow(c,cx,cy,small*(.018+.006*Math.sin(t*1.3)),a);
      }
    }

    function camera(name,t,depth=.4) {
      if(name==='santiago') {
        const u=smooth(2.8,8.4,t), launch=smooth(7.0,9.8,t);
        return {fx:mix(sites.santiago.focus[0]-.045,sites.santiago.focus[0],u),fy:mix(.57,sites.santiago.focus[1],u),
          zoom:1.065+.085*u+.35*launch,truck:.085-.17*u,rise:.032*u-.014};
      }
      if(name==='andes') {
        if(palaceScene)return journey.mountainCamera(t,depth);
        const u=smooth(7.9,14.0,t);
        return {fx:mix(.58,.54,u),fy:mix(.58,.46,u),zoom:1.09+.16*u,
          truck:.115-.245*u,rise:mix(-.055,.10,u)};
      }
      const near=smooth(16.3,21.65,t),out=smooth(21.65,23.25,t);
      return {fx:sites[name].focus[0],fy:sites[name].focus[1]-.040*near-.024*out,zoom:1.105+.075*near-.10*out,
        truck:mix(-.058,.045,near),rise:mix(-.035,.017,near)};
    }

    function transform(name,t,d) {
      const source=imageFor(name+'.webp'), info=spec[name];
      const iw=info?.w || source?.naturalWidth || 1672, ih=info?.h || source?.naturalHeight || 941;
      const cam=camera(name,t,d);
      // The new forward camera already includes its perspective depth. Do not
      // apply the legacy residual a second time or change the source planes.
      const residual=palaceScene&&name==='andes'?1:1+(cam.zoom-1)*.29*(d-.4);
      const scale=Math.max(w/iw,h/ih)*cam.zoom*residual;
      const width=iw*scale,height=ih*scale;
      // One coherent camera move, with only a small depth residual between layers.
      const look = name==='santiago' ? 1-smooth(7.1,7.7,t) : name==='andes' ? 1-smooth(11.7,12.2,t) : 1-smooth(21.3,21.9,t);
      const truck=(cam.truck*(d-.29)-px*look*(.022+.009*d))*Math.min(w,h);
      const rise=(cam.rise*(d-.27)-py*look*(.014+.006*d))*Math.min(w,h);
      return {s:scale,iw,ih,x:clamp(w*.5-cam.fx*width+truck,Math.min(w-width,0),0),
        y:clamp(h*.5-cam.fy*height+rise,Math.min(h-height,0),0)};
    }

    function point(cam,uv) {return {x:cam.x+cam.iw*cam.s*uv[0],y:cam.y+cam.ih*cam.s*uv[1]};}
    function landmark(name,t,uv) {
      const plane=cinemaPlane(name,t);
      if(plane){const q=name==='santiago'?uv:plane.mode==='temple-hero'?[.467,.305]:plane.variant==='corner'?[.528,.315]:plane.palace?[.50,plane.variant==='axis'?.36:.45]:[.52,.39];return {x:plane.x+q[0]*plane.width,y:plane.y+q[1]*plane.height};}
      return point(transform(name,t,name==='andes' ? .48 : .55),uv);
    }
    function cityLightAnchor(name,t){return name==='santiago'?landmark(name,t,cinemaFor(name)?glassHighlight(t):[.606,.133]):landmark(name,t,sites[name].gold);}
    function cinemaPlane(name,t){
      const source=cinemaFor(name);if(!source)return null;
      const image=source.image,chile=name==='santiago';
      if(source.corner)return {image,mode:'palace-panorama',time:t,...cornerFrame(w,h,image.naturalWidth,image.naturalHeight,t,px,py)};
      if(source.palace)return {image,mode:'palace-panorama',...palaceFrame(w,h,image.naturalWidth,image.naturalHeight,palaceProgress(t),px,py)};
      if(source.hero){const frame=templePanorama?templePanoramaFrame:templeFrame;const f=frame(w,h,image.naturalWidth,image.naturalHeight,templePanorama?templePanoramaProgress(t):smooth(17.52,21.65,t),px,py);return {image,mode:'temple-hero',...f};}
      if(chile)return {image,...glassFrame(w,h,image.naturalWidth,image.naturalHeight,t,px,py)};
    }

    function mistPlanes(t,name){
      const tex=images.get('mist.webp');if(!tex)return [];
      const m=Math.min(w,h),andes=name==='andes',base=andes ? .55 : name==='santiago' ? .62 : .74;
      return [0,1].map(i=>({image:tex,mode:'mist',alpha:andes ? .32 : .16,x:w*(i*.70-.37)+Math.sin(t*(.17+i*.045)+i)*w*.12+px*m*.013,y:h*base-m*(.12+i*.055)+Math.sin(t*.28+i)*m*.01,width:w*(andes?1.22:1.06),height:m*(andes ? .29 : .20)}));
    }
    function photoPlanes(name,t,omitCrest=false){
      const result=[],im=imageFor(name+'.webp'),cinema=cinemaPlane(name,t);
      if(cinema){return [cinema];}
      if(hasPlanes(name)){
        const info=planesFor(name),list=info.planes;
        for(let i=0;i<list.length;i++){
          if(i===list.length-1){result.push(...mistPlanes(t,name));if(omitCrest)break;}
          const p=list[i],image=images.get((info===hdSpec[name]?'hd/':'')+p.file),d=list.length===4?[.08,.3,.56,1][i]:[.08,.55,1][i],cam=transform(name,t,d);
          result.push({image,x:cam.x+p.x*cam.s,y:cam.y+p.y*cam.s,width:(p.w||image.naturalWidth)*cam.s,height:(p.h||image.naturalHeight)*cam.s});
        }
      }else if(im){const cam=transform(name,t,.4);result.push({image:im,x:cam.x,y:cam.y,width:cam.iw*cam.s,height:cam.ih*cam.s});result.push(...mistPlanes(t,name));}
      return result;
    }
    function lockScene(name){
      if(cinemaSources[name]&&!cinemaLocks.has(name))cinemaLocks.set(name,cinemaFor(name));
      if(!lockedScenes.has(name)&&hasPlanes(name))lockedScenes.set(name,planesFor(name));
    }
    function mist(c,t,name) {
      const tex=images.get('mist.webp');
      if (!tex) return;
      const m=Math.min(w,h), andes=name==='andes';
      const base=andes ? .55 : name==='santiago' ? .62 : .74;
      c.save();
      c.globalCompositeOperation='screen'; c.globalAlpha=andes ? .32 : .16;
      for (let i=0;i<2;i++) {
        const width=w*(andes?1.22:1.06);
        const x=w*(i*.70-.37)+Math.sin(t*(.17+i*.045)+i)*w*.12+px*m*.013;
        c.drawImage(tex,x,h*base-m*(.12+i*.055)+Math.sin(t*.28+i)*m*.01,width,m*(andes ? .29 : .20));
      }
      c.restore();
    }

    function layer(c,name,t,i,crest=0) {
      const info=planesFor(name), list=info.planes;
      const p=list[i], im=images.get((info===hdSpec[name]?'hd/':'')+p.file);
      const d=list.length===4?[.08,.3,.56,1][i]:[.08,.55,1][i];
      const cam=transform(name,t,d);
      c.save();
      if (crest>0) {
        c.translate(w*.45,h*.45);
        c.translate(-.22*w*crest,.95*h*crest);
        c.scale(1+.28*crest,1+.28*crest);
        c.translate(-w*.45,-h*.45);
      }
      c.drawImage(im,cam.x+p.x*cam.s,cam.y+p.y*cam.s,(p.w || im.naturalWidth)*cam.s,(p.h || im.naturalHeight)*cam.s);
      c.restore();
    }

    function hasPlanes(name) {
      const info=planesFor(name);
      return !!info && info.planes.every(p=>images.has((info===hdSpec[name]?'hd/':'')+p.file));
    }

    function scatter(c,t,name) {
      const m=Math.min(w,h),and=name==='andes';
      c.save();
      for(let i=0;i<(and?22:13);i++) {
        const [a,b,k]=stars[7+i],phase=t*(and ? .047 : .023)+a;
        const x=((a+.17*Math.sin(phase*3.4)+t*(and ? .028 : .008))%1)*w;
        const y=(.42+((b+phase*.087)%1)*.57)*h;
        const sz=(.45+k*1.35)*Math.max(.7,m/900);
        c.fillStyle=and ? 'rgba(224,233,238,'+(.12+.2*k)+')' : 'rgba(255,220,160,'+(.1+.2*k)+')';
        c.beginPath();c.arc(x+px*k*3,y,sz,0,Math.PI*2);c.fill();
      }
      c.restore();
    }

    function glassGlint(c,t) {
      const a=smooth(4.45,5.7,t)*(1-smooth(7.45,8.9,t));
      if (a<=.001) return;
      const pts=sites.santiago.glass.map(uv=>landmark('santiago',t,uv));
      const edge=sites.santiago.edge;
      const u=smooth(4.65,7.5,t)*(edge.length-1);
      const j=Math.min(Math.floor(u),edge.length-2);
      const along=[mix(edge[j][0],edge[j+1][0],u-j),mix(edge[j][1],edge[j+1][1],u-j)];
      const {x,y}=landmark('santiago',t,along);
      c.save(); c.beginPath(); pts.forEach((p,i)=>i ? c.lineTo(p.x,p.y) : c.moveTo(p.x,p.y));c.closePath();c.clip();
      const spread=Math.min(w,h)*.15;
      const stripe=c.createLinearGradient(x-spread*.35,y-spread*.4,x+spread*.35,y+spread*.4);
      stripe.addColorStop(0,'rgba(255,222,160,0)');stripe.addColorStop(.52,'rgba(255,213,138,'+(.48*a)+')');
      stripe.addColorStop(.60,'rgba(255,245,205,'+(.43*a)+')');stripe.addColorStop(1,'rgba(255,225,165,0)');
      c.fillStyle=stripe;c.fillRect(0,0,w,h);c.restore();
      glow(c,x,y,Math.min(w,h)*.038,a*.89);
    }

    function water(c,t) {
      const path=sites.santiago.river, detailed=hasPlanes('santiago');
      c.save();c.globalCompositeOperation='screen';c.lineCap='round';
      for (let i=0;i<27;i++) {
        const [offset,lateral,light]=stars[i+23];
        const f=((offset+t*.033)%1)*(path.length-1), j=Math.floor(f), u=f-j;
        const uv=[mix(path[j][0],path[j+1][0],u)+(lateral-.5)*.037,mix(path[j][1],path[j+1][1],u)];
        const depth=detailed ? mix(.55,1,smooth(.75,.84,uv[1])) : .4;
        const cam=transform('santiago',t,depth), p=point(cam,uv);
        const length=(1.6+3*light)*cam.s;
        const alpha=(.11+.19*light)*(.5+.5*Math.cos(t*1.9+i))**2;
        c.strokeStyle='rgba(249,206,166,'+alpha+')';c.lineWidth=Math.max(.5,.68*cam.s);
        c.beginPath();c.moveTo(p.x-length,p.y);c.lineTo(p.x+length,p.y-.38*cam.s);c.stroke();
      }
      c.restore();
    }

    function roofLight(c,t,name) {
      const a=smooth(17.4,18.25,t)*(1-smooth(21.65,22.5,t));
      const m=Math.min(w,h);
      if (a>.001) {
        const lines=sites[name].eaves;
        for(let i=0;i<3;i++) {
          const u=clamp((t-18.1-(2-i)*.38)/1.8,0,1);
          if (u===0||u===1) continue;
          const [a0,b0,c0]=lines[i].map(v=>landmark(name,t,v));
          const v=1-u;
          // The centre anchor lies on the eave, so the Bézier control is reflected
          // about the midpoint of the two ends.
          const kx=2*b0.x-(a0.x+c0.x)*.5, ky=2*b0.y-(a0.y+c0.y)*.5;
          glow(c,v*v*a0.x+2*v*u*kx+u*u*c0.x,v*v*a0.y+2*v*u*ky+u*u*c0.y,m*.019,Math.sin(u*Math.PI)*a*.60);
        }
      }
      const q=landmark(name,t,sites[name].gold);
      glow(c,q.x,q.y,m*(.023+.020*smooth(21.3,22.2,t)),smooth(19.5,21.7,t)*(1-smooth(22.55,23.1,t)));
    }

    function inscription(c,t,name) {
      const [x,y,glyph]=sites[name].plaque;
      const cam=transform(name,t,hasPlanes(name) ? .55 : .4), centre=point(cam,[x,y]);
      const size=glyph*cam.s;
      c.save();c.font='500 '+size+'px "Songti SC","Noto Serif CJK SC",serif';
      c.textAlign='center';c.textBaseline='middle';c.fillStyle='#d4b578';
      ['祈','年','殿'].forEach((ch,i)=>c.fillText(ch,centre.x,centre.y+(i-1)*size*1.09));
      c.restore();
    }

    function effects(c,name,t){
      if(name==='santiago'&&!cinemaFor(name)){water(c,t);glassGlint(c,t);}
      else if(name!=='andes'&&name!=='santiago'&&!cinemaFor(name)){inscription(c,t,name);roofLight(c,t,name);}
      if(!cinemaFor(name))scatter(c,t,name);
    }
    function scenery(c,name,t,omitCrest=false,present=false) {
      lockScene(name);
      const im=imageFor(name+'.webp'),cinema=cinemaPlane(name,t);
      const visiblePlanes=present&&c===ctx?photoPlanes(name,t,omitCrest):null;
      const direct=visiblePlanes&&((cinema||name==='andes')&&plates?.draw(visiblePlanes,w,h,{terrain:name==='andes'})||photo?.draw(visiblePlanes,{key:name,z:2}));
      if(direct)c.clearRect(0,0,w,h);
      else if(cinema?.palace&&!cinema.fullBleed){
        canvasPhotoFrames++;const matte=c.createLinearGradient(0,0,0,h);
        for(const [at,color] of palaceMatte(cinema.variant))matte.addColorStop(at,color);
        c.fillStyle=matte;c.fillRect(0,0,w,h);c.drawImage(cinema.image,cinema.x,cinema.y,cinema.width,cinema.height);
      }
      else if(cinema){canvasPhotoFrames++;if(cinema.mode==='temple-hero'&&!cinema.fullBleed){const matte=c.createLinearGradient(0,0,0,h);if(cinema.panorama){const stops=templeScroll&&w<=600&&w/h<.84?[[0,'#f4f7f8'],[.392,'#f4f7f8'],[.392,'#d2c0af'],[1,'#d2c0af']]:cinema.split?[[0,'#eef5f7'],[.48,'#eae6dd'],[.80,'#cfc0ab'],[1,'#b8aa98']]:[[0,'#dbe8ef'],[.31,'#f2f7f8'],[.58,'#d4c8b8'],[1,'#e7d8bf']];for(const [at,color] of stops)matte.addColorStop(at,color);}else{matte.addColorStop(0,'#edf1f3');matte.addColorStop(.55,'#e6e5df');matte.addColorStop(1,'#b8b3a9');}c.fillStyle=matte;c.fillRect(0,0,w,h);}c.drawImage(cinema.image,cinema.x,cinema.y,cinema.width,cinema.height);}
      else if (hasPlanes(name)) {
        canvasPhotoFrames++;
        const last=planesFor(name).planes.length-1;
        for (let i=0;i<=last;i++) {
          if (i===last) {
            mist(c,t,name);
            if (omitCrest) break;
          }
          layer(c,name,t,i);
        }
      } else if(im) {
        canvasPhotoFrames++;
        const cam=transform(name,t,.4);
        c.drawImage(im,cam.x,cam.y,cam.iw*cam.s,cam.ih*cam.s);
        mist(c,t,name);
      } else {
        earth(c,t,name==='beijing'||name==='beijing-tall'?'departure':'arrival',{x:w/2,y:h*.46});
        return;
      }
      effects(c,name,t);
      if(c===ctx&&cinemaSources[name])cityAtmosphere(name,t);
    }

    function cityAtmosphere(name,t,extra=1){
      const source=cinemaFor(name),anchor=cityLightAnchor(name,t);
      if(name==='santiago'){
        const strength=smooth(3.52,4.55,t)*(1-smooth(7.75,9.10,t))*extra;
        if(source&&strength>.002)santiagoCinemaFrames++;
        santiagoWeather?.draw(t,strength,source,anchor,ctx,w,h);
        if(source){
          const power=strength*smooth(3.91,5.1,t)*(.40+.53*smooth(5.95,7.67,t));
          const m=Math.min(w,h);
          glow(ctx,anchor.x,anchor.y,m*.037,power*.71);
          if(power>.01){
            ctx.save();ctx.translate(anchor.x,anchor.y);ctx.scale(1,.114);
            glow(ctx,0,0,m*.058,power*.62);ctx.restore();
          }
        }
      }else if(cinemaSources[name]){
        const strength=smooth(17.52,18.12,t)*(1-smooth(21.86,22.41,t))*extra;
        if(source&&strength>.002)cinemaFrames++;
        const hero=source?.hero||source?.palace?cinemaPlane(name,t):null;
        if(hero&&strength>.002){if(source.palace)palaceFrames++;else templeHeroFrames++;}
        weather?.draw(t,strength,source,anchor,ctx,w,h,hero?.subject||null,Boolean(hero?.panorama));
        if(source?.corner){
          const gold=strength*(.34+.53*smooth(19.90,21.84,t));
          glow(ctx,anchor.x,anchor.y,Math.min(w,h)*.029,gold);
          // Short, broken highlights, confined below the stone embankment.
          // Coordinates come from the same camera as the roof, even on seek.
          ctx.save();ctx.fillStyle='#ffe0a6';
          for(let i=1;i<=23;i++){
            const phase=i*9.71+t*(1.6+(i%4)*.31);
            const depth=i/23,brightness=Math.pow(.5+.5*Math.sin(phase),4);
            const dx=.528+(.004+depth*.025)*Math.sin(phase*.65+i*3.1);
            const dy=.662+depth*.21+.001*Math.sin(phase*1.3);
            ctx.globalAlpha=gold*brightness*(.45-.20*depth);
            ctx.fillRect(hero.x+dx*hero.width,hero.y+dy*hero.height,hero.width*(.002+.005*depth),.5+.48*depth);
          }
          ctx.restore();
        }
      }
    }
    // The flock crosses the same patch of sky on both sides of the ridge cut.
    // Wing phases, glide intervals and bank angles are functions of film time.
    function crossing(t){
      const u=clamp((t-5.7)/5.46,0,1),a=smooth(0,.14,u)*(1-smooth(.86,1,u));
      if(a<.001||!cinemaFor('santiago'))return;
      const m=Math.min(w,h);
      ctx.save();ctx.fillStyle='#252e36';
      for(let i=0;i<4;i++){
        const tau=t+i*.73,d=.62+.35*Math.sin(i*3.85+1);
        const lift=.5+.5*Math.cos(tau*2.71);
        const flap=.2+.75*smooth(.23,.72,lift)*Math.sin(tau*(15.7+i));
        const x=(.10+.81*u-.031*i)*w;
        const y=h*(.244-.130*smooth(.02,.8,u)+.018*Math.sin(2.43*i)+.008*Math.sin(tau*2.5));
        const r=clamp(m*.009,3.5,9)*(.68+.41*d);
        ctx.save();ctx.translate(x,y);ctx.scale(r,r);ctx.rotate(-.12+.31*Math.sin(tau*.84));
        ctx.globalAlpha=a*(.43+.32*d);
        ctx.beginPath();ctx.moveTo(-1,-flap);
        ctx.quadraticCurveTo(-.42,-.23-.26*flap,0,-.036);
        ctx.quadraticCurveTo(.45,-.31-.27*flap,1,-flap*.91);
        ctx.quadraticCurveTo(.35,-.045-.22*flap,.03,.14);
        ctx.quadraticCurveTo(-.40,-.04-.20*flap,-1,-flap);
        ctx.fill();ctx.restore();
      }
      ctx.restore();
    }
    function buffer() { incomingGeneration++;inc.clearRect(0,0,w,h); }
    function blit(c) {c.drawImage(incoming,0,0,w,h);}

    // A soft light front uncovers the next view from one *world* point.
    // Render into a separate buffer so the outgoing image stays intact.
    function lightFront(c,centre,u,warmth) {
      if (u<=0) return;
      if (u>=1) {blit(c);return;}
      const far=Math.hypot(Math.max(w-centre.x,centre.x),Math.max(h-centre.y,centre.y));
      const feather=Math.min(w,h)*.21;
      const lead=mix(-feather,far+feather,u);
      if (lead+feather<=0) return;
      const inner=Math.max(0,lead-feather), outer=Math.max(.1,lead+feather);
      const gradient=inc.createRadialGradient(centre.x,centre.y,inner,centre.x,centre.y,outer);
      gradient.addColorStop(0,'white');gradient.addColorStop(.49,'rgba(255,255,255,.66)');gradient.addColorStop(1,'transparent');
      inc.save();inc.globalCompositeOperation='destination-in';inc.fillStyle=gradient;inc.fillRect(0,0,w,h);inc.restore();
      blit(c);
      glow(c,centre.x,centre.y,Math.min(w,h)*(.10+.12*u),Math.sin(Math.PI*u)*warmth);
    }

    // In the photographed scene a warm ray climbs the tower, then the light
    // opens onto the real mountain silhouette. The old glass portal remains
    // available for the original layered illustration fallback.
    function santiagoLightPass(t){
      lockScene('santiago');lockScene('andes');
      const u=smooth(7.55,9.35,t),anchor=cityLightAnchor('santiago',t);
      const line=mix(-.56,1.38,u)*100;
      const mask=u<=0?'linear-gradient(transparent,transparent)':u>=1?null:'linear-gradient(174deg,black '+(line-29)+'%,transparent '+(line+29)+'%)';
      const city=photoPlanes('santiago',t),mountain=photoPlanes('andes',t);
      const resident=plates?.supports(mountain,w,h,true)&&(u>=1||plates.supports(city,w,h));
      const native=resident?((u>=1||plates.draw(city,w,h))&&plates.draw(mountain,w,h,{terrain:true,horizon:u<1?u:null})):
        photo&&mountain.length>0&&(u>=1||(city.length&&photo.draw(city,{key:'santiago',z:1,transition:true})))&&photo.draw(mountain,{key:'andes',z:2,mask,transition:true});
      if(native){
        ctx.clearRect(0,0,w,h);
        if(u>=1)coveredGlassFrames++;
        ctx.save();ctx.globalAlpha=u;effects(ctx,'andes',t);ctx.restore();
        const crest=landmark('andes',t,[.70,.27]),v=smooth(.17,.93,u);
        glow(ctx,mix(anchor.x,crest.x,v),mix(anchor.y,crest.y,v),Math.min(w,h)*(.07+.085*u),Math.sin(Math.PI*u)*.45);
        cityAtmosphere('santiago',t,1-u);
      }else{
        scenery(ctx,'santiago',t);buffer();scenery(inc,'andes',t);
        lightFront(ctx,anchor,u,.65);
      }
      santiagoPortalFrames++;
    }
    function glassPass(t) {
      if(cinemaFor('santiago')){santiagoLightPass(t);return;}
      const u=smooth(7.55,9.73,t);
      const verts=sites.santiago.glass.map(v=>landmark('santiago',t,v));
      const [tl,tr,br,bl]=verts;
      const pane={x:(tl.x+tr.x+br.x+bl.x)/4,y:(tl.y+tr.y+br.y+bl.y)/4};
      const rx=Math.max(1,Math.min(pane.x-Math.max(tl.x,bl.x),Math.min(tr.x,br.x)-pane.x));
      const ry=Math.max(1,Math.min(pane.y-Math.max(tl.y,tr.y),Math.min(bl.y,br.y)-pane.y));
      const endScale=1.25*Math.max(w/(2*rx),h/(2*ry),1);
      const zoom=Math.exp(u*Math.log(endScale));
      const aimX=mix(pane.x,w*.5,u), aimY=mix(pane.y,h*.5,u);

      // The reflection stays registered to the glass. Move both the building and its
      // aperture with the same camera until the four edges physically leave the screen.
      const corners=verts.map(p=>({x:aimX+(p.x-pane.x)*zoom,y:aimY+(p.y-pane.y)*zoom}));
      const alpha=smooth(0,.42,u),clip='polygon('+corners.map(p=>p.x.toFixed(2)+'px '+p.y.toFixed(2)+'px').join(',')+')';
      lockScene('santiago');lockScene('andes');
      const covered=alpha>=1&&Boolean(global.ZTPhotos?.coversViewport(corners,w,h));
      const city=covered?[]:global.ZTPhotos?.zoomPlanes(photoPlanes('santiago',t),pane,{x:aimX,y:aimY},zoom);
      const mountain=photoPlanes('andes',t);
      const native=photo&&mountain.length>0&&(covered||(city?.length>0&&photo.draw(city,{key:'santiago',z:1,transition:true})))&&photo.draw(mountain,{key:'andes',z:2,clip:covered?null:clip,opacity:alpha,transition:true});
      if(native&&covered)coveredGlassFrames++;
      if(native){
        ctx.clearRect(0,0,w,h);
        if(alpha<1){ctx.save();ctx.globalAlpha=1-alpha;ctx.translate(aimX,aimY);ctx.scale(zoom,zoom);ctx.translate(-pane.x,-pane.y);effects(ctx,'santiago',t);ctx.restore();}
      }else{
        ctx.save();ctx.translate(aimX,aimY);ctx.scale(zoom,zoom);ctx.translate(-pane.x,-pane.y);scenery(ctx,'santiago',t);ctx.restore();
        buffer();scenery(inc,'andes',t);
      }
      ctx.save();
      if(!covered){ctx.beginPath();corners.forEach((p,i)=>i ? ctx.lineTo(p.x,p.y) : ctx.moveTo(p.x,p.y));ctx.closePath();ctx.clip();}
      ctx.globalAlpha=alpha;if(alpha>0){if(native)effects(ctx,'andes',t);else blit(ctx);}
      const reflection=Math.sin(Math.PI*u)*(1-smooth(.30,.91,u));
      if(reflection>0){ctx.fillStyle='rgba(99,145,177,'+(.32*reflection)+')';ctx.fillRect(0,0,w,h);}
      // The last crossbars pass the lens before the reflection fills the frame.
      for (let i=1;reflection>0&&i<6;i++) {
        const v=i/6;
        ctx.strokeStyle='rgba(39,54,70,'+(.47*reflection)+')';ctx.lineWidth=Math.max(.75,zoom*.80);
        ctx.beginPath();ctx.moveTo(mix(corners[0].x,corners[3].x,v),mix(corners[0].y,corners[3].y,v));
        ctx.lineTo(mix(corners[1].x,corners[2].x,v),mix(corners[1].y,corners[2].y,v));ctx.stroke();
      }
      ctx.restore();
    }

    // The higher atmosphere becomes visible above the ridge first. Keep the near
    // silhouette in front until the camera has cleared it.
    function riseOverRidge(t) {
      const u=smooth(12.02,13.98,t);
      lockScene('andes');
      // The earth remains the native background; the ridge and its foreground
      // are independent photo groups. Avoid a full-screen GPU-to-Canvas copy.
      const bakedFlight=baked&&turnAtlas()&&plates.supports([turnAtlas(),images.get('hd/earth-west-4k.webp')].map(image=>({image,width:w,height:h})),w,h);
      if(photo&&(orbit?.canPresent?.()||bakedFlight)&&hasPlanes('andes')){
        const planes=photoPlanes('andes',t),last=planes.at(-1),crest=smooth(12.70,14.30,t),scale=1+.28*crest;
        const resident=plates?.supports(planes,w,h,true);
        const feather=h*.21,edge=mix(-feather,h+feather+(resident ? .069927*w : 0),u);
        // The lower edge of the feather is the last row where the globe
        // contributes. Preserve a small guard band at fractional screen DPR.
        earth(ctx,t,'travel',null,resident?Math.min(h,edge+feather+2):h);
        const mask=u<=0?'none':u>=1?'linear-gradient(transparent,transparent)':'linear-gradient(184deg,transparent '+(edge-feather).toFixed(2)+'px,black '+(edge+feather).toFixed(2)+'px)';
        const behind=resident||u>=1||photo.draw(planes.slice(0,-1),{key:'andes',z:2,mask});
        if(u>=1)hiddenRidgeFrames++;
        const front=last&&{...last,x:w*.45-.22*w*crest+scale*(last.x-w*.45),y:h*.45+.95*h*crest+scale*(last.y-h*.45),width:last.width*scale,height:last.height*scale};
        if(resident){
          planes[planes.length-1]=front;
          const visible=global.ZTPhotos.intersectsViewport(front,w,h);
          if(u<1||visible)plates.draw(planes,w,h,{terrain:true,crest:visible,mask:u>=1?[2*h,3*h]:[edge-feather,edge+feather]});
        }else if(front&&global.ZTPhotos?.intersectsViewport(front,w,h))photo.draw([front],{key:'ridge-crest',z:3});
        if(behind){effects(ctx,'andes',t);if(u<1){const light=landmark('andes',t,[.70,.27]);glow(ctx,light.x,light.y,Math.min(w,h)*.126,Math.sin(Math.PI*u)*.42);}return;}
      }
      scenery(ctx,'andes',t,true);buffer();earth(inc,t,'travel');
      if (u>=1) blit(ctx);
      else if (u>0) {
        const feather=h*.21, edge=mix(-feather,h+feather,u);
        const slope=-.075*h/w;
        const g=inc.createLinearGradient(w*.5,edge-feather,w*.5+slope*2*feather,edge+feather);
        g.addColorStop(0,'white');g.addColorStop(1,'transparent');
        inc.save();inc.globalCompositeOperation='destination-in';inc.fillStyle=g;inc.fillRect(0,0,w,h);inc.restore();
        blit(ctx);
        const light=landmark('andes',t,[.70,.27]);
        glow(ctx,light.x,light.y,Math.min(w,h)*.126,Math.sin(Math.PI*u)*.42);
      }
      if (hasPlanes('andes')) layer(ctx,'andes',t,planesFor('andes').planes.length-1,smooth(12.70,14.30,t));
    }

    // At maximum optical cover, replace the scene behind the cloud. A building
    // and a map never share a silhouette; the glint keeps the eye on the same point.
    function cloudPass(u, anchor,rising=false) {
      const {opacity:cover,vapor}=lensMist(u,rising,anchor.x/w,anchor.y/h);
      if (cover<=.001) return;
      const tex=images.get('mist.webp');
      if(tex&&!composited&&plates?.draw([{image:tex,x:0,y:0,width:w,height:h}],w,h,{vapor})){
        // Suppress overlays belonging to the shot hidden by the cloud bank.
        ctx.save();ctx.globalCompositeOperation='destination-out';ctx.globalAlpha=cover;
        ctx.fillStyle='#000';ctx.fillRect(0,0,w,h);ctx.restore();
        glow(ctx,anchor.x,anchor.y,Math.min(w,h)*.09,cover*.27);
        return;
      }
      ctx.save();ctx.globalAlpha=cover;
      const sky=ctx.createLinearGradient(0,h,w*.75,0);
      sky.addColorStop(0,'#e6c9ae');sky.addColorStop(.36,'#bfc4cc');sky.addColorStop(1,'#7e98b0');
      ctx.fillStyle=sky;ctx.fillRect(0,0,w,h);
      if (tex) {
        ctx.globalCompositeOperation='screen';ctx.globalAlpha=.76*cover;
        const v=rising?1-u:u;
        ctx.drawImage(tex,w*(-.65+.40*u),h*(.18-.45*v),w*2.2,h*.96);
        ctx.drawImage(tex,w*(-.23+.16*u),h*(.30-.22*v),w*1.55,h*.92);
      }
      ctx.restore();
      glow(ctx,anchor.x,anchor.y,Math.min(w,h)*.11,cover*.36);
    }

    const bakedEndpoint={
      canPresent:()=>Boolean(baked&&eastPlate()&&plates.supports([{image:eastPlate(),width:w,height:h}],w,h)),
      draw(c,width,height,x,y,r,lat,lon,digit,direct){
        if(!direct)return false;
        const view=atlasViews(null,eastPlate(),null,1,x,y,r/.45);
        view[0].alpha=1-digit;
        return plates.draw(view,width,height,{baked:true});
      }
    };
    function flight(t) {
      const name=temple();
      if (t>=25.4 && finale) {
        const source=bakedEndpoint.canPresent()?bakedEndpoint:orbit;
        const direct=Boolean(finale.canPresent?.(t)||(t<27.45&&source?.canPresent?.()));
        background(ctx,t,direct);
        finale.draw(ctx,t,w,h,source,eastPlate(),direct);
        return;
      }
      if (t<3.02) {earth(ctx,t,'arrival');return;}
      if (t<4.55) {
        if(cinemaFor('santiago')&&palaceScene&&!palaceAlbum){
          const u=(t-3.02)/1.53,p=cityLightAnchor('santiago',t);
          if(u<.5)earth(ctx,t,'arrival');
          else scenery(ctx,'santiago',t,false,true);
          cloudPass(u,{x:mix(w*.50,p.x,smooth(0,1,u)),y:mix(h*.48,p.y,smooth(0,1,u))});
          return;
        }
        earth(ctx,t,'arrival');
        const u=smooth(3.02,4.55,t),centre={x:w*.50,y:h*.48},far=Math.hypot(Math.max(w-centre.x,centre.x),Math.max(h-centre.y,centre.y)),feather=Math.min(w,h)*.21,lead=mix(-feather,far+feather,u);
        lockScene('santiago');
        const mask=lead+feather<=0?'linear-gradient(transparent,transparent)':'radial-gradient(circle at '+centre.x+'px '+centre.y+'px,black '+Math.max(0,lead-feather)+'px,rgba(0,0,0,.66) '+Math.max(0,lead-feather+(Math.max(.1,lead+feather)-Math.max(0,lead-feather))*.49)+'px,transparent '+Math.max(.1,lead+feather)+'px)';
        const city=photoPlanes('santiago',t);
        if((!composited&&cinemaFor('santiago')&&plates?.draw(city,w,h,{radial:[centre.x,centre.y,Math.max(0,lead-feather),Math.max(.1,lead+feather)]}))||photo?.draw(city,{key:'santiago',z:2,mask})){ctx.save();ctx.globalAlpha=u;effects(ctx,'santiago',t);ctx.restore();cityAtmosphere('santiago',t,u);glow(ctx,centre.x,centre.y,Math.min(w,h)*(.10+.12*u),Math.sin(Math.PI*u)*.53);return;}
        buffer();scenery(inc,'santiago',t);lightFront(ctx,centre,u,.53);return;
      }
      if (t<7.55) {scenery(ctx,'santiago',t,false,true);return;}
      if (t<9.73) {glassPass(t);return;}
      if (t<12.02) {scenery(ctx,'andes',t,false,true);return;}
      if (t<14.40) {riseOverRidge(t);return;}
      if (t<16.96) {earth(ctx,t,'travel');return;}
      if (t<18.08) {
        const u=(t-16.96)/1.12,p=landmark(name,t,sites[name].gold);
        if (u<.5) earth(ctx,t,'travel');
        else scenery(ctx,name,t,false,true);
        cloudPass(u,{x:mix(w*.465,p.x,u),y:mix(h*.48,p.y,u)});return;
      }
      if (t<21.86) {scenery(ctx,name,t,false,true);return;}
      if (t<22.96) {
        const u=(t-21.86)/1.10,p=landmark(name,t,sites[name].gold);
        if(u<.5) scenery(ctx,name,t,false,true);
        else earth(ctx,t,'departure',p);
        const blend=smooth(21.92,23.38,t);
        cloudPass(u,{x:mix(p.x,w*.5,blend),y:mix(p.y,h*.49,blend)},true);return;
      }
      const p=landmark(name,t,sites[name].gold); earth(ctx,t,'departure',p);
    }

    function canRender(t) {
      if(t<earliest){
        const previous=earliest;
        earliest=t;
        if(t<15.65&&previous>=15.65&&!orbit?.isReady()){
          load(palaceScene?'hd/earth-palace-turn-hd.webp':saver?'earth-turn-small.webp':'hd/earth-turn-hd.webp',-30);
        }
        if(t<4.55&&previous>=4.55)warmRegion('santiago',4);
        if([9.73,14.4,22.41].some(end=>t<end&&previous>=end))warmScenes();
      }
      const next=t<7.55?0:t<12.02?1:t<25.4?2:3;
      if(next!==phase){phase=next;prioritize(phase);}
      if(palaceScene&&t>=12.02&&t<journey.orbitArrival&&!orbit?.isReady()&&!turnAtlas()){
        load('hd/earth-palace-turn-hd.webp',-30);return false;
      }
      // Do not freeze the film merely because an optional higher-resolution
      // version of an already drawable image is still decoding.
      if(!saver) {
        let city,km;
        if(t>=1.3 && t<4.55) {city='santiago';km=t<2?2400:t<2.65?460:t<3.65?88:17;}
        if(t>=16.35 && t<17.52) {city='beijing';km=t<16.65?2400:t<16.95?460:t<17.35?88:17;}
        if(t>=22.41 && t<25.2) {city='beijing';km=t<23.1?17:t<23.7?88:t<24.4?460:2400;}
        if(city) {
          const file=regionalFile(city,km),hd=enhanced(file);
          if(!imageFor(file) && !failed.has(file)) {
            load(file,-20);load(hd,-19);return false;
          }
        }
      }
      const scene=name=>Boolean(cinemaFor(name) || imageFor(name+'.webp') || hasPlanes(name));
      if(t>=3.02 && t<9.73 && !scene('santiago')) {warmScene('santiago',-25);return false;}
      if(t>=7.55 && t<14.40 && !scene('andes')) {warmScene('andes',-25);return false;}
      if(t>=17.52 && t<22.41){
        const name=temple(),primary=cinemaSources[name].file;
        // Never freeze a low-resolution fallback into a normally loaded hero
        // shot merely because it decoded before the actual photograph.
        if(!saver&&!images.has(primary)&&!failed.has(primary)){warmScene(name,-25);return false;}
        if(!scene(name)&&!(palaceScene&&failed.has(primary))){warmScene(name,-25);return false;}
      }
      return t<12.02 || orbit?.isReady() || Boolean(turnAtlas()||eastPlate());
    }

    function present(t){
      composited=false;
      if(canvas.parentElement?.dataset){
        const opening=canvas.parentElement,source=t>=17.52&&t<22.41?cinemaFor(temple()):null,hero=Boolean(source?.hero),value=String(hero),panorama=String(hero&&templePanorama);
        if(opening.dataset.beijingHero!==value)opening.dataset.beijingHero=value;
        if(opening.dataset.beijingPanorama!==panorama)opening.dataset.beijingPanorama=panorama;
        const palace=String(Boolean(source?.palace));
        if(opening.dataset.beijingPalace!==palace)opening.dataset.beijingPalace=palace;
        if(source?.palace&&palaceAlbum){
          const f=palaceFrame(w,h,source.image.naturalWidth,source.image.naturalHeight,palaceProgress(t),px,py);
          if(typeof opening.style?.setProperty==='function'&&typeof opening.style.getPropertyValue==='function'){
            for(const [key,n] of [['--palace-photo-top',f.y],['--palace-photo-bottom',f.y+f.height]]){
              const v=n.toFixed(3)+'px';if(opening.style.getPropertyValue(key)!==v)opening.style.setProperty(key,v);
            }
          }
        }
        if(templeScroll)setTempleScroll(hero&&templePanorama&&w<=600&&w/h<.84);
        if(hero&&templePanorama){
          const f=templePanoramaFrame(w,h,source.image.naturalWidth,source.image.naturalHeight,templePanoramaProgress(t),px,py);
          if(typeof opening.style?.setProperty==='function'&&typeof opening.style.getPropertyValue==='function'){
            // Anchor the title and colophon to the actual photograph, never to
            // a guessed viewport percentage. No DOM layout read or extra canvas.
            for(const [key,n] of [['--temple-panorama-top',f.y],['--temple-panorama-bottom',f.y+f.height]]){
              const v=n.toFixed(3)+'px';if(opening.style.getPropertyValue(key)!==v)opening.style.setProperty(key,v);
            }
          }
        }
      }
      orbit?.beginFrame?.(t);finale?.beginFrame?.();photo?.beginFrame?.();weather?.beginFrame?.();santiagoWeather?.beginFrame?.();
      try{flight(t);if(t>5.70&&t<11.16)crossing(t);}finally{orbit?.endFrame?.();finale?.endFrame?.();photo?.endFrame?.();weather?.endFrame?.();santiagoWeather?.endFrame?.();}
    }
    function preview() {
      // The bundled starting plates already cover preparation. Avoid queuing
      // an extra live Earth pass while large textures and photo layers warm.
      // Playback still begins with the unchanged native-resolution GPU scene.
      const quality=images.has('hd/earth-west-4k.webp')?2:images.has('earth-west.webp')?1:0;
      if(!alive || quality<=previewed)return;
      previewed=quality;markPreparation('preview'+quality);
      background(ctx,0);
      square(ctx,images.get(quality===2?'hd/earth-west-4k.webp':'earth-west.webp'),w*.535,h*.50,Math.min(w,h)*.96);
    }
    return {ready,resize,preview,duration,beats,canRender,
      diagnostics:()=>{const rect=canvas.getBoundingClientRect?.();return {surface:{width:canvas.width,height:canvas.height,cssWidth:rect?.width,cssHeight:rect?.height,connected:canvas.isConnected,logicalWidth:w,logicalHeight:h,pixelRatio:density},preflightStages:{...preflightStages},preparedScenes:preparedScenes.map(scene=>({...scene,images:scene.images.map(image=>({...image}))})),previewPlateQuality:previewed,pointCloud:finale?.diagnostics?.()||null,photography:photo?.diagnostics?.()||null,canvasPhotoFrames,coveredGlassFrames,hiddenRidgeFrames,cinemaFrames,templeHeroFrames,palaceFrames,missingOrbitFallbackFrames,beijingScene:palaceScene?'palace':'temple',destination:{...destination},failedImages:[...failed],santiagoCinemaFrames,santiagoPortalFrames,regionBackend,zoom:plates?.stats(),croppedRegionFrames,weather:weather?.diagnostics?.()||null,santiagoWeather:santiagoWeather?.diagnostics?.()||null,orbit:orbit?.diagnostics?.()||null,decodedImages:images.size,retiredImages:[...retiredImages.values()].map(image=>({...image})),webglEarth:Boolean(orbit?.isReady())};},
      render(t,x,y,animated=true){px=x;py=y;const quality=animated?'medium':'high';if(quality!==renderQuality){renderQuality=quality;ctx.imageSmoothingQuality=inc.imageSmoothingQuality=quality;}present(clamp(t,0,duration));},
      dispose(){alive=false;if(templeScroll)restoreTempleScroll();clearTimeout(preflightTimer);clearTimeout(preloadTimer);releasePreflight?.();prefetchPool?.dispose();orbit?.dispose();finale?.dispose();photo?.dispose();weather?.dispose();santiagoWeather?.dispose();
        for(const job of [...queue,...active]){job.resolve(false);if(job.image){job.image.onload=job.image.onerror=null;job.image.removeAttribute('src');}}
        originalRequests?.abort();if(wideOriginalUrl)URL.revokeObjectURL(wideOriginalUrl);
        queue.length=0;active.clear();jobs.clear();images.clear();loads.clear();incoming.width=incoming.height=1;}
    };
  }
  global.ZTAtmosphere={create,duration,beats,templeFrame,templePanoramaFrame,templePanoramaProgress,templeBounds,palaceFrame,palaceProgress,palaceBounds,glassFrame,glassHighlight,cornerFrame,lensMist,atlasViews,surfaceBudget};
})(window);
