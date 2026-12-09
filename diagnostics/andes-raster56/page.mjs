// Isolated Photos only. All camera/mask numbers are frozen outputs of the
// original parent renderer, never duplicated formulas in this fixture.
const inputs=await fetch('/draw-inputs.json').then(response=>{
  if(!response.ok)throw Error('Frozen inputs did not load');return response.json();
});
const images=new Map(),nodes=new WeakMap();let nextNode=0,photo=null,nextFrame=0,current=null;
const assert=(ok,message)=>{if(!ok)throw Error(message);};
const expectedSources=new Map(inputs.browserAssets.map(a=>[a.src,a]));
const nodeIdentity=node=>{if(!nodes.has(node))nodes.set(node,++nextNode);return nodes.get(node);};
function materialize(planes){
  return planes.map(({src,naturalWidth,naturalHeight,assetSha256,...geometry})=>{
    assert(images.has(src),'Unfrozen image requested by original draw');return {...geometry,image:images.get(src)};
  });
}
async function loadImage(asset){
  const image=new Image();image.decoding='async';image.fetchPriority='auto';
  images.set(asset.src,image);
  // This is an explicitly isolated preparation, not the natural-film startup
  // protocol. Original complete source bytes and the normal HTMLImage route.
  const loaded=new Promise((resolve,reject)=>{image.onload=resolve;image.onerror=()=>reject(Error('Original source failed: '+asset.src));});
  image.src=asset.src;
  const decoded=image.decode();await Promise.all([loaded,decoded]);
}
const ready=(async()=>{
  const queue=inputs.browserAssets.slice();
  await Promise.all(Array.from({length:3},async()=>{while(queue.length)await loadImage(queue.shift());}));
  photo=window.ZTPhotos.create(document.querySelector('.flight-stage'));
  assert(photo,'Original Photos factory unavailable');photo.resize(inputs.viewport.width,inputs.viewport.height);
  for(const warm of inputs.originalWarmCalls)assert(photo.warm(materialize(warm.planes),warm.key)===true,'Original hidden photo warm failed');
  return true;
})();
const styleProperties=['display','visibility','position','left','top','right','bottom','width','height','box-sizing','border-left-width','border-right-width','border-top-width','border-bottom-width','padding-left','padding-right','padding-top','padding-bottom','margin-left','margin-top','opacity','transform','transform-origin','perspective','clip-path','mask-image','mask-size','mask-position','mask-repeat','filter','mix-blend-mode','isolation','contain','overflow','overflow-x','overflow-y','will-change','z-index','background-image'];
function box(node){const r=node.getBoundingClientRect();return {x:r.x,y:r.y,left:r.left,top:r.top,right:r.right,bottom:r.bottom,width:r.width,height:r.height};}
function style(node){
  const computed=getComputedStyle(node);
  return {inline:Array.from(node.style,p=>({property:p,value:node.style.getPropertyValue(p),priority:node.style.getPropertyPriority(p)})),
    rawCssText:node.style.cssText,computed:Object.fromEntries(styleProperties.map(p=>[p,computed.getPropertyValue(p)]))};
}
function recordNode(node){
  return {nodeId:nodeIdentity(node),tag:node.tagName,className:node.className,attributes:Array.from(node.attributes).filter(a=>a.name!=='style').map(a=>[a.name,a.value]),
    ...style(node),rect:box(node),childCount:node.children.length};
}
function plane(node,group,root,stage){
  const record=recordNode(node),matrix=new DOMMatrixReadOnly(record.computed.transform),parent=box(group),groupStyle=getComputedStyle(group);
  const parentChain=[group,root,stage,document.body,document.documentElement].map(el=>({tag:el.tagName,className:el.className,
    transform:getComputedStyle(el).transform,perspective:getComputedStyle(el).perspective}));
  const zeroProperties=['border-left-width','border-right-width','border-top-width','border-bottom-width','padding-left','padding-right','padding-top','padding-bottom'];
  const origin=record.computed['transform-origin'].split(/\s+/).map(parseFloat);
  const conditions={matrix2D:matrix.is2D,parentTransformsNone:parentChain.every(v=>v.transform==='none'&&v.perspective==='none'),
    transformOriginZero:origin.length>=2&&origin.every(v=>v===0),intrinsicCssSize:parseFloat(record.computed.width)===node.naturalWidth&&parseFloat(record.computed.height)===node.naturalHeight,
    planeBoxEdgesZero:zeroProperties.every(p=>parseFloat(record.computed[p])===0),parentBoxEdgesZero:zeroProperties.every(p=>parseFloat(groupStyle.getPropertyValue(p))===0)};
  // Under the recorded affine conditions, each original source texel uses
  // the actual CSS matrix and actual group origin. Invalid conditions do not
  // silently fall back to a guessed transform; host validation rejects them.
  const affine=[matrix.a,matrix.b,matrix.c,matrix.d,matrix.e+parent.left,matrix.f+parent.top];
  return {...record,srcAttribute:node.getAttribute('src'),src:node.src,currentSrc:node.currentSrc,srcset:node.getAttribute('srcset'),
    complete:node.complete,naturalWidth:node.naturalWidth,naturalHeight:node.naturalHeight,decoding:node.decoding,
    matrix4x4:Array.from(matrix.toFloat64Array()),parentChain,affineConditions:conditions,sourceToViewportAffine:affine,
    sourceToDeviceAffine:affine.map(v=>v*devicePixelRatio)};
}
window.__andes56={
  ready,
  render(id){
    assert(photo,'Isolated preparation incomplete');assert(!current,'Previous first screenshot metadata not captured');
    const frame=inputs.frames[nextFrame];assert(frame&&frame.id===id,'Fixed case order changed');
    const outcomes=[];photo.beginFrame();
    try{for(const draw of frame.draws){const returned=photo.draw(materialize(draw.planes),draw.options);outcomes.push(returned);assert(returned===draw.returned,'Original photo.draw return changed');}}
    finally{photo.endFrame();}
    current={id,drawOutcomes:outcomes};nextFrame++;return true;
  },
  // Runner calls only after its sole ordinary PNG has completed and been saved.
  metadataAfterFirstPng(id){
    assert(current?.id===id,'Metadata must follow its fixed frame screenshot');
    const stage=document.querySelector('.opening'),root=stage.querySelector('.flight-photo-layer');
    assert(root,'Original photo root missing');
    const result={id,query:location.search,viewport:{width:innerWidth,height:innerHeight,dpr:devicePixelRatio,
      visualWidth:visualViewport?.width??null,visualHeight:visualViewport?.height??null,visualScale:visualViewport?.scale??null,
      viewportMeta:document.querySelector('meta[name="viewport"]')?.content??null},
      html:recordNode(document.documentElement),body:recordNode(document.body),stage:recordNode(stage),root:recordNode(root),
      canvases:Array.from(document.querySelectorAll('canvas')).map(node=>({...recordNode(node),width:node.width,height:node.height})),
      sources:Array.from(images,([src,image])=>({src,srcAttribute:image.getAttribute('src'),absoluteSrc:image.src,currentSrc:image.currentSrc,
        srcset:image.getAttribute('srcset'),complete:image.complete,naturalWidth:image.naturalWidth,naturalHeight:image.naturalHeight,
        decoding:image.decoding,expectedSha256:expectedSources.get(src).sha256})),
      groups:Array.from(root.children).map(group=>({...recordNode(group),key:group.dataset.key,scene:group.dataset.scene,active:group.dataset.active,
        planes:Array.from(group.children).map(node=>plane(node,group,root,stage))})),
      drawOutcomes:current.drawOutcomes,diagnostics:photo.diagnostics(),metadataPhase:'after-first-ordinary-native-PNG'};
    current=null;return result;
  },
  dispose(){
    assert(!current,'Cannot dispose before first screenshot evidence');assert(photo,'Original Photos owner missing before dispose');
    const owner=photo;owner.dispose();
    const diagnostics=owner.diagnostics(),remainingPhotoRoots=document.querySelectorAll('.flight-photo-layer').length;
    photo=null;return {disposed:true,remainingPhotoRoots,diagnostics};
  }
};
