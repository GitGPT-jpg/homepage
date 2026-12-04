"""Build registered multiplane WebPs from restored 4K color and original depth.

Run with --restored DIR after restore-flight-detail.py. Dependencies: Pillow, NumPy, SciPy.
The returned rectangles remain in the original 1672 by 941 logical coordinates.
"""
from pathlib import Path
import argparse
import gc
import json
import numpy as np
from PIL import Image
from scipy.ndimage import binary_dilation, distance_transform_edt, gaussian_filter

HERE=Path(__file__).resolve().parent
SOURCE=HERE/'flight-mattes'
RESTORED=None
OUT=None

def ramp(a, low, high):
    u=np.clip((a-low)/(high-low),0,1)
    return u*u*(3-2*u)

def occlusion_fill(rgb, covered, scale):
    if not np.any(covered):
        return rgb
    safe=binary_dilation(covered, iterations=round(3*scale))
    distance,nearest=distance_transform_edt(safe,sampling=(2.6,1),return_indices=True)
    filled=rgb[nearest[0],nearest[1]]
    del nearest,safe
    blurred=gaussian_filter(filled,sigma=(5*scale,5*scale,0))
    weight=ramp(distance,scale,20*scale).astype('float32')[...,None]
    color=np.rint(filled*(1-weight)+blurred*weight).astype('uint8')
    return np.where(covered[...,None],color,rgb)

def bake(name,cuts):
    color=Image.open(RESTORED/f'{name}-4k.png').convert('RGB')
    rgb=np.asarray(color)
    source_depth=Image.open(SOURCE/f'{name}.png').convert('L')
    logical_w,logical_h=source_depth.size
    scale_x=color.width/logical_w;scale_y=color.height/logical_h
    depth=np.asarray(source_depth.resize(color.size,Image.Resampling.BICUBIC),dtype='float32')/255
    masks=[np.ones_like(depth)]+[ramp(depth,c-.014,c+.014) for c in cuts]
    if name=='andes':
        masks.append(np.asarray(Image.open(SOURCE/'ridge.png').convert('L').resize(color.size,Image.Resampling.LANCZOS),dtype='float32')/255)
    planes=[]
    color.save(OUT/f'{name}-hd.webp',quality=93,method=5)
    for i,mask in enumerate(masks):
        covered=np.maximum.reduce(masks[i+1:])>.42 if i+1<len(masks) else np.zeros_like(depth,dtype='bool')
        plate=Image.fromarray(occlusion_fill(rgb,covered,scale_x))
        box=(0,0,color.width,color.height)
        if i:
            alpha=Image.fromarray(np.uint8(np.rint(mask*255)))
            box=alpha.getbbox();plate.putalpha(alpha)
        file=f'{name}-p{i}-hd.webp'
        plate.crop(box).save(OUT/file,quality=92,method=5)
        planes.append({'file':file,'x':box[0]/scale_x,'y':box[1]/scale_y,'w':(box[2]-box[0])/scale_x,'h':(box[3]-box[1])/scale_y})
        print(file,box,(OUT/file).stat().st_size,flush=True)
        del plate,covered
        gc.collect()
    result={'w':logical_w,'h':logical_h,'file':f'{name}-hd.webp','physicalWidth':color.width,'physicalHeight':color.height,'planes':planes}
    return result

if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--restored',type=Path,required=True)
    parser.add_argument('--out',type=Path,default=HERE.parent/'assets/atmosphere/hd')
    args=parser.parse_args()
    RESTORED=args.restored;OUT=args.out;OUT.mkdir(parents=True,exist_ok=True)
    spec={}
    for name,cuts in [('santiago',[.32,.73]),('andes',[.17,.35])]:
        spec[name]=bake(name,cuts)
        (OUT/'planes.json').write_text(json.dumps(spec,indent=2)+'\n')
    print('Saved',OUT/'planes.json',flush=True)
