"""Restore lossless Santiago/Andes illustrations with Real-ESRGAN General x4v3.
python tools/restore-flight-detail.py --model realesr-general-x4v3.onnx --input scene.png --output scene-4k.png
"""
import argparse,time
from pathlib import Path
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter
import onnxruntime as ort

def restore(source,session,threads,tile=192,overlap=24):
    a=np.asarray(source.convert('RGB'));h,w=a.shape[:2]
    out=Image.new('RGB',(w*4,h*4))
    block=np.pad(a,((overlap,overlap),(overlap,overlap),(0,0)),mode='reflect')
    start=time.monotonic()
    for y in range(0,h,tile):
        height=min(tile,h-y)
        for x in range(0,w,tile):
            width=min(tile,w-x)
            input=np.ascontiguousarray(block[y:y+height+2*overlap,x:x+width+2*overlap].transpose(2,0,1)[None],dtype='float32')/255.
            result=session.run(None,{session.get_inputs()[0].name:input})[0][0,:,overlap*4:(overlap+height)*4,overlap*4:(overlap+width)*4]
            result=np.rint(np.clip(result.transpose(1,2,0),0,1)*255).astype('uint8')
            out.paste(Image.fromarray(result),(x*4,y*4))
        print(y+height,'/',h,'rows in',round(time.monotonic()-start,1),'seconds',flush=True)
    # The model regularises flat patches and can shift local colour. Retain its
    # high-frequency detail but return lower frequencies toward the original matte.
    target=(4096,round(4096*h/w)); im=out.resize(target,Image.Resampling.LANCZOS)
    low0=np.asarray(source.resize((w//2,h//2),Image.Resampling.LANCZOS),dtype='float32')
    low1=np.asarray(im.resize((w//2,h//2),Image.Resampling.LANCZOS),dtype='float32')
    delta=np.clip(gaussian_filter(low0-low1,(1.2,1.2,0)),-18,18)
    a=np.array(im,dtype='float32')
    for c in range(3):
        a[:,:,c]+=.78*np.asarray(Image.fromarray(delta[:,:,c]).resize(target,Image.Resampling.BICUBIC))
    return Image.fromarray(np.rint(np.clip(a,0,255)).astype('uint8'))

def main():
    p=argparse.ArgumentParser()
    p.add_argument('--model',type=Path,required=True);p.add_argument('--input',type=Path,nargs='+',required=True)
    p.add_argument('--output',type=Path,nargs='+',required=True);p.add_argument('--threads',type=int,default=4)
    args=p.parse_args()
    assert len(args.input)==len(args.output)
    opt=ort.SessionOptions();opt.intra_op_num_threads=args.threads;opt.inter_op_num_threads=1
    session=ort.InferenceSession(str(args.model),sess_options=opt,providers=['CPUExecutionProvider'])
    for src,dest in zip(args.input,args.output):
        print(src,flush=True)
        im=restore(Image.open(src),session,args.threads)
        dest.parent.mkdir(parents=True,exist_ok=True)
        im.save(dest,compress_level=2)
        print('Saved',dest,im.size,flush=True)
if __name__=='__main__':
    main()
