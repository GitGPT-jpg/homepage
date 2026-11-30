#!/usr/bin/env python3
"""Bake occlusion-filled photographic planes for the browser's multiplane camera.
Run from the repository root: python tools/bake-flight-planes.py
"""
from pathlib import Path
import json
import numpy as np
from PIL import Image
from scipy.ndimage import binary_dilation, distance_transform_edt, gaussian_filter

OUT = Path("assets/atmosphere")
DEPTH = Path("tools/flight-mattes")


def ramp(value, start, end):
    u = np.clip((value-start)/(end-start), 0, 1)
    return u*u*(3-2*u)


def uncovered(rgb, covered):
    if not np.any(covered):
        return rgb
    # Prefer horizontal neighbours. Sky at either side of a tower is a better
    # disocclusion sample than the roof directly below it.
    safe = binary_dilation(covered, iterations=3)
    distance, nearest = distance_transform_edt(safe, sampling=(2.6, 1), return_indices=True)
    filled = rgb[nearest[0], nearest[1]]
    blurred = gaussian_filter(filled, sigma=(5,5,0))
    weight = ramp(distance, 1, 20)[...,None]
    result = np.rint(filled*(1-weight) + blurred*weight).astype('uint8')
    return np.where(covered[...,None], result, rgb)


def bake(name, cuts):
    im = Image.open(OUT/f'{name}.webp').convert('RGB')
    rgb = np.asarray(im)
    depth = np.asarray(Image.open(DEPTH/f'{name}.png').convert('L'), dtype='float32')/255
    assert depth.shape == rgb.shape[:2]
    masks = [np.ones_like(depth)]
    masks.extend(ramp(depth, c-.014, c+.014) for c in cuts)
    if name == 'andes':
        masks.append(np.asarray(Image.open(DEPTH/'ridge.png').convert('L'), dtype='float32')/255)
    planes = []
    for i, mask in enumerate(masks):
        closer = np.maximum.reduce(masks[i+1:]) > .42 if i+1 < len(masks) else np.zeros_like(depth,dtype=bool)
        color = uncovered(rgb, closer)
        plate = Image.fromarray(color)
        box = (0, 0, im.width, im.height)
        if i:
            alpha = Image.fromarray(np.rint(mask*255).astype('uint8'))
            box = alpha.getbbox()
            plate.putalpha(alpha)
        file = f'{name}-p{i}.webp'
        plate.crop(box).save(OUT/file, quality=87, method=5)
        planes.append({'file':file,'x':box[0],'y':box[1]})
    return {'w':im.width,'h':im.height,'planes':planes}


def bake_mist():
    width, height = 640, 180
    y, x = np.mgrid[:height, :width] / np.array([height, width])[:, None, None]
    rng = np.random.default_rng(137)
    field = np.zeros((height, width))
    for weight, shape in ((.56, (7, 11)), (.30, (13, 25)), (.14, (22, 47))):
        noise = Image.fromarray(rng.random(shape).astype('float32'))
        field += weight * np.asarray(noise.resize((width, height), Image.Resampling.BICUBIC))
    axis = .49 + .055*np.sin(x*7) + .053*np.sin(x*14+.3)
    bank = np.exp(-((y-axis)/(.08+.22*field))**2)
    envelope = ramp(x, 0, .17)*ramp(1-x, 0, .19)*ramp(y, 0, .15)*ramp(1-y, 0, .13)
    alpha = np.clip(200 * bank * envelope * ramp(field, .24, .77), 0, 255)
    mist = Image.new('RGBA', (width, height), (196, 204, 217))
    mist.putalpha(Image.fromarray(np.uint8(alpha)))
    mist.save(OUT/'mist.webp', method=6, lossless=True)


if __name__ == '__main__':
    scenes = {n:bake(n,c) for n,c in [('santiago',[.32,.73]),('andes',[.17,.35]),('beijing',[.37,.77]),('beijing-tall',[.37,.77])]}
    (OUT/'planes.json').write_text(json.dumps(scenes,separators=(',',':'))+'\n')
    bake_mist()
