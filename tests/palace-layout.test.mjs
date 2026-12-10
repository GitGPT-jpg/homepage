// Pure geometry/CSS policy contracts. They do not replace the separate native
// screenshots, actual font/English measurements or artistic acceptance.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const renderCode=readFileSync(new URL('../assets/atmosphere/render.js',import.meta.url),'utf8');
const css=readFileSync(new URL('../assets/site.css',import.meta.url),'utf8');
const svg=readFileSync(new URL('../assets/atmosphere/title-art/beijing.svg',import.meta.url),'utf8');
const scope={};runInNewContext(renderCode,{window:scope});
const {palaceFrame,palaceProgress,palaceBounds}=scope.ZTAtmosphere,layout=palaceFrame.layout;
const devices=[[1440,900,2],[1920,1080,2],[2560,1080,1.25],[768,1024,2],[390,844,3],[320,568,2],[600,700,1.25],[844,390,3],[1600,1200,4]];
const originals=[{variant:'wide',width:7273,height:2937},{variant:'axis',width:3000,height:4000}];
const near=(a,b,message)=>assert(Math.abs(a-b)<=1e-9*Math.max(1,Math.abs(b)),message??`${a} != ${b}`);
const clamp=(x,lo,hi)=>Math.max(lo,Math.min(hi,x));
function oldFrame(w,h,iw,ih,p=0,x=0,y=0){const scale=Math.min(w*.99/iw,h*.69/ih)*(.965+.035*clamp(p,0,1)),width=iw*scale,height=ih*scale;return {width,height,x:clamp((w-width)*.5-clamp(x,-1,1)*w*.004,0,w-width),y:clamp((h-height)*.57-clamp(y,-1,1)*h*.004,0,h-height)};}
function cssLength(expression,w,h){
  const converted=expression.replace(/(\d+(?:\.\d+)?)(vw|vh|px)/g,(_,n,u)=>String(Number(n)*(u==='vw'?w/100:u==='vh'?h/100:1)));
  assert.match(converted,/^[\d\s.,()+\-*/a-z]+$/);assert.equal(converted.replace(/(?:min|max|clamp)/g,'').replace(/[\d\s.,()+\-*/]/g,''),'');
  return Function('min','max','clamp','return ('+converted+');')(Math.min,Math.max,(a,b,c)=>Math.max(a,Math.min(c,b)));
}
const palaceCSS=css.slice(css.indexOf('/* Historical Forbidden City photography:'));
const desktopFont=palaceCSS.match(/strong\.flight-brush-title\{font-size:([^;}]+)[;}]/)[1];
const mobileFont=palaceCSS.slice(palaceCSS.indexOf('@media(max-width:600px)')).match(/strong\.flight-brush-title\{font-size:([^;}]+)[;}]/)[1];
const englishCSS=css.slice(css.indexOf('/* Bilingual cinema title:'));
const desktopEnglish=englishCSS.match(/\.flight-caption small\{[\s\S]*?font-size:([^;]+);line-height:([\d.]+);[\s\S]*?letter-spacing:([\d.]+)em;/);
const mobileEnglish=englishCSS.match(/@media\(max-width:600px\)\{\.flight-caption small\{font-size:([^;]+);letter-spacing:([\d.]+)em;line-height:([\d.]+);/);

test('layout uses the original Beijing SVG aspect and actual unchanged CSS font clamps',()=>{
  const view=svg.match(/viewBox="([^"]+)"/)[1].split(/\s+/).map(Number),aspect=view[2]/view[3];
  for(const [w,h]of [...devices,[1280,720],[568,320],[601,320]]){
    const l=layout(w,h),mobile=w<=600;
    near(l.titleSize,cssLength(mobile?mobileFont:desktopFont,w,h));near(l.titleHeight,l.titleSize*1.1);near(l.titleWidth,l.titleHeight*aspect);
    const en=mobile?mobileEnglish:desktopEnglish;near(l.englishSize,cssLength(en[1],w,h));
    near(l.englishLineHeight,l.englishSize*Number(mobile?en[3]:en[2]));near(l.englishSpacing,Number(mobile?en[2]:en[3]));
    assert(l.englishSize>=(mobile?13:18));assert(l.titleSize>=(mobile?38:48));
  }
});

test('all 1134 original matrix states keep full native source, protection, title and colophon budgets',()=>{
  let count=0;
  for(const [w,h,dpr]of devices)for(const source of originals)for(const p of [-1,0,.25,.86,.93,1,2])for(const x of [-1,0,1])for(const y of [-1,0,1]){
    const f=palaceFrame(w,h,source.width,source.height,p,x,y),l=layout(w,h),s=f.subject,[left,top,right,bottom]=palaceBounds[source.variant];count++;
    assert([f.x,f.y,f.width,f.height,...Object.values(s),l.photoHeightLimit].every(Number.isFinite));assert(f.width>0&&f.height>0);
    assert(f.x*dpr>=-1e-8&&f.y*dpr>=-1e-8&&(f.x+f.width)*dpr<=w*dpr+1e-8&&(f.y+f.height)*dpr<=h*dpr+1e-8);
    near(f.width/f.height,source.width/source.height);near(s.left,f.x+left*f.width);near(s.top,f.y+top*f.height);near(s.right,f.x+right*f.width);near(s.bottom,f.y+bottom*f.height);
    assert(s.left>=f.x-1e-8&&s.right<=f.x+f.width+1e-8&&s.top>=f.y-1e-8&&s.bottom<=f.y+f.height+1e-8);
    assert(f.y-l.captionGap-l.captionHeight>=l.margin-1e-8,`title top ${w}x${h}/${source.variant}`);
    assert(f.y+f.height+l.noteGap+l.noteHeight+l.revealTravel<=h-l.margin+1e-8,`colophon bottom ${w}x${h}/${source.variant}`);
    assert(f.width<=w*.99+1e-8&&f.height<=h*.69+1e-8);assert.equal(f.variant,source.variant);assert.equal(f.palace,true);
  }
  assert.equal(count,1134);
});

test('the known 1280x720 and 844x390 negative title positions are corrected without cropping',()=>{
  const source=originals[0];
  for(const [w,h]of [[1280,720],[844,390]]){
    const old=oldFrame(w,h,source.width,source.height,1),l=layout(w,h),oldStack=9+l.titleHeight+8+l.englishLineHeight;
    assert(old.y-l.captionGap-oldStack<0,'original full-size title was above the viewport');
    const f=palaceFrame(w,h,source.width,source.height,1,0,0);
    assert(f.y-l.captionGap-l.captionHeight>=12);assert(f.y+f.height+l.noteGap+l.noteHeight+l.revealTravel<=h-12+1e-8);
    near(f.width/f.height,source.width/source.height);assert.equal(l.row,h<=500);
  }
});

test('the established desktop-wide and mobile-axis compositions retain their exact original camera geometry',()=>{
  for(const [w,h,source]of [[1440,900,originals[0]],[390,844,originals[1]]])for(const p of [-1,0,.25,.86,.93,1,2])for(const x of [-1,0,1])for(const y of [-1,0,1]){
    const before=oldFrame(w,h,source.width,source.height,p,x,y),after=palaceFrame(w,h,source.width,source.height,p,x,y);
    for(const key of ['x','y','width','height'])near(after[key],before[key],`${key} changed on ${w}x${h}`);
  }
  for(const [w,h,source]of [[1440,900,originals[0]],[390,844,originals[1]]])for(const t of [19.5,20.3,20.8])assert(palaceFrame(w,h,source.width,source.height,palaceProgress(t)).width>=w*.97);
});

test('all constrained layouts retain exact continuous original pointer gain and source scale',()=>{
  for(const [w,h]of [...devices,[1280,720]])for(const source of originals)for(const p of [0,.86,1]){
    const center=palaceFrame(w,h,source.width,source.height,p,0,0),a=palaceFrame(w,h,source.width,source.height,p,-1,-1),b=palaceFrame(w,h,source.width,source.height,p,1,1),fine=palaceFrame(w,h,source.width,source.height,p,.00001,-.00001);
    near(a.x-center.x,w*.004);near(center.x-b.x,w*.004);near(a.y-center.y,h*.004);near(center.y-b.y,h*.004);
    near(fine.x-center.x,-w*.004*.00001);near(fine.y-center.y,h*.004*.00001);
    for(const f of [a,b,fine]){assert.equal(f.width,center.width);assert.equal(f.height,center.height);}
  }
});

test('short-landscape budget includes real letter-spacing and conservative two-line English wrapping',()=>{
  const short=layout(568,320),wide=layout(844,390);
  assert.equal(short.row,true);assert.equal(short.englishLines,2);assert.equal(wide.row,true);assert.equal(wide.englishLines,1);
  near(short.englishWidth,short.captionWidth-short.titleWidth-short.columnGap);
  near(short.captionHeight,9+Math.max(short.titleHeight,2*short.englishLineHeight));
  assert(short.englishSize>=13&&wide.englishSize>=18);
  assert.match(palaceCSS,/@media\(max-height:500px\) and \(min-aspect-ratio:1\/1\)/);
  const rowCSS=palaceCSS.slice(palaceCSS.indexOf('@media(max-height:500px)'));
  assert.match(rowCSS,/grid-template-columns:max-content minmax\(0,1fr\)/);assert.match(rowCSS,/column-gap:clamp\(16px,2vw,24px\)/);assert.match(rowCSS,/width:90vw/);
  assert.match(rowCSS,/small\{grid-column:2;grid-row:2;max-width:100%;padding-top:0;overflow-wrap:anywhere\}/);
  assert(!rowCSS.includes('font-size:')&&!rowCSS.includes('scale(')&&!rowCSS.includes('overflow:hidden'));
});

test('the original 16px title reveal retains a positive photo gap and bottom safety',()=>{
  assert.match(palaceCSS,/--palace-caption-gap:max\(clamp\(14px,1\.8vh,20px\),calc\(var\(--title-offset,0px\) \+ 2px\)\)/);
  for(const [w,h]of [[1440,900],[390,844],[1280,720],[844,390],[568,320]])for(const source of originals)for(const pointer of [-1,0,1]){
    const f=palaceFrame(w,h,source.width,source.height,1,0,pointer),l=layout(w,h);
    for(const offset of [0,4,8,12,16]){
      const gap=Math.max(l.captionGap,offset+2),captionBottom=f.y-gap+offset,captionTop=captionBottom-l.captionHeight,noteTop=f.y+f.height+l.noteGap+offset;
      assert(f.y-captionBottom>=2-1e-8);assert(captionTop>=l.margin-1e-8);assert(noteTop>=f.y+f.height+l.noteGap-1e-8);assert(noteTop+l.noteHeight<=h-l.margin+1e-8);
    }
  }
});

test('all source edges remain visible throughout the unchanged entrance and continuing optical push',()=>{
  near(palaceProgress(17.52),0);near(palaceProgress(18.08),.86);near(palaceProgress(21.86),1);
  for(const [w,h]of [[1440,900],[390,844],[1280,720],[844,390]])for(const source of originals){
    const frames=[17.52,18.08,19.5,20.3,20.8,21.86].map(t=>palaceFrame(w,h,source.width,source.height,palaceProgress(t),.35,-.22));
    for(let i=1;i<frames.length;i++)assert(frames[i].width>frames[i-1].width);
    near(frames.at(-1).width/frames[0].width,1/.965);assert(frames.at(-1).width/frames[0].width<1.04);
  }
});
