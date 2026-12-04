#!/usr/bin/env python3
"""Build registered satellite crops from EOX's original 2016 imagery.
Requires Pillow and NumPy. WMS blocks align to integer Web Mercator tile pixels.
"""
import argparse
from concurrent.futures import ThreadPoolExecutor, as_completed
from io import BytesIO
import json
import math
from pathlib import Path
import time
from urllib.parse import urlencode
from urllib.request import Request, urlopen

import numpy as np
from PIL import Image

CITIES = {'santiago': (-33.417, -70.607), 'beijing': (39.8837, 116.4066)}
SIZES = {2400: 4096, 460: 4096, 88: 4096, 17: 1700}
RADIUS_KM = 6371.0
MERCATOR_HALF_WIDTH = math.pi * 6378137.0
BASE = 'https://tiles.maps.eox.at/wms'
LAYER = 's2cloudless_3857'
# 1024–1536 px WMS blocks are accepted by the public EOX interface.
BLOCK = 1280
MESH = 32


def sample_grid(centre, span, size, z, x, y):
    """Map output pixel edges to pixel edges in the native Mercator matrix."""
    lat0, lon0 = np.radians(centre)
    east = (x / size - .5) * span / RADIUS_KM
    north = (.5 - y / size) * span / RADIUS_KM
    forward = np.sqrt(1 - east*east - north*north)
    latitude = np.arcsin(north*np.cos(lat0) + forward*np.sin(lat0))
    longitude = lon0 + np.arctan2(east, forward*np.cos(lat0) - north*np.sin(lat0))
    scale = 256 * 2**z
    return ((longitude/(2*np.pi)+.5)*scale,
            (.5-np.arcsinh(np.tan(latitude))/(2*np.pi))*scale)


def stat_for(city, span):
    centre = CITIES[city]
    n = SIZES[span]
    z = min(14, math.ceil(math.log2(2*math.pi*RADIUS_KM*math.cos(math.radians(centre[0])) * n/(256*span))))
    gs = np.array([*range(0, n, MESH), n],dtype='int32')
    xx, yy = np.meshgrid(gs, gs)
    sx, sy = sample_grid(centre, span, n, z, xx, yy)
    # Align to WMTS pixel boundaries, with samples available for bicubic filtering.
    left, top = math.floor(sx.min())-3, math.floor(sy.min())-3
    right, bottom = math.ceil(sx.max())+3, math.ceil(sy.max())+3
    return n, z, gs, sx-left, sy-top, (left, top, right, bottom)


def request_block(cache, z, x, y, w, h):
    file = cache / f'{z}-{x}-{y}-{w}-{h}.png'
    if not file.exists():
        world = 256 * 2**z
        mx = lambda i: (2*i/world-1)*MERCATOR_HALF_WIDTH
        my = lambda j: (1-2*j/world)*MERCATOR_HALF_WIDTH
        bbox = ','.join(f'{v:.7f}' for v in (mx(x),my(y+h),mx(x+w),my(y)))
        params = {'SERVICE':'WMS','VERSION':'1.1.1','REQUEST':'GetMap','LAYERS':LAYER,'STYLES':'',
                  'SRS':'EPSG:3857','BBOX':bbox,'WIDTH':w,'HEIGHT':h,'FORMAT':'image/png'}
        url = BASE+'?'+urlencode(params)
        for attempt in range(4):
            try:
                req = Request(url, headers={'User-Agent':'regional-mosaic-generator/1.0'})
                with urlopen(req, timeout=90) as response:
                    data = response.read()
                with Image.open(BytesIO(data)) as im:
                    if im.size!=(w,h): raise ValueError(f'EOX returned {im.size} for {(w,h)}')
                    im.verify()
                tmp = file.with_suffix('.tmp')
                tmp.write_bytes(data)
                tmp.replace(file)
                break
            except (OSError, ValueError):
                if attempt==3: raise
                time.sleep(2**attempt)
    with Image.open(file) as src:
        return x,y,src.convert('RGB')


