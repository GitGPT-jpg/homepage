import assert from 'node:assert/strict';

// Called only AFTER the unmodified, native-DPR browser screenshot has been
// captured. Reading the source images first could decode an otherwise missing
// compositor plane and conceal the exact first-presentation failure under test.
// This function is self-contained so Playwright can run it in the page.
export async function readAndesTransition({encoded}) {
  const check=(value,message)=>{if(!value)throw Error('Andes transition: '+message);};
  check(Math.abs(Number(document.querySelector('#flight-time')?.value)-8.6)<.001,'expected the 8.6-second frame');
  const group=document.querySelector('.flight-photo-group[data-scene="andes"][data-active="true"]');
  check(group,'incoming mountain group is active');
  const style=getComputedStyle(group);
  check(style.visibility==='visible'&&Number(style.opacity)===1,'incoming group is fully visible');
  check(style.transform==='none','reference requires the qualified plane transforms');
  const mask=style.maskImage;
  const lengths=Array.from(mask.matchAll(/(-?\d+(?:\.\d+)?)px/g),m=>Number(m[1]));
  check(mask.startsWith('radial-gradient(circle at ')&&lengths.length===5,'known radial light-front mask');
  // A bounded mask may place the same radial image in a smaller px-sized box.
  // Its center is local to that box; restore viewport coordinates before
  // proving the patch lies in the opaque interior. Reject unknown scaling.
  const position=style.maskPosition.trim().split(/\s+/),px=/^-?\d+(?:\.\d+)?px$/;
  check(position.length===2&&position.every(v=>v==='0%'||px.test(v)), 'supported mask-position coordinates');
  check(style.maskSize==='auto'||style.maskSize.split(/\s+/).length===2&&style.maskSize.split(/\s+/).every(v=>px.test(v)),
    'unscaled auto or pixel-sized gradient mask');
  const box=group.getBoundingClientRect(),[localX,localY,inner,middle,outer]=lengths;
  const cx=box.left+localX+parseFloat(position[0]),cy=box.top+localY+parseFloat(position[1]);
  check(inner>0&&middle>inner&&outer>middle,'nonempty opaque mask interior');

  // A mountain-detail patch, clear of the weather text, captions and controls.
  // Prove all four corners are inside the opaque radial interior; never compare
  // a partially revealed mountain against an opaque source photograph.
  const region={left:innerWidth*.28,top:innerHeight*.22,width:innerWidth*.44,height:innerHeight*.25};
  const corners=[[region.left,region.top],[region.left+region.width,region.top],
    [region.left,region.top+region.height],[region.left+region.width,region.top+region.height]];
  const opaqueMargin=Math.min(...corners.map(([x,y])=>inner-Math.hypot(x-cx,y-cy)));
  check(opaqueMargin>2,'detail patch remains wholly inside the opaque mask');
  const nodes=Array.from(group.querySelectorAll('img,canvas[data-source]'));
  // Build an independent reference from original URLs after the screenshot.
  // A transferred surface must match the source dimensions as well.
  const images=await Promise.all(nodes.map(async node=>{
    if(!node.dataset.source)return node;
    const source=new Image();
    source.src=node.dataset.source;
    await source.decode();
    check(node.width===source.naturalWidth&&node.height===source.naturalHeight,'original resolution of transferred surface');
    return source;
  }));
  const sources=images.filter(n=>/\/hd\/andes-p\d-hd\.webp(?:$|\?)/.test(n.getAttribute('src')||''));
  const expected=[[4096,2305],[4096,1691],[4096,1690],[3396,1698]];
  check(sources.length===4,'all four original HD mountain planes are present');
  for(let i=0;i<4;i++){
    const image=sources.find(n=>(n.getAttribute('src')||'').includes('/andes-p'+i+'-hd.webp'));
    check(image?.complete&&image.naturalWidth===expected[i][0]&&image.naturalHeight===expected[i][1],
      'original HD plane '+i+' has its native source dimensions');
  }
  const width=180,height=140,canvas=document.createElement('canvas');
  canvas.width=width;canvas.height=height;
  const ctx=canvas.getContext('2d',{willReadFrequently:true}),projection=[];
  const project=box=>[(box.left-region.left)*width/region.width,(box.top-region.top)*height/region.height,
    box.width*width/region.width,box.height*height/region.height];
  for(const [i,node] of nodes.entries()){
    const source=images[i];
    const s=getComputedStyle(node),box=node.getBoundingClientRect();
    if(s.display==='none'||s.visibility==='hidden'||Number(s.opacity)===0)continue;
    check(source.complete&&source.naturalWidth>0,'reference plane is decoded');
    check(s.mixBlendMode==='normal'||s.mixBlendMode==='screen','known photographic blend mode');
    ctx.globalAlpha=Number(s.opacity);ctx.globalCompositeOperation=s.mixBlendMode==='screen'?'screen':'source-over';
    ctx.drawImage(source,...project(box));
    projection.push({src:source.getAttribute('src'),width:source.naturalWidth,height:source.naturalHeight,
      box:{left:box.left,top:box.top,width:box.width,height:box.height},alpha:Number(s.opacity),blend:s.mixBlendMode});
  }
  const reference=Array.from(ctx.getImageData(0,0,width,height).data);
  const referencePng=canvas.toDataURL('image/png').split(',')[1];
  ctx.globalAlpha=1;ctx.globalCompositeOperation='source-over';ctx.clearRect(0,0,width,height);
  const stage=document.querySelector('.flight-stage');
  check(stage&&stage.width===Math.round(innerWidth*devicePixelRatio)&&stage.height===Math.round(innerHeight*devicePixelRatio),
    'foreground canvas retains native DPR');
  const stageBox=stage.getBoundingClientRect();
  ctx.drawImage(stage,...project(stageBox));
  const foreground=ctx.getImageData(0,0,width,height).data;
  // Exclude the complete lens-light disk and any remaining visible particles
  // or light-field pixels. They stay in the screenshot and normal playback.
  const u=(8.6-7.55)/(9.35-7.55),progress=u*u*(3-2*u);
  const lightRadius=Math.min(innerWidth,innerHeight)*(.04+.15*progress)+2;
  const eligible=new Array(width*height);
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
    const i=y*width+x,px=region.left+(x+.5)*region.width/width,py=region.top+(y+.5)*region.height/height;
    eligible[i]=Number(Math.hypot(px-cx,py-cy)>lightRadius&&foreground[i*4+3]<=2&&reference[i*4+3]>=250);
  }
  const screenshot=new Image();screenshot.src='data:image/png;base64,'+encoded;await screenshot.decode();
  check(screenshot.naturalWidth===stage.width&&screenshot.naturalHeight===stage.height,'screenshot retains native DPR');
  ctx.clearRect(0,0,width,height);
  ctx.drawImage(screenshot,region.left*devicePixelRatio,region.top*devicePixelRatio,
    region.width*devicePixelRatio,region.height*devicePixelRatio,0,0,width,height);
  return {width,height,reference,actual:Array.from(ctx.getImageData(0,0,width,height).data),eligible,referencePng,
    geometry:{region,mask,maskPosition:style.maskPosition,maskSize:style.maskSize,opaqueMargin,lightRadius,projection,
      viewport:{width:innerWidth,height:innerHeight,dpr:devicePixelRatio}}};
}

