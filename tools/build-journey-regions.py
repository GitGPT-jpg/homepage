#!/usr/bin/env python3
"""Bake nested Sentinel-2 stills in the same orthographic projection as the globe.

Run from the repository root with Python, Pillow, NumPy and SciPy. Source tiles
stay in the temporary cache. Only the finished photographic crops are shipped.
"""
from concurrent.futures import ThreadPoolExecutor
from functools import lru_cache
from io import BytesIO
from pathlib import Path
import argparse
import math
import tempfile
import time
import urllib.request

import numpy as np
from PIL import Image
from scipy.ndimage import map_coordinates

CENTRES = {'santiago': (-33.417, -70.607), 'beijing': (39.8837, 116.4066)}
WIDTHS_KM = (2400, 460, 88, 17)
RADIUS_KM = 6371.0
SIZE = 1024
CACHE = Path(tempfile.gettempdir()) / 'homepage-sentinel-2016'
BASE = 'https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless_3857/default/g'


@lru_cache(maxsize=128)
def tile(z, x, y):
    path = CACHE / f'{z}-{x}-{y}.jpg'
    for attempt in range(3):
        try:
            if not path.exists():
                url = f'{BASE}/{z}/{y}/{x}.jpg'
                with urllib.request.urlopen(url, timeout=18) as response:
                    data = response.read()
                with Image.open(BytesIO(data)) as check:
                    check.verify()
                path.write_bytes(data)
            with Image.open(path) as src:
                return np.array(src.convert('RGB'))
        except OSError:
            if attempt == 2:
                raise
            time.sleep(1 + attempt)


def bake(city, centre, span, out):
    lat0, lon0 = np.radians(centre)
    axis = ((np.arange(SIZE) + .5) / SIZE - .5) * span / RADIUS_KM
    east, north = np.meshgrid(axis, -axis)
    forward = np.sqrt(1 - east**2 - north**2)
    lat = np.arcsin(north*np.cos(lat0) + forward*np.sin(lat0))
    lon = lon0 + np.arctan2(east, forward*np.cos(lat0) - north*np.sin(lat0))
    z = min(13, round(math.log2(2 * math.pi * RADIUS_KM * math.cos(lat0) * SIZE / (256 * span))))
    pixels = 256 * 2**z
    mx = (lon/(2*np.pi) + .5)*pixels - .5
    my = (.5 - np.arcsinh(np.tan(lat))/(2*np.pi))*pixels - .5
    left, right = math.floor(mx.min()/256), math.ceil((mx.max()+1)/256)
    top, bottom = math.floor(my.min()/256), math.ceil((my.max()+1)/256)
    coords = [(x,y) for y in range(top,bottom) for x in range(left,right)]
    source = np.empty(((bottom-top)*256, (right-left)*256, 3), dtype=np.uint8)
    with ThreadPoolExecutor(max_workers=5) as pool:
        for (x,y), img in zip(coords, pool.map(lambda xy: tile(z,*xy), coords)):
            ix, iy = (x-left)*256, (y-top)*256
            source[iy:iy+256,ix:ix+256] = img
    uv = np.stack([my - top*256, mx - left*256])
    result = np.stack([map_coordinates(source[:,:,c], uv, order=1, mode='nearest') for c in range(3)], axis=2)
    name = out / f'{city}-{span}.webp'
    Image.fromarray(result).save(name, quality=83, method=5)
    print(name, z, name.stat().st_size, flush=True)


if __name__ == '__main__':
    CACHE.mkdir(exist_ok=True)
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--out", type=Path, required=True)
    out = parser.parse_args().out
    out.mkdir(parents=True, exist_ok=True)
    for city, centre in CENTRES.items():
        for width in WIDTHS_KM:
            bake(city, centre, width, out)