def bake(city, span, out, cache, workers):
    n,z,grid,sx,sy,(left,top,right,bottom)=stat_for(city,span)
    coords=[(x,y,min(BLOCK,right-x),min(BLOCK,bottom-y)) for y in range(top,bottom,BLOCK) for x in range(left,right,BLOCK)]
    print(f'{city}/{span}: {n}px from z{z}, {right-left}x{bottom-top} native Mercator pixels, {len(coords)} requests',flush=True)
    atlas=Image.new('RGB',(right-left,bottom-top))
    with ThreadPoolExecutor(max_workers=workers) as pool:
        jobs = [pool.submit(request_block,cache,z,*p) for p in coords]
        for job in as_completed(jobs):
            x,y,block=job.result()
            atlas.paste(block,(x-left,y-top))
    mesh = []
    for row,(y1,y2) in enumerate(zip(grid,grid[1:])):
        for col,(x1,x2) in enumerate(zip(grid,grid[1:])):
            rr=[row,row+1,row+1,row]; cc=[col,col,col+1,col+1]
            quad=np.stack((sx[rr,cc],sy[rr,cc]),axis=1).flatten()
            mesh.append(((int(x1),int(y1),int(x2),int(y2)),tuple(quad)))
    projected=atlas.transform((n,n),Image.Transform.MESH,mesh,Image.Resampling.BICUBIC)
    del atlas
    band = 'region' if span==2400 else str(span)
    filename=f'{city}-{band}-hd.webp'
    file=out/filename
    tmp=file.with_suffix('.tmp')
    projected.save(tmp,format='WEBP',quality=89,method=4)
    tmp.replace(file)
    metadata={'city':city,'centreLatLon':CITIES[city],'spanKm':span,'width':n,'height':n,'wmtsEquivalentZoom':z,
              'nativeWebMercatorWindow':[right-left,bottom-top],
              'mercatorSampleMetresAtCentre':round(2*math.pi*RADIUS_KM*1000*math.cos(math.radians(CITIES[city][0]))/(256*2**z),2),
              'outputGroundSampleMetresAtCentre':round(1000*span/n,2),'sourceBandsNominalMetres':10,
              'file':filename,'bytes':file.stat().st_size,'projection':'Orthographic, sphere R=6371 km, north up',
              'provider':'EOxCloudless by EOX IT Services GmbH (contains modified Copernicus Sentinel data 2016), CC BY 4.0',
              'endpoint':BASE,'layer':LAYER,'serverCRS':'EPSG:3857','wmsBlockCount':len(coords)}
    (out/(filename+'.json')).write_text(json.dumps(metadata,indent=2)+'\n')
    print(f'{file} {metadata["bytes"]} bytes',flush=True)
    records = [json.loads(p.read_text()) for p in sorted(out.glob('*-hd.webp.json'))]
    manifest = {r['file'].replace('-hd.webp','.webp'):{
        'file':r['file'],'width':r['width'],'height':r['height'],'spanKm':r['spanKm'],
        'groundSampleMetres':r['outputGroundSampleMetresAtCentre'],'bytes':r['bytes']
    } for r in records}
    (out.parent/'manifest.json').write_text(json.dumps(manifest,indent=2)+'\n')


def main():
    ap=argparse.ArgumentParser(description=__doc__)
    ap.add_argument('--out',type=Path,required=True)
    ap.add_argument('--cache',type=Path,required=True)
    ap.add_argument('--city',choices=CITIES,nargs='+',default=list(CITIES))
    ap.add_argument('--span',type=int,choices=SIZES,nargs='+',default=[2400,460,88,17])
    ap.add_argument('--workers',type=int,default=6)
    args=ap.parse_args()
    args.out.mkdir(parents=True,exist_ok=True)
    args.cache.mkdir(parents=True,exist_ok=True)
    for city in args.city:
        for span in args.span:
            bake(city,span,args.out,args.cache,args.workers)


if __name__=='__main__':
    main()