export function compareTransitionPixels({width,height,reference,actual,eligible}) {
  const pixels=width*height;
  assert(Number.isInteger(pixels)&&pixels>0,'nonempty transition detail patch');
  assert.equal(reference.length,pixels*4);assert.equal(actual.length,pixels*4);assert.equal(eligible.length,pixels);
  let samples=0,delta=0,refLum=0,actualLum=0,refEdge=0,actualEdge=0,edgePairs=0;
  const lum=(a,i)=>(a[i]+a[i+1]+a[i+2])/3;
  for(let p=0;p<pixels;p++){
    if(!eligible[p])continue;
    const i=p*4;samples++;
    delta+=Math.abs(reference[i]-actual[i])+Math.abs(reference[i+1]-actual[i+1])+Math.abs(reference[i+2]-actual[i+2]);
    refLum+=lum(reference,i);actualLum+=lum(actual,i);
    if(p%width!==0&&eligible[p-1]){
      refEdge+=Math.abs(lum(reference,i)-lum(reference,i-4));
      actualEdge+=Math.abs(lum(actual,i)-lum(actual,i-4));edgePairs++;
    }
  }
  return {samples,coverage:samples/pixels,edgePairs,referenceEdge:refEdge/Math.max(1,edgePairs),
    meanRgbDelta:delta/Math.max(1,samples*3),luminanceRatio:actualLum/Math.max(1,refLum),
    edgeRetention:actualEdge/Math.max(1,refEdge)};
}

export function assertAndesTransition(metrics) {
  assert(metrics.coverage>.5&&metrics.samples>=12000,'enough unobscured mountain pixels must be inspected');
  assert(metrics.edgePairs>=10000&&metrics.referenceEdge>.5,'patch must contain identifiable mountain detail');
  assert(metrics.meanRgbDelta<18,'incoming Andes must match projected HD source colors');
  assert(metrics.luminanceRatio>.86&&metrics.luminanceRatio<1.15,'incoming Andes must preserve projected source brightness');
  assert(metrics.edgeRetention>.70,'incoming Andes must preserve mountain detail');
}
