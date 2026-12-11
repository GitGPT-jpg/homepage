// Visual-fixture plumbing only. No production rendering or threshold changes.
export function templeVisualSelection(env){
  const legacy=env.FLIGHT_TEMPLE_LEGACY==='1';
  const scroll=env.FLIGHT_TEMPLE_SCROLL==='1'&&!legacy;
  return {legacy,scroll,mode:legacy?'legacy':scroll?'scroll':'panorama',
    query:legacy?'&templePanorama=0':scroll?'&templeScroll=1':''};
}

// Called only after the first native PNG, before the existing source-pixel
// comparison. Layout/style reads do not prove the visible matte or artwork.
export function readTempleScrollVisual(){
  const opening=document.getElementById('opening');
  const caption=document.querySelector('.flight-caption');
  const image=document.querySelector('.flight-photo-group[data-active="true"] img[src*="beijing-hero-cinema.webp"]');
  const group=image?.closest('.flight-photo-group');
  const note=document.querySelector('.flight-panorama-note');
  const title=caption?.querySelector('strong');
  const bounds=node=>{const r=node?.getBoundingClientRect();return r?{left:r.left,top:r.top,right:r.right,bottom:r.bottom,width:r.width,height:r.height}:null;};
  const photoRect=bounds(image),captionRect=bounds(caption),noteRect=bounds(note);
  const captionStyle=caption?getComputedStyle(caption):null,matteStyle=group?getComputedStyle(group):null;
  const viewport={width:innerWidth,height:innerHeight,dpr:devicePixelRatio};
  return {kind:'scroll55-post-first-native-png-layout',
    querySelected:new URLSearchParams(location.search).get('templeScroll')==='1',
    filmTime:Number(document.querySelector('#flight-time')?.value),viewport,
    flag:opening?.dataset.beijingScroll??null,hero:opening?.dataset.beijingHero??null,panorama:opening?.dataset.beijingPanorama??null,
    classes:{opening:opening?.className??null,caption:caption?.className??null,title:title?.className??null,photoGroup:group?.className??null},
    captionScene:caption?.dataset.scene??null,captionShown:caption?.classList.contains('show')??false,
    groupActive:group?.dataset.active??null,groupPanorama:group?.dataset.templePanorama??null,groupMatte:group?.dataset.templeMatte??null,
    predicates:{widthAtMost600:innerWidth<=600,tallPhone:innerWidth/innerHeight<.84,
      cssMediaMatches:matchMedia('(max-width:600px) and (max-aspect-ratio:21/25)').matches},
    photoRect,captionRect,noteRect,
    captionPhotoGap:photoRect&&captionRect?photoRect.top-captionRect.bottom:null,
    photoNoteGap:photoRect&&noteRect?noteRect.top-photoRect.bottom:null,
    computed:{captionPosition:captionStyle?.position??null,captionTop:captionStyle?.top??null,captionBottom:captionStyle?.bottom??null,
      captionGapDeclaration:captionStyle?.getPropertyValue('--temple-scroll-gap')??null,
      matteBackgroundImage:matteStyle?.backgroundImage??null,matteBackgroundColor:matteStyle?.backgroundColor??null},
    limitation:'Post-PNG DOM/CSS evidence only; original screenshot pixels and human artistic review remain required.'};
}

export function templeScrollVisualIssues(record,info,expected){
  const issues=[],need=(value,label)=>{if(!value)issues.push(label);};
  const active=expected.width<=600&&expected.width/expected.height<.84;
  need(record?.kind==='scroll55-post-first-native-png-layout','post-first-png-scroll-record-missing');
  need(record?.querySelected===true,'scroll-query-not-selected');
  need(record?.viewport?.width===expected.width&&record?.viewport?.height===expected.height&&record?.viewport?.dpr===expected.dpr,'scroll-viewport-not-native-target');
  need(record?.hero==='true'&&record?.panorama==='true','scroll-original-panorama-not-active');
  need(record?.groupActive==='true'&&record?.groupPanorama==='true'&&record?.groupMatte==='true','scroll-original-photo-group-not-active');
  need(record?.flag===String(active),'scroll-selection-flag-does-not-match-device');
  need(record?.predicates?.widthAtMost600===(expected.width<=600)&&record?.predicates?.tallPhone===(expected.width/expected.height<.84),'scroll-applicability-predicates-mismatch');
  need(record?.predicates?.cssMediaMatches===(expected.width<=600&&expected.width/expected.height<=.84),'scroll-css-media-condition-mismatch');
  need(record?.captionScene==='beijing'&&record?.captionShown===true,'scroll-caption-not-actually-selected');
  need(record?.classes?.caption?.split(/\s+/).includes('flight-caption')&&record?.classes?.photoGroup?.split(/\s+/).includes('flight-photo-group'),'scroll-existing-elements-missing');
  if(active){
    const gap=Math.max(16,Math.min(20,expected.height*.02)),noteGap=Math.max(12,Math.min(20,expected.height*.02));
    need(Number.isFinite(record?.captionPhotoGap)&&Math.abs(record.captionPhotoGap-gap)<=.5,'scroll-caption-photo-gap-not-natural-content-anchor');
    need(Number.isFinite(info?.photoRect?.top)&&Number.isFinite(info?.caption?.bottom)&&Math.abs(record.captionPhotoGap-(info.photoRect.top-info.caption.bottom))<=.5,'scroll-gap-changed-after-native-png');
    need(Number.isFinite(record?.photoNoteGap)&&Math.abs(record.photoNoteGap-noteGap)<=.5,'scroll-colophon-did-not-retain-original-photo-bottom-offset');
    const c=record?.captionRect;
    need(c&&c.top>=0&&c.left>=-.5&&c.right<=expected.width+.5,'scroll-caption-clipped');
    need(record?.computed?.captionPosition==='absolute'&&record?.computed?.captionBottom!=='auto','scroll-bottom-anchor-not-applied');
    // A computed declaration is a wiring check, never a replacement for PNG
    // inspection of seams, blank space or the unchanged small temple size.
    const background=record?.computed?.matteBackgroundImage?.replace(/\s+/g,'')||'';
    need(background.startsWith('linear-gradient(')&&background.includes('rgb(244,247,248)')&&background.includes('rgb(210,192,175)'),'scroll-existing-matte-palette-not-selected');
  }
  return issues;
}
